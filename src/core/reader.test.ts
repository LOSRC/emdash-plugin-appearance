import { describe, expect, it } from 'vitest';
import { readAppearance } from './reader';
import { sampleOptions } from './sample';

describe('readAppearance', () => {
  it('returns the site declared defaults when nothing is saved', () => {
    const appearance = readAppearance(sampleOptions, null);
    expect(appearance.colors).toEqual({ primary: '#7a3e9d', surface: '#ffffff', text: '#222222' });
    expect(appearance.text.body).toMatchObject({ family: 'Lato', weight: 400, size: 'step-0', themeFamily: 'Lato' });
    expect(appearance.shape).toEqual({ radius: 6, borderWidth: 1 });
    expect(appearance.links).toEqual({ underline: true, hoverColor: '#5a2d73' });
  });

  it('puts what is saved over the defaults', () => {
    const appearance = readAppearance(sampleOptions, {
      overrides: { colors: { primary: '#112233' }, text: { h1: { family: 'Lora' } } },
      updatedAt: '2026-12-14T12:00:00.000Z',
    });
    expect(appearance.colors.primary).toBe('#112233');
    expect(appearance.colors.surface).toBe('#ffffff');
    expect(appearance.text.h1!.family).toBe('Lora');
    expect(appearance.text.h1!.themeFamily).toBe('Cormorant Garamond');
  });

  it('ignores a damaged document rather than failing the page', () => {
    expect(readAppearance(sampleOptions, 'garbage').colors.primary).toBe('#7a3e9d');
    expect(readAppearance(sampleOptions, { overrides: 5 }).colors.primary).toBe('#7a3e9d');
    expect(readAppearance(sampleOptions, { overrides: { colors: { primary: 'javascript:alert(1)' } } }).colors.primary).toBe('#7a3e9d');
  });

  it('returns plain data that survives JSON, for Astro.locals', () => {
    const appearance = readAppearance(sampleOptions, null);
    expect(JSON.parse(JSON.stringify(appearance))).toEqual(appearance);
  });
});
