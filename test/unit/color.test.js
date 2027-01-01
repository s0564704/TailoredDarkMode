import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/color.js';
import '../../extension/lib/palettes.js';

const { color: C, PALETTES } = globalThis.TDM;
const close = (actual, expected) => actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1.5, `${actual} vs ${expected}`));

test('parses the common color notations', () => {
  close(C.parse('#fff'), [255, 255, 255, 1]);
  close(C.parse('#00000080'), [0, 0, 0, 0.5]);
  close(C.parse('rgba(1, 2, 3, .4)'), [1, 2, 3, 0.4]);
  close(C.parse('rgb(10 20 30 / 50%)'), [10, 20, 30, 0.5]);
  close(C.parse('hsl(120 100% 25%)'), [0, 128, 0, 1]);
  close(C.parse('oklch(1 0 0)'), [255, 255, 255, 1]);
  close(C.parse('oklch(0.628 0.2577 29.23)'), [255, 0, 0, 1]);
  assert.equal(C.parse('nope'), null);
});

test('maps neutral backgrounds to slots', () => {
  assert.equal(C.convert('#fff', 'bg'), 'var(--tdm-bg)');
  assert.equal(C.convert('#f5f5f5', 'bg'), 'var(--tdm-surface)');
  assert.equal(C.convert('#ddd', 'bg'), 'var(--tdm-raised)');
  assert.equal(C.convert('#222', 'bg'), '#222');
  assert.equal(C.convert('rgba(0,0,0,.05)', 'bg'), 'color-mix(in srgb, var(--tdm-text) 12%, transparent)');
  assert.equal(C.convert('rgba(0,0,0,.6)', 'bg'), 'rgba(0,0,0,.6)');
});

test('maps dark text and leaves light text alone', () => {
  assert.equal(C.convert('#333', 'text'), 'var(--tdm-text)');
  assert.equal(C.convert('#666', 'text'), 'var(--tdm-muted)');
  assert.equal(C.convert('#fff', 'text'), '#fff');
});

test('keeps brand colors but makes dark links and pastel panels readable', () => {
  assert.equal(C.convert('#fe2c55', 'bg'), '#fe2c55');
  const link = C.parse(C.convert('#0000ee', 'text'));
  const pastel = C.parse(C.convert('#e0edff', 'bg'));
  assert.ok(C.contrast(link, C.parse(PALETTES.dark.bg)) > 3);
  assert.ok(C.contrast(pastel, C.parse(PALETTES.dark.text)) > 4);
});

test('rewrites variables per use and is stable on a second run', () => {
  const once = C.convertValue('1px solid var(--line, #eee)', 'border');
  assert.equal(once, '1px solid var(--line--tdm-border, var(--line, var(--tdm-border)))');
  assert.equal(C.convertValue(once, 'border'), once);
  assert.equal(C.convertValue('rgb(var(--c) / .5)', 'bg'), 'rgb(var(--c--tdm-bg, var(--c)) / .5)');
});

test('does not touch url fragments', () => {
  assert.equal(C.convertValue('url(#fff) #fff', 'bg'), 'url(#fff) var(--tdm-bg)');
});

test('converts only gradients with a light opaque stop', () => {
  assert.equal(C.convertGradient('linear-gradient(#fff, #fafafa)'), 'linear-gradient(var(--tdm-bg), var(--tdm-bg))');
  const scrim = 'linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.6))';
  assert.equal(C.convertGradient(scrim), scrim);
});

test('converts bare channel triples with the palette value', () => {
  assert.equal(C.convertTriple('255 255 255', 'bg', PALETTES.dark), '40 44 52');
  assert.equal(C.convertTriple('255, 255, 255', 'bg', PALETTES.dark), '40, 44, 52');
  assert.match(C.convertTriple('0 0% 100%', 'bg', PALETTES.dark), /^2\d\d \d+% \d+%$/);
  assert.equal(C.convertTriple('10px', 'bg', PALETTES.dark), null);
});

test('every palette keeps text readable on its backgrounds', () => {
  for (const [name, p] of Object.entries(PALETTES)) {
    for (const bg of ['bg', 'sunken', 'surface', 'raised']) {
      const ratio = C.contrast(C.parse(p.text), C.parse(p[bg]));
      assert.ok(ratio >= 4.5, `${name}: text on ${bg} is ${ratio.toFixed(2)}`);
    }
    for (const bg of ['bg', 'sunken']) {
      const ratio = C.contrast(C.parse(p.muted), C.parse(p[bg]));
      assert.ok(ratio >= 3, `${name}: muted on ${bg} is ${ratio.toFixed(2)}`);
    }
  }
});

test('replaces the dark colors of a page relative to its background, only when asked to', () => {
  assert.equal(C.convert('#0d1117', 'bg'), '#0d1117');
  try {
    C.usePage({ darkBase: C.lightness(C.parse('#0d1117')) });
    const bg = (c) => C.convert(c, 'bg');
    assert.deepEqual(['#010409', '#0d1117', '#151b23', '#2a313c'].map(bg),
      ['sunken', 'bg', 'surface', 'raised'].map((s) => `var(--tdm-${s})`));
    C.usePage({ darkBase: C.lightness(C.parse('#0f172a')) });
    assert.deepEqual(['#0f172a', '#1e293b'].map(bg), ['var(--tdm-bg)', 'var(--tdm-surface)']);
    assert.equal(C.convert('#f0f6fc', 'text'), 'var(--tdm-text)');
    assert.equal(C.convert('#94a3b8', 'text'), 'var(--tdm-muted)');
    assert.equal(C.convert('#334155', 'border'), 'var(--tdm-border)');
    for (const kept of ['#238636', 'rgba(0, 0, 0, 0.6)']) assert.equal(bg(kept), kept);
    assert.equal(C.convert('#58a6ff', 'text'), '#58a6ff');
    assert.equal(C.convertGradient('linear-gradient(#0f172a, #1e293b)'), 'linear-gradient(var(--tdm-bg), var(--tdm-surface))');
    assert.ok(!C.isColorful('#0f172a'));
    assert.equal(bg('#fff'), 'var(--tdm-bg)');
  } finally {
    C.usePage();
  }
  assert.equal(C.convert('#0d1117', 'bg'), '#0d1117');
});

test('borders never get brighter than the strong border color', () => {
  const border = (c) => C.convert(c, 'border');
  assert.deepEqual(['#000', '#333', '#999', '#ccc', '#eee'].map(border),
    ['border-strong', 'border-strong', 'border-strong', 'border', 'border'].map((s) => `var(--tdm-${s})`));
  assert.equal(border('rgba(0, 0, 0, .1)'), 'color-mix(in srgb, var(--tdm-text) 15%, transparent)');
  assert.equal(border('rgba(0, 0, 0, .3)'), 'color-mix(in srgb, var(--tdm-text) 20%, transparent)');
});

test('a dark page keeps its own dark lines and areas, bright parts are still converted', () => {
  try {
    C.usePage({ dark: true });
    for (const kept of ['#30363d', '#555', 'rgba(0, 0, 0, .2)']) {
      assert.equal(C.convert(kept, 'border'), kept);
      assert.equal(C.convert(kept, 'bg'), kept);
    }
    assert.equal(C.convert('#eee', 'border'), 'var(--tdm-border)');
    assert.equal(C.convert('#fff', 'bg'), 'var(--tdm-bg)');
    assert.equal(C.convert('#222', 'text'), 'var(--tdm-text)');
  } finally {
    C.usePage();
  }
});
