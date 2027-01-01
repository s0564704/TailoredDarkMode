import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Key, Origin } from 'selenium-webdriver';
import { launch, DARK } from './helper.js';

let b;
const SHOTS = process.env.TDM_SHOTS;
const shot = async (name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(`${SHOTS}/${name}.png`, await b.driver.takeScreenshot(), 'base64');
};

before(async () => {
  b = await launch({
    pages: {
      '/form': `<style>body{margin:0;background:#fff;font:16px sans-serif}.css-1x2y3z-DivCard{padding:20px;margin:20px;background:#f8f8f8;border:1px solid #ddd}
          button{padding:8px 16px} input,textarea{display:block;margin:8px 0;padding:8px;border:1px solid #ccc;border-radius:6px;background:#fff}</style>
        <div class="css-1x2y3z-DivCard" id="first" style="color:#a00 !important"><h2>Upload</h2><label>Title<input name="title" placeholder="Add a title"></label>
        <button id="go" onclick="document.title='clicked'">Post</button></div>
        <div class="css-9a8b7c-DivCard" id="second"><textarea name="caption" placeholder="Describe your video"></textarea></div>
        <div id="host"></div><iframe src="/inner" width="300" height="80"></iframe>
        <script>document.getElementById('host').attachShadow({mode:'closed'}).innerHTML='<div class="inside" style="height:40px">shadow</div>'</script>`,
      '/inner': '<body style="margin:0"><div class="framed" style="height:60px">framed</div>',
      '/hide': `<style>div{height:40px}.tile--raised{color:red}</style><p>${'text '.repeat(60)}</p>
        <div class="tile" id="tile" onmouseover="this.classList.add('tile--raised')" onmouseout="this.classList.remove('tile--raised')">tile</div>
        <section id="embed"><iframe class="advert" src="/inner" width="300" height="80"></iframe></section>
        <svg class="logo" width="40" height="40"><path d="M0 0h40v40H0z"/></svg>
        <div class="css-1x2y3z" id="generated1x2y3z">no stable name</div><div>other</div>`,
      '/stylex': `<style>body{margin:0;background:#fff} .xixxii4{position:fixed} .x1vjfegm{top:0;left:0;width:200px;height:100vh}
          .xeuugli{min-width:0} .xplsfxv{padding:8px} .x5yr21d{height:100%;box-sizing:border-box}</style>
        <div id="mount_0_0_4N"><div class="x9f619 x1n2onr6 xeuugli"><div class="xeuugli xvbhtw8">
          <div class="xixxii4 x1vjfegm xplsfxv xeuugli"><div class="x5yr21d xplsfxv xwhkkir xeuugli"><div class="xeuugli">Home</div><div class="xeuugli">Search</div></div></div>
          <div class="xeuugli xplsfxv xwhkkir" style="margin-left:220px"><div class="xplsfxv xwhkkir xeuugli" id="post">Post</div><p class="xlarge">text</p></div>
        </div></div></div>`,
      '/wrappers': `<style>body{margin:0;background:#fff;font:16px sans-serif}main>*{margin:20px 0}.boxed{background:#cde;padding:16px;width:240px}
          .outer,.card{width:240px}.card{height:50px;border:1px solid #ccc}.cards{display:flex;gap:8px;padding:8px;background:#eef}article{max-width:500px;background:#f5f5f5}</style>
        <main><div class="outer"><div class="middle"><div class="same" style="height:40px;background:#fdd">same</div><script></script></div></div>
        <section class="boxed"><div class="plain"><span class="label">transparent</span></div></section>
        <div class="slot"><iframe class="ad" src="/inner" width="300" height="80" style="display:block"></iframe></div>
        <div class="cards"><div class="card">one</div><div class="card">two</div></div>
        <article><p class="intro">first paragraph</p><p>second paragraph</p></article></main>`,
      '/size': `<!doctype html><style>body{margin:0}.box{width:500px;height:200px;margin-bottom:20px}.auto{height:auto}textarea{padding:10px;border:2px solid;margin:0}
          #limited{max-width:120px;max-height:50px}.row{display:flex}.row div{width:80px}.shrink{display:inline-block}</style>
        <div class="box"><textarea id="plain" cols="10" rows="2"></textarea></div>
        <div class="box auto"><textarea id="inline" style="width:90px;height:40px"></textarea></div>
        <div class="box"><textarea id="limited"></textarea></div>
        <div class="box row"><textarea id="flexed" cols="10" rows="2" style="flex:none"></textarea><div id="neighbour">next</div></div>
        <div class="shrink"><textarea id="shrunk" cols="10" rows="2"></textarea></div>`,
      '/family': `<style>div,span{display:block;padding:6px}</style><div class="outer"><div class="inner"><span class="leaf">leaf <b class="deep">deep</b></span><span class="own">own</span></div></div>`,
      '/floats': `<!doctype html><style>body{margin:0;background:#fff}p{margin:0;padding:20px}.wrap{transform:translateX(0);overflow:hidden;padding:20px}.long{height:2500px}
          #gif{display:inline-block;width:300px;height:120px;background:#fa0;vertical-align:top}#moved{width:300px;height:60px;background:#0af}
          #video{width:360px;height:180px;background:#a0f}</style>
        <p><a><span id="gif">gif</span></a></p><div class="wrap"><div id="moved">moved</div></div>
        <div class="wrap"><div id="video">video</div></div><div id="stubborn" style="width:800px;height:450px;position:relative"><video style="position:absolute;width:640px;height:360px;pointer-events:none"></video></div><iframe id="embed" src="/inner" width="300" height="80" style="display:block;border:0"></iframe><div class="long">text</div>`,
      '/tops': `<!doctype html><style>body{margin:0;background:#fff}#promo{height:40px;background:#fa0}#own{position:sticky;top:0;height:50px;background:#0af}h3{position:sticky;top:50px;height:30px;margin:0;background:#eee}
          #side{position:fixed;top:0;right:0;width:100px;height:200px;background:#a0f}#dim{position:fixed;inset:0;pointer-events:none}#foot{position:fixed;bottom:0;left:0;width:200px;height:30px;background:#0a0}.part{height:900px}
          #box{height:120px;width:200px;overflow:auto;margin-top:300px}#box b{position:sticky;top:0;display:block;height:20px;background:#ccc}</style>
        <div id="promo">promo</div><nav id="own">menu</nav><div class="part"><h3>First</h3><div id="box"><b>inner</b><div style="height:600px"></div></div></div><div class="part"></div><div id="side">side</div><div id="dim"></div><div id="foot">foot</div>`,
      '/clear': `<!doctype html><style>body{margin:0;background:#fff}main{background:#246;color:#fff;padding:20px}p,div{width:200px;height:60px;margin:0 0 20px}#half{background:rgba(255,0,0,.5)}#solid{background:#fa0}.long{height:2000px}</style>
        <main><p id="clear">clear</p><p id="half">half</p><p id="solid">solid</p></main><div class="long"></div>`,
      '/dragging': `<!doctype html><title>none</title><style>body{margin:0;background:#fff}.card{display:block;width:200px;height:80px;margin:30px;background:#fa0;color:#222}</style>
        <div><a class="card" href="#there" onclick="document.title='clicked'; return false">one</a><a class="card" href="#there">two</a></div>`,
      '/ranking': `<!doctype html><style>body{margin:0;background:#fff;color:#000}ul{margin:10px;padding:12px 20px;width:320px;list-style:none}li{padding:4px;background:#fff;color:#222}button{width:60px}</style>
        <script>addEventListener('click', (e) => { if (e.target.localName === 'button') { const li = e.target.closest('li'); li.querySelector('small').textContent = (parseInt(li.querySelector('small').textContent) + 1000) + ' views'; } });
          const grow = () => document.getElementById('list').insertAdjacentHTML('beforeend', '<li><b>Eel</b> <small>5 views</small></li>');</script>
        <section><h2>Clips</h2><ul id="list"><li><b>Dive</b> <small>860 views</small> <button>+</button></li><li><b>Crab</b> <small>1,204 views</small> <button>+</button></li><li><b>Anemone</b> <small>97 views</small> <button>+</button></li></ul>
        <ul><li>last one</li></ul></section>`,
      '/clipped': `<!doctype html><style>body{margin:0;background:#fff;height:2500px}.view{overflow:auto;width:400px;background:#eee}#picture{display:inline-block;width:300px;height:100px;background:#fa0}</style>
        <div class="view"><p style="margin:20px"><a><span id="picture">picture</span></a></p></div>`,
      '/layers': `<!doctype html><style>body{margin:0;background:#fff;height:2500px;position:relative}.a,.b{position:absolute;width:160px;height:80px;left:20px;background:#fa0}.b{left:100px;background:#0af}</style>
        <div id="plain" style="margin:20px;width:160px;height:80px;background:#fa0">plain</div><div class="b" id="plaincover" style="top:60px">x</div>
        <div style="position:relative;z-index:1"><div class="a" id="low" style="top:120px">low</div></div><div class="b" id="cover" style="top:260px;z-index:5">x</div>
        <section style="opacity:.9"><div class="a" id="faded" style="top:420px">faded</div></section><div class="b" id="fadedcover" style="top:460px;z-index:2">x</div>
        <main><div><div class="a" id="over" style="top:600px;z-index:9">over</div></div></main><p class="b" id="under" style="position:static;margin:560px 0 0 100px">x</p>
        <div><div style="position:relative;z-index:3"><div class="a" id="nested" style="top:80px">nested</div></div></div><p class="b" id="below" style="top:860px;margin:0">x</p>`,
      '/other': '<div class="css-1x2y3z-DivCard">other</div>',
    },
  });
  await b.open('/form');
  await b.until(() => b.css('body', 'background-color'), DARK.bg);
});
after(() => b?.close());

const run = (script, ...args) => b.driver.executeScript(script, ...args);
const value = (id) => run('return document.getElementById(arguments[0]).value', id);

async function pick(x, y, keys = []) {
  await b.editor();
  await run("const p = document.getElementById('pick'); if (p.matches('.accept')) p.click(); p.click()");
  await b.page();
  await new Promise((r) => setTimeout(r, 300));
  const move = b.driver.actions().move({ x, y, origin: Origin.VIEWPORT }).move({ x: x + 2, y: y + 2, origin: Origin.VIEWPORT });
  await move.perform();
  for (const key of keys) await b.driver.actions().sendKeys(key).perform();
  await shot('picking');
  await b.driver.actions().click().perform();
  await b.editor();
  await b.until(() => run("return document.getElementById('pick-label').textContent"), 'Accept element');
}

// Runs in every frame of the page while the sidebar stays in front.
const inPage = (func, ...args) => run(`return browser.tabs.query({ url: '*://localhost/*' }).then(([page]) => browser.scripting.executeScript({
  target: { tabId: page.id, allFrames: true }, args: [...arguments], func: ${func},
})).then((all) => all.map((one) => one.result).filter(Boolean))`, ...args);

async function setSelect(prop, v) {
  await run(`const s = document.querySelector('[data-prop="' + arguments[0] + '"] select');
    s.value = arguments[1]; s.dispatchEvent(new Event('change'))`, prop, v);
}

async function setColor(prop, slot) {
  await run('document.querySelector(`[data-prop="${arguments[0]}"] .choice`).click()', prop);
  await run('document.querySelector(`#choices [data-value="${arguments[0]}"]`).click()', slot);
}

const center = async (selector) => {
  await b.page();
  return run('const r = document.querySelector(arguments[0]).getBoundingClientRect(); return [Math.round(r.x + 12), Math.round(r.y + 6)]', selector);
};

test('picking selects an element without triggering it', async () => {
  await pick(...await center('#go'));
  assert.match(await value('selector'), /> button$/);
  await b.page();
  assert.notEqual(await b.driver.getTitle(), 'clicked');
});

