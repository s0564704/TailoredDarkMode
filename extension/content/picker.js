(() => {
  const { selector } = TDM;
  const PROPS = [
    'color', 'background-color', 'border-color', 'outline-color', 'fill', 'stroke', 'box-shadow',
    'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'padding', 'margin',
    'font-size', 'border-radius', 'display', 'position', 'top', 'right', 'bottom', 'left',
    'z-index', 'overflow', 'opacity', 'visibility',
  ];
  const BLOCKED = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick', 'dblclick', 'contextmenu', 'touchstart', 'touchend', 'submit'];

  let picking = false;
  let current = null;
  let descent = [];
  let overlay = null;

  function createOverlay() {
    const host = document.createElement('div');
    host.setAttribute('popover', 'manual');
    const css = (el, props) => Object.entries(props).forEach(([k, v]) => el.style.setProperty(k, v, 'important'));
    css(host, {
      all: 'initial', position: 'fixed', inset: '0', width: '100vw', height: '100vh',
      'pointer-events': 'none', 'z-index': '2147483647', background: 'transparent', border: 'none', padding: '0', margin: '0', overflow: 'hidden',
    });
    const shadow = host.attachShadow({ mode: 'closed' });
    const box = document.createElement('div');
    const label = document.createElement('div');
    css(box, { position: 'absolute', 'box-sizing': 'border-box', border: '2px solid #61afef', background: 'rgba(97, 175, 239, .2)', 'border-radius': '2px' });
    css(label, {
      position: 'absolute', font: '12px/1.4 ui-monospace, monospace', color: '#abb2bf', background: '#181a1f',
      padding: '2px 6px', 'border-radius': '3px', 'white-space': 'nowrap',
    });
    shadow.append(box, label);
    document.documentElement.append(host);
    host.showPopover();
    return {
      show(el) {
        const r = el.getBoundingClientRect();
        css(box, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
        label.textContent = `${selector.similar(el)}  ${Math.round(r.width)}×${Math.round(r.height)}`;
        const top = r.top > 26 ? r.top - 24 : Math.min(r.bottom + 4, innerHeight - 24);
        css(label, { display: 'block', left: `${Math.max(0, Math.min(r.left, innerWidth - label.offsetWidth))}px`, top: `${Math.max(0, top)}px` });
      },
      hide() {
        css(box, { display: 'none' });
        css(label, { display: 'none' });
      },
      remove: () => host.remove(),
    };
  }

  function elementAt(x, y) {
    let el = document.elementFromPoint(x, y);
    while (el?.openOrClosedShadowRoot) {
      const inner = el.openOrClosedShadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  }

  const parentOf = (el) => el.parentElement || el.getRootNode().host || null;

  function select(el) {
    current = el;
    if (el) overlay.show(el);
    else overlay.hide();
  }

  function onMove(e) {
    const el = elementAt(e.clientX, e.clientY);
    descent = [];
    select(el && el.localName !== 'iframe' ? el : null);
  }

  function onLeave(e) {
    if (!e.relatedTarget) select(null);
  }

  function block(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  function onClick(e) {
    block(e);
    if (!current) select(elementAt(e.clientX, e.clientY));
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

  function describe(el) {
    const style = getComputedStyle(el);
    return {
      tag: el.localName,
      single: selector.single(el),
      similar: selector.similar(el),
      computed: Object.fromEntries(PROPS.map((p) => [p, style.getPropertyValue(p)])),
    };
  }

  function finish(el) {
    const info = describe(el);
    stop();
    browser.runtime.sendMessage({ type: 'picked', info }).catch(() => {});
  }

  function toggleListeners(method) {
    window[method]('mousemove', onMove, true);
    window[method]('mouseout', onLeave, true);
    window[method]('click', onClick, true);
    window[method]('keydown', onKey, true);
    for (const type of BLOCKED) window[method](type, block, { capture: true, passive: false });
  }

  function start() {
    if (picking || !document.documentElement) return;
    picking = true;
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
      return selector.deepRoots(document).reduce((n, root) => n + root.querySelectorAll(text).length, 0);
    } catch {
      return -1;
    }
  }

  TDM.picker = { start, stop, key, count };
})();
