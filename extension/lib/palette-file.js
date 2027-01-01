(() => {
  const { color } = TDM;
  const SLOTS = Object.keys(TDM.PALETTES[TDM.DEFAULT_PALETTE]);
  // https://github.com/tinted-theming/home/blob/main/styling.md
  const BASE16 = {
    bg: 'base00', surface: 'base01', raised: 'base02', border: 'base02', 'border-strong': 'base03',
    text: 'base05', muted: 'base04', accent: 'base0D', danger: 'base08', warning: 'base0A',
    success: 'base0B', purple: 'base0E', cyan: 'base0C', orange: 'base09',
  };

  function readYaml(text) {
    const entries = [...text.matchAll(/^[ \t]*([\w-]+):[ \t]*(?:"([^"\n]*)"|'([^'\n]*)'|([^\s#][^#\n]*))/gm)];
    return Object.fromEntries(entries.map(([, key, a, b, c]) => [key, (a ?? b ?? c).trim()]));
  }

  function readFile(text) {
    if (!text.trimStart().startsWith('{')) return readYaml(text);
    const { palette, colors, ...rest } = JSON.parse(text);
    return { ...rest, ...palette, ...colors };
  }

  function toHex(value) {
    const hex = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(typeof value === 'string' ? value.trim() : '')?.[1];
    if (!hex) return null;
    return `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}`.toLowerCase();
  }

  function mix(a, b, share) {
    const other = color.parse(b);
    return `#${color.parse(a).slice(0, 3)
      .map((c, i) => Math.round(c * share + other[i] * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
  }

  // github.com/…/raw/… redirects to the plain file, also for branch names with slashes.
  function githubRawUrl(link) {
    let url;
    try {
      url = new URL(link.trim());
    } catch {
      throw new Error('not a valid link');
    }
    const [, owner, repo, kind, ...path] = url.pathname.split('/');
    if (url.protocol === 'https:' && url.hostname === 'raw.githubusercontent.com') return url.origin + url.pathname;
    if (url.protocol === 'https:' && url.hostname === 'github.com') {
      if (!['blob', 'raw'].includes(kind) || path.length < 2) throw new Error('link to a single file, not to a folder or repository');
      return `https://github.com/${owner}/${repo}/raw/${path.join('/')}`;
    }
    throw new Error('only https links to files on GitHub work');
  }

  function parse(text, fileName) {
    let data;
    try {
      data = readFile(text);
    } catch {
      throw new Error('not valid JSON');
    }
    const isBase16 = 'base00' in data;
    const colors = {};
    for (const slot of SLOTS) colors[slot] = toHex(data[isBase16 ? BASE16[slot] : slot]);
    if (isBase16 && colors.bg) colors.sunken = mix(colors.bg, '#000000', 0.82);

    const missing = SLOTS.filter((slot) => !colors[slot]);
    if (missing.length === SLOTS.length) throw new Error('no palette found');
    if (missing.length) throw new Error(`missing or invalid colors: ${missing.join(', ')}`);
    const [bg, fg] = [color.parse(colors.bg), color.parse(colors.text)];
    if (color.luminance(bg) >= color.luminance(fg)) throw new Error('this is a light palette');
    if (color.contrast(bg, fg) < 3) throw new Error('text is not readable on the background');

    // Some schemes use base04 as a background shade.
    if (isBase16 && color.contrast(bg, color.parse(colors.muted)) < 3.5) colors.muted = mix(colors.text, colors.bg, 0.65);

    const string = (...values) => values.find((v) => typeof v === 'string' && v.trim())?.trim().slice(0, 80) || '';
    return {
      name: string(data.name, data.scheme, fileName.replace(/\.[^.]*$/, '')),
      author: string(data.author),
      colors,
    };
  }

  const serialize = ({ name, author, colors }) => JSON.stringify({ name, author, colors }, null, 2);

  globalThis.TDM = Object.assign(globalThis.TDM || {}, { paletteFile: { parse, serialize, githubRawUrl } });
})();