test('a picked color applies to all similar elements and beats inline !important', async () => {
  const [x, y] = await center('#first');
  await pick(x - 8, y - 2);
  assert.equal(await value('selector'), 'div[class*="-DivCard"]');
  await b.until(() => run("return document.getElementById('count').textContent"), '2 matches on this page');
  await run("document.querySelector('[data-prop=color] .choice').click()");
  const dot = (value) => run(`return getComputedStyle(document.querySelector('#choices [data-value="' + arguments[0] + '"] .dot')).backgroundImage`, value);
  assert.match(await dot('@success'), /rgb\(139, 205, 91\)/);
  await shot('choices');
  await b.driver.actions().sendKeys('s', 's', 's', Key.ENTER).perform();
  await b.until(() => run("return document.querySelector('[data-prop=color] .choice').dataset.value"), '@success');
  await b.page();
  await b.until(() => b.css('#first', 'color'), 'rgb(139, 205, 91)');
  await b.until(() => b.css('#second', 'color'), 'rgb(139, 205, 91)');
});

test('layout values, roles and free CSS apply', async () => {
  await b.editor();
  await run("document.querySelector('#roles [data-preset=Card]').click()");
  await run("const s = document.querySelector('#layout [data-prop=position] select'); s.value = 'sticky'; s.dispatchEvent(new Event('change'))");
  await run(`for (const [p, v] of [['top', '5'], ['z-index', '7']]) {
    const i = document.querySelector('[data-prop="' + p + '"] input'); i.value = v; i.dispatchEvent(new Event('change')); }
    const c = document.getElementById('css'); c.value = 'letter-spacing: 3px; color: @danger'; c.dispatchEvent(new Event('change'))`);
  await shot('editor');
  await b.page();
  for (const [p, v] of [['background-color', DARK.surface], ['position', 'sticky'], ['top', '5px'], ['z-index', '7'], ['letter-spacing', '3px'], ['color', 'rgb(246, 88, 102)']]) {
    await b.until(() => b.css('#second', p), v);
  }
  await shot('page');
});

test('"Save and close" keeps the value still being typed, but not an invalid one', async () => {
  await b.editor();
  await run("document.getElementById('layout-box').open = true");
  const zIndex = () => b.driver.findElement({ css: '[data-prop="z-index"] input' });
  const done = () => b.driver.findElement({ id: 'done' });
  const closed = () => run("return document.getElementById('editor').hidden");
  await run("document.querySelector('[data-prop=\"z-index\"] input').select()");
  await zIndex().sendKeys('abc');
  await done().click();
  assert.equal(await closed(), false);
  await run("document.querySelector('[data-prop=\"z-index\"] input').select()");
  await zIndex().sendKeys('9');
  await shot('done');
  await done().click();
  await b.until(closed, true);
  await b.page();
  await b.until(() => b.css('#second', 'z-index'), '9');
  await b.editor();
  await run("document.querySelector('#edits .open').click()");
});

test('edits survive a reload, work with the base off and follow the palette', async () => {
  await b.open('/form');
  await b.until(() => b.css('#second', 'position'), 'sticky');
  await b.setMode('off');
  await b.until(() => b.css('body', 'background-color'), 'rgb(255, 255, 255)');
  await b.until(() => b.css('#second', 'background-color'), DARK.surface);
  await b.editor();
  await run("document.querySelector('#palettes [value=dark]').click()");
  await b.page();
  await b.until(() => b.css('#second', 'background-color'), 'rgb(49, 53, 63)');
  await b.setMode('auto');
  await b.until(() => b.css('body', 'background-color'), 'rgb(40, 44, 52)');
});

test('an imported palette is applied, survives a reload and can be deleted', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tdm-palette-'));
  const status = () => run("return document.getElementById('status').textContent");
  const hex = ['101820', '202830', '303840', '607080', '90a0b0', 'd0d8e0', 'e0e8f0', 'ffffff', 'ff0000', 'ff8800', 'ffff00', '00ff00', '00ffff', '0088ff', 'ff00ff', '884400'];
  writeFileSync(join(dir, 'ocean.yaml'), `name: "Ocean"\nauthor: "Jane"\npalette:\n${hex.map((h, i) => `  base0${i.toString(16).toUpperCase()}: "#${h}"`).join('\n')}`);
  writeFileSync(join(dir, 'broken.json'), '{"colors":{"bg":"#000"}}');
  await b.editor();
  await run("document.getElementById('done').click(); document.getElementById('palette-box').open = true");
  await b.driver.findElement({ id: 'palette-file' }).sendKeys(`${join(dir, 'ocean.yaml')}\n${join(dir, 'broken.json')}`);
  await b.until(status, /^Imported Ocean\. broken\.json: missing or invalid colors: sunken/);
  await shot('palette');
  const url = await b.driver.findElement({ id: 'palette-url' });
  await url.sendKeys('https://example.com/a.yaml', Key.ENTER);
  await b.until(status, 'a.yaml: only https links to files on GitHub work.');
  await url.clear();
  await b.open('/form');
  await b.until(() => b.css('body', 'background-color'), 'rgb(16, 24, 32)');
  await b.editor();
  await run("document.getElementById('palette-delete').click()");
  await b.driver.switchTo().alert().accept();
  await b.until(status, 'Deleted Ocean.');
  await run("document.querySelector('#edits .open').click()");
  await b.page();
  await b.until(() => b.css('body', 'background-color'), DARK.bg);
  rmSync(dir, { recursive: true });
});

test('an edit can be limited to a path', async () => {
  await b.editor();
  await run("document.getElementById('this-path').click()");
  await b.open('/other');
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(await b.css('div', 'position'), 'static');
  await b.open('/form');
  await b.until(() => b.css('#second', 'position'), 'sticky');
});

test('undo takes back the last change', async () => {
  await b.editor();
  await run("document.getElementById('undo').click()");
  await b.until(() => run("return document.querySelectorAll('#edits li').length"), 1);
  await b.open('/other');
  await b.until(() => b.css('div', 'position'), 'sticky');
  await b.open('/form');
});

test('picks inside shadow DOM and iframes, and arrow up selects the parent', async () => {
  const host = await center('#host');
  await pick(...host);
  assert.equal(await value('selector'), 'div.inside');
  const frame = await center('iframe');
  await pick(...frame);
  assert.equal(await value('selector'), 'div.framed');
  await pick(...await center('#go'), [Key.ARROW_UP]);
  assert.equal(await value('selector'), 'div[class*="-DivCard"]');
});

test('hiding works for hover classes, icons, embedded frames and elements without a stable name', async () => {
  await b.open('/hide');
  const hide = async () => {
    await run("document.querySelector('#actions [data-preset=remove]').click()");
    await b.until(() => run("return document.querySelector('#actions [data-preset=remove]').ariaPressed"), 'true');
  };
  const display = (selector) => () => b.css(selector, 'display');

  await pick(...await center('#tile'));
  assert.equal(await value('selector'), 'div.tile');
  await hide();
  await b.page();
  await b.until(display('#tile'), 'none');

  await b.editor();
  await run("document.querySelector('#actions [data-preset=remove]').click()");
  await b.until(() => run("return document.querySelector('#actions [data-preset=remove]').ariaPressed"), 'false');
  await b.page();
  await b.until(display('#tile'), 'block');

  await pick(...await center('.logo'));
  assert.equal(await value('selector'), 'svg.logo');
  await hide();
  await b.page();
  await b.until(display('.logo'), 'none');

  await pick(...await center('.css-1x2y3z'));
  await hide();
  await b.page();
  await b.until(display('.css-1x2y3z'), 'none');
  assert.equal(await run("return getComputedStyle(document.body.lastElementChild).display"), 'block');

  await pick(...await center('.advert'));
  assert.equal(await value('selector'), 'div.framed');
  for (const expected of ['body', 'iframe.advert']) {
    await run("document.getElementById('use-parent').click()");
    await b.until(() => value('selector'), expected);
  }
  await hide();
  await b.page();
  await b.until(display('.advert'), 'none');
});

test('redo brings back what was undone, until something new is changed', async () => {
  await b.open('/other');
  await pick(...await center('div'));
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const pressed = (id) => () => run("return document.querySelector(`[data-preset=${arguments[0]}]`).ariaPressed", id);
  const disabled = (id) => () => run('return document.getElementById(arguments[0]).disabled', id);
  const act = async (id, button = `[data-preset=${id}]`, state = 'true') => {
    await click(button);
    await b.until(pressed(id), state);
  };
  await act('dim');
  await act('wide');
  await act('wide', '#undo', 'false');
  await act('dim', '#undo', 'false');
  await act('dim', '#redo');
  await act('wide', '#redo');
  await b.until(disabled('redo'), true);
  await b.page();
  await b.until(() => b.css('div', 'opacity'), '0.5');
  await b.editor();
  await act('wide', '#undo', 'false');
  await act('invert');
  await b.until(disabled('redo'), true);
});

test('a border goes on one side of a navbar that has only generated classes', async () => {
  await b.open('/stylex');
  const nav = '.xixxii4 > div';
  const widths = async () => {
    await b.page();
    return run(`return [...document.querySelectorAll('div')].filter((d) => !d.matches(arguments[0]) && getComputedStyle(d).borderWidth !== '0px').length
      + ' ' + getComputedStyle(document.querySelector(arguments[0])).borderWidth`, nav);
  };
  const press = async (side, state) => {
    await b.editor();
    await run('document.querySelector(`.sides [data-side=${arguments[0]}]`).click()', side);
    await b.until(() => run('return document.querySelector(`.sides [data-side=${arguments[0]}]`).ariaPressed', side), state);
  };
  const [x] = await center(nav);
  await pick(x, 400);
  const selector = await value('selector');
  assert.doesNotMatch(selector, /\.x|mount/);
  await b.page();
  assert.equal(await run('const all = document.querySelectorAll(arguments[0]); return all.length === 1 && all[0].matches(arguments[1])', selector, nav), true);

  await press('right', 'true');
  await run("document.documentElement.style.width = '330px'; document.querySelector('.sides').scrollIntoView({ block: 'center' })");
  await shot('border');
  assert.equal(await run("return document.querySelector('#edits li:last-child strong').textContent"), 'border right');
  await b.until(widths, '0 0px 1px 0px 0px');
  assert.equal(await b.css(nav, 'border-right-style'), 'solid');
  assert.equal(await b.css(nav, 'border-right-color'), 'rgb(42, 50, 74)');
  await press('right', 'false');
  await b.until(widths, '0 0px');

  await b.editor();
  await run("document.querySelector('#roles [data-preset=\"Border only\"]').click()");
  await b.until(widths, '0 1px');
  await b.editor();
  await run("document.querySelector('#roles [data-preset=\"Border only\"]').click()");
  await b.until(widths, '0 0px');

  await b.editor();
  await run("document.getElementById('use-similar').click()");
  await b.until(() => run("return document.getElementById('count').textContent"), /^[12] match/);
  await run("document.documentElement.style.width = ''");
});

test('hints at the element around the picked one only when it is probably meant', async () => {
  const edits = () => run("return document.querySelectorAll('#edits li').length");
  await b.editor();
  for (let left = await edits(); left > 0; left--) {
    await run("document.querySelector('#edits .delete').click()");
    await b.until(edits, left - 1);
  }
  await b.open('/wrappers');
  const click = (id) => run('document.getElementById(arguments[0]).click()', id);
  const hint = () => run("const h = document.getElementById('hint'); return h.hidden ? '' : document.getElementById('hint-text').textContent");
  const canSelect = () => run("return document.getElementById('use-hint').checkVisibility()");

  await pick(...await center('.same'));
  assert.equal(await hint(), 'There is a wrapper of the same size around this.');
  await run("document.documentElement.style.width = '330px'");
  await shot('hint');
  await run("document.documentElement.style.width = ''");
  await run("document.getElementById('use-hint').dispatchEvent(new Event('mouseenter'))");
  await b.page();
  await b.until(() => run("return document.querySelectorAll('html > tdm-overlay').length"), 2);
  await shot('hint-outline');
  await b.editor();
  await run("document.getElementById('use-hint').dispatchEvent(new Event('mouseleave'))");
  await click('use-hint');
  await b.until(() => value('selector'), 'div.outer');
  assert.equal(await canSelect(), false);
  await run("document.documentElement.style.width = '300px'");
  await shot('hint-back');
  await run("document.documentElement.style.width = ''");
  await click('back');
  await b.until(() => value('selector'), 'div.same');
  assert.equal(await canSelect(), true);

  await pick(...await center('.label'));
  assert.equal(await hint(), 'The background belongs to the element around this.');
  await click('use-hint');
  await b.until(() => value('selector'), 'section.boxed');

  await pick(...await center('.ad'));
  assert.equal(await value('selector'), 'div.framed');
  assert.equal(await hint(), 'This is inside an embedded frame.');
  await click('use-hint');
  await b.until(() => value('selector'), 'iframe.ad');
  await click('back');
  await b.until(() => value('selector'), 'div.framed');

  for (const selector of ['.card', '.intro']) {
    await pick(...await center(selector));
    assert.equal(await hint(), '', selector);
  }
});

