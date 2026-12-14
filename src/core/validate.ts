/**
 * Every value the plugin lets into CSS passes through one of these. They are the injection guard:
 * a value is either returned in a form made only of characters that cannot end a declaration, a
 * string or a `<style>` element, or it is rejected with `null`.
 */

/** A number token: `10`, `-0.5`, `.5`, `12.5`. */
const NUMBER = '-?(?:\\d+\\.?\\d*|\\.\\d+)';
/** A colour component: a number, optionally a percentage (or an angle in degrees). */
const PART = `${NUMBER}(?:%|deg)?`;
/** Components separated by commas, with an optional fourth (alpha) after a comma: `rgb(10, 20, 30)`, `rgba(10, 20, 30, 0.5)`. */
const COMMA_SYNTAX = `${PART}(?:\\s*,\\s*${PART}){2}(?:\\s*,\\s*${PART})?`;
/** Components separated by spaces, with an optional alpha after a slash: `rgb(10 20 30)`, `rgb(10 20 30 / 0.5)`. */
const SPACE_SYNTAX = `${PART}(?:\\s+${PART}){2}(?:\\s*/\\s*${PART})?`;
/** One syntax or the other, never a mix. */
const FUNCTION_COLOUR = new RegExp(`^(?:rgba?|hsla?)\\(\\s*(?:${COMMA_SYNTAX}|${SPACE_SYNTAX})\\s*\\)$`, 'i');
const HEX_COLOUR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * A colour as CSS takes it: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or `rgb()`, `rgba()`, `hsl()` or
 * `hsla()` with numeric components, either comma-separated (alpha after a comma) or space-separated
 * (alpha after a slash), never mixed. Keywords, `var()`, `url()` and anything else are refused. Hex is
 * lower-cased; the rest is kept as written, trimmed.
 */
/** The longest colour string accepted. */
export const MAX_COLOUR_LENGTH = 64;

export function parseColour(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  // No colour this accepts is longer than this; the cap also keeps the
  // function-colour pattern from backtracking on a very long input.
  if (text.length > MAX_COLOUR_LENGTH) return null;
  if (HEX_COLOUR.test(text)) return text.toLowerCase();
  if (FUNCTION_COLOUR.test(text)) return text;
  return null;
}

/** The longest family name accepted. Google's longest is well under it. */
const MAX_FAMILY_LENGTH = 60;

/**
 * A Google Fonts family name: letters, digits, spaces and hyphens, one to 60 characters, with runs of
 * spaces tidied to one. Nothing that could close a string or a rule.
 */
export function parseFamily(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().replace(/ +/g, ' ');
  if (name.length === 0 || name.length > MAX_FAMILY_LENGTH) return null;
  return /^[A-Za-z0-9][A-Za-z0-9 -]*$/.test(name) ? name : null;
}

/** A finite number from `min` to `max`, both included. */
export function parseNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value >= min && value <= max ? value : null;
}

/** The font weights Google Fonts serves: the whole hundreds from 100 to 900. */
export const WEIGHTS: readonly number[] = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export function parseWeight(value: unknown): number | null {
  return typeof value === 'number' && WEIGHTS.includes(value) ? value : null;
}

export const TEXT_CASES = ['none', 'uppercase', 'lowercase', 'capitalize'] as const;
export type TextCase = (typeof TEXT_CASES)[number];

export function parseTextCase(value: unknown): TextCase | null {
  return typeof value === 'string' && (TEXT_CASES as readonly string[]).includes(value) ? (value as TextCase) : null;
}

export function parseBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

/** A role or step name: lower-case letters, digits and hyphens, starting with a letter. It becomes part of a CSS variable name. */
export function parseRoleName(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(value) ? value : null;
}

/** A custom property name: `--` then lower-case letters, digits and hyphens. */
export function parseCssVar(value: unknown): string | null {
  return typeof value === 'string' && /^--[a-z0-9][a-z0-9-]{0,59}$/.test(value) ? value : null;
}

export const RANGES = {
  letterSpacing: { min: -0.1, max: 0.5 },
  lineHeight: { min: 0.8, max: 3 },
  radius: { min: 0, max: 64 },
  borderWidth: { min: 0, max: 12 },
} as const;
