# Tailored Dark Mode

Firefox extension. Bright pages get an automatic dark base; whatever it misses can be picked and fixed by hand.

![A bright page turns dark, then the palette changes](docs/dark.gif)

**Click what annoys you and remove it.**

![A newsletter bar and a menu entry are picked and removed](docs/remove.gif)

**Keep a bar visible while scrolling.**

![The top bar is made sticky and stays while the page scrolls](docs/sticky.gif)

**Pop something out, then move and resize it.**

![A clip pops out of the page, stays while the page scrolls, and is moved and enlarged from the sidebar](docs/popout.gif)

**Dim all pictures and videos at once.**

![The page turns dark, then one switch dims all six pictures](docs/pictures.gif)

**Make small fields bigger, add a border to a sidebar.**

![A text field is dragged bigger and set to 420 pixels wide, then the navigation gets a blue line on its right](docs/forms.gif)

## Try it

1. Download the files: **Code → Download ZIP** on GitHub and unpack it, or
   `git clone https://github.com/s0564704/TailoredDarkMode.git`
2. Open `about:debugging#/runtime/this-firefox` in Firefox 142 or newer
3. "Load Temporary Add-on…" and choose `extension/manifest.json` in the downloaded folder
4. Click the toolbar icon to open the sidebar

To update, download again or run `git pull`, then click "Reload" in `about:debugging`.

A temporary add-on is gone after a Firefox restart, and its edits may be too, so export them first.
For a permanent install the package from `npm run build` has to be signed at addons.mozilla.org ("On your own" = unlisted).

Turn off other dark mode extensions and userscripts on the same pages.

## Use it

- **Auto / Force / Off** is stored per site. Auto darkens bright pages. On a page that is already dark it only steps in for large bright parts. Force puts your palette on
  everything, also on pages that are already dark; strong colors such as colored buttons stay. Off changes nothing but your own edits.
- **Pick element** (Alt+Q): click an element. ↑ ↓ moves to parent or child, Enter selects, Esc cancels.
- **Edits on this site** lists what you changed. The pencil gives an edit a name of your own; leave it empty to go back to the automatic one.
- **Only this / All similar** decides how far the edit reaches. The selector can also be typed.
- **Parent** selects the element around the picked one, **Back** returns. Hovering either one outlines the element it leads to in blue. The selected element keeps an orange frame until you click **Accept element** or close the editor; hovering **Pick element** shows it again. Use it when something is hidden but its box stays, for example around embedded frames.
- **Hint**: when the element around the picked one is probably the one you want, a line below says why and selects it in one click.
- **Actions**: Remove, Hide (keeps the space), Dim, Stick to top, Unstick, Pop out, Duplicate, To front, To back, Full width, Full height, No backdrop, Invert. Click again to undo one.
- **Stick to top** holds an element at the top as soon as you scroll past it, also where plain CSS cannot, for example a picture inside its own paragraph. It is the new top then: other stuck elements line up below it, also menus and headings that the page keeps at the top itself. Once held, it has the same bar and corner as a popout, so it can be moved and resized; back at its old place it is part of the page again.
- Point at a popout, or **hold Ctrl** on the page, to see the bar and the corner of popouts and held elements. **Pin** on the bar, or **Always show popout bars** in the sidebar, keeps them visible.
- **Pop out** lifts a video or anything else out of the page into a small window that stays while you scroll. Drag its bar to move it and the blue corner to resize it, × puts it back. If it is see-through, it takes along the background it was on; a background color of your own wins. **Ratio** on the bar decides whether it keeps its aspect ratio while resizing; that is on for videos and pictures and off for anything else. Place and size are remembered for the site. A video inside an embedded frame pops out with its frame.
- **Duplicate** puts a copy right after an element, for example to see one list in two orders. The copy follows the original, and clicks in it reach the original. **Copy** below the actions sorts it: reversed, or by a text, number or date found in the entries. Select the copy to pop it out, stick it or change its looks; the original can be removed or hidden while the copy stays.
- **Drag the selected element** on the page to move it, as long as it has its orange frame. A click without moving still works as usual.
- **Position and size**: the small window stands for the element, the frame around it for the visible part of the page. Drag it to move the element and its blue corner to resize it, or use the arrows around it (10 px, with Shift 1 px, hold to go on). Below you type width and height, pick an aspect ratio, and lock it so both change together. **×** resets one of them, **Reset** the place and size. It only looks moved, everything around it stays where it is. Moved or sized beyond the box around it, it is shown above the page, so nothing cuts it off.
- **Minimum size**: type a width or height (`600`, `50%`, `20rem`) to make something bigger. It never shrinks anything; an empty field restores the original.
- **Changes apply to**: the element, also its children, or everything inside. Edits made on a child itself always win.
- **Move changes to parent** takes the changes off the element and puts them on the one around it.
- **Style as** sets several colors at once. Single colors take a palette slot or a custom value.
- **Your own actions and styles**: **New** makes one from the changes of the current element. **Edit** next to the heading lets you click one to rename, change or remove it, built-in ones too. Change the values with the same controls as for an element, or switch to **CSS** and type them; **Restore defaults** brings those back. They work on all sites. Elements that already use one keep their values.
- **Border**: the buttons under the border color put a 1px line on all sides or on single ones. A color alone also draws a border if there is none.
- **Corners**: type a radius (`8`, `50%`) or pick square, slightly rounded, rounded or pill.
- **Corners**, **More size and position**, **Custom CSS** and **Selector and path** are folded away below.
- **Custom CSS** takes any declarations and shows them on the page while you type. **Remove** takes them off the page but keeps the text, **Apply** puts them back, **Clear** empties the field. Notes below the field point out mistakes and values that are overwritten. `@text`, `@surface` etc. are palette slots. Dark logo image: use Invert.
- **Dim pictures and videos** (Alt+Shift+D) darkens all pictures, videos and canvases of a site, also in embedded frames.
  The key works without the sidebar. It can be changed in Firefox under Add-ons → ⚙ → Manage Extension Shortcuts.
