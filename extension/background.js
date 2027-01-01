const { store, float } = TDM;

const send = (tabId, message) => browser.tabs.sendMessage(tabId, message).catch(() => {});

const handlers = {
  async state(_, { tab }) {
    const { host, path } = store.locate(tab.url);
    const [site, name, palettes, bars] = await Promise.all([
      store.getSite(host), store.getPaletteName(), store.getPalettes(), store.getBars(),
    ]);
    return { ...site, bars, host, path, palette: palettes[name].colors };
  },

  async css({ insert, remove }, { tab, frameId }) {
    const target = { tabId: tab.id, frameIds: [frameId] };
    if (insert) await browser.scripting.insertCSS({ target, css: insert, origin: 'USER' });
    if (remove) await browser.scripting.removeCSS({ target, css: remove, origin: 'USER' });
  },

  bars: ({ always }) => store.saveBars(always),

  async hold({ down }, { tab }) {
    await browser.tabs.sendMessage(tab.id, { type: 'hold', down }, { frameId: 0 }).catch(() => {});
  },

  // The bar on a popout: moved to other sides, or put back into the page.
  async popout({ id, to }, { tab }) {
    const { host } = store.locate(tab.url);
    const site = await store.getSite(host);
    const edit = site.edits.find((e) => e.id === id);
    if (!edit) return;
    edit.props = to ? float.move(edit.props, to) : float.clear(edit.props);
    if (!Object.keys(edit.props).length && !edit.css.trim()) site.edits.splice(site.edits.indexOf(edit), 1);
    await store.saveSite(host, site);
    await browser.runtime.sendMessage({ type: 'site-changed', host }).catch(() => {}); // The sidebar may be closed.
  },

  // No cookies: the copy ends up readable for the page, so it must not hold personal content.
  async fetchCss({ url }) {
    return loadCss(url, 0);
  },
};

async function loadCss(url, depth) {
  if (!/^https?:/.test(url)) return null;
  const response = await fetch(url, { credentials: 'omit' });
  if (!response.ok || !/^text\/css/i.test(response.headers.get('content-type') || '')) return null;
  const css = absoluteUrls(await response.text(), response.url);
  return depth < 4 ? inlineImports(css, depth) : css;
}

function absoluteUrls(css, base) {
  const absolute = (path) => (/^(?:data:|blob:|#)/i.test(path) ? path : new URL(path, base).href);
  return css
    .replace(/(@import\s+)(["'])([^"']+)\2/gi, (_, at, q, path) => `${at}url("${absolute(path)}")`)
    .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s]+))\s*\)/gi, (all, a, b, c) => {
      const path = a ?? b ?? c;
      return /^(?:data:|#)/i.test(path) ? all : `url("${absolute(path)}")`;
    });
}

async function inlineImports(css, depth) {
  const imports = [...css.matchAll(/@import\s+url\("([^"]+)"\)\s*([^;]*);/gi)];
  let out = css;
  for (const [statement, url, condition] of imports) {
    if (/layer|supports/i.test(condition)) continue;
    const inner = await loadCss(url, depth + 1).catch(() => null);
    if (inner === null) continue;
    out = out.replace(statement, () => (condition.trim() ? `@media ${condition} {${inner}}` : inner));
  }
  return out;
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (sender.tab && Object.hasOwn(handlers, message.type)) return handlers[message.type](message, sender);
});

// Covers pages before their first paint. Sites that are switched off must not be covered, hence the dynamic list.
async function updateCover() {
  const off = Object.entries(await browser.storage.local.get())
    .filter(([key, site]) => key.startsWith('site:') && site.mode === 'off')
    .map(([key]) => key.slice(5)).filter((host) => /^[\w.-]+$/.test(host) && host !== 'file:');
  const cover = {
    id: 'cover', css: ['content/cover.css'], matches: ['<all_urls>'], runAt: 'document_start',
    excludeMatches: off.sort().map((host) => `*://${host}/*`),
  };
  const [registered] = await browser.scripting.getRegisteredContentScripts({ ids: ['cover'] });
  if (!registered) await browser.scripting.registerContentScripts([cover]);
  else if (`${registered.excludeMatches || ''}` !== `${cover.excludeMatches}`) await browser.scripting.updateContentScripts([cover]);
}
let coverUpdate = Promise.resolve();
const queueCoverUpdate = () => {
  coverUpdate = coverUpdate.then(updateCover).catch((error) => console.warn('[Tailored Dark Mode]', error));
};
queueCoverUpdate();

browser.storage.onChanged.addListener(async (_, area) => {
  if (area !== 'local') return;
  queueCoverUpdate();
  for (const tab of await browser.tabs.query({})) send(tab.id, { type: 'refresh' });
});

browser.tabs.onUpdated.addListener((tabId, { url }) => {
  if (url) send(tabId, { type: 'refresh' });
}, { properties: ['url'] });

browser.action.onClicked.addListener(() => browser.sidebarAction.toggle());

async function toggleMedia(tab) {
  if (!/^(?:https?|file):/.test(tab.url || '')) return;
  const { host } = store.locate(tab.url);
  const { dimMedia, ...site } = await store.getSite(host);
  await store.saveSite(host, dimMedia ? site : { ...site, dimMedia: true });
  await browser.runtime.sendMessage({ type: 'site-changed', host }).catch(() => {}); // The sidebar may be closed.
}

browser.commands.onCommand.addListener((command, tab) => {
  if (command === 'dim-media') toggleMedia(tab);
  if (command !== 'pick') return;
  browser.sidebarAction.open();
  send(tab.id, { type: 'pick' });
});