test('back and parent stay in place up to the top of the page and all the way back', async () => {
  await b.open('/wrappers');
  const click = (id) => run('document.getElementById(arguments[0]).click()', id);
  const places = () => run(`return JSON.stringify(['back', 'use-parent'].map((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    return [r.left, r.top + scrollY, r.width, r.height].map(Math.round);
  }))`);
  const usable = () => run("return ['back', 'use-parent', 'move-up'].map((id) => !document.getElementById(id).disabled).join()");

  await pick(...await center('.same'));
  const start = await places();
  assert.equal(await usable(), 'false,true,true');
  const way = ['div.middle', 'div.outer', 'main', 'body', 'html'];
  for (const expected of way) {
    await click('use-parent');
    await b.until(() => value('selector'), expected);
    assert.equal(await places(), start, expected);
    assert.equal(await usable(), expected === 'html' ? 'true,false,false' : 'true,true,true');
  }
  await shot('top');
  await click('use-parent');
  for (const expected of [...way.slice(0, -1).reverse(), 'div.same']) {
    await click('back');
    await b.until(() => value('selector'), expected);
    assert.equal(await places(), start, expected);
  }
  assert.equal(await usable(), 'false,true,true');

  await click('use-parent');
  await b.until(() => value('selector'), 'div.middle');
  await run("document.querySelector('[data-preset=dim]').click()");
  await b.until(() => run("return document.getElementById('move-up').checkVisibility()"), true);
  await click('move-up');
  await b.until(() => value('selector'), 'div.outer');
  assert.equal(await places(), start, 'after moving changes');
  await shot('moved');
  await click('cancel');

  await pick(...await center('.ad'));
  await click('use-parent');
  await b.until(() => value('selector'), 'body');
  assert.equal(await usable(), 'true,true,true');
  await click('use-parent');
  await b.until(() => value('selector'), 'iframe.ad');
  for (const expected of ['body', 'div.framed']) {
    await click('back');
    await b.until(() => value('selector'), expected);
  }
  assert.equal(await usable(), 'false,true,true');
});

test('hovering parent and back outlines where they lead, also right after a click', async () => {
  await b.open('/wrappers');
  const outlined = () => inPage(() => [...document.querySelectorAll('html > tdm-overlay')].map((el) => el.openOrClosedShadowRoot.lastElementChild.textContent.split(' ')[0]).filter(Boolean).join()).then((all) => all.join());
  const hover = async (id) => b.driver.actions().move({ origin: await b.driver.findElement({ id }) }).perform();
  const press = async (id) => b.driver.findElement({ id }).click();

  await pick(...await center('.same'));
  await hover('use-parent');
  await b.until(outlined, 'div.middle');
  await hover('host');
  await b.until(outlined, '');
  await press('use-parent');
  await b.until(() => value('selector'), 'div.middle');
  await b.until(outlined, 'div.outer');
  await hover('back');
  await b.until(outlined, 'div.same');
  await press('back');
  await b.until(() => value('selector'), 'div.same');
  await hover('host');
  await b.until(outlined, '');

  await pick(...await center('.ad'));
  await press('use-parent');
  await b.until(() => value('selector'), 'body');
  await b.until(outlined, 'iframe.ad');
  await press('use-parent');
  await b.until(() => value('selector'), 'iframe.ad');
  await hover('back');
  await b.until(outlined, 'body');
  await hover('host');
  await b.until(outlined, '');
});

test('actions and styles can be added, changed, removed, exported and imported', async () => {
  await b.open('/form');
  await pick(...await center('textarea'));
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const fill = (id, text) => run('document.getElementById(arguments[0]).value = arguments[1]', id, text);
  const labels = (box) => run('return [...document.querySelectorAll(`#${arguments[0]} button`)].map((e) => e.lastChild.textContent).join()', box);
  const hints = () => run("return document.getElementById('preset-hints').textContent");
  const css = (name) => inPage((prop) => getComputedStyle(document.querySelector('textarea')).getPropertyValue(prop), name).then(([one]) => one);
  const builtIn = await labels('actions');
  await run("return browser.storage.local.get('site:localhost').then((saved) => { window.savedSite = saved; })");

  await click('[data-preset=dim]');
  await click('#actions .add');
  assert.equal(await value('preset-css'), 'opacity: 0.5;');
  await click('#preset-save');
  assert.match(await hints(), /Give it a name/);
  await fill('preset-name', 'Ghost');
  await click('[name=preset-mode][value=css]');
  await fill('preset-css', 'opacity: 0.3; letter-spacing: 2');
  await click('#preset-save');
  assert.match(await hints(), /needs a unit/);
  await run("document.documentElement.style.width = '330px'; document.getElementById('preset-form').scrollIntoView({ block: 'center' })");
  await shot('preset-form');
  await fill('preset-css', 'opacity: 0.3; letter-spacing: 2px');
  await click('#preset-save');
  await b.until(() => labels('actions'), builtIn.replace(/New$/, 'Ghost,New'));
  await run("document.getElementById('actions').scrollIntoView({ block: 'center' })");
  await shot('preset-tiles');
  await run("[...document.querySelectorAll('#actions button')].find((e) => e.textContent === 'Ghost').click()");
  await b.until(() => css('opacity'), '0.3');
  await b.until(() => css('letter-spacing'), '2px');
  const ghost = () => run("return [...document.querySelectorAll('#actions button')].find((e) => e.textContent === 'Ghost').ariaPressed");
  await b.until(ghost, 'true');

  await click('[data-arrange=styles]');
  await click('#roles [data-preset=Card]');
  assert.match(await value('preset-css'), /^background-color: @surface;/);
  await fill('preset-name', 'Box');
  await fill('preset-css', 'background-color: @danger');
  await click('#preset-save');
  await b.until(() => labels('roles'), /^Page,Box,Input/);
  await click('#roles [data-preset=Input]');
  await click('#preset-delete');
  await b.until(() => labels('roles'), /^Page,Box,Button/);
  await shot('preset-arrange');
  await click('[data-arrange=actions]');
  await click('#actions [data-preset=wide]');
  assert.equal(await run("return document.getElementById('preset-save').checkVisibility()"), false);
  await click('#preset-delete');
  await b.until(() => labels('actions'), /To back,Full height/);
  await click('[data-arrange=actions]');
  await click('#roles [data-preset=Card]');
  await b.until(() => css('background-color'), 'rgb(246, 88, 102)');
  await run("document.documentElement.style.width = ''");
  await click('#done');

  const text = await run(`let blob; const real = URL.createObjectURL; URL.createObjectURL = (x) => { blob = x; return real(x); };
    HTMLAnchorElement.prototype.click = () => {}; document.getElementById('export').click(); URL.createObjectURL = real; delete HTMLAnchorElement.prototype.click; return blob.text()`);
  const data = JSON.parse(text);
  assert.deepEqual(Object.values(data.presets.actions), [{ label: 'Ghost', props: { opacity: '0.3', 'letter-spacing': '2px' } }, null]);
  assert.deepEqual(data.presets.styles, { Card: { label: 'Box', props: { 'background-color': '@danger' } }, Input: null });

  await run("document.querySelector('#edits .open').click()");
  await b.until(() => run("return document.getElementById('editor').hidden"), false);
  await click('[data-arrange=styles]');
  await click('[data-restore=styles]');
  await b.until(() => labels('roles'), /^Page,Card,Input/);
  await click('[data-arrange=actions]');
  await click('[data-restore=actions]');
  await b.until(() => labels('actions'), builtIn.replace(/New$/, 'Ghost,New'));
  await run("[...document.querySelectorAll('#actions button')].find((e) => e.textContent === 'Ghost').click()");
  await click('#preset-delete');
  assert.match(await labels('actions'), /Ghost/);
  await click('#preset-delete');
  await b.until(() => labels('actions'), builtIn);
  await click('#done');

  await run(`const list = new DataTransfer(); list.items.add(new File([arguments[0]], 'x.json')); const input = document.getElementById('import-file');
    input.files = list.files; input.dispatchEvent(new Event('change'))`, text);
  await b.until(() => run("return document.getElementById('status').textContent"), /Imported \d+ edits and 4 actions and styles/);
  await run("document.querySelector('#edits .open').click()");
  await b.until(() => labels('roles'), /^Page,Box,Button/);
  await b.until(() => labels('actions'), /Ghost/);
  await click('#done');
  await run(`return browser.storage.local.remove(['presets', 'site:localhost']).then(() => browser.storage.local.set(window.savedSite)).then(() => adoptChange())`);
  await b.until(() => run("return Object.keys(TDM.presets.getOwn().actions).length"), 0);
});

test('an action or style can be edited with controls and as CSS, both showing the same', async () => {
  await b.open('/form');
  await pick(...await center('textarea'));
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const text = (id) => run('return document.getElementById(arguments[0]).textContent', id);
  const row = (prop) => `#preset-controls [data-prop="${prop}"]`;
  const shown = (selector) => run('return document.querySelector(arguments[0]).checkVisibility()', selector);
  const type = (prop, text) => run(`const input = document.querySelector(arguments[0]); input.value = arguments[1];
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`, `${row(prop)} :is(input, select)`, text);
  const choose = async (prop, choice) => {
    await click(`${row(prop)} .choice`);
    await click(`#choices [data-value="${choice}"]`);
  };
  const edits = () => run("return browser.storage.local.get('site:localhost').then((all) => JSON.stringify(all))");
  const before = await edits();

  await click('[data-arrange=styles]');
  await click('#roles [data-preset=Card]');
  assert.equal(await shown('#preset-css'), false);
  assert.equal(await run('return document.querySelector(arguments[0]).dataset.value', `${row('background-color')} .choice`), '@surface');
  await choose('background-color', '@danger');
  await click('#preset-controls [data-corner=round]');
  await click('#preset-controls [data-side=left]');
  await type('padding', '8');
  await type('width', 'nonsense');
  await click('#preset-save');
  assert.match(await text('preset-hints'), /marked in red/);
  await type('width', '');
  await run("document.documentElement.style.width = '330px'; document.getElementById('preset-form').scrollIntoView()");
  await shot('preset-controls');
  await choose('color', 'custom');
  await run("document.documentElement.style.width = '230px'");
  assert.equal(await run("const form = document.getElementById('preset-form'); const edge = form.getBoundingClientRect().right; return [...form.querySelectorAll('*')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > edge).map((e) => e.className || e.localName).join()"), '');
  await shot('preset-narrow');
  assert.deepEqual(await run("const root = document.documentElement; const form = document.getElementById('preset-form'); return [root.scrollWidth - root.clientWidth, form.scrollWidth - form.clientWidth]"), [0, 0]);
  await run("document.documentElement.style.width = ''");
  await choose('color', '@text');
  const css = await value('preset-css');
  for (const line of ['background-color: @danger;', 'border-radius: 12px;', 'border-left-style: solid;', 'padding: 8px;', 'color: @text;']) assert.ok(css.includes(line), `${line} in ${css}`);

  await click('[name=preset-mode][value=css]');
  assert.equal(await shown('#preset-controls'), false);
  await run("document.getElementById('preset-css').value += '\\nletter-spacing: 2'");
  await click('[name=preset-mode][value=controls]');
  assert.equal(await shown('#preset-css'), true);
  assert.match(await text('preset-hints'), /needs a unit/);
  await run("document.getElementById('preset-css').value += 'px;\\nfilter: sepia(1);'");
  await click('[name=preset-mode][value=controls]');
  assert.equal(await shown('#preset-controls'), true);
  assert.equal(await text('preset-rest'), 'Only in CSS: letter-spacing');
  assert.equal(await run('return document.querySelector(arguments[0]).value', `${row('filter')} select`), 'sepia(1)');
  await click(`${row('padding')} .reset`);
  assert.equal(await edits(), before);
  await click('#preset-save');

  const saved = await b.until(() => run("return browser.storage.local.get('presets').then(({ presets }) => presets ? 'yes' : 'no')"), 'yes')
    .then(() => run("return browser.storage.local.get('presets').then(({ presets }) => presets.styles.Card.props)"));
  assert.equal(saved['background-color'], '@danger');
  assert.equal(saved['letter-spacing'], '2px');
  assert.equal(saved.filter, 'sepia(1)');
  assert.ok(!('padding' in saved) && !('width' in saved));
  assert.equal(await run("return document.querySelectorAll('#preset-controls .prop').length"), 0);
  await run("return browser.storage.local.remove('presets')");
  await b.until(() => run("return Object.keys(TDM.presets.getOwn().styles).length"), 0);
  await click('#done');
});

