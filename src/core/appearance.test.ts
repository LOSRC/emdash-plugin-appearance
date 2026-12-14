import { describe, expect, it } from 'vitest';
import { checkOverrides, normaliseOptions, readOverrides, resolveAppearance, emptyOverrides } from './appearance';
import { sampleOptions } from './sample';

describe('normaliseOptions', () => {
  it('accepts a complete declaration and fills the optional parts', () => {
    const options = normaliseOptions(sampleOptions);
    expect(options.fallbackFamilies).toEqual(['system-ui', 'sans-serif']);
    expect(options.selfHostedFamilies).toEqual([]);
    expect(options.cacheTag).toBe('appearance');
    expect(options.colors.map((c) => c.role)).toEqual(['primary', 'surface', 'text']);
  });

  it('tidies and lower-cases the default colours', () => {
    const options = normaliseOptions({ ...sampleOptions, colors: [{ role: 'primary', label: 'Primary', default: '#ABCDEF' }] });
    expect(options.colors[0]!.default).toBe('#abcdef');
  });

  const broken: [string, (o: typeof sampleOptions) => unknown, RegExp][] = [
    ['a colour role name that is not a name', (o) => ({ ...o, colors: [{ role: 'Bad Name', label: 'x', default: '#fff' }] }), /colour role "Bad Name"/],
    ['a default colour that is not a colour', (o) => ({ ...o, colors: [{ role: 'a', label: 'x', default: 'red' }] }), /colour role "a".*default/],
    ['a duplicate colour role', (o) => ({ ...o, colors: [o.colors[0], o.colors[0]] }), /twice/],
    ['no steps', (o) => ({ ...o, steps: [] }), /steps/],
    ['a step variable that is not a custom property', (o) => ({ ...o, steps: [{ name: 's', var: 'step-3' }] }), /step "s"/],
    [
      'a text role whose default size is not a declared step',
      (o) => ({ ...o, textRoles: [{ role: 'h1', label: 'H1', defaults: { ...o.textRoles[0]!.defaults, size: 'nope' } }] }),
      /text role "h1".*size/,
    ],
    [
      'a text role whose default family is invalid',
      (o) => ({ ...o, textRoles: [{ role: 'h1', label: 'H1', defaults: { ...o.textRoles[0]!.defaults, family: 'a;b' } }] }),
      /text role "h1".*family/,
    ],
    ['a cache tag with spaces', (o) => ({ ...o, cacheTag: 'two words' }), /cacheTag/],
    ['a fallback family that is not a name', (o) => ({ ...o, fallbackFamilies: ['a;b'] }), /fallbackFamilies/],
    ['an out-of-range radius', (o) => ({ ...o, shape: { radius: 999, borderWidth: 1 } }), /radius/],
  ];
  it.each(broken)('refuses %s, naming the problem', (_name, make, message) => {
    expect(() => normaliseOptions(make(sampleOptions) as never)).toThrow(message);
  });
});

describe('resolveAppearance', () => {
  const options = normaliseOptions(sampleOptions);

  it('gives the declared defaults when nothing is saved', () => {
    const appearance = resolveAppearance(options, emptyOverrides());
    expect(appearance.colors).toEqual({ primary: '#7a3e9d', surface: '#ffffff', text: '#222222' });
    expect(appearance.text.h1).toEqual({ ...sampleOptions.textRoles[0]!.defaults, themeFamily: 'Cormorant Garamond' });
    expect(appearance.shape).toEqual({ radius: 6, borderWidth: 1 });
    expect(appearance.links).toEqual({ underline: true, hoverColor: '#5a2d73' });
    expect(appearance.steps).toEqual({ 'step-0': '--step-0', 'step-3': '--step-3', 'step-5': '--step-5' });
  });

  it('puts the overrides over the defaults, field by field', () => {
    const appearance = resolveAppearance(options, {
      colors: { primary: '#ff0000' },
      text: { h1: { family: 'Lora', weight: 700 } },
      shape: { radius: 12 },
      links: { underline: false },
    });
    expect(appearance.colors.primary).toBe('#ff0000');
    expect(appearance.colors.surface).toBe('#ffffff');
    expect(appearance.text.h1).toMatchObject({ family: 'Lora', weight: 700, italic: false, size: 'step-5', themeFamily: 'Cormorant Garamond' });
    expect(appearance.shape).toEqual({ radius: 12, borderWidth: 1 });
    expect(appearance.links).toEqual({ underline: false, hoverColor: '#5a2d73' });
  });
});

