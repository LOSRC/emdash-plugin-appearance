/**
 * Package root: the EmDash plugin. A site lists `appearancePlugin({ ... })` in `emdash({ plugins: [...] })`;
 * EmDash then loads `createPlugin` from this module. The plugin gives the admin an Appearance page for
 * the site's colours, Google Fonts and text styles, stores the choices, and the site reads them with
 * `getAppearance()` and writes them as CSS with `appearanceToCss()`. The core, which works without
 * EmDash, is `@losrc/emdash-plugin-appearance/core`.
 *
 * This module is imported by Node when `astro.config` loads, so nothing here imports
 * `cloudflare:workers` at load.
 */
import { definePlugin, type PluginDescriptor } from 'emdash';
import { normaliseOptions } from './core/appearance';
import type { AppearanceOptions } from './core/types';
import { ADMIN_ENTRY, ADMIN_PAGES, PLUGIN_ID } from './constants';
import { buildPluginDefinition, PLUGIN_VERSION, type AppearancePluginHooks } from './plugin';

export { PLUGIN_ID, PLUGIN_VERSION };
export type { AppearancePluginHooks };
export { getAppearance } from './emdash/reader';
export { appearanceToCss } from './core/css';
export { googleFontsHref } from './core/fonts';
export { readAppearance } from './core/reader';
export { DEFAULT_CACHE_TAG } from './core/appearance';
export type {
  Appearance,
  AppearanceOptions,
  ButtonStyle,
  ColourRoleDeclaration,
  FontRequest,
  FontVariant,
  LinkStyle,
  Overrides,
  ResolvedTextStyle,
  Shape,
  StepDeclaration,
  TextRoleDeclaration,
  TextStyle,
} from './core/types';

/** The plugin descriptor for `emdash({ plugins: [appearancePlugin({ ... })] })`. Throws at once when the declaration is invalid. */
export function appearancePlugin(options: AppearanceOptions): PluginDescriptor<AppearanceOptions> {
  return {
    id: PLUGIN_ID,
    version: PLUGIN_VERSION,
    format: 'native',
    entrypoint: '@losrc/emdash-plugin-appearance',
    adminEntry: ADMIN_ENTRY,
    adminPages: ADMIN_PAGES.map((page) => ({ ...page })),
    options: normaliseOptions(options),
  };
}

/**
 * What EmDash calls with the descriptor's options. A site that must replace the cache purge or the
 * clock passes `hooks` from a small local module of its own.
 */
export function createPlugin(options: AppearanceOptions, hooks: AppearancePluginHooks = {}) {
  return definePlugin(buildPluginDefinition(options, hooks));
}

export default createPlugin;
