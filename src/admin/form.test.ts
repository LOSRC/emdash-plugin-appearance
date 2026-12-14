import { describe, expect, it } from 'vitest';
import { errorsByField, formValues, saveBody, toPickerHex } from './form';
import { readAppearance } from '../core/reader';
import { sampleOptions } from '../core/sample';

describe('formValues', () => {
  it('takes only the editable fields of the appearance', () => {
    const values = formValues(readAppearance(sampleOptions, null));
    expect(Object.keys(values).sort()).toEqual(['colors', 'links', 'shape', 'text']);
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
  });
});

describe('saveBody', () => {
  it('sends the whole set of values as the overrides, which replace what is stored', () => {
    const values = formValues(readAppearance(sampleOptions, null));
    values.colors.primary = '#ff0000';
    expect(saveBody(values)).toEqual({ overrides: { colors: values.colors, text: values.text, shape: values.shape, links: values.links } });
    expect(saveBody(values).overrides.colors.primary).toBe('#ff0000');
  });
});

describe('errorsByField', () => {
  it('maps the server messages to the field they name, and keeps the rest as general', () => {
    const result = errorsByField([
      'colors.primary: not a hex, rgb() or hsl() colour',
      'text.h1.family: invalid value',
      'Google Fonts does not have: Loraa (400). Check the name.',
    ]);
    expect(result.fields).toEqual({
      'colors.primary': 'not a hex, rgb() or hsl() colour',
      'text.h1.family': 'invalid value',
    });
    expect(result.general).toEqual(['Google Fonts does not have: Loraa (400). Check the name.']);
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