test('the selected element keeps a frame until the editor closes', async () => {
  await b.open('/wrappers');
  const frames = () => inPage(() => [...document.querySelectorAll('html > tdm-overlay')].map((el) => el.openOrClosedShadowRoot.firstElementChild)
      .filter((box) => box.style.borderColor === 'rgb(255, 158, 59)').map((box) => {
        const r = box.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map(Math.round).join();
      }).join(' ')).then((all) => all.join(' '));
  const around = (selector) => run(`const r = document.querySelector(arguments[0]).getBoundingClientRect();
    return [Math.max(0, r.left - 2), r.top - 2, r.right + 2 - Math.max(0, r.left - 2), r.height + 4].map(Math.round).join()`, selector);
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);

  await b.page();
  const [card, label] = [await around('.card'), await around('.label')];
  await pick(...await center('.card'));
  await b.until(frames, card);
  await b.page();
  await shot('selected');
  await run("document.body.style.paddingTop = '40px'");
  const moved = await around('.card');
  assert.notEqual(moved, card);
  await new Promise((r) => setTimeout(r, 200));
  await b.editor();
  await b.until(frames, moved);
  await b.page();
  await run("document.body.style.paddingTop = ''");

  await pick(...await center('.label'));
  await b.until(frames, label);
  const button = () => run("return document.getElementById('pick-label').textContent");
  assert.equal(await button(), 'Accept element');
  await b.until(() => run("return getComputedStyle(document.getElementById('pick')).backgroundColor === getComputedStyle(document.getElementById('done')).backgroundColor"), true);
  await shot('accept');
  await click('#pick');
  await b.until(frames, '');
  assert.equal(await button(), 'Pick element');
  assert.equal(await run("return document.getElementById('editor').hidden"), false);
  await click('[data-preset=dim]');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await frames(), '');
  const hover = async (id) => b.driver.actions().move({ origin: await b.driver.findElement({ id }) }).perform();
  await hover('host');
  await hover('pick');
  await b.until(frames, label);
  assert.equal(await button(), 'Pick element');
  await hover('host');
  await b.until(frames, '');
  await hover('use-parent');
  await b.driver.findElement({ id: 'use-parent' }).click();
  await b.until(button, 'Accept element');
  await b.driver.findElement({ id: 'pick' }).click();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await frames(), '', 'the mouse is still on the button');
  await hover('host');
  await click('#back');
  await b.until(frames, label);
  await click('#pick');
  await click('#pick');
  assert.equal(await button(), 'Cancel picking');
  await click('#pick');
  assert.equal(await button(), 'Pick element');
  await click('#use-parent');
  await b.until(button, 'Accept element');
  await b.until(async () => !!await frames(), true);
  await click('#done');
  await b.until(frames, '');

  await pick(...await center('.label'));
  for (let i = 0; i < 6 && await value('selector') !== 'html'; i++) {
    const before = await value('selector');
    await click('#use-parent');
    await b.until(async () => await value('selector') !== before, true);
  }
  await setColor('background-color', '@danger');
  await click('[data-inside=all]');
  await b.page();
  await b.until(() => b.css('main', 'background-color'), 'rgb(246, 88, 102)');
  assert.equal(await b.css('tdm-overlay', 'background-color'), 'rgba(0, 0, 0, 0)');
  await b.editor();
  await click('#cancel');
});

test('custom CSS shows up while typing, as one step in the history, with hints', async () => {
  await b.open('/form');
  await pick(...await center('textarea'));
  await run("document.getElementById('css-box').open = true");
  const field = await b.driver.findElement({ id: 'css' });
  const hints = () => run("return [...document.querySelectorAll('#css-hints li')].map((li) => li.className + '|' + li.textContent).join(' ')");
  const steps = () => run("return document.querySelectorAll('#history li').length");
  // Read from the sidebar: changing tabs would leave the field and end the step.
  const sees = (prop, expected) => b.until(() => inPage((name) => getComputedStyle(document.querySelector('textarea')).getPropertyValue(name), prop).then(([one]) => one), expected);
  await run("if (document.getElementById('history').hidden) document.getElementById('show-history').click()");
  const before = await steps();
  await setColor('color', '@success');
  await b.until(steps, before + 1);

  await field.sendKeys('letter-spacing: 3px;');
  await sees('letter-spacing', '3px');
  assert.equal(await run('return document.activeElement.id'), 'css');
  await field.sendKeys(' color: @danger; to');
  await sees('color', 'rgb(246, 88, 102)');
  await b.until(hints, /error\|"to" needs a colon.*color overwrites what is set above: Text\./);
  assert.equal(await steps(), before + 2);
  await run("document.documentElement.style.width = '330px'; document.getElementById('css-box').scrollIntoView({ block: 'center' })");
  await shot('css-hints');
  await run("document.documentElement.style.width = ''");
  await field.sendKeys(Key.BACK_SPACE, Key.BACK_SPACE, Key.TAB);
  await b.until(hints, '|color overwrites what is set above: Text.');
  assert.equal(await steps(), before + 2);

  const button = (id) => run('const e = document.getElementById(arguments[0]); return e.textContent + (e.disabled ? " off" : "")', id);
  const press = (id) => b.driver.findElement({ id }).click();
  const note = '|color overwrites what is set above: Text.';
  assert.equal(await button('css-toggle'), 'Remove');
  await press('css-toggle');
  await sees('letter-spacing', 'normal');
  await sees('color', 'rgb(139, 205, 91)');
  assert.match(await value('css'), /^letter-spacing: 3px; color: @danger;/);
  await b.until(() => button('css-toggle'), 'Apply');
  await b.until(hints, '');
  assert.equal(await steps(), before + 3);
  await run("document.documentElement.style.width = '330px'; document.getElementById('css-box').scrollIntoView({ block: 'center' })");
  await shot('css-buttons');
  await run("document.documentElement.style.width = ''");
  await press('css-toggle');
  await sees('letter-spacing', '3px');
  await b.until(hints, note);
  await b.driver.actions().move({ origin: field }).perform();
  await b.until(() => run("return ['css-toggle', 'delete'].map((id) => getComputedStyle(document.getElementById(id)).backgroundColor).join(' ')"), 'rgb(246, 88, 102) rgb(246, 88, 102)');
  await run("document.documentElement.style.width = '330px'; document.getElementById('css-box').scrollIntoView({ block: 'center' })");
  await shot('css-red');
  await run("document.documentElement.style.width = ''");
  await press('css-toggle');
  await sees('letter-spacing', 'normal');
  await field.sendKeys(Key.END, 'left: 4px');
  await sees('left', '4px');
  await sees('letter-spacing', '3px');
  assert.equal(await button('css-toggle'), 'Remove');

  await press('css-clear');
  await sees('letter-spacing', 'normal');
  assert.equal(await value('css'), '');
  assert.equal(await button('css-toggle'), 'Remove off');
  assert.equal(await button('css-clear'), 'Clear off');
  assert.equal(await steps(), before + 7);
  await run("document.getElementById('undo').click()");
  await sees('left', '4px');
  assert.match(await value('css'), /left: 4px/);
  for (let i = 0; i < 4; i++) await run("document.getElementById('undo').click()");

  await run("document.getElementById('undo').click()");
  await sees('letter-spacing', 'normal');
  await sees('color', 'rgb(139, 205, 91)');
  await run("document.getElementById('undo').click()");
  await run("document.getElementById('show-history').click()");
});

test('typing that is taken back or interrupted loses no step in the history', async () => {
  await b.open('/form');
  await pick(...await center('textarea'));
  await run("document.getElementById('css-box').open = true");
  const field = await b.driver.findElement({ id: 'css' });
  const label = () => run("return document.getElementById('css-toggle').textContent");
  const opacity = () => inPage(() => getComputedStyle(document.querySelector('textarea')).opacity).then(([one]) => one);
  const spacing = () => inPage(() => getComputedStyle(document.querySelector('textarea')).letterSpacing).then(([one]) => one);
  const press = async (selector) => {
    await run("document.querySelector(arguments[0]).scrollIntoView({ block: 'center' })", selector);
    await b.driver.findElement({ css: selector }).click();
  };

  await field.sendKeys('x', Key.BACK_SPACE);
  await press('[data-preset=dim]');
  await b.until(opacity, '0.5');
  await field.sendKeys('letter-spacing: 3px', Key.TAB);
  await b.until(spacing, '3px');
  await press('#undo');
  await b.until(spacing, 'normal');
  assert.equal(await opacity(), '0.5');
  await press('#redo');
  await b.until(spacing, '3px');

  await press('#css-toggle');
  await b.until(label, 'Apply');
  await field.sendKeys('x', Key.BACK_SPACE);
  assert.equal(await label(), 'Apply');
  await field.sendKeys(Key.TAB);
  assert.equal(await label(), 'Apply');
  await press('#css-toggle');
  await b.until(label, 'Remove');
  await b.until(spacing, '3px');

  await field.sendKeys('; top: 1px');
  await b.until(() => inPage(() => getComputedStyle(document.querySelector('textarea')).top).then(([one]) => one), '1px');
  await run(`return browser.storage.local.get('site:localhost').then(({ 'site:localhost': site }) => browser.storage.local.set({ 'site:localhost': { ...site, dimMedia: true } }))
    .then(() => adoptChange())`);
  await field.sendKeys('; left: 2px', Key.TAB);
  const names = () => run("return [...document.querySelectorAll('#history li')].slice(0, 3).map((li) => li.textContent).join('|')");
  await b.until(names, /^Custom CSS.*\|Pictures and videos dimmed.*\|Custom CSS/);
  await press('#undo');
  await press('#undo');
  await b.until(() => run("return document.getElementById('dim-media').checked"), false);
  await press('#cancel');
});

test('the selected element is found again after a reload', async () => {
  await b.open('/wrappers');
  await pick(...await center('.label'));
  const frames = () => inPage(() => document.querySelectorAll('html > tdm-overlay').length).then((all) => all.length);
  const button = () => run("return document.getElementById('pick-label').textContent");
  await b.until(frames, 1);
  await run("return browser.tabs.query({ url: '*://localhost/*' }).then(([page]) => browser.tabs.reload(page.id))");
  await b.until(button, 'Pick element');
  await b.until(button, 'Accept element', 6000);
  await b.until(frames, 1);
  await run("document.getElementById('use-parent').click()");
  await b.until(() => value('selector'), 'div.plain');
  await run("document.getElementById('back').click()");
  await b.until(() => value('selector'), 'span.label');
  await run("document.getElementById('done').click()");
});

