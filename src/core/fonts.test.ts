import { describe, expect, it } from 'vitest';
import { emptyOverrides, normaliseOptions, resolveAppearance } from './appearance';
import { familyHref, googleFontsHref, googleFontsRequests, subtractFonts } from './fonts';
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
    // The theme's own fonts come too: they are what the text falls back to if Lora fails.
    expect(googleFontsHref(appearance)).toBe(
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&family=Lora:ital,wght@0,400;0,700;1,700&display=swap',
    );
  });

  it('puts the families in alphabetical order so the same choices give the same URL', () => {
    const a = resolveAppearance(options, { colors: {}, text: { h1: { family: 'Zilla Slab' }, body: { family: 'Abel' } }, shape: {}, links: {}, buttons: {} });
    expect(googleFontsHref(a)).toBe(
      'https://fonts.googleapis.com/css2?family=Abel:wght@400&family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&family=Zilla+Slab:wght@400&display=swap',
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
    // The theme's own h1 font is what that role uses instead, so it is asked for.
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&display=swap');
  });
});

describe('the theme font as the fallback', () => {
  const overrides = (text: Record<string, object>) => ({ ...emptyOverrides(), text });

  it('is in the link whenever the chosen family is another, so the fallback in the stack actually loads', () => {
    const appearance = resolveAppearance(options, overrides({ h1: { family: 'Lora' } }));
    expect(googleFontsHref(appearance)).toBe(
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&family=Lora:wght@400&display=swap',
    );
  });

  it('asks for the theme family at the weight and italic the theme gives the role, not the weight chosen', () => {
    const appearance = resolveAppearance(options, overrides({ links: { family: 'Lora', weight: 900, italic: true } }));
    expect(googleFontsHref(appearance)).toBe(
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&family=Lora:ital,wght@1,900&display=swap',
    );
  });

  it('is still in the link when the chosen family is misspelt and flagged unknown', () => {
    const appearance = resolveAppearance(options, overrides({ h1: { family: 'cormorant garamondd' } }), [], ['cormorant garamondd']);
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&display=swap');
  });

  it('is still in the link when the chosen font is flagged, even when it is the theme family', () => {
    const appearance = resolveAppearance(options, overrides({ body: { family: 'Lato', weight: 900 } }), [{ family: 'Lato', variants: [{ weight: 900, italic: false }] }]);
    expect(googleFontsHref(appearance)).toContain('family=Lato:wght@400;700&');
    expect(googleFontsHref(appearance)).not.toContain('900');
  });

  it('is left out when the theme serves it itself', () => {
    const own = normaliseOptions({ ...sampleOptions, selfHostedFamilies: ['Cormorant Garamond'] });
    const appearance = resolveAppearance(own, overrides({ h1: { family: 'Lora' } }));
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Lora:wght@400&display=swap');
  });

  it('is not asked about on save: it is what the site already uses', () => {
    const candidate = resolveAppearance(options, overrides({ h1: { family: 'Lora' } }));
    const defaults = resolveAppearance(options, emptyOverrides());
    expect(subtractFonts(googleFontsRequests(candidate), googleFontsRequests(defaults))).toEqual([{ family: 'Lora', variants: [{ weight: 400, italic: false }] }]);
  });
});

describe('fonts Google did not serve', () => {
  const overrides = (text: Record<string, object>) => ({ ...emptyOverrides(), text });

  it('a variant it does not serve is replaced by the family as Google gives it, so the family still loads', () => {
    const appearance = resolveAppearance(options, overrides({ h1: { family: 'Lobster', weight: 700 } }), [{ family: 'Lobster', variants: [{ weight: 700, italic: false }] }]);
    expect(googleFontsHref(appearance)).toBe(
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&family=Lobster&display=swap',
    );
  });

  it('are left out by variant: a family keeps the weights Google did serve', () => {
    const appearance = resolveAppearance(options, overrides({ body: { weight: 900 } }), [{ family: 'Lato', variants: [{ weight: 900, italic: false }] }]);
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&display=swap');
  });

  it('a family Google does not know is left out altogether, so the rest of the fonts still load', () => {
    const appearance = resolveAppearance(options, overrides({ h1: { family: 'lora' } }), [], ['lora']);
    expect(googleFontsHref(appearance)).toBe('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400&family=Lato:wght@400;700&display=swap');
  });

  it('still count as a request when checking a save, so a later save asks Google again', () => {
    const appearance = resolveAppearance(options, overrides({ h1: { family: 'Lora' } }), [], ['Lora']);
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
      { family: 'Cormorant Garamond', variants: [{ weight: 400, italic: false }] },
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
