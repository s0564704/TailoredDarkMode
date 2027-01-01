(() => {
  const key = (host) => `site:${host}`;
  const emptySite = () => ({ mode: 'auto', edits: [] });

  async function getSite(host) {
    const stored = await browser.storage.local.get(key(host));
    const site = { ...emptySite(), ...stored[key(host)] };
    if (site.mode === 'on') site.mode = 'force'; // its name until 0.1.0
    return site;
  }

  async function saveSite(host, site) {
    if (site.mode === 'auto' && !site.edits.length && !site.dimMedia) await browser.storage.local.remove(key(host));
    else await browser.storage.local.set({ [key(host)]: site });
  }

  // Only until Firefox closes, so that visited hosts of undone changes do not stay on disk.
  const historyKey = (host) => `history:${host}`;
  const getHistory = async (host) => (await browser.storage.session.get(historyKey(host)))[historyKey(host)];
  const saveHistory = (host, history) => browser.storage.session.set({ [historyKey(host)]: history });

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

  const getPresets = async () => (await browser.storage.local.get('presets')).presets;

  // change gets the saved actions and styles and modifies them.
  async function changePresets(change) {
    const saved = await getPresets();
    const presets = { actions: { ...saved?.actions }, styles: { ...saved?.styles } };
    change(presets);
    await browser.storage.local.set({ presets });
    return presets;
  }

  // Whether the bars of popouts are always there or only while Alt is held.
  const getBars = async () => (await browser.storage.local.get('bars')).bars === true;
  const saveBars = (bars) => browser.storage.local.set({ bars });

  function locate(url) {
    const u = new URL(url);
    return { host: u.hostname || u.protocol, path: u.pathname };
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    store: { getSite, saveSite, getHistory, saveHistory, getPalettes, addPalettes, removePalette, getPaletteName, savePaletteName, getPresets, changePresets, getBars, saveBars, locate },
  });
})();
