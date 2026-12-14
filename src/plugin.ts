import { PluginRouteError } from 'emdash';
import { ADMIN_ENTRY, ADMIN_PAGES, PLUGIN_ID } from './constants';
import { checkOverrides, describeErrors, emptyOverrides, normaliseOptions, readOverrides, readUnavailableFonts, readUnknownFamilies, resolveAppearance } from './core/appearance';
import type { PluginContextLike } from './core/context';
import { familyHref, googleFontsRequests, subtractFonts } from './core/fonts';
import { purgeFailure, type PurgeTags } from './core/purge';
import { OVERRIDES_ID, STORAGE_COLLECTION, type StoredAppearance } from './core/storage-keys';
import { TimeoutError, withTimeout } from './core/timeout';
import type { Appearance, FontRequest, FontVariant, NormalisedOptions, Overrides } from './core/types';
import type { AppearanceOptions } from './core/types';
import { RANGES, TEXT_CASES, WEIGHTS } from './core/validate';
import { purgeWorkerCache } from './emdash/workers';

export { ADMIN_ENTRY, ADMIN_PAGES, PLUGIN_ID };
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
function formOptions(options: NormalisedOptions) {
  return {
    colors: options.colors,
    textRoles: options.textRoles,
    steps: options.steps,
    shape: options.shape,
    links: options.links,
    buttons: options.buttons,
    limits: {
      weights: [...WEIGHTS],
      textCases: [...TEXT_CASES],
      letterSpacing: RANGES.letterSpacing,
      lineHeight: RANGES.lineHeight,
      radius: RANGES.radius,
      borderWidth: RANGES.borderWidth,
    },
  };
}

async function readStored(
  ctx: PluginContextLike,
  options: NormalisedOptions,
): Promise<{ overrides: Overrides; unavailableFonts: FontRequest[]; unknownFamilies: string[]; updatedAt: string | null }> {
  const stored = (await storageOf(ctx).get(OVERRIDES_ID)) as Partial<StoredAppearance> | null;
  return {
    overrides: readOverrides(options, stored?.overrides),
    unavailableFonts: readUnavailableFonts(stored?.unavailableFonts),
    unknownFamilies: readUnknownFamilies(stored?.unknownFamilies),
    updatedAt: typeof stored?.updatedAt === 'string' ? stored.updatedAt : null,
  };
}

/** The variants a save asks Google for that the site's own appearance does not already use. */
function newRequests(candidate: Appearance, current: Appearance): FontRequest[] {
  return subtractFonts(googleFontsRequests(candidate), googleFontsRequests(current));
}

type Probe = 'served' | 'refused' | 'unchecked';

/**
 * What Google Fonts says about one css2 URL: its endpoint answers 400 for a family, weight or italic it
 * does not serve. A request that cannot be made (no network, an error, a timeout, a 5xx) is
 * `unchecked`, not a refusal: Google being slow must not stop Paul saving.
 */
async function probe(ctx: PluginContextLike, family: string, url: string): Promise<Probe> {
  const http = ctx.http;
  if (!http) return 'unchecked';
  try {
    const response = await withTimeout(
      FONT_CHECK_TIMEOUT_MS,
      () => new TimeoutError('The Google Fonts check did not finish in time.', FONT_CHECK_TIMEOUT_MS),
      (signal) => http.fetch(url, { method: 'GET', signal }),
    );
    if (response.ok) return 'served';
    if (response.status === 400 || response.status === 404) return 'refused';
    ctx.log.warn(`Appearance: Google Fonts answered ${response.status} for ${family}; saving without the check.`);
  } catch (error) {
    ctx.log.warn(`Appearance: could not check ${family} with Google Fonts; saving without the check.`, error);
  }
  return 'unchecked';
}

/**
 * What the check found for one family: all of it served, the family not known at all, some of its
 * variants not served (the family is, so it stays), or nothing could be found out.
 */
type FontVerdict =
  | { family: string; result: 'found' | 'unchecked' }
  | { family: string; result: 'unknown' }
  | { family: string; result: 'variants-missing'; missing: FontVariant[] };

/**
 * Ask Google Fonts whether it has each request. When a family with its variants is refused, ask for the
 * bare family to tell an unknown name (a misspelling, the wrong case) from a weight or italic Google
 * does not serve, and in the second case ask for each variant on its own to see which.
 */
