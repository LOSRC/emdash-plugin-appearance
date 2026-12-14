/**
 * Where the plugin keeps its document. One module, so the plugin (through the plugin context) and the
 * site's reader (through the storage repository) cannot drift apart.
 */
import type { FontRequest } from './types';

/** The storage collection the plugin declares. */
export const STORAGE_COLLECTION = 'appearance';
/** The document in it that holds the overrides. */
export const OVERRIDES_ID = 'overrides';

/**
 * What is stored: the overrides, when they were saved, and what Google Fonts did not serve when they
 * were saved (a save is never refused for it; the site leaves it out instead): weights and italics of
 * families it knows, and families it does not know at all. Absent in a document saved before the flags
 * existed.
 */
export interface StoredAppearance {
  overrides: unknown;
  updatedAt: string;
  unavailableFonts?: FontRequest[];
  unknownFamilies?: string[];
}
