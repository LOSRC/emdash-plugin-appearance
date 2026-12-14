# Changelog

## Unreleased (notes)

- Colours longer than 64 characters are rejected before matching; notices say a refused weight falls back to the regular weight, and that a few families have no regular weight.

## Unreleased

- First version: a native plugin with an Appearance admin page (React, plain HTML controls: colour pickers and text inputs), `state` (`settings:read`) and `save` (`content:publish_any`) routes, both open to Editors and Admins and no lower role, and the choices stored in plugin storage as overrides over the site's declared defaults.
- The site declares colour roles, text roles, the fluid type scale steps, shape and link defaults in the plugin options; a bad declaration throws when `astro.config` loads.
- Text roles: family (any Google Fonts family), weight, italic, letter spacing, line height, case, colour and size as a named step of the site's scale. Shapes, links and buttons: corner radius, border width, underline, link hover colour, button corner radius and button hover colour. No spacing, no contrast guard.
- Validation on save: colours (hex, `rgb()`, `hsl()`), family names (letters, digits, spaces, hyphens), numbers in range, sizes that are declared steps; every bad value is reported by field and nothing is saved. A value equal to the default is dropped.
- Google Fonts check on save: each family, weight and italic the save newly asks for is requested from `fonts.googleapis.com`; Google not having one never blocks the save, and an unreachable Google skips the check (5 s limit). A refused family is probed bare to tell an unknown name (flagged in `unknownFamilies`, left out of the link and the CSS stack, the notice says names are case-sensitive) from a weight or italic Google does not serve for a family it knows (flagged in `unavailableFonts`, kept in the stack, asked for without that variant so Google's nearest weight is used).
- `getAppearance(options)` for the middleware (the defaults when nothing is saved or storage cannot be read), `appearanceToCss(appearance)` (`:root{...}` custom properties, buttons included, every value re-checked as it is written) and `googleFontsHref(appearance)` (one css2 URL, `display=swap`).
- Saving purges the configurable cache tag (default `appearance`); a purge that throws, answers `{ success: false }` or takes over 5 s is reported on the page and logged, never thrown.
- The admin page is built into `dist/admin` with the rest of the package (export `./admin`, with types); no source is shipped.
- The theme's own family for each text role is in the Google Fonts link, at the role's default weight and italic, whenever the chosen family differs or is flagged, so the fallback in the CSS stack actually loads (unless it is in `selfHostedFamilies`).
- Overrides keys are matched with `Object.hasOwn`: `__proto__`, `constructor`, `toString` and the like are refused as unknown settings (400), never stored and never a 500.
- Colours are checked to exactly hex (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) or `rgb()`/`rgba()`/`hsl()`/`hsla()` all-comma (`rgb(10, 20, 30)`, `rgba(10, 20, 30, 0.5)`) or all-space (`rgb(10 20 30 / 0.5)`); mixed separators are refused.
- README: the middleware snippet skips `/_emdash` paths; every admin role sees the Appearance navigation item (EmDash 1.7.1 has no per-page role filter), lower roles get the access message; Google serves the valid families of a combined URL and ignores bad ones unless none is valid, and the save check exists to tell Paul.
