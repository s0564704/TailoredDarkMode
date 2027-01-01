const { presets, border, float, size, rules, store, paletteFile, history, copy } = TDM;
const $ = (id) => document.getElementById(id);

const MAIN_COLORS = { 'background-color': 'Background', color: 'Text', 'border-color': 'Border' };
const MORE_COLORS = { 'outline-color': 'Outline', fill: 'Icon fill', stroke: 'Icon stroke' };
const BORDER_SIDES = { all: 'All sides', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' };
const CORNERS = { square: ['Square', '0'], slight: ['Slightly rounded', '6px'], round: ['Rounded', '12px'], pill: ['Pill or circle', '999px'] };
const POSITIONS = [['static', 'normal'], ['relative', 'relative'], ['absolute', 'absolute'], ['fixed', 'fixed, stays in the window'], ['sticky', 'sticky, stays at the top']];
const RATIOS = { '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 3 / 2, '1:1': 1, '9:16': 9 / 16, '21:9': 21 / 9 };
const TILES = { actions: 'actions', styles: 'roles' };
const LENGTHS = [
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'padding', 'margin',
  'font-size', 'border-width', 'border-radius', 'top', 'right', 'bottom', 'left',
];
const LAYOUT_PROPS = {
  display: ['none', 'block', 'inline-block', 'inline', 'flex', 'inline-flex', 'grid', 'contents'],
  position: POSITIONS,
  top: null, right: null, bottom: null, left: null,
  'z-index': null,
  'min-width': null, 'min-height': null, 'max-width': null, 'max-height': null,
  padding: null, margin: null, 'font-size': null,
  'border-width': null, 'border-style': ['none', 'solid', 'dashed', 'dotted'],
  'box-shadow': null,
  overflow: ['visible', 'hidden', 'auto', 'scroll', 'clip'],
  opacity: null,
  visibility: ['visible', 'hidden'],
};

// Only for actions and styles, an element has its tiles for these.
const EFFECTS = [
  ['filter', [['invert(1) hue-rotate(180deg)', 'invert'], ['grayscale(1)', 'gray'], ['brightness(0.6)', 'darker'], ['blur(4px)', 'blurred']]],
  ['background-image', ['none'], 'bg image'],
];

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
let arranging = null; // 'actions' or 'styles' while a click on a tile edits it
let draft = null; // { kind, id, props } of the action or style in the form, id null = new
let popNext = null; // preset for the frame around the picked element, once that is selected
let typing = null; // { steps, apply, hint } while custom CSS is typed: history before it, and its timers
let accepted = null; // the picked element whose frame was taken away
let peeking = false; // the mouse came back to the button, which shows the frame again
let marked = null; // { picked, port }, the port keeps the frame around the element on the page
let steps = null; // history of this site, see lib/history.js
let loads = 0;
let dragging = false; // in the small window of the sidebar
let redrawStage = null; // shows newly measured sizes in it
let measuring = [];
const locks = new Map(); // edit id -> { on, ratio } of elements that keep their aspect ratio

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

// Many small steps in a row, such as moving by pixels, are one step in the history.
let series = null; // { name, steps: before the first one, latest: after the last one, until }
function joinSeries(name) {
  const key = `${name} ${edit.id}`;
  const goesOn = series?.name === key && series.latest === steps && Date.now() < series.until;
  if (goesOn) steps = series.steps;
  else series = { name: key, steps };
  series.until = Date.now() + (dragging ? 60000 : 1000);
  return goesOn ? history.current(steps) : undefined;
}

const markSeries = () => { series.latest = steps; }; // Anything else in between ends it.

// What a row of controls changes: the picked element, or the action or style in the form.
const onElement = {
  rows: ':is(#place, #colors, #colors-more, #corners, #layout)',
  get props() { return edit.props; },
  get computed() { return picked?.computed; },
  change: (change, kind) => {
    const before = kind && joinSeries(kind);
    const saved = changeEdit((e) => { e.props = change(e.props); }, before);
    if (kind) markSeries();
    return saved.then(renderProps);
  },
};
const inDraft = {
  rows: '#preset-controls',
  get props() { return draft.props; },
  computed: undefined,
  async change(change) {
    draft.props = change({ ...draft.props });
    $('preset-css').value = presets.toCss(draft.props);
    showHints('preset-hints', [], []);
    renderDraft();
  },
};

function setProp(target, prop, value) {
  const [, part] = /^border-(color|width|style)$/.exec(prop) || [];
  return target.change((props) => {
    if (part) return border.set(props, part, value, target.computed);
    const { [prop]: old, ...next } = size.AXES.includes(prop) ? size.clear(props, prop) : props;
    return value ? { ...next, [prop]: value } : next;
  });
}

function renderRows(target, render) {
  const active = document.activeElement;
  const focused = active?.closest(`${target.rows} [data-prop]`)?.dataset.prop;
  const button = active?.dataset.step ? `[data-step="${active.dataset.step}"]` : ':is(.choice, select, input)';
  render();
  if (focused) document.querySelector(`${target.rows} [data-prop="${focused}"] ${button}`)?.focus();
}

const mainRows = (target) => [
  ...Object.entries(MAIN_COLORS).map((row) => colorRow(target, row)), borderSides(target),
];
const cornerRows = (target) => [layoutRow(target, ['border-radius', null, 'Radius']), cornerShapes(target)];

function element(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), tag === 'button' ? { type: 'button' } : {}, props);
  el.append(...children);
  return el;
}

const options = (values, selected) => values.map(([value, text]) =>
  element('option', { value, textContent: text, selected: value === selected }));

