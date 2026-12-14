/**
 * Where the plugin keeps its document. One module, so the plugin (through the plugin context) and the
 * site's reader (through the storage repository) cannot drift apart.
 */

/** The storage collection the plugin declares. */
export const STORAGE_COLLECTION = 'appearance';
/** The document in it that holds the overrides. */
export const OVERRIDES_ID = 'overrides';

/** What is stored: the overrides, and when they were saved. */
export interface StoredAppearance {
  overrides: unknown;
  updatedAt: string;
}
