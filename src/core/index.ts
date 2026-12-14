/**
 * The appearance core, which works without EmDash: the declaration check, the merge of the site's
 * defaults with saved overrides, the CSS and the Google Fonts URL. Exported as
 * `@losrc/emdash-plugin-appearance/core`.
 */
export { checkOverrides, DEFAULT_CACHE_TAG, describeErrors, emptyOverrides, normaliseOptions, readOverrides, readUnavailableFonts, readUnknownFamilies, resolveAppearance } from './appearance';
export type { CheckResult, FieldError } from './appearance';
export { appearanceToCss } from './css';
export { familyHref, googleFontsHref, googleFontsRequests } from './fonts';
export { readAppearance } from './reader';
export { purgeFailure } from './purge';
export type { PurgeTags } from './purge';
export { parseColour, parseFamily, RANGES, TEXT_CASES, WEIGHTS } from './validate';
export type { TextCase } from './validate';
export type {
  Appearance,
  AppearanceOptions,
  ButtonStyle,
  ColourRoleDeclaration,
  FontRequest,
  FontVariant,
  NormalisedOptions,
  LinkStyle,
  Overrides,
  ResolvedTextStyle,
  Shape,
  StepDeclaration,
  TextRoleDeclaration,
  TextStyle,
} from './types';