function propRow(target, prop, label, inputs) {
  const isSet = prop in target.props;
  const reset = element('button', { className: 'reset', textContent: '×', title: `Reset ${label}` });
  reset.addEventListener('click', () => setProp(target, prop, ''));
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

function colorRow(target, [prop, label]) {
  const value = target.props[prop] || '';
  const isCustom = value && !value.startsWith('@') && value !== 'transparent';
  const drawn = prop === 'border-color' && border.sides(target.props).length;
  const select = colorDropdown(label, [
    drawn ? { value: '', text: 'default', color: slotColor('@border') } : { value: '', text: 'unchanged', color: target.computed?.[prop] },
    ...Object.entries(palettes[paletteName].colors).map(([name, color]) => ({ value: `@${name}`, text: name, color })),
    { value: 'transparent', text: 'transparent' },
    { value: 'custom', text: 'custom…', color: isCustom ? value : RAINBOW },
  ], isCustom ? 'custom' : value, (choice) => {
    setProp(target, prop, choice === 'custom' ? '#61afef' : choice);
  });
  if (!isCustom) return propRow(target, prop, label, [select]);

  const text = element('input', { type: 'text', value });
  text.setAttribute('aria-label', `${label} custom color`);
  const wheel = element('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value) ? value : '#61afef' });
  wheel.setAttribute('aria-label', `${label} color wheel`);
  wheel.addEventListener('change', () => setProp(target, prop, wheel.value));
  text.addEventListener('change', () => {
    const ok = CSS.supports(prop, text.value);
    text.classList.toggle('invalid', !ok);
    if (ok) setProp(target, prop, text.value);
  });
  return propRow(target, prop, label, [wheel, select, text]);
}

function iconGroup(target, name, key, items, className = 'sides') {
  const group = element('div', { className }, ...items.map(({ id, label, icon: image, pressed, onClick, text }) => {
    const button = element('button', { title: label }, icon(image));
    if (text) button.append(element('span', { textContent: text }));
    button.dataset[key] = id;
    button.setAttribute('aria-label', text || label);
    button.setAttribute('aria-pressed', pressed);
    button.addEventListener('click', async () => {
      await onClick();
      document.querySelector(`${target.rows} [data-${key}="${id}"]`)?.focus();
    });
    return button;
  }));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', name);
  return group;
}

function borderSides(target) {
  const on = border.sides(target.props);
  return iconGroup(target, 'Border sides', 'side', Object.entries(BORDER_SIDES).map(([side, label]) => ({
    id: side,
    label,
    icon: `border-${side}`,
    pressed: side === 'all' ? on.length === 4 : on.includes(side),
    onClick: () => target.change((props) => border.toggle(props, side)),
  })));
}

// Sticky has no effect without a distance, so it starts at the top.
function setPosition(props, value) {
  const { position: old, [float.STUCK]: stuck, ...next } = float.isPopout(props) ? float.clear(props) : props;
  if (old === 'sticky' && next.top === '0') delete next.top;
  if (!value) return next;
  const placed = ['top', 'right', 'bottom', 'left'].some((side) => side in next);
  return { ...next, position: value, ...(value === 'sticky' && !placed ? { top: '0' } : {}) };
}

const DIRECTIONS = { left: ['Left', -1, 0], up: ['Up', 0, -1], down: ['Down', 0, 1], right: ['Right', 1, 0] };
const shiftOf = ({ translate = '' }) => translate.split(' ').map((n) => parseFloat(n) || 0).concat(0, 0).slice(0, 2);
// Text runs cannot be moved or sized, pictures and fields can.
const isTextRun = () => picked?.computed.display === 'inline' && !/^(?:img|video|canvas|svg|iframe|input|select|textarea|button|object|embed)$/.test(picked.tag);

function asBox(target, props) {
  return target === onElement && isTextRun() && !props.display ? { ...props, display: 'inline-block' } : props;
}

function shiftBy(target, x, y) {
  return target.change((props) => {
    if (float.isPopout(props)) return float.move(props, nudged(props, x, y));
    const [left, top] = shiftOf(props);
    return shiftTo(target, props, left + x, top + y);
  }, 'move');
}

// A popout keeps the sides it is measured from.
function nudged(props, x, y) {
  const by = { left: x, right: -x, top: y, bottom: -y };
  return Object.fromEntries(float.SIDES.filter((side) => side in props).map((side) => [side, `${Math.max(0, parseFloat(props[side]) + by[side])}px`]));
}

function shiftTo(target, { translate, ...props }, x, y) {
  return x || y ? { ...asBox(target, props), translate: `${x}px ${y}px` } : props;
}

// Holding the mouse button goes on. Buttons are replaced meanwhile, so the window listens for the end.
function onHold(button, act) {
  button.addEventListener('click', (e) => { if (!e.detail) act(e); }); // keyboard
  button.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    let held = true;
    const stop = () => { held = false; };
    for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, stop, { once: true });
    (async () => {
      await act(e);
      await new Promise((done) => setTimeout(done, 350));
      while (held && edit) {
        await act(e);
        await new Promise((done) => setTimeout(done, 60));
      }
    })();
  });
}

function shiftRow(target) {
  const shift = shiftOf(target.props);
  const inputs = [['to the right', '→'], ['down', '↓']].map(([name, sign], i) => {
    const input = element('input', { type: 'text', value: target.props.translate ? `${shift[i]}px` : '', placeholder: sign, title: `Pixels ${name}, negative for the other way` });
    input.setAttribute('aria-label', input.title);
    input.addEventListener('change', () => {
      const ok = /^\s*(?:-?\d+(?:\.\d+)?\s*(?:px)?)?\s*$/i.test(input.value);
      input.classList.toggle('invalid', !ok);
      if (!ok) return;
      const value = parseFloat(input.value) || 0;
      target.change((props) => shiftTo(target, props, ...shiftOf(props).with(i, value)));
    });
    return input;
  });
  return propRow(target, 'translate', 'Moved by', inputs);
}

const isMedia = (target) => target === onElement && /^(?:img|video|canvas|svg|iframe|picture)$/.test(picked?.tag);
const lockKey = (target) => (target === onElement ? edit.id : 'draft');
const keepsRatio = (target) => {
  const choice = float.isPopout(target.props) ? target.props[float.RATIO] : '';
  return choice ? choice === 'keep' : locks.get(lockKey(target))?.on ?? isMedia(target);
};

// Where the element is now. An action or style in the form has none, so it shows an example.
function boxOf(target) {
  const now = target === onElement && picked && (picked.now || picked.box);
  if (now?.view) return now;
  const px = (axis, other) => (/px$/.test(target.props[axis]) ? parseFloat(target.props[axis]) : now?.[axis] || other);
  return { left: 0, top: 0, width: px('width', 240), height: px('height', 120), view: { width: 1280, height: 720 } };
}

function ratioText(ratio) {
  for (let down = 1; down <= 20; down++) {
    const across = Math.round(ratio * down);
    if (across && across <= 21 && Math.abs(across / down / ratio - 1) < 0.006) return `${across}:${down}`;
  }
  return ratio >= 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
}

// Rounded sizes would change the shape a little with every step, so it is remembered.
function lockedRatio(target) {
  const { width, height } = boxOf(target);
  const popped = float.isPopout(target.props);
  const known = !popped && locks.get(lockKey(target))?.ratio;
  const ratio = known || width / height || 1;
  if (!popped) locks.set(lockKey(target), { on: true, ratio });
  return ratio;
}

