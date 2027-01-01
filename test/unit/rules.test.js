import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/float.js';
import '../../extension/lib/copy.js';
import '../../extension/lib/rules.js';
import '../../extension/lib/palettes.js';
import '../../extension/lib/selector.js';

const { rules: R, selector: S, PALETTES } = globalThis.TDM;

test('turns an edit into important CSS with palette slots', () => {
  assert.equal(
    R.editToCss({ selector: '.a', props: { 'background-color': '@border-strong', 'z-index': '5', color: '' } }),
    '.a {\n  background-color: var(--tdm-border-strong) !important;\n  z-index: 5 !important;\n}\n',
  );
});

test('free CSS handles semicolons inside urls and existing !important', () => {
  assert.deepEqual(
    R.splitDeclarations('background: url("data:image/png;base64,x"); top: 0 !important; junk'),
    [['background', 'url("data:image/png;base64,x")'], ['top', '0']],
  );
});

test('edits cannot break out of their rule', () => {
  assert.equal(R.editToCss({ selector: 'a{} b', props: { color: 'red' } }), '');
  assert.equal(R.editToCss({ selector: 'a', props: { color: 'red} b{top:0' } }), '');
});

test('disabled edits and other paths are left out', () => {
  const base = { palette: PALETTES.dark, active: false, host: 'x', path: '/upload' };
  const edit = { selector: '.a', props: { color: 'red' } };
  assert.equal(R.buildCss({ ...base, edits: [{ ...edit, enabled: false }] }), '');
  assert.equal(R.buildCss({ ...base, edits: [{ ...edit, path: '/other' }] }), '');
  assert.match(R.buildCss({ ...base, edits: [{ ...edit, path: '/up*' }] }), /--tdm-bg: #282c34[\s\S]*color: red/);
});

test('path patterns are literal apart from *', () => {
  assert.ok(R.matchesPath('', '/x'));
  assert.ok(R.matchesPath('/a.b/*', '/a.b/c'));
  assert.ok(!R.matchesPath('/a.b', '/aXb'));
});

test('import drops broken entries', () => {
  const [e, ...rest] = R.sanitizeEdits([{ selector: '.a', props: { color: 'red', top: 3 } }, null, {}]);
  assert.equal(rest.length, 0);
  assert.deepEqual(e.props, { color: 'red' });
  assert.throws(() => R.sanitizeEdits({}));
});

test('tells stable names from generated ones', () => {
  for (const ok of ['card', 'btn-primary', 'form__input', 'col-12', 'h2', 'DivContainer']) assert.ok(S.isStable(ok), ok);
  for (const bad of ['css-1x2y3z', 'sc-bdVaJa', 'e1abc2d3', 'id-48213', 'active', 'is-open', 'w-1/2', 'mount_0_0_4N']) assert.ok(!S.isStable(bad), bad);
});

test('uses the stable part of generated class names', () => {
  assert.equal(S.classToSelector('css-1x2y3z-DivCard'), '[class*="-DivCard"]');
  assert.equal(S.classToSelector('Button_root__a1B2c'), '[class*="Button_root__"]');
  assert.equal(S.classToSelector('block__element'), '.block__element');
  assert.equal(S.classToSelector('css-1x2y3z'), null);
});

test('recognises StyleX classes by the company they keep', () => {
  for (const atomic of ['x9f619', 'xeuugli xvbhtw8 xixxii4', 'html-div x1n2onr6 xplsfxv xwhkkir', 'x78zum5 xzzcqpx']) {
    assert.ok(S.isAtomic(atomic.split(' ')), atomic);
  }
  for (const words of ['xlarge', 'xbox-card xlarge', 'btn xsmall', 'xeuugli', 'card wide x9f619', '']) {
    assert.ok(!S.isAtomic(words.split(' ')), words);
  }
});

test('an edit can reach inside without beating edits on the children', () => {
  const edit = { selector: '#a, .b', props: { color: 'red' } };
  const block = ' {\n  color: red !important;\n}\n';
  assert.equal(R.editToCss({ ...edit, inside: 'children' }), `#a, .b${block}:where(#a, .b) > :not(:where(tdm-overlay))${block}`);
  assert.equal(R.editToCss({ ...edit, inside: 'all' }), `#a, .b${block}:where(#a, .b) :not(:where(tdm-overlay))${block}`);
  assert.equal(R.editToCss({ ...edit, selector: 'a::before', inside: 'all' }), `a::before${block}`);
  assert.equal(R.sanitizeEdits([{ ...edit, inside: 'all' }])[0].inside, 'all');
  assert.ok(!('inside' in R.sanitizeEdits([{ ...edit, inside: 'x' }])[0]));
});

test('icons, links and text of a dark page are left alone', () => {
  const css = (keepDark) => R.buildCss({ palette: PALETTES.dark, active: true, keepDark, host: 'x', path: '/', edits: [] });
  assert.match(css(false), /\nsvg \{ fill/);
  assert.doesNotMatch(css(true), /\nsvg \{|any-link|html\[data-tdm\] \{ color:/);
});

test('imported edits keep their name, cut to a readable length', () => {
  const names = R.sanitizeEdits([{ selector: 'a', name: ' My \n bar ' }, { selector: 'a', name: 'x'.repeat(99) }, { selector: 'a', name: 7 }, { selector: 'a', name: ' ' }]).map((e) => e.name);
  assert.deepEqual(names, ['My bar', 'x'.repeat(60), undefined, undefined]);
});

test('custom CSS that is off the page is kept but not used', () => {
  const edit = { selector: 'a', props: { color: 'red' }, css: 'top: 0', cssOff: true };
  assert.ok(!R.editToCss(edit).includes('top'));
  const [saved] = R.sanitizeEdits([edit]);
  assert.deepEqual([saved.css, saved.cssOff], ['top: 0', true]);
});

test('dimmed media works with the base off and gives way to single edits', () => {
  const css = R.buildCss({ palette: PALETTES.dark, active: false, host: 'x', path: '/', dimMedia: true, edits: [{ selector: 'img', props: { filter: 'none' } }] });
  assert.match(css, /:where\(img, video, [^{]*\) \{ filter: brightness\(0\.6\) !important; \}[\s\S]*\nimg \{\n {2}filter: none/);
});
