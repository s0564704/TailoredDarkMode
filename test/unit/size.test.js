import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/size.js';

const { clear, set, isFull, toggleFull, parse, step } = globalThis.TDM.size;

test('an exact size sets a minimum and clears without leftovers', () => {
  const props = set({ color: '@text' }, 'width', '600px');
  assert.deepEqual(props, { color: '@text', width: '600px', 'min-width': 'min(600px, 100%)', 'max-width': '100%', 'box-sizing': 'border-box' });
  assert.deepEqual(set(props, 'width', ''), { color: '@text' });
});

test('full and exact sizes replace each other on their axis', () => {
  const full = toggleFull(set({ 'max-width': '50px' }, 'width', '600px'), 'width');
  assert.ok(isFull(full, 'width'));
  assert.ok(!('min-width' in full));
  assert.deepEqual(set(full, 'width', '600px'), set({}, 'width', '600px'));
  assert.deepEqual(toggleFull(full, 'width'), {});
});

test('the axes share values but do not take them from each other', () => {
  const both = set(toggleFull({}, 'width'), 'height', '200px');
  assert.deepEqual(set(both, 'width', ''), set({}, 'height', '200px'));
  assert.deepEqual(set(both, 'height', ''), toggleFull({}, 'width'));
  const full = toggleFull(toggleFull({}, 'width'), 'height');
  assert.deepEqual(toggleFull(full, 'width'), toggleFull({}, 'height'));
  assert.deepEqual(clear(set({ height: '50px' }, 'width', '600px'), 'width'), { height: '50px' });
});

test('full height uses the window when the container has no height', () => {
  const props = toggleFull({}, 'height', false);
  assert.equal(props.height, '100vh');
  assert.ok(isFull(props, 'height'));
  assert.deepEqual(toggleFull(props, 'height', true), {});
});

test('old full width edits are recognised and switch off', () => {
  const old = { color: 'red', width: '100%', 'max-width': 'none' };
  assert.ok(isFull(old, 'width'));
  assert.deepEqual(toggleFull(old, 'width'), { color: 'red' });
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
