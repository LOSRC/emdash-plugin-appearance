import { normaliseOptions, readOverrides, readUnavailableFonts, readUnknownFamilies, resolveAppearance } from './appearance';
import type { StoredAppearance } from './storage-keys';
import type { Appearance, AppearanceOptions } from './types';

/**
 * The appearance for a stored document: the site's declared defaults with the saved overrides over
 * them. Nothing stored, or a document that is damaged, gives the defaults. Pure: the plugin and the
 * site's reader both use it.
 */
export function readAppearance(options: AppearanceOptions, stored: StoredAppearance | unknown | null): Appearance {
  const normalised = normaliseOptions(options);
  const document = typeof stored === 'object' && stored !== null ? (stored as { overrides?: unknown; unavailableFonts?: unknown; unknownFamilies?: unknown }) : {};
  return resolveAppearance(normalised, readOverrides(normalised, document.overrides), readUnavailableFonts(document.unavailableFonts), readUnknownFamilies(document.unknownFamilies));
}
