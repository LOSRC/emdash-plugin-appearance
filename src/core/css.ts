import { includesVariant } from './fonts';
import type { Appearance } from './types';
import { parseBoolean, parseColour, parseCssVar, parseFamily, parseNumber, parseRoleName, parseTextCase, parseWeight, RANGES } from './validate';

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
]);

/** A family in a `font-family` list: a generic keyword as it is, anything else in double quotes (the name holds no quote or backslash). */
function familyToken(name: string): string {
  return GENERIC_FAMILIES.has(name) ? name : `"${name}"`;
}

/** The chosen family, then the theme's own for this role, then the fallbacks, each once. A chosen font that fails to load drops to the theme's. */
function familyStack(family: string | null, themeFamily: string, fallbacks: string[]): string | null {
  // A chosen family that is not a valid name is passed over: the theme's own font is used.
  const names = [family, parseFamily(themeFamily), ...fallbacks.map((name) => parseFamily(name))].filter((name): name is string => name !== null);
  return names.length === 0 ? null : [...new Set(names)].map(familyToken).join(',');
}

/** Numbers as short decimals: `0.02`, not `0.020000000000000004`. */
function num(value: number): string {
  return String(Number(value.toFixed(4)));
}

/**
 * The appearance as one `:root{...}` rule of custom properties, ready to put in a `<style>` element:
 * `--color-<role>`, then for each text role `--font-<role>-family`, `-weight`, `-style`,
 * `-letter-spacing`, `-line-height`, `-text-transform`, `-color` and `-size` (a `var()` of the
 * theme's step), then `--radius`, `--border-width`, `--link-decoration`, `--link-hover-color`, `--button-radius` and
 * `--button-hover-color`.
 *
 * Every value is checked again as it is written. One that does not pass is left out, so an appearance
 * that was tampered with, or built by hand, cannot put anything but plain values into the stylesheet:
 * the output holds no `<`, no `>` and no `}` but the last.
 */
export function appearanceToCss(appearance: Appearance): string {
  const declarations: string[] = [];
  const add = (name: string, value: string | null) => {
    if (value !== null) declarations.push(`${name}:${value}`);
  };

  for (const [role, value] of Object.entries(appearance.colors)) {
    if (parseRoleName(role)) add(`--color-${role}`, parseColour(value));
  }

  for (const [role, style] of Object.entries(appearance.text)) {
    if (!parseRoleName(role)) continue;
    const prefix = `--font-${role}`;
    const weight = parseWeight(style.weight);
    // A chosen font Google did not serve (this family, weight and italic) is not asked for: the theme's own font stands in.
    const chosen = parseFamily(style.family);
    const unserved = chosen !== null && weight !== null && includesVariant(appearance.unavailableFonts, chosen, { weight, italic: style.italic === true });
    add(`${prefix}-family`, familyStack(unserved ? null : chosen, style.themeFamily, appearance.fallbackFamilies));
    add(`${prefix}-weight`, weight === null ? null : String(weight));
    const italic = parseBoolean(style.italic);
    add(`${prefix}-style`, italic === null ? null : italic ? 'italic' : 'normal');
    const letterSpacing = parseNumber(style.letterSpacing, RANGES.letterSpacing.min, RANGES.letterSpacing.max);
    add(`${prefix}-letter-spacing`, letterSpacing === null ? null : `${num(letterSpacing)}em`);
    const lineHeight = parseNumber(style.lineHeight, RANGES.lineHeight.min, RANGES.lineHeight.max);
    add(`${prefix}-line-height`, lineHeight === null ? null : num(lineHeight));
    add(`${prefix}-text-transform`, parseTextCase(style.textCase));
    add(`${prefix}-color`, parseColour(style.color));
    const stepVar = Object.prototype.hasOwnProperty.call(appearance.steps, style.size) ? parseCssVar(appearance.steps[style.size]) : null;
    add(`${prefix}-size`, stepVar === null ? null : `var(${stepVar})`);
  }

  const radius = parseNumber(appearance.shape.radius, RANGES.radius.min, RANGES.radius.max);
  add('--radius', radius === null ? null : `${num(radius)}px`);
  const borderWidth = parseNumber(appearance.shape.borderWidth, RANGES.borderWidth.min, RANGES.borderWidth.max);
  add('--border-width', borderWidth === null ? null : `${num(borderWidth)}px`);
  const underline = parseBoolean(appearance.links.underline);
  add('--link-decoration', underline === null ? null : underline ? 'underline' : 'none');
  add('--link-hover-color', parseColour(appearance.links.hoverColor));
  const buttonRadius = parseNumber(appearance.buttons.radius, RANGES.radius.min, RANGES.radius.max);
  add('--button-radius', buttonRadius === null ? null : `${num(buttonRadius)}px`);
  add('--button-hover-color', parseColour(appearance.buttons.hoverColor));

  return `:root{${declarations.join(';')}}`;
}
