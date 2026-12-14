import { describe, expect, it } from 'vitest';
import { checkOverrides, describeErrors, normaliseOptions, readOverrides, resolveAppearance, emptyOverrides } from './appearance';
import { sampleOptions } from './sample';

describe('normaliseOptions', () => {
  it('accepts a complete declaration and fills the optional parts', () => {
    const options = normaliseOptions(sampleOptions);
    expect(options.fallbackFamilies).toEqual(['system-ui', 'sans-serif']);
    expect(options.selfHostedFamilies).toEqual([]);
    expect(options.cacheTag).toBe('appearance');
    expect(options.buttons).toEqual({ radius: 6, hoverColor: '#5a2d73' });
    expect(options.colors.map((c) => c.role)).toEqual(['primary', 'surface', 'text']);
  });

  it('tidies and lower-cases the default colours', () => {
    const options = normaliseOptions({ ...sampleOptions, colors: [{ role: 'primary', label: 'Primary', default: '#ABCDEF' }] });
    expect(options.colors[0]!.default).toBe('#abcdef');
  });

  it('gives buttons the shape radius unless they declare their own', () => {
    expect(normaliseOptions({ ...sampleOptions, shape: { radius: 10, borderWidth: 1 }, buttons: { hoverColor: '#111111' } }).buttons).toEqual({ radius: 10, hoverColor: '#111111' });
    expect(normaliseOptions({ ...sampleOptions, buttons: { radius: 9.5, hoverColor: '#ABCDEF' } }).buttons).toEqual({ radius: 9.5, hoverColor: '#abcdef' });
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
    ['no button hover colour', (o) => ({ ...o, buttons: {} }), /buttons\.hoverColor/],
    ['an out-of-range button radius', (o) => ({ ...o, buttons: { radius: 999, hoverColor: '#fff' } }), /buttons\.radius/],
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
    expect(appearance.text.h1).toEqual({ ...sampleOptions.textRoles[0]!.defaults, themeFamily: 'Cormorant Garamond', themeWeight: 400, themeItalic: false });
    expect(appearance.shape).toEqual({ radius: 6, borderWidth: 1 });
    expect(appearance.links).toEqual({ underline: true, hoverColor: '#5a2d73' });
    expect(appearance.buttons).toEqual({ radius: 6, hoverColor: '#5a2d73' });
    expect(appearance.steps).toEqual({ 'step-0': '--step-0', 'step-3': '--step-3', 'step-5': '--step-5' });
  });

  it('puts the overrides over the defaults, field by field', () => {
    const appearance = resolveAppearance(options, {
      colors: { primary: '#ff0000' },
      text: { h1: { family: 'Lora', weight: 700 } },
      shape: { radius: 12 },
      links: { underline: false },
      buttons: { radius: 20 },
    });
    expect(appearance.buttons).toEqual({ radius: 20, hoverColor: '#5a2d73' });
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
      buttons: { radius: 8, hoverColor: 'blue' },
      extra: 1,
    });
    expect(overrides).toEqual({
      colors: { primary: '#00ff00' },
      text: { h1: { weight: 700 } },
      shape: { borderWidth: 2 },
      links: { underline: false },
      buttons: { radius: 8 },
    });
  });

  it('reads a document saved before buttons existed', () => {
    expect(readOverrides(options, { colors: { primary: '#00ff00' } }).buttons).toEqual({});
  });
});

