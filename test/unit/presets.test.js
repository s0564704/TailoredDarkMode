import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/palettes.js';
import '../../extension/lib/border.js';
import '../../extension/lib/size.js';
import '../../extension/lib/presets.js';

const { ACTIONS, STYLES, active, toggle, merge, describe } = globalThis.TDM.presets;
const { size } = globalThis.TDM;

test('a shortcut switches on and off without touching other values', () => {
  const on = toggle({ color: '@text' }, ACTIONS.remove);
  assert.deepEqual(on, { color: '@text', display: 'none' });
  assert.deepEqual(toggle(on, ACTIONS.remove), { color: '@text' });
});

test('stick and unstick replace each other completely', () => {
  const stuck = toggle({}, ACTIONS.stick);
  const unstuck = toggle(stuck, ACTIONS.unstick);
  assert.deepEqual(unstuck, { position: 'static' });
  assert.deepEqual(active(toggle(unstuck, ACTIONS.stick), ACTIONS), ['stick']);
});

test('"to front" positions an element only when needed and cleans up', () => {
  const lifted = toggle({}, ACTIONS.front, { position: 'static' });
  assert.deepEqual(lifted, { 'z-index': '9999', position: 'relative' });
  assert.deepEqual(toggle(lifted, ACTIONS.front), {});
  assert.deepEqual(toggle({}, ACTIONS.front, { position: 'fixed' }), { 'z-index': '9999' });
  assert.equal(toggle(toggle({}, ACTIONS.stick), ACTIONS.front, { position: 'static' }).position, 'sticky');
});

test('only the closest style is shown as active', () => {
  assert.deepEqual(active(toggle({}, STYLES.Card), STYLES), ['Card']);
  assert.deepEqual(active(toggle({}, STYLES['Border only']), STYLES), ['Border only']);
});

test('describes an edit in words', () => {
  assert.deepEqual(describe({ props: toggle({}, ACTIONS.remove), css: '' }), ['removed']);
  assert.deepEqual(describe({ props: { ...STYLES.Card.props, top: '3px' }, css: 'a: b' }), ['Card', '+2 changes']);
  assert.deepEqual(describe({ props: size.setMin({ opacity: '0.5', ...STYLES.Card.props }, 'width', '600px'), css: '' }), ['dimmed', 'at least 600px wide', 'Card']);
  assert.deepEqual(describe({ props: size.toggleFull(size.toggleFull({}, 'width'), 'height'), css: '' }), ['full width', 'full height']);
  assert.deepEqual(describe({ props: { top: '3px' }, css: '' }), ['1 change']);
  assert.deepEqual(describe({ props: {}, css: 'a: b', cssOff: true }), ['CSS off']);
  assert.deepEqual(describe({ props: { 'border-radius': '0' }, css: '' }), ['square corners']);
  assert.deepEqual(describe({ props: { 'border-radius': '0.5em', top: '3px' }, css: '' }), ['rounded corners', '+1 change']);
});

test('moved changes win over what the target already had', () => {
  const into = { id: 'p', selector: '.p', path: '/x', props: { color: '@text', top: '1px' }, css: 'a: b' };
  const from = { id: 'c', selector: '.c', path: '', props: { color: '@danger' }, css: 'c: d', inside: 'all' };
  assert.deepEqual(merge(into, from), { ...into, props: { color: '@danger', top: '1px' }, css: 'a: b\nc: d', inside: 'all' });
  assert.deepEqual(describe({ props: { display: 'none' }, css: '', inside: 'children' }), ['removed', 'with children']);
});

test('moving changes keeps CSS that is off the page off', () => {
  const edit = (css, cssOff) => ({ id: '1', props: {}, css, ...(cssOff ? { cssOff } : {}) });
  const moved = (into, from) => { const { css, cssOff } = merge(into, from); return [css, !!cssOff]; };
  assert.deepEqual(moved(edit(''), edit('top: 0', true)), ['top: 0', true]);
  assert.deepEqual(moved(edit('a: b', true), edit('top: 0', true)), ['a: b\ntop: 0', true]);
  assert.deepEqual(moved(edit('a: b'), edit('top: 0 /* x */', true)), ['a: b\n/* top: 0 /* x * / */', false]);
  assert.deepEqual(moved(edit('a: b', true), edit('')), ['a: b', true]);
});
