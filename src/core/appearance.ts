import type { Appearance, AppearanceOptions, LinkStyle, Overrides, Shape, TextStyle } from './types';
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
  return { colors: {}, text: {}, shape: {}, links: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// ---------------------------------------------------------------------------------------------
// The field rules, one place: a field is a name, a parser, and the value it takes from a style
// ---------------------------------------------------------------------------------------------

type FieldParser<T> = (value: unknown, options: AppearanceOptions) => T | null;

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

// ---------------------------------------------------------------------------------------------
// The site's declaration
// ---------------------------------------------------------------------------------------------

/**
 * Check the site's declaration and fill in what it leaves out. Throws one error naming every problem:
 * a bad declaration is a mistake in the site's `astro.config`, found when the site starts, not when
 * Paul saves.
 */
export function normaliseOptions(input: AppearanceOptions): AppearanceOptions {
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
      const parsed = (TEXT_FIELDS[key] as FieldParser<unknown>)(entry.defaults?.[key], { ...raw, steps: cleanSteps } as AppearanceOptions);
      if (parsed === null) problems.push(`text role "${role}": the default ${key} is missing or invalid`);
      else (defaults as Record<string, unknown>)[key] = parsed;
    }
    return [{ role, label: entry.label || role, defaults: defaults as TextStyle }];
  });

  const shape = {} as Shape;
  for (const key of Object.keys(SHAPE_FIELDS) as (keyof Shape)[]) {
    const parsed = SHAPE_FIELDS[key](raw.shape?.[key], raw as AppearanceOptions);
    if (parsed === null) problems.push(`shape.${key}: the default is missing or out of range`);
    else shape[key] = parsed;
  }
  const links = {} as LinkStyle;
  for (const key of Object.keys(LINK_FIELDS) as (keyof LinkStyle)[]) {
    const parsed = (LINK_FIELDS[key] as FieldParser<unknown>)(raw.links?.[key], raw as AppearanceOptions);
    if (parsed === null) problems.push(`links.${key}: the default is missing or invalid`);
    else (links as unknown as Record<string, unknown>)[key] = parsed;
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
    fallbackFamilies: fallbackFamilies.map((name) => parseFamily(name)!),
    selfHostedFamilies: selfHosted.map((name) => parseFamily(name)!),
    cacheTag,
  };
}

// ---------------------------------------------------------------------------------------------
// Reading what is stored
// ---------------------------------------------------------------------------------------------

/** Keep the fields of `stored` that parse; the rest are dropped without a word. */
function pickFields<T extends object>(
  fields: { [K in keyof T]: FieldParser<T[K]> },
  stored: unknown,
  options: AppearanceOptions,
): Partial<T> {
  const picked: Partial<T> = {};
  if (!isRecord(stored)) return picked;
  for (const key of Object.keys(fields) as (keyof T)[]) {
    if (!(key in stored)) continue;
    const parsed = fields[key](stored[key as string], options);
    if (parsed !== null) picked[key] = parsed;
  }
  return picked;
}

/**
 * The overrides in storage, made safe: unknown roles, unknown fields and invalid values are dropped, so
 * a stored document that is damaged, or was saved against an older declaration, never reaches the CSS.
 */
export function readOverrides(options: AppearanceOptions, stored: unknown): Overrides {
  const overrides = emptyOverrides();
  if (!isRecord(stored)) return overrides;
  if (isRecord(stored.colors)) {
    for (const { role } of options.colors) {
      const value = parseColour(stored.colors[role]);
      if (value) overrides.colors[role] = value;
    }
  }
  if (isRecord(stored.text)) {
    for (const { role } of options.textRoles) {
      const picked = pickFields(TEXT_FIELDS, stored.text[role], options);
      if (Object.keys(picked).length > 0) overrides.text[role] = picked;
    }
  }
  overrides.shape = pickFields(SHAPE_FIELDS, stored.shape, options);
  overrides.links = pickFields(LINK_FIELDS, stored.links, options);
  return overrides;
}

