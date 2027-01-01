import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/wrapper.js';

const level = (width, height, more = {}) => ({ width, height, position: 'static', box: '', alone: true, ...more });
const page = { view: { width: 1200, height: 900 }, framed: false };
const frame = { view: { width: 300, height: 250 }, framed: true };
const body = (alone) => level(1200, 3000, { root: true, alone });
const suggest = (picked, ancestors, where = page) => globalThis.TDM.wrapper.suggest(picked, ancestors, where);

test('suggests the outermost of several wrappers of the same size', () => {
  const list = level(1000, 900, { alone: false });
  assert.deepEqual(suggest(level(300, 200), [level(300, 200), level(304, 206), list, body(false)]), { index: 1, reason: 'same' });
  assert.equal(suggest(level(300, 200), [level(340, 240), body(false)]), null);
  assert.equal(suggest(level(16, 16), [level(24, 24), body(false)]), null);
});

test('suggests the element that carries the visible box', () => {
  const button = level(90, 40, { box: 'background' });
  assert.deepEqual(suggest(level(40, 18), [level(40, 18), button, body(false)]), { index: 1, reason: 'background' });
  assert.deepEqual(suggest(level(40, 18), [level(90, 40, { box: 'border' })]), { index: 0, reason: 'border' });
  assert.equal(suggest(level(40, 18, { box: 'background' }), [button]), null);
  assert.equal(suggest(level(40, 18), [level(600, 500, { box: 'background' })]), null);
});

test('no hint for a card in a list, article text or a page wrapper', () => {
  assert.equal(suggest(level(300, 200, { box: 'border' }), [level(1000, 200, { alone: false, box: 'background' }), body(false)]), null);
  assert.equal(suggest(level(700, 80), [level(700, 2000, { alone: false, box: 'background', maxWidth: 700 }), body(false)]), null);
  assert.equal(suggest(level(1200, 3000), [level(1200, 3000, { box: 'background' }), body(true)]), null);
  assert.equal(suggest(level(1200, 3000, { root: true }), []), null);
  assert.equal(suggest(level(0, 0), [level(0, 0)]), null);
});

test('suggests the frame for its root, not for one of many things in it', () => {
  const hint = { index: -1, reason: 'frame' };
  assert.deepEqual(suggest(level(200, 60), [level(300, 60), body(true)], frame), hint);
  assert.deepEqual(suggest(level(300, 250), [body(false)], frame), hint);
  assert.deepEqual(suggest(body(true), [], frame), hint);
  assert.equal(suggest(level(100, 20), [body(false)], frame), null);
});

test('suggests the sticky element only for what fills it or is alone in it', () => {
  const bar = level(1200, 60, { position: 'sticky', alone: false });
  assert.deepEqual(suggest(level(1100, 50), [bar]), { index: 0, reason: 'sticky' });
  assert.equal(suggest(level(60, 20), [bar]), null);
  assert.equal(suggest(level(1100, 50, { position: 'fixed' }), [bar]), null);
  const backdrop = level(1200, 900, { position: 'fixed' });
  assert.deepEqual(suggest(level(400, 300, { box: 'background' }), [backdrop]), { index: 0, reason: 'sticky' });
  assert.equal(suggest(level(1200, 800), [{ ...backdrop, alone: false }]), null);
});

test('suggests the element that limits the size', () => {
  const narrow = level(640, 300, { maxWidth: 640 });
  assert.deepEqual(suggest(level(600, 200), [narrow, level(1100, 300, { alone: false })]), { index: 0, reason: 'limit' });
  assert.equal(suggest(level(600, 200), [narrow, level(640, 300, { alone: false })]), null);
  assert.equal(suggest(level(200, 200), [narrow]), null);
  assert.deepEqual(suggest(level(600, 900), [level(600, 300, { clips: true })]), { index: 0, reason: 'limit' });
});
