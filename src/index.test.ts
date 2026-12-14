import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appearancePlugin, PLUGIN_VERSION } from './index';
import { normaliseOptions } from './core/appearance';
import { sampleOptions } from './core/sample';

describe('appearancePlugin', () => {
  it('describes a native plugin with its admin page, carrying the checked options', () => {
    expect(appearancePlugin(sampleOptions)).toEqual({
      id: 'appearance',
      version: PLUGIN_VERSION,
      format: 'native',
      entrypoint: '@losrc/emdash-plugin-appearance',
      adminEntry: '@losrc/emdash-plugin-appearance/admin',
      adminPages: [{ path: '/appearance', label: 'Appearance', icon: 'palette' }],
      options: normaliseOptions(sampleOptions),
    });
  });

  it('holds only plain data, so EmDash can serialise it', () => {
    const { options } = appearancePlugin(sampleOptions);
    expect(JSON.parse(JSON.stringify(options))).toEqual(options);
  });

  it('refuses a bad declaration when astro.config loads', () => {
    expect(() => appearancePlugin({ ...sampleOptions, colors: [{ role: 'x', label: 'x', default: 'red' }] })).toThrow(/colour role "x"/);
  });

  it('ships the admin page built into dist, with its types, and no source', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(pkg.exports['./admin']).toEqual({ types: './dist/admin/index.d.ts', default: './dist/admin/index.js' });
    expect(pkg.files).not.toContain('src/admin');
    expect(pkg.devDependencies.react).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.devDependencies['@types/react']).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('keeps its version equal to package.json', () => {
    expect(PLUGIN_VERSION).toBe(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  });
});