- **Undo, Redo and the clock button** work on all changes of a site. The clock lists the last 50 steps; click one to go there.
  The list stays until Firefox closes. Switching the palette is not part of it.
- **Cancel** closes the editor and discards everything changed since the element was picked or opened. Undo brings it back.
- **Save and close** closes the editor. Changes are also stored as you make them; reopen an edit from the list below.
- **Export / Import** saves the edits of a site as JSON, together with your own, changed and removed actions and styles.

## Colors

All palettes are the dark styles of [onedark.nvim](https://github.com/navarasu/onedark.nvim) by navarasu, used under the
MIT license (`extension/lib/onedark-LICENSE.txt`). The default is its "deep" style.

**Palette → Import file** reads palettes exported here and [Base16 scheme files](https://github.com/tinted-theming/schemes/tree/spec-0.11/base16)
(`.yaml`, dark ones only), several at once. A link to such a file on GitHub works too. It is loaded once, so later
changes there need a new import. Palettes are stored in the Firefox profile. To make your own palette, export one,
change the hex values and the name, and import it again.

## Develop

- `npm run test:unit`, `npm run test:firefox` (headless Firefox, own temporary profile), `npm run lint`
- `npm start` opens a test Firefox with the extension
- `extension/lib/palettes.js`: palettes and roles
- `extension/lib/palette-file.js`: palette import and export
- `extension/lib/presets.js`: the action and style shortcuts
- `extension/lib/border.js`: borders per side
- `extension/lib/size.js`: width and height shortcuts to CSS
- `extension/lib/color.js`: which color becomes which slot
- `extension/lib/history.js`: steps for undo and redo
- `extension/lib/rules.js`: base CSS, site presets, edits to CSS
- `extension/content/engine.js`: rewrites the page's stylesheets
- `docs/demo`: records the GIFs above from a made-up page (needs `ffmpeg` and `uv`), for `dark`, `remove`, `sticky`, `pictures` and `forms`:
  `node docs/demo/record.mjs dark /tmp/dark && uv run --with pillow docs/demo/render.py /tmp/dark docs/dark.gif`

## License

[GPL-3.0-or-later](LICENSE): you may use, change and share this. If you pass on a copy or a changed version, it has to
stay under the same license, with its source code. The onedark.nvim colors keep their MIT license.
