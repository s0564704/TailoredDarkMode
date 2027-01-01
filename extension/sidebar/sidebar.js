const { presets, border, size, rules, store, paletteFile, history } = TDM;
const $ = (id) => document.getElementById(id);

const MAIN_COLORS = { 'background-color': 'Background', color: 'Text', 'border-color': 'Border' };
const MORE_COLORS = { 'outline-color': 'Outline', fill: 'Icon fill', stroke: 'Icon stroke' };
const BORDER_SIDES = { all: 'All sides', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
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

const HINTS = {
  same: 'There is a wrapper of the same size around this.',
  background: 'The background belongs to the element around this.',
  border: 'The border belongs to the element around this.',
  shadow: 'The shadow belongs to the element around this.',
  frame: 'This is inside an embedded frame.',
  sticky: 'The element around this is the sticky one.',
  limit: 'The element around this limits its size.',
};

// Opened as a normal tab with ?tab=<id>, the editor works on that tab.
const fixedTab = Number(new URLSearchParams(location.search).get('tab')) || null;

let tab = null;
let place = null; // { host, path }
let site = null;
let palettes = {};
let paletteName = TDM.DEFAULT_PALETTE;
let edit = null;
let picked = null; // { single, similar, computed, hint, frameId }
let carried = null; // edit whose changes move to the next selected element
let trail = []; // frame ids of the elements picked before
let picking = false;
let steps = null; // history of this site, see lib/history.js
let loads = 0;

const hasChanges = (e) => Object.keys(e.props).length > 0 || !!e.css.trim();
const isSaved = () => site.edits.some((e) => e.id === edit?.id);
const send = (message, options) => browser.tabs.sendMessage(tab.id, message, options).catch(() => undefined);

async function save(change, label) {
  const before = structuredClone(site);
  change();
  // Changes to an element without any values yet are not part of the site, so there is nothing to undo.
  if (JSON.stringify(before) !== JSON.stringify(site)) {
    steps = history.push(steps, site, label ? { label, detail: edit?.selector } : history.name(before, site));
  }
  await Promise.all([store.saveSite(place.host, site), store.saveHistory(place.host, steps)]);
  renderSite();
}

function changeEdit(change) {
  return save(() => {
    change(edit);
    if (!isSaved() && hasChanges(edit)) site.edits.push(edit);
  });
}

function setProp(prop, value) {
  const [, part] = /^border-(color|width|style)$/.exec(prop) || [];
  return changeEdit((e) => {
    if (size.AXES.includes(prop)) e.props = size.clear(e.props, prop);
    if (part) e.props = border.set(e.props, part, value, picked?.computed);
    else if (value) e.props[prop] = value;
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
  const drawn = prop === 'border-color' && border.sides(edit.props).length;
  const select = colorDropdown(label, [
    drawn ? { value: '', text: 'default', color: slotColor('@border') } : { value: '', text: 'unchanged', color: picked?.computed[prop] },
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

function borderSides() {
  const on = border.sides(edit.props);
  const group = element('div', { className: 'sides' }, ...Object.entries(BORDER_SIDES).map(([side, label]) => {
    const button = element('button', { title: label }, icon(`border-${side}`));
    button.dataset.side = side;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', side === 'all' ? on.length === 4 : on.includes(side));
    button.addEventListener('click', async () => {
      await changeEdit((e) => { e.props = border.toggle(e.props, side); });
      renderProps();
      document.querySelector(`.sides [data-side="${side}"]`)?.focus();
    });
    return button;
  }));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Border sides');
  return group;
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

const slotColor = (value) => palettes[paletteName].colors[value?.slice(1)] || '';

function tile(id, preset, pressed, picture, change = (props) => presets.toggle(props, preset, picked?.computed)) {
  const button = element('button', { title: preset.hint || '' }, picture, element('span', { textContent: preset.label }));
  button.dataset.preset = id;
  button.setAttribute('aria-pressed', pressed);
  button.addEventListener('click', async () => {
    const group = button.parentElement.id;
    await changeEdit((e) => { e.props = change(e.props); });
    renderProps();
    $(group).querySelector(`[data-preset="${id}"]`)?.focus();
  });
  return button;
}

function styleSample({ props }) {
  const sample = element('span', { className: 'sample', textContent: 'Aa' });
  sample.style.backgroundColor = slotColor(props['background-color']);
  sample.style.color = slotColor(props.color);
  sample.style.borderColor = slotColor(props['border-color']) || 'transparent';
  return sample;
}

const measured = (axis) => (picked ? `${Math.round(picked.box[axis])}px` : '');

function sizeField(axis) {
  const input = element('input', { type: 'text', id: `size-${axis}`, spellcheck: false, autocomplete: 'off', title: 'px, %, vh, vw, rem or em. Empty = unchanged' });
  const apply = (value) => changeEdit((e) => { e.props = size.setMin(e.props, axis, value); }).then(renderProps);
  const stepBy = (direction) => {
    const from = size.parse(input.value) || size.parse(size.minimum(edit.props, axis)) || measured(axis) || '100px';
    return apply(size.step(from, direction));
  };
  const stepButton = (text, name, direction) => {
    const button = element('button', { textContent: text, title: `${name} ${axis}` });
    button.setAttribute('aria-label', button.title);
    button.addEventListener('click', () => stepBy(direction));
    return button;
  };
  input.addEventListener('change', () => {
    const value = size.parse(input.value);
    input.classList.toggle('invalid', value === null);
    if (value !== null) apply(value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    stepBy(e.key === 'ArrowUp' ? 1 : -1);
  });
  return element('div', {},
    element('label', { htmlFor: input.id, textContent: axis === 'width' ? 'Width' : 'Height' }),
    element('div', { className: 'stepper' }, stepButton('−', 'Decrease', -1), input, stepButton('+', 'Increase', 1)));
}

function renderSize() {
  for (const axis of size.AXES) {
    const input = $(`size-${axis}`);
    input.value = size.minimum(edit.props, axis);
    input.placeholder = measured(axis) || 'unchanged';
    input.classList.remove('invalid');
  }
}

function renderTiles() {
  const actions = presets.active(edit.props, presets.ACTIONS);
  const styles = presets.active(edit.props, presets.STYLES);
  const fills = size.AXES.map((axis) => {
    const fill = size.FILLS[axis];
    return tile(fill.id, fill, size.isFull(edit.props, axis), icon(fill.id),
      (props) => size.toggleFull(props, axis, axis === 'width' || picked?.box.canFillHeight));
  });
  const tiles = Object.entries(presets.ACTIONS).map(([id, p]) => tile(id, p, actions.includes(id), icon(id)));
  tiles.splice(-2, 0, ...fills);
  $('actions').replaceChildren(...tiles);
  $('roles').replaceChildren(...Object.entries(presets.STYLES).map(([id, p]) => tile(id, p, styles.includes(id), styleSample(p))));
}

function renderBadges() {
  const badge = (id, text) => { $(id).querySelector('.badge').textContent = text || ''; };
  const count = (group) => Object.keys(edit.props).filter((prop) => prop in group).length;
  badge('more-colors', count(MORE_COLORS));
  badge('layout-box', count(LAYOUT_PROPS));
  badge('css-box', edit.css.trim() && 'set');
  badge('scope-box', edit.path && 'one path');
}

function renderProps() {
  if (!edit) return;
  const focused = document.activeElement?.closest('.prop')?.dataset.prop;
  $('colors').replaceChildren(...Object.entries(MAIN_COLORS).map(colorRow), borderSides());
  $('colors-more').replaceChildren(...Object.entries(MORE_COLORS).map(colorRow));
  $('layout').replaceChildren(...Object.entries(LAYOUT_PROPS).map(layoutRow));
  renderTiles();
  renderSize();
  renderBadges();
  $('delete').disabled = !isSaved();
  $('move-up').hidden = !picked || !hasChanges(edit);
  if (focused) document.querySelector(`.prop[data-prop="${focused}"] :is(.choice, select, input)`)?.focus();
}

async function renderCount() {
  const selector = edit?.selector;
  if (!selector) return;
  const { inside } = edit;
  const count = (text) => send({ type: 'count', selector: text }, { frameId: picked?.frameId ?? 0 });
  const [n, within] = await Promise.all([count(selector), inside && count(`:where(${selector})${rules.INSIDE[inside]}`)]);
  if (edit?.selector !== selector || edit.inside !== inside) return;
  $('count').textContent = n === undefined ? '' : n < 0 ? 'Not a valid selector'
    : `${n} ${n === 1 ? 'match' : 'matches'} on this page${within > 0 ? `, plus ${within} inside` : ''}`;
  $('selector').classList.toggle('invalid', n < 0);
}

function renderHint() {
  const reason = picked?.hint;
  $('hint').hidden = !reason && !(picked && trail.length);
  $('use-hint').hidden = !reason;
  $('back').hidden = !trail.length;
  $('hint-text').textContent = HINTS[reason] || 'This is an element around the one picked before.';
}

function renderEditor() {
  $('editor').hidden = !edit;
  $('home').hidden = !!edit;
  if (!edit) return;
  $('target').textContent = $('target').title = edit.selector;
  $('reach').hidden = !picked;
  renderHint();
  $('use-single').setAttribute('aria-pressed', edit.selector === picked?.single);
  $('use-similar').setAttribute('aria-pressed', edit.selector === picked?.similar);
  for (const button of $('inside').children) button.setAttribute('aria-pressed', button.dataset.inside === (edit.inside || ''));
  $('selector').value = edit.selector;
  $('path').value = edit.path;
  $('css').value = edit.css;
  renderProps();
  renderCount();
}

function deleteEdit(e) {
  return save(() => {
    site.edits = site.edits.filter((x) => x.id !== e.id);
    if (edit?.id === e.id) edit = null;
  }).then(renderEditor);
}

function editRow(e) {
  const summary = presets.describe(e).join(', ') || 'no changes';
  const toggle = element('input', { type: 'checkbox', className: 'switch', checked: e.enabled, title: 'On or off' });
  toggle.setAttribute('aria-label', `${summary}: ${e.selector}`);
  toggle.addEventListener('change', () => save(() => { e.enabled = toggle.checked; }));
  const open = element('button', { className: 'open', title: `${e.selector}${e.path ? `  on ${e.path}` : ''}` },
    element('strong', { textContent: summary }), element('code', { textContent: e.selector }));
  open.addEventListener('click', () => {
    edit = e;
    picked = null;
    renderEditor();
    trail = [];
    send({ type: 'reopen', selector: e.selector });
  });
  const remove = element('button', { className: 'delete', title: 'Delete this edit' }, icon('remove'));
  remove.setAttribute('aria-label', `Delete edit: ${summary}`);
  remove.addEventListener('click', () => deleteEdit(e));
  return element('li', { className: e.enabled ? '' : 'off' }, open, toggle, remove);
}

function renderSite() {
  $('host').textContent = place?.host || 'This page cannot be edited';
  for (const el of document.querySelectorAll('[name="mode"], #dim-media, #pick, #export, #import')) el.disabled = !place;
  for (const radio of document.querySelectorAll('[name="mode"]')) radio.checked = radio.value === site?.mode;
  $('dim-media').checked = !!site?.dimMedia;
  renderOwnDark();
  $('undo').disabled = !steps?.index;
  $('redo').disabled = !steps || steps.index === steps.entries.length - 1;
  renderHistory();
  $('edits').replaceChildren(...(site?.edits || []).map(editRow));
  $('empty').hidden = !site || site.edits.length > 0;
}

function renderHistory() {
  const hadFocus = $('history').contains(document.activeElement);
  $('show-history').disabled = !steps;
  $('history').replaceChildren(...(steps?.entries || []).map(({ label, detail }, i) => {
    const button = element('button', { title: [label, detail].filter(Boolean).join('  ') },
      element('span', { textContent: label }), element('code', { textContent: detail || '' }));
    if (i === steps.index) button.setAttribute('aria-current', 'step');
    button.classList.toggle('undone', i > steps.index);
    button.addEventListener('click', () => travel(i));
    return element('li', {}, button);
  }).reverse());
  if (hadFocus) $('history').querySelector('[aria-current]')?.focus();
}

async function renderOwnDark() {
  const isDark = place && site?.mode === 'auto' && await send({ type: 'is-dark' }, { frameId: 0 });
  $('own-dark').hidden = !isDark || site?.mode !== 'auto';
}

const swatch = (value) => {
  const i = element('i');
  i.style.background = value;
  return i;
};

function paletteOption([id, { name, colors }]) {
  const radio = element('input', { type: 'radio', name: 'palette', value: id, checked: id === paletteName });
  radio.addEventListener('change', () => choosePalette(id));
  const strip = ['bg', 'surface', 'text', 'accent', 'danger', 'warning', 'success'].map((slot) => swatch(colors[slot]));
  return element('label', {}, radio, element('span', { textContent: name }), element('span', { className: 'strip' }, ...strip));
}

function renderPalette() {
  const { name, colors, builtIn, author } = palettes[paletteName];
  for (const [slot, value] of Object.entries(colors)) document.documentElement.style.setProperty(`--tdm-${slot}`, value);
  const hadFocus = $('palettes').contains(document.activeElement);
  $('palettes').replaceChildren(...Object.entries(palettes).map(paletteOption));
  if (hadFocus) $('palettes').querySelector(':checked').focus();
  $('palette-name').textContent = name;
  $('swatches').replaceChildren(...['surface', 'text', 'accent', 'danger', 'warning', 'success', 'purple'].map((slot) => swatch(colors[slot])));
  $('credit-onedark').hidden = !builtIn;
  $('credit-imported').hidden = builtIn;
  $('credit-imported').textContent = author ? `Imported palette by ${author}` : 'Imported palette';
  $('palette-delete').hidden = builtIn;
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
  if (sameSite && !force) {
    renderOwnDark();
    return;
  }
  const load = ++loads;
  const host = place?.host;
  const [nextSite, saved] = place ? await Promise.all([store.getSite(host), store.getHistory(host)]) : [null];
  if (load !== loads) return; // Another tab was chosen in the meantime.
  site = nextSite;
  steps = site && history.restore(saved, site);
  edit = null;
  picked = null;
  renderSite();
  renderEditor();
}

function setPicking(on) {
  picking = on;
  send({ type: on ? 'pick' : 'pick-stop' });
  $('pick').classList.toggle('picking', on);
  $('pick-label').textContent = on ? 'Cancel picking' : 'Pick element';
  $('status').textContent = on ? 'Click an element. ↑ ↓ for parent or child, Esc to cancel.' : '';
}

function onPicked(info, frameId) {
  if (info.reopened) {
    // Every frame looks for the edit, the first one that has it answers.
    if (picked || edit?.selector !== info.reopened) return;
    picked = { ...info, frameId, computed: border.original(info.computed, edit.props) };
    renderEditor();
    return;
  }
  setPicking(false);
  if (!info.jumped) trail = [];
  picked = { ...info, frameId };
  edit = site.edits.find((e) => e.selector === info.single)
    || site.edits.find((e) => e.selector === info.similar)
    || { id: crypto.randomUUID(), selector: /[.[#]/.test(info.similar) && !info.single.startsWith(info.similar) ? info.similar : info.single, path: '', enabled: true, props: {}, css: '' };
  picked.computed = border.original(picked.computed, edit.props);
  if (carried && info.jumped) dropCarried();
  carried = null;
  renderEditor();
  renderSite();
}

function dropCarried() {
  const from = carried;
  const target = edit;
  edit = presets.merge(target, from);
  save(() => {
    site.edits = [...site.edits.filter((e) => e.id !== from.id && e.id !== target.id), edit];
  }, 'Moved to parent');
  $('status').textContent = 'Changes moved to the element around it.';
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'site-changed' && message.host === place?.host) adoptChange();
  if (!place || sender.tab?.id !== tab?.id) return;
  if (message.type === 'picked') onPicked(message.info, sender.frameId);
  if (message.type === 'pick-cancelled') setPicking(false);
  if (message.type === 'judged') renderOwnDark();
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
$('dim-media').addEventListener('change', () => save(() => {
  if ($('dim-media').checked) site.dimMedia = true;
  else delete site.dimMedia;
}));
$('pick').addEventListener('click', () => setPicking(!picking));
document.addEventListener('keydown', (e) => {
  if (!picking || !['Escape', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return;
  e.preventDefault();
  if (e.key === 'Escape') setPicking(false);
  else send({ type: 'pick-key', key: e.key });
});
$('sizes').append(...size.AXES.map(sizeField));
$('choices').addEventListener('keydown', onChoicesKey);
window.addEventListener('resize', () => $('choices').hidePopover());
// The shortcut works without the sidebar, so an open one has to catch up.
async function adoptChange() {
  const { host } = place;
  const next = await store.getSite(host);
  if (host !== place?.host) return;
  site = next;
  steps = history.restore(steps, site);
  edit = site.edits.find((e) => e.id === edit?.id) || (picked && edit);
  renderSite();
  await store.saveHistory(host, steps);
}

async function travel(index) {
  steps = history.go(steps, index);
  site = history.current(steps);
  const draft = picked && edit && { ...edit, props: {}, css: '' };
  edit = site.edits.find((e) => e.id === edit?.id) || draft;
  renderSite();
  renderEditor();
  await Promise.all([store.saveSite(place.host, site), store.saveHistory(place.host, steps)]);
}
$('undo').addEventListener('click', () => travel(steps.index - 1));
$('redo').addEventListener('click', () => travel(steps.index + 1));
$('show-history').addEventListener('click', () => {
  const show = $('history').hidden;
  $('history').hidden = !show;
  $('show-history').setAttribute('aria-expanded', show);
});
$('selector').addEventListener('change', () => useSelector($('selector').value.trim()));
$('use-single').addEventListener('click', () => useSelector(picked.single));
$('use-similar').addEventListener('click', () => useSelector(picked.similar));
async function selectParent() {
  const { frameId } = picked;
  trail.push(frameId);
  const found = await send({ type: 'pick-parent' }, { frameId });
  if (found === false && frameId) send({ type: 'pick-frame', frameId });
  else if (!found) {
    carried = null;
    $('status').textContent = 'There is no element around this one.';
  }
}
$('use-parent').addEventListener('click', () => {
  carried = null;
  selectParent();
});
$('move-up').addEventListener('click', () => {
  carried = edit;
  selectParent();
});
$('inside').addEventListener('click', ({ target }) => {
  const { inside } = target.dataset;
  if (inside === undefined) return;
  changeEdit((e) => {
    if (inside) e.inside = inside;
    else delete e.inside;
  }).then(renderEditor);
});
$('use-hint').addEventListener('click', () => {
  const { frameId, hint } = picked;
  trail.push(frameId);
  send({ type: 'pick-hint' }, { frameId });
  if (hint === 'frame') send({ type: 'pick-frame', frameId });
});
$('back').addEventListener('click', () => send({ type: 'pick-back' }, { frameId: trail.pop() }));
for (const [type, on] of [['mouseenter', true], ['focus', true], ['mouseleave', false], ['blur', false]]) {
  $('use-hint').addEventListener(type, () => {
    if (!picked) return;
    const { frameId, hint } = picked;
    if (hint === 'frame') send({ type: 'outline-frame', frameId, on });
    else send({ type: 'outline-hint', on }, { frameId });
  });
}
$('path').addEventListener('change', () => changeEdit((e) => { e.path = $('path').value.trim(); }).then(renderBadges));
$('this-path').addEventListener('click', () => changeEdit((e) => { e.path = place.path; }).then(renderEditor));
$('css').addEventListener('change', () => changeEdit((e) => { e.css = $('css').value; }).then(renderProps));
$('delete').addEventListener('click', () => deleteEdit(edit));

// Every change is already stored when its field loses focus, so only invalid input can hold this up.
$('done').addEventListener('click', () => {
  const invalid = $('editor').querySelector('.invalid');
  if (invalid) {
    $('status').textContent = 'One value is not valid and was not saved.';
    const box = invalid.closest('details');
    if (box) box.open = true;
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