function resize(target, sizes) {
  return target.change((props) => {
    if (float.isPopout(props)) return float.move(props, sizes);
    const next = Object.entries(sizes).reduce((all, [axis, value]) => size.setExact(all, axis, value, target.computed), props);
    return Object.values(sizes).some(Boolean) ? asBox(target, next) : next;
  }, 'size');
}

const px = (n) => `${Math.max(1, Math.round(n))}px`;
const byRatio = (axis, value, ratio) => (axis === 'width' ? { height: px(value / ratio) } : { width: px(value * ratio) });

async function setSize(target, axis, value) {
  const other = axis === 'width' ? 'height' : 'width';
  if (!value) return resetSize(target, keepsRatio(target) ? [axis, other] : [axis]);
  if (!keepsRatio(target)) return resize(target, { [axis]: value });
  const followsWidth = float.isPopout(target.props) && isMedia(target) && !target.props.height;
  if (followsWidth && axis === 'width') return resize(target, { width: value });
  const ratio = lockedRatio(target);
  if (value.endsWith('px')) return resize(target, { [axis]: value, ...byRatio(axis, parseFloat(value), ratio) });
  await resize(target, { [axis]: value });
  if (target !== onElement || !picked) return;
  const id = edit.id;
  await new Promise((done) => setTimeout(done, 200)); // Only the page knows how much 50% is.
  await measure();
  if (edit?.id === id && target.props[axis] === value) await resize(target, byRatio(axis, boxOf(target)[axis], ratio));
}

// How a popout starts: no wider than the element was on the page.
function usualPopout() {
  const { props } = presets.get('actions').popout || { props: { width: '480px', right: '16px', bottom: '16px' } };
  const was = picked && !picked.reopened && !picked.wasPopped ? picked.box.width : Infinity;
  return was < parseFloat(props.width) ? { ...props, width: `${Math.max(160, Math.round(was))}px` } : props;
}

function resetSize(target, axes) {
  const lock = locks.get(lockKey(target));
  if (lock) delete lock.ratio;
  return target.change((props) => {
    if (float.isPopout(props)) return float.move(props, Object.fromEntries(axes.map((axis) => [axis, usualPopout()[axis] || ''])));
    return axes.reduce((all, axis) => {
      const { [axis]: gone, ...next } = size.clear(all, axis);
      return size.setExact(next, axis, '');
    }, props);
  });
}

function resetPlace(target) {
  locks.delete(lockKey(target));
  return target.change((props) => {
    if (float.isPopout(props)) {
      const { [float.RATIO]: ratio, height, top, left, ...rest } = props;
      const { width = '480px', right = '16px', bottom = '16px' } = usualPopout();
      return { ...rest, width, right, bottom };
    }
    const { translate, [float.STUCK]: stuck, ...next } = props;
    return size.AXES.reduce((all, axis) => {
      const { [axis]: gone, ...rest } = size.clear(all, axis);
      return size.setExact(rest, axis, '');
    }, next);
  });
}

function isPlaced(props) {
  if (!float.isPopout(props)) return ['translate', 'width', 'height', float.STUCK].some((prop) => prop in props);
  const usual = usualPopout();
  return ['width', 'height', ...float.SIDES, float.RATIO].some((prop) => (props[prop] || '') !== (usual[prop] || ''));
}

