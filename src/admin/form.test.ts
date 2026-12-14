/**
 * A deliberate exception to testing only through the plugin's public seams: this is the admin page's
 * pure logic (what the form holds and sends, how failures and notices read), and the page itself is not
 * rendered in a browser by this package's tests. Testing these few functions directly is the cheapest
 * way to cover what the page does that is not drawing.
 */
import { describe, expect, it } from 'vitest';
import { errorsByField, formValues, readFailure, saveBody, toPickerHex, unavailableFontsNotice } from './form';
import { readAppearance } from '../core/reader';
import { sampleOptions } from '../core/sample';

describe('formValues', () => {
  it('takes only the editable fields of the appearance', () => {
    const values = formValues(readAppearance(sampleOptions, null));
    expect(Object.keys(values).sort()).toEqual(['buttons', 'colors', 'links', 'shape', 'text']);
    expect(values.text.h1).toEqual({
      family: 'Cormorant Garamond',
      weight: 400,
      italic: false,
      letterSpacing: 0,
      lineHeight: 1.1,
      textCase: 'none',
      color: '#222222',
      size: 'step-5',
    });
    expect(values.buttons).toEqual({ radius: 6, hoverColor: '#5a2d73' });
  });
});

describe('saveBody', () => {
  it('sends the whole set of values as the overrides, which replace what is stored', () => {
    const values = formValues(readAppearance(sampleOptions, null));
    values.colors.primary = '#ff0000';
    expect(saveBody(values)).toEqual({ overrides: { colors: values.colors, text: values.text, shape: values.shape, links: values.links, buttons: values.buttons } });
    expect(saveBody(values).overrides.colors.primary).toBe('#ff0000');
  });
});

describe('errorsByField', () => {
  it('maps the server errors to the field they name, and keeps the rest as general', () => {
    const result = errorsByField([
      { path: 'colors.primary', message: 'not a hex, rgb() or hsl() colour' },
      { path: 'text.h1.family', message: 'invalid value' },
      { path: 'buttons.radius', message: 'invalid value' },
      { path: '', message: 'Expected an object of overrides.' },
      { path: 'mystery', message: 'not a section' },
    ]);
    expect(result.fields).toEqual({
      'colors.primary': 'not a hex, rgb() or hsl() colour',
      'text.h1.family': 'invalid value',
      'buttons.radius': 'invalid value',
    });
    expect(result.general).toEqual(['Expected an object of overrides.', 'mystery: not a section']);
  });
});

describe('readFailure', () => {
  it('says plainly when the signed-in user may not use Appearance', () => {
    expect(readFailure(403, { error: { code: 'FORBIDDEN', message: 'Forbidden' } }, 'Could not save').message).toBe("You don't have access to Appearance.");
  });

  it('takes the server message and the structured errors of a rejected save', () => {
    const failure = readFailure(
      400,
      { success: false, error: { code: 'BAD_REQUEST', message: 'Not saved. colors.primary: nope', details: { errors: [{ path: 'colors.primary', message: 'nope' }, { oops: true }] } } },
      'Could not save',
    );
    expect(failure).toEqual({ status: 400, message: 'Not saved. colors.primary: nope', errors: [{ path: 'colors.primary', message: 'nope' }] });
  });

  it('falls back to the given message when the body says nothing useful', () => {
    expect(readFailure(500, null, 'Could not save')).toEqual({ status: 500, message: 'Could not save', errors: [] });
    expect(readFailure(502, { error: 'x' }, 'Could not save').message).toBe('Could not save');
  });
});

describe('unavailableFontsNotice', () => {
  it('names each font Google Fonts did not serve, and says the site font stands in', () => {
    expect(unavailableFontsNotice([])).toEqual([]);
    expect(
      unavailableFontsNotice([
        { family: 'Lora', variants: [{ weight: 700, italic: true }, { weight: 400, italic: false }] },
        { family: 'Nowhere Sans', variants: [{ weight: 400, italic: false }] },
      ]),
    ).toEqual([
      "Google Fonts doesn't know Lora (400, 700 italic); the site's own font is used instead.",
      "Google Fonts doesn't know Nowhere Sans (400); the site's own font is used instead.",
    ]);
  });
});

describe('toPickerHex', () => {
  it.each([
    ['#abc', '#aabbcc'],
    ['#ABCDEF', '#abcdef'],
    ['#11223344', '#112233'],
    ['#1234', '#112233'],
    ['rgb(1, 2, 3)', '#000000'],
    ['', '#000000'],
  ])('%s gives %s', (input, expected) => {
    expect(toPickerHex(input)).toBe(expected);
  });
});
