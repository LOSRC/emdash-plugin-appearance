import type { Appearance, FontRequest, FontVariant } from './types';
import { parseFamily, parseWeight } from './validate';

const CSS2 = 'https://fonts.googleapis.com/css2';

/**
 * Every Google family in use and what is asked of each, in alphabetical order. Self-hosted families,
 * and any family or weight that is not valid, are left out. This is what a save asks Google about, so
 * it still holds the fonts an earlier save found Google does not serve; {@link googleFontsHref} is
 * the one that leaves those out.
 */
export function googleFontsRequests(appearance: Appearance): FontRequest[] {
  const selfHosted = new Set(appearance.selfHostedFamilies);
  const byFamily = new Map<string, Map<string, FontVariant>>();
  for (const style of Object.values(appearance.text)) {
    const family = parseFamily(style.family);
    const weight = parseWeight(style.weight);
    if (!family || weight === null || selfHosted.has(family)) continue;
    const variants = byFamily.get(family) ?? new Map<string, FontVariant>();
    const italic = style.italic === true;
    variants.set(`${italic ? 1 : 0},${weight}`, { weight, italic });
    byFamily.set(family, variants);
  }
  return [...byFamily.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([family, variants]) => ({ family, variants: sortVariants([...variants.values()]) }));
}

/** Whether `requests` ask for this exact family, weight and italic. */
export function includesVariant(requests: FontRequest[], family: string, variant: FontVariant): boolean {
  return requests.some((request) => request.family === family && request.variants.some((other) => other.weight === variant.weight && other.italic === variant.italic));
}

/** The requests minus the variants in `taken`; a family left with none is dropped. */
export function subtractFonts(requests: FontRequest[], taken: FontRequest[]): FontRequest[] {
  return requests.flatMap((request) => {
    const variants = request.variants.filter((variant) => !includesVariant(taken, request.family, variant));
    return variants.length > 0 ? [{ family: request.family, variants }] : [];
  });
}

/** Google wants the axis tuples in ascending order: upright before italic, then by weight. */
function sortVariants(variants: FontVariant[]): FontVariant[] {
  return [...variants].sort((a, b) => Number(a.italic) - Number(b.italic) || a.weight - b.weight);
}

/** The `family=` part of the URL for one family. */
function familyParam({ family, variants }: FontRequest): string {
  const name = family.replace(/ /g, '+');
  const sorted = sortVariants(variants);
  const anyItalic = sorted.some((variant) => variant.italic);
  const tuples = sorted.map((variant) => (anyItalic ? `${variant.italic ? 1 : 0},${variant.weight}` : String(variant.weight)));
  return `family=${name}:${anyItalic ? 'ital,' : ''}wght@${tuples.join(';')}`;
}

/** The css2 URL for a single family, used to check on save that Google has it. */
export function familyHref(request: FontRequest): string {
  return `${CSS2}?${familyParam(request)}&display=swap`;
}

/**
 * One Google Fonts css2 URL for every family, weight and italic in use, with `display=swap`; null when
 * nothing needs Google. Put it in `<link rel="stylesheet" href>`.
 */
export function googleFontsHref(appearance: Appearance): string | null {
  const requests = subtractFonts(googleFontsRequests(appearance), appearance.unavailableFonts);
  if (requests.length === 0) return null;
  return `${CSS2}?${requests.map(familyParam).join('&')}&display=swap`;
}
