import { describe, expect, it } from 'vitest';
import { emptyOverrides, normaliseOptions, resolveAppearance } from './appearance';
import { familyHref, googleFontsHref, googleFontsRequests } from './fonts';
import { sampleOptions } from './sample';

const options = normaliseOptions(sampleOptions);

describe('googleFontsHref', () => {
  it('builds one css2 URL for every family in use, with display=swap', () => {
    const appearance = resolveAppearance(options, emptyOverrides());
    expect(googleFontsHref(appearance)).toBe(
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&display=swap',
    );
  });

  it('lists each weight once, in ascending order, and pairs italic with weight when any italic is used', () => {
    const appearance = resolveAppearance(options, {
      colors: {},
      text: { h1: { family: 'Lora', weight: 700, italic: true }, body: { family: 'Lora', weight: 400 }, links: { family: 'Lora', weight: 700 } },
      shape: {},
      links: {},
    });
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,700;1,700&display=swap');
  });

  it('puts the families in alphabetical order so the same choices give the same URL', () => {
    const a = resolveAppearance(options, { colors: {}, text: { h1: { family: 'Zilla Slab' }, body: { family: 'Abel' } }, shape: {}, links: {} });
    expect(googleFontsHref(a)).toBe(
      'https://fonts.googleapis.com/css2?family=Abel:wght@400&family=Lato:wght@700&family=Zilla+Slab:wght@400&display=swap',
    );
  });

  it('leaves out families the theme serves itself', () => {
    const own = normaliseOptions({ ...sampleOptions, selfHostedFamilies: ['Cormorant Garamond'] });
    expect(googleFontsHref(resolveAppearance(own, emptyOverrides()))).toBe('https://fonts.googleapis.com/css2?family=Lato:wght@400;700&display=swap');
  });

  it('returns null when nothing needs Google', () => {
    const own = normaliseOptions({ ...sampleOptions, selfHostedFamilies: ['Cormorant Garamond', 'Lato'] });
    expect(googleFontsHref(resolveAppearance(own, emptyOverrides()))).toBeNull();
  });

  it('skips a family name that is not valid rather than putting it in the URL', () => {
    const appearance = resolveAppearance(options, emptyOverrides());
    appearance.text.h1!.family = 'x&family=evil';
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Lato:wght@400;700&display=swap');
  });
});

describe('googleFontsRequests', () => {
  it('gives each family and what is asked of it, for checking against Google', () => {
    const appearance = resolveAppearance(options, { colors: {}, text: { h1: { family: 'Lora', italic: true } }, shape: {}, links: {} });
    expect(googleFontsRequests(appearance)).toEqual([
      { family: 'Lato', variants: [{ weight: 400, italic: false }, { weight: 700, italic: false }] },
      { family: 'Lora', variants: [{ weight: 400, italic: true }] },
    ]);
  });

  it('builds a URL for one family', () => {
    expect(familyHref({ family: 'Lora', variants: [{ weight: 700, italic: true }, { weight: 400, italic: false }] })).toBe(
      'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;1,700&display=swap',
    );
  });
});
