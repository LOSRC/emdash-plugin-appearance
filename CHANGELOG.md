# Changelog

## Unreleased

- First version: a native plugin with an Appearance admin page (React, plain HTML controls: colour pickers and text inputs), `state` (`settings:read`) and `save` (`content:publish_any`) routes, both open to Editors and Admins and no lower role, and the choices stored in plugin storage as overrides over the site's declared defaults.
- The site declares colour roles, text roles, the fluid type scale steps, shape and link defaults in the plugin options; a bad declaration throws when `astro.config` loads.
- Text roles: family (any Google Fonts family), weight, italic, letter spacing, line height, case, colour and size as a named step of the site's scale. Shapes, links and buttons: corner radius, border width, underline, link hover colour, button corner radius and button hover colour. No spacing, no contrast guard.
- Validation on save: colours (hex, `rgb()`, `hsl()`), family names (letters, digits, spaces, hyphens), numbers in range, sizes that are declared steps; every bad value is reported by field and nothing is saved. A value equal to the default is dropped.
- Google Fonts check on save: each family, weight and italic the save newly asks for is requested from `fonts.googleapis.com`; one Google does not have never blocks the save: it is saved, flagged, shown as a notice on the page, and left out of the Google Fonts link and the CSS stack so the text falls back to the site's own font; an unreachable Google skips the check (5 s limit).
- `getAppearance(options)` for the middleware (the defaults when nothing is saved or storage cannot be read), `appearanceToCss(appearance)` (`:root{...}` custom properties, buttons included, every value re-checked as it is written) and `googleFontsHref(appearance)` (one css2 URL, `display=swap`).
- Saving purges the configurable cache tag (default `appearance`); a purge that throws, answers `{ success: false }` or takes over 5 s is reported on the page and logged, never thrown.
- The admin page is built into `dist/admin` with the rest of the package (export `./admin`, with types); no source is shipped.