async function checkFonts(ctx: PluginContextLike, requests: FontRequest[]): Promise<FontVerdict[]> {
  return Promise.all(
    requests.map(async (request): Promise<FontVerdict> => {
      const { family } = request;
      const whole = await probe(ctx, family, familyHref(request));
      if (whole !== 'refused') return { family, result: whole === 'served' ? 'found' : 'unchecked' };

      const bare = await probe(ctx, family, familyHref({ family, variants: [] }));
      if (bare === 'refused') return { family, result: 'unknown' };
      if (bare === 'unchecked') return { family, result: 'unchecked' };

      if (request.variants.length === 1) return { family, result: 'variants-missing', missing: request.variants };
      const each = await Promise.all(request.variants.map(async (variant) => ({ variant, probed: await probe(ctx, family, familyHref({ family, variants: [variant] })) })));
      if (each.some(({ probed }) => probed === 'unchecked')) return { family, result: 'unchecked' };
      return { family, result: 'variants-missing', missing: each.filter(({ probed }) => probed === 'refused').map(({ variant }) => variant) };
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
  const { cacheTag } = options;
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
      pages: ADMIN_PAGES.map((page) => ({ ...page })),
    },
    routes: {
      // Both routes are private. Paul signs in as an Editor, so each asks for a permission EmDash
      // 1.7.1's `@emdash-cms/auth` Permissions map gives the Editor role (and so Admins), and no lower
      // role: `settings:read` to see the page, `content:publish_any` to change how the whole site looks.
      // The public cannot reach them.
      state: {
        methods: ['POST' as const],
        permission: 'settings:read' as const,
        handler: async (ctx: RouteContextLike) => {
          const { overrides, unavailableFonts, unknownFamilies, updatedAt } = await readStored(ctx, options);
          return { options: formOptions(options), defaults, overrides, appearance: resolveAppearance(options, overrides, unavailableFonts, unknownFamilies), updatedAt };
        },
      },
      save: {
        methods: ['POST' as const],
        permission: 'content:publish_any' as const,
        handler: async (ctx: RouteContextLike) => {
          const body = ctx.input as { overrides?: unknown } | null | undefined;
          if (typeof body !== 'object' || body === null || !('overrides' in body)) {
            throw PluginRouteError.badRequest('Send { "overrides": { ... } }.');
          }
          const checked = checkOverrides(options, body.overrides);
          if (!checked.ok) throw PluginRouteError.badRequest(`Not saved. ${describeErrors(checked.errors)}`, { errors: checked.errors });

          // Google not having a font never stops the save. A family it does not know is flagged and left
          // out of the link and the CSS, so the text falls back to the site's own font. A weight or italic
          // it does not serve is flagged too, and the family is asked for without it: Google's nearest is used.
          const candidate = resolveAppearance(options, checked.overrides);
          const verdicts = await checkFonts(ctx, newRequests(candidate, defaults).filter((request) => !options.selfHostedFamilies.includes(request.family)));
          const unknownFamilies = verdicts.flatMap((verdict) => (verdict.result === 'unknown' ? [verdict.family] : []));
          const unavailableFonts = verdicts.flatMap((verdict): FontRequest[] =>
            verdict.result === 'variants-missing' && verdict.missing.length > 0 ? [{ family: verdict.family, variants: verdict.missing }] : [],
          );
          const appearance = resolveAppearance(options, checked.overrides, unavailableFonts, unknownFamilies);

          const updatedAt = (hooks.now ?? (() => new Date()))().toISOString();
          try {
            await storageOf(ctx).put(OVERRIDES_ID, { overrides: checked.overrides, updatedAt, unavailableFonts, unknownFamilies } satisfies StoredAppearance);
          } catch (error) {
            throw new PluginRouteError('STORAGE_FAILED', `The appearance could not be saved: ${error instanceof Error ? error.message : 'storage failed'}`, 500);
          }

          const purge = await purgeCache(ctx, hooks.purge ?? purgeWorkerCache, cacheTag);
          return {
            saved: true as const,
            updatedAt,
            overrides: checked.overrides,
            appearance,
            unavailableFonts,
            unknownFamilies,
            purge,
            // 'skipped' when Google could not be asked about something; nothing to ask counts as checked.
            fonts: verdicts.some((verdict) => verdict.result === 'unchecked') ? ('skipped' as const) : ('checked' as const),
          };
        },
      },
    },
  };
}
