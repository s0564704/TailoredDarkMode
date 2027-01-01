(() => {
  const key = (host) => `site:${host}`;
  const emptySite = () => ({ mode: 'auto', edits: [] });

  async function getSite(host) {
    const stored = await browser.storage.local.get(key(host));
    return { ...emptySite(), ...stored[key(host)] };
  }

  async function saveSite(host, site) {
    if (site.mode === 'auto' && !site.edits.length) await browser.storage.local.remove(key(host));
    else await browser.storage.local.set({ [key(host)]: site });
  }

  const BUILT_IN = Object.fromEntries(Object.entries(TDM.PALETTES)
    .map(([id, colors]) => [id, { name: `Onedark ${id}`, colors, builtIn: true }]));

  // Imported palettes are stored as { "user:<name>": { name, author, colors } }.
  async function getPalettes() {
    const { palettes } = await browser.storage.local.get('palettes');
    return { ...BUILT_IN, ...palettes };
  }

  async function addPalettes(list) {
    const { palettes } = await browser.storage.local.get('palettes');
    const added = Object.fromEntries(list.map((p) => [`user:${p.name.toLowerCase()}`, p]));
    await browser.storage.local.set({ palettes: { ...palettes, ...added } });
    return Object.keys(added);
  }

  async function removePalette(id) {
    const { palettes } = await browser.storage.local.get('palettes');
    delete palettes?.[id];
    await browser.storage.local.set({ palettes: palettes || {} });
  }

  async function getPaletteName() {
    const { palette } = await browser.storage.local.get('palette');
    return Object.hasOwn(await getPalettes(), palette) ? palette : TDM.DEFAULT_PALETTE;
  }

  const savePaletteName = (palette) => browser.storage.local.set({ palette });

  function locate(url) {
    const u = new URL(url);
    return { host: u.hostname || u.protocol, path: u.pathname };
  }

  // One site can mix bright and dark areas, so the first path segment counts too.
  // Kept for the browser session only, so visited hosts never end up on disk.
  const verdictKey = (url) => {
    const { host, path } = locate(url);
    return `bright:${host}/${path.split('/')[1] || ''}`;
  };
  const getVerdict = async (url) => (await browser.storage.session.get(verdictKey(url)))[verdictKey(url)];
  const saveVerdict = (url, bright) => browser.storage.session.set({ [verdictKey(url)]: bright });

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    store: { getSite, saveSite, getPalettes, addPalettes, removePalette, getPaletteName, savePaletteName, locate, getVerdict, saveVerdict },
  });
})();
