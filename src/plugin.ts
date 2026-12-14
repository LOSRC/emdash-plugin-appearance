import { PluginRouteError } from 'emdash';
import { checkOverrides, emptyOverrides, normaliseOptions, readOverrides, resolveAppearance } from './core/appearance';
import type { PluginContextLike } from './core/context';
import { familyHref, googleFontsRequests, type FontRequest } from './core/fonts';
import { purgeFailure, type PurgeTags } from './core/purge';
import { OVERRIDES_ID, STORAGE_COLLECTION, type StoredAppearance } from './core/storage-keys';
import { TimeoutError, withTimeout } from './core/timeout';
import type { Appearance, AppearanceOptions, Overrides } from './core/types';
import { RANGES, TEXT_CASES } from './core/validate';
import { purgeWorkerCache } from './emdash/workers';

/** The plugin's id: an unscoped kebab-case name, also the URL segment under `/_emdash/api/plugins/`. */
export const PLUGIN_ID = 'appearance';
/** Kept equal to package.json's version (a test checks). */
export const PLUGIN_VERSION = '0.1.0';

/** The cache purge is given this long, so a hung purge cannot hold the save. */
export const PURGE_TIMEOUT_MS = 5000;
/** The check that Google Fonts has what was chosen is given this long; running out skips the check. */
export const FONT_CHECK_TIMEOUT_MS = 5000;

/**
 * Parts a site can replace. They are not serialisable, so a site that needs one wraps the plugin in a
 * small local module of its own.
 */
export interface AppearancePluginHooks {
  /** Invalidates cache tags. Default: `cache.purge` from `cloudflare:workers`. Resolving `{ success: false }` counts as a failure, as does rejecting. */
  purge?: PurgeTags;
  /** The clock. Default: the real one. */
  now?: () => Date;
}

type RouteContextLike = PluginContextLike & { input: unknown };

function storageOf(ctx: PluginContextLike) {
  const collection = ctx.storage[STORAGE_COLLECTION];
  if (!collection) throw new Error(`The ${STORAGE_COLLECTION} storage collection is not available.`);
  return collection;
}

/** What the admin page needs to draw its form and to bound its inputs. */
function formOptions(options: AppearanceOptions) {
  return {
    colors: options.colors,
    textRoles: options.textRoles,
    steps: options.steps,
    shape: options.shape,
    links: options.links,
    limits: {
      weights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
      textCases: [...TEXT_CASES],
      letterSpacing: RANGES.letterSpacing,
      lineHeight: RANGES.lineHeight,
      radius: RANGES.radius,
      borderWidth: RANGES.borderWidth,
    },
  };
}

async function readStored(ctx: PluginContextLike, options: AppearanceOptions): Promise<{ overrides: Overrides; updatedAt: string | null }> {
  const stored = (await storageOf(ctx).get(OVERRIDES_ID)) as Partial<StoredAppearance> | null;
  return {
    overrides: readOverrides(options, stored?.overrides),
    updatedAt: typeof stored?.updatedAt === 'string' ? stored.updatedAt : null,
  };
}

/** The variants a save asks Google for that the site's own appearance does not already use. */
function newRequests(candidate: Appearance, current: Appearance): FontRequest[] {
  const known = new Map(googleFontsRequests(current).map((request) => [request.family, request.variants]));
  return googleFontsRequests(candidate).flatMap((request) => {
    const have = known.get(request.family) ?? [];
    const variants = request.variants.filter((variant) => !have.some((other) => other.weight === variant.weight && other.italic === variant.italic));
    return variants.length > 0 ? [{ family: request.family, variants }] : [];
  });
}

const describeVariant = (variant: { weight: number; italic: boolean }) => `${variant.weight}${variant.italic ? ' italic' : ''}`;

type FontVerdict = { request: FontRequest; result: 'found' | 'missing' | 'unchecked' };

/**
 * Ask Google Fonts whether it has each request: its css2 endpoint answers 400 for a family, weight or
 * italic it does not serve. A request that cannot be made (no network, an error, a timeout) is
 * `unchecked`, not a rejection: Google being slow must not stop Paul saving.
 */
async function checkFonts(ctx: PluginContextLike, requests: FontRequest[]): Promise<FontVerdict[]> {
  const http = ctx.http;
  return Promise.all(
    requests.map(async (request): Promise<FontVerdict> => {
      if (!http) return { request, result: 'unchecked' };
      try {
        const response = await withTimeout(
          FONT_CHECK_TIMEOUT_MS,
          () => new TimeoutError('The Google Fonts check did not finish in time.', FONT_CHECK_TIMEOUT_MS),
          (signal) => http.fetch(familyHref(request), { method: 'GET', signal }),
        );
        if (response.ok) return { request, result: 'found' };
        if (response.status === 400 || response.status === 404) return { request, result: 'missing' };
        ctx.log.warn(`Appearance: Google Fonts answered ${response.status} for ${request.family}; saving without the check.`);
      } catch (error) {
        ctx.log.warn(`Appearance: could not check ${request.family} with Google Fonts; saving without the check.`, error);
      }
      return { request, result: 'unchecked' };
    }),
  );
}

