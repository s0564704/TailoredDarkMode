// Records the demo GIFs: node docs/demo/record.mjs <dark|remove|sticky|popout|pictures|forms> <output folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Origin } from 'selenium-webdriver';
import { launch } from '../../test/firefox/helper.js';

const [name, out] = process.argv.slice(2);
const PAGE = { width: 820, height: 640 };
const SIDE = 330;

mkdirSync(out, { recursive: true });
const html = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const b = await launch({ host: 'demo.example', pages: { '/': html('page.html'), '/photos': html('photos.html') } });
const run = (script, ...args) => b.driver.executeScript(script, ...args);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const timeline = [];
let shots = 0;
let cursor = [SIDE + 420, 360];

async function capture() {
  const id = shots++;
  await b.page();
  // Without a painted frame the screenshot misses sticky elements after scrolling.
  await b.driver.executeAsyncScript('const done = arguments[0]; requestAnimationFrame(() => requestAnimationFrame(() => done()))');
  writeFileSync(`${out}/${id}-page.png`, await b.driver.takeScreenshot(), 'base64');
  await b.editor();
  writeFileSync(`${out}/${id}-side.png`, await b.driver.takeScreenshot(), 'base64');
  return id;
}

async function show(hold = 900) {
  timeline.push({ shot: await capture(), cursor, hold });
}
const move = (to, ms = 600) => {
  timeline.push({ shot: shots - 1, from: cursor, cursor: to, ms });
  cursor = to;
};
const press = () => timeline.push({ shot: shots - 1, cursor, press: true, hold: 220 });

async function side(selector, hold) {
  await b.editor();
  const scrolled = await run(`const e = document.querySelector(arguments[0]); const before = scrollY;
    const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight - 70) e.scrollIntoView({ block: 'center' });
    return scrollY !== before`, selector);
  if (scrolled) await show(300);
  await b.editor();
  const at = await run('const r = document.querySelector(arguments[0]).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]', selector);
  if (!at[0]) throw new Error(`${selector} is not visible`);
  move(at);
  press();
  await b.editor();
  await run('const e = document.querySelector(arguments[0]); e.focus(); e.click(); e.blur()', selector);
  await wait(450);
  await show(hold);
}

// Drags something in the small window of the sidebar, the page follows.
async function dragSide(selector, dx, dy, hold = 900) {
  await b.editor();
  const scrolled = await run("const before = scrollY; document.querySelector('#place .stage').scrollIntoView({ block: 'center' }); return scrollY !== before");
  if (scrolled) await show(400);
  await b.editor();
  const [x, y] = await run('const r = document.querySelector(arguments[0]).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]', selector);
  move([x, y]);
  press();
  const fire = (type, at) => run(`(arguments[1] === 'pointerdown' ? document.querySelector(arguments[0]) : window)
    .dispatchEvent(new PointerEvent(arguments[1], { bubbles: true, button: 0, clientX: arguments[2], clientY: arguments[3] }))`, selector, type, ...at);
  await b.editor();
  await fire('pointerdown', [x, y]);
  for (let i = 1; i <= 8; i++) {
    cursor = [x + (dx * i) / 8, y + (dy * i) / 8];
    await b.editor();
    await fire('pointermove', cursor);
    await wait(200);
    await show(80);
  }
  await b.editor();
  await fire('pointerup', cursor);
  await wait(900);
  await show(hold);
}

async function type(selector, text) {
  await b.editor();
  for (let i = 1; i <= text.length; i++) {
    await run('document.querySelector(arguments[0]).value = arguments[1]', selector, text.slice(0, i));
    await show(160);
    await b.editor();
  }
  await run("document.querySelector(arguments[0]).dispatchEvent(new Event('change'))", selector);
  await wait(450);
  await show(900);
}