/** The site's defaults with the overrides over them: every field has a value. */
export function resolveAppearance(options: AppearanceOptions, overrides: Overrides): Appearance {
  const colors: Appearance['colors'] = {};
  for (const colour of options.colors) colors[colour.role] = overrides.colors[colour.role] ?? colour.default;
  const text: Appearance['text'] = {};
  for (const entry of options.textRoles) {
    text[entry.role] = { ...entry.defaults, ...overrides.text[entry.role], themeFamily: entry.defaults.family };
  }
  return {
    colors,
    text,
    shape: { ...options.shape, ...overrides.shape },
    links: { ...options.links, ...overrides.links },
    steps: Object.fromEntries(options.steps.map((step) => [step.name, step.var])),
    fallbackFamilies: options.fallbackFamilies ?? DEFAULT_FALLBACK_FAMILIES,
    selfHostedFamilies: options.selfHostedFamilies ?? [],
  };
}

// ---------------------------------------------------------------------------------------------
// Checking what is being saved
// ---------------------------------------------------------------------------------------------

export type CheckResult = { ok: true; overrides: Overrides } | { ok: false; errors: string[] };

/** Check one section's fields. Reports every bad or unknown field; returns the good ones that differ from `defaults`. */
function checkFields<T extends object>(
  path: string,
  fields: { [K in keyof T]: FieldParser<T[K]> },
  input: unknown,
  defaults: T,
  options: AppearanceOptions,
  errors: string[],
): Partial<T> {
  const picked: Partial<T> = {};
  if (!isRecord(input)) {
    errors.push(`${path}: expected an object`);
    return picked;
  }
  for (const key of Object.keys(input)) {
    if (!(key in fields)) {
      errors.push(`${path}.${key}: not a setting`);
      continue;
    }
    const field = key as keyof T;
    const parsed = fields[field](input[key], options);
    if (parsed === null) errors.push(`${path}.${key}: invalid value`);
    else if (parsed !== defaults[field]) picked[field] = parsed;
  }
  return picked;
}

/**
 * Validate what a save sends: the complete set of overrides, which replaces what is stored. Every bad
 * value is reported, and nothing is saved unless all are good. A value equal to the site's default is
 * left out, so that setting follows the site again if the site's default changes.
 */
export function checkOverrides(options: AppearanceOptions, input: unknown): CheckResult {
  const errors: string[] = [];
  const overrides = emptyOverrides();
  if (!isRecord(input)) return { ok: false, errors: ['Expected an object of overrides.'] };

  for (const key of Object.keys(input)) {
    if (!['colors', 'text', 'shape', 'links'].includes(key)) errors.push(`${key}: not a section`);
  }

  if (input.colors !== undefined) {
    if (!isRecord(input.colors)) errors.push('colors: expected an object');
    else {
      for (const [role, value] of Object.entries(input.colors)) {
        const declared = options.colors.find((colour) => colour.role === role);
        if (!declared) {
          errors.push(`colors.${role}: not a colour role of this site`);
          continue;
        }
        const colour = parseColour(value);
        if (!colour) errors.push(`colors.${role}: not a hex, rgb() or hsl() colour`);
        else if (colour !== declared.default) overrides.colors[role] = colour;
      }
    }
  }

  if (input.text !== undefined) {
    if (!isRecord(input.text)) errors.push('text: expected an object');
    else {
      for (const [role, style] of Object.entries(input.text)) {
        const declared = options.textRoles.find((entry) => entry.role === role);
        if (!declared) {
          errors.push(`text.${role}: not a text role of this site`);
          continue;
        }
        const picked = checkFields(`text.${role}`, TEXT_FIELDS, style, declared.defaults, options, errors);
        overrides.text[role] = picked;
      }
    }
  }

  if (input.shape !== undefined) overrides.shape = checkFields('shape', SHAPE_FIELDS, input.shape, options.shape, options, errors);
  if (input.links !== undefined) overrides.links = checkFields('links', LINK_FIELDS, input.links, options.links, options, errors);

  if (errors.length > 0) return { ok: false, errors };
  for (const role of Object.keys(overrides.text)) {
    if (Object.keys(overrides.text[role]!).length === 0) delete overrides.text[role];
  }
  return { ok: true, overrides };
}
