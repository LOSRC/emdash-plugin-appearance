import type { Appearance, AppearanceOptions, ButtonStyle, FontRequest, LinkStyle, NormalisedOptions, Overrides, Shape, TextStyle } from './types';
import {
  parseBoolean,
  parseColour,
  parseCssVar,
  parseFamily,
  parseNumber,
  parseRoleName,
  parseTextCase,
  parseWeight,
  RANGES,
} from './validate';

/** The default cache tag saving purges. */
export const DEFAULT_CACHE_TAG = 'appearance';
const DEFAULT_FALLBACK_FAMILIES = ['system-ui', 'sans-serif'];

export function emptyOverrides(): Overrides {
  return { colors: {}, text: {}, shape: {}, links: {}, buttons: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// ---------------------------------------------------------------------------------------------
// The field rules, one place: a field is a name, a parser, and the value it takes from a style
// ---------------------------------------------------------------------------------------------

type FieldParser<T> = (value: unknown, options: Pick<AppearanceOptions, 'steps'>) => T | null;

const TEXT_FIELDS: { [K in keyof TextStyle]: FieldParser<TextStyle[K]> } = {
  family: (v) => parseFamily(v),
  weight: (v) => parseWeight(v),
  italic: (v) => parseBoolean(v),
  letterSpacing: (v) => parseNumber(v, RANGES.letterSpacing.min, RANGES.letterSpacing.max),
  lineHeight: (v) => parseNumber(v, RANGES.lineHeight.min, RANGES.lineHeight.max),
  textCase: (v) => parseTextCase(v),
  color: (v) => parseColour(v),
  size: (v, options) => (typeof v === 'string' && options.steps.some((step) => step.name === v) ? v : null),
};

const SHAPE_FIELDS: { [K in keyof Shape]: FieldParser<Shape[K]> } = {
  radius: (v) => parseNumber(v, RANGES.radius.min, RANGES.radius.max),
  borderWidth: (v) => parseNumber(v, RANGES.borderWidth.min, RANGES.borderWidth.max),
};

const LINK_FIELDS: { [K in keyof LinkStyle]: FieldParser<LinkStyle[K]> } = {
  underline: (v) => parseBoolean(v),
  hoverColor: (v) => parseColour(v),
};

const BUTTON_FIELDS: { [K in keyof ButtonStyle]: FieldParser<ButtonStyle[K]> } = {
  radius: (v) => parseNumber(v, RANGES.radius.min, RANGES.radius.max),
  hoverColor: (v) => parseColour(v),
};

// ---------------------------------------------------------------------------------------------
// The site's declaration
// ---------------------------------------------------------------------------------------------

/**
 * Check the site's declaration and fill in what it leaves out. Throws one error naming every problem:
 * a bad declaration is a mistake in the site's `astro.config`, found when the site starts, not when
 * Paul saves.
 */
export function normaliseOptions(input: AppearanceOptions): NormalisedOptions {
  const problems: string[] = [];
  const raw = (isRecord(input) ? input : {}) as Partial<AppearanceOptions>;

  const steps = Array.isArray(raw.steps) ? raw.steps : [];
  if (steps.length === 0) problems.push('steps: declare at least one step of the fluid type scale');
  const seenSteps = new Set<string>();
  const cleanSteps = steps.flatMap((step) => {
    const name = parseRoleName(step?.name);
    const cssVar = parseCssVar(step?.var);
    if (!name || !cssVar) {
      problems.push(`step "${String(step?.name)}": needs a lower-case name and a custom property such as --step-3`);
      return [];
    }
    if (seenSteps.has(name)) problems.push(`step "${name}" is declared twice`);
    seenSteps.add(name);
    return [{ name, label: typeof step.label === 'string' && step.label ? step.label : name, var: cssVar }];
  });

  const seenColours = new Set<string>();
  const colors = (Array.isArray(raw.colors) ? raw.colors : []).flatMap((colour) => {
    const role = parseRoleName(colour?.role);
    if (!role) {
      problems.push(`colour role "${String(colour?.role)}": the name must be lower-case letters, digits and hyphens`);
      return [];
    }
    if (seenColours.has(role)) problems.push(`colour role "${role}" is declared twice`);
    seenColours.add(role);
    const value = parseColour(colour.default);
    if (!value) problems.push(`colour role "${role}": the default must be a hex, rgb() or hsl() colour`);
    return value ? [{ role, label: colour.label || role, default: value }] : [];
  });

  const seenText = new Set<string>();
  const textRoles = (Array.isArray(raw.textRoles) ? raw.textRoles : []).flatMap((entry) => {
    const role = parseRoleName(entry?.role);
    if (!role) {
      problems.push(`text role "${String(entry?.role)}": the name must be lower-case letters, digits and hyphens`);
      return [];
    }
    if (seenText.has(role)) problems.push(`text role "${role}" is declared twice`);
    seenText.add(role);
    const defaults: Partial<TextStyle> = {};
    for (const key of Object.keys(TEXT_FIELDS) as (keyof TextStyle)[]) {
      const parsed = (TEXT_FIELDS[key] as FieldParser<unknown>)(entry.defaults?.[key], { steps: cleanSteps });
      if (parsed === null) problems.push(`text role "${role}": the default ${key} is missing or invalid`);
      else (defaults as Record<string, unknown>)[key] = parsed;
    }
    return [{ role, label: entry.label || role, defaults: defaults as TextStyle }];
  });

  const shape = {} as Shape;
  for (const key of Object.keys(SHAPE_FIELDS) as (keyof Shape)[]) {
    const parsed = SHAPE_FIELDS[key](raw.shape?.[key], { steps: cleanSteps });
    if (parsed === null) problems.push(`shape.${key}: the default is missing or out of range`);
    else shape[key] = parsed;
  }
  const links = {} as LinkStyle;
  for (const key of Object.keys(LINK_FIELDS) as (keyof LinkStyle)[]) {
    const parsed = (LINK_FIELDS[key] as FieldParser<unknown>)(raw.links?.[key], { steps: cleanSteps });
    if (parsed === null) problems.push(`links.${key}: the default is missing or invalid`);
    else (links as unknown as Record<string, unknown>)[key] = parsed;
  }

  // A button's radius is the shape radius unless the site declares its own.
  const buttonDefaults = { radius: raw.buttons?.radius ?? shape.radius, hoverColor: raw.buttons?.hoverColor };
  const buttons = {} as ButtonStyle;
  for (const key of Object.keys(BUTTON_FIELDS) as (keyof ButtonStyle)[]) {
    const parsed = (BUTTON_FIELDS[key] as FieldParser<unknown>)(buttonDefaults[key], { steps: cleanSteps });
    if (parsed === null) problems.push(`buttons.${key}: the default is missing or invalid`);
    else (buttons as unknown as Record<string, unknown>)[key] = parsed;
  }

  const fallbackFamilies = raw.fallbackFamilies ?? DEFAULT_FALLBACK_FAMILIES;
  if (!Array.isArray(raw.fallbackFamilies ?? []) || !fallbackFamilies.every((name) => parseFamily(name) !== null)) {
    problems.push('fallbackFamilies: each must be a font name or generic family made of letters, digits, spaces and hyphens');
  }
  const selfHosted = raw.selfHostedFamilies ?? [];
  if (!Array.isArray(selfHosted) || !selfHosted.every((name) => parseFamily(name) !== null)) {
    problems.push('selfHostedFamilies: each must be a font family name made of letters, digits, spaces and hyphens');
  }
  const cacheTag = raw.cacheTag ?? DEFAULT_CACHE_TAG;
  if (typeof cacheTag !== 'string' || !/^[A-Za-z0-9._:-]{1,100}$/.test(cacheTag)) {
    problems.push('cacheTag: letters, digits and . _ : - only');
  }

  if (problems.length > 0) throw new Error(`Invalid appearance options:\n- ${problems.join('\n- ')}`);
  return {
    colors,
    textRoles,
    steps: cleanSteps,
    shape,
    links,
    buttons,
    fallbackFamilies: fallbackFamilies.map((name) => parseFamily(name)!),
    selfHostedFamilies: selfHosted.map((name) => parseFamily(name)!),
    cacheTag,
  };
}

// ---------------------------------------------------------------------------------------------
// Reading what is stored
// ---------------------------------------------------------------------------------------------

// Keys are matched with `Object.hasOwn` wherever they come from a request or a stored document: `in`
// and a plain lookup also find what every object inherits (`constructor`, `toString`, `__proto__`).

/** Keep the fields of `stored` that parse; the rest are dropped without a word. */
function pickFields<T extends object>(
  fields: { [K in keyof T]: FieldParser<T[K]> },
  stored: unknown,
  options: Pick<AppearanceOptions, 'steps'>,
): Partial<T> {
  const picked: Partial<T> = {};
  if (!isRecord(stored)) return picked;
  for (const key of Object.keys(fields) as (keyof T)[]) {
    if (!Object.hasOwn(stored, key)) continue;
    const parsed = fields[key](stored[key as string], options);
    if (parsed !== null) picked[key] = parsed;
  }
  return picked;
}

/**
 * The overrides in storage, made safe: unknown roles, unknown fields and invalid values are dropped, so
 * a stored document that is damaged, or was saved against an older declaration, never reaches the CSS.
 */
export function readOverrides(options: NormalisedOptions, stored: unknown): Overrides {
  const overrides = emptyOverrides();
  if (!isRecord(stored)) return overrides;
  if (isRecord(stored.colors)) {
    for (const { role } of options.colors) {
      const value = Object.hasOwn(stored.colors, role) ? parseColour(stored.colors[role]) : null;
      if (value) overrides.colors[role] = value;
    }
  }
  if (isRecord(stored.text)) {
    for (const { role } of options.textRoles) {
      const picked = pickFields(TEXT_FIELDS, Object.hasOwn(stored.text, role) ? stored.text[role] : undefined, options);
      if (Object.keys(picked).length > 0) overrides.text[role] = picked;
    }
  }
  overrides.shape = pickFields(SHAPE_FIELDS, stored.shape, options);
  overrides.links = pickFields(LINK_FIELDS, stored.links, options);
  overrides.buttons = pickFields(BUTTON_FIELDS, stored.buttons, options);
  return overrides;
}

/**
 * The fonts a save recorded as not served by Google, made safe the same way as the overrides: anything
 * that is not a valid family and weight is dropped.
 */
export function readUnavailableFonts(stored: unknown): FontRequest[] {
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((entry): FontRequest[] => {
    if (!isRecord(entry) || !Array.isArray(entry.variants)) return [];
    const family = parseFamily(entry.family);
    if (!family) return [];
    const variants = entry.variants.flatMap((variant) => {
      const weight = isRecord(variant) ? parseWeight(variant.weight) : null;
      return weight === null ? [] : [{ weight, italic: isRecord(variant) && variant.italic === true }];
    });
    return variants.length > 0 ? [{ family, variants }] : [];
  });
}

/**
 * The fonts a save recorded as not known to Google Fonts at all, made safe the same way: anything that
 * is not a valid family name is dropped.
 */
export function readUnknownFamilies(stored: unknown): string[] {
  if (!Array.isArray(stored)) return [];
  return [...new Set(stored.flatMap((entry) => parseFamily(entry) ?? []))];
}

/**
 * The site's defaults with the overrides over them: every field has a value. `unavailableFonts` and
 * `unknownFamilies` are what Google Fonts did not serve when the overrides were saved (see
 * {@link readUnavailableFonts} and {@link readUnknownFamilies}).
 */
export function resolveAppearance(
  options: NormalisedOptions,
  overrides: Overrides,
  unavailableFonts: FontRequest[] = [],
  unknownFamilies: string[] = [],
): Appearance {
  const colors: Appearance['colors'] = {};
  for (const colour of options.colors) colors[colour.role] = (Object.hasOwn(overrides.colors, colour.role) ? overrides.colors[colour.role] : undefined) ?? colour.default;
  const text: Appearance['text'] = {};
  for (const entry of options.textRoles) {
    text[entry.role] = {
      ...entry.defaults,
      ...(Object.hasOwn(overrides.text, entry.role) ? overrides.text[entry.role] : undefined),
      themeFamily: entry.defaults.family,
      themeWeight: entry.defaults.weight,
      themeItalic: entry.defaults.italic,
    };
  }
  return {
    colors,
    text,
    shape: { ...options.shape, ...overrides.shape },
    links: { ...options.links, ...overrides.links },
    buttons: { ...options.buttons, ...overrides.buttons },
    steps: Object.fromEntries(options.steps.map((step) => [step.name, step.var])),
    fallbackFamilies: options.fallbackFamilies,
    selfHostedFamilies: options.selfHostedFamilies,
    unavailableFonts,
    unknownFamilies,
  };
}

// ---------------------------------------------------------------------------------------------
// Checking what is being saved
// ---------------------------------------------------------------------------------------------

/** One problem with what a save sent. `path` is the dotted name of the field (`text.h1.family`), or empty when it is about the whole body. */
export interface FieldError {
  path: string;
  message: string;
}

export type CheckResult = { ok: true; overrides: Overrides } | { ok: false; errors: FieldError[] };

/** The errors as one line each, `path: message`. */
export function describeErrors(errors: FieldError[]): string {
  return errors.map((error) => (error.path ? `${error.path}: ${error.message}` : error.message)).join('; ');
}

/** Check one section's fields. Reports every bad or unknown field; returns the good ones that differ from `defaults`. */
function checkFields<T extends object>(
  path: string,
  fields: { [K in keyof T]: FieldParser<T[K]> },
  input: unknown,
  defaults: T,
  options: NormalisedOptions,
  errors: FieldError[],
): Partial<T> {
  const picked: Partial<T> = {};
  if (!isRecord(input)) {
    errors.push({ path, message: 'expected an object' });
    return picked;
  }
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(fields, key)) {
      errors.push({ path: `${path}.${key}`, message: 'not a setting' });
      continue;
    }
    const field = key as keyof T;
    const parsed = fields[field](input[key], options);
    if (parsed === null) errors.push({ path: `${path}.${key}`, message: 'invalid value' });
    else if (parsed !== defaults[field]) picked[field] = parsed;
  }
  return picked;
}

