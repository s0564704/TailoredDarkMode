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

  async function getPaletteName() {
    const { palette } = await browser.storage.local.get('palette');
    return palette in TDM.PALETTES ? palette : TDM.DEFAULT_PALETTE;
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
    store: { getSite, saveSite, getPaletteName, savePaletteName, locate, getVerdict, saveVerdict },
  });
})();
