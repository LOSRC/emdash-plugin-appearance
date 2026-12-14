import type { TextCase } from './validate';

/** One text role's style. `size` is the name of a step on the site's fluid type scale, never a raw size. */
export interface TextStyle {
  /** A Google Fonts family name. */
  family: string;
  /** A whole hundred, 100 to 900. */
  weight: number;
  italic: boolean;
  /** In em. */
  letterSpacing: number;
  /** Unitless. */
  lineHeight: number;
  textCase: TextCase;
  /** A colour: hex, `rgb()` or `hsl()`. */
  color: string;
  /** A step name from the options' `steps`. */
  size: string;
}

export interface Shape {
  /** Corner radius, in px. */
  radius: number;
  /** Border width, in px. */
  borderWidth: number;
}

export interface LinkStyle {
  underline: boolean;
  hoverColor: string;
}

/** Buttons: their corner radius (px) and the colour they take on hover. */
export interface ButtonStyle {
  radius: number;
  hoverColor: string;
}

/** One weight and italic combination of a family. */
export interface FontVariant {
  weight: number;
  italic: boolean;
}

/** One family and the weight and italic combinations asked of it. */
export interface FontRequest {
  family: string;
  variants: FontVariant[];
}

export interface ColourRoleDeclaration {
  /** Lower-case, hyphenated: becomes `--color-<role>`. */
  role: string;
  /** What the admin page calls it. */
  label: string;
  default: string;
}

export interface TextRoleDeclaration {
  /** Lower-case, hyphenated: becomes `--font-<role>-...`. */
  role: string;
  label: string;
  defaults: TextStyle;
}

export interface StepDeclaration {
  /** What a saved size refers to, such as `step-3`. */
  name: string;
  /** What the admin page calls it. Defaults to the name. */
  label?: string;
  /** The theme's custom property for it, such as `--step-3`. */
  var: string;
}

/**
 * What the site declares in `appearancePlugin({ ... })`. JSON-serialisable, because EmDash serialises
 * a plugin's options into a virtual module. The theme's own values are the defaults.
 */
export interface AppearanceOptions {
  colors: ColourRoleDeclaration[];
  textRoles: TextRoleDeclaration[];
  /** The steps of the site's fluid type scale a text role may use. */
  steps: StepDeclaration[];
  shape: Shape;
  links: LinkStyle;
  /** Buttons. `radius` is optional here: left out, it is the shape radius above. */
  buttons: { radius?: number; hoverColor: string };
  /** Generic or family names put after a chosen font, so a font that fails to load falls back. Default `system-ui`, `sans-serif`. */
  fallbackFamilies?: string[];
  /** Families the theme serves itself: never put in the Google Fonts link, never checked on save. */
  selfHostedFamilies?: string[];
  /** The cache tag saving purges; the site's pages carry it. Default `appearance`. */
  cacheTag?: string;
}

/** The declaration after {@link normaliseOptions}: every optional part has its value, so nothing needs a `!`. */
export type NormalisedOptions = Omit<AppearanceOptions, 'buttons' | 'fallbackFamilies' | 'selfHostedFamilies' | 'cacheTag'> & {
  buttons: ButtonStyle;
  fallbackFamilies: string[];
  selfHostedFamilies: string[];
  cacheTag: string;
};

/** What is stored: only what differs from the site's defaults. */
export interface Overrides {
  colors: Record<string, string>;
  text: Record<string, Partial<TextStyle>>;
  shape: Partial<Shape>;
  links: Partial<LinkStyle>;
  buttons: Partial<ButtonStyle>;
}

export interface ResolvedTextStyle extends TextStyle {
  /** The site's own family for this role, tried after the chosen one so a font that fails to load falls back to the theme's. */
  themeFamily: string;
  /** The weight and italic the site gives this role, so the theme font is loaded as the site uses it. */
  themeWeight: number;
  themeItalic: boolean;
}

/** The resolved choices, as the reader returns them: plain data, safe for `Astro.locals`. */
export interface Appearance {
  colors: Record<string, string>;
  text: Record<string, ResolvedTextStyle>;
  shape: Shape;
  links: LinkStyle;
  buttons: ButtonStyle;
  /** Step name to custom property. */
  steps: Record<string, string>;
  fallbackFamilies: string[];
  selfHostedFamilies: string[];
  /**
   * Weights and italics Google Fonts did not serve for a family it does know, as found when this was
   * saved. Left out of the Google Fonts link (the family is asked for without them, so Google gives its
   * nearest) and the family stays in the CSS stack.
   */
  unavailableFonts: FontRequest[];
  /**
   * Families Google Fonts does not know at all, as found when this was saved (a misspelling, or the
   * wrong case). Left out of the link and the CSS stack, so the role uses the site's own font.
   */
  unknownFamilies: string[];
}