test('corners take a shape or a typed radius and go back to the original', async () => {
  await b.open('/form');
  await pick(...await center('textarea'));
  const input = '#corners [data-prop=border-radius] input';
  await run("document.getElementById('corners-box').open = true");
  const corner = (id) => run('document.querySelector(`[data-corner=${arguments[0]}]`).click()', id);
  const pressed = () => run("return [...document.querySelectorAll('[data-corner][aria-pressed=true]')].map((e) => e.dataset.corner).join()");
  const sees = async (radius) => {
    await b.page();
    await b.until(() => b.css('textarea', 'border-top-left-radius'), radius);
    await b.editor();
  };
  const type = (text) => run(`const i = document.querySelector(arguments[0]); i.value = arguments[1]; i.dispatchEvent(new Event('change'))`, input, text);
  assert.equal(await run('return document.querySelector(arguments[0]).placeholder', input), '6px');
  for (const [id, radius] of [['round', '12px'], ['pill', '999px'], ['square', '0px']]) {
    await corner(id);
    await sees(radius);
    assert.equal(await pressed(), id);
  }
  await corner('square');
  await sees('6px');
  await type('9');
  await sees('9px');
  assert.equal(await pressed(), '');
  await run("document.documentElement.style.width = '330px'; document.getElementById('corners').scrollIntoView({ block: 'center' })");
  await shot('corners');
  await run("document.documentElement.style.width = ''");
  await run("document.getElementById('done').click()");
  assert.match(await run("return document.getElementById('edits').textContent"), /rounded corners/);
  await run("document.getElementById('undo').click()");
  await sees('6px');
});

test('the small window moves and sizes an element, keeps its ratio and resets it', async () => {
  await b.open('/floats');
  await b.editor();
  const box = (id) => inPage((name) => { const r = document.getElementById(name)?.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height].map(Math.round); }, id).then(([one]) => one);
  const size = async () => (await box('moved'))?.slice(2).join();
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const type = (axis, text) => run("const e = document.querySelector(`#place [data-prop=${arguments[0]}] input`); e.value = arguments[1]; e.dispatchEvent(new Event('change'))", axis, text);
  const choose = (name) => run("const s = document.querySelector('#place .ratio select'); s.value = arguments[0]; s.dispatchEvent(new Event('change'))", name);
  const shape = () => run("return document.querySelector('#place .ratio option').textContent");
  const drag = async (selector, dx, dy) => {
    await run("document.getElementById('place').scrollIntoView({ block: 'center' })");
    const origin = await b.driver.findElement({ css: selector });
    await b.driver.actions().move({ origin }).press().move({ origin: Origin.POINTER, x: dx / 2, y: dy / 2 }).move({ origin: Origin.POINTER, x: dx / 2, y: dy / 2 }).release().perform();
    await new Promise((r) => setTimeout(r, 400));
  };
  const start = await box('moved');
  await pick(...await center('#moved'));
  await run("document.getElementById('use-single').click()");
  await b.until(shape, '5:1');
  assert.equal(await run("return document.getElementById('reset-place').disabled"), true);

  // The element is drawn where it is in the browser window.
  const drawn = await run("const [v, m] = ['.viewport', '.mini'].map((s) => document.querySelector(`#place ${s}`).getBoundingClientRect()); return [(m.left + m.width / 2 - v.left) / v.width, (m.top + m.height / 2 - v.top) / v.height]");
  const [seen] = await inPage(() => { const r = document.getElementById('moved')?.getBoundingClientRect(); return r && [(r.left + r.width / 2) / document.documentElement.clientWidth, (r.top + r.height / 2) / innerHeight]; });
  drawn.forEach((share, i) => assert.ok(Math.abs(share - seen[i]) < 0.03, `drawn at ${drawn}, is at ${seen}`));

  await drag('#place .mini', 30, 20);
  const moved = await box('moved');
  assert.ok(moved[0] > start[0] + 20 && moved[1] > start[1] + 10, `moved to ${moved}`);
  assert.equal(await size(), '300,60');
  await run("document.documentElement.style.width = '330px'; document.getElementById('place').scrollIntoView({ block: 'center' })");
  await shot('place');
  await run("document.documentElement.style.width = ''");
  await drag('#place .corner', 20, 20);
  const sized = await box('moved');
  assert.ok(sized[2] > 320 && sized[3] > 70, `sized to ${sized}`);
  await run("document.getElementById('undo').click()");
  await b.until(size, '300,60');
  await run("document.getElementById('undo').click()");
  await b.until(async () => (await box('moved')).join(), start.join());

  await choose('3:2');
  await b.until(size, '300,200');
  await b.until(shape, '3:2');
  await type('width', '240');
  await b.until(size, '240,160');
  await type('height', '100');
  await b.until(size, '150,100');
  await type('width', '50%');
  await b.until(async () => { const [w, h] = (await box('moved')).slice(2); return w > 200 && Math.abs(w / h - 1.5) < 0.02; }, true);
  await click('#place .lock');
  await type('height', '90');
  await type('width', '200');
  await b.until(size, '200,90');
  await click('#place [data-prop=height] .reset');
  await b.until(size, '200,60');
  await click('#place [data-prop=width] .reset');
  await b.until(size, '300,60');
  await type('width', '200');
  await click('#place [data-step=right]');
  await b.until(async () => (await box('moved')).join(), [start[0] + 10, start[1], 200, 60].join());
  await click('#reset-place');
  await b.until(async () => (await box('moved')).join(), start.join());

  await click('#actions [data-preset=popout]');
  const view = (await inPage(() => [document.documentElement.clientWidth, document.documentElement.clientHeight]))[0];
  await b.until(async () => { const [l, , w] = await box('moved'); return Math.abs(l + w + 16 - view[0]) < 2; }, true);
  await new Promise((r) => setTimeout(r, 900));
  const corner = await box('moved');
  await drag('#place .mini', -60, 0);
  assert.ok((await box('moved'))[0] < corner[0] - 100, `popout moved to ${await box('moved')}`);
  await run("document.documentElement.style.width = '330px'; document.getElementById('place').scrollIntoView({ block: 'center' })");
  await shot('place-popout');
  await run("document.documentElement.style.width = ''");
  await click('#reset-place');
  await b.until(async () => { const [l, , w] = await box('moved'); return Math.abs(l + w + 16 - view[0]) < 2; }, true);
  await click('#actions [data-preset=popout]');
  await run("document.getElementById('cancel').click(); scrollTo(0, 0)");
  await b.until(async () => (await box('moved'))?.join(), start.join());
});

test('arrows move an element, plus and minus size it, a series is one step back', async () => {
  await b.open('/floats');
  await b.editor();
  const box = (id) => inPage((name) => { const r = document.getElementById(name)?.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height].map(Math.round).join(); }, id).then(([one]) => one);
  const click = (selector, shift = false) => run('document.querySelector(arguments[0]).dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: arguments[1] }))', selector, shift);
  const [left, top, width, height] = (await box('moved')).split(',').map(Number);
  await pick(...await center('#moved'));
  await click('#place [data-step=right]');
  await b.until(() => box('moved'), [left + 10, top, width, height].join());
  await click('#place [data-step=right]');
  await b.until(() => box('moved'), [left + 20, top, width, height].join());
  await click('#place [data-step=up]', true);
  await b.until(() => box('moved'), [left + 20, top - 1, width, height].join());
  await run("document.getElementById('undo').click()");
  await b.until(() => box('moved'), [left, top, width, height].join());
  await run("document.getElementById('redo').click()");
  await b.until(() => box('moved'), [left + 20, top - 1, width, height].join());
  await new Promise((r) => setTimeout(r, 1100));
  await click('#place [data-prop=width] [data-step=more]');
  await b.until(() => box('moved'), [left + 20, top - 1, width + 10, height].join());
  await click('#place [data-prop=height] [data-step=less]', true);
  await b.until(() => box('moved'), [left + 20, top - 1, width + 10, height - 1].join());
  await run("document.documentElement.style.width = '330px'; document.getElementById('place').scrollIntoView({ block: 'center' })");
  await shot('place');
  await run("document.documentElement.style.width = ''; document.getElementById('place').scrollIntoView({ block: 'center' })");

  const more = await b.driver.findElement({ css: '#place [data-step=down]' });
  await b.driver.actions().move({ origin: more }).press().pause(900).release().perform();
  const moved = Number((await box('moved')).split(',')[1]);
  assert.ok(moved > top + 20, `held down: ${moved}`);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(Number((await box('moved')).split(',')[1]), moved);
  await run("document.getElementById('undo').click()");
  await b.until(() => box('moved'), [left + 20, top - 1, width + 10, height - 1].join());

  await click('#place [data-prop=translate] .reset');
  await b.until(() => box('moved'), [left, top, width + 10, height - 1].join());
  await click('#actions [data-preset=behind]');
  await b.until(() => inPage(() => { const e = document.getElementById('moved'); return e && `${getComputedStyle(e).zIndex} ${getComputedStyle(e.parentElement).isolation}`; }).then(([one]) => one), '-1 isolate');
  await run("document.getElementById('cancel').click(); scrollTo(0, 0)");
  await b.until(() => box('moved'), [left, top, width, height].join());
});

test('an element moved out of its box stays visible, scrolls along and can still be sized', async () => {
  await b.open('/floats');
  const box = () => inPage(() => { const r = document.getElementById('moved')?.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height].map(Math.round).join(); }).then(([one]) => one);
  const shows = (x, y) => () => inPage((px, py) => document.elementsFromPoint(px, py).find((e) => e.localName !== 'tdm-overlay')?.id || 'none', x, y).then(([one]) => one);
  const type = (prop, i, text) => run("const e = document.querySelectorAll(`#place [data-prop=${arguments[0]}] input`)[arguments[1]]; e.value = arguments[2]; e.dispatchEvent(new Event('change'))", prop, i, text);
  await pick(...await center('#moved'));
  await run("document.getElementById('use-single').click()");
  await type('translate', 0, '400');
  await type('translate', 1, '150');
  await b.until(box, '420,330,300,60');
  await b.until(shows(700, 380), 'moved');
  await inPage(() => scrollTo(0, 100));
  await b.until(box, '420,230,300,60');
  await b.until(shows(700, 280), 'moved');
  await type('width', 0, '350');
  await b.until(box, '420,230,350,60');
  await run("document.querySelector('#place [data-step=left]').click()");
  await b.until(box, '410,230,350,60');
  await inPage(() => scrollTo(0, 0));
  await b.page();
  await shot('moved-out');
  await b.editor();
  await run("document.querySelector('#actions [data-preset=front]').click()");
  await b.until(box, '410,330,350,60');
  await b.until(shows(700, 380), 'moved');
  await run("document.querySelector('#actions [data-preset=front]').click()");
  await type('translate', 1, '0');
  await type('translate', 0, '5');
  await b.until(box, '25,180,350,60');
  await b.until(() => inPage(() => `${document.querySelectorAll('[data-tdm-float]').length}`).then(([one]) => one), '0');
  await run("document.getElementById('cancel').click(); scrollTo(0, 0)");
  await b.until(box, '20,180,300,60');
});

test('a picture made wider than its box is not cut off, also when it sticks', async () => {
  await b.open('/clipped');
  const shows = () => inPage(() => document.elementsFromPoint(600, 60).find((e) => e.localName !== 'tdm-overlay')?.id || 'none').then(([one]) => one);
  const action = (id) => run('document.querySelector(`#actions [data-preset=${arguments[0]}]`).click()', id);
  const width = (text) => run("const e = document.querySelector('#place [data-prop=width] input'); e.value = arguments[0]; e.dispatchEvent(new Event('change'))", text);
  await pick(...await center('#picture'));
  await run("document.getElementById('use-single').click()");
  await width('700');
  await b.until(shows, 'picture');
  await action('stick');
  await b.until(shows, 'picture');
  await action('front');
  await b.until(shows, 'picture');
  await inPage(() => scrollTo(0, 1000));
  await b.until(shows, 'picture');
  await inPage(() => scrollTo(0, 0));
  await width('200');
  await action('front');
  await b.until(shows, 'none');
  await run("document.getElementById('cancel').click(); scrollTo(0, 0)");
});

