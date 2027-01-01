import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/float.js';
import '../../extension/lib/copy.js';
import '../../extension/lib/rules.js';
import '../../extension/lib/css-hints.js';

const { rules, cssHints } = globalThis.TDM;
const KNOWN = { color: /^(red|blue)$/, top: /^(0|\d+px)$/, 'background-color': /^(red|blue)$/, background: /^(red|none)$/, content: /^".*"$/ };
const browser = {
  supports: (prop, value) => prop in KNOWN && (value === 'initial' || KNOWN[prop].test(value)),
  longhands: (prop) => (prop === 'background' ? ['background-color', 'background-image'] : [prop]),
  slots: ['text', 'accent'],
  labels: { color: 'Text', 'background-color': 'Background' },
};
const check = (css, props) => cssHints.check({ css, props }, browser);

test('correct CSS has no hints', () => {
  for (const css of ['', 'color: @accent; top: 3px !important', '/* a: b; */ color: red;', 'content: "a;b:c"', '--my-size: 3', ' ;; ']) {
    assert.deepEqual(check(css), { errors: [], notes: [] }, css);
  }
});

test('explains what is wrong', () => {
  const cases = {
    'colr: red': /no property "colr"/,
    'color: rde': /"rde" does not work for color/,
    'color: @acent': /@acent is not a color/,
    'top: 12': /needs a unit, like 12px/,
    'color red': /needs a colon/,
    'color:': /not a complete/,
    'color: red\ntop: 3px': /; is missing after "color: red"/,
    'color: red /* note': /comment is not closed/,
    '.card { color: red }': /no selectors/,
  };
  for (const [css, message] of Object.entries(cases)) {
    const { errors } = check(css);
    assert.equal(errors.length, 1, css);
    assert.match(errors[0], message);
  }
});

test('tells which values are overwritten, but not by a broken line', () => {
  assert.deepEqual(check('color: red; color: blue').notes, ['"color: red" is overwritten by "color: blue" below.']);
  assert.deepEqual(check('background: none; color: red', { 'background-color': '@text', color: '@text', top: '0' }).notes,
    ['background overwrites what is set above: Background.', 'color overwrites what is set above: Text.']);
  assert.deepEqual(check('background: red; background-color: blue').notes, []);
  assert.deepEqual(check('color: rde', { color: '@text' }).notes, []);
});

test('a comment does not swallow the declaration after it', () => {
  assert.deepEqual(rules.splitDeclarations('/* note: x; */ color: red; top: 0 /* end */'), [['color', 'red'], ['top', '0']]);
});
