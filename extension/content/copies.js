// Keeps copies of elements next to them, up to date and in their own order.
(() => {
  const { copy, selector, rules } = TDM;
  const items = new Map(); // edit id -> { el, root, value, origins, html, observer, timer, cost, inserted }
  const RETRIES = 20; // A page that keeps throwing the copy out wins.
  let wanted = [];
  let observer = null;
  let timer = 0;

  const isEntry = (el) => !!el.textContent.trim() && !(el.localName === 'tr' && [...el.children].every((cell) => cell.localName === 'th'));

  function entriesOf(parent) {
    const groups = Map.groupBy([...parent.children].filter((el) => !/^(?:script|style|template|tdm-overlay|br)$/.test(el.localName)), (el) => el.localName);
    const [largest = []] = [...groups.values()].sort((a, b) => b.length - a.length);
    return largest.length > 1 ? largest.filter(isEntry) : [];
  }

  // The list may be somewhere inside. It is the one with many entries that hold most of the text.
  function findEntries(root) {
    let best = { score: 0, entries: [] };
    for (const parent of [root, ...root.querySelectorAll('*')]) {
      if (parent.childElementCount < 2) continue;
      const entries = entriesOf(parent);
      const score = Math.min(entries.length, 12) * entries.reduce((sum, el) => sum + el.textContent.trim().length, 0);
      if (entries.length > 1 && score > best.score) best = { score, entries };
    }
    return best.entries;
  }

  function textsOf(entry) {
    const texts = new Map();
    const walk = (el, path) => {
      const text = el.localName === 'time' && el.dateTime ? el.dateTime
        : [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.data).join(' ').replace(/\s+/g, ' ').trim();
      if (text) texts.set(path || '.', text);
      const counts = {};
      for (const child of el.children) {
        const name = child.localName;
        counts[name] = (counts[name] ?? -1) + 1;
        if (!/^(?:script|style|template|svg)$/.test(name)) walk(child, `${path}${path ? '/' : ''}${name}${counts[name]}`);
      }
    };
    walk(entry, '');
    return texts;
  }

  const find = (text) => selector.query(text)[0];

  function fields(text) {
    const el = find(text);
    return el ? copy.columns(findEntries(el).map(textsOf)) : [];
  }

  function clean(el) {
    if (el.hasAttribute('data-tdm-raised')) el.removeAttribute('popover');
    for (const { name } of [...el.attributes]) if (name.startsWith('data-tdm-')) el.removeAttribute(name);
    for (const name of [...el.style || []]) if (name.startsWith('--tdm-')) el.style.removeProperty(name);
  }

  function duplicate(el, settings) {
    const fresh = el.cloneNode(true);
    const origin = new Map([[fresh, el]]);
    const originals = el.querySelectorAll('*');
    fresh.querySelectorAll('*').forEach((node, i) => origin.set(node, originals[i]));
    fresh.querySelectorAll(`tdm-overlay, [${copy.ATTR}]`).forEach((node) => node.remove());
    for (const node of [fresh, ...fresh.querySelectorAll('[data-tdm-float], [data-tdm-raised], [data-tdm-ground], [data-tdm-lower], [data-tdm-grab], [data-tdm-below]')]) clean(node);
    for (const media of fresh.querySelectorAll('video, audio')) { // one sound is enough
      media.removeAttribute('autoplay');
      media.muted = true;
    }
    const entries = findEntries(fresh);
    const slots = entries.map((entry) => {
      const slot = document.createComment('');
      entry.replaceWith(slot);
      return slot;
    });
    copy.arrange(entries.map(textsOf), settings).forEach((from, to) => slots[to].replaceWith(entries[from]));
    return { fresh, origins: [...fresh.querySelectorAll('*')].map((node) => origin.get(node)) };
  }

  function paint(item) {
    const copies = item.root.querySelectorAll('*');
    item.origins.forEach((from, i) => {
      if (from.localName !== 'canvas' || !from.width) return;
      try {
        copies[i].getContext('2d').drawImage(from, 0, 0);
      } catch { /* an empty picture */ }
    });
  }

  // The outermost element stays the same, it may be popped out or scrolled.
  function fill(item, force = false) {
    clearTimeout(item.timer);
    item.timer = 0;
    const start = performance.now();
    const { fresh, origins } = duplicate(item.el, item.settings);
    const html = fresh.innerHTML;
    const look = JSON.stringify([fresh.className, fresh.getAttribute('style')]);
    item.origins = origins;
    if (!item.root) {
      item.root = fresh;
      fresh.setAttribute(copy.ATTR, item.settings.id);
      fresh.addEventListener('click', (e) => onClick(item, e), { capture: true });
    } else {
      if (force || html !== item.html) item.root.replaceChildren(...fresh.childNodes);
      if (look !== item.look) {
        const floating = [...item.root.style].filter((name) => name.startsWith('--tdm-float')).map((name) => [name, item.root.style.getPropertyValue(name)]);
        for (const name of ['class', 'style']) {
          if (fresh.hasAttribute(name)) item.root.setAttribute(name, fresh.getAttribute(name));
          else item.root.removeAttribute(name);
        }
        for (const [name, value] of floating) item.root.style.setProperty(name, value);
      }
    }
    Object.assign(item, { html, look });
    paint(item);
    item.cost = performance.now() - start;
  }

  const refill = (item, force) => {
    item.force ||= force;
    item.timer ||= setTimeout(() => {
      fill(item, item.force);
      item.force = false;
    }, Math.min(5000, Math.max(200, item.cost * 10)));
  };

  // The copy has none of the page's own behavior, so the original gets the click.
  function onClick(item, e) {
    if (!e.isTrusted || e.button) return;
    const { target } = e;
    if (target.closest('textarea, select, video, audio, [contenteditable=""], [contenteditable=true]')
      || target.matches('input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=image])')) return;
    if (target.closest('a[href]') && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
    const index = [...item.root.querySelectorAll('*')].indexOf(target);
    const original = target === item.root ? item.el : item.origins[index];
    if (!original?.isConnected) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      const Kind = type.startsWith('pointer') ? PointerEvent : MouseEvent;
      original.dispatchEvent(new Kind(type, { bubbles: true, cancelable: true, composed: true, detail: 1 }));
    }
    refill(item, true); // A ticked box changes without the page changing.
  }

  function forget(id) {
    const item = items.get(id);
    clearTimeout(item.timer);
    item.observer.disconnect();
    item.root.remove();
    items.delete(id);
  }

  function update() {
    timer = 0;
    for (const edit of wanted) {
      const el = find(edit.selector);
      const value = edit.props[copy.PROP];
      let item = items.get(edit.id);
      if (item && (item.el !== el || item.settings.id !== copy.read(edit.props).id)) {
        forget(edit.id);
        item = null;
      }
      if (!el || el === document.body || el === document.documentElement) continue;
      if (!item) {
        item = { el, value, settings: copy.read(edit.props), cost: 0, inserted: 0, timer: 0 };
        items.set(edit.id, item);
        fill(item);
        item.observer = new MutationObserver(() => refill(item, false));
        item.observer.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
      } else if (item.value !== value) {
        Object.assign(item, { value, settings: copy.read(edit.props) });
        fill(item);
      }
      if (item.root.parentNode !== el.parentNode && item.inserted++ < RETRIES) el.after(item.root);
    }
    for (const id of [...items.keys()]) if (!wanted.some((edit) => edit.id === id)) forget(id);
  }

  function sync(state) {
    wanted = state.edits.filter((edit) => edit.enabled !== false && copy.read(edit.props) && rules.matchesPath(edit.path, state.path));
    if (wanted.length && !observer) {
      observer = new MutationObserver(() => { timer ||= setTimeout(update, 300); });
      observer.observe(document, { childList: true, subtree: true });
    } else if (!wanted.length && observer) {
      observer.disconnect();
      observer = null;
      clearTimeout(timer);
      timer = 0;
    }
    update();
  }

  TDM.copies = { sync, fields };
})();
