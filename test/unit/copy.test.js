import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/palettes.js';
import '../../extension/lib/float.js';
import '../../extension/lib/copy.js';
import '../../extension/lib/rules.js';

const { copy, rules } = globalThis.TDM;
const rows = (...entries) => entries.map((entry) => new Map(Object.entries(entry)));

test('numbers are read the way pages write them', () => {
  for (const [text, number] of [['1,204 views', 1204], ['1.204 Aufrufe', 1204], ['1.2K', 1200], ['3,4 Mio', 3.4e6], ['$1,234.50', 1234.5], ['1.234,50 €', 1234.5],
    ['0.125', 0.125], ['12:34', 754], ['1:02:03', 3723], ['-5 °C', -5], ['#3', 3]]) assert.equal(copy.readNumber(text), number, text);
  for (const text of ['Low tide walk', 'Chapter 3 of the long story', '']) assert.equal(copy.readNumber(text), null, text);
});

test('dates and ages share one scale', () => {
  const now = Date.UTC(2026, 5, 10);
  assert.equal(copy.readDate('3 days ago', now), Date.UTC(2026, 5, 7));
  assert.equal(copy.readDate('vor 2 Stunden', now), now - 7200000);
  assert.equal(copy.readDate('vor 5 Minuten', now), now - 300000);
  assert.equal(copy.readDate('a month ago', now), now - 2629800000);
  assert.equal(copy.readDate('7.6.2026', now), Date.UTC(2026, 5, 7));
  assert.equal(copy.readDate('2026-06-07', now), Date.UTC(2026, 5, 7));
  assert.equal(copy.readDate('1,204 views', now), null);
});

test('columns name what entries can be sorted by', () => {
  const list = rows({ a0: 'Walk', b0: '1,204 views', c0: 'new', d0: 'x' }, { a0: 'Crab', b0: '860 views', c0: 'new' }, { a0: 'Dive', b0: '3,415 views', c0: 'new' });
  assert.deepEqual(copy.columns(list), [{ key: 'a0', sample: 'Walk', kind: 'text' }, { key: 'b0', sample: '1,204 views', kind: 'number' }]);
  assert.deepEqual(copy.arrange(list, { order: 'up', key: 'a0' }), [1, 2, 0]);
  assert.deepEqual(copy.arrange(list, { order: 'down', key: 'b0' }), [2, 0, 1]);
  assert.deepEqual(copy.arrange(list, { order: 'reverse' }), [2, 1, 0]);
  assert.deepEqual(copy.arrange(list, { order: 'down', key: 'd0' }), [0, 1, 2]);
});

test('what is saved about a copy is read back, anything else is ignored', () => {
  for (const settings of [{ id: 'ab12', order: 'page', key: '' }, { id: 'ab12', order: 'down', key: 'p0/small0' }]) {
    assert.deepEqual(copy.read({ [copy.PROP]: copy.write(settings) }), settings);
  }
  for (const value of ['', 'ab12', 'ab12 down', 'a"b page']) assert.equal(copy.read({ [copy.PROP]: value }), null, value);
});

test('hiding the original leaves the copy, which keeps its colors', () => {
  const edit = { selector: '#list', path: '', props: { [copy.PROP]: 'ab12 page', display: 'none', color: '@text' }, css: '' };
  const css = rules.buildCss({ palette: {}, edits: [edit], path: '/' });
  assert.match(css, /:where\(\[data-tdm-copy="ab12"\]\) \{\n  color: [^}]*\}/);
  assert.match(css, /:is\(#list\):not\(\[data-tdm-copy="ab12"\]\) \{\n  display: none/);
  assert.doesNotMatch(css, /--tdm-copy:/);
});