describe('readOverrides', () => {
  const options = normaliseOptions(sampleOptions);

  it('reads nothing stored as no overrides', () => {
    expect(readOverrides(options, null)).toEqual(emptyOverrides());
    expect(readOverrides(options, 'junk')).toEqual(emptyOverrides());
  });

  it('drops anything invalid or unknown and keeps the rest', () => {
    const overrides = readOverrides(options, {
      colors: { primary: '#00ff00', surface: 'red', gone: '#fff' },
      text: { h1: { family: 'Bad;Name', weight: 700, size: 'step-99', italic: 'yes' }, gone: { weight: 400 } },
      shape: { radius: 9999, borderWidth: 2 },
      links: { hoverColor: 'url(x)', underline: false },
      extra: 1,
    });
    expect(overrides).toEqual({
      colors: { primary: '#00ff00' },
      text: { h1: { weight: 700 } },
      shape: { borderWidth: 2 },
      links: { underline: false },
    });
  });
});

describe('checkOverrides', () => {
  const options = normaliseOptions(sampleOptions);

  it('accepts valid overrides, normalised', () => {
    const result = checkOverrides(options, {
      colors: { primary: '#FF0000' },
      text: { body: { family: '  Lora ', letterSpacing: 0.02, textCase: 'uppercase', size: 'step-3' } },
      shape: { radius: 0 },
      links: { hoverColor: 'hsl(10, 50%, 50%)' },
    });
    expect(result).toEqual({
      ok: true,
      overrides: {
        colors: { primary: '#ff0000' },
        text: { body: { family: 'Lora', letterSpacing: 0.02, textCase: 'uppercase', size: 'step-3' } },
        shape: { radius: 0 },
        links: { hoverColor: 'hsl(10, 50%, 50%)' },
      },
    });
  });

  it('drops a value equal to the default, so the setting follows the site again', () => {
    const result = checkOverrides(options, { colors: { primary: '#7A3E9D', surface: '#000000' }, shape: { radius: 6 }, text: { h1: { weight: 400 } } });
    expect(result).toEqual({ ok: true, overrides: { colors: { surface: '#000000' }, text: {}, shape: {}, links: {} } });
  });

  it('rejects bad values with a message for each, saving nothing', () => {
    const result = checkOverrides(options, {
      colors: { primary: 'red', nowhere: '#fff' },
      text: { h1: { family: 'x";}</style>', weight: 450, size: 'step-99', lineHeight: 9, textCase: 'shout', italic: 'yes', color: 'blue', letterSpacing: 'wide', bogus: 1 }, ghost: {} },
      shape: { radius: -1, borderWidth: 99 },
      links: { underline: 1, hoverColor: 'rgb(1,2)' },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const text = result.errors.join('\n');
    for (const fragment of [
      'colors.primary',
      'colors.nowhere',
      'text.h1.family',
      'text.h1.weight',
      'text.h1.size',
      'text.h1.lineHeight',
      'text.h1.textCase',
      'text.h1.italic',
      'text.h1.color',
      'text.h1.letterSpacing',
      'text.h1.bogus',
      'text.ghost',
      'shape.radius',
      'shape.borderWidth',
      'links.underline',
      'links.hoverColor',
    ]) {
      expect(text).toContain(fragment);
    }
  });

  it('rejects input that is not an object of the right shape', () => {
    expect(checkOverrides(options, 'x').ok).toBe(false);
    expect(checkOverrides(options, { colors: [] }).ok).toBe(false);
    expect(checkOverrides(options, { unknownSection: {} }).ok).toBe(false);
  });

  it('accepts an empty object as "reset everything"', () => {
    expect(checkOverrides(options, {})).toEqual({ ok: true, overrides: emptyOverrides() });
  });
});
