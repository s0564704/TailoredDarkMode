import assert from 'node:assert/strict';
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
      '/dark': `<style>body{background:#101014;color:#eee}</style><div class="bright" style="background:#fff;color:#111">b</div><div id="x" style="border:1px solid #30363d">${filler}</div>`,
      '/slate': `<style>:root{--card:#1e293b}body{margin:0;background:#0f172a;color:#e2e8f0;transition:background-color 2s}
          .card{background:var(--card);color:#94a3b8;border:1px solid #334155} .go{background:#238636;color:#fff}
          input{background:#020617;color:#e2e8f0}</style><div class="card">card</div><button class="go">go</button><input>${filler}
          <iframe id="frame" src="/dark"></iframe>`,
      '/csp': `<link rel="stylesheet" href="$CDN/site.css"><div class="cdn">cdn</div><div class="imported">i</div>${filler}`,
      '/nested': `${filler}<iframe id="frame" src="/inner"></iframe><div id="open"></div><div id="closed"></div><script>
          const sheet = new CSSStyleSheet(); sheet.replaceSync('.box{background-color:#fff;color:#000}');
          window.boxes = {};
          for (const mode of ['open', 'closed']) {
            const root = document.getElementById(mode).attachShadow({ mode });
            root.innerHTML = '<div class="box">b<input></div>'; root.adoptedStyleSheets = [sheet];
            boxes[mode] = root;
          }</script>`,
      '/own-dark': `<style>body{background:#161717;color:#fafafa}.green{background:#21c063}.ink{color:#0a0a0a}.knob{width:20px;height:20px;background:#fff}
          .tint{fill:#aebac1}.late-dialog{height:200px;background:#fff;color:#111}</style>${filler}
          <button class="green"><span class="ink">3</span></button><div class="knob"></div><span class="tint"><svg id="icon"><path d="M0 0h9v9z"/></svg></span>`,
      '/late-theme': `<style>body{background:#fff;color:#111}body.dark{background:#161717;color:#fafafa}body.dark .ink{color:#0a0a0a}.ink{background:#21c063}</style>${filler}<b class="ink">3</b>
          <script>setTimeout(() => { document.body.className = 'dark'; }, 2500)</script>`,
      '/dark-form': `<style>body{background:#161717;color:#fafafa}</style>${filler}<input id="field">`,
      '/cards': `<style>body{background:#fff}.card{background:var(--c0);color:var(--c1)}</style>${filler}<script>
        let last = performance.now(); window.longest = 0;
        setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 20);
        for (let i = 0; i < 500; i++) {
          const card = document.body.appendChild(document.createElement('div'));
          card.className = 'card'; card.textContent = 'card';
          for (let v = 0; v < 14; v++) card.style.setProperty('--c' + v, v % 2 ? '#222' : '#fafafa');
        }
      </script>`,
      '/media': `<div id="bg" style="width:9px;height:9px;background:url(x.png)"></div><div id="text" style="background:url(x.png)">text</div><img><video></video><canvas></canvas><iframe id="frame" src="/media-frame"></iframe>${filler}`,
      '/media-frame': '<video></video>',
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
  await b.until(() => b.css('.var', 'border-top-color'), 'rgb(42, 50, 74)');
  await b.until(() => b.css('.channel', 'background-color'), DARK.bg);
  await b.until(() => b.css('.line', 'border-bottom-color'), 'rgb(42, 50, 74)');
  await b.until(() => b.css('.fade', 'background-image'), /26, 33, 46|0\.15/);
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

test('auto keeps a dark page and darkens only its bright parts', async () => {
  await b.open('/dark');
  await b.until(() => b.css('.bright', 'background-color'), DARK.bg);
  await b.until(() => b.css('.bright', 'color'), DARK.text);
  await b.until(() => b.css('html', 'background-color'), 'rgba(0, 0, 0, 0)');
  await new Promise((r) => setTimeout(r, 1800));
  await b.until(() => b.css('body', 'background-color'), 'rgb(16, 16, 20)');
  await b.until(() => b.css('body', 'color'), 'rgb(238, 238, 238)');
  await b.until(() => b.css('#x', 'border-top-color'), 'rgb(48, 54, 61)');
});

