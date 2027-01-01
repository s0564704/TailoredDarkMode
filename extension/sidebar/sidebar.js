const { ROLES, rules, store, paletteFile } = TDM;
const $ = (id) => document.getElementById(id);

const COLOR_PROPS = {
  color: 'Text', 'background-color': 'Background', 'border-color': 'Border', 'outline-color': 'Outline',
  fill: 'Icon fill', stroke: 'Icon stroke',
};
const LENGTHS = [
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'padding', 'margin',
  'font-size', 'border-width', 'border-radius', 'top', 'right', 'bottom', 'left',
];
const LAYOUT_PROPS = {
  display: ['none', 'block', 'inline-block', 'inline', 'flex', 'inline-flex', 'grid', 'contents'],
  position: ['static', 'relative', 'absolute', 'fixed', 'sticky'],
  top: null, right: null, bottom: null, left: null,
  'z-index': null,
  width: null, height: null, 'min-width': null, 'min-height': null, 'max-width': null, 'max-height': null,
  padding: null, margin: null, 'font-size': null,
  'border-width': null, 'border-style': ['none', 'solid', 'dashed', 'dotted'], 'border-radius': null,
  'box-shadow': null,
  overflow: ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  opacity: null,
  visibility: ['visible', 'hidden'],
};

// Opened as a normal tab with ?tab=<id>, the editor works on that tab.
const fixedTab = Number(new URLSearchParams(location.search).get('tab')) || null;

let tab = null;
let place = null; // { host, path }
let site = null;
let palettes = {};
let paletteName = TDM.DEFAULT_PALETTE;
let edit = null;
let picked = null; // { single, similar, computed, frameId }
let picking = false;
let history = [];

const isSaved = () => site.edits.some((e) => e.id === edit?.id);
const send = (message, options) => browser.tabs.sendMessage(tab.id, message, options).catch(() => undefined);

async function save(change) {
  history.push(structuredClone(site));
  change();
  await store.saveSite(place.host, site);
  renderSite();
}

function changeEdit(change) {
  return save(() => {
    change(edit);
    const hasContent = Object.keys(edit.props).length || edit.css.trim();
    if (!isSaved() && hasContent) site.edits.push(edit);
  });
}

function setProp(prop, value) {
  return changeEdit((e) => {
    if (value) e.props[prop] = value;
    else delete e.props[prop];
  });
}

function element(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

const options = (values, selected) => values.map(([value, text]) =>
  element('option', { value, textContent: text, selected: value === selected }));

function propRow(prop, label, inputs) {
  const isSet = prop in edit.props;
  const reset = element('button', { className: 'reset', textContent: '×', title: `Reset ${label}` });
  reset.addEventListener('click', () => setProp(prop, '').then(renderProps));
  const row = element('div', { className: `prop${isSet ? ' set' : ''}` },
    element('span', { textContent: label }), element('div', { className: 'inputs' }, ...inputs), reset);
  row.dataset.prop = prop;
  return row;
}

const RAINBOW = 'conic-gradient(#e86671, #e5c07b, #98c379, #56b6c2, #61afef, #c678dd, #e86671)';

function colorDot(color) {
  const dot = element('span', { className: 'dot' });
  if (color) dot.style.setProperty('--dot', color.includes('gradient(') ? color : `linear-gradient(${color}, ${color})`);
  return dot;
}

// Firefox shows no icons inside native <option>s, hence an own listbox.
function colorDropdown(label, choices, selected, onChoose) {
  const current = choices.find((c) => c.value === selected) || choices[0];
  const button = element('button', { className: 'choice' }, colorDot(current.color), element('span', { textContent: current.text }));
  button.dataset.value = current.value;
  button.setAttribute('aria-label', `${label}: ${current.text}`);
  button.setAttribute('aria-haspopup', 'listbox');
  button.addEventListener('click', () => openChoices(button, label, choices, selected, onChoose));
  button.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    button.click();
  });
  return button;
}

function openChoices(button, label, choices, selected, onChoose) {
  const list = $('choices');
  list.setAttribute('aria-label', label);
  list.replaceChildren(...choices.map(({ value, text, color }) => {
    const option = element('button', {}, colorDot(color), element('span', { textContent: text }));
    option.dataset.value = value;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', value === selected);
    option.addEventListener('click', () => {
      list.hidePopover();
      button.focus();
      if (value !== selected) onChoose(value);
    });
    return option;
  }));
  list.showPopover({ source: button });
  const box = button.getBoundingClientRect();
  const below = innerHeight - box.bottom - 8;
  const above = box.top - 8;
  const openUp = below < Math.min(list.scrollHeight, 240) && above > below;
  list.style.left = `${box.left}px`;
  list.style.width = `${box.width}px`;
  list.style.maxHeight = `${openUp ? above : below}px`;
  list.style.top = openUp ? 'auto' : `${box.bottom + 2}px`;
  list.style.bottom = openUp ? `${innerHeight - box.top + 2}px` : 'auto';
  (list.querySelector('[aria-selected="true"]') || list.firstElementChild).focus();
}

