(() => {
  // Extension CSS has the "user" origin: without !important the page wins, with it we win.
  const BASE_CSS = `
html[data-tdm-still], html[data-tdm-still] *, html[data-tdm-still] ::before, html[data-tdm-still] ::after { transition: none !important; }
html[data-tdm] { color-scheme: dark !important; }
html[data-tdm="top"] { background-color: var(--tdm-bg); }
input:not([type="checkbox" i], [type="radio" i], [type="range" i], [type="color" i], [type="image" i], [type="file" i]),
textarea, select {
  background-color: var(--tdm-sunken);
  color: var(--tdm-text);
  border-color: var(--tdm-border-strong);
}
button, input:is([type="button" i], [type="submit" i], [type="reset" i]), ::file-selector-button {
  background-color: var(--tdm-raised);
  color: var(--tdm-text);
  border-color: var(--tdm-border-strong);
}
input, textarea { caret-color: var(--tdm-accent); }
::placeholder { color: var(--tdm-muted); opacity: 1; }
:autofill { background-color: var(--tdm-sunken) !important; color: var(--tdm-text) !important; }
fieldset, hr { border-color: var(--tdm-border); }
dialog, [popover] { background-color: var(--tdm-surface); color: var(--tdm-text); }
`;

  // A dark page already has fitting defaults, and its icons often inherit their color.
  const BRIGHT_PAGE_CSS = `
html[data-tdm] { color: var(--tdm-text); }
a:any-link { color: var(--tdm-accent); }
svg { fill: var(--tdm-text); }
mask, clipPath { fill: #000; }
`;

  const PRESETS = {
    'www.tiktok.com': `
img[data-tt="Sidebar_Sidebar_TikTokStudioLogo"], img[data-tt="Sidebar_Sidebar_TikTokLogo"] {
  filter: invert(1) hue-rotate(180deg) !important;
}
`,
  };

  // No weight, so edits on single pictures win. Opacity would reveal pictures that the page hides.
  // Embedded players are dimmed inside their own frame.
  const MEDIA = ['img', 'video', 'canvas', 'image', 'input[type="image" i]', 'object[type^="image" i]', 'embed[type^="image" i]', '[style*="url("]:empty'];
  const MEDIA_CSS = `:where(${MEDIA.join(', ')}) { filter: brightness(0.6) !important; }\n`;

  const unsafe = (text) => /[{}]|\/\*|<\//.test(text);

  const splitParts = (css) => (css.replace(/\/\*[\s\S]*?\*\//g, ' ').match(/(?:"[^"]*"|'[^']*'|\([^)]*\)|[^;"'(])+/g) || [])
    .map((part) => part.trim()).filter(Boolean);

  function readDeclaration(part) {
    const colon = part.indexOf(':');
    const prop = part.slice(0, colon).trim();
    const value = part.slice(colon + 1).replace(/!\s*important\s*$/i, '').trim();
    return colon > 0 && /^-{0,2}[a-z][\w-]*$/i.test(prop) && value ? [prop, value] : null;
  }

  const splitDeclarations = (css) => splitParts(css).map(readDeclaration).filter(Boolean);

  const resolve = (value) => value.replace(/@([a-z][a-z-]*)/g, 'var(--tdm-$1)');

  // Our own frames on the page are not part of it.
  const INSIDE = { children: ' > :not(:where(tdm-overlay))', all: ' :not(:where(tdm-overlay))' };

  // withCopies: some edit of the page has made a copy of an element.
  function editToCss(edit, withCopies = false) {
    const { float, copy } = TDM;
    const written = (edit.selector || '').trim();
    if (edit.enabled === false || !written || unsafe(written)) return '';
    const source = withCopies && copy.read(edit.props);
    if (source) {
      // A copy looks the same, but the original can be hidden or moved without it.
      const { [copy.PROP]: gone, ...props } = edit.props;
      const original = written.includes('::') ? written : `:is(${copy.skipCopies(written)}):not(${copy.selectorFor(source.id)})`;
      return editToCss({ ...edit, props: float.isPopout(props) ? float.clear(copy.look(props)) : copy.look(props), selector: `:where(${copy.selectorFor(source.id)})` })
        + editToCss({ ...edit, props, selector: original });
    }
    const selector = withCopies ? copy.skipCopies(written) : written;
    const popout = float.isPopout(edit.props);
    const declarations = Object.entries(edit.props || {})
      .filter(([prop]) => prop !== float.STUCK && (!popout || (prop !== float.POPOUT && !float.PLACE.includes(prop)))) // content/floats.js places it.
      .filter(([prop, value]) => /^-{0,2}[a-z][\w-]*$/i.test(prop) && value && !/;/.test(value))
      .concat(splitDeclarations(edit.cssOff ? '' : edit.css || ''))
      .filter(([, value]) => !unsafe(value))
      .map(([prop, value]) => `  ${prop}: ${resolve(value)} !important;`);
    if (!declarations.length) return '';
    const block = ` {\n${declarations.join('\n')}\n}\n`;
    const inside = INSIDE[edit.inside];
    // :where() has no weight, so an edit made on the child itself always wins.
    return selector + block + (inside && !selector.includes('::') ? `:where(${selector})${inside}${block}` : '');
  }

  function matchesPath(pattern, path) {
    if (!pattern) return true;
    const source = pattern.split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp(`^${source}$`).test(path);
  }

  const paletteCss = (palette) =>
    `:root, ::backdrop {\n${Object.entries(palette).map(([k, v]) => `  --tdm-${k}: ${v};`).join('\n')}\n}\n`;

  function buildCss({ palette, active, keepDark, host, path, edits, dimMedia }) {
    const here = edits.filter((e) => matchesPath(e.path, path));
    const withCopies = here.some((e) => e.enabled !== false && TDM.copy.read(e.props));
    const own = (dimMedia ? MEDIA_CSS : '') + (here.some(TDM.float.kind) ? TDM.float.CSS : '') + here.map((e) => editToCss(e, withCopies)).join('');
    if (!active && !own) return '';
    return paletteCss(palette) + (active ? BASE_CSS + (keepDark ? '' : BRIGHT_PAGE_CSS) + (PRESETS[host] || '') : '') + own;
  }

  const cleanName = (name) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 60) : '');

  function sanitizeEdits(data) {
    if (!Array.isArray(data)) throw new Error('This file does not contain a list of edits.');
    const strings = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => typeof v === 'string'));
    return data.filter((e) => e && typeof e.selector === 'string').map((e) => ({
      id: crypto.randomUUID(),
      selector: e.selector,
      path: typeof e.path === 'string' ? e.path : '',
      enabled: e.enabled !== false,
      props: strings(e.props),
      css: typeof e.css === 'string' ? e.css : '',
      ...(cleanName(e.name) ? { name: cleanName(e.name) } : {}),
      ...(e.cssOff === true ? { cssOff: true } : {}),
      ...(Object.hasOwn(INSIDE, e.inside) ? { inside: e.inside } : {}),
    }));
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    rules: { INSIDE, buildCss, editToCss, matchesPath, splitParts, readDeclaration, splitDeclarations, sanitizeEdits, cleanName },
  });
})();