function exactSize(target, axis) {
  const name = axis === 'width' ? 'Width' : 'Height';
  const now = () => (target === onElement && picked ? px(boxOf(target)[axis]) : '');
  const input = element('input', { type: 'text', value: target.props[axis] || '', placeholder: now() || 'unchanged', spellcheck: false, autocomplete: 'off', title: 'px, %, vh, vw, rem or em. Empty = unchanged' });
  input.dataset.axis = axis;
  input.setAttribute('aria-label', name);
  const stepBy = (e, direction) => {
    const from = size.parse(target.props[axis] || '') || now() || '100px';
    const fine = e.shiftKey && from.endsWith('px');
    return setSize(target, axis, fine ? px(parseFloat(from) + direction) : size.step(from, direction));
  };
  const step = (text, id, direction) => {
    const button = element('button', { textContent: text, title: `${direction < 0 ? 'Smaller' : 'Bigger'}, with Shift by 1 px. Hold to go on` });
    button.dataset.step = id;
    button.setAttribute('aria-label', `${direction < 0 ? 'Decrease' : 'Increase'} ${axis}`);
    onHold(button, (e) => stepBy(e, direction));
    return button;
  };
  input.addEventListener('change', () => {
    const text = input.value.trim();
    const value = /^(?:auto|fit-content|min-content|max-content)$/i.test(text) ? text.toLowerCase() : size.parse(text);
    input.classList.toggle('invalid', value === null);
    if (value === null) return;
    if (value && !size.parse(value)) setProp(target, axis, value);
    else setSize(target, axis, value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    stepBy(e, e.key === 'ArrowUp' ? 1 : -1);
  });
  const reset = element('button', { className: 'reset', textContent: '×', title: `Reset ${axis}` });
  reset.setAttribute('aria-label', reset.title);
  reset.addEventListener('click', () => resetSize(target, [axis]));
  const isSet = axis in target.props && !(float.isPopout(target.props) && target.props[axis] === usualPopout()[axis]);
  const field = element('div', { className: isSet ? 'set' : '' }, element('p', { className: 'sub' }, name, reset),
    element('div', { className: 'stepper' }, step('−', 'less', -1), input, step('+', 'more', 1)));
  field.dataset.prop = axis;
  return field;
}

function ratioRow(target) {
  const on = keepsRatio(target);
  const lock = element('button', { className: 'lock', title: on ? 'Width and height change together' : 'Width and height change on their own' }, icon(on ? 'lock' : 'unlock'));
  lock.setAttribute('aria-label', 'Keep the aspect ratio');
  lock.setAttribute('aria-pressed', on);
  lock.addEventListener('click', async () => {
    if (!float.isPopout(target.props)) {
      locks.set(lockKey(target), { on: !on });
      if (!on) lockedRatio(target);
      if (target === onElement) renderProps(); else renderDraft();
    } else await target.change((props) => float.move(props, { [float.RATIO]: on ? 'free' : 'keep', ...(!on && isMedia(target) ? { height: '' } : {}) }));
    document.querySelector(`${target.rows} .lock`)?.focus();
  });
  const list = element('select', { title: 'Pick one to give the element this shape' },
    element('option', { value: '' }), ...Object.keys(RATIOS).map((name) => element('option', { value: name, textContent: name })));
  list.setAttribute('aria-label', 'Aspect ratio');
  list.addEventListener('change', () => {
    const ratio = RATIOS[list.value];
    if (!ratio) return;
    const { width } = boxOf(target);
    const sizes = { width: px(width), height: px(width / ratio) };
    if (float.isPopout(target.props)) sizes[float.RATIO] = 'keep';
    else locks.set(lockKey(target), { on: true, ratio });
    resize(target, sizes);
  });
  const row = element('div', { className: 'ratio' }, element('span', { textContent: 'Aspect ratio' }), list, lock);
  row.dataset.prop = 'ratio';
  return row;
}

// While something is dragged the page follows, but no faster than it can. One drag is one step in the history.
function applyLive(commit) {
  let latest = null;
  let busy = null;
  dragging = true;
  const run = async () => {
    while (latest && edit) {
      const next = latest;
      latest = null;
      await commit(next);
      await new Promise((done) => setTimeout(done, 40));
    }
    busy = null;
  };
  return {
    push(next) {
      latest = next;
      busy ||= run();
    },
    async end() {
      await busy;
      dragging = false;
      if (series) series.until = 0;
    },
  };
}

function movedBox(target, start, x, y) {
  const next = { ...start, left: start.left + x, top: start.top + y };
  if (!float.isPopout(target.props)) return next;
  next.left = Math.max(0, Math.min(next.left, start.view.width - start.width));
  next.top = Math.max(0, Math.min(next.top, start.view.height - start.height));
  return next;
}

const moveBox = (target, start, next) => target.change((props) => (float.isPopout(props) ? float.move(props, float.sides(next, next.view))
  : shiftTo(target, props, Math.round(start.shift[0] + next.left - start.left), Math.round(start.shift[1] + next.top - start.top))), 'move');

// The selected element is dragged on the page, see letDrag in content/picker.js.
let pageDrag = null; // { x, y, ready, apply, live }
async function onPageDrag({ phase, x, y }) {
  if (phase === 'start') {
    if (dragging || !edit || !picked) return;
    const drag = { x: 0, y: 0 };
    pageDrag = drag;
    const begin = async () => {
      await onlyPicked('Only the picked element moves, not all similar ones.');
      await measure();
      const start = { ...boxOf(onElement), shift: shiftOf(edit.props) };
      drag.live = applyLive((next) => moveBox(onElement, start, next));
      drag.apply = () => {
        const next = movedBox(onElement, start, drag.x, drag.y);
        picked.now = { left: next.left, top: next.top, width: next.width, height: next.height, view: next.view };
        redrawStage?.();
        drag.live.push(next);
      };
      drag.apply();
    };
    drag.ready = begin();
    return;
  }
  const drag = pageDrag;
  if (!drag) return;
  if (phase === 'move') {
    Object.assign(drag, { x, y });
    drag.apply?.();
    return;
  }
  pageDrag = null;
  await drag.ready;
  await drag.live.end();
  renderEditor();
}

// The element as a small window: drag it to move, its corner to resize. The frame is the visible part of the page.
function stage(target) {
  const isReal = target === onElement && !!picked; // An action or style in the form is nowhere on the page.
  const viewport = element('div', { className: 'viewport', hidden: !isReal }, element('span', { textContent: 'viewport' }));
  const ghost = element('div', { className: 'ghost' });
  const text = element('span');
  const corner = element('div', { className: 'corner', title: 'Drag to resize' });
  const mini = element('div', { className: 'mini', title: 'Drag to move' }, corner);
  const arrows = Object.entries(DIRECTIONS).map(([id, [name, x, y]]) => {
    const button = element('button', { className: `arrow ${id}`, title: `${name} by 10 px, with Shift by 1 px. Hold to go on` }, icon(`move-${id}`));
    button.dataset.step = id;
    button.setAttribute('aria-label', `Move ${name.toLowerCase()}`);
    onHold(button, (e) => shiftBy(target, x * (e.shiftKey ? 1 : 10), y * (e.shiftKey ? 1 : 10)));
    return button;
  });
  const area = element('div', { className: 'area' }, viewport, ghost, mini);
  const box = element('div', { className: 'stage' }, area, ...arrows, text);
  box.dataset.prop = 'move';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Move and resize');
  box.addEventListener('keydown', (e) => {
    const [, x, y] = DIRECTIONS[e.key.replace('Arrow', '').toLowerCase()] || [];
    if (x === undefined) return;
    e.preventDefault();
    shiftBy(target, x * (e.shiftKey ? 1 : 10), y * (e.shiftKey ? 1 : 10));
  });

  if (isReal) box.addEventListener('pointerenter', measure); // The page may have been scrolled.

  let world = null; // the part of the page that is shown, in its pixels
  const put = (el, { left, top, width, height }) => Object.assign(el.style, {
    left: `${((left + width / 2 - world.left) / world.width) * 100}%`, top: `${((top + height / 2 - world.top) / world.height) * 100}%`,
    width: `${(width / world.width) * 100}%`, height: `${(height / world.height) * 100}%`,
  });
  function draw(now = boxOf(target)) {
    const popped = float.isPopout(target.props);
    const [x, y] = popped ? [0, 0] : shiftOf(target.props);
    const before = { left: now.left - x, top: now.top - y, width: now.width, height: now.height };
    if (!dragging) {
      if (isReal) {
        const all = [{ left: 0, top: 0, ...now.view }, now, before];
        const [left, top] = [Math.min(...all.map((r) => r.left)), Math.min(...all.map((r) => r.top))];
        world = { left, top, width: Math.max(...all.map((r) => r.left + r.width)) - left, height: Math.max(...all.map((r) => r.top + r.height)) - top };
        put(viewport, all[0]);
      } else {
        const half = Math.max(now.width * 0.8 + Math.abs(x), (now.height * 0.8 + Math.abs(y)) * 2, 60);
        world = { left: before.left + before.width / 2 - half, top: before.top + before.height / 2 - half / 2, width: half * 2, height: half };
      }
      area.style.setProperty('--shape', (world.width / world.height).toFixed(4));
      ghost.hidden = popped || (!x && !y);
      put(ghost, before);
    }
    put(mini, now);
    const shape = ratioText(now.width / now.height || 1);
    text.textContent = `${Math.round(now.width)} × ${Math.round(now.height)}`;
    return shape;
  }

  const drag = (handle, toBox, commit) => handle.addEventListener('pointerdown', (e) => {
    if (e.button || dragging) return;
    e.preventDefault();
    e.stopPropagation();
    const start = { ...boxOf(target), shift: shiftOf(target.props), ratio: keepsRatio(target) ? lockedRatio(target) : 0 };
    const scale = world.width / area.clientWidth;
    const live = applyLive((next) => commit(start, next));
    const move = (event) => {
      const latest = toBox(start, (event.clientX - e.clientX) * scale, (event.clientY - e.clientY) * scale);
      draw(latest);
      live.push(latest);
    };
    const stop = async () => {
      window.removeEventListener('pointermove', move);
      for (const type of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(type, stop);
      await live.end();
      if (target === onElement) renderProps(); else renderDraft();
    };
    window.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, stop);
  });
  drag(mini, (start, x, y) => movedBox(target, start, x, y), (start, next) => moveBox(target, start, next));
  drag(corner, (start, x, y) => {
    let width = Math.max(10, start.width + x);
    let height = Math.max(10, start.height + y);
    if (start.ratio) {
      if (Math.abs(x) >= Math.abs(y * start.ratio)) height = width / start.ratio;
      else width = height * start.ratio;
    }
    return { ...start, width, height };
  }, (start, next) => {
    const sizes = { width: px(next.width), height: px(next.height) };
    if (!float.isPopout(target.props)) return resize(target, sizes);
    if (start.ratio && isMedia(target) && !target.props.height) delete sizes.height;
    return resize(target, { ...float.sides(next, next.view), ...sizes });
  });
  return { box, draw };
}

function placeRows(target) {
  const { box, draw } = stage(target);
  const reset = element('button', { className: 'link', id: target === onElement ? 'reset-place' : '', textContent: 'Reset', title: 'Back to the place and size the page gives it', disabled: !isPlaced(target.props) });
  reset.addEventListener('click', () => resetPlace(target));
  const ratio = ratioRow(target);
  const rows = element('div', { className: 'widget' }, box,
    element('div', { className: 'pair' }, exactSize(target, 'width'), exactSize(target, 'height')), ratio,
    ...(float.isPopout(target.props) ? [] : [shiftRow(target)]), reset);
  const redraw = () => {
    ratio.querySelector('option').textContent = draw();
    if (target !== onElement || !picked) return;
    for (const input of rows.querySelectorAll('[data-axis]')) input.placeholder = px(boxOf(target)[input.dataset.axis]);
  };
  redraw();
  if (target === onElement) redrawStage = redraw;
  return [rows];
}

async function measure() {
  const element = picked;
  const now = element && await send({ type: 'measure' }, { frameId: element.frameId });
  if (!now || picked !== element) return;
  element.now = now;
  if (!dragging) redrawStage?.();
}

// The page needs a moment for a change, and some animate it.
function measureSoon() {
  measuring.forEach(clearTimeout);
  measuring = [60, 250, 800].map((ms) => setTimeout(measure, ms));
}

function cornerShapes(target) {
  return iconGroup(target, 'Corner shapes', 'corner', Object.entries(CORNERS).map(([id, [label, radius]]) => {
    const pressed = target.props['border-radius'] === radius;
    return { id, label, icon: `corner-${id}`, pressed, onClick: () => setProp(target, 'border-radius', pressed ? '' : radius) };
  }));
}

function layoutRow(target, [prop, choices, label = prop]) {
  const value = target.props[prop] || '';
  const computed = target.computed?.[prop] || '';
  let input;
  if (choices) {
    const list = choices.map((c) => (Array.isArray(c) ? c : [c, c]));
    if (value && !list.some(([v]) => v === value)) list.push([value, value]);
    input = element('select', {}, ...options([['', computed ? `unchanged (${computed})` : 'unchanged'], ...list], value));
  } else {
    input = element('input', { type: 'text', value, placeholder: computed || 'unchanged', spellcheck: false });
  }
  input.setAttribute('aria-label', label);
  input.addEventListener('change', () => {
    let next = input.value.trim();
    if (LENGTHS.includes(prop)) next = next.replace(/(^|\s)(-?\d*\.?\d+)(?=\s|$)/g, (all, gap, n) => `${gap}${n}${n === '0' ? '' : 'px'}`);
    const ok = !next || CSS.supports(prop, next.replace(/@[a-z-]+/g, 'red'));
    input.classList.toggle('invalid', !ok);
    if (ok && prop === 'position') target.change((props) => setPosition(props, next));
    else if (ok) setProp(target, prop, next);
  });
  return propRow(target, prop, label, [input]);
}

const slotColor = (value) => palettes[paletteName].colors[value?.slice(1)] || '';

function tile(kind, id, preset, pressed, picture, change = (props) => presets.toggle(props, preset, picked?.computed)) {
  const editing = arranging === kind;
  const button = element('button', { title: editing ? `Change or remove "${preset.label}"` : preset.hint || presets.toCss(preset.props || {}) },
    picture, element('span', { textContent: preset.label }));
  button.dataset.preset = id;
  if (!editing) button.setAttribute('aria-pressed', pressed);
  button.addEventListener('click', async () => {
    if (editing) return openPreset(kind, id);
    if (float.isPopout(preset.props)) await togglePopout(preset);
    else if (copy.PROP in (preset.props || {})) await toggleCopy(change);
    else await changeEdit((e) => { e.props = change(e.props); });
    renderProps();
    if (float.isPopout(edit.props) || (id === 'stick' && float.kind(edit))) {
      const before = $('status').textContent;
      $('status').textContent = `${before.startsWith('Only the picked') ? `${before.split('. ')[0].replace(/\.$/, '')}. ` : ''}${float.isPopout(edit.props) ? 'Point at it' : 'Hold Ctrl on the page'} to move or resize it.`;
    }
    $(TILES[kind]).querySelector(`[data-preset="${id}"]`)?.focus();
  });
  return button;
}

async function onlyPicked(note) {
  const { single, frameId = 0 } = picked || {};
  if (!single || edit.selector === single || !(await send({ type: 'count', selector: edit.selector }, { frameId }) > 1)) return;
  if (hasChanges(edit)) edit = site.edits.find((e) => e.selector === single) || { ...newEdit(), selector: single };
  else edit.selector = single;
  $('status').textContent = note;
}

const ORDERS = { text: ['A → Z', 'Z → A'], number: ['Lowest first', 'Highest first'], date: ['Oldest first', 'Newest first'] };
let sortFields = []; // what the entries of the copied element can be sorted by

const ofCopy = (e, id) => e.selector.startsWith(copy.selectorFor(id));
// The edit that made the copy, if this is the copied element or the copy itself.
const copySource = () => (copy.read(edit?.props) ? edit : site?.edits.find((e) => copy.read(e.props) && edit?.selector === copy.selectorFor(copy.read(e.props).id)));

async function toggleCopy(change) {
  if (copy.read(edit.props)) return deleteCopy(edit);
  if (/^(?:html|body)$/.test(picked?.tag)) {
    $('status').textContent = 'The whole page cannot be duplicated. Pick something in it.';
    return;
  }
  await onlyPicked('Only the picked element is duplicated, not all similar ones.');
  await changeEdit((e) => { e.props = { ...change(e.props), [copy.PROP]: copy.write({ id: copy.newId(), order: 'page' }) }; });
  renderEditor();
  $('status').textContent ||= 'The copy is right after the original.';
  $('copy-box').scrollIntoView({ block: 'nearest' });
}

// Changes made to the copy go with it.
async function deleteCopy(source) {
  const { id } = copy.read(source.props);
  const onCopy = edit !== source;
  await save(() => {
    const { [copy.PROP]: gone, ...props } = source.props;
    source.props = props;
    site.edits = site.edits.filter((e) => !ofCopy(e, id) && (e !== source || hasChanges(e)));
    if (onCopy) edit = null;
  }, 'Copy deleted');
  renderEditor();
}

function sortCopy(change) {
  const source = copySource();
  return save(() => { source.props = { ...source.props, [copy.PROP]: copy.write({ ...copy.read(source.props), ...change }) }; }).then(renderCopy);
}

async function renderCopy() {
  const source = copySource();
  $('copy-box').hidden = !source;
  if (!source) return;
  const draw = () => {
    const { order, key } = copy.read(source.props);
    const field = sortFields.find((f) => f.key === key);
    const names = { text: 'Text', number: 'Number', date: 'Date' };
    $('copy-sort').replaceChildren(...options([
      ['page', 'order of the page'], ['reverse', 'reversed'],
      ...sortFields.map((f) => [f.key, `${names[f.kind]}: “${f.sample}”`]),
      ...(key && !field ? [[key, 'not on this page']] : []),
    ], key || order));
    $('copy-turn').hidden = !key;
    $('copy-turn').textContent = ORDERS[field?.kind || 'text'][order === 'down' ? 1 : 0];
    $('copy-turn').title = 'Turn the order around';
    $('copy-pick').textContent = edit === source ? 'Select the copy' : 'Select the original';
    $('copy-pick').disabled = !picked;
  };
  draw();
  const found = await send({ type: 'sort-fields', selector: source.selector }, { frameId: picked?.frameId ?? 0 });
  if (copySource() !== source || !found || JSON.stringify(found) === JSON.stringify(sortFields)) return;
  sortFields = found;
  draw();
}

async function togglePopout(preset) {
  const on = !float.isPopout(edit.props);
  // Nothing can leave an embedded frame, so the whole frame pops out.
  if (on && picked?.frameId) {
    popNext = preset;
    trail.push(picked.frameId);
    await send({ type: 'pick-frame', frameId: picked.frameId });
    return;
  }
  if (on) await onlyPicked('Only the picked element pops out, not all similar ones.');
  await changeEdit((e) => {
    e.props = presets.toggle(e.props, preset, picked?.computed);
    if (on && e.props.width === preset.props.width) e.props.width = usualPopout().width;
  });
  renderEditor();
}

const newEdit = () => ({ id: crypto.randomUUID(), selector: '', path: '', enabled: true, props: {}, css: '' });

function addTile(kind) {
  const button = element('button', { className: 'add', title: 'Make a new one from the changes of this element' }, icon('add'), element('span', { textContent: 'New' }));
  button.addEventListener('click', () => openPreset(kind, null));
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
  const tiles = (kind, picture) => {
    const all = presets.get(kind);
    const active = presets.active(edit.props, all);
    return Object.entries(all).map(([id, preset]) => {
      const axis = size.AXES.find((a) => size.FILLS[a].id === id);
      if (!axis) return tile(kind, id, preset, active.includes(id), picture(id, preset));
      return tile(kind, id, preset, size.isFull(edit.props, axis), icon(id),
        (props) => size.toggleFull(props, axis, axis === 'width' || picked?.box.canFillHeight));
    });
  };
  const actions = [...tiles('actions', (id) => icon(presets.isBuiltIn('actions', id) ? id : 'own')), addTile('actions')];
  // Three in a row; what is left over shares the last rows in pairs.
  const pairs = [0, 4, 2][actions.length % 3];
  actions.slice(-pairs || actions.length).forEach((button) => button.classList.add('wide'));
  $('actions').replaceChildren(...actions);
  $('roles').replaceChildren(...tiles('styles', (id, preset) => styleSample(preset)), addTile('styles'));
  for (const [kind, box] of Object.entries(TILES)) {
    const on = arranging === kind;
    $(box).classList.toggle('arranging', on);
    const toggle = document.querySelector(`[data-arrange=${kind}]`);
    toggle.textContent = on ? 'Done' : 'Edit';
    toggle.setAttribute('aria-pressed', on);
    document.querySelector(`[data-restore=${kind}]`).hidden = !on || !Object.keys(presets.getOwn()[kind]).some((id) => presets.isBuiltIn(kind, id));
  }
}

function openPreset(kind, id) {
  const preset = id && presets.get(kind)[id];
  const fixed = !!id && presets.isFixed(id);
  const noun = kind === 'actions' ? 'action' : 'style';
  const props = preset?.props || Object.fromEntries([...Object.entries(edit.props), ...rules.splitDeclarations(edit.cssOff ? '' : edit.css)]);
  draft = { kind, id, props };
  $('preset-title').textContent = id ? `Edit ${noun}` : `New ${noun}`;
  $('preset-note').textContent = fixed ? 'This one works out the size for each element, so it can only be removed.'
    : id ? 'Elements that already use it stay as they are.' : 'Starts with the changes of this element.';
  $('preset-name').value = preset?.label || '';
  $('preset-name').disabled = fixed;
  $('preset-css').value = fixed ? '' : presets.toCss(props);
  $('preset-body').hidden = $('preset-save').hidden = fixed;
  $('preset-delete').hidden = !id;
  $('preset-delete').textContent = 'Remove';
  $('preset-hints').replaceChildren();
  if (!fixed) {
    const used = (rows) => rows.some(([prop]) => prop in props);
    $('preset-more').open = used(Object.entries(MORE_COLORS));
    $('preset-corners-box').open = 'border-radius' in props;
    $('preset-layout-box').open = kind === 'actions' || used([...EFFECTS, ...Object.entries(LAYOUT_PROPS)]);
    showPresetMode('controls');
  }
  $(TILES[kind]).after($('preset-form'));
  $('preset-form').hidden = false;
  $('preset-form').scrollIntoView({ block: 'nearest' });
  $(fixed ? 'preset-delete' : 'preset-name').focus();
}

function closePreset() {
  draft = null;
  $('preset-form').hidden = true;
  for (const id of ['preset-place', 'preset-corners', 'preset-colors', 'preset-colors-more', 'preset-layout']) $(id).replaceChildren();
}

function showPresetMode(mode) {
  document.querySelector(`[name="preset-mode"][value=${mode}]`).checked = true;
  $('preset-controls').hidden = mode !== 'controls';
  $('preset-css').hidden = mode !== 'css';
  if (mode === 'controls') renderDraft();
}

function renderDraft() {
  renderRows(inDraft, () => {
    if (!dragging) $('preset-place').replaceChildren(...placeRows(inDraft));
    $('preset-colors').replaceChildren(...mainRows(inDraft));
    $('preset-corners').replaceChildren(...cornerRows(inDraft));
    $('preset-colors-more').replaceChildren(...Object.entries(MORE_COLORS).map((row) => colorRow(inDraft, row)));
    $('preset-layout').replaceChildren(...[...EFFECTS, ...Object.entries(LAYOUT_PROPS)].map((row) => layoutRow(inDraft, row)));
  });
  const shown = new Set(['position', 'width', 'height', ...[...$('preset-controls').querySelectorAll('.prop')].map((row) => row.dataset.prop)]);
  const rest = Object.keys(draft.props).filter((prop) => !shown.has(prop) && !/^border-(?:top|right|bottom|left)-(?:width|style|color)$/.test(prop));
  $('preset-rest').textContent = rest.length ? `Only in CSS: ${rest.join(', ')}` : '';
}

async function changePresets(change) {
  presets.use(await store.changePresets(change));
  renderProps();
  renderSite();
}

function readPresetCss() {
  const css = $('preset-css').value;
  return { props: Object.fromEntries(rules.splitDeclarations(css)), ...TDM.cssHints.check({ css }, cssBrowser()) };
}

// Shows what is wrong and returns the properties, or null.
function readPreset() {
  const { props, errors, notes } = readPresetCss();
  if (!errors.length && !Object.keys(props).length) errors.push('Set at least one value.');
  if ($('preset-controls').querySelector('.invalid') && !$('preset-controls').hidden) errors.unshift('Correct the field marked in red.');
  if (!$('preset-name').value.trim()) errors.unshift('Give it a name.');
  showHints('preset-hints', errors, notes);
  return errors.length ? null : props;
}

const probe = document.createElement('i').style;
function longhands(prop) {
  probe.cssText = '';
  probe.setProperty(prop, 'initial');
  return [...probe];
}

const cssBrowser = () => ({
  supports: (prop, value) => CSS.supports(prop, value),
  longhands,
  slots: Object.keys(palettes[paletteName].colors),
  labels: { ...MAIN_COLORS, ...MORE_COLORS, 'border-radius': 'Corners' },
});
const cssHints = () => TDM.cssHints.check(edit, cssBrowser());

function showHints(id, errors, notes) {
  $(id).replaceChildren(
    ...errors.map((textContent) => element('li', { className: 'error', textContent })),
    ...notes.map((textContent) => element('li', { textContent })),
  );
}

function renderCssHints() {
  const { errors, notes } = cssHints();
  if (edit.cssOff) notes.length = 0; // It overwrites nothing while it is off the page.
  showHints('css-hints', errors, notes);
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
  badge('corners-box', edit.props['border-radius']);
  badge('layout-box', count(LAYOUT_PROPS));
  const { errors } = cssHints();
  badge('css-box', !typing && errors.length ? `${errors.length} ${errors.length === 1 ? 'error' : 'errors'}` : edit.css.trim() && (edit.cssOff ? 'off' : 'set'));
  badge('scope-box', edit.path && 'one path');
}

function renderProps() {
  if (!edit) return;
  renderRows(onElement, () => {
    if (!dragging) $('place').replaceChildren(...placeRows(onElement));
    $('colors').replaceChildren(...mainRows(onElement));
    $('corners').replaceChildren(...cornerRows(onElement));
    $('colors-more').replaceChildren(...Object.entries(MORE_COLORS).map((row) => colorRow(onElement, row)));
    $('layout').replaceChildren(...Object.entries(LAYOUT_PROPS).map((row) => layoutRow(onElement, row)));
  });
  renderTiles();
  renderSize();
  renderBadges();
  renderCopy();
  renderCssButtons();
  if (!typing) renderCssHints();
  $('delete').disabled = !isSaved();
  $('move-up').hidden = !picked || !hasChanges(edit);
  measureSoon();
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
  marked?.port.onMessage.addListener(onPageDrag);
}

function renderEditor() {
  stopTyping();
  markSelected();
  $('editor').hidden = !edit;
  $('home').hidden = !!edit;
  if (!edit) {
    arranging = null;
    closePreset();
    return;
  }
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
    const made = copy.read(e.props);
    site.edits = site.edits.filter((x) => x.id !== e.id && !(made && ofCopy(x, made.id)));
    if (edit?.id === e.id) edit = null;
  }).then(renderEditor);
}

