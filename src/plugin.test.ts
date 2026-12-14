import { afterEach, describe, expect, it, vi } from 'vitest';
import { PluginRouteError } from 'emdash';
import { createMemoryContext, sampleOptions, type MemoryContextOptions } from './core/testing';
import { FONT_CHECK_TIMEOUT_MS, PURGE_TIMEOUT_MS, buildPluginDefinition, PLUGIN_ID, PLUGIN_VERSION, type AppearancePluginHooks } from './plugin';
import { appearanceToCss } from './core/css';
import { WEIGHTS } from './core/validate';
import { googleFontsHref } from './core/fonts';
import type { AppearanceOptions } from './core/types';

const NOW = new Date('2026-12-14T12:00:00.000Z');

function setup(opts: { options?: AppearanceOptions; hooks?: AppearancePluginHooks } & MemoryContextOptions = {}) {
  const memory = createMemoryContext(opts.fonts ? { fonts: opts.fonts } : {});
  const purges: string[][] = [];
  const cache = { result: undefined as unknown, failure: null as Error | null };
  const purge = async (tags: string[]) => {
    purges.push(tags);
    if (cache.failure) throw cache.failure;
    return cache.result;
  };
  const definition = buildPluginDefinition(opts.options ?? sampleOptions, { now: () => NOW, purge, ...opts.hooks });
  const state = () => definition.routes.state.handler({ ...memory.ctx, input: undefined });
  const save = (input: unknown) => definition.routes.save.handler({ ...memory.ctx, input });
  return { memory, definition, purges, cache, state, save };
}

afterEach(() => vi.useRealTimers());

describe('the plugin definition', () => {
  it('is a native plugin that needs only Google Fonts, with both routes limited to Editors and Admins', () => {
    const { definition } = setup();
    expect(definition.id).toBe(PLUGIN_ID);
    expect(PLUGIN_ID).toBe('appearance');
    expect(definition.version).toBe(PLUGIN_VERSION);
    expect(definition.capabilities).toEqual(['network:request']);
    expect(definition.allowedHosts).toEqual(['fonts.googleapis.com']);
    expect(definition.storage).toEqual({ appearance: { indexes: [] } });
    // Paul signs in as an Editor. Both permissions are Editor-level in EmDash 1.7.1's `@emdash-cms/auth` Permissions map.
    expect(definition.routes.state.permission).toBe('settings:read');
    expect(definition.routes.save.permission).toBe('content:publish_any');
    for (const route of Object.values(definition.routes)) {
      expect(route.methods).toEqual(['POST']);
      expect((route as { public?: boolean }).public).toBeUndefined();
    }
    expect(definition.admin).toEqual({
      entry: '@losrc/emdash-plugin-appearance/admin',
      pages: [{ path: '/appearance', label: 'Appearance', icon: 'palette' }],
    });
  });

  it('refuses a bad declaration when it is built, naming the problem', () => {
    expect(() => buildPluginDefinition({ ...sampleOptions, steps: [] })).toThrow(/steps/);
  });
});

describe('the state route', () => {
  it('gives the admin page the declaration, the defaults and nothing saved', async () => {
    const { state } = setup();
    const result = await state();
    expect(result.overrides).toEqual({ colors: {}, text: {}, shape: {}, links: {}, buttons: {} });
    expect(result.updatedAt).toBeNull();
    expect(result.options.colors.map((c: { role: string }) => c.role)).toEqual(['primary', 'surface', 'text']);
    expect(result.options.steps).toEqual([
      { name: 'step-0', label: 'Body', var: '--step-0' },
      { name: 'step-3', label: 'Large', var: '--step-3' },
      { name: 'step-5', label: 'Display', var: '--step-5' },
    ]);
    expect(result.appearance.colors.primary).toBe('#7a3e9d');
    expect(result.defaults.colors.primary).toBe('#7a3e9d');
    expect(result.options.buttons).toEqual({ radius: 6, hoverColor: '#5a2d73' });
    expect(result.options.limits.weights).toEqual(WEIGHTS);
  });

  it('gives back what was saved', async () => {
    const { state, memory } = setup();
    memory.seed({ overrides: { colors: { primary: '#111111' }, text: { h1: { weight: 700 } } }, updatedAt: NOW.toISOString() });
    const result = await state();
    expect(result.overrides).toEqual({ colors: { primary: '#111111' }, text: { h1: { weight: 700 } }, shape: {}, links: {}, buttons: {} });
    expect(result.appearance.colors.primary).toBe('#111111');
    expect(result.updatedAt).toBe(NOW.toISOString());
    // The defaults are the site's, whatever is saved: the page's reset uses them.
    expect(result.defaults.colors.primary).toBe('#7a3e9d');
  });
});

