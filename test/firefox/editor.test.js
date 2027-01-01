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
  await setSelect('position', 'sticky');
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
  const input = '.prop[data-prop=border-radius] input';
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
  await run("document.documentElement.style.width = '330px'; document.getElementById('colors').scrollIntoView({ block: 'center' })");
  await shot('corners');
  await run("document.documentElement.style.width = ''");
  await run("document.getElementById('done').click()");
  assert.match(await run("return document.getElementById('edits').textContent"), /rounded corners/);
  await run("document.getElementById('undo').click()");
  await sees('6px');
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
  const row = (prop) => run("return document.querySelector(`#layout [data-prop=${arguments[0]}] input`).value", prop);
  assert.equal(await row('width'), '100%');
  await run("const i = document.querySelector('#layout [data-prop=width] input'); i.value = '250'; i.dispatchEvent(new Event('change'))");
  await b.until(() => pressed('wide'), 'false');
  assert.equal(await pressed('wide'), 'false');
  assert.equal(await row('max-width'), '');
  const before = await edits();
  await run("document.getElementById('delete').click()");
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