function editRow(e) {
  const done = presets.describe(e).join(', ') || 'no changes';
  const summary = e.name || done;
  const toggle = element('input', { type: 'checkbox', className: 'switch', checked: e.enabled, title: 'On or off' });
  toggle.setAttribute('aria-label', `${summary}: ${e.selector}`);
  toggle.addEventListener('change', () => save(() => { e.enabled = toggle.checked; }));
  const open = element('button', { className: 'open', title: `${e.name ? `${done}  ` : ''}${e.selector}${e.path ? `  on ${e.path}` : ''}` },
    element('strong', { className: e.name ? 'named' : '', textContent: summary }), element('code', { textContent: e.name ? done : e.selector }));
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
  const rename = element('button', { className: 'rename', title: 'Rename' }, icon('rename'));
  rename.setAttribute('aria-label', `Rename edit: ${summary}`);
  const row = element('li', { className: e.enabled ? '' : 'off' }, open, rename, toggle, remove);
  rename.addEventListener('click', () => renameEdit(e, done));
  return row;
}

function renameEdit(e, done) {
  renderSite(); // Only one at a time.
  const row = $('edits').children[site.edits.findIndex((x) => x.id === e.id)];
  const input = element('input', { type: 'text', value: e.name || '', placeholder: done, maxLength: 60, title: 'Empty = name it after its changes' });
  input.setAttribute('aria-label', 'Name of this edit');
  let open = true;
  const close = async (keep) => {
    if (!open) return;
    open = false;
    const { name: old, ...rest } = e;
    const name = rules.cleanName(input.value);
    if (keep && name !== (old || '')) await save(() => { site.edits = site.edits.map((x) => (x.id === e.id ? { ...rest, ...(name ? { name } : {}) } : x)); });
    else renderSite();
    const at = site.edits.findIndex((x) => x.id === e.id);
    $('edits').children[at]?.querySelector('.rename').focus();
  };
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    close(event.key === 'Enter');
  });
  const accept = element('button', { className: 'keep', textContent: 'Save', title: 'Enter' });
  const cancel = element('button', { textContent: 'Cancel', title: 'Esc' });
  accept.addEventListener('click', () => close(true));
  cancel.addEventListener('click', () => close(false));
  row.className = 'renaming';
  row.replaceChildren(input, accept, cancel);
  input.focus();
  input.select();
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
    || { ...newEdit(), selector: /[.[#]/.test(info.similar) && !info.single.startsWith(info.similar) ? info.similar : info.single };
  picked.computed = border.original(picked.computed, edit.props);
  picked.wasPopped = float.isPopout(edit.props);
  if (carried && info.jumped) dropCarried();
  carried = null;
  renderEditor();
  renderSite();
  if (info.jumped) previewNext();
  const preset = info.jumped && popNext;
  popNext = null;
  if (preset && !float.isPopout(edit.props)) togglePopout(preset);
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
  // An edit that is gone was a popout put back on the page, its element stays selected.
  edit = site.edits.find((e) => e.id === edit?.id) || (picked && edit && { ...edit, props: {} });
  renderSite();
  renderProps();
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

for (const button of document.querySelectorAll('[data-arrange]')) {
  button.addEventListener('click', () => {
    arranging = arranging === button.dataset.arrange ? null : button.dataset.arrange;
    closePreset();
    renderTiles();
  });
}
for (const button of document.querySelectorAll('[data-restore]')) {
  button.addEventListener('click', () => {
    const kind = button.dataset.restore;
    closePreset();
    changePresets((all) => {
      for (const id of Object.keys(all[kind])) if (presets.isBuiltIn(kind, id)) delete all[kind][id];
    });
  });
}
$('preset-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const props = readPreset();
  if (!props) return;
  const { kind, id } = draft;
  const label = $('preset-name').value.trim();
  closePreset();
  await changePresets((all) => { all[kind][id || crypto.randomUUID()] = { label, props }; });
});
$('preset-css').addEventListener('change', () => {
  const { errors, notes } = readPresetCss();
  showHints('preset-hints', errors, notes);
});
for (const radio of document.querySelectorAll('[name="preset-mode"]')) {
  radio.addEventListener('change', () => {
    if (radio.value === 'css') return showPresetMode('css');
    // The controls would silently drop lines they cannot read.
    const { props, errors, notes } = readPresetCss();
    showHints('preset-hints', errors, notes);
    if (errors.length) return showPresetMode('css');
    draft.props = props;
    showPresetMode('controls');
  });
}
// Enter takes the value over instead of saving the whole form.
$('preset-controls').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches('input[type="text"]')) return;
  e.preventDefault();
  e.target.dispatchEvent(new Event('change'));
});
$('preset-cancel').addEventListener('click', closePreset);
$('preset-delete').addEventListener('click', async () => {
  const { kind, id } = draft;
  const builtIn = presets.isBuiltIn(kind, id);
  // Built-in ones can be restored, own ones are gone.
  if (!builtIn && $('preset-delete').textContent === 'Remove') {
    $('preset-delete').textContent = 'Really remove?';
    return;
  }
  closePreset();
  await changePresets((all) => {
    if (builtIn) all[kind][id] = null;
    else delete all[kind][id];
  });
});

