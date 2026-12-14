import { describe, expect, it } from 'vitest';
import { emptyOverrides, normaliseOptions, resolveAppearance } from './appearance';
import { appearanceToCss } from './css';
import { sampleOptions } from './sample';

const options = normaliseOptions(sampleOptions);
const defaults = () => resolveAppearance(options, emptyOverrides());

/** Every declaration in a `:root{...}` string, by property. */
function declarations(css: string): Record<string, string> {
  const body = css.replace(/^:root\{/, '').replace(/\}$/, '');
  return Object.fromEntries(body.split(';').filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1)]));
}

describe('appearanceToCss', () => {
  it('writes the whole appearance as custom properties on :root', () => {
    expect(appearanceToCss(defaults())).toBe(
      ':root{' +
        '--color-primary:#7a3e9d;--color-surface:#ffffff;--color-text:#222222;' +
        '--font-h1-family:"Cormorant Garamond",system-ui,sans-serif;--font-h1-weight:400;--font-h1-style:normal;--font-h1-letter-spacing:0em;--font-h1-line-height:1.1;--font-h1-text-transform:none;--font-h1-color:#222222;--font-h1-size:var(--step-5);' +
        '--font-body-family:"Lato",system-ui,sans-serif;--font-body-weight:400;--font-body-style:normal;--font-body-letter-spacing:0em;--font-body-line-height:1.6;--font-body-text-transform:none;--font-body-color:#222222;--font-body-size:var(--step-0);' +
        '--font-links-family:"Lato",system-ui,sans-serif;--font-links-weight:700;--font-links-style:normal;--font-links-letter-spacing:0em;--font-links-line-height:1.6;--font-links-text-transform:none;--font-links-color:#7a3e9d;--font-links-size:var(--step-0);' +
        '--radius:6px;--border-width:1px;--link-decoration:underline;--link-hover-color:#5a2d73;' +
        '--button-radius:6px;--button-hover-color:#5a2d73' +
        '}',
    );
  });

  it('reflects the chosen values, with the theme font after a chosen one as the fallback', () => {
    const css = appearanceToCss(
      resolveAppearance(options, {
        colors: { primary: '#ff0000' },
        text: { h1: { family: 'Lora', weight: 700, italic: true, letterSpacing: 0.02, lineHeight: 1.25, textCase: 'uppercase', color: 'rgb(1, 2, 3)', size: 'step-3' } },
        shape: { radius: 0, borderWidth: 2.5 },
        links: { underline: false, hoverColor: 'hsl(10 50% 50%)' },
        buttons: { radius: 24, hoverColor: '#0a0b0c' },
      }),
    );
    const d = declarations(css);
    expect(d['--color-primary']).toBe('#ff0000');
    expect(d['--font-h1-family']).toBe('"Lora","Cormorant Garamond",system-ui,sans-serif');
    expect(d['--font-h1-weight']).toBe('700');
    expect(d['--font-h1-style']).toBe('italic');
    expect(d['--font-h1-letter-spacing']).toBe('0.02em');
    expect(d['--font-h1-line-height']).toBe('1.25');
    expect(d['--font-h1-text-transform']).toBe('uppercase');
    expect(d['--font-h1-color']).toBe('rgb(1, 2, 3)');
    expect(d['--font-h1-size']).toBe('var(--step-3)');
    expect(d['--radius']).toBe('0px');
    expect(d['--border-width']).toBe('2.5px');
    expect(d['--link-decoration']).toBe('none');
    expect(d['--link-hover-color']).toBe('hsl(10 50% 50%)');
    expect(d['--button-radius']).toBe('24px');
    expect(d['--button-hover-color']).toBe('#0a0b0c');
  });

  it('leaves out anything unsafe rather than writing it, so a tampered appearance cannot inject CSS', () => {
    const appearance = defaults();
    appearance.colors.primary = 'red;}</style><script>alert(1)</script>';
    appearance.text.h1!.family = 'x";}body{display:none';
    appearance.text.h1!.size = 'nonexistent-step';
    appearance.text.body!.color = 'url(//evil)';
    appearance.text.body!.weight = 450;
    appearance.shape.radius = Number.NaN;
    appearance.links.hoverColor = '#fff;}';
    appearance.buttons.hoverColor = 'red;}';
    appearance.buttons.radius = Number.POSITIVE_INFINITY;
    appearance.steps['step-9'] = '--x;}';
    appearance.fallbackFamilies = ['sans-serif', 'a";}'];
    const css = appearanceToCss(appearance);
    for (const bad of ['<', '>', 'script', 'evil', 'display:none', 'alert', 'NaN', 'nonexistent', '--x;']) expect(css).not.toContain(bad);
    expect(css.startsWith(':root{')).toBe(true);
    expect(css.endsWith('}')).toBe(true);
    // The rest still comes through.
    expect(css).toContain('--color-surface:#ffffff');
    expect(css).toContain('--font-h1-family:"Cormorant Garamond",sans-serif');
    expect(css.match(/\}/g)).toHaveLength(1);
  });

  it('writes the chosen family once when it is the theme family', () => {
    const css = appearanceToCss(resolveAppearance(options, { colors: {}, text: { body: { family: 'Lato' } }, shape: {}, links: {}, buttons: {} }));
    expect(declarations(css)['--font-body-family']).toBe('"Lato",system-ui,sans-serif');
  });

  it('drops a chosen family Google does not know, so the stack falls back to the theme font', () => {
    const appearance = resolveAppearance(options, { ...emptyOverrides(), text: { h1: { family: 'lora', weight: 700 }, body: { family: 'Abel' } } }, [], ['lora']);
    const d = declarations(appearanceToCss(appearance));
    expect(d['--font-h1-family']).toBe('"Cormorant Garamond",system-ui,sans-serif');
    // A font Google did serve is still chosen.
    expect(d['--font-body-family']).toBe('"Abel","Lato",system-ui,sans-serif');
  });

  it('keeps a chosen family Google knows when only a weight of it was refused: its regular weight is used', () => {
    const appearance = resolveAppearance(options, { ...emptyOverrides(), text: { h1: { family: 'Lobster', weight: 700 } } }, [{ family: 'Lobster', variants: [{ weight: 700, italic: false }] }]);
    expect(declarations(appearanceToCss(appearance))['--font-h1-family']).toBe('"Lobster","Cormorant Garamond",system-ui,sans-serif');
  });

  it('keeps a chosen family when only a different weight of it was refused', () => {
    const appearance = resolveAppearance(options, { ...emptyOverrides(), text: { h1: { family: 'Lora', weight: 400 } } }, [{ family: 'Lora', variants: [{ weight: 700, italic: false }] }]);
    expect(declarations(appearanceToCss(appearance))['--font-h1-family']).toBe('"Lora","Cormorant Garamond",system-ui,sans-serif');
  });
});
