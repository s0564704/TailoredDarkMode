const { presets, border, size, rules, store, paletteFile, history } = TDM;
const $ = (id) => document.getElementById(id);

const MAIN_COLORS = { 'background-color': 'Background', color: 'Text', 'border-color': 'Border' };
const MORE_COLORS = { 'outline-color': 'Outline', fill: 'Icon fill', stroke: 'Icon stroke' };
const BORDER_SIDES = { all: 'All sides', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
const CORNERS = { square: ['Square', '0'], slight: ['Slightly rounded', '6px'], round: ['Rounded', '12px'], pill: ['Pill or circle', '999px'] };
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
  'border-width': null, 'border-style': ['none', 'solid', 'dashed', 'dotted'],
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
let opened = []; // edits of the site when the editor was opened, for Cancel
let carried = null; // edit whose changes move to the next selected element
let trail = []; // frame ids of the elements picked before
let picking = false;
let nextPreview = 0;
let typing = null; // { steps, apply, hint } while custom CSS is typed: history before it, and its timers
let accepted = null; // the picked element whose frame was taken away
let peeking = false; // the mouse came back to the button, which shows the frame again
let marked = null; // { picked, port }, the port keeps the frame around the element on the page
let steps = null; // history of this site, see lib/history.js
let loads = 0;

const hasChanges = (e) => Object.keys(e.props).length > 0 || !!e.css.trim();
const isSaved = () => site.edits.some((e) => e.id === edit?.id);
const send = (message, options) => browser.tabs.sendMessage(tab.id, message, options).catch(() => undefined);

async function save(change, label, before = structuredClone(site)) {
  change();
  // Changes to an element without any values yet are not part of the site, so there is nothing to undo.
  if (JSON.stringify(before) !== JSON.stringify(site)) {
    steps = history.push(steps, site, label ? { label, detail: edit?.selector } : history.name(before, site));
  }
  await Promise.all([store.saveSite(place.host, site), store.saveHistory(place.host, steps)]);
  renderSite();
}

function changeEdit(change, before) {
  return save(() => {
    change(edit);
    if (!isSaved() && hasChanges(edit)) site.edits.push(edit);
  }, '', before);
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

function iconGroup(name, key, items) {
  const group = element('div', { className: 'sides' }, ...items.map(({ id, label, icon: image, pressed, onClick }) => {
    const button = element('button', { title: label }, icon(image));
    button.dataset[key] = id;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', pressed);
    button.addEventListener('click', async () => {
      await onClick();
      renderProps();
      document.querySelector(`.sides [data-${key}="${id}"]`)?.focus();
    });
    return button;
  }));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', name);
  return group;
}

function borderSides() {
  const on = border.sides(edit.props);
  return iconGroup('Border sides', 'side', Object.entries(BORDER_SIDES).map(([side, label]) => ({
    id: side,
    label,
    icon: `border-${side}`,
    pressed: side === 'all' ? on.length === 4 : on.includes(side),
    onClick: () => changeEdit((e) => { e.props = border.toggle(e.props, side); }),
  })));
}

function cornerShapes() {
  return iconGroup('Corner shapes', 'corner', Object.entries(CORNERS).map(([id, [label, radius]]) => {
    const pressed = edit.props['border-radius'] === radius;
    return { id, label, icon: `corner-${id}`, pressed, onClick: () => setProp('border-radius', pressed ? '' : radius) };
  }));
}

function layoutRow([prop, choices, label = prop]) {
  const value = edit.props[prop] || '';
  const computed = picked?.computed[prop] || '';
  let input;
  if (choices) {
    input = element('select', {}, ...options([['', computed ? `unchanged (${computed})` : 'unchanged'], ...choices.map((c) => [c, c])], value));
  } else {
    input = element('input', { type: 'text', value, placeholder: computed, spellcheck: false });
  }
  input.setAttribute('aria-label', label);
  input.addEventListener('change', () => {
    let next = input.value.trim();
    if (LENGTHS.includes(prop)) next = next.replace(/(^|\s)(-?\d*\.?\d+)(?=\s|$)/g, (all, gap, n) => `${gap}${n}${n === '0' ? '' : 'px'}`);
    const ok = !next || CSS.supports(prop, next.replace(/@[a-z-]+/g, 'red'));
    input.classList.toggle('invalid', !ok);
    if (ok) setProp(prop, next).then(renderProps);
  });
  return propRow(prop, label, [input]);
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

const probe = document.createElement('i').style;
function longhands(prop) {
  probe.cssText = '';
  probe.setProperty(prop, 'initial');
  return [...probe];
}

const cssHints = () => TDM.cssHints.check(edit, {
  supports: (prop, value) => CSS.supports(prop, value),
  longhands,
  slots: Object.keys(palettes[paletteName].colors),
  labels: { ...MAIN_COLORS, ...MORE_COLORS, 'border-radius': 'Corners' },
});

function renderCssHints() {
  const { errors, notes } = cssHints();
  if (edit.cssOff) notes.length = 0; // It overwrites nothing while it is off the page.
  $('css-hints').replaceChildren(
    ...errors.map((textContent) => element('li', { className: 'error', textContent })),
    ...notes.map((textContent) => element('li', { textContent })),
  );
}

// Everything typed in one go is one step in the history, which grows with the text.
function saveCss() {
  clearTimeout(typing?.apply);
  if (!edit || edit.css === $('css').value) return Promise.resolve();
  if (typing) steps = typing.steps;
  const before = typing ? history.current(typing.steps) : undefined;
  return changeEdit((e) => {
    e.css = $('css').value;
    delete e.cssOff;
  }, before);
}

function renderCssButtons() {
  const filled = !!$('css').value.trim();
  const off = filled && !!edit.cssOff && $('css').value === edit.css; // Typing puts it back on the page.
  $('css-toggle').textContent = off ? 'Apply' : 'Remove';
  $('css-toggle').title = off ? 'Put the custom CSS back on the page' : 'Take the custom CSS off the page, the text stays here';
  $('css-toggle').classList.toggle('off', off);
  for (const id of ['css-toggle', 'css-clear']) $(id).disabled = !filled;
}

function commitCss() {
  const saved = saveCss();
  stopTyping();
  return saved.then(renderProps);
}

function onCssInput() {
  typing ||= { steps };
  renderCssButtons();
  clearTimeout(typing.apply);
  clearTimeout(typing.hint);
  typing.apply = setTimeout(() => saveCss().then(renderProps), 200);
  typing.hint = setTimeout(renderCssHints, 800); // Half a word is not an error yet.
}

function stopTyping() {
  clearTimeout(typing?.apply);
  clearTimeout(typing?.hint);
  typing = null;
}

function renderBadges() {
  const badge = (id, text) => { $(id).querySelector('.badge').textContent = text || ''; };
  const count = (group) => Object.keys(edit.props).filter((prop) => prop in group).length;
  badge('more-colors', count(MORE_COLORS));
  badge('layout-box', count(LAYOUT_PROPS));
  const { errors } = cssHints();
  badge('css-box', !typing && errors.length ? `${errors.length} ${errors.length === 1 ? 'error' : 'errors'}` : edit.css.trim() && (edit.cssOff ? 'off' : 'set'));
  badge('scope-box', edit.path && 'one path');
}

function renderProps() {
  if (!edit) return;
  const focused = document.activeElement?.closest('.prop')?.dataset.prop;
  $('colors').replaceChildren(...Object.entries(MAIN_COLORS).map(colorRow), borderSides(), layoutRow(['border-radius', null, 'Corners']), cornerShapes());
  $('colors-more').replaceChildren(...Object.entries(MORE_COLORS).map(colorRow));
  $('layout').replaceChildren(...Object.entries(LAYOUT_PROPS).map(layoutRow));
  renderTiles();
  renderSize();
  renderBadges();
  renderCssButtons();
  if (!typing) renderCssHints();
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
  $('hint').hidden = !reason;
  $('hint-text').textContent = HINTS[reason] || '';
  $('back').disabled = !trail.length;
  for (const id of ['use-parent', 'move-up']) $(id).disabled = !!picked?.atPageTop;
}

function markSelected() {
  const selected = edit && !picking ? picked : null;
  const open = !!selected && selected !== accepted;
  const target = open || peeking ? selected : null;
  const [name, label] = picking ? ['pick', 'Cancel picking'] : open ? ['accept', 'Accept element'] : ['pick', 'Pick element'];
  $('pick').classList.toggle('picking', picking);
  $('pick').classList.toggle('accept', open);
  $('pick').title = open ? 'Take the frame off the page and keep editing' : '';
  $('pick').querySelector('.icon').replaceWith(icon(name));
  $('pick-label').textContent = label;
  if ((marked?.picked ?? null) === target) return;
  marked?.port.disconnect();
  marked = target && { picked: target, port: browser.tabs.connect(tab.id, { name: 'selected', frameId: target.frameId }) };
}

function renderEditor() {
  stopTyping();
  markSelected();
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
    opened = structuredClone(site.edits);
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
  if (!sameSite && typing) commitCss(); // Still belongs to the old page.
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

// A new page knows nothing about the picked element, so it is looked up again.
function onPageLoad(status) {
  if (!edit || picking) return;
  if (status === 'complete' && !picked) send({ type: 'reopen', selector: edit.selector });
  if (status !== 'loading') return;
  if (typing) commitCss();
  picked = null;
  trail = [];
  renderEditor();
}

function setPicking(on) {
  picking = on;
  markSelected();
  send({ type: on ? 'pick' : 'pick-stop' });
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
  if (!info.jumped) {
    trail = [];
    opened = structuredClone(site.edits);
  }
  picked = { ...info, frameId };
  edit = site.edits.find((e) => e.selector === info.single)
    || site.edits.find((e) => e.selector === info.similar)
    || { id: crypto.randomUUID(), selector: /[.[#]/.test(info.similar) && !info.single.startsWith(info.similar) ? info.similar : info.single, path: '', enabled: true, props: {}, css: '' };
  picked.computed = border.original(picked.computed, edit.props);
  if (carried && info.jumped) dropCarried();
  carried = null;
  renderEditor();
  renderSite();
  if (info.jumped) previewNext();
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
$('pick').addEventListener('click', () => {
  if (!$('pick').matches('.accept')) return setPicking(!picking);
  accepted = picked;
  peeking = false;
  markSelected();
});
for (const [type, on] of [['mouseenter', true], ['mouseleave', false]]) {
  $('pick').addEventListener(type, () => {
    peeking = on;
    markSelected();
  });
}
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
  if (typing) typing.steps = steps;
  edit = site.edits.find((e) => e.id === edit?.id) || (picked && edit);
  renderSite();
  await store.saveHistory(host, steps);
}

async function travel(index) {
  steps = history.go(steps, index);
  site = history.current(steps);
  const draft = picked && edit && { ...edit, props: {}, css: '', cssOff: undefined };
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
    trail.pop();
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
$('back').addEventListener('click', () => {
  const frameId = trail.pop();
  $('back').disabled = !trail.length;
  send({ type: 'pick-back' }, { frameId });
});
const PREVIEWS = {
  'use-hint': () => (picked.hint === 'frame' ? { type: 'outline-frame', frameId: picked.frameId } : { type: 'outline', target: 'hint' }),
  'use-parent': () => (picked.atFrameTop ? { type: 'outline-frame', frameId: picked.frameId } : { type: 'outline', target: 'parent' }),
  back: () => ({ type: 'outline', target: 'back' }),
};
let hidePreview = () => {};

function showPreview(id) {
  hidePreview();
  if (!picked || $(id).disabled) return;
  const message = PREVIEWS[id]();
  const options = message.type === 'outline' ? { frameId: id === 'back' ? trail.at(-1) : picked.frameId } : undefined;
  send({ ...message, on: true }, options);
  hidePreview = () => {
    send({ ...message, on: false }, options);
    hidePreview = () => {};
  };
}

// The mouse stays on the button after a click, so the next element shows up once the new one has flashed.
function previewNext() {
  clearTimeout(nextPreview);
  nextPreview = setTimeout(() => {
    const id = ['use-parent', 'back'].find((button) => $(button).matches(':hover'));
    if (id) showPreview(id);
  }, 1200);
}

for (const id of Object.keys(PREVIEWS)) {
  for (const type of ['mouseenter', 'focus']) $(id).addEventListener(type, () => showPreview(id));
  for (const type of ['mouseleave', 'blur']) $(id).addEventListener(type, () => hidePreview());
}
$('path').addEventListener('change', () => changeEdit((e) => { e.path = $('path').value.trim(); }).then(renderBadges));
$('this-path').addEventListener('click', () => changeEdit((e) => { e.path = place.path; }).then(renderEditor));
$('css').addEventListener('input', onCssInput);
$('css').addEventListener('change', commitCss);
$('css').addEventListener('blur', () => typing && commitCss()); // Text that was typed and taken back causes no change event.
$('css-toggle').addEventListener('click', async () => {
  await commitCss();
  await changeEdit((e) => {
    if (e.cssOff) delete e.cssOff;
    else e.cssOff = true;
  });
  renderProps();
});
$('css-clear').addEventListener('click', async () => {
  await commitCss();
  $('css').value = '';
  await commitCss();
  $('css').focus();
});
$('delete').addEventListener('click', () => deleteEdit(edit));

function closeEditor() {
  $('status').textContent = '';
  edit = null;
  picked = null;
  carried = null;
  renderEditor();
  renderSite();
  $('pick').focus();
}

$('cancel').addEventListener('click', () => {
  save(() => { site.edits = structuredClone(opened); }, 'Changes discarded');
  closeEditor();
});

// Every change is already stored when its field loses focus, so only invalid input can hold this up.
$('done').addEventListener('click', () => {
  const invalid = $('editor').querySelector('.invalid');
  if (!invalid) return closeEditor();
  $('status').textContent = 'One value is not valid and was not saved.';
  const box = invalid.closest('details');
  if (box) box.open = true;
  invalid.focus();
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
browser.tabs.onUpdated.addListener((id, { url, status }) => {
  if (id !== tab?.id) return;
  if (url) loadTab();
  if (status) onPageLoad(status);
}, { properties: ['url', 'status'] });
browser.windows.onFocusChanged.addListener(() => loadTab());

(async () => {
  palettes = await store.getPalettes();
  paletteName = await store.getPaletteName();
  renderPalette();
  await loadTab(true);
})();
