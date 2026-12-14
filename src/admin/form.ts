/**
 * The admin page's logic that is not drawing: what the form holds, what it sends and how the server's
 * messages find their fields. Plain TypeScript with type-only imports, so the host bundles it with the
 * page and the tests run it in Node.
 */
import type { FieldError } from '../core/appearance';
import type { Appearance, ButtonStyle, FontRequest, LinkStyle, Shape, TextStyle } from '../core/types';

export interface FormValues {
  colors: Record<string, string>;
  text: Record<string, TextStyle>;
  shape: Shape;
  links: LinkStyle;
  buttons: ButtonStyle;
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
  return { colors: { ...appearance.colors }, text, shape: { ...appearance.shape }, links: { ...appearance.links }, buttons: { ...appearance.buttons } };
}

/** The body of a save. The server keeps only what differs from the site's defaults. */
export function saveBody(values: FormValues): { overrides: FormValues } {
  return { overrides: { colors: values.colors, text: values.text, shape: values.shape, links: values.links, buttons: values.buttons } };
}

/** The form's fields a server error can name. */
const FIELD_PATH = /^(?:colors|text|shape|links|buttons)(?:\.[A-Za-z0-9-]+)+$/;

/**
 * The server lists problems as `{ path, message }`. Those whose path names a field are shown by it;
 * the rest are shown together.
 */
export function errorsByField(errors: FieldError[]): { fields: Record<string, string>; general: string[] } {
  const fields: Record<string, string> = {};
  const general: string[] = [];
  for (const error of errors) {
    if (FIELD_PATH.test(error.path)) fields[error.path] = error.message;
    else general.push(error.path ? `${error.path}: ${error.message}` : error.message);
  }
  return { fields, general };
}

export interface ApiFailure {
  status: number;
  message: string;
  /** The `{ path, message }` list of a rejected save; empty for any other failure. */
  errors: FieldError[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What went wrong in a failed plugin route response, from its status and parsed JSON body (null when the body was not JSON). */
export function readFailure(status: number, body: unknown, fallback: string): ApiFailure {
  // EmDash answers 403 when the signed-in user's role is below the route's permission.
  if (status === 403) return { status, message: "You don't have access to Appearance.", errors: [] };
  const error = isRecord(body) && isRecord(body.error) ? body.error : {};
  const message = typeof error.message === 'string' && error.message ? error.message : fallback;
  const listed = isRecord(error.details) && Array.isArray(error.details.errors) ? error.details.errors : [];
  const errors = listed.filter((entry): entry is FieldError => isRecord(entry) && typeof entry.path === 'string' && typeof entry.message === 'string');
  return { status, message, errors };
}

const describeVariant = (variant: { weight: number; italic: boolean }) => (variant.italic ? `${variant.weight} italic` : `${variant.weight} weight`);

/** A family name with each word capitalised, which is how Google writes most of them. */
const titleCase = (name: string) => name.replace(/(^|[ -])([a-z])/g, (_, before: string, letter: string) => `${before}${letter.toUpperCase()}`);

/** One sentence for each font Google Fonts did not serve when the appearance was saved. */
export function unavailableFontsNotice(unavailable: FontRequest[], unknownFamilies: string[]): string[] {
  const unknown = unknownFamilies.map((family) => {
    const suggestion = titleCase(family);
    const hint = suggestion === family ? 'check the spelling; names are case-sensitive. A few families have no regular weight: try another weight' : `names are case-sensitive, e.g. '${suggestion}'`;
    return `Google Fonts doesn't know '${family}' (${hint}); the site's own font is used instead.`;
  });
  const variants = unavailable.map((request) => {
    const missing = [...request.variants].sort((a, b) => a.weight - b.weight || Number(a.italic) - Number(b.italic)).map(describeVariant);
    return `${request.family} has no ${missing.join(', ')} on Google Fonts; its regular weight is used instead.`;
  });
  return [...unknown, ...variants];
}

/** What `<input type="color">` can show: `#rrggbb`. A colour it cannot show (`rgb()`, `hsl()`) gives black; the text box beside it still has the real value. */
export function toPickerHex(colour: string): string {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(colour.trim())?.[1]?.toLowerCase();
  if (!hex) return '#000000';
  if (hex.length === 3 || hex.length === 4) return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
  if (hex.length === 6 || hex.length === 8) return `#${hex.slice(0, 6)}`;
  return '#000000';
}