/**
 * Validate what a save sends: the complete set of overrides, which replaces what is stored. Every bad
 * value is reported, and nothing is saved unless all are good. A value equal to the site's default is
 * left out, so that setting follows the site again if the site's default changes.
 */
export function checkOverrides(options: NormalisedOptions, input: unknown): CheckResult {
  const errors: FieldError[] = [];
  const overrides = emptyOverrides();
  if (!isRecord(input)) return { ok: false, errors: [{ path: '', message: 'Expected an object of overrides.' }] };

  for (const key of Object.keys(input)) {
    if (!['colors', 'text', 'shape', 'links', 'buttons'].includes(key)) errors.push({ path: key, message: 'not a section' });
  }

  if (input.colors !== undefined) {
    if (!isRecord(input.colors)) errors.push({ path: 'colors', message: 'expected an object' });
    else {
      for (const [role, value] of Object.entries(input.colors)) {
        const declared = options.colors.find((colour) => colour.role === role);
        if (!declared) {
          errors.push({ path: `colors.${role}`, message: 'not a colour role of this site' });
          continue;
        }
        const colour = parseColour(value);
        if (!colour) errors.push({ path: `colors.${role}`, message: 'not a hex, rgb() or hsl() colour' });
        else if (colour !== declared.default) overrides.colors[role] = colour;
      }
    }
  }

  if (input.text !== undefined) {
    if (!isRecord(input.text)) errors.push({ path: 'text', message: 'expected an object' });
    else {
      for (const [role, style] of Object.entries(input.text)) {
        const declared = options.textRoles.find((entry) => entry.role === role);
        if (!declared) {
          errors.push({ path: `text.${role}`, message: 'not a text role of this site' });
          continue;
        }
        const picked = checkFields(`text.${role}`, TEXT_FIELDS, style, declared.defaults, options, errors);
        overrides.text[role] = picked;
      }
    }
  }

  if (input.shape !== undefined) overrides.shape = checkFields('shape', SHAPE_FIELDS, input.shape, options.shape, options, errors);
  if (input.links !== undefined) overrides.links = checkFields('links', LINK_FIELDS, input.links, options.links, options, errors);
  if (input.buttons !== undefined) overrides.buttons = checkFields('buttons', BUTTON_FIELDS, input.buttons, options.buttons, options, errors);

  if (errors.length > 0) return { ok: false, errors };
  for (const role of Object.keys(overrides.text)) {
    if (Object.keys(overrides.text[role]!).length === 0) delete overrides.text[role];
  }
  return { ok: true, overrides };
}
