import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/size.js';

const { clear, minimum, setMin, isFull, toggleFull, parse, step, describe } = globalThis.TDM.size;
const words = (props) => describe(props).map((d) => d.done);

test('a minimum size is set and cleared without leftovers', () => {
  const props = setMin({ color: '@text' }, 'width', '600px');
  assert.deepEqual(props, { color: '@text', 'min-width': '600px', 'box-sizing': 'border-box' });
  assert.deepEqual(setMin(props, 'width', ''), { color: '@text' });
});

test('full size and minimum size are independent, in any order', () => {
  const full = toggleFull({}, 'width');
  const both = setMin(full, 'width', '300px');
  assert.ok(isFull(both, 'width'));
  assert.deepEqual(toggleFull(setMin({}, 'width', '300px'), 'width'), both);
  assert.deepEqual(setMin(both, 'width', ''), full);
  assert.deepEqual(toggleFull(both, 'width'), setMin({}, 'width', '300px'));
  assert.deepEqual(toggleFull(full, 'width'), {});
  assert.deepEqual(words(both), ['full width', 'at least 300px wide']);
});

test('the axes share values but do not take them from each other', () => {
  const full = toggleFull(toggleFull({}, 'width'), 'height');
  assert.deepEqual(toggleFull(full, 'width'), toggleFull({}, 'height'));
  const both = setMin(toggleFull({}, 'width'), 'height', '200px');
  assert.deepEqual(toggleFull(both, 'width'), setMin({}, 'height', '200px'));
});

test('full height uses the window when the container has no height', () => {
  const props = toggleFull({}, 'height', false);
  assert.equal(props.height, '100vh');
  assert.deepEqual(toggleFull(props, 'height', true), {});
});

test('edits saved by earlier versions are recognised and switch off', () => {
  const full = { color: 'red', width: '100%', 'max-width': 'none' };
  assert.deepEqual(toggleFull(full, 'width'), { color: 'red' });
  const typed = { width: '600px', 'min-width': 'min(600px, 100%)', 'max-width': '100%', height: '90px', 'min-height': '90px', 'max-height': 'none', 'box-sizing': 'border-box' };
  assert.equal(minimum(typed, 'width'), '600px');
  assert.deepEqual(words(typed), ['at least 600px wide', 'at least 90px high']);
  assert.deepEqual(setMin(setMin(typed, 'width', ''), 'height', ''), {});
  assert.deepEqual(setMin(typed, 'width', '700px')['min-width'], '700px');
});

test('clearing keeps limits that were set by hand', () => {
  const limited = { ...toggleFull({}, 'width'), 'max-width': '900px' };
  assert.ok(!isFull(limited, 'width'));
  assert.deepEqual(clear(limited, 'width'), { 'max-width': '900px' });
});

test('reads and steps sizes', () => {
  assert.deepEqual(['600', ' 50% ', '1.5REM', '.5em', '', 'abc', '-5', '10pt'].map(parse), ['600px', '50%', '1.5rem', '0.5em', '', null, null, null]);
  assert.deepEqual([step('600px', 1), step('50%', -1), step('1.5rem', 1), step('5px', -1)], ['610px', '45%', '2.5rem', '5px']);
});

test('an exact size wins over limits of the page and leaves nothing behind', () => {
  const S = globalThis.TDM.size;
  const exact = S.setExact({ color: 'red' }, 'width', '300px', { 'min-width': '400px' });
  assert.deepEqual(exact, { color: 'red', width: '300px', 'max-width': 'none', 'min-width': '0', 'box-sizing': 'border-box', flex: 'none' });
  assert.equal(S.minimum(exact, 'width'), '');
  const both = S.setExact(exact, 'height', '50px');
  assert.deepEqual(S.setExact(both, 'height', ''), exact);
  assert.deepEqual(S.setExact(exact, 'width', ''), { color: 'red' });
  assert.deepEqual(S.toggleFull(S.toggleFull(exact, 'width'), 'width'), { color: 'red' });
  assert.deepEqual(S.describe(exact).map((d) => d.done), ['300px wide']);
});
