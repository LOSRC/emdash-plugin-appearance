/**
 * The admin page's logic that is not drawing: what the form holds, what it sends and how the server's
 * messages find their fields. Plain TypeScript with type-only imports, so the host bundles it with the
 * page and the tests run it in Node.
 */
import type { Appearance, LinkStyle, Shape, TextStyle } from '../core/types';

export interface FormValues {
  colors: Record<string, string>;
  text: Record<string, TextStyle>;
  shape: Shape;
  links: LinkStyle;
}

/** The editable fields of a resolved appearance, copied. */
export function formValues(appearance: Appearance): FormValues {
  const text: Record<string, TextStyle> = {};
  for (const [role, style] of Object.entries(appearance.text)) {
    text[role] = {
      family: style.family,
      weight: style.weight,
      italic: style.italic,
      letterSpacing: style.letterSpacing,
      lineHeight: style.lineHeight,
      textCase: style.textCase,
      color: style.color,
      size: style.size,
    };
  }
  return { colors: { ...appearance.colors }, text, shape: { ...appearance.shape }, links: { ...appearance.links } };
}

/** The body of a save. The server keeps only what differs from the site's defaults. */
export function saveBody(values: FormValues): { overrides: FormValues } {
  return { overrides: { colors: values.colors, text: values.text, shape: values.shape, links: values.links } };
}

/**
 * The server lists problems as `path: reason`. Those that name a field are shown by it; the rest
 * (Google Fonts not having a family, for one) are shown together.
 */
export function errorsByField(errors: string[]): { fields: Record<string, string>; general: string[] } {
  const fields: Record<string, string> = {};
  const general: string[] = [];
  for (const error of errors) {
    const match = /^((?:colors|text|shape|links)(?:\.[A-Za-z0-9-]+)+): (.*)$/.exec(error);
    if (match) fields[match[1]!] = match[2]!;
    else general.push(error);
  }
  return { fields, general };
}

/** What `<input type="color">` can show: `#rrggbb`. A colour it cannot show (`rgb()`, `hsl()`) gives black; the text box beside it still has the real value. */
export function toPickerHex(colour: string): string {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(colour.trim())?.[1]?.toLowerCase();
  if (!hex) return '#000000';
  if (hex.length === 3 || hex.length === 4) return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
  if (hex.length === 6 || hex.length === 8) return `#${hex.slice(0, 6)}`;
  return '#000000';
}
