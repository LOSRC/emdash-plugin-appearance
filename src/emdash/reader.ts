import { readAppearance } from '../core/reader';
import { OVERRIDES_ID, STORAGE_COLLECTION, type StoredAppearance } from '../core/storage-keys';
import type { Appearance, AppearanceOptions } from '../core/types';
import { PLUGIN_ID } from '../constants';

/**
 * The site's appearance: its declared defaults with Paul's saved choices over them. The plugin context
 * is not available in an Astro middleware, so this reaches the plugin's storage in-process through
 * `getDb` from `emdash/runtime`. Both imports are dynamic: nothing loads until it is called. Pass the
 * same options as the plugin got in `astro.config` (share them from one module).
 *
 * ```ts
 * // src/middleware.ts
 * import { getAppearance } from '@losrc/emdash-plugin-appearance';
 * import { appearanceOptions } from './appearance';
 *
 * export const onRequest = defineMiddleware(async (context, next) => {
 *   if (context.url.pathname.startsWith('/_emdash')) return next();
 *   context.locals.appearance = await getAppearance(appearanceOptions);
 *   return next();
 * });
 * ```
 *
 * It never throws for a storage problem: the page gets the defaults and the failure is logged, so a
 * database hiccup cannot take the site down. A bad declaration still throws: that is a mistake in the
 * site's code.
 */
export async function getAppearance(options: AppearanceOptions): Promise<Appearance> {
  let stored: StoredAppearance | null = null;
  try {
    const [{ getDb }, { PluginStorageRepository }] = await Promise.all([import('emdash/runtime'), import('emdash')]);
    const collection = new PluginStorageRepository<StoredAppearance>(await getDb(), PLUGIN_ID, STORAGE_COLLECTION, []);
    stored = await collection.get(OVERRIDES_ID);
  } catch (error) {
    console.error('Appearance: could not read the saved choices; using the site defaults.', error);
  }
  return readAppearance(options, stored);
}