$('copy-sort').addEventListener('change', () => {
  const { value } = $('copy-sort');
  const field = sortFields.find((f) => f.key === value);
  sortCopy(field ? { order: field.kind === 'text' ? 'up' : 'down', key: value } : { order: value, key: '' });
});
$('copy-turn').addEventListener('click', () => sortCopy({ order: copy.read(copySource().props).order === 'down' ? 'up' : 'down' }));
$('copy-delete').addEventListener('click', () => deleteCopy(copySource()));
$('copy-pick').addEventListener('click', () => {
  const source = copySource();
  const target = edit === source ? copy.selectorFor(copy.read(source.props).id) : source.selector;
  trail.push(picked.frameId);
  send({ type: 'pick-matching', selector: target }, { frameId: picked.frameId });
});

$('bars').addEventListener('change', () => store.saveBars($('bars').checked));

$('export').addEventListener('click', () => {
  const data = JSON.stringify({ host: place.host, mode: site.mode, edits: site.edits, presets: presets.getOwn() }, null, 2);
  download(data, `dark-mode-${place.host}.json`);
});
$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async () => {
  const [file] = $('import-file').files;
  $('import-file').value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const edits = rules.sanitizeEdits(data.edits);
    const added = presets.sanitize(data.presets);
    const extra = Object.values(added).reduce((n, list) => n + Object.keys(list).length, 0);
    if (extra) {
      await changePresets((all) => {
        for (const kind of Object.keys(all)) Object.assign(all[kind], added[kind]);
      });
    }
    await save(() => { site.edits.push(...edits); });
    $('status').textContent = `Imported ${edits.length} edits${extra ? ` and ${extra} ${extra === 1 ? 'action or style' : 'actions and styles'}` : ''}.`;
  } catch (error) {
    $('status').textContent = `Import failed: ${error.message}`;
  }
});

// Another window's sidebar may have changed them.
browser.storage.local.onChanged.addListener(({ presets: changed, bars }) => {
  if (bars) $('bars').checked = bars.newValue === true;
  if (!changed) return;
  presets.use(changed.newValue);
  if (edit) renderTiles();
  else renderSite();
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
  presets.use(await store.getPresets());
  $('bars').checked = await store.getBars();
  renderPalette();
  await loadTab(true);
})();
