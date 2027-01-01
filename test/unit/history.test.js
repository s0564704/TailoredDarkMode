import test from 'node:test';
import assert from 'node:assert/strict';
for (const lib of ['palettes', 'border', 'size', 'float', 'copy', 'presets', 'history']) await import(`../../extension/lib/${lib}.js`);

const { create, current, push, go, restore, name } = globalThis.TDM.history;
const edit = (props, more) => ({ id: 'a', selector: '.a', path: '', enabled: true, props, css: '', ...more });
const site = (edits, mode = 'auto') => ({ mode, edits });

test('steps can be walked and jumped, a new change drops what was undone', () => {
  let h = create(site([]));
  for (const mode of ['force', 'off', 'auto']) h = push(h, site([], mode), { label: mode });
  assert.equal(current(go(h, 1)).mode, 'force');
  assert.equal(go(h, -5).index, 0);
  assert.equal(go(h, 99).index, 3);
  h = push(go(h, 1), site([], 'off'), { label: 'new' });
  assert.deepEqual(h.entries.map((e) => e.label), ['Start', 'force', 'new']);
});

test('steps are copies and the list stays short', () => {
  const live = site([edit({ top: '1px' })]);
  let h = create(live);
  live.edits[0].props.top = '2px';
  assert.equal(current(h).edits[0].props.top, '1px');
  for (let i = 0; i < 80; i++) h = push(h, site([]), { label: `${i}` });
  assert.equal(h.entries.length, 50);
  assert.equal(h.index, 49);
  assert.equal(h.entries[49].label, '79');
});

test('a saved history is continued and notices changes made elsewhere', () => {
  const h = push(create(site([])), site([], 'off'), { label: 'x' });
  assert.equal(restore(h, site([], 'off')), h);
  const changed = restore(h, site([], 'force'));
  assert.deepEqual([changed.entries.length, current(changed).mode], [3, 'force']);
  assert.equal(restore(undefined, site([])).entries.length, 1);
});

test('steps get readable names', () => {
  const label = (before, after) => name(site(before), site(after)).label;
  const plain = [edit({ top: '1px' })];
  assert.equal(name(site([]), site([], 'force')).label, 'Mode: Force');
  assert.equal(name(site([]), { ...site([]), dimMedia: true }).label, 'Pictures and videos dimmed');
  assert.deepEqual(name(site([]), site([edit({ opacity: '0.5' })])), { label: 'dimmed', detail: '.a' });
  assert.equal(label([edit({ opacity: '0.5', top: '1px' })], plain), 'no longer dimmed');
  assert.equal(label([], [edit({ 'background-color': '@surface' })]), 'background color: surface');
  assert.equal(label([edit({ 'background-color': '@bg', top: '1px' })], plain), 'background color: reset');
  assert.equal(label(plain, [edit({ top: '1px' }, { css: 'a: b' })]), 'Custom CSS');
  const [css, off] = [[edit({}, { css: 'a: b' })], [edit({}, { css: 'a: b', cssOff: true })]];
  assert.equal(label(css, off), 'Custom CSS taken off');
  assert.equal(label(off, css), 'Custom CSS applied');
  assert.equal(label(css, [edit({})]), 'Custom CSS cleared');
  assert.equal(label(plain, [edit({ top: '1px' }, { enabled: false })]), 'Turned off');
  assert.equal(label(plain, [edit({ top: '1px' }, { path: '/x' })]), 'Only on /x');
  assert.equal(label(plain, [edit({ top: '1px' }, { inside: 'all' })]), 'Applied to all inside');
  assert.equal(label(plain, []), 'Edit deleted');
  assert.equal(label([], [edit({}), edit({}, { id: 'b' })]), '2 edits imported');
});
