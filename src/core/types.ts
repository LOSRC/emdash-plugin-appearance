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
  /** Generic or family names put after a chosen font, so a font that fails to load falls back. Default `system-ui`, `sans-serif`. */
  fallbackFamilies?: string[];
  /** Families the theme serves itself: never put in the Google Fonts link, never checked on save. */
  selfHostedFamilies?: string[];
  /** The cache tag saving purges; the site's pages carry it. Default `appearance`. */
  cacheTag?: string;
}

/** What is stored: only what differs from the site's defaults. */
export interface Overrides {
  colors: Record<string, string>;
  text: Record<string, Partial<TextStyle>>;
  shape: Partial<Shape>;
  links: Partial<LinkStyle>;
}

export interface ResolvedTextStyle extends TextStyle {
  /** The site's own family for this role, tried after the chosen one so a font that fails to load falls back to the theme's. */
  themeFamily: string;
}

/** The resolved choices, as the reader returns them: plain data, safe for `Astro.locals`. */
export interface Appearance {
  colors: Record<string, string>;
  text: Record<string, ResolvedTextStyle>;
  shape: Shape;
  links: LinkStyle;
  /** Step name to custom property. */
  steps: Record<string, string>;
  fallbackFamilies: string[];
  selfHostedFamilies: string[];
}