describe('the save route', () => {
  it('stores the overrides and purges the cache tag', async () => {
    const { save, memory, purges } = setup();
    const result = await save({ overrides: { colors: { primary: '#FF0000' }, shape: { radius: 12 } } });
    expect(memory.state()).toEqual({
      overrides: { colors: { primary: '#ff0000' }, text: {}, shape: { radius: 12 }, links: {}, buttons: {} },
      updatedAt: NOW.toISOString(),
      unavailableFonts: [],
    });
    expect(purges).toEqual([['appearance']]);
    expect(result).toMatchObject({ saved: true, purge: { ok: true }, updatedAt: NOW.toISOString() });
    expect(result.appearance.colors.primary).toBe('#ff0000');
    expect(result.appearance.shape.radius).toBe(12);
  });

  it('purges the tag the site configured', async () => {
    const { save, purges } = setup({ options: { ...sampleOptions, cacheTag: 'site-look' } });
    await save({ overrides: { shape: { radius: 1 } } });
    expect(purges).toEqual([['site-look']]);
  });

  it('replaces what was stored, so a field left out goes back to the site default', async () => {
    const { save, memory } = setup();
    await save({ overrides: { colors: { primary: '#111111', surface: '#222222' } } });
    await save({ overrides: { colors: { primary: '#333333' } } });
    expect(memory.state()!.overrides).toEqual({ colors: { primary: '#333333' }, text: {}, shape: {}, links: {}, buttons: {} });
  });

  it('rejects invalid values with every reason, storing and purging nothing', async () => {
    const { save, memory, purges } = setup();
    const failure = await save({ overrides: { colors: { primary: 'red' }, text: { h1: { family: 'x";}' } } } }).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(PluginRouteError);
    const error = failure as PluginRouteError;
    expect(error.status).toBe(400);
    expect(error.message).toContain('colors.primary');
    expect(error.message).toContain('text.h1.family');
    expect(error.details).toEqual({
      errors: expect.arrayContaining([
        { path: 'colors.primary', message: 'not a hex, rgb() or hsl() colour' },
        { path: 'text.h1.family', message: 'invalid value' },
      ]),
    });
    expect(memory.state()).toBeNull();
    expect(purges).toEqual([]);
  });

  it('rejects a body that is not { overrides }', async () => {
    const { save } = setup();
    for (const input of [undefined, null, 'x', {}, { overrides: 'x' }]) {
      await expect(save(input)).rejects.toMatchObject({ status: 400 });
    }
  });

  it('reports a failed purge, a throw or { success: false }, without throwing, and keeps the save', async () => {
    const thrown = setup();
    thrown.cache.failure = new Error('rate limited');
    const first = await thrown.save({ overrides: { shape: { radius: 2 } } });
    expect(first).toMatchObject({ saved: true, purge: { ok: false, error: 'rate limited' } });
    expect(thrown.memory.state()!.overrides).toMatchObject({ shape: { radius: 2 } });
    expect(thrown.memory.logged.join('\n')).toContain('error: Appearance saved but the cache purge failed');

    const refused = setup({ hooks: { purge: async () => ({ success: false, errors: [{ code: 1, message: 'not allowed' }] }) } });
    const second = await refused.save({ overrides: { shape: { radius: 2 } } });
    expect(second).toMatchObject({ saved: true, purge: { ok: false, error: 'not allowed' } });
  });

  it('gives up on a purge that never answers', async () => {
    vi.useFakeTimers();
    const { save, memory } = setup({ hooks: { purge: () => new Promise(() => {}) } });
    const pending = save({ overrides: { shape: { radius: 2 } } });
    await vi.advanceTimersByTimeAsync(PURGE_TIMEOUT_MS + 1);
    expect(await pending).toMatchObject({ saved: true, purge: { ok: false, error: expect.stringContaining('did not finish') } });
    expect(memory.state()).not.toBeNull();
  });

  it('fails the save when it cannot be stored, saying so', async () => {
    const { save, memory } = setup();
    memory.ctx.storage.appearance!.put = async () => {
      throw new Error('disk full');
    };
    await expect(save({ overrides: { shape: { radius: 2 } } })).rejects.toMatchObject({ status: 500, message: expect.stringContaining('disk full') });
  });
});