describe('describeErrors', () => {
  it('writes each error as path: message, and a pathless one as its message', () => {
    expect(describeErrors([{ path: 'colors.primary', message: 'not a colour' }, { path: '', message: 'Expected an object.' }])).toBe('colors.primary: not a colour; Expected an object.');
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
      buttons: { radius: 2, hoverColor: '#111' },
    });
    expect(result).toEqual({
      ok: true,
      overrides: {
        colors: { primary: '#ff0000' },
        text: { body: { family: 'Lora', letterSpacing: 0.02, textCase: 'uppercase', size: 'step-3' } },
        shape: { radius: 0 },
        links: { hoverColor: 'hsl(10, 50%, 50%)' },
        buttons: { radius: 2, hoverColor: '#111' },
      },
    });
  });

  it('drops a value equal to the default, so the setting follows the site again', () => {
    const result = checkOverrides(options, { colors: { primary: '#7A3E9D', surface: '#000000' }, shape: { radius: 6 }, text: { h1: { weight: 400 } } });
    expect(result).toEqual({ ok: true, overrides: { colors: { surface: '#000000' }, text: {}, shape: {}, links: {}, buttons: {} } });
  });

  it('rejects bad values with a message for each, saving nothing', () => {
    const result = checkOverrides(options, {
      colors: { primary: 'red', nowhere: '#fff' },
      text: { h1: { family: 'x";}</style>', weight: 450, size: 'step-99', lineHeight: 9, textCase: 'shout', italic: 'yes', color: 'blue', letterSpacing: 'wide', bogus: 1 }, ghost: {} },
      shape: { radius: -1, borderWidth: 99 },
      links: { underline: 1, hoverColor: 'rgb(1,2)' },
      buttons: { radius: 100, hoverColor: 'red' },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const text = result.errors.map((error) => error.path).join('\n');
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
      'buttons.radius',
      'buttons.hoverColor',
    ]) {
      expect(text).toContain(fragment);
    }
  });

  it('rejects input that is not an object of the right shape', () => {
    expect(checkOverrides(options, 'x')).toEqual({ ok: false, errors: [{ path: '', message: 'Expected an object of overrides.' }] });
    expect(checkOverrides(options, { colors: [] })).toEqual({ ok: false, errors: [{ path: 'colors', message: 'expected an object' }] });
    expect(checkOverrides(options, { colors: [] }).ok).toBe(false);
    expect(checkOverrides(options, { unknownSection: {} }).ok).toBe(false);
  });

  it('accepts an empty object as "reset everything"', () => {
    expect(checkOverrides(options, {})).toEqual({ ok: true, overrides: emptyOverrides() });
  });
});

describe('keys that name something on every object', () => {
  const options = normaliseOptions(sampleOptions);
  const parse = (json: string) => JSON.parse(json) as unknown;

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf'])('%s as a setting is refused as a field, not run', (key) => {
    const body = parse(`{ "text": { "h1": { "${key}": "x" } }, "shape": { "${key}": 1 }, "links": { "${key}": 1 }, "buttons": { "${key}": 1 } }`);
    const result = checkOverrides(options, body);
    expect(result).toEqual({
      ok: false,
      errors: [
        { path: `text.h1.${key}`, message: 'not a setting' },
        { path: `shape.${key}`, message: 'not a setting' },
        { path: `links.${key}`, message: 'not a setting' },
        { path: `buttons.${key}`, message: 'not a setting' },
      ],
    });
  });

  it.each(['__proto__', 'constructor', 'toString'])('%s as a role or section is refused, never stored', (key) => {
    const result = checkOverrides(options, parse(`{ "colors": { "${key}": "#fff" }, "text": { "${key}": { "weight": 700 } }, "${key}": {} }`));
    expect(result).toEqual({
      ok: false,
      errors: [
        { path: key, message: 'not a section' },
        { path: `colors.${key}`, message: 'not a colour role of this site' },
        { path: `text.${key}`, message: 'not a text role of this site' },
      ],
    });
  });

  it('are not mistaken for stored settings when reading what is stored', () => {
    const stored = parse('{ "colors": { "__proto__": "#fff", "constructor": "#fff" }, "text": { "h1": { "__proto__": { "weight": 700 }, "toString": 1 } }, "shape": { "constructor": 1 } }');
    expect(readOverrides(options, stored)).toEqual(emptyOverrides());
    expect(({} as Record<string, unknown>).weight).toBeUndefined();
  });

  it('do not leak into the resolved appearance when a site names a role after one', () => {
    const odd = normaliseOptions({
      ...sampleOptions,
      colors: [{ role: 'constructor', label: 'Odd', default: '#101010' }],
      textRoles: [{ ...sampleOptions.textRoles[0]!, role: 'tostring' }],
    });
    const appearance = resolveAppearance(odd, emptyOverrides());
    expect(appearance.colors.constructor).toBe('#101010');
    expect(appearance.text.tostring!.family).toBe('Cormorant Garamond');
    const saved = checkOverrides(odd, { colors: { constructor: '#202020' } });
    expect(saved).toEqual({ ok: true, overrides: { ...emptyOverrides(), colors: { constructor: '#202020' } } });
    expect(resolveAppearance(odd, (saved as { overrides: ReturnType<typeof emptyOverrides> }).overrides).colors.constructor).toBe('#202020');
  });
});