test('to front and to back decide what is really on top, also across layers of the page', async () => {
  await b.open('/layers');
  const click = (id) => run('document.querySelector(`#actions [data-preset=${arguments[0]}]`).click()', id);
  const top = (x, y) => () => inPage((px, py) => document.elementsFromPoint(px, py).find((e) => e.localName !== 'tdm-overlay').id || 'none', x, y).then(([one]) => one);
  const select = async (id) => {
    await pick(...await center(`#${id}`));
    await run("document.getElementById('use-single').click()");
  };
  for (const [id, x, y, other] of [['plain', 150, 90, 'plaincover'], ['low', 150, 290, 'cover'], ['faded', 150, 490, 'fadedcover']]) {
    await select(id);
    await b.until(top(x, y), other);
    await click('front');
    await b.until(top(x, y), id);
    await inPage(() => scrollTo(0, 60));
    await b.until(top(x, y - 60), id);
    await inPage(() => scrollTo(0, 0));
    await click('front');
    await b.until(top(x, y), other);
  }
  await inPage(() => scrollTo(0, 300));
  for (const [id, x, y, other] of [['over', 150, 390, 'under'], ['nested', 150, 590, 'below']]) {
    await select(id);
    await b.until(top(x, y), id);
    await click('behind');
    await b.until(top(x, y), other);
    await b.until(top(30, y - 60), id);
    await click('behind');
    await b.until(top(x, y), id);
  }
  await run("document.getElementById('done').click(); scrollTo(0, 0)");
});

test('a copy of a list has its own order, follows the original and can be changed on its own', async () => {
  await b.open('/ranking');
  await b.editor();
  const lists = () => inPage(() => [[...document.querySelectorAll('ul')].map((ul) => [...ul.querySelectorAll('b')].map((e) => e.textContent).join()).join(' | ')]).then(([one]) => one?.[0]);
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const sort = (value) => run("const s = document.getElementById('copy-sort'); s.value = arguments[0]; s.dispatchEvent(new Event('change'))", value);
  const colors = () => inPage(() => [[...document.querySelectorAll('ul')].map((e) => getComputedStyle(e).backgroundColor).join(' | ')]).then(([one]) => one?.[0]);

  // An edit on a list after it, found by its position, must stay there.
  await pick(...await center('ul:nth-of-type(2)'));
  await run("document.getElementById('use-single').click()");
  assert.match(await run("return document.getElementById('selector').value"), /nth-of-type\(2\)/);
  await run("document.querySelector('#roles [data-preset=Button]').click(); document.getElementById('done').click()");
  await b.until(async () => (await colors()).split(' | ')[0] !== (await colors()).split(' | ')[1], true);
  const [plain, styled] = (await colors()).split(' | ');

  await pick(...await center('#list'));
  await click('#actions [data-preset=duplicate]');
  await b.until(lists, 'Dive,Crab,Anemone | Dive,Crab,Anemone | ');
  await b.until(colors, [plain, plain, styled].join(' | '));
  await b.until(() => run("return [...document.querySelectorAll('#copy-sort option')].map((o) => o.textContent).join()"), 'order of the page,reversed,Text: “Dive”,Number: “860 views”');
  await sort('b0');
  await b.until(lists, 'Dive,Crab,Anemone | Anemone,Crab,Dive | ');
  await sort('small0');
  await b.until(lists, 'Dive,Crab,Anemone | Crab,Dive,Anemone | ');
  assert.equal(await run("return document.getElementById('copy-turn').textContent"), 'Highest first');
  await run("document.documentElement.style.width = '330px'; document.getElementById('copy-box').scrollIntoView({ block: 'center' })");
  await shot('copy-side');
  await run("document.documentElement.style.width = ''");
  await b.page();
  await shot('copy-page');

  // The button belongs to Anemone, which is last in the copy.
  const [bx, by] = await run("const r = document.querySelector('[data-tdm-copy] li:last-child button').getBoundingClientRect(); return [Math.round(r.x + 9), Math.round(r.y + 9)]");
  await b.driver.actions().move({ x: bx, y: by, origin: Origin.VIEWPORT }).click().perform();
  await b.until(() => run("return [...document.querySelectorAll('#list:not([data-tdm-copy]) small')].map((e) => e.textContent).join(' ')"), '860 views 1,204 views 1097 views');
  await b.editor();
  await b.until(lists, 'Dive,Crab,Anemone | Crab,Anemone,Dive | ');
  await b.page();
  await run("window.eval('grow()')");
  await b.editor();
  await b.until(lists, 'Dive,Crab,Anemone,Eel | Crab,Anemone,Dive,Eel | ');
  await click('#copy-turn');
  await b.until(lists, 'Dive,Crab,Anemone,Eel | Eel,Dive,Anemone,Crab | ');

  await click('#copy-pick');
  await b.until(() => run("return document.getElementById('copy-pick').textContent"), 'Select the original');
  await run("document.querySelector('#roles [data-preset=Button]').click()");
  await b.until(colors, [plain, styled, styled].join(' | '));
  await click('#actions [data-preset=popout]');
  await b.until(() => inPage(() => `${document.querySelector('[data-tdm-float]')?.hasAttribute('data-tdm-copy')}`).then(([one]) => one), 'true');
  await click('#copy-pick');
  await b.until(() => run("return document.getElementById('copy-pick').textContent"), 'Select the copy');
  await click('#actions [data-preset=remove]');
  await b.until(() => inPage(() => [[...document.querySelectorAll('ul')].map((e) => getComputedStyle(e).display === 'none').join()]).then(([one]) => one[0]), 'true,false,false');

  await b.open('/ranking');
  await b.editor();
  await b.until(lists, 'Dive,Crab,Anemone | Anemone,Dive,Crab | ');
  await click('#edits .open[title^="#list"], #edits .open[title*="list"]');
  await b.until(() => run("return document.getElementById('copy-box').hidden"), false);
  await click('#copy-delete');
  await b.until(lists, 'Dive,Crab,Anemone | ');
  await run("document.getElementById('undo').click()");
  await b.until(lists, 'Dive,Crab,Anemone | Anemone,Dive,Crab | ');
  await run("document.getElementById('redo').click()");
  await b.until(lists, 'Dive,Crab,Anemone | ');
  await run("document.getElementById('done').click()");
  while (await run("return document.querySelectorAll('#edits .open').length")) {
    await run("document.querySelector('#edits .open').click()");
    await run("document.getElementById('delete').click()");
    await new Promise((r) => setTimeout(r, 200));
  }
});

test('the selected element can be dragged on the page, a click still reaches the page', async () => {
  await b.open('/dragging');
  await b.editor();
  const boxes = () => inPage(() => [[...document.querySelectorAll('.card')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top].map(Math.round).join(); }).join(' ')]).then(([one]) => one?.[0]);
  const clicks = () => inPage(() => [document.title]).then(([one]) => one?.[0]);
  const drag = async (x, y, dx, dy) => {
    await b.page();
    await b.driver.actions().move({ x, y, origin: Origin.VIEWPORT }).press().move({ x: x + dx / 2, y: y + dy / 2, origin: Origin.VIEWPORT }).move({ x: x + dx, y: y + dy, origin: Origin.VIEWPORT }).release().perform();
    await b.editor();
  };
  const start = await boxes();
  const [first, second] = start.split(' ').map((place) => place.split(',').map(Number));
  await pick(first[0] + 20, first[1] + 20);
  assert.equal(await run("return document.getElementById('use-similar').ariaPressed"), 'true');
  await drag(first[0] + 20, first[1] + 20, 120, 60);
  await b.until(boxes, `${first[0] + 120},${first[1] + 60} ${second.join()}`);
  assert.equal(await clicks(), 'none');
  assert.equal(await run("return document.querySelector('#place [data-prop=translate] input').value"), '120px');

  await b.page();
  await b.driver.actions().move({ x: first[0] + 140, y: first[1] + 80, origin: Origin.VIEWPORT }).click().perform();
  await b.editor();
  await b.until(clicks, 'clicked');
  await run("document.getElementById('undo').click()");
  await b.until(boxes, start);

  await run("document.querySelector('#actions [data-preset=popout]').click()");
  await b.until(async () => await boxes() !== start, true);
  await new Promise((r) => setTimeout(r, 900));
  const [x, y] = (await boxes()).split(' ')[0].split(',').map(Number);
  await drag(x + 20, y + 20, -200, -100);
  await b.until(async () => (await boxes()).split(' ')[0], `${x - 200},${y - 100}`);
  await run("document.getElementById('pick').click()"); // accepted, it has no frame now
  await new Promise((r) => setTimeout(r, 300));
  await drag(x - 180, y - 80, -50, -50);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal((await boxes()).split(' ')[0], `${x - 200},${y - 100}`);
  await run("document.getElementById('cancel').click()");
  await b.until(boxes, start);
});

test('bars show up when pointing at a popout, while Ctrl is held, or always', async () => {
  await b.open('/floats');
  await b.editor();
  const bars = () => run("return [...document.querySelectorAll('html > tdm-overlay')].filter((e) => e.style.display === 'flex').length");
  await pick(...await center('#video'));
  await run("document.querySelector('#actions [data-preset=popout]').click()");
  await b.until(() => run("return document.getElementById('status').textContent"), /Point at it/);
  await b.page();
  await b.until(() => run("return document.querySelectorAll('[data-tdm-float]').length"), 1);
  assert.equal(await bars(), 0);
  const [px, py] = await run("const r = document.querySelector('[data-tdm-float]').getBoundingClientRect(); return [Math.round(r.x + 60), Math.round(r.y + 60)]");
  await b.driver.actions().move({ x: px, y: py, origin: Origin.VIEWPORT }).perform();
  await b.until(bars, 1);
  await b.driver.actions().move({ x: 10, y: 10, origin: Origin.VIEWPORT }).perform();
  assert.equal(await bars(), 1);
  await b.until(bars, 0);
  await b.driver.actions().keyDown(Key.CONTROL).sendKeys('x').pause(500).keyUp(Key.CONTROL).perform(); // a shortcut
  assert.equal(await bars(), 0);
  await b.driver.actions().keyDown(Key.CONTROL).perform();
  await b.until(bars, 1);
  await shot('ctrl-bar');
  await b.driver.actions().keyUp(Key.CONTROL).perform();
  assert.equal(await bars(), 1);
  await b.until(bars, 0);

  await b.driver.actions().keyDown(Key.CONTROL).perform();
  await b.until(bars, 1);
  const [x, y] = await run("const r = [...document.querySelectorAll('html > tdm-overlay')].find((e) => e.style.display === 'flex').getBoundingClientRect(); return [Math.round(r.right - 42), Math.round(r.top + 10)]");
  await b.driver.actions().keyUp(Key.CONTROL).move({ x, y, origin: Origin.VIEWPORT }).click().move({ x: 10, y: 10, origin: Origin.VIEWPORT }).perform();
  await new Promise((r) => setTimeout(r, 1800));
  assert.equal(await bars(), 1);
  await b.editor();
  await b.until(() => run("return document.getElementById('bars').checked"), true);
  await run("document.getElementById('bars').click()");
  await b.page();
  await b.until(bars, 0);
  await b.editor();
  await run("document.getElementById('bars').click(); document.querySelector('#actions [data-preset=popout]').click(); document.getElementById('done').click()"); // The tests below use the bars.
});

