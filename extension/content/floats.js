// CSS alone cannot do this: sticky ends with the box around an element, and fixed fails inside moved or clipped boxes.
(() => {
  const { float, selector, rules } = TDM;
  const isTop = window === window.top;
  const items = new Map(); // element -> { el, edit, kind, alone, space, bar, top, scroller, mode }
  let wanted = [];
  let path = '';
  let request = 0;
  let timer = 0;
  let observer = null;
  let always = false; // the bars, otherwise only while Ctrl is held or the mouse is over a popout
  let held = false;
  let holdTimer = 0;

  const style = (el, props) => Object.entries(props).forEach(([k, v]) => el.style.setProperty(k, v, 'important'));
  const view = () => {
    const { clientWidth, clientHeight } = document.compatMode === 'BackCompat' && document.body ? document.body : document.documentElement;
    return { width: clientWidth, height: clientHeight };
  };
  const parentOf = (el) => el.parentElement || el.getRootNode().host || null;

  const find = selector.query;

  function scrollerOf(el) {
    for (let node = parentOf(el); node && node !== document.body && node !== document.documentElement; node = parentOf(node)) {
      if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
    }
    return null;
  }

  // Keeps the gap open, so that the page does not jump.
  function keepSpace(el, { width, height }) {
    const own = getComputedStyle(el);
    if (own.position === 'fixed') return null;
    const space = document.createElement('tdm-overlay');
    style(space, {
      all: 'initial', visibility: 'hidden', ...(own.position === 'absolute' ? { position: 'absolute', left: own.left, top: own.top } : {}), 'box-sizing': 'border-box', width: `${width}px`, height: `${height}px`, margin: own.margin,
      display: own.display.startsWith('inline') ? 'inline-block' : 'block', float: own.float, flex: 'none', order: own.order,
      'vertical-align': own.verticalAlign, 'grid-area': own.gridArea, 'align-self': own.alignSelf, 'justify-self': own.justifySelf,
    });
    el.after(space);
    return space;
  }

  const VARS = ['inset', 'width', 'height', 'ratio', 'z', 'scale', 'origin', 'move', 'position', 'min', 'clip', 'back'];
  const setVars = (el, values) => Object.entries(values).forEach(([k, v]) => {
    if (el.style.getPropertyValue(`--tdm-float-${k}`) !== v) el.style.setProperty(`--tdm-float-${k}`, v);
  });

  function isMisplaced(el) {
    const own = getComputedStyle(el);
    if (own.position !== 'fixed') return false;
    const r = el.getBoundingClientRect();
    const { width, height } = view();
    const off = (a, b) => Math.abs(a - parseFloat(b)) > 2;
    if (off(r.left, own.left) || off(r.top, own.top) || off(width - r.right, own.right) || off(height - r.bottom, own.bottom)) return true;
    const hit = el.getRootNode().elementFromPoint((Math.max(0, r.left) + Math.min(width, r.right)) / 2, (Math.max(0, r.top) + Math.min(height, r.bottom)) / 2);
    return !!hit && !el.contains(hit) && !hit.contains(el) && !hit.closest('[data-tdm-float], tdm-overlay');
  }

  // The top layer ignores every box around the element.
  function raise(el) {
    if (canShow(el) && isMisplaced(el)) show(el);
  }
  const canShow = (el) => el instanceof HTMLElement && !el.hasAttribute('popover') && el.localName !== 'dialog';
  function show(el) {
    el.setAttribute('popover', 'manual');
    el.setAttribute('data-tdm-raised', '');
    el.showPopover();
  }

  const isMedia = (el) => el.matches('img, video, iframe, canvas, svg, embed, object')
    || !!el.querySelector('video, iframe') || (!!el.querySelector('img, canvas') && !el.textContent.trim());

  function keepsRatio({ el, edit: { props } }) {
    const choice = float.geometry(props)[float.RATIO];
    return choice ? choice === 'keep' : isMedia(el);
  }

  function markLifted(item, height) {
    const marks = [item.bare && 'bare', item.back && 'backed', height && !isMedia(item.el) && 'sized'].filter(Boolean).join(' ');
    if (item.el.getAttribute('data-tdm-float') !== marks) item.el.setAttribute('data-tdm-float', marks);
  }

  function alphaOf(color) {
    if (color === 'transparent') return 0;
    const [, a, b] = /^rgba\(.*,\s*([\d.]+)\)$|\/\s*([\d.]+)\)$/.exec(color) || [];
    return Number(a ?? b ?? 1);
  }

  // Over other content a see-through window would be hard to read, so it takes along the color it was on.
  function giveBackground(item) {
    const { el, edit } = item;
    if (!item.lifted || item.mode !== 'window') return;
    const marks = el.getAttribute('data-tdm-float');
    if (item.back) el.setAttribute('data-tdm-float', marks.replace('backed', ''));
    const own = getComputedStyle(el).backgroundColor;
    const alpha = alphaOf(own);
    const isChosen = 'background-color' in edit.props || (!edit.cssOff && /background/.test(edit.css));
    item.back = '';
    if (alpha < 1 && !isChosen) {
      let node = parentOf(item.space || el);
      while (node && alphaOf(getComputedStyle(node).backgroundColor) < 0.5) node = parentOf(node);
      const behind = node ? `rgb(from ${getComputedStyle(node).backgroundColor} r g b / 1)` : 'Canvas';
      item.back = alpha ? `color-mix(in srgb, rgb(from ${own} r g b / 1) ${Math.round(alpha * 100)}%, ${behind})` : behind;
      setVars(el, { back: item.back });
    } else el.style.removeProperty('--tdm-float-back');
    markLifted(item, float.geometry(edit.props).height);
  }
  let recolor = [];
  // The page may get its dark colors only after a popout is in place.
  function recolorSoon() {
    recolor.forEach(clearTimeout);
    recolor = [100, 600, 2500].map((ms) => setTimeout(() => items.forEach(giveBackground), ms));
  }

  // mode "window" has a bar and a corner, "above" stays at its place on the page.
  function lift(item, rect, values, mode = 'window') {
    item.mode = mode;
    const { el } = item;
    const own = getComputedStyle(el);
    // A box held open by padding would grow with the window.
    item.bare = parseFloat(own.paddingTop) + parseFloat(own.paddingBottom) > rect.height / 2;
    item.space = keepSpace(el, rect);
    item.lifted = true;
    item.size = { width: rect.width, height: rect.height };
    setVars(el, values);
    markLifted(item, float.geometry(item.edit.props).height);
    if (mode === 'above') show(el);
    else {
      giveBackground(item);
      raise(el);
      item.bar = createBar(item);
    }
  }

  function drop(item) {
    const { el } = item;
    if (!item.lifted) return;
    item.lifted = false;
    item.back = '';
    item.scaled = null;
    clearTimeout(item.fit);
    if (el.hasAttribute('data-tdm-raised')) {
      if (el.matches(':popover-open')) el.hidePopover();
      el.removeAttribute('popover');
      el.removeAttribute('data-tdm-raised');
    }
    el.removeAttribute('data-tdm-float');
    for (const name of VARS) el.style.removeProperty(`--tdm-float-${name}`);
    item.space?.remove();
    item.space = null;
    item.bar?.remove();
    item.bar = null;
    if (item.mode === 'window' && float.geometry(item.edit.props).width) remeasure();
  }

  // Players such as YouTube's fit their video only when the window changes.
  const remeasure = () => setTimeout(() => dispatchEvent(new Event('resize')));

  function forget(item) {
    drop(item);
    for (const [node, name] of item.marked || []) node.removeAttribute(name);
    items.delete(item.el);
  }

  function placePopout(item) {
    const { el } = item;
    if (!item.lifted) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return; // Not loaded yet.
      item.size = { width: rect.width, height: rect.height };
      lift(item, rect, popoutVars(item));
      remeasure();
      item.fit = setTimeout(fitVideo, 500, item);
    } else {
      setVars(el, popoutVars(item));
      markLifted(item, item.edit.props.height);
    }
    item.bar.follow();
  }

  // Some players have a smallest size and would be cut off, so they get it and are scaled down as a whole.
  function fitVideo(item) {
    const inner = item.el.querySelector('video')?.offsetWidth || 0;
    const shown = item.el.offsetWidth;
    if (item.kind !== 'popout' || !item.lifted || item.dragging || item.scaled || inner <= shown + 2 || inner > shown * 4) return;
    item.scaled = { width: inner, by: shown / inner };
    placePopout(item);
    remeasure();
  }

  function popoutVars({ size: { width, height }, scaled, edit: { props } }) {
    const wide = props.width && CSS.supports('width', `min(${props.width}, 1px)`) ? props.width : `${width}px`;
    return {
      inset: float.SIDES.map((side) => props[side] || 'auto').join(' '),
      scale: scaled ? `scale(${scaled.by.toFixed(4)})` : 'none',
      origin: `${props.left ? 'left' : 'right'} ${props.top ? 'top' : 'bottom'}`,
      ...(props.height ? {
        width: scaled ? `${scaled.width}px` : `min(${wide}, 100vw)`,
        height: scaled ? `calc(${props.height} / ${scaled.by.toFixed(4)})` : `min(${props.height}, 100vh)`,
        ratio: 'auto',
      } : {
        width: scaled ? `${scaled.width}px` : `min(${wide}, 100vw, ${((90 * width) / height).toFixed(2)}vh)`,
        height: 'auto',
        ratio: `auto ${width} / ${height}`,
      }),
      z: `${2147483000 + Math.sign(Math.trunc(Number(props['z-index'] || 0) / 100) || Math.min(0, Number(props['z-index'] || 0)))}`, // To front, To back
    };
  }

  function createBar(item) {
    const { el } = item;
    const host = document.createElement('tdm-overlay');
    host.setAttribute('popover', 'manual');
    style(host, {
      all: 'initial', position: 'fixed', inset: 'auto', 'z-index': '2147483647', display: 'flex', gap: '2px', padding: '2px', margin: '0',
      border: '1px solid #455574', 'border-radius': '6px', background: '#141b24', opacity: '.75',
    });
    const shadow = host.attachShadow({ mode: 'closed' });
    const button = (text, title, cursor) => {
      const made = document.createElement('button');
      Object.assign(made, { textContent: text, title, type: 'button' });
      style(made, { all: 'initial', cursor, padding: '2px 8px', 'border-radius': '4px', font: '12px/18px system-ui, sans-serif', color: '#93a4c3', 'user-select': 'none', 'touch-action': 'none' });
      made.addEventListener('focus', () => style(made, { outline: made.matches(':focus-visible') ? '2px solid #54b0fd' : 'none' }));
      made.addEventListener('blur', () => style(made, { outline: 'none' }));
      return made;
    };
    const grip = button('⠿ Move', 'Drag to move, or use the arrow keys', 'grab');
    const back = button('×', 'Put it back into the page', 'pointer');
    back.setAttribute('aria-label', back.title);
    const pin = button('Pin', 'Always show these bars. Otherwise they appear while the mouse is on a popout or you hold Ctrl', 'pointer');
    const ratio = button('▭ Ratio', 'Keep the aspect ratio while resizing', 'pointer');
    shadow.append(grip, ratio, pin, back);
    host.addEventListener('pointerenter', () => style(host, { opacity: '1' }));
    host.addEventListener('pointerleave', () => style(host, { opacity: '.75' }));
    // A page must not take a click here for one outside of its player.
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'keydown']) host.addEventListener(type, (e) => e.stopPropagation());

    const handle = document.createElement('tdm-overlay');
    handle.setAttribute('popover', 'manual');
    style(handle, {
      all: 'initial', position: 'fixed', inset: 'auto', 'z-index': '2147483647', display: 'block', width: '18px', height: '18px',
      'box-sizing': 'border-box', margin: '0', padding: '0', background: 'transparent', opacity: '.75',
    });
    const corners = button('', 'Drag to resize, or use the arrow keys', 'nwse-resize');
    corners.setAttribute('aria-label', corners.title);
    style(corners, { display: 'block', width: '18px', height: '18px', margin: '-4px', padding: '0' });
    handle.attachShadow({ mode: 'closed' }).append(corners);
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'keydown']) handle.addEventListener(type, (e) => e.stopPropagation());
    let corner = { left: false, top: false };
    let sizing = null; // { start, x, y, size }, x and y from the pointer to the corner

    let drag = null;
    let visible = false;
    let hovered = false;
    for (const part of [host, handle]) {
      part.addEventListener('pointerenter', () => { hovered = true; });
      part.addEventListener('pointerleave', () => { hovered = false; });
    }
    const follow = () => {
      if (!visible) return;
      const r = el.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = host;
      const limit = view();
      const top = r.top >= height + 2 ? r.top - height - 2 : r.bottom + height + 2 <= limit.height ? r.bottom + 2 : r.top + 2;
      style(host, { left: `${Math.max(0, Math.min(r.left, limit.width - width))}px`, top: `${Math.max(0, top)}px` });
      style(pin, { color: always ? '#54b0fd' : '#93a4c3', background: always ? '#283347' : 'transparent' });
      pin.setAttribute('aria-pressed', always);
      const keeps = keepsRatio(item);
      ratio.setAttribute('aria-pressed', keeps);
      style(ratio, { color: keeps ? '#54b0fd' : '#93a4c3', background: keeps ? '#283347' : 'transparent' });
      // The corner that points into the window, there is room to grow.
      if (!sizing) corner = { left: r.left > limit.width - r.right, top: r.top > limit.height - r.bottom };
      const x = corner.left ? r.left : r.right - 18;
      const y = corner.top ? r.top : r.bottom - 18;
      const cursor = corner.left === corner.top ? 'nwse-resize' : 'nesw-resize';
      style(handle, {
        left: `${Math.max(0, Math.min(x, limit.width - 18))}px`, top: `${Math.max(0, Math.min(y, limit.height - 18))}px`, cursor,
        [`border-${corner.top ? 'top' : 'bottom'}`]: '4px solid #54b0fd', [`border-${corner.top ? 'bottom' : 'top'}`]: '4px solid transparent',
        [`border-${corner.left ? 'left' : 'right'}`]: '4px solid #54b0fd', [`border-${corner.left ? 'right' : 'left'}`]: '4px solid transparent',
      });
      style(corners, { cursor });
    };
    const moveTo = (left, top) => {
      const { width, height } = el.getBoundingClientRect();
      const limit = view();
      const x = Math.max(0, Math.min(left, limit.width - width));
      const y = Math.max(0, Math.min(top, limit.height - height));
      setVars(el, { inset: `${y}px auto auto ${x}px`, origin: 'left top', move: 'none' });
      follow();
    };
    const send = (to) => {
      item.edit = { ...item.edit, props: float.move(item.edit.props, to) };
      if (item.kind === 'popout') placePopout(item);
      else placeSticks();
      browser.runtime.sendMessage({ type: 'popout', id: item.edit.id, to });
    };
    // start: the box before, its corner opposite to the handle stays where it is.
    const resizeTo = (start, x, y) => {
      const limit = view();
      const fixed = { x: corner.left ? start.right : start.left, y: corner.top ? start.bottom : start.top };
      const room = { width: corner.left ? fixed.x : limit.width - fixed.x, height: corner.top ? fixed.y : limit.height - fixed.y };
      const shape = keepsRatio(item) ? start.width / start.height : 0;
      const byWidth = shape && isMedia(el) && !float.geometry(item.edit.props).height; // its height follows, also once a better picture has loaded
      let width = Math.max(120, Math.min(corner.left ? fixed.x - x : x - fixed.x, room.width));
      let height = Math.max(40, Math.min(corner.top ? fixed.y - y : y - fixed.y, room.height));
      if (shape) {
        width = Math.min(width, room.height * shape);
        height = width / shape;
      }
      const size = { width: `${Math.round(width)}px`, ...(byWidth ? {} : { height: `${Math.round(height)}px` }) };
      setVars(el, {
        inset: `${corner.top ? fixed.y - height : fixed.y}px auto auto ${corner.left ? fixed.x - width : fixed.x}px`, origin: 'left top', move: 'none',
        ...(item.scaled ? { scale: `scale(${(width / item.scaled.width).toFixed(4)})`, height: byWidth ? 'auto' : `${(height * item.scaled.width) / width}px` }
          : { width: size.width, height: size.height || 'auto' }),
        ratio: byWidth ? `auto ${shape}` : 'auto',
      });
      if (!byWidth) markLifted(item, size.height);
      follow();
      return size;
    };
    const saveSize = (size) => {
      const inner = item.scaled?.width;
      item.scaled = inner > parseFloat(size.width) ? { width: inner, by: parseFloat(size.width) / inner } : null;
      send({ ...float.sides(el.getBoundingClientRect(), view()), ...size });
      remeasure();
      if (!item.scaled) item.fit = setTimeout(fitVideo, 500, item);
    };
    const save = () => send(float.sides(el.getBoundingClientRect(), view()));
    grip.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const r = el.getBoundingClientRect();
      drag = { x: e.clientX - r.left, y: e.clientY - r.top, moved: false };
      item.dragging = true;
      grip.setPointerCapture(e.pointerId);
      style(grip, { cursor: 'grabbing' });
    });
    grip.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.moved = true;
      moveTo(e.clientX - drag.x, e.clientY - drag.y);
    });
    grip.addEventListener('lostpointercapture', () => {
      const moved = drag?.moved;
      drag = null;
      item.dragging = false;
      style(grip, { cursor: 'grab' });
      if (moved) save();
    });
    grip.addEventListener('keydown', (e) => {
      const [x, y] = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key] || [];
      if (x === undefined) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      moveTo(r.left + x, r.top + y);
      save();
    });
    pin.addEventListener('click', () => {
      always = !always;
      if (!always) holdKey(false); // Stays for a moment.
      showBars();
      browser.runtime.sendMessage({ type: 'bars', always });
    });
    ratio.addEventListener('click', () => {
      const keep = !keepsRatio(item);
      // A stretched video or picture gets its own shape back, anything else keeps the one it has now.
      send({ [float.RATIO]: keep ? 'keep' : 'free', ...(keep && isMedia(el) ? { height: '' } : {}) });
      follow();
      remeasure();
    });
    corners.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const start = el.getBoundingClientRect();
      sizing = { start, x: (corner.left ? start.left : start.right) - e.clientX, y: (corner.top ? start.top : start.bottom) - e.clientY };
      item.dragging = true;
      corners.setPointerCapture(e.pointerId);
    });
    corners.addEventListener('pointermove', (e) => {
      if (sizing) sizing.size = resizeTo(sizing.start, e.clientX + sizing.x, e.clientY + sizing.y);
    });
    corners.addEventListener('lostpointercapture', () => {
      const size = sizing?.size;
      sizing = null;
      item.dragging = false;
      if (size) saveSize(size);
    });
    corners.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -20, ArrowDown: -20, ArrowRight: 20, ArrowUp: 20 }[e.key];
      if (!by) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      saveSize(resizeTo(r, corner.left ? r.left - by : r.right + by, corner.top ? r.top - by : r.bottom + by));
    });
    back.addEventListener('click', () => {
      forget(item);
      wanted = wanted.filter((edit) => edit.id !== item.edit.id);
      browser.runtime.sendMessage({ type: 'popout', id: item.edit.id, to: null });
    });

    document.documentElement.append(handle, host);
    handle.showPopover();
    host.showPopover();
    let near = false; // the mouse is on the popout, or was a moment ago
    let leaving = 0;
    const display = () => {
      const on = always || held || near;
      visible = on;
      style(host, { display: on ? 'flex' : 'none' });
      style(handle, { display: on ? 'block' : 'none' });
      follow();
    };
    const enter = () => {
      clearTimeout(leaving);
      if (near) return;
      near = true;
      display();
    };
    const leave = () => {
      clearTimeout(leaving);
      leaving = setTimeout(() => {
        if (hovered || item.dragging) return leave();
        near = false;
        display();
      }, 700);
    };
    const hover = new AbortController();
    if (item.kind === 'popout') {
      el.addEventListener('pointerenter', enter, hover);
      el.addEventListener('pointerleave', leave, hover);
    }
    display();
    const sizes = new ResizeObserver(follow);
    sizes.observe(el);
    return {
      follow,
      display,
      inUse: () => hovered || item.dragging,
      remove() {
        clearTimeout(leaving);
        hover.abort();
        sizes.disconnect();
        host.remove();
        handle.remove();
      },
    };
  }

  // Whatever scrolled past the top although it should stick there is held by us. Below other stuck elements.
  function placeSticks() {
    const taken = [];
    const sticks = [...items.values()].filter((item) => item.kind === 'stick')
      .sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const measured = sticks.map((item) => {
      const rect = (item.space || item.el).getBoundingClientRect();
      if (item.space) return { item, rect };
      const [x = 0, y = 0] = (item.edit.props.translate || '').split(' ').map(parseFloat); // added again once it is held
      return { item, rect: new DOMRect(rect.x - x, rect.y - y, rect.width, rect.height) };
    });
    // Of several with one selector, such as headings, only the last one that passed stays.
    const last = new Map();
    const start = ({ top, scroller }) => top + Math.max(0, scroller?.getBoundingClientRect().top ?? 0);
    // Where the page itself holds an element, it may or may not have passed. lift tells.
    const hasPassed = ({ space, alone, scroller }, top, limit) => top < limit - 0.5 || (!space && alone && top <= limit + 0.5 && (scroller || document.scrollingElement).scrollTop > 0);
    for (const { item, rect } of measured) if (rect.height && hasPassed(item, rect.top, start(item))) last.set(item.edit.id, item);
    for (const { item, rect } of measured) {
      if (item.dragging) continue;
      const below = taken.filter((t) => t.left < rect.right && t.right > rect.left).map((t) => t.bottom);
      const limit = Math.max(start(item), ...below);
      const passed = rect.height > 0 && hasPassed(item, rect.top, limit);
      const { width, height, [float.RATIO]: ratio, ...sides } = float.geometry(item.edit.props);
      const placed = Object.keys(sides).length > 0;
      let held = passed && (last.get(item.edit.id) || item) === item;
      if (held) {
        if (item.lifted && item.mode !== 'window') drop(item);
        const values = {
          inset: placed ? float.SIDES.map((side) => sides[side] || 'auto').join(' ') : `${limit}px auto auto ${rect.left}px`,
          width: width ? `min(${width}, 100vw)` : `${rect.width}px`,
          height: width ? height || 'auto' : `${rect.height}px`,
          ratio: width && !height ? `auto ${rect.width} / ${rect.height}` : 'auto',
          move: placed ? 'none' : item.edit.props.translate || 'none',
          z: item.edit.props['z-index'] || '100',
        };
        if (item.lifted) {
          setVars(item.el, values);
          markLifted(item, height);
        } else {
          lift(item, rect, values);
          if (item.space?.getBoundingClientRect().top >= limit - 0.5) {
            drop(item);
            held = false;
          } else if (width) remeasure();
        }
        item.bar?.follow();
      } else placeAbove(item);
      const now = item.el.getBoundingClientRect();
      if (held ? !placed : Math.abs(rect.top - start(item)) < 1) taken.push({ left: now.left, right: now.right, bottom: now.bottom });
    }
    shiftOthers(taken);
  }

  // What the page itself keeps at the top, such as menus and headings. It moves down below our stuck elements.
  const others = new Map(); // element -> the top the page gives it
  let searched = { at: -Infinity, cost: 0, timer: 0 };

  function isOther(el, own) {
    if (own.position === 'sticky') return own.top.endsWith('px');
    if (own.position !== 'fixed' || !own.top.endsWith('px')) return false;
    const r = el.getBoundingClientRect();
    const { width, height } = view();
    const covers = r.width > width * 0.9 && r.height > height * 0.9; // dialogs and what is behind them
    return r.width > 0 && r.top < 160 && !covers && !el.closest('dialog, [role=dialog], [aria-modal=true]');
  }

  function findOthers() {
    const since = performance.now() - searched.at;
    const pause = Math.max(400, searched.cost * 40);
    if (since < pause) {
      searched.timer ||= setTimeout(() => { searched.timer = 0; schedule(); }, pause - since);
      return;
    }
    const start = performance.now();
    const ours = [...items.values()].flatMap((item) => [item.el, item.space].filter(Boolean));
    const found = new Set();
    for (const el of document.body?.querySelectorAll('*') || []) {
      const own = getComputedStyle(el);
      if (own.position !== 'sticky' && own.position !== 'fixed') continue;
      if (el.localName === 'tdm-overlay' || ours.some((mine) => mine.contains(el) || el.contains(mine))) continue;
      const moved = el.hasAttribute('data-tdm-below');
      if (!moved && !isOther(el, own)) continue;
      found.add(el);
      if (!moved) others.set(el, parseFloat(own.top));
    }
    for (const el of [...others.keys()]) if (!found.has(el)) release(el);
    searched = { at: performance.now(), cost: performance.now() - start, timer: 0 };
  }

  function unshift(el) {
    if (!el.hasAttribute('data-tdm-below')) return;
    el.removeAttribute('data-tdm-below');
    el.style.removeProperty('--tdm-below');
  }
  function release(el) {
    unshift(el);
    others.delete(el);
  }

  function shiftOthers(taken) {
    if (!taken.length) {
      for (const el of others.keys()) unshift(el);
      return;
    }
    findOthers();
    const moves = [...others].map(([el, top]) => {
      const rect = el.getBoundingClientRect();
      const scroller = getComputedStyle(el).position === 'sticky' ? scrollerOf(el) : null;
      const start = Math.max(0, scroller?.getBoundingClientRect().top ?? 0);
      const bottoms = taken.filter((t) => t.left < rect.right - 1 && t.right > rect.left + 1).map((t) => t.bottom);
      return [el, top, Math.max(0, ...bottoms) - start];
    });
    for (const [el, top, by] of moves) {
      if (by <= 0) {
        unshift(el);
        continue;
      }
      const value = `${Math.round((top + by) * 10) / 10}px`;
      if (el.style.getPropertyValue('--tdm-below') !== value) el.style.setProperty('--tdm-below', value);
      el.setAttribute('data-tdm-below', '');
    }
  }

  function isLayer(el) {
    const own = getComputedStyle(el);
    const inFlex = /flex|grid/.test(el.parentElement ? getComputedStyle(el.parentElement).display : '');
    return (own.zIndex !== 'auto' && (own.position !== 'static' || inFlex)) || /fixed|sticky/.test(own.position) || own.opacity !== '1'
      || [own.transform, own.translate, own.rotate, own.scale, own.filter, own.backdropFilter, own.perspective, own.clipPath, own.maskImage].some((v) => v && v !== 'none')
      || own.mixBlendMode !== 'normal' || own.isolation === 'isolate' || /transform|opacity|filter|perspective|translate|rotate|scale|z-index/.test(own.willChange)
      || /paint|layout|strict|content/.test(own.contain);
  }

  function shiftOf({ edit: { props } }) {
    const [x = 0, y = 0] = (props.translate || '').split(' ').map(parseFloat);
    return { x, y };
  }

  // Boxes of the page cut off what is inside, and their layers cover it. So it is shown above all of them.
  function placeAbove(item) {
    const { el, scroller } = item;
    const level = float.level(item.edit.props);
    if (item.lifted && item.mode !== 'above') drop(item);
    if (level !== 'front' && level !== 'moved') return drop(item);
    const shift = shiftOf(item);
    const measured = (item.space || el).getBoundingClientRect();
    const rect = item.space ? measured : new DOMRect(measured.x - shift.x, measured.y - shift.y, measured.width, measured.height);
    if (level === 'moved') {
      // Outside of its parent it may be cut off or covered.
      let parent = parentOf(item.space || el);
      while (parent && /^(?:inline|contents)$/.test(getComputedStyle(parent).display)) parent = parentOf(parent);
      const around = parent?.getBoundingClientRect();
      const [left, top] = [rect.left + shift.x, rect.top + shift.y];
      const isInside = !around || (left >= around.left - 1 && top >= around.top - 1 && left + rect.width <= around.right + 1 && top + rect.height <= around.bottom + 1);
      if (isInside) return drop(item);
    }
    if (!item.lifted && !canShow(el)) return;
    if (item.lifted && !item.space) return; // fixed in the window
    if (!rect.width || !rect.height) return drop(item);
    const fixed = !item.space && getComputedStyle(el).position === 'fixed';
    let clip = 'none';
    if (scroller) {
      const box = scroller.getBoundingClientRect();
      // A moved element may leave the scrolled area, but goes away together with its place in there.
      const gone = rect.bottom <= box.top || rect.top >= box.bottom || rect.right <= box.left || rect.left >= box.right;
      if (level === 'moved' || shift.x || shift.y) clip = gone ? 'inset(50%)' : 'none';
      else clip = `inset(${[box.top - rect.top, rect.right - box.right, rect.bottom - box.bottom, box.left - rect.left].map((n) => `${Math.max(0, n)}px`).join(' ')})`;
    }
    const values = {
      position: fixed ? 'fixed' : 'absolute', inset: `${rect.top + (fixed ? 0 : scrollY)}px auto auto ${rect.left + (fixed ? 0 : scrollX)}px`,
      width: `${rect.width}px`, height: 'auto', min: `${rect.height}px`, ratio: 'auto', z: '9999', clip, move: item.edit.props.translate || 'none',
    };
    if (item.lifted) setVars(el, values);
    else lift(item, rect, values, 'above');
  }

  // Behind everything as far out as nothing paints a background over it.
  function placeBack(item) {
    const marked = [];
    const mark = (node, name) => marked.push([node, name]);
    let node = item.el.parentElement;
    for (; node && node !== document.body; node = node.parentElement) {
      const own = getComputedStyle(node);
      if (own.backgroundImage !== 'none' || !/^transparent$|[,/] 0\)$/.test(own.backgroundColor)) break;
      const wasLowered = item.marked?.some(([el, name]) => el === node && name === 'data-tdm-lower');
      if (!wasLowered && !isLayer(node)) continue;
      // A layer with other content would take that along.
      const alone = [...node.children].filter((child) => child.getBoundingClientRect().height).length === 1;
      if (!alone || (own.position === 'static' && own.zIndex === 'auto')) break;
      mark(node, 'data-tdm-lower');
    }
    if (node) mark(node, 'data-tdm-ground');
    for (const [el, name] of item.marked || []) if (!marked.some((m) => m[0] === el && m[1] === name)) el.removeAttribute(name);
    for (const [el, name] of marked) if (!el.hasAttribute(name)) el.setAttribute(name, '');
    item.marked = marked;
  }

  function place() {
    request = 0;
    placeSticks();
    for (const item of items.values()) if (item.kind === 'front' || item.kind === 'moved') placeAbove(item);
    for (const item of items.values()) if (item.kind === 'popout' && !item.dragging) placePopout(item);
  }
  const schedule = () => { request ||= requestAnimationFrame(place); };
  const onResize = ({ isTrusted }) => {
    if (!isTrusted) return; // ours, see remeasure
    for (const item of items.values()) {
      if (item.kind !== 'popout') drop(item); // Its width may be another one now.
      else if (item.scaled) {
        item.scaled = null;
        item.fit = setTimeout(fitVideo, 500, item);
      }
    }
    schedule();
  };

  function update() {
    timer = 0;
    const seen = new Set();
    for (const edit of wanted) {
      const kind = float.kind(edit);
      const matches = find(edit.selector);
      // A popout is a single thing, even if the selector fits several.
      for (const el of kind === 'popout' ? matches.slice(0, 1) : matches.slice(0, 50)) {
        if (seen.has(el)) continue;
        seen.add(el);
        let item = items.get(el);
        if (item && item.kind !== kind) {
          forget(item);
          item = null;
        }
        if (item && item.edit.props.width !== edit.props.width && !item.dragging) {
          item.scaled = item.scaled?.width > parseFloat(edit.props.width) ? { width: item.scaled.width, by: parseFloat(edit.props.width) / item.scaled.width } : null;
          item.fit = setTimeout(fitVideo, 500, item);
        }
        // Measured again with its new size. Moving does not change that.
        const looks = ({ props: { translate, [float.STUCK]: stuck, ...props }, css, cssOff }) => JSON.stringify([props, css, cssOff]);
        if (item?.lifted && kind !== 'popout' && !item.dragging && looks(item.edit) !== looks(edit)) drop(item);
        const alone = matches.length === 1;
        const top = /^[\d.]+(?:px)?$/.test(edit.props.top) ? parseFloat(edit.props.top) : 0;
        if (item) Object.assign(item, item.dragging ? {} : { edit, top, alone });
        else items.set(el, { el, edit, kind, alone, top, scroller: kind === 'popout' ? null : scrollerOf(el) });
      }
    }
    for (const item of [...items.values()]) if (!seen.has(item.el) || !item.el.isConnected) forget(item);
    for (const item of items.values()) if (item.kind === 'back') placeBack(item);
    place();
  }

  const bars = () => [...items.values()].map((item) => item.bar).filter(Boolean);
  const showBars = () => bars().forEach((bar) => bar.display());

  // Only Ctrl held alone counts, not shortcuts such as Ctrl+C. The bars stay a moment after letting go.
  function holdKey(down) {
    clearTimeout(holdTimer);
    holdTimer = 0;
    if (down && !held) holdTimer = setTimeout(() => { holdTimer = 0; held = true; showBars(); }, 250);
    if (down || !held) return;
    holdTimer = setTimeout(() => {
      holdTimer = 0;
      if (bars().some((bar) => bar.inUse())) return holdKey(false);
      held = false;
      showBars();
    }, 1500);
  }
  function onKey(e) {
    if (!e.isTrusted || e.repeat) return;
    if (e.key === 'Control') holdKey(e.type === 'keydown');
    else if (!held && holdTimer) holdKey(false);
  }
  const onPointer = (e) => { // while the keyboard is in the sidebar
    if (e.ctrlKey ? !held && !holdTimer : held !== !!holdTimer) holdKey(e.ctrlKey);
  };
  const onBlur = () => holdKey(false);
  // After a click on an embedded video its frame gets the keys.
  if (!isTop) {
    for (const type of ['keydown', 'keyup']) {
      addEventListener(type, (e) => {
        if (!e.isTrusted || e.repeat || !(e.key === 'Control' || e.ctrlKey)) return;
        browser.runtime.sendMessage({ type: 'hold', down: e.key === 'Control' && type === 'keydown' }).catch(() => {});
      }, { capture: true });
    }
  }

  function watch(on) {
    if (on === !!observer) return;
    if (!on) {
      observer.disconnect();
      observer = null;
      clearTimeout(timer);
      clearTimeout(searched.timer);
      searched = { at: -Infinity, cost: 0, timer: 0 };
      removeEventListener('scroll', schedule, { capture: true });
      removeEventListener('resize', onResize);
      for (const type of ['keydown', 'keyup']) removeEventListener(type, onKey, { capture: true });
      removeEventListener('pointermove', onPointer, { capture: true });
      removeEventListener('blur', onBlur);
      removeEventListener('load', schedule, { capture: true });
      return;
    }
    observer = new MutationObserver(() => { timer ||= setTimeout(update, 300); });
    observer.observe(document, { childList: true, subtree: true });
    addEventListener('scroll', schedule, { capture: true, passive: true });
    addEventListener('resize', onResize);
    for (const type of ['keydown', 'keyup']) addEventListener(type, onKey, { capture: true });
    addEventListener('pointermove', onPointer, { capture: true, passive: true });
    addEventListener('blur', onBlur);
    addEventListener('load', schedule, { capture: true }); // also pictures and videos
  }

  function sync(state) {
    path = state.path;
    if (always !== state.bars) {
      always = state.bars;
      showBars();
    }
    wanted = state.edits.filter((edit) => {
      const kind = float.kind(edit);
      return kind && (isTop || kind !== 'popout') && rules.matchesPath(edit.path, path);
    });
    watch(wanted.length > 0);
    update();
    recolorSoon();
  }

  TDM.floats = { sync, holdKey };
})();
