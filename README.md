# Tailored Dark Mode

Firefox extension. Bright pages get an automatic dark base; whatever it misses can be picked and fixed by hand.

## Try it

1. Open `about:debugging#/runtime/this-firefox`
2. "Load Temporary Add-on…" and choose `extension/manifest.json`
3. Click the toolbar icon to open the sidebar

A temporary add-on is gone after a Firefox restart, and its edits may be too, so export them first.
For a permanent install the package from `npm run build` has to be signed at addons.mozilla.org ("On your own" = unlisted).

Turn off other dark mode extensions and userscripts on the same pages.

## Use it

- **Auto / On / Off** is stored per site. Auto darkens the page only when it is bright.
- **Pick element** (Alt+Shift+P): click an element. ↑ ↓ moves to parent or child, Enter selects, Esc cancels.
- **Only this / All similar** decides how far the edit reaches. The selector can also be typed.
- **Style as** sets several colors at once. Single colors take a palette slot or a custom value.
- **More CSS** takes any declarations. `@text`, `@surface` etc. are palette slots. Dark logo image: `filter: invert(1) hue-rotate(180deg)`.
- **Export / Import** saves the edits of a site as JSON.

## Develop

- `npm run test:unit`, `npm run test:firefox` (headless Firefox, own temporary profile), `npm run lint`
- `npm start` opens a test Firefox with the extension
- `extension/lib/palettes.js`: palettes ([onedark.nvim](https://github.com/navarasu/onedark.nvim), MIT) and roles
- `extension/lib/color.js`: which color becomes which slot
- `extension/lib/rules.js`: base CSS, site presets, edits to CSS
- `extension/content/engine.js`: rewrites the page's stylesheets