test('the sidebar notices a dark page that is only measured after it was opened', async () => {
  const note = () => b.driver.executeScript("return document.getElementById('own-dark').hidden");
  await b.editor();
  await b.open('/bright');
  await new Promise((r) => setTimeout(r, 500));
  await b.editor();
  await b.driver.executeScript(`
    const ask = browser.tabs.sendMessage.bind(browser.tabs);
    browser.tabs.sendMessage = async (id, message, options) => {
      await new Promise((r) => setTimeout(r, 20));
      return message.type === 'is-dark' && !window.judged ? false : ask(id, message, options);
    };
    browser.runtime.onMessage.addListener((m) => { if (m.type === 'judged') window.judged = true; });`);
  await b.open('/dark');
  await b.editor();
  await b.until(note, false);
  await b.driver.executeScript('location.reload()');
  await b.until(() => b.driver.executeScript("return !!document.querySelector('[name=mode]:checked')"), true);
  await b.page();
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

test('force puts the palette on a dark page, follows palette changes and can be undone', async () => {
  await b.open('/slate');
  const look = async ([bg, card, field]) => {
    await b.until(() => b.css('body', 'background-color'), bg, 6000);
    await b.until(() => b.css('.card', 'background-color'), card);
    await b.until(() => b.css('input', 'background-color'), field);
  };
  const own = ['rgb(15, 23, 42)', 'rgb(30, 41, 59)', 'rgb(2, 6, 23)'];
  const note = () => b.driver.executeScript("return document.getElementById('own-dark').hidden");
  const choose = async (palette) => {
    await b.editor();
    await b.driver.executeScript('document.querySelector(`#palettes [value=${arguments[0]}]`).click()', palette);
    await b.page();
  };
  await look(own);
  await b.editor();
  await b.until(note, false);
  await b.setMode('force');
  await look([DARK.bg, DARK.surface, DARK.sunken]);
  await b.until(() => b.css('body', 'color'), DARK.text);
  await b.until(() => b.css('.card', 'color'), DARK.muted);
  await b.until(() => b.css('.card', 'border-top-color'), 'rgb(42, 50, 74)');
  await b.until(() => b.css('.go', 'background-color'), 'rgb(35, 134, 54)');
  await b.driver.switchTo().frame(b.driver.findElement({ id: 'frame' }));
  await b.until(() => b.css('body', 'background-color'), DARK.bg);
  await b.driver.switchTo().defaultContent();
  await b.editor();
  await b.until(note, true);
  await choose('dark');
  await look(['rgb(40, 44, 52)', 'rgb(49, 53, 63)', 'rgb(33, 37, 43)']);
  await choose('deep');

  await b.open('/slate');
  await new Promise((r) => setTimeout(r, 2000));
  await look([DARK.bg, DARK.surface, DARK.sunken]);
  await b.setMode('auto');
  await look(own);
});

test('the shortcut and the switch dim all media, in frames too', async () => {
  const sees = async (value) => {
    for (const el of ['img', 'video', 'canvas', '#bg']) await b.until(() => b.css(el, 'filter'), value);
    await b.until(() => b.css('#text', 'filter'), 'none');
    await b.driver.switchTo().frame(b.driver.findElement({ id: 'frame' }));
    await b.until(() => b.css('video', 'filter'), value);
    await b.driver.switchTo().defaultContent();
  };
  const sidebar = (script) => async () => {
    await b.editor();
    const result = await b.driver.executeScript(script);
    await b.page();
    return result;
  };
  const isOn = sidebar("return document.getElementById('dim-media').checked");
  await b.open('/media');
  await sees('none');
  await b.shortcut('dim-media');
  await sees('brightness(0.6)');
  await b.until(isOn, true);
  await sidebar("document.getElementById('undo').click()")();
  await sees('none');
  await sidebar("document.getElementById('dim-media').click()")();
  await sees('brightness(0.6)');
  await b.shortcut('dim-media');
  await sees('none');
  await b.until(isOn, false);
});

test('many elements with their own color variables do not freeze the page', async () => {
  await b.open('/cards');
  await b.until(() => b.css('.card:last-child', 'background-color'), DARK.surface, 30000);
  await new Promise((r) => setTimeout(r, 2000));
  const longest = await b.driver.executeScript('return longest');
  assert.ok(longest < 1500, `frozen for ${Math.round(longest)} ms`);
  await b.driver.executeScript("document.querySelector('.card').style.setProperty('--c0', '#ffffff')");
  await b.until(() => b.css('.card', 'background-color'), DARK.bg);
});

test('auto does nothing on a dark page until a large part of it is bright', async () => {
  await b.open('/own-dark');
  const own = async () => {
    assert.equal(await b.css('.ink', 'color'), 'rgb(10, 10, 10)');
    assert.equal(await b.css('.knob', 'background-color'), 'rgb(255, 255, 255)');
    assert.equal(await b.css('#icon', 'fill'), 'rgb(174, 186, 193)');
  };
  await b.until(() => b.css('.ink', 'color'), 'rgb(10, 10, 10)');
  await new Promise((r) => setTimeout(r, 2000));
  await own();
  await b.driver.executeScript("document.body.insertAdjacentHTML('beforeend', '<div class=\"late-dialog\">late</div>')");
  await b.until(() => b.css('.late-dialog', 'background-color'), DARK.bg);
  assert.equal(await b.css('#icon', 'fill'), 'rgb(174, 186, 193)');
  assert.equal(await b.css('body', 'background-color'), 'rgb(22, 23, 23)');
});

test('a theme that turns dark after loading is noticed', async () => {
  await b.open('/late-theme');
  await b.until(() => b.css('body', 'background-color'), DARK.bg);
  await b.until(() => b.css('body', 'background-color'), 'rgb(22, 23, 23)', 5000);
  await b.until(() => b.css('.ink', 'color'), 'rgb(10, 10, 10)');
});

test('unstyled form fields on a dark page are darkened', async () => {
  await b.open('/dark-form');
  await new Promise((r) => setTimeout(r, 2000));
  await b.until(() => b.css('#field', 'background-color'), DARK.sunken);
});
