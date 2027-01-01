import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helper.js';

// Notes after every painted frame whether the original white can be seen.
const recorder = `<script>
  window.frames_ = [];
  const white = (el) => !!el && getComputedStyle(el).backgroundColor === 'rgb(255, 255, 255)';
  (function next() {
    requestAnimationFrame(() => setTimeout(() => {
      const { body, documentElement: html } = document;
      const covered = getComputedStyle(html).backgroundColor !== 'rgba(0, 0, 0, 0)' && !white(html);
      const shown = !!body && getComputedStyle(body).opacity > 0;
      frames_.push({ bright: !covered && (!body || white(body) || white(html)), card: shown && white(document.querySelector('.card')), shown });
    }));
    if (performance.now() < 1200) next();
  })();
</script>`;
const content = `<div class="card">card</div>${'<p>Lorem ipsum dolor sit amet.</p>'.repeat(20)}`;
const css = 'body,.card{background-color:#fff;color:#111}';
let b;
before(async () => {
  b = await launch({
    cdnDelay: 250, idle: 300, css: { '/site.css': css },
    pages: {
      '/inline': `<head>${recorder}<style>${css}</style></head><body>${content}`,
      '/forced': `<head>${recorder}<style>html{background-color:#fff!important}${css}</style></head><body>${content}`,
      '/cdn': `<head>${recorder}<link rel="stylesheet" href="$CDN/site.css"></head><body>${content}`,
      '/framed': `<style>body{background:#101014}</style><iframe id="frame" src="/inline"></iframe>${content}`,
    },
  });
});
after(() => b?.close());

const recorded = async () => {
  await new Promise((r) => setTimeout(r, 1400));
  const frames = await b.driver.executeScript('return frames_');
  assert.ok(frames.length > 10 && frames.at(-1).shown);
  return frames;
};

test('the original colors are never painted, not even with slow CSS from another domain', async () => {
  await b.open('/inline');
  for (const page of ['/inline', '/cdn', '/forced', '/inline', '/cdn', '/forced']) {
    await b.open(page);
    assert.equal((await recorded()).filter((f) => f.bright || f.card).length, 0, page);
  }
});

test('embedded frames stay hidden until they are converted', async () => {
  await b.open('/framed');
  await b.driver.switchTo().frame(b.driver.findElement({ id: 'frame' }));
  await recorded();
  assert.equal(await b.css('.card', 'background-color'), 'rgb(26, 33, 46)');
  assert.equal(await b.css('html', 'opacity'), '1');
  await b.driver.switchTo().defaultContent();
});

test('a site that is switched off is not covered', async () => {
  await b.setMode('off');
  await b.open('/inline');
  assert.ok((await recorded()).every((f) => f.bright));
});