test('stick to top also holds elements that have no room to stick', async () => {
  await b.open('/floats');
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const box = (id) => inPage((name) => { const r = document.getElementById(name)?.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height].map(Math.round).join(); }, id).then(([one]) => one);
  const scroll = async (y) => { await inPage((to) => { if (window === top) scrollTo(0, to); }, y); };
  const height = () => inPage(() => window === top && document.documentElement.scrollHeight).then(([one]) => one);
  const stick = async (id) => {
    await pick(...await center(`#${id}`));
    await run("document.getElementById('use-single').click()");
    await click('#actions [data-preset=stick]');
  };
  await b.editor();
  const total = await height();
  const before = await box('gif');
  await stick('gif');
  await scroll(1500);
  await b.until(() => box('gif'), '20,0,300,120');
  await scroll(1900);
  await b.until(() => box('gif'), '20,0,300,120');
  assert.equal(await height(), total);
  await scroll(0);
  await b.until(() => box('gif'), before);

  await stick('moved');
  await scroll(1500);
  await b.until(() => box('moved'), '20,120,300,60');
  assert.equal(await box('gif'), '20,0,300,120');
  await b.page();
  const at = (cursor) => run("const r = [...document.querySelectorAll('html > tdm-overlay')].filter((e) => arguments[0] ? e.style.cursor.includes(arguments[0]) : e.style.display === 'flex').at(-1).getBoundingClientRect(); return [Math.round(r.left + 9), Math.round(r.top + 9)]", cursor);
  const drag = async ([x, y], dx, dy) => {
    await b.driver.actions().move({ x, y, origin: Origin.VIEWPORT }).press().move({ x: x + 20, y: y + 20, origin: Origin.VIEWPORT }).move({ x: x + dx, y: y + dy, origin: Origin.VIEWPORT }).release().perform();
  };
  await shot('stuck');
  await drag(await at(''), 100, 200);
  await b.editor();
  await b.until(() => box('moved'), '120,320,300,60');
  assert.match(await run("return document.querySelector('#history li').textContent"), /Popout moved/);
  await b.page();
  await drag(await at('resize'), 80, 40);
  await b.editor();
  await b.until(() => box('moved'), '120,320,380,100');
  assert.match(await run("return document.querySelector('#history li').textContent"), /Popout resized/);
  assert.equal(await run("return document.querySelector('#actions [data-preset=stick]').ariaPressed"), 'true');
  await scroll(0);
  await b.until(() => box('moved'), '20,180,300,60');
  await scroll(1500);
  await b.until(() => box('moved'), '120,320,380,100');
  await click('#actions [data-preset=stick]');
  await b.until(async () => (await box('moved')).split(',')[1] < 0, true);
  await scroll(0);
  await click('#done');
});

test('what the page keeps at the top itself moves below an element that is stuck there', async () => {
  await b.open('/tops');
  await b.editor();
  const tops = () => inPage(() => [['#promo', '#own', 'h3', '#side', '#dim', '#foot'].map((s) => Math.round(document.querySelector(s)?.getBoundingClientRect().top)).join()]).then(([one]) => one?.[0]);
  const scroll = (y) => inPage((to) => { scrollTo(0, to); return 1; }, y);
  const before = await tops();
  const foot = before.split(',')[5];
  await scroll(200);
  await b.until(tops, `-200,0,50,0,0,${foot}`);
  await scroll(0);
  await pick(...await center('#promo'));
  await run("document.querySelector('#actions [data-preset=stick]').click()");
  await scroll(200);
  await b.until(tops, `0,40,90,40,0,${foot}`);
  await b.page();
  await shot('tops');
  // In a box that scrolls on its own, its upper edge is the top.
  assert.equal(await run("const box = document.getElementById('box'); box.scrollTop = 100; return Math.round(box.firstElementChild.getBoundingClientRect().top - box.getBoundingClientRect().top)"), 0);
  await b.editor();
  await scroll(0);
  await b.until(async () => (await tops()).split(',').slice(0, 2).join(), '0,40');
  await run("document.querySelector('#actions [data-preset=stick]').click()");
  await b.until(tops, before);
  await scroll(200);
  await b.until(tops, `-200,0,50,0,0,${foot}`);
  assert.equal(await inPage(() => [`${document.querySelectorAll('[data-tdm-below]').length}`]).then(([one]) => one[0]), '0');
  await scroll(0);
  await run("document.getElementById('cancel').click()");
});

test('a see-through popout takes along the color it was on', async () => {
  await b.open('/clear');
  await b.setMode('off');
  await b.editor();
  const color = (id) => inPage((name) => [getComputedStyle(document.getElementById(name)).backgroundColor], id).then(([one]) => one?.[0]);
  const act = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  for (const [id, own, popped] of [['clear', 'rgba(0, 0, 0, 0)', /^(?:rgb\(34, 68, 102\)|color\(srgb 0\.13\d* 0\.26\d* 0\.4\))$/], ['half', 'rgba(255, 0, 0, 0.5)', /^color\(srgb 0\.56\d* 0\.13\d* 0\.2\)$/], ['solid', 'rgb(255, 170, 0)', 'rgb(255, 170, 0)']]) {
    await pick(...await center(`#${id}`));
    assert.equal(await color(id), own);
    await act('#actions [data-preset=popout]');
    await b.until(() => inPage((name) => `${document.getElementById(name).hasAttribute('data-tdm-float')}`, id).then(([one]) => one), 'true');
    await b.until(() => color(id), popped);
    if (id === 'clear') {
      await b.page();
      await shot('backed');
      await b.editor();
      await act('#actions [data-preset=clear]'); // No backdrop
      await b.until(() => color(id), own);
      await act('#actions [data-preset=clear]');
      await b.until(() => color(id), popped);
    }
    await act('#actions [data-preset=popout]');
    await b.until(() => color(id), own);
    await run("document.getElementById('cancel').click()");
  }
  // The dark colors of a bright page come after the popout.
  await pick(...await center('#clear'));
  await act('#actions [data-preset=popout]');
  await b.until(() => color('clear'), /^(?!rgba)/);
  const before = await color('clear');
  await b.setMode('force');
  await b.editor();
  const behind = () => inPage(() => [getComputedStyle(document.querySelector('main')).backgroundColor]).then(([one]) => one?.[0]);
  await b.until(async () => {
    const channels = (text) => (text.startsWith('color') ? text.match(/[\d.]+/g).map((n) => n * 255) : text.match(/[\d.]+/g).map(Number)).slice(0, 3).map(Math.round).join();
    return channels(await color('clear')) === channels(await behind());
  }, true);
  assert.ok(before);
  await run("document.getElementById('cancel').click()");
  await b.setMode('auto');
});

test('a popout stays while scrolling, can be dragged, and is put back', async () => {
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const box = (id) => inPage((name) => { const e = document.getElementById(name); const r = e?.getBoundingClientRect(); return r && [r.left, r.top, r.width, r.height].map(Math.round).join(); }, id).then(([one]) => one);
  const scroll = async (y) => { await inPage((to) => { if (window === top) scrollTo(0, to); }, y); };
  await b.open('/floats');
  await b.editor();
  const view = (await inPage(() => window === top && [document.documentElement.clientWidth, document.documentElement.clientHeight]))[0];
  const home = await box('video');
  await pick(...await center('#video'));
  await click('#actions [data-preset=popout]');
  const corner = [view[0] - 376, view[1] - 196, 360, 180].join();
  await b.until(() => box('video'), corner);
  assert.equal(await run("return document.querySelector('#actions [data-preset=popout]').ariaPressed"), 'true');
  await scroll(1500);
  await b.until(() => box('video'), corner);

  await b.page();
  const [x, y] = corner.split(',').map(Number);
  const at = (dx, dy) => ({ x: x + 20 + dx, y: y - 14 + dy, origin: Origin.VIEWPORT });
  await b.driver.actions().move(at(0, 0)).press().move(at(-100, -100)).move({ x: 2, y: 46, origin: Origin.VIEWPORT }).release().perform();
  await shot('popout');
  await b.editor();
  await b.until(() => box('video'), '0,60,360,180');
  const saved = () => run("return browser.storage.local.get('site:localhost').then((all) => { const e = all['site:localhost'].edits.find((x) => '--tdm-popout' in x.props); return e ? JSON.stringify(e.props) : ''; })");
  await b.until(saved, /"left":"0px","top":"60px"/);
  assert.match(await run("return document.querySelector('#history li').textContent"), /Popout moved/);
  await b.page();
  const handle = await run("const r = [...document.querySelectorAll('html > tdm-overlay')].find((e) => e.style.cursor.includes('resize')).getBoundingClientRect(); return [Math.round(r.left + 9), Math.round(r.top + 9)]");
  await shot('popout-corner');
  await b.driver.actions().move({ x: handle[0], y: handle[1], origin: Origin.VIEWPORT }).press().move({ x: handle[0] + 50, y: handle[1], origin: Origin.VIEWPORT }).move({ x: handle[0] + 180, y: handle[1] + 10, origin: Origin.VIEWPORT }).release().perform();
  await b.editor();
  await b.until(() => box('video'), '0,60,540,190');
  await b.until(saved, /"width":"540px"/);
  await run("document.getElementById('undo').click()");
  await b.until(() => box('video'), '0,60,360,180');
  await inPage(() => { if (window === top) location.reload(); });
  await new Promise((r) => setTimeout(r, 700));
  await b.until(() => box('video'), '0,60,360,180');

  await b.page();
  const bar = await run("const r = [...document.querySelectorAll('html > tdm-overlay')].find((e) => e.style.display === 'flex' && e.getBoundingClientRect().left < 5).getBoundingClientRect(); return [Math.round(r.right - 10), Math.round(r.top + 10)]");
  await b.driver.actions().move({ x: bar[0], y: bar[1], origin: Origin.VIEWPORT }).click().perform();
  await b.editor();
  await b.until(saved, '');
  await scroll(0);
  await b.until(() => box('video'), home);
  await b.until(() => run("return document.querySelector('#actions [data-preset=popout]').ariaPressed"), 'false');

  await pick(...await center('#stubborn'));
  await click('#actions [data-preset=popout]');
  await b.until(() => box('stubborn'), [view[0] - 496, view[1] - 286, 480, 270].join());
  await b.until(() => inPage(() => { const r = document.querySelector('#stubborn video')?.getBoundingClientRect(); return r && [r.width, r.height].map(Math.round).join(); }).then(([one]) => one), '480,270');
  const stubborn = async (dx, dy) => {
    await b.page();
    const [cx, cy] = await run("const r = [...document.querySelectorAll('html > tdm-overlay')].filter((e) => e.style.cursor.includes('resize')).at(-1).getBoundingClientRect(); return [Math.round(r.left + 9), Math.round(r.top + 9)]");
    await b.driver.actions().move({ x: cx, y: cy, origin: Origin.VIEWPORT }).press().move({ x: cx + 9, y: cy + 9, origin: Origin.VIEWPORT }).move({ x: cx + dx, y: cy + dy, origin: Origin.VIEWPORT }).release().perform();
    await b.editor();
  };
  const ratio = async () => {
    await b.page();
    const [rx, ry] = await run("const r = [...document.querySelectorAll('html > tdm-overlay')].filter((e) => e.style.display === 'flex').at(-1).getBoundingClientRect(); return [Math.round(r.right - 78), Math.round(r.top + 10)]");
    await shot('ratio');
    await b.driver.actions().move({ x: rx, y: ry, origin: Origin.VIEWPORT }).click().perform();
    await b.editor();
  };
  await ratio();
  await b.until(saved, /"--tdm-ratio":"free"/);
  await stubborn(80, 0);
  await b.until(() => box('stubborn'), [view[0] - 416, view[1] - 286, 400, 270].join());
  await ratio();
  await b.until(() => box('stubborn'), [view[0] - 416, view[1] - 241, 400, 225].join());
  await b.until(saved, /"--tdm-ratio":"keep"/);
  assert.doesNotMatch(await saved(), /height/);
  await click('#actions [data-preset=popout]');
  await b.until(saved, '');

  await scroll(500);
  await pick(...await center('#embed'));
  await click('#actions [data-preset=popout]');
  await b.until(() => box('embed'), [view[0] - 316, view[1] - 96, 300, 80].join());
  await b.until(saved, /--tdm-popout/);
  await click('#actions [data-preset=popout]');
  await b.until(saved, '');
  await click('#done');
});

