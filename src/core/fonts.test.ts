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
      buttons: {},
    });
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,700;1,700&display=swap');
  });

  it('puts the families in alphabetical order so the same choices give the same URL', () => {
    const a = resolveAppearance(options, { colors: {}, text: { h1: { family: 'Zilla Slab' }, body: { family: 'Abel' } }, shape: {}, links: {}, buttons: {} });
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

describe('fonts Google did not serve', () => {
  const overrides = (text: Record<string, object>) => ({ ...emptyOverrides(), text });

  it('are left out of the link, so the rest of the fonts still load', () => {
    const appearance = resolveAppearance(options, overrides({ h1: { family: 'Lora', italic: true } }), [{ family: 'Lora', variants: [{ weight: 400, italic: true }] }]);
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Lato:wght@400;700&display=swap');
  });

  it('are left out by variant: a family keeps the weights Google did serve', () => {
    const appearance = resolveAppearance(options, overrides({ body: { weight: 900 } }), [{ family: 'Lato', variants: [{ weight: 900, italic: false }] }]);
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@700&display=swap');
  });

  it('still count as a request when checking a save, so a later save asks Google again', () => {
    const appearance = resolveAppearance(options, overrides({ h1: { family: 'Lora' } }));
    expect(googleFontsRequests(appearance).map((request) => request.family)).toContain('Lora');
  });
});

describe('googleFontsRequests', () => {
  it('treats anything but true as upright, so an odd italic value never swallows a real italic', () => {
    const appearance = resolveAppearance(options, emptyOverrides());
    appearance.text.h1 = { ...appearance.text.h1!, family: 'Lora', weight: 400, italic: true };
    appearance.text.body = { ...appearance.text.body!, family: 'Lora', weight: 400, italic: 'yes' as never };
    expect(googleFontsRequests(appearance).find((request) => request.family === 'Lora')!.variants).toEqual([
      { weight: 400, italic: false },
      { weight: 400, italic: true },
    ]);
  });

  it('gives each family and what is asked of it, for checking against Google', () => {
    const appearance = resolveAppearance(options, { colors: {}, text: { h1: { family: 'Lora', italic: true } }, shape: {}, links: {}, buttons: {} });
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
