import test, { before, after } from 'node:test';
import { launch, DARK } from './helper.js';

const filler = '<p class="muted">Lorem ipsum dolor sit amet consectetur. </p>'.repeat(8);
let b;
before(async () => {
  b = await launch({
    css: { '/site.css': '@import "more.css"; .cdn{background:#fff;color:#111}', '/more.css': '.imported{background:#f5f5f5}' },
    headers: (cdn) => ({ '/csp': { 'content-security-policy': `default-src 'none'; style-src ${cdn}` } }),
    pages: {
      '/bright': `<style>
          :root{--panel:#fff;--ink:#222;--ch:255 255 255}
          body{background:#fff;color:#111} .muted{color:#666}
          .var{background:var(--panel);color:var(--ink);border:1px solid var(--panel)}
          .channel{background:rgb(var(--ch) / 1)}
          .brand{background:#fe2c55;color:#fff} input.styled{background:#fff;border:1px solid #ddd;color:#000}
          .late{}
          .line{border:1px solid var(--panel);border-width:0 0 1px}
          .fade{background:linear-gradient(rgba(255,255,255,0),var(--panel));background-repeat:no-repeat}
        </style>
        <form><input id="plain" placeholder="name"><input id="styled" class="styled" placeholder="title"><select><option>a</select><textarea>t</textarea>
        <button id="native" type="button">b</button></form>
        <div id="edit" contenteditable style="background-color:#fff;color:#000">text</div>
        <div class="var">v</div><div class="channel">c</div><div class="line">l</div><div class="fade">f</div><div class="brand">brand</div>
        <table><tr><td id="old" bgcolor="#ffffff">old</td></tr></table>
        <svg width="20" height="20"><path id="icon" d="M0 0h9v9z"/><path id="black" fill="#000" d="M0 0h9v9z"/></svg>${filler}`,
      '/dark': `<style>body{background:#101014;color:#eee}</style><div id="x">${filler}</div>`,
      '/csp': `<link rel="stylesheet" href="$CDN/site.css"><div class="cdn">cdn</div><div class="imported">i</div>${filler}`,
      '/nested': `${filler}<iframe id="frame" src="/inner"></iframe><div id="open"></div><div id="closed"></div><script>
          const sheet = new CSSStyleSheet(); sheet.replaceSync('.box{background-color:#fff;color:#000}');
          window.boxes = {};
          for (const mode of ['open', 'closed']) {
            const root = document.getElementById(mode).attachShadow({ mode });
            root.innerHTML = '<div class="box">b<input></div>'; root.adoptedStyleSheets = [sheet];
            boxes[mode] = root;
          }</script>`,
      '/inner': '<style>.box{background:#fff;color:#000}</style><div class="box">inner</div>',
    },
  });
});
after(() => b?.close());

test('a bright page turns dark by itself, forms included', async () => {
  await b.open('/bright');
  await b.until(() => b.css('body', 'background-color'), DARK.bg);
  await b.until(() => b.css('body', 'color'), DARK.text);
  await b.until(() => b.css('.muted', 'color'), DARK.muted);
  for (const field of ['#plain', 'select', 'textarea']) await b.until(() => b.css(field, 'background-color'), DARK.sunken);
  await b.until(() => b.css('#styled', 'background-color'), DARK.bg);
  await b.until(() => b.css('#styled', 'color'), DARK.text);
  await b.until(() => b.css('#plain', 'color', '::placeholder'), DARK.muted);
  await b.until(() => b.css('#edit', 'background-color'), DARK.bg);
  await b.until(() => b.css('#edit', 'color'), DARK.text);
});

test('variables, channel variables, old attributes and icons are converted, brand colors stay', async () => {
  await b.until(() => b.css('.var', 'background-color'), DARK.bg);
  await b.until(() => b.css('.var', 'color'), DARK.text);
  await b.until(() => b.css('.var', 'border-top-color'), 'rgb(59, 63, 76)');
  await b.until(() => b.css('.channel', 'background-color'), DARK.bg);
  await b.until(() => b.css('.line', 'border-bottom-color'), 'rgb(59, 63, 76)');
  await b.until(() => b.css('.fade', 'background-image'), /40, 44, 52|0\.15/);
  await b.until(() => b.css('#old', 'background-color'), DARK.bg);
  await b.until(() => b.css('#icon', 'fill'), DARK.text);
  await b.until(() => b.css('#black', 'fill'), DARK.text);
  await b.until(() => b.css('.brand', 'background-color'), 'rgb(254, 44, 85)');
  await b.until(() => b.css('.brand', 'color'), 'rgb(255, 255, 255)');
});

test('styles added or changed later are converted', async () => {
  await b.driver.executeScript(`
    document.styleSheets[0].insertRule('.late{background:#fff}');
    document.body.insertAdjacentHTML('beforeend', '<div class="late">l</div><div id="set">s</div>');
    document.querySelector('#set').style.background = 'white';
    document.querySelector('#set').style.setProperty('--panel', '#f5f5f5');
    document.querySelector('#set').className = 'var2';
    document.styleSheets[0].insertRule('.var2 {outline: 2px solid var(--panel)}');`);
  await b.until(() => b.css('.late', 'background-color'), DARK.bg);
  await b.until(() => b.css('#set', 'background-color'), DARK.bg);
});

test('off restores the original colors without a reload, auto brings the base back', async () => {
  await b.setMode('off');
  await b.until(() => b.css('body', 'background-color'), 'rgb(255, 255, 255)');
  await b.until(() => b.css('.var', 'background-color'), 'rgb(255, 255, 255)');
  await b.until(() => b.css('#edit', 'color'), 'rgb(0, 0, 0)');
  await b.until(() => b.css('.line', 'border-bottom-color'), 'rgb(255, 255, 255)');
  await b.until(() => b.css('#old', 'background-color'), 'rgb(255, 255, 255)');
  await b.setMode('auto');
  await b.until(() => b.css('body', 'background-color'), DARK.bg);
});

test('a dark page stays untouched until switched on', async () => {
  await b.open('/dark');
  await new Promise((r) => setTimeout(r, 2200));
  await b.until(() => b.css('html', 'color-scheme'), 'normal');
  await b.setMode('on');
  await b.until(() => b.css('html', 'color-scheme'), 'dark');
  await b.setMode('auto');
  await b.until(() => b.css('html', 'color-scheme'), 'normal');
});

test('CSS from another domain works under a strict page policy', async () => {
  await b.open('/csp');
  await b.until(() => b.css('.cdn', 'background-color'), DARK.bg);
  await b.until(() => b.css('.imported', 'background-color'), DARK.surface);
});

test('iframes, shadow DOM and constructed stylesheets are converted', async () => {
  await b.open('/nested');
  const shadow = (mode, sel) => b.driver.executeScript(
    'return getComputedStyle(boxes[arguments[0]].querySelector(arguments[1])).backgroundColor', mode, sel);
  for (const mode of ['open', 'closed']) {
    await b.until(() => shadow(mode, '.box'), DARK.bg);
    await b.until(() => shadow(mode, 'input'), DARK.sunken);
  }
  await b.driver.switchTo().frame(b.driver.findElement({ id: 'frame' }));
  await b.until(() => b.css('.box', 'background-color'), DARK.bg);
  await b.driver.switchTo().defaultContent();
});
