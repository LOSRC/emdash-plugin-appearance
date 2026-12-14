# @losrc/emdash-plugin-appearance

A native [EmDash](https://emdashcms.com) plugin that gives a site's admin an **Appearance** page: colours, Google Fonts and text styles, corner radius, border width and link style. The choices are saved in plugin storage as overrides over the site's own design, and the site writes them out as CSS custom properties and one Google Fonts link. Built for sites on a LOSRC design-system theme.

Status: the admin page, storage, the reader, the CSS and the Google Fonts URL are in.

## What it does

- **Colours.** A colour picker for each colour role the site declares (`primary`, `surface`, ...). Any colour: hex (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`), `rgb()`/`rgba()` or `hsl()`/`hsla()`, written with commas (`rgb(10, 20, 30)`, `rgba(10, 20, 30, 0.5)`) or with spaces (`rgb(10 20 30)`, `rgb(10 20 30 / 0.5)`), never mixed. Colour keywords, `var()` and `url()` are refused.
- **Text roles** (the site declares them: headings 1 to 3, body, small, links, ...). For each: font family (any Google Fonts family), weight (100 to 900), italic, letter spacing (em), line height, case (none, upper, lower, capitalise), colour, and **size as a step on the site's fluid type scale**: the page offers the declared steps, never a raw size.
- **Shapes, links and buttons.** Corner radius (px), border width (px), underline on or off, the link hover colour, the button corner radius (px) and the button hover colour. Nothing else. Spacing and layout are not exposed.
- **No contrast guard.** A colour pair that fails WCAG is saved as chosen.
- **Defaults come from the site.** The site declares each role's default (its design's value) in the plugin options. Nothing saved gives exactly the site's design.
- **Overrides only.** Storage holds what differs from the defaults. A value saved equal to the default is dropped, so that setting follows the site again if the site's default changes. The reader merges the overrides over the defaults.
- **Saving purges the cache.** The tag is configurable (`cacheTag`, default `appearance`). A failed purge is reported to Paul on the page, never thrown, and the save stands.
- **Editors and Admins.** Paul signs in as an Editor. `state` needs `settings:read` and `save` needs `content:publish_any`; in EmDash 1.7.1's `@emdash-cms/auth` Permissions map both are Editor-level, so Editors and Admins can change the look and Authors, Contributors and Subscribers cannot. The public cannot reach the routes. A signed-in user without access sees "You don't have access to Appearance." Every admin role sees the **Appearance** item in the admin navigation: EmDash 1.7.1 has no per-page role filter for a plugin's pages, so Authors, Contributors and Subscribers who open it get that access message instead of the page.

## The admin page: a React page, not `settingsSchema`

EmDash offers two ways to give a plugin a settings screen. This plugin uses a **React admin page** (`./admin`, built into `dist/admin` with the rest of the package and mounted at `/_emdash/admin/plugins/appearance/appearance`; React and `emdash/plugin-utils` are the host's, not bundled). Why:

- `admin.settingsSchema` (the auto-generated form) knows `secret`, `boolean` and `number` fields. It has no colour picker, no text field and no list of fields built from the site's own roles, which is what this page is.
- Block Kit (the declarative alternative) has no colour input either, and the form here is data-driven (one block per declared role) with live validation messages next to each field.
- A React page is a plain `<input type="color">` plus text inputs. It needs only React, which the host provides. It deliberately uses plain HTML controls and a small scoped stylesheet instead of Kumo, so there is no exact Kumo version to pin to match `@emdash-cms/admin`, and no Lingui peer. The cost: it does not pick up the admin's own look (it follows the text colour and font, nothing more).

The page talks to two routes with `apiFetch` from `emdash/plugin-utils`:

| route (`POST /_emdash/api/plugins/appearance/...`) | does |
| --- | --- |
| `state` | the form's declaration, the site's defaults, the saved overrides, the resolved appearance |
| `save` | body `{ "overrides": { colors, text, shape, links, buttons } }` (the complete set; it replaces what is stored); validates, checks Google Fonts, stores (with any fonts Google did not serve), purges. A rejected save answers 400 with `details.errors`: a list of `{ path, message }` |

The pure part of the page (what it sends, how a failure and the server's `{ path, message }` errors find their fields, the unknown-font notice, the colour-picker value) is in `src/admin/form.ts`. Its tests (`src/admin/form.test.ts`) call those functions directly, a deliberate exception to testing only through the plugin's public seams: the page itself is not rendered in a browser by this package's tests, and this is the cheapest way to cover what it does that is not drawing.

## Install

```sh
pnpm add @losrc/emdash-plugin-appearance
```

Declare the site's design once, in a module both `astro.config` and the middleware import:

```ts
// src/appearance.ts
import type { AppearanceOptions } from '@losrc/emdash-plugin-appearance';

export const appearanceOptions: AppearanceOptions = {
  colors: [
    { role: 'primary', label: 'Primary', default: '#7a3e9d' },
    { role: 'surface', label: 'Page background', default: '#ffffff' },
    { role: 'text', label: 'Text', default: '#222222' },
  ],
  textRoles: [
    { role: 'h1', label: 'Heading 1', defaults: { family: 'Cormorant Garamond', weight: 400, italic: false, letterSpacing: 0, lineHeight: 1.1, textCase: 'none', color: '#222222', size: 'step-5' } },
    { role: 'body', label: 'Body', defaults: { family: 'Lato', weight: 400, italic: false, letterSpacing: 0, lineHeight: 1.6, textCase: 'none', color: '#222222', size: 'step-0' } },
  ],
  // The steps of the site's fluid type scale a text role may use: name, label and the theme's custom property.
  steps: [
    { name: 'step-0', label: 'Body', var: '--step-0' },
    { name: 'step-3', label: 'Large', var: '--step-3' },
    { name: 'step-5', label: 'Display', var: '--step-5' },
  ],
  shape: { radius: 6, borderWidth: 1 },
  links: { underline: true, hoverColor: '#5a2d73' },
  buttons: { radius: 6, hoverColor: '#5a2d73' },
};
```

```js
// astro.config.mjs
import { appearancePlugin } from '@losrc/emdash-plugin-appearance';
import { appearanceOptions } from './src/appearance';

emdash({ plugins: [appearancePlugin(appearanceOptions)] });
```

It is a native plugin: list it in `plugins`, never in `sandboxed`. A declaration with a mistake (a default that is not a colour, a size that is not a declared step, a bad name) throws when `astro.config` loads, naming every problem.

## Options

JSON-serialisable (EmDash serialises plugin options into a virtual module), so no functions.

| option | holds |
| --- | --- |
| `colors` | `{ role, label, default }[]`. `role`: lower-case letters, digits and hyphens, starting with a letter; it becomes `--color-<role>`. `default`: a colour |
| `textRoles` | `{ role, label, defaults }[]`; `defaults` is a complete text style: `family`, `weight`, `italic`, `letterSpacing`, `lineHeight`, `textCase`, `color`, `size` (a step name). `role` becomes `--font-<role>-...` |
| `steps` | `{ name, label?, var }[]`: the fluid type scale steps a size can be, and the theme's custom property for each (`--step-3`). At least one |
| `shape` | `{ radius, borderWidth }`, px |
| `links` | `{ underline, hoverColor }` |
| `buttons` | `{ radius?, hoverColor }`: the button corner radius (px; left out, it is the shape radius at declaration, and then a setting of its own) and the colour on hover |
| `fallbackFamilies` | what follows a chosen font in `font-family`. Default `['system-ui', 'sans-serif']` |
| `selfHostedFamilies` | families the theme serves itself: never in the Google Fonts link, never checked on save. Default none |
| `cacheTag` | the tag saving purges. Default `appearance` |

Limits: weight a whole hundred 100 to 900; letter spacing -0.1 to 0.5 em; line height 0.8 to 3; radius (corners and buttons) 0 to 64 px; border width 0 to 12 px; family names are letters, digits, spaces and hyphens, up to 60 characters.

## Using it on the site

```ts
// src/middleware.ts
import { defineMiddleware } from 'astro:middleware';
import { getAppearance } from '@losrc/emdash-plugin-appearance';
import { appearanceOptions } from './appearance';

export const onRequest = defineMiddleware(async (context, next) => {
  // The admin and its API do not show the site's appearance.
  if (context.url.pathname.startsWith('/_emdash')) return next();
  context.locals.appearance = await getAppearance(appearanceOptions);
  return next();
});
```

Add `appearance: import('@losrc/emdash-plugin-appearance').Appearance` to `App.Locals` in `src/env.d.ts`. `getAppearance` returns plain data (it survives `JSON.stringify`) and never throws for a storage problem: the page gets the site's defaults and the failure is logged.

In the layout's `<head>`, three lines:

```astro
---
import { appearanceToCss, googleFontsHref } from '@losrc/emdash-plugin-appearance/core';
const { appearance } = Astro.locals;
const fonts = googleFontsHref(appearance);
---
{fonts && <link rel="preconnect" href="https://fonts.googleapis.com" />}
{fonts && <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />}
{fonts && <link rel="stylesheet" href={fonts} />}
<style set:html={appearanceToCss(appearance)} />
```

There is no Astro component in the package. A `.astro` file shipped from `node_modules` needs the site's build to compile it (`vite.ssr.noExternal`), which this package cannot test, and it would be those same lines.

Put it before the theme's own stylesheet uses the variables, and have the theme read them with its own values as the fallback, so the site still works if the plugin is off: `font-family: var(--font-body-family, 'Lato', sans-serif)`, `font-size: var(--font-body-size, var(--step-0))`, `border-radius: var(--radius, 6px)`.

If the site sets a Content Security Policy, the inline `<style>` needs a nonce or `style-src 'unsafe-inline'`, and the Google Fonts link needs `style-src https://fonts.googleapis.com` and `font-src https://fonts.gstatic.com`.

### The CSS

`appearanceToCss(appearance)` returns one `:root{...}` rule, in this order (every role the site declared):

```css
:root{
  --color-<role>: #7a3e9d;
  --font-<role>-family: "Lora","Cormorant Garamond",system-ui,sans-serif;
  --font-<role>-weight: 700;
  --font-<role>-style: italic;            /* or normal */
  --font-<role>-letter-spacing: 0.02em;
  --font-<role>-line-height: 1.25;
  --font-<role>-text-transform: uppercase; /* none, uppercase, lowercase, capitalize */
  --font-<role>-color: #222222;
  --font-<role>-size: var(--step-3);       /* the theme's step */
  --radius: 6px;
  --border-width: 1px;
  --link-decoration: underline;            /* or none */
  --link-hover-color: #5a2d73;
  --button-radius: 6px;
  --button-hover-color: #5a2d73;
}
```

A chosen font that fails to load falls back to the **theme's own family for that role**, then to `fallbackFamilies`, so an unknown family never breaks the page. A family Google Fonts does not know (see below) is not even in the stack: the theme's own family comes first. A family Google knows but not in the chosen weight or italic stays in the stack, and its regular weight is used.

**Injection.** Every value is checked as it is written (the same checks as on save). A value that does not pass is left out, so even a stored document that was tampered with, or an appearance built by hand, writes nothing but plain values: the output holds no `<`, `>` or `}` but the last, and family names are only letters, digits, spaces and hyphens inside double quotes. It is safe in `set:html` on a `<style>`.

### Google Fonts

`googleFontsHref(appearance)` returns one `https://fonts.googleapis.com/css2?...&display=swap` URL for every family, weight and italic in use (families in alphabetical order, axis tuples sorted, so the same choices give the same URL), or `null` when nothing needs Google. Families listed in `selfHostedFamilies` are left out.

The theme's own family for each role is in the link too, at the weight and italic the theme gives that role, whenever the chosen family is another or is flagged (below). It is what the stack falls back to, so it has to load. A theme family listed in `selfHostedFamilies` is left out.

Google answers a css2 request with a 400 for a family, weight or italic it does not serve. In a combined URL it serves the valid families and ignores the bad ones, unless none is valid, so a bad font does not on its own break the link. The check on save exists anyway, to tell Paul: without it a misspelt family would silently show the theme's font and he would not know why. So **on save** the plugin asks Google (`network:request`, limited to `fonts.googleapis.com`) about each family, weight and italic the save newly asks for (only what the site's own design does not already use). **An unknown font never blocks the save.** When a family with its weights is refused, the plugin asks for the bare family to tell two cases apart, and stores what it found with the choice:

- **The family is unknown** (a misspelling, or the wrong case: Google's names are case-sensitive). `unknownFamilies` holds it. The page says "Google Fonts doesn't know 'lato' (names are case-sensitive, e.g. 'Lato'); the site's own font is used instead." `googleFontsHref` and `appearanceToCss` leave the family out, so the text falls back to the theme's own font.
- **The family is known, but not that weight or italic.** `unavailableFonts` holds the variants Google refused (each variant is asked about on its own, so only the ones it refused are flagged). The page says "Lobster has no 700 weight on Google Fonts; its regular weight is used instead." The family stays in the CSS stack and is asked for in the link without the refused variants (bare, as Google gives it, when none is left), so the family's regular (400) weight is used; the browser may synthesise bold or italic from it. A few Google families have no regular weight, so asked at a weight they lack they are reported as unknown.

The flags are worked out afresh on every save, so a corrected name clears them. `readAppearance` and `getAppearance` return them as `appearance.unknownFamilies` and `appearance.unavailableFonts`. If Google cannot be reached (a timeout of 5 s, an error, a 5xx), the save goes ahead with no flag and the page says the check was skipped; the page then falls back to the theme's font if the choice was wrong.

## Cache

Saving purges `cacheTag` (default `appearance`) with `cache.purge` from `cloudflare:workers`, imported when needed. Every page carries the appearance, so every cached page must carry the tag: `Astro.cache.set({ tags: ['appearance'] })` or a `Cache-Tag` header (the tag is exported as `DEFAULT_CACHE_TAG`). The purge is given 5 s. A purge that throws, answers `{ success: false }` or runs out of time is reported on the page ("saved, but the cache could not be cleared"), logged, and does not undo the save; saving again retries. Under `wrangler dev --local` there is no Workers cache, so the purge fails harmlessly.

The middleware reads plugin storage on every request that is not served from the cache.

## What the host needs

Nothing beyond EmDash 1.7.1 or newer on Cloudflare. No cron trigger, no email provider, no Worker variables or secrets. The plugin declares `network:request` limited to `fonts.googleapis.com`.

## For tests

`@losrc/emdash-plugin-appearance/core/testing` exports `sampleOptions` and `createMemoryContext({ fonts })`: an in-memory plugin context whose Google Fonts answer the test sets (`{ status }`, an `Error`, or `'hang'`). Never production wiring. `createPlugin(options, hooks)` takes `hooks` for a local wrapper module: `purge` (`(tags) => Promise<unknown>`; reject or resolve `{ success: false }` for a failure) and `now`. `@losrc/emdash-plugin-appearance/core` has the pure functions for a test or a script: `normaliseOptions`, `checkOverrides`, `readAppearance`, `resolveAppearance`, `appearanceToCss`, `googleFontsHref`, `parseColour`, `parseFamily`.

## Development

```sh
pnpm install
pnpm test
pnpm typecheck
pnpm build
```

## Licence

MIT
