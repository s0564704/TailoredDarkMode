import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/palettes.js';
import '../../extension/lib/border.js';
import '../../extension/lib/size.js';
import '../../extension/lib/float.js';
import '../../extension/lib/copy.js';
import '../../extension/lib/presets.js';

const { ACTIONS, STYLES, active, toggle, merge, describe } = globalThis.TDM.presets;
const { size, presets } = globalThis.TDM;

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

test('own actions and styles are added, changed and removed', () => {
  presets.use({ actions: { dim: null, hide: { label: 'Fade', props: { opacity: '0.2' } }, x1: { label: 'Top', props: { 'z-index': '5' } } }, styles: { Card: null } });
  const actions = presets.get('actions');
  assert.ok(!('dim' in actions) && !('Card' in presets.get('styles')) && 'wide' in actions);
  assert.equal(Object.keys(actions).at(-1), 'x1');
  assert.equal(actions.hide.label, 'Fade');
  assert.deepEqual(toggle({}, actions.x1, { position: 'static' }), { 'z-index': '5', position: 'relative' });
  assert.deepEqual(describe({ props: { opacity: '0.2' }, css: '' }), ['Fade']);
  presets.use();
  assert.deepEqual(describe({ props: { opacity: '0.5' }, css: '' }), ['dimmed']);
  assert.ok('Card' in presets.get('styles'));
});

test('an own one with the same properties as a built-in one still lights up', () => {
  const all = { a: { props: { opacity: '0.5' } }, b: { props: { opacity: '0.5' } }, c: { props: { opacity: '0.5', top: '0' } } };
  assert.deepEqual(active({ opacity: '0.5' }, all), ['a', 'b']);
  assert.deepEqual(active({ opacity: '0.5', top: '0' }, all), ['c']);
});

test('typed border sides of an own style survive', () => {
  const props = { 'border-left-style': 'solid', 'border-left-color': 'red', 'border-left-width': '3px' };
  assert.equal(toggle({}, { props })['border-left-color'], 'red');
});

test('imported actions and styles are checked', () => {
  const good = { label: ' Mine ', props: { color: '@text', top: '0; } body {', left: 3 } };
  const data = { actions: { ok: good, 'a"]': good, remove: null, gone: null, wide: good, empty: { label: 'x', props: {} }, bad: { props: { top: '0' } } }, styles: 'nope' };
  assert.deepEqual(presets.sanitize(data), { actions: { ok: { label: 'Mine', props: { color: '@text' } }, remove: null }, styles: {} });
  assert.deepEqual(presets.sanitize(undefined), { actions: {}, styles: {} });
});

test('a popout stays on after it was moved and leaves nothing behind', () => {
  const { float } = globalThis.TDM;
  const on = toggle({ color: '@text', position: 'sticky', top: '0' }, ACTIONS.popout);
  assert.deepEqual(on, { color: '@text', '--tdm-popout': '1', right: '16px', bottom: '16px', width: '480px' });
  const moved = float.move(on, float.sides({ left: 10, top: 500, width: 480, height: 270 }, { width: 1200, height: 800 }));
  assert.deepEqual(moved, { color: '@text', '--tdm-popout': '1', width: '480px', left: '10px', bottom: '30px' });
  assert.deepEqual(active(moved, ACTIONS), ['popout']);
  assert.deepEqual(describe({ props: moved, css: '' }), ['popped out', '1 change'].map((word, i) => (i ? `+${word}` : word)));
  assert.deepEqual(toggle(moved, ACTIONS.popout), { color: '@text' });
  const stuck = toggle(moved, ACTIONS.stick);
  assert.deepEqual(stuck, { color: '@text', position: 'sticky', top: '0', 'z-index': '100' });
  const dragged = float.move(float.move(stuck, { left: '5px', top: '9px' }), { width: '300px' });
  assert.equal(dragged['--tdm-stuck'], 'left 5px top 9px width 300px');
  assert.deepEqual(float.geometry(float.move(dragged, { right: '1px', top: '2px' })), { width: '300px', right: '1px', top: '2px' });
  assert.deepEqual(describe({ props: dragged, css: '' }), ['sticky', '+1 change']);
  for (const back of [toggle(dragged, ACTIONS.stick), float.clear(dragged)]) assert.deepEqual(back, { color: '@text' });
});
