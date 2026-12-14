import { normaliseOptions, readOverrides, resolveAppearance } from './appearance';
import type { StoredAppearance } from './storage-keys';
import type { Appearance, AppearanceOptions } from './types';

/**
 * The appearance for a stored document: the site's declared defaults with the saved overrides over
 * them. Nothing stored, or a document that is damaged, gives the defaults. Pure: the plugin and the
 * site's reader both use it.
 */
export function readAppearance(options: AppearanceOptions, stored: StoredAppearance | unknown | null): Appearance {
  const normalised = normaliseOptions(options);
  const overrides = typeof stored === 'object' && stored !== null ? (stored as { overrides?: unknown }).overrides : null;
  return resolveAppearance(normalised, readOverrides(normalised, overrides));
}