test('sizes make small elements bigger and can be taken back', async () => {
  await b.open('/size');
  await b.setMode('off');
  await b.editor();
  for (let left = await run("return document.querySelectorAll('#edits li').length"); left; left--) {
    await run("document.querySelector('#edits .delete').click()");
    await b.until(() => run("return document.querySelectorAll('#edits li').length"), left - 1);
  }
  await b.page();
  const rect = (id) => run('const r = document.getElementById(arguments[0]).getBoundingClientRect(); return [r.width, r.height].map(Math.round).join("x")', id);
  const becomes = async (id, expected) => {
    await b.page();
    await b.until(() => rect(id), expected);
    await b.editor();
  };
  const type = (axis, text) => run("const i = document.getElementById('size-' + arguments[0]); i.value = arguments[1]; i.dispatchEvent(new Event('change'))", axis, text);
  const fill = (id) => run('document.querySelector(`#actions [data-preset=${arguments[0]}]`).click()', id);
  const pressed = (id) => run('return document.querySelector(`#actions [data-preset=${arguments[0]}]`).ariaPressed', id);
  const edits = () => run("return document.querySelectorAll('#edits li').length");
  const badge = () => run("return document.querySelector('#layout-box .badge').textContent");
  const pickId = async (id) => {
    await b.page();
    await run('document.getElementById(arguments[0]).scrollIntoView({ block: "center" })', id);
    const original = await rect(id);
    await pick(...await center(`#${id}`));
    await run("document.getElementById('use-single').click()");
    await b.until(() => value('selector'), `#${id}`);
    const [width, height] = original.split('x');
    assert.deepEqual(await run("return ['width', 'height'].map((a) => document.getElementById('size-' + a).placeholder)"), [`${width}px`, `${height}px`]);
    return original;
  };
  const windowHeight = await run('return innerHeight');

  for (const [id, full, exact] of [
    ['plain', '500x200', '300x150'],
    ['inline', `500x${windowHeight}`, '300x150'],
    ['limited', '500x200', '300x150'],
    ['flexed', '420x200', '300x200'],
    ['shrunk', null, '300x150'],
  ]) {
    const original = await pickId(id);
    await type('width', '300');
    await type('height', '150px');
    await becomes(id, exact);
    if (full) {
      await fill('wide');
      await fill('tall');
      await becomes(id, full);
      assert.equal(await pressed('wide'), 'true');
      assert.equal(await value('size-width'), '300px');
      await fill('wide');
      await fill('tall');
      await becomes(id, exact);
    }
    await type('width', '');
    await type('height', '');
    await becomes(id, original);
    assert.equal(await badge(), '');
  }

  await pickId('plain');
  await type('width', '900');
  await type('height', '20rem');
  await becomes('plain', '900x320');
  await run("document.documentElement.style.width = '330px'; document.body.style.width = '302px'; document.getElementById('sizes').scrollIntoView({ block: 'center' })");
  await shot('size');
  await run("document.documentElement.style.width = document.body.style.width = ''");
  await b.driver.findElement({ id: 'size-height' }).sendKeys(Key.ARROW_UP);
  await b.until(() => value('size-height'), '21rem');
  await type('width', 'abc');
  await run("document.getElementById('done').click()");
  assert.equal(await run("return document.activeElement.id + document.getElementById('editor').hidden"), 'size-widthfalse');
  await fill('wide');
  await b.until(() => pressed('wide'), 'true');
  assert.equal(await value('size-width'), '900px');
  const row = (prop) => run("return document.querySelector(`:is(#place, #layout) [data-prop=${arguments[0]}] input`).value", prop);
  assert.equal(await row('width'), '100%');
  await run("const i = document.querySelector('#place [data-prop=width] input'); i.value = '250'; i.dispatchEvent(new Event('change'))");
  await b.until(() => pressed('wide'), 'false');
  assert.equal(await pressed('wide'), 'false');
  assert.equal(await row('max-width'), 'none');
  const before = await edits();
  await run("document.getElementById('delete').click(); scrollTo(0, 0)");
  await b.until(edits, before - 1);
});

test('changes apply to children, move to the parent and come back with undo', async () => {
  await b.open('/family');
  const color = (selector) => () => b.css(selector, 'background-color');
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const [green, red, none] = ['rgb(139, 205, 91)', 'rgb(246, 88, 102)', 'rgba(0, 0, 0, 0)'];
  const sees = async (expected) => {
    await b.page();
    for (const [selector, value] of Object.entries(expected)) await b.until(color(selector), value);
    await b.editor();
  };
  await pick(...await center('.own'));
  await setColor('background-color', '@danger');
  await b.page();
  const [x, y] = await center('.inner');
  await pick(x - 9, y - 3);
  assert.equal(await value('selector'), 'div.inner');
  await setColor('background-color', '@success');
  await sees({ '.inner': green, '.leaf': none });

  const look = (selector) => run('return getComputedStyle(document.querySelector(arguments[0])).backgroundColor', selector);
  const hover = async (css) => b.driver.actions().move({ origin: await b.driver.findElement({ css }) }).perform();
  await run('scrollTo(0, 0)');
  const chosen = await look('[data-inside=""]');
  await hover('[data-inside=children]');
  await b.until(async () => ![none, chosen].includes(await look('[data-inside=children]')), true);
  await new Promise((r) => setTimeout(r, 200));
  await shot('segment-hover');
  await hover('[data-inside=""]');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await look('[data-inside=""]'), chosen);

  await click('[data-inside=children]');
  await sees({ '.inner': green, '.leaf': green, '.deep': none, '.own': red });
  await b.until(() => run("return document.getElementById('count').textContent"), '1 match on this page, plus 2 inside');
  await run("document.documentElement.style.width = '330px'; scrollTo(0, 0)");
  await shot('family');
  await run("document.documentElement.style.width = ''");
  await click('[data-inside=all]');
  await sees({ '.leaf': green, '.deep': green, '.own': red });
  await click('[data-inside=""]');
  await sees({ '.leaf': none, '.deep': none });

  await click('#move-up');
  await b.until(() => value('selector'), 'div.outer');
  await sees({ '.outer': green, '.inner': none });
  await click('#undo');
  await sees({ '.outer': none, '.inner': green });

  await click('#done');
  await run("[...document.querySelectorAll('#edits .open')].find((o) => o.textContent.includes('div.inner')).click()");
  await b.until(() => run("return document.getElementById('move-up').hidden"), false);
  await click('#move-up');
  await b.until(() => value('selector'), 'div.outer');
  await sees({ '.outer': green, '.inner': none });
});

test('long selectors are cut off instead of widening the sidebar', async () => {
  await b.editor();
  await run(`const f = document.createElement('iframe'); f.id = 'narrow'; f.src = location.href;
    f.style.cssText = 'position:fixed;inset:0;width:240px;height:700px;border:0;z-index:9'; document.body.append(f)`);
  await b.driver.switchTo().frame(b.driver.findElement({ id: 'narrow' }));
  await b.until(() => run("return !!document.querySelector('[name=mode]:checked')"), true);
  const overflow = () => run('return document.documentElement.scrollWidth - document.documentElement.clientWidth');
  const long = 'body > div:nth-of-type(2) > div > div > section > div:nth-of-type(3) > div[role="region"] > div';
  await run(`onPicked({ single: arguments[0], similar: arguments[0], hint: 'background', box: { width: 1, height: 1 }, computed: { position: 'static' } }, 0);
    document.querySelector('[data-preset=dim]').click()`, long);
  await b.until(() => run("return document.getElementById('delete').disabled"), false);
  await run("document.querySelectorAll('details').forEach((d) => { d.open = true; })");
  assert.equal(await overflow(), 0);
  await run("document.getElementById('done').click()");
  assert.equal(await run("return document.getElementById('home').hidden"), false);
  assert.equal(await overflow(), 0);
  await b.driver.switchTo().defaultContent();
  await run("document.getElementById('narrow').remove()");
});

test('the history lists every step, jumps to any of them and survives a reopened sidebar', async () => {
  await b.open('/family');
  await pick(...await center('.leaf'));
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const labels = () => run("return [...document.querySelectorAll('#history span')].slice(0, 3).map((s) => s.textContent).join('|')");
  const sees = async (opacity, position) => {
    await b.page();
    await b.until(() => b.css('.leaf', 'opacity'), opacity);
    await b.until(() => b.css('.leaf', 'position'), position);
    await b.editor();
  };
  await click('#show-history');
  await click('[data-preset=dim]');
  await b.until(labels, /^dimmed/);
  await click('[data-preset=stick]');
  await b.until(labels, /^sticky\|dimmed/);
  await sees('0.5', 'sticky');
  await run("document.documentElement.style.width = '330px'");
  await shot('history');
  await run("document.documentElement.style.width = ''");
  await click('#history li:nth-child(3) button');
  await sees('1', 'static');
  await run('location.reload()');
  await b.until(() => run("return !!document.querySelector('[name=mode]:checked')"), true);
  await b.until(labels, /^sticky\|dimmed/);
  await click('#redo');
  await sees('0.5', 'static');
  await click('#history li:first-child button');
  await sees('0.5', 'sticky');
  assert.equal(await run("return document.getElementById('redo').disabled"), true);
});

test('an edit can be renamed in the list, which undo takes back', async () => {
  await b.open('/other');
  await pick(...await center('div'));
  await run("document.querySelector('#actions [data-preset=dim]').click(); document.getElementById('done').click()");
  const last = '#edits li:last-child';
  const shown = () => run(`return [...document.querySelectorAll('${last} strong, ${last} code')].map((e) => e.textContent).join(' | ')`);
  await b.until(shown, /^dimmed \| /);
  const automatic = await shown();
  const rename = async (...keys) => {
    await b.driver.findElement({ css: `${last} .rename` }).click();
    await b.driver.actions().sendKeys(...keys).perform();
  };
  await rename('My  box', Key.ENTER);
  await b.until(shown, 'My box | dimmed');
  assert.equal(await run("return document.activeElement.className"), 'rename');
  await run("document.documentElement.style.width = '330px'");
  await shot('renamed');
  await run("document.documentElement.style.width = ''");
  assert.match(await run("return document.querySelector('#history button').textContent"), /^Renamed to “My box”/);
  await rename('Nope', Key.ESCAPE);
  await b.until(shown, 'My box | dimmed');
  const press = (text) => run(`[...document.querySelectorAll('${last} button')].find((e) => e.textContent === arguments[0]).click()`, text);
  await rename('Nope');
  await run("document.documentElement.style.width = '330px'");
  await shot('renaming');
  await run("document.documentElement.style.width = ''");
  await press('Cancel');
  await b.until(shown, 'My box | dimmed');
  await rename('Other');
  await press('Save');
  await b.until(shown, 'Other | dimmed');
  await rename('My box');
  await press('Save');
  await b.until(shown, 'My box | dimmed');
  await b.page();
  await b.open('/other');
  await b.editor();
  await b.until(shown, 'My box | dimmed');
  await rename(Key.BACK_SPACE, Key.ENTER);
  await b.until(shown, automatic);
  await run("document.getElementById('undo').click()");
  await b.until(shown, 'My box | dimmed');
  const count = await run("return document.querySelectorAll('#edits li').length");
  await run(`document.querySelector('${last} .delete').click()`);
  await b.until(() => run("return document.querySelectorAll('#edits li').length"), count - 1);
});

test('cancel discards everything since the pick, also after moving on to the parent', async () => {
  await b.open('/family');
  const click = (selector) => run('document.querySelector(arguments[0]).click()', selector);
  const count = () => run("return document.querySelectorAll('#edits li').length");
  const isClosed = () => run("return document.getElementById('editor').hidden && !document.getElementById('home').hidden");
  const sees = async (selector, opacity) => {
    await b.page();
    await b.until(() => b.css(selector, 'opacity'), opacity);
    await b.editor();
  };
  await b.editor();
  const before = await count();
  await b.page();
  await pick(...await center('.own'));
  await click('#cancel');
  await b.until(isClosed, true);
  assert.equal(await count(), before);

  await b.page();
  await pick(...await center('.own'));
  await click('[data-preset=dim]');
  await sees('.own', '0.5');
  await click('#use-parent');
  await b.until(() => value('selector'), 'div.inner');
  await click('[data-preset=dim]');
  await sees('.inner', '0.5');
  await run("document.documentElement.style.width = '240px'");
  assert.equal(await run('return document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0'), true);
  await shot('cancel');
  await run("document.documentElement.style.width = ''");
  await b.driver.findElement({ id: 'css' }).then((el) => run("arguments[0].closest('details').open = true; arguments[0].focus(); arguments[0].value = 'top: 3px'", el));
  await b.driver.findElement({ id: 'cancel' }).click();
  await b.until(isClosed, true);
  await sees('.own', '1');
  await sees('.inner', '1');
  assert.equal(await count(), before);
  await click('#undo');
  await sees('.inner', '0.5');
  await click('#redo');
  await sees('.inner', '1');
});
