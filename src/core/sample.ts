import type { AppearanceOptions } from './types';

/**
 * A small declaration used by the tests and in the README: three colours, three text roles, three steps
 * of a fluid type scale. Exported from `core/testing`.
 */
export const sampleOptions: AppearanceOptions = {
  colors: [
    { role: 'primary', label: 'Primary', default: '#7a3e9d' },
    { role: 'surface', label: 'Page background', default: '#ffffff' },
    { role: 'text', label: 'Text', default: '#222222' },
  ],
  textRoles: [
    {
      role: 'h1',
      label: 'Heading 1',
      defaults: { family: 'Cormorant Garamond', weight: 400, italic: false, letterSpacing: 0, lineHeight: 1.1, textCase: 'none', color: '#222222', size: 'step-5' },
    },
    {
      role: 'body',
      label: 'Body',
      defaults: { family: 'Lato', weight: 400, italic: false, letterSpacing: 0, lineHeight: 1.6, textCase: 'none', color: '#222222', size: 'step-0' },
    },
    {
      role: 'links',
      label: 'Links',
      defaults: { family: 'Lato', weight: 700, italic: false, letterSpacing: 0, lineHeight: 1.6, textCase: 'none', color: '#7a3e9d', size: 'step-0' },
    },
  ],
  steps: [
    { name: 'step-0', label: 'Body', var: '--step-0' },
    { name: 'step-3', label: 'Large', var: '--step-3' },
    { name: 'step-5', label: 'Display', var: '--step-5' },
  ],
  shape: { radius: 6, borderWidth: 1 },
  links: { underline: true, hoverColor: '#5a2d73' },
  buttons: { radius: 6, hoverColor: '#5a2d73' },
};
