import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/palettes.js';
import '../../extension/lib/border.js';
import '../../extension/lib/size.js';
import '../../extension/lib/float.js';
import '../../extension/lib/copy.js';
import '../../extension/lib/presets.js';
import '../../extension/lib/rules.js';

const { border: B, presets: P, rules: R } = globalThis.TDM;
const NONE = { 'border-width': '0px', 'border-style': 'none' };
const BOTTOM = { 'border-width': '0px 0px 1px', 'border-style': 'none none solid' };
const RIGHT = { 'border-right-width': '1px', 'border-right-style': 'solid', 'border-right-color': '@border' };
const ALL = ['top', 'right', 'bottom', 'left'];

test('a side switches on and off without leaving anything behind', () => {
  const on = B.toggle({ color: '@text' }, 'right');
  assert.deepEqual(on, { color: '@text', ...RIGHT });
  assert.deepEqual(B.toggle(on, 'right'), { color: '@text' });
});

test('sides combine, and "all" completes or clears them', () => {
  const two = B.toggle(B.toggle({}, 'right'), 'top');
  assert.deepEqual(B.sides(two), ['top', 'right']);
  const all = B.toggle(two, 'all');
  assert.deepEqual(B.sides(all), ALL);
  assert.deepEqual(B.toggle(all, 'all'), {});
  assert.deepEqual(B.sides(B.toggle(all, 'left')), ['top', 'right', 'bottom']);
});

test('sides take over color, width and style, whatever is set first', () => {
  const late = B.set(B.toggle({}, 'right'), 'color', '@accent', NONE);
  const early = B.toggle({ 'border-color': '@accent' }, 'right');
  for (const props of [late, early]) {
    assert.deepEqual(B.sides(props), ['right']);
    assert.equal(props['border-right-color'], '@accent');
    const css = R.editToCss({ selector: 'a', props });
    assert.ok(css.indexOf('border-right-color') > css.indexOf('border-color'));
  }
  assert.equal(B.set(late, 'color', '')['border-right-color'], '@border');
  assert.equal(B.set(late, 'width', '3px 5px')['border-right-width'], '5px');
  assert.equal(B.set(late, 'style', 'dashed')['border-right-style'], 'dashed');
  assert.deepEqual(B.sides(B.set(late, 'style', 'none')), []);
  assert.equal(B.toggle({ 'border-style': 'none' }, 'left')['border-left-style'], 'solid');
});

test('a color draws a border only where there is none', () => {
  const drawn = B.set({}, 'color', '@accent', NONE);
  assert.deepEqual(B.sides(drawn), ALL);
  assert.deepEqual(B.set(drawn, 'color', ''), {});
  assert.deepEqual(B.sides(B.set({}, 'color', '@accent', { 'border-width': '3px', 'border-style': 'none' })), ALL);
  for (const computed of [BOTTOM, undefined]) {
    assert.deepEqual(B.set({}, 'color', '@accent', computed), { 'border-color': '@accent' });
  }
  const byHand = { 'border-width': '2px', 'border-style': 'solid' };
  assert.deepEqual(B.set(byHand, 'color', 'red', NONE), { ...byHand, 'border-color': 'red' });
  assert.deepEqual(B.set({}, 'color', 'transparent', NONE), { 'border-color': 'transparent' });
});

test('a border drawn by the edit itself does not count as one of the page', () => {
  const all = B.toggle({}, 'all');
  const computed = B.original({ 'border-width': '1px', 'border-style': 'solid' }, all);
  assert.equal(computed['border-style'], 'none');
  assert.deepEqual(B.sides(B.set(B.toggle(all, 'all'), 'color', 'red', computed)), ALL);
  const mixed = B.original({ 'border-width': '0px 1px 1px 0px', 'border-style': 'none solid solid none' }, RIGHT);
  assert.equal(mixed['border-style'], 'none none solid none');
});

test('"Border only" draws a missing border, the other styles only recolor', () => {
  const { STYLES, toggle, active } = P;
  const on = toggle({}, STYLES['Border only'], NONE);
  assert.deepEqual(B.sides(on), ALL);
  assert.deepEqual(active(on, STYLES), ['Border only']);
  assert.deepEqual(toggle(on, STYLES['Border only'], NONE), {});
  assert.deepEqual(toggle({}, STYLES['Border only'], BOTTOM), { 'border-color': '@border' });
  assert.deepEqual(toggle({}, STYLES.Card, NONE), STYLES.Card.props);
  const button = toggle(RIGHT, STYLES.Button, NONE);
  assert.equal(button['border-right-color'], '@border-strong');
  assert.deepEqual(toggle(button, STYLES.Button, NONE), RIGHT);
});

test('borders read nicely in the list', () => {
  const describe = (props) => P.describe({ props, css: '' });
  assert.deepEqual(describe(RIGHT), ['border right']);
  assert.deepEqual(describe({ ...B.toggle({ 'border-color': 'red' }, 'left'), top: '1px' }), ['border left', '+1 change']);
  assert.deepEqual(describe(B.toggle(RIGHT, 'top')), ['border top and right']);
  assert.deepEqual(describe(B.toggle({}, 'all')), ['border']);
  assert.deepEqual(describe(P.toggle({}, P.STYLES['Border only'], NONE)), ['Border only']);
  assert.deepEqual(describe({ 'border-color': 'red' }), ['1 change']);
});
