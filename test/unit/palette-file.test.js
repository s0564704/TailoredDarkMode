import test from 'node:test';
import assert from 'node:assert/strict';
import '../../extension/lib/palettes.js';
import '../../extension/lib/color.js';
import '../../extension/lib/palette-file.js';

const { paletteFile: P, PALETTES } = globalThis.TDM;
const HEX = ['282a36', '363447', '44475a', '6272a4', '9ea8c7', 'f8f8f2', 'f0f1f4', 'ffffff', 'ff5555', 'ffb86c', 'f1fa8c', '50fa7b', '8be9fd', '80bfff', 'ff79c6', 'bd93f9'];
const base16 = (indent, hash) => HEX.map((h, i) => `${indent}base0${i.toString(16).toUpperCase()}: "${hash}${h}" # note`).join('\n');

test('reads new and old Base16 files', () => {
  const now = P.parse(`system: "base16"\nname: "Dracula"\nauthor: 'Jane (http://x.y)'\nvariant: "dark"\npalette:\n${base16('  ', '#')}`, 'a.yaml');
  const old = P.parse(`scheme: Dracula\n${base16('', '')}`, 'a.yaml');
  assert.equal(now.name, 'Dracula');
  assert.equal(now.author, 'Jane (http://x.y)');
  assert.equal(now.colors.bg, '#282a36');
  assert.equal(now.colors.accent, '#80bfff');
  assert.equal(now.colors.sunken, '#21222c');
  assert.deepEqual(old.colors, now.colors);
  assert.equal(old.name, 'Dracula');
});

test('reads back an exported palette', () => {
  const palette = { name: 'Mine', author: '', colors: PALETTES.deep };
  assert.deepEqual(P.parse(P.serialize(palette), 'x.json'), palette);
});

test('keeps muted text readable when a scheme uses base04 as a shade', () => {
  const text = base16('', '').replace('9ea8c7', '4a4d60');
  const { colors } = P.parse(text, 'a.yaml');
  const { color: C } = globalThis.TDM;
  assert.ok(C.contrast(C.parse(colors.muted), C.parse(colors.bg)) >= 3.5);
});

test('turns GitHub links into links to the plain file', () => {
  const raw = 'https://github.com/o/r/raw/main/themes/a.yaml';
  assert.equal(P.githubRawUrl(' https://github.com/o/r/blob/main/themes/a.yaml?plain=1#L3 '), raw);
  assert.equal(P.githubRawUrl(raw), raw);
  const direct = 'https://raw.githubusercontent.com/o/r/main/a.yaml';
  assert.equal(P.githubRawUrl(direct), direct);
  for (const folder of ['https://github.com/o/r', 'https://github.com/o/r/tree/main/themes']) {
    assert.throws(() => P.githubRawUrl(folder), /single file/);
  }
  for (const other of ['http://github.com/o/r/blob/main/a', 'https://github.com.evil.test/o/r/blob/main/a', 'file:///etc/passwd']) {
    assert.throws(() => P.githubRawUrl(other), /only https links/);
  }
  assert.throws(() => P.githubRawUrl('nope'), /not a valid link/);
});

test('falls back to the file name', () => {
  assert.equal(P.parse(JSON.stringify({ colors: PALETTES.cool }), 'my cool.json').name, 'my cool');
});

test('says what is wrong with a file', () => {
  const { accent, ...rest } = PALETTES.dark;
  const bad = (colors) => () => P.parse(JSON.stringify({ colors }), 'x.json');
  assert.throws(bad(rest), /missing or invalid colors: accent/);
  assert.throws(bad({ ...rest, accent: 'red;} body{' }), /accent/);
  assert.throws(bad({ ...PALETTES.dark, bg: '#ffffff', text: '#000000' }), /light palette/);
  assert.throws(bad({ ...PALETTES.dark, text: '#3b3f4c' }), /not readable/);
  assert.throws(() => P.parse('{oops', 'x.json'), /JSON/);
  assert.throws(() => P.parse('hello', 'x.txt'), /no palette/);
});