async function pick(selector, dx = 0.5, dy = 0.5) {
  await side('#pick:not(.accept)', 300);
  await b.page();
  const [x, y] = await run(`const r = document.querySelector(arguments[0]).getBoundingClientRect();
    return [Math.round(r.x + r.width * arguments[1]), Math.round(r.y + r.height * arguments[2])]`, selector, dx, dy);
  move([SIDE + x, y], 800);
  await b.driver.actions().move({ x: x - 2, y, origin: Origin.VIEWPORT }).move({ x, y, origin: Origin.VIEWPORT }).perform();
  await show(700);
  press();
  await b.page();
  await b.driver.actions().click().perform();
  await wait(300);
  await b.editor();
  await run('scrollTo(0, 0)');
  await show(700);
}

const scroll = async (y) => {
  await b.page();
  const from = await run('return scrollY');
  for (let i = 1; i <= 8; i++) {
    await b.page();
    await run('scrollTo(0, arguments[0])', Math.round(from + ((y - from) * i) / 8));
    await show(60);
  }
};

const scenes = {
  async dark() {
    await show(1300);
    await side('[name=mode][value=auto] + span', 1700);
    await side('#palette-box summary', 500);
    for (const id of ['dark', 'warmer', 'deep']) await side(`#palettes [value=${id}] ~ span`, 1200);
  },
  async remove() {
    await show(700);
    await pick('.promo', 0.72);
    await side('#actions [data-preset=remove]', 1300);
    await side('#done', 600);
    await pick('.rail a:nth-child(4)', 0.6);
    await side('#use-single', 700);
    await side('#actions [data-preset=remove]', 1300);
    await side('#done', 1800);
  },
  async sticky() {
    await show(700);
    await pick('.topbar', 0.55);
    await side('#actions [data-preset=stick]', 700);
    await side('#done', 400);
    await scroll(330);
    await show(1500);
  },
  async popout() {
    await show(700);
    await pick('.clip:nth-child(2)', 0.5, 0.4);
    await side('#use-single', 500);
    await side('#actions [data-preset=popout]', 1000);
    await scroll(330);
    await show(700);
    await dragSide('#place .mini', -45, -45);
    await dragSide('#place .corner', 24, 24);
    await side('#done', 1800);
  },
  async pictures() {
    await show(1200);
    await side('[name=mode][value=auto] + span', 1900);
    await side('#dim-media', 2600);
  },
  async forms() {
    await show(700);
    await pick('textarea');
    await dragSide('#place .corner', 20, 10);
    await side('#place [data-prop=width] input', 200);
    await type('#place [data-prop=width] input', '420');
    await side('#done', 500);
    await pick('.rail .entries', 0.8, 0.9);
    await side('#use-parent', 900);
    await side('#use-parent', 900);
    await side('#pick.accept', 700);
    await side('.sides [data-side=right]', 700);
    await side('[data-prop=border-color] .choice', 700);
    await side('#choices [data-value="@accent"]', 900);
    await side('#done', 2000);
  },
};

try {
  const { driver } = b;
  await b.open(name === 'pictures' ? '/photos' : '/');
  const chrome = (await driver.manage().window().getRect()).height - (await run('return innerHeight'));
  await driver.manage().window().setRect({ width: PAGE.width, height: PAGE.height + chrome });
  if (name === 'dark' || name === 'pictures') await b.setMode('off');
  await b.editor();
  await run(`const { style } = document.documentElement; style.width = '${SIDE}px'; style.scrollbarWidth = 'none';
    document.getElementById('status').style.cssText = 'left: 14px; right: auto; width: ${SIDE - 28}px'`);
  await run("addEventListener('blur', (e) => e.stopImmediatePropagation(), true)"); // Taking pictures of the page would end a drag.
  await b.page();
  await run("document.documentElement.style.scrollbarWidth = 'none'");
  await wait(2200);
  await scenes[name]();
  writeFileSync(`${out}/timeline.json`, JSON.stringify({ page: PAGE, side: SIDE, steps: timeline }));
} finally {
  await b.close();
}
