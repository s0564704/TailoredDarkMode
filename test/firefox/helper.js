import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Builder } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';

const UUID = '6b3c1c52-6a0e-4b3e-9a51-0d6a4c0f7a11';

function serve(routes, headers = {}, delay = 0) {
  const server = http.createServer(async (req, res) => {
    if (delay) await new Promise((done) => setTimeout(done, delay));
    const body = routes[req.url.split('?')[0]];
    res.writeHead(body === undefined ? 404 : 200, {
      'content-type': req.url.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8', ...headers[req.url],
    });
    res.end(body);
  });
  return new Promise((done) => server.listen(0, () => done(server)));
}

export async function launch({ pages, css = {}, headers = () => ({}), host = 'localhost', cdnDelay = 0, idle = 30000 }) {
  const dir = mkdtempSync(join(tmpdir(), 'tdm-'));
  const xpi = join(dir, 'extension.xpi');
  execFileSync('python3', ['-m', 'zipfile', '-c', xpi, ...['manifest.json', 'background.js', 'lib', 'content', 'sidebar', 'icons'].map((f) => resolve('extension', f))]);
  const cdn = await serve(css, {}, cdnDelay);
  const cdnUrl = `http://127.0.0.1:${cdn.address().port}`;
  const site = await serve(
    Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, v.replaceAll('$CDN', cdnUrl)])),
    headers(cdnUrl),
  );
  const options = new firefox.Options().addArguments('-headless', '--width=1200', '--height=900')
    .setPreference('extensions.webextensions.uuids', JSON.stringify({ 'tailored-dark-mode@local': UUID }))
    .setPreference('network.dns.localDomains', host)
    .setPreference('media.volume_scale', '0.0') // No sound from test pages.
    .setPreference('media.autoplay.default', 5)
    .setPreference('extensions.background.idle.timeout', idle);
  const closeServers = () => {
    for (const server of [site, cdn]) {
      server.close();
      server.closeAllConnections();
    }
    rmSync(dir, { recursive: true, force: true });
  };
  const driver = await new Builder().forBrowser('firefox').setFirefoxOptions(options)
    .setFirefoxService(new firefox.ServiceBuilder().addArguments('--allow-system-access'))
    .build().catch((error) => {
      closeServers();
      throw error;
    });
  await driver.installAddon(xpi, true);
  const pageTab = await driver.getWindowHandle();
  let editorTab = null;

  const api = {
    driver,
    url: (path) => `http://${host}:${site.address().port}${path}`,
    open: async (path) => {
      await driver.switchTo().window(pageTab);
      await driver.get(api.url(path));
    },
    css: (selector, prop, pseudo = null) => driver.executeScript(
      'return getComputedStyle(document.querySelector(arguments[0]), arguments[2]).getPropertyValue(arguments[1])', selector, prop, pseudo),
    until: async (read, expected, ms = 3000) => {
      let last;
      const ok = (v) => (expected instanceof RegExp ? expected.test(v) : v === expected);
      await driver.wait(async () => ok(last = await read()), ms).catch(() => {
        throw new Error(`expected ${expected}, got ${last}`);
      });
    },
    page: () => driver.switchTo().window(pageTab),
    editor: async () => {
      if (!editorTab) {
        const handles = await driver.getAllWindowHandles();
        const base = `moz-extension://${UUID}/sidebar/sidebar.html`;
        await driver.setContext(firefox.Context.CHROME);
        await driver.executeScript(`gBrowser.selectedTab = gBrowser.addTab(arguments[0], {
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() })`, base);
        await driver.setContext(firefox.Context.CONTENT);
        await driver.wait(async () => {
          editorTab = (await driver.getAllWindowHandles()).find((h) => !handles.includes(h));
          return editorTab;
        }, 3000);
        await driver.switchTo().window(editorTab);
        await driver.wait(() => driver.executeScript("return document.readyState === 'complete' && !!window.browser"), 3000);
        const id = await driver.executeAsyncScript(
          'const done = arguments[1]; browser.tabs.query({}).then((t) => done(t.find((x) => x.url.startsWith(arguments[0])).id))',
          api.url(''));
        await driver.executeScript('location.search = `?tab=${arguments[0]}`', id);
        await driver.wait(() => driver.executeScript("return location.search && !!document.querySelector('[name=mode]:checked')"), 3000);
      }
      await driver.switchTo().window(editorTab);
    },
    // Runs a keyboard command of the extension on the page, as Firefox does when its key is pressed.
    shortcut: async (name) => {
      await api.page();
      await driver.setContext(firefox.Context.CHROME);
      try {
        await driver.executeScript(`
          const tab = gBrowser.tabs.find((t) => t.linkedBrowser.currentURI.spec.startsWith(arguments[1]));
          gBrowser.selectedTab = tab;
          const key = [...document.querySelectorAll('keyset[id^="ext-keyset-id"] key')].find((k) => k.id.endsWith(arguments[0]) || k.getAttribute('key') === 'D');
          if (!key) throw new Error('no key: ' + document.querySelectorAll('keyset[id^="ext-keyset-id"] key').length);
          key.doCommand();`, name, api.url(''));
      } finally {
        await driver.setContext(firefox.Context.CONTENT);
      }
    },
    setMode: async (mode) => {
      await api.editor();
      await driver.executeScript('document.querySelector(`[name=mode][value=${arguments[0]}]`).click()', mode);
      await api.page();
    },
    close: async () => {
      await driver.quit();
      closeServers();
    },
  };
  return api;
}

export const DARK = { bg: 'rgb(26, 33, 46)', surface: 'rgb(33, 40, 59)', sunken: 'rgb(20, 27, 36)', text: 'rgb(147, 164, 195)', muted: 'rgb(108, 125, 156)' };
