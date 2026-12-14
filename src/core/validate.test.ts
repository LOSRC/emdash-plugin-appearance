import { describe, expect, it } from 'vitest';
import { parseColour, parseFamily, parseNumber, parseWeight, TEXT_CASES } from './validate';

describe('parseColour', () => {
  it.each([
    ['#abc', '#abc'],
    ['#ABCD', '#abcd'],
    ['#1A2B3C', '#1a2b3c'],
    ['#1a2b3c80', '#1a2b3c80'],
    ['rgb(10, 20, 30)', 'rgb(10, 20, 30)'],
    ['rgba(10 20 30 / 0.5)', 'rgba(10 20 30 / 0.5)'],
    ['rgb(10%, 20%, 30%)', 'rgb(10%, 20%, 30%)'],
    ['hsl(210, 50%, 40%)', 'hsl(210, 50%, 40%)'],
    ['hsl(210deg 50% 40% / 80%)', 'hsl(210deg 50% 40% / 80%)'],
    ['rgb(10 20 30)', 'rgb(10 20 30)'],
    ['rgb(10, 20, 30, 0.5)', 'rgb(10, 20, 30, 0.5)'],
    ['rgba(10, 20, 30, 0.5)', 'rgba(10, 20, 30, 0.5)'],
    ['hsl(210 50% 40%)', 'hsl(210 50% 40%)'],
    ['hsla(210, 50%, 40%, 0.5)', 'hsla(210, 50%, 40%, 0.5)'],
    ['rgb( 10 , 20 , 30 )', 'rgb( 10 , 20 , 30 )'],
    ['  #fff  ', '#fff'],
  ])('accepts %s', (input, expected) => {
    expect(parseColour(input)).toBe(expected);
  });

  it.each([
    'red',
    'transparent',
    '#12',
    '#12345',
    '#ggg',
    'rgb(1,2)',
    'rgb(1,2,3,4,5)',
    'rgb(1, 2, 3); color: red',
    'rgb(1, 2, 3)}</style><script>alert(1)</script>',
    'url(javascript:alert(1))',
    'var(--x)',
    'hsl(1 2 3 / ',
    // Separators are all commas or all spaces, with the alpha after a comma or a slash to match.
    'rgb(10, 20 30)',
    'rgb(10 20, 30)',
    'rgb(10, 20, 30 / 0.5)',
    'rgb(10 20 30, 0.5)',
    'rgb(10 20 30 0.5)',
    'rgb(10 20 30 / 0.5 / 0.2)',
    'rgb(10,, 20, 30)',
    'rgb(10, 20, 30,)',
    'rgb(/ 10 20 30)',
    'hsl(210, 50% 40%)',
    'hsl(210 50%, 40% / 0.5)',
    'hsl(210 50% 40% /)',
    'rgb(10 20 30 /0.5 )x',
    '',
    42,
    null,
    undefined,
  ])('rejects %j', (input) => {
    expect(parseColour(input)).toBeNull();
  });
});

describe('parseFamily', () => {
  it('accepts letters, digits, spaces and hyphens, and tidies the spaces', () => {
    expect(parseFamily('Playfair Display')).toBe('Playfair Display');
    expect(parseFamily('  Roboto   Mono ')).toBe('Roboto Mono');
    expect(parseFamily('Noto Sans-JP 2')).toBe('Noto Sans-JP 2');
  });

  it.each(['', '   ', 'Bad"Name', "Bad'Name", 'a;b', 'a}b', 'a</style>', 'Bad\\Name', 'a+b', 'a'.repeat(61), 'Café', 7, null])('rejects %j', (input) => {
    expect(parseFamily(input)).toBeNull();
  });
});

describe('parseNumber', () => {
  it('accepts a finite number in range', () => {
    expect(parseNumber(1.5, 0.8, 3)).toBe(1.5);
    expect(parseNumber(0.8, 0.8, 3)).toBe(0.8);
    expect(parseNumber(3, 0.8, 3)).toBe(3);
  });
  it.each([0.79, 3.01, NaN, Infinity, '1.5', null, undefined])('rejects %j', (input) => {
    expect(parseNumber(input, 0.8, 3)).toBeNull();
  });
});

describe('parseWeight', () => {
  it('takes whole hundreds from 100 to 900', () => {
    expect(parseWeight(400)).toBe(400);
    expect(parseWeight(900)).toBe(900);
  });
  it.each([0, 50, 450, 1000, 400.5, '400', null])('rejects %j', (input) => {
    expect(parseWeight(input)).toBeNull();
  });
});

describe('TEXT_CASES', () => {
  it('lists the four cases', () => {
    expect([...TEXT_CASES]).toEqual(['none', 'uppercase', 'lowercase', 'capitalize']);
  });
});

describe('parseColour length cap', () => {
  it('rejects a very long string quickly', async () => {
    const { parseColour, MAX_COLOUR_LENGTH } = await import('./validate');
    const started = Date.now();
    expect(parseColour('rgb(' + '1'.repeat(200_000) + ' x')).toBeNull();
    expect(Date.now() - started).toBeLessThan(100);
    expect(parseColour('#' + 'a'.repeat(MAX_COLOUR_LENGTH))).toBeNull();
  });
});