describe('the Google Fonts check on save', () => {
  const lora = { overrides: { text: { h1: { family: 'Lora', weight: 700, italic: true } } } };

  it('asks Google for each family the save changes, and saves when Google has it', async () => {
    const { save, memory } = setup({ fonts: () => ({ status: 200 }) });
    const result = await save(lora);
    expect(memory.requests).toEqual(['https://fonts.googleapis.com/css2?family=Lora:ital,wght@1,700&display=swap']);
    expect(result.fonts).toBe('checked');
    expect(memory.state()).not.toBeNull();
  });

  it('does not ask about what the site already uses', async () => {
    const { save, memory } = setup({ fonts: () => ({ status: 200 }) });
    const result = await save({ overrides: { colors: { primary: '#101010' } } });
    expect(memory.requests).toEqual([]);
    // Nothing needed asking, so the page has nothing to say about Google Fonts.
    expect(result.fonts).toBe('checked');
  });

  it('saves a family or weight Google does not have anyway, flagged, and leaves it out of the link', async () => {
    const { save, memory, purges, state } = setup({ fonts: () => ({ status: 400 }) });
    const result = await save(lora);
    expect(result).toMatchObject({
      saved: true,
      fonts: 'checked',
      unavailableFonts: [{ family: 'Lora', variants: [{ weight: 700, italic: true }] }],
    });
    // Stored with the choice, so the page and the site's reader both know.
    expect(memory.state()).toMatchObject({
      overrides: { text: { h1: { family: 'Lora', weight: 700, italic: true } } },
      unavailableFonts: [{ family: 'Lora', variants: [{ weight: 700, italic: true }] }],
    });
    expect(purges).toEqual([['appearance']]);
    expect(googleFontsHref(result.appearance)).not.toContain('Lora');
    expect(appearanceToCss(result.appearance)).toContain('--font-h1-family:"Cormorant Garamond",system-ui,sans-serif');
    // The page sees it again on load.
    expect((await state()).appearance.unavailableFonts).toEqual([{ family: 'Lora', variants: [{ weight: 700, italic: true }] }]);
  });

  it('flags only the families Google refused; the others still load', async () => {
    const { save } = setup({ fonts: (url) => ({ status: url.includes('Nowhere') ? 400 : 200 }) });
    const result = await save({ overrides: { text: { h1: { family: 'Nowhere Sans' }, body: { family: 'Lora' } } } });
    expect(result.unavailableFonts.map((request: { family: string }) => request.family)).toEqual(['Nowhere Sans']);
    expect(googleFontsHref(result.appearance)).toContain('family=Lora');
    expect(googleFontsHref(result.appearance)).not.toContain('Nowhere');
  });

  it('clears the flag when a later save no longer uses the font', async () => {
    const { save, memory } = setup({ fonts: () => ({ status: 400 }) });
    await save(lora);
    const result = await save({ overrides: { colors: { primary: '#101010' } } });
    expect(result.unavailableFonts).toEqual([]);
    expect(memory.state()!.unavailableFonts).toEqual([]);
  });

  it('saves anyway when the check cannot be made: a failed request, a server error, a hang or no network', async () => {
    for (const fonts of [() => new Error('offline'), () => ({ status: 503 })] as const) {
      const { save, memory } = setup({ fonts });
      expect(await save(lora)).toMatchObject({ saved: true, fonts: 'skipped', unavailableFonts: [] });
      expect(memory.state()).not.toBeNull();
    }
    const offline = setup();
    expect(await offline.save(lora)).toMatchObject({ saved: true, fonts: 'skipped' });

    vi.useFakeTimers();
    const hanging = setup({ fonts: () => 'hang' });
    const pending = hanging.save(lora);
    await vi.advanceTimersByTimeAsync(FONT_CHECK_TIMEOUT_MS + 1);
    expect(await pending).toMatchObject({ saved: true, fonts: 'skipped' });
  });

  it('does not check a family the theme serves itself', async () => {
    const { save, memory } = setup({ options: { ...sampleOptions, selfHostedFamilies: ['Lora'] }, fonts: () => ({ status: 400 }) });
    expect(await save(lora)).toMatchObject({ saved: true });
    expect(memory.requests).toEqual([]);
  });
});