function onChoicesKey(e) {
  const items = [...$('choices').children];
  const at = items.indexOf(document.activeElement);
  const target = {
    ArrowDown: items[at + 1], ArrowUp: items[at - 1], Home: items[0], End: items.at(-1),
  }[e.key] || (/^[a-z]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey
    && [...items.slice(at + 1), ...items.slice(0, at + 1)].find((i) => i.textContent.startsWith(e.key.toLowerCase())));
  if (e.key === 'Tab') $('choices').hidePopover();
  if (!target && !/^(?:Arrow|Home|End)/.test(e.key)) return;
  e.preventDefault();
  target?.focus();
}

function colorRow([prop, label]) {
  const value = edit.props[prop] || '';
  const isCustom = value && !value.startsWith('@') && value !== 'transparent';
  const select = colorDropdown(label, [
    { value: '', text: 'unchanged', color: picked?.computed[prop] },
    ...Object.entries(palettes[paletteName].colors).map(([name, color]) => ({ value: `@${name}`, text: name, color })),
    { value: 'transparent', text: 'transparent' },
    { value: 'custom', text: 'custom…', color: isCustom ? value : RAINBOW },
  ], isCustom ? 'custom' : value, (choice) => {
    setProp(prop, choice === 'custom' ? '#61afef' : choice).then(renderProps);
  });
  if (!isCustom) return propRow(prop, label, [select]);

  const text = element('input', { type: 'text', value });
  text.setAttribute('aria-label', `${label} custom color`);
  const wheel = element('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value) ? value : '#61afef' });
  wheel.setAttribute('aria-label', `${label} color wheel`);
  wheel.addEventListener('change', () => setProp(prop, wheel.value).then(renderProps));
  text.addEventListener('change', () => {
    const ok = CSS.supports(prop, text.value);
    text.classList.toggle('invalid', !ok);
    if (ok) setProp(prop, text.value).then(renderProps);
  });
  return propRow(prop, label, [wheel, select, text]);
}

function layoutRow([prop, choices]) {
  const value = edit.props[prop] || '';
  const computed = picked?.computed[prop] || '';
  let input;
  if (choices) {
    input = element('select', {}, ...options([['', computed ? `unchanged (${computed})` : 'unchanged'], ...choices.map((c) => [c, c])], value));
  } else {
    input = element('input', { type: 'text', value, placeholder: computed, spellcheck: false });
  }
  input.setAttribute('aria-label', prop);
  input.addEventListener('change', () => {
    let next = input.value.trim();
    if (LENGTHS.includes(prop)) next = next.replace(/(^|\s)(-?\d*\.?\d+)(?=\s|$)/g, (all, gap, n) => `${gap}${n}${n === '0' ? '' : 'px'}`);
    const ok = !next || CSS.supports(prop, next.replace(/@[a-z-]+/g, 'red'));
    input.classList.toggle('invalid', !ok);
    if (ok) setProp(prop, next).then(renderProps);
  });
  return propRow(prop, prop, [input]);
}

function renderProps() {
  if (!edit) return;
  const focused = document.activeElement?.closest('.prop')?.dataset.prop;
  $('colors').replaceChildren(...Object.entries(COLOR_PROPS).map(colorRow));
  $('layout').replaceChildren(...Object.entries(LAYOUT_PROPS).map(layoutRow));
  if (focused) document.querySelector(`.prop[data-prop="${focused}"] :is(.choice, select, input)`)?.focus();
}

async function renderCount() {
  const selector = edit?.selector;
  if (!selector) return;
  const n = await send({ type: 'count', selector }, { frameId: picked?.frameId ?? 0 });
  if (edit?.selector !== selector) return;
  $('count').textContent = n === undefined ? '' : n < 0 ? 'not a valid selector' : `${n} ${n === 1 ? 'match' : 'matches'}`;
  $('selector').classList.toggle('invalid', n < 0);
}

function renderEditor() {
  $('editor').hidden = !edit;
  if (!edit) return;
  $('selector').value = edit.selector;
  $('path').value = edit.path;
  $('css').value = edit.css;
  for (const id of ['use-single', 'use-similar', 'use-parent']) $(id).disabled = !picked;
  if (Object.keys(edit.props).some((p) => p in LAYOUT_PROPS)) $('layout-box').open = true;
  renderProps();
  renderCount();
}

function editRow(e) {
  const toggle = element('input', { type: 'checkbox', checked: e.enabled, title: 'Enabled' });
  toggle.addEventListener('change', () => save(() => { e.enabled = toggle.checked; }));
  const open = element('button', { className: `open${e === edit ? ' current' : ''}`, textContent: e.selector, title: `${e.selector}${e.path ? `  on ${e.path}` : ''}` });
  open.addEventListener('click', () => {
    edit = e;
    picked = null;
    renderEditor();
    renderSite();
  });
  const remove = element('button', { textContent: '×', title: 'Delete edit' });
  remove.addEventListener('click', () => save(() => {
    site.edits = site.edits.filter((x) => x !== e);
    if (edit === e) edit = null;
  }).then(renderEditor));
  return element('li', { className: e.enabled ? '' : 'off' }, toggle, open, remove);
}

function renderSite() {
  $('host').textContent = place?.host || 'This page cannot be edited';
  for (const el of document.querySelectorAll('[name="mode"], #pick, #export, #import')) el.disabled = !place;
  for (const radio of document.querySelectorAll('[name="mode"]')) radio.checked = radio.value === site?.mode;
  $('undo').disabled = !history.length;
  $('edits').replaceChildren(...(site?.edits || []).map(editRow));
}

function renderPalette() {
  const { colors: palette, builtIn, author } = palettes[paletteName];
  $('palette').replaceChildren(...options(Object.entries(palettes).map(([id, p]) => [id, p.name]), paletteName));
  $('credit-onedark').hidden = !builtIn;
  $('credit-imported').hidden = builtIn;
  $('credit-imported').textContent = author ? `Imported palette by ${author}` : 'Imported palette';
  $('palette-delete').hidden = builtIn;
  for (const [name, value] of Object.entries(palette)) document.documentElement.style.setProperty(`--tdm-${name}`, value);
  $('swatches').replaceChildren(...Object.values(palette).map((value) => {
    const i = element('i');
    i.style.background = value;
    return i;
  }));
}

async function loadTab(force) {
  const next = fixedTab
    ? await browser.tabs.get(fixedTab)
    : (await browser.tabs.query({ active: true, currentWindow: true }))[0];
  const nextPlace = /^(?:https?|file):/.test(next?.url || '') ? store.locate(next.url) : null;
  const sameSite = tab?.id === next?.id && place?.host === nextPlace?.host;
  if (picking && tab?.id !== next?.id) setPicking(false);
  tab = next;
  place = nextPlace;
  if (sameSite && !force) return;
  site = place && await store.getSite(place.host);
  edit = null;
  picked = null;
  history = [];
  renderSite();
  renderEditor();
}

function setPicking(on) {
  picking = on;
  send({ type: on ? 'pick' : 'pick-stop' });
  $('pick').textContent = on ? 'Cancel picking' : 'Pick element';
  $('status').textContent = on ? 'Click an element. ↑ ↓ for parent or child, Esc to cancel.' : '';
}

function onPicked(info, frameId) {
  setPicking(false);
  picked = { ...info, frameId };
  edit = site.edits.find((e) => e.selector === info.single)
    || site.edits.find((e) => e.selector === info.similar)
    || { id: crypto.randomUUID(), selector: /[.[#]/.test(info.similar) ? info.similar : info.single, path: '', enabled: true, props: {}, css: '' };
  renderEditor();
  renderSite();
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (!place || sender.tab?.id !== tab?.id) return;
  if (message.type === 'picked') onPicked(message.info, sender.frameId);
  if (message.type === 'pick-cancelled') setPicking(false);
});

function useSelector(selector) {
  return changeEdit((e) => { e.selector = selector; }).then(renderEditor);
}

async function choosePalette(id) {
  palettes = await store.getPalettes();
  paletteName = id;
  await store.savePaletteName(id);
  renderPalette();
  renderProps();
}

function download(text, fileName) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  element('a', { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

$('palette').addEventListener('change', () => choosePalette($('palette').value));
$('palette-import').addEventListener('click', () => $('palette-file').click());

// sources: [{ name, read: async () => text }]
async function importPalettes(sources) {
  const imported = [];
  const problems = [];
  for (const { name, read } of sources) {
    try {
      const text = await read();
      if (text.length > 100_000) throw new Error('file is too large');
      imported.push(paletteFile.parse(text, name));
    } catch (error) {
      problems.push(`${name}: ${error.message}.`);
    }
  }
  if (imported.length) await choosePalette((await store.addPalettes(imported)).at(-1));
  $('status').textContent = [
    imported.length ? `Imported ${imported.map((p) => p.name).join(', ')}.` : '', ...problems,
  ].filter(Boolean).join(' ');
  return !problems.length;
}

async function readGithubFile(link) {
  const url = paletteFile.githubRawUrl(link);
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(10000) })
    .catch(() => { throw new Error('GitHub could not be reached'); });
  if (response.status === 404) throw new Error('not found, or the repository is private');
  if (!response.ok) throw new Error(`GitHub answered with error ${response.status}`);
  return response.text();
}

$('palette-file').addEventListener('change', () => {
  const files = [...$('palette-file').files];
  $('palette-file').value = '';
  importPalettes(files.map((file) => ({ name: file.name, read: () => file.text() })));
});
$('palette-link').addEventListener('submit', async (e) => {
  e.preventDefault();
  const link = $('palette-url').value.trim();
  if (!link) return;
  const name = decodeURIComponent(link.split(/[?#]/)[0].split('/').pop()) || 'Link';
  $('palette-load').disabled = true;
  $('status').textContent = 'Loading…';
  const ok = await importPalettes([{ name, read: () => readGithubFile(link) }]);
  $('palette-load').disabled = false;
  if (ok) $('palette-url').value = '';
});
$('palette-export').addEventListener('click', () => {
  const palette = palettes[paletteName];
  const author = palette.builtIn ? 'navarasu (onedark.nvim, MIT)' : palette.author;
  download(paletteFile.serialize({ ...palette, author }), `palette-${palette.name.replace(/[^\w-]+/g, '-')}.json`);
});
$('palette-delete').addEventListener('click', async () => {
  const { name } = palettes[paletteName];
  if (!confirm(`Delete the palette "${name}"?`)) return;
  await store.removePalette(paletteName);
  await choosePalette(TDM.DEFAULT_PALETTE);
  $('status').textContent = `Deleted ${name}.`;
});
for (const radio of document.querySelectorAll('[name="mode"]')) {
  radio.addEventListener('change', () => save(() => { site.mode = radio.value; }));
}
$('pick').addEventListener('click', () => setPicking(!picking));
document.addEventListener('keydown', (e) => {
  if (!picking || !['Escape', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return;
  e.preventDefault();
  if (e.key === 'Escape') setPicking(false);
  else send({ type: 'pick-key', key: e.key });
});
$('choices').addEventListener('keydown', onChoicesKey);
window.addEventListener('resize', () => $('choices').hidePopover());
$('undo').addEventListener('click', async () => {
  site = history.pop();
  await store.saveSite(place.host, site);
  edit = site.edits.find((e) => e.id === edit?.id) || null;
  renderSite();
  renderEditor();
});
$('selector').addEventListener('change', () => useSelector($('selector').value.trim()));
$('use-single').addEventListener('click', () => useSelector(picked.single));
$('use-similar').addEventListener('click', () => useSelector(picked.similar));
$('use-parent').addEventListener('click', async () => {
  const { frameId } = picked;
  const found = await send({ type: 'pick-parent' }, { frameId });
  if (found === false && frameId) send({ type: 'pick-frame', frameId });
});
$('path').addEventListener('change', () => changeEdit((e) => { e.path = $('path').value.trim(); }));
$('this-path').addEventListener('click', () => changeEdit((e) => { e.path = place.path; }).then(renderEditor));
$('css').addEventListener('change', () => changeEdit((e) => { e.css = $('css').value; }));
$('roles').append(...Object.entries(ROLES).map(([name, props]) => {
  const button = element('button', { textContent: name });
  button.addEventListener('click', () => changeEdit((e) => Object.assign(e.props, props)).then(renderProps));
  return button;
}));

// Every change is already stored when its field loses focus, so only invalid input can hold this up.
$('done').addEventListener('click', () => {
  const invalid = $('editor').querySelector('.invalid');
  if (invalid) {
    $('status').textContent = 'One value is not valid and was not saved.';
    invalid.focus();
    return;
  }
  $('status').textContent = '';
  edit = null;
  picked = null;
  renderEditor();
  renderSite();
  $('pick').focus();
});

$('export').addEventListener('click', () => {
  const data = JSON.stringify({ host: place.host, mode: site.mode, edits: site.edits }, null, 2);
  download(data, `dark-mode-${place.host}.json`);
});
$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async () => {
  const [file] = $('import-file').files;
  $('import-file').value = '';
  if (!file) return;
  try {
    const edits = rules.sanitizeEdits(JSON.parse(await file.text()).edits);
    await save(() => { site.edits.push(...edits); });
    $('status').textContent = `Imported ${edits.length} edits.`;
  } catch (error) {
    $('status').textContent = `Import failed: ${error.message}`;
  }
});

browser.tabs.onActivated.addListener(() => loadTab());
browser.tabs.onUpdated.addListener((id, { url }) => { if (url && id === tab?.id) loadTab(); }, { properties: ['url'] });
browser.windows.onFocusChanged.addListener(() => loadTab());

(async () => {
  palettes = await store.getPalettes();
  paletteName = await store.getPaletteName();
  renderPalette();
  await loadTab(true);
})();
