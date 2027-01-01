(() => {
  const { selector, wrapper } = TDM;
  const PROPS = [
    'color', 'background-color', 'border-color', 'outline-color', 'fill', 'stroke', 'box-shadow',
    'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'padding', 'margin',
    'font-size', 'border-radius', 'display', 'position', 'top', 'right', 'bottom', 'left',
    'border-width', 'border-style', 'z-index', 'overflow', 'opacity', 'visibility',
  ];
  const BLOCKED = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick', 'dblclick', 'contextmenu', 'touchstart', 'touchend', 'submit'];

  // Pages must not react to hovering either, or temporary hover classes end up in the selector.
  const HOVER = ['mouseover', 'mouseenter', 'mouseleave', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'pointermove'];

  let picking = false;
  let lastPicked = null;
  let hinted = null;
  let marker = null;
  let trail = [];
  let current = null;
  let descent = [];
  let overlay = null;

  function createOverlay() {
    const host = document.createElement('tdm-overlay');
    host.setAttribute('popover', 'manual');
    const css = (el, props) => Object.entries(props).forEach(([k, v]) => el.style.setProperty(k, v, 'important'));
    css(host, {
      all: 'initial', position: 'fixed', inset: '0', width: '100vw', height: '100vh',
      'pointer-events': 'none', 'z-index': '2147483647', background: 'transparent', border: 'none', padding: '0', margin: '0', overflow: 'hidden',
    });
    const shadow = host.attachShadow({ mode: 'closed' });
    const box = document.createElement('tdm-box');
    const label = document.createElement('tdm-label');
    css(box, { position: 'absolute', 'box-sizing': 'border-box', border: '2px solid #61afef', background: 'rgba(97, 175, 239, .2)', 'border-radius': '2px' });
    css(label, {
      position: 'absolute', font: '12px/1.4 ui-monospace, monospace', color: '#abb2bf', background: '#181a1f',
      padding: '2px 6px', 'border-radius': '3px', 'white-space': 'nowrap',
    });
    for (const el of [box, label]) css(el, { display: 'none' });
    shadow.append(box, label);
    document.documentElement.append(host);
    host.showPopover();
    let framed = '';
    return {
      show(el) {
        const r = el.getBoundingClientRect();
        css(box, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        label.textContent = `${selector.named(el)}  ${Math.round(r.width)}×${Math.round(r.height)}`;
        const top = r.top > 26 ? r.top - 24 : Math.min(r.bottom + 4, innerHeight - 24);
        css(label, { display: 'block', left: `${Math.max(0, Math.min(r.left, innerWidth - label.offsetWidth))}px`, top: `${Math.max(0, top)}px` });
      },
      // Around the element and without a fill, so its own colors stay visible. Cut to the view to show all four sides.
      frame(el) {
        const r = el.getBoundingClientRect();
        const [left, top] = [Math.max(0, r.left - 2), Math.max(0, r.top - 2)];
        const [right, bottom] = [Math.min(innerWidth, r.right + 2), Math.min(innerHeight, r.bottom + 2)];
        const place = [left, top, right, bottom].join();
        if (place === framed) return;
        framed = place;
        const visible = r.width > 0 && r.height > 0 && right > left && bottom > top;
        css(box, {
          display: visible ? 'block' : 'none', left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px`,
          border: '2px solid #ff9e3b', background: 'none', 'box-shadow': '0 0 0 1px rgba(0, 0, 0, .5)',
        });
      },
      hide() {
        css(box, { display: 'none' });
        css(label, { display: 'none' });
      },
      fadeIn: () => box.animate({ opacity: [0, 1] }, 180),
      remove: () => host.remove(),
    };
  }

  function elementAt(x, y) {
    let el = document.elementsFromPoint(x, y).find((found) => found.localName !== 'tdm-overlay') || null;
    while (el?.openOrClosedShadowRoot) {
      const inner = el.openOrClosedShadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  }

  // Shapes inside an icon are rarely what is meant; arrow down still reaches them.
  function wholeIcon(el) {
    let icon = el;
    while (icon?.ownerSVGElement) icon = icon.ownerSVGElement;
    return icon;
  }

  const parentOf = (el) => el.parentElement || el.getRootNode().host || null;

  function select(el) {
    current = el;
    if (el) overlay.show(el);
    else overlay.hide();
  }

  function onMove(e) {
    e.stopImmediatePropagation();
    const el = wholeIcon(elementAt(e.clientX, e.clientY));
    descent = [];
    select(el && el.localName !== 'iframe' ? el : null);
  }

  function onLeave(e) {
    e.stopImmediatePropagation();
    if (!e.relatedTarget) select(null);
  }

  function block(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  const stopEvent = (e) => e.stopImmediatePropagation();

  function onClick(e) {
    block(e);
    if (!current) select(wholeIcon(elementAt(e.clientX, e.clientY)));
    if (current) finish(current);
  }

  function key(name) {
    if (name === 'Escape') {
      stop();
      browser.runtime.sendMessage({ type: 'pick-cancelled' }).catch(() => {});
    } else if (!current) return;
    else if (name === 'ArrowUp' && parentOf(current)) {
      descent.push(current);
      select(parentOf(current));
    } else if (name === 'ArrowDown') {
      const next = descent.pop() || current.firstElementChild;
      if (next) select(next);
    } else if (name === 'Enter') finish(current);
  }

  function onKey(e) {
    if (!['Escape', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return;
    block(e);
    key(e.key);
  }

  // Percent heights only work in a container with a definite height. An animation tests that without touching the DOM.
  function canFillHeight(el) {
    const before = el.getBoundingClientRect().height;
    const probe = el.animate([{ minHeight: '100000%' }, { minHeight: '100000%' }], { duration: 1000 });
    const after = el.getBoundingClientRect().height;
    probe.cancel();
    return after > before;
  }

  function place(el) {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { left, top, width, height, view: { width: document.documentElement.clientWidth, height: innerHeight } };
  }
  const measureSelected = () => (lastPicked?.isConnected ? place(lastPicked) : null);

  function describe(el) {
    const style = getComputedStyle(el);
    return {
      box: { ...place(el), canFillHeight: canFillHeight(el) },
      tag: el.localName,
      single: selector.single(el),
      similar: selector.similar(el),
      computed: Object.fromEntries(PROPS.map((p) => [p, style.getPropertyValue(p)])),
    };
  }

  const flatParent = (el) => el.openOrClosedAssignedSlot || parentOf(el);
  const isClear = (color) => /^transparent$|[,/] 0\)$/.test(color);

  function contents(el) {
    const assigned = el.localName === 'slot' ? el.assignedNodes() : [];
    return assigned.length ? assigned : (el.openOrClosedShadowRoot || el).childNodes;
  }

  function shows(node) {
    if (node.nodeType === Node.TEXT_NODE) return !!node.data.trim();
    if (node.nodeType !== Node.ELEMENT_NODE) return false;
    const style = getComputedStyle(node);
    if (style.display === 'contents') return [...contents(node)].some(shows);
    const r = node.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.right + scrollX > 0 && r.bottom + scrollY > 0
      && style.visibility === 'visible' && style.opacity !== '0';
  }

  function isAlone(el, parent) {
    const nodes = contents(parent);
    return nodes.length <= 100 && ![...nodes].some((node) => node !== el && shows(node));
  }

  function colorBehind(el) {
    for (let node = flatParent(el); node; node = flatParent(node)) {
      const color = getComputedStyle(node).backgroundColor;
      if (!isClear(color)) return color;
    }
    return 'rgb(255, 255, 255)';
  }

  function visibleBox(el, style) {
    const color = style.backgroundColor;
    if (style.backgroundImage !== 'none' || (!isClear(color) && color !== colorBehind(el))) return 'background';
    const sides = ['top', 'right', 'bottom', 'left'].filter((side) =>
      parseFloat(style.getPropertyValue(`border-${side}-width`)) && !isClear(style.getPropertyValue(`border-${side}-color`)));
    if (sides.length > 1) return 'border';
    return style.boxShadow === 'none' ? '' : 'shadow';
  }

  function measure(el, style, alone) {
    const { width, height } = el.getBoundingClientRect();
    return {
      width, height, alone,
      position: style.position,
      box: visibleBox(el, style),
      root: el === document.body || el === document.documentElement,
      maxWidth: style.maxWidth.endsWith('px') ? parseFloat(style.maxWidth) : 0,
      clips: /hidden|clip/.test(style.overflow),
    };
  }

  function findHint(el) {
    const elements = [];
    const levels = [];
    let alone = true;
    let node = el;
    for (let i = 0; i < 8 && node !== document.body; i++) {
      const parent = flatParent(node);
      if (!parent || parent === document.documentElement) break;
      const style = getComputedStyle(parent);
      if (/^table-(?:cell|row)/.test(style.display)) break;
      alone = alone && isAlone(node, parent);
      if (style.display !== 'contents') {
        elements.push(parent);
        levels.push(measure(parent, style, alone));
      }
      node = parent;
    }
    const hint = wrapper.suggest(measure(el, getComputedStyle(el), true), levels, {
      view: { width: innerWidth, height: innerHeight }, framed: window !== window.top,
    });
    return hint && { reason: hint.reason, el: elements[hint.index] || null };
  }

  function finish(el, jumped = false, reopened = '') {
    const info = describe(el);
    const hint = findHint(el);
    hinted = hint?.el;
    Object.assign(info, { hint: hint?.reason, jumped, reopened, atFrameTop: !parentInFrame(el), atPageTop: window === window.top && !parentInFrame(el) });
    lastPicked = el;
    stop();
    browser.runtime.sendMessage({ type: 'picked', info }).catch(() => {});
  }

  function flash(el, ms = 1200) {
    const shown = createOverlay();
    shown.show(el);
    setTimeout(shown.remove, ms);
    return shown;
  }

  // The time limit covers a sidebar that is closed while its button is hovered.
  function outline(el) {
    marker?.remove();
    marker = el ? flash(el, 5000) : null;
  }

  // The selected element can be dragged on the page itself. A click without moving still belongs to the page.
  function letDrag(el, port) {
    const listening = new AbortController();
    const on = (type, act) => window.addEventListener(type, act, { capture: true, signal: listening.signal });
    let press = null; // { x, y, scroll, moved }
    const hits = (e) => e.composedPath().includes(el);
    const isField = (e) => !!e.target.closest?.('input, textarea, select, [contenteditable=""], [contenteditable=true]');
    const onEdge = ({ target, clientX, clientY }) => { // scrollbars, and the corner that resizes text fields
      const r = target.getBoundingClientRect?.();
      if (!r || !/auto|scroll/.test(getComputedStyle(target).overflow + (target.localName === 'textarea' ? 'auto' : ''))) return false;
      return clientX > r.right - 16 || (clientY > r.bottom - 16 && target.scrollWidth > target.clientWidth);
    };
    const end = () => {
      if (press?.moved) port.postMessage({ type: 'drag', phase: 'end' });
      press = null;
    };
    on('pointerdown', (e) => {
      if (picking || e.button || e.pointerType === 'touch' || !e.isTrusted || !hits(e) || onEdge(e)) return;
      const inView = getComputedStyle(el).position === 'fixed';
      press = { x: e.clientX, y: e.clientY, scroll: () => (inView ? [0, 0] : [scrollX, scrollY]), moved: false };
      press.from = press.scroll();
    });
    on('mousedown', (e) => { if (press && !isField(e)) e.preventDefault(); });
    on('dragstart', (e) => { if (press) e.preventDefault(); });
    on('pointermove', (e) => {
      if (!press) return;
      if (!e.buttons) return end();
      const [left, top] = press.scroll();
      const [x, y] = [e.clientX - press.x + left - press.from[0], e.clientY - press.y + top - press.from[1]];
      if (!press.moved) {
        if (Math.hypot(x, y) < 5) return;
        press.moved = true;
        getSelection()?.removeAllRanges();
        port.postMessage({ type: 'drag', phase: 'start' });
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      port.postMessage({ type: 'drag', phase: 'move', x, y });
    });
    on('pointerup', (e) => {
      if (!press?.moved) return end();
      end();
      const swallow = (click) => {
        click.preventDefault();
        click.stopImmediatePropagation();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 50);
    });
    on('pointercancel', end);
    el.setAttribute('data-tdm-grab', '');
    return () => {
      end();
      listening.abort();
      el.removeAttribute('data-tdm-grab');
    };
  }

  // Stays until the sidebar lets go of the port, which also happens when it is closed.
  function frameSelected(port) {
    const el = lastPicked;
    if (!el) return;
    const shown = createOverlay();
    let request = 0;
    const follow = () => {
      shown.frame(el);
      request = requestAnimationFrame(follow);
    };
    follow();
    shown.fadeIn();
    const release = /^(?:html|body)$/.test(el.localName) ? () => {} : letDrag(el, port);
    port.onDisconnect.addListener(() => {
      release();
      cancelAnimationFrame(request);
      shown.remove();
    });
  }

  function pickAgain(el) {
    outline(null);
    finish(el, true);
    flash(el);
  }

  function reopen(text) {
    const [el] = selector.query(text);
    if (!el) return;
    el.scrollIntoView({ block: 'nearest' });
    trail = [];
    finish(el, false, text);
    flash(el);
  }

  // null = this frame ends here, the parent has to be looked up in the frame around it
  function parentInFrame(el) {
    const parent = el && parentOf(el);
    return window !== window.top && parent === document.documentElement ? null : parent;
  }

  function pickParent() {
    const parent = parentInFrame(lastPicked);
    if (!parent && window === window.top) return false;
    trail.push(lastPicked);
    if (!parent) return false;
    pickAgain(parent);
    return true;
  }

  function findFrame(frameId) {
    return selector.deepRoots(document).flatMap((root) => [...root.querySelectorAll('iframe, frame')])
      .find((frame) => browser.runtime.getFrameId(frame) === frameId);
  }

  function pickFrame(frameId) {
    const frame = findFrame(frameId);
    if (frame) pickAgain(frame);
  }

  function pickHint() {
    trail.push(lastPicked);
    if (hinted) pickAgain(hinted);
  }

  function pickMatching(el) {
    if (!el) return;
    trail.push(lastPicked);
    el.scrollIntoView({ block: 'nearest' });
    pickAgain(el);
  }

  function pickBack() {
    const el = trail.pop();
    if (el) pickAgain(el);
  }

  const targets = { hint: () => hinted, parent: () => parentInFrame(lastPicked), back: () => trail.at(-1) };
  const outlineTarget = (target, on) => outline(on ? targets[target]() : null);
  const outlineFrame = (frameId, on) => outline(on ? findFrame(frameId) : null);

  function toggleListeners(method) {
    window[method]('mousemove', onMove, true);
    window[method]('mouseout', onLeave, true);
    window[method]('click', onClick, true);
    window[method]('keydown', onKey, true);
    for (const type of HOVER) window[method](type, stopEvent, true);
    for (const type of BLOCKED) window[method](type, block, { capture: true, passive: false });
  }

  function start() {
    if (picking || !document.documentElement) return;
    picking = true;
    trail = [];
    overlay = createOverlay();
    overlay.hide();
    toggleListeners('addEventListener');
  }

  function stop() {
    if (!picking) return;
    picking = false;
    current = null;
    descent = [];
    overlay.remove();
    toggleListeners('removeEventListener');
  }

  function count(text) {
    try {
      document.querySelector(text); // throws if it is none
      return /data-tdm-copy/.test(text) || document.querySelector('[data-tdm-copy]') ? selector.query(text).length
        : selector.deepRoots(document).reduce((n, root) => n + root.querySelectorAll(text).length, 0);
    } catch {
      return -1;
    }
  }

  TDM.picker = { start, stop, key, count, pickParent, pickFrame, pickHint, pickBack, pickMatching, frameSelected, outlineTarget, outlineFrame, reopen, measureSelected };
})();