export interface PurgeOutcome {
  ok: boolean;
  error?: string;
}

/** Purge the tag. Never rejects: a throw, `{ success: false }` and running out of time are all `ok: false`. */
async function purgeCache(ctx: PluginContextLike, purge: PurgeTags, tag: string): Promise<PurgeOutcome> {
  try {
    const result = await withTimeout(
      PURGE_TIMEOUT_MS,
      () => new TimeoutError('The cache purge did not finish in time.', PURGE_TIMEOUT_MS),
      () => purge([tag]),
    );
    const failure = purgeFailure(result);
    if (failure) throw new Error(failure);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The cache purge failed.';
    ctx.log.error(`Appearance saved but the cache purge failed: ${message}`, error);
    return { ok: false, error: message };
  }
}

/**
 * The plugin definition, as `definePlugin` takes it. The only thing it takes from `emdash` is
 * `PluginRouteError`, so tests run in plain Node; `src/index.ts` passes it to `definePlugin`. Throws
 * when the site's declaration is invalid: that is a mistake in its `astro.config`, best found at once.
 */
export function buildPluginDefinition(declared: AppearanceOptions, hooks: AppearancePluginHooks = {}) {
  const options = normaliseOptions(declared);
  const cacheTag = options.cacheTag!;
  const defaults = resolveAppearance(options, emptyOverrides());

  return {
    id: PLUGIN_ID,
    version: PLUGIN_VERSION,
    // Network access is limited to Google Fonts, for the check on save.
    capabilities: ['network:request'] as 'network:request'[],
    allowedHosts: ['fonts.googleapis.com'],
    storage: { [STORAGE_COLLECTION]: { indexes: [] as string[] } },
    admin: {
      entry: ADMIN_ENTRY,
      pages: [{ path: '/appearance', label: 'Appearance', icon: 'palette' }],
    },
    routes: {
      // Both routes are private: EmDash only lets a signed-in caller with `plugins:manage` (the admin
      // role) or an `admin`-scoped token reach them. The public cannot.
      state: {
        methods: ['POST' as const],
        permission: 'plugins:manage' as const,
        handler: async (ctx: RouteContextLike) => {
          const { overrides, updatedAt } = await readStored(ctx, options);
          return { options: formOptions(options), defaults, overrides, appearance: resolveAppearance(options, overrides), updatedAt };
        },
      },
      save: {
        methods: ['POST' as const],
        permission: 'plugins:manage' as const,
        handler: async (ctx: RouteContextLike) => {
          const body = ctx.input as { overrides?: unknown } | null | undefined;
          if (typeof body !== 'object' || body === null || !('overrides' in body)) {
            throw PluginRouteError.badRequest('Send { "overrides": { ... } }.');
          }
          const checked = checkOverrides(options, body.overrides);
          if (!checked.ok) throw PluginRouteError.badRequest(`Not saved. ${checked.errors.join('; ')}`, { errors: checked.errors });

          const appearance = resolveAppearance(options, checked.overrides);
          const verdicts = await checkFonts(ctx, newRequests(appearance, defaults).filter((request) => !options.selfHostedFamilies!.includes(request.family)));
          const missing = verdicts.filter((verdict) => verdict.result === 'missing');
          if (missing.length > 0) {
            const what = missing.map(({ request }) => `${request.family} (${request.variants.map(describeVariant).join(', ')})`).join('; ');
            const errors = [`Google Fonts does not have: ${what}. Check the name, the weight and whether it has an italic.`];
            throw PluginRouteError.badRequest(`Not saved. ${errors[0]}`, { errors });
          }

          const updatedAt = (hooks.now ?? (() => new Date()))().toISOString();
          try {
            await storageOf(ctx).put(OVERRIDES_ID, { overrides: checked.overrides, updatedAt } satisfies StoredAppearance);
          } catch (error) {
            throw new PluginRouteError('STORAGE_FAILED', `The appearance could not be saved: ${error instanceof Error ? error.message : 'storage failed'}`, 500);
          }

          const purge = await purgeCache(ctx, hooks.purge ?? purgeWorkerCache, cacheTag);
          return {
            saved: true as const,
            updatedAt,
            overrides: checked.overrides,
            appearance,
            purge,
            fonts: verdicts.length > 0 && verdicts.every((verdict) => verdict.result === 'found') ? ('checked' as const) : ('skipped' as const),
          };
        },
      },
    },
  };
}

/** The admin module's specifier: the descriptor's `adminEntry` and the definition's `admin.entry` must be this same string. */
export const ADMIN_ENTRY = '@losrc/emdash-plugin-appearance/admin';
