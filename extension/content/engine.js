(() => {
  const { color, selector: { deepRoots } } = TDM;
  const TEXT_PROPS = ['color', 'fill', 'stroke', 'caret-color', '-webkit-text-fill-color', 'text-decoration-color'];
  const BORDER_PROPS = [
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'outline-color', 'column-rule-color',
  ];
  // Only readable when they contain var(); their longhands are empty then.
  const BORDER_SHORTHANDS = ['border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color', 'outline'];
  // Small light controls such as a switch knob stay light.
  const KEEP_LIGHT = /handle|knob|thumb|indicator|progress|slider|colorful|moveable/i;
  const OBSERVE = {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['class', 'style', 'rel', 'href', 'media', 'bgcolor', 'fill', 'stroke', 'data-tdm'],
  };
  const PICTURE_PARTS = 'mask, mask *, clipPath, clipPath *';

  let active = false;
  let palette = null;
  let frameKind = 'top';
  let darkBase = null;
  let dark = false;
  let scheduled = false;
  let observer = null;
  let roots = new Set();
  let originals = new WeakMap(); // CSSStyleDeclaration -> Map(prop -> { value, priority, after })
  let seenRules = new WeakMap(); // CSSStyleSheet -> { count, rules: WeakSet }
  let finished = new WeakMap(); // element -> style attribute as we left it
  let hidden = []; // rules whose colors the CSSOM does not reveal, see noteHidden()
  let overrides = [];
  const pending = new Set(); // copies that are still loading
  const copies = new Map(); // cross-origin <link> -> { url, style }

  function change(style, prop, value) {
    const before = style.getPropertyValue(prop);
    if (value === before) return;
    let record = originals.get(style);
    const previous = record?.get(prop);
    const original = previous && previous.after === before ? previous.value : before;
    const priority = style.getPropertyPriority(prop);
    style.setProperty(prop, value, priority);
    const after = style.getPropertyValue(prop);
    if (after === before) return;
    if (!record) originals.set(style, record = new Map());
    record.set(prop, { value: original, priority, after });
  }

  function restore(style) {
    const record = originals.get(style);
    if (!record) return;
    for (const [prop, { value, priority, after }] of record) {
      if (style.getPropertyValue(prop) !== after) continue;
      if (value) style.setProperty(prop, value, priority);
      else style.removeProperty(prop);
    }
    originals.delete(style);
  }

  function defineVariants(style) {
    const names = [];
    for (let i = 0; i < style.length; i++) {
      if (style[i].startsWith('--') && !color.VARIANT.test(style[i])) names.push(style[i]);
    }
    for (const name of names) {
      const value = style.getPropertyValue(name);
      for (const kind of color.KINDS) {
        let converted = color.convertTriple(value, kind, palette);
        if (converted === null) {
          if (!color.mayHoldColor(value)) break;
          converted = kind === 'bg' && value.includes('gradient(')
            ? color.convertGradient(value) : color.convertValue(value, kind);
        }
        change(style, `${name}--tdm-${kind}`, converted);
      }
    }
  }

  function isSmallShape(style) {
    const w = style.getPropertyValue('width');
    const h = style.getPropertyValue('height');
    return /px$/.test(w) && /px$/.test(h) && parseFloat(w) <= 24 && parseFloat(h) <= 24;
  }

  function fixStyle(style, selector = '') {
    if (!style.length) return;
    defineVariants(style);
    const set = (prop, fn) => {
      const value = style.getPropertyValue(prop);
      if (value) change(style, prop, fn(value));
    };
    const as = (kind) => (value) => color.convertValue(value, kind);

    const background = style.getPropertyValue('background-color') || style.getPropertyValue('background');
    if (!color.isColorful(background)) TEXT_PROPS.forEach((p) => set(p, as('text')));
    BORDER_PROPS.forEach((p) => set(p, as('border')));
    BORDER_SHORTHANDS.forEach((p) => {
      if (style.getPropertyValue(p).includes('var(')) set(p, as('border'));
    });
    set('box-shadow', as('shadow'));

    if (KEEP_LIGHT.test(selector) || isSmallShape(style)) return;
    if (style.getPropertyValue('background-color') || style.getPropertyValue('background-image')) {
      set('background-color', as('bg'));
      set('background-image', color.convertGradient);
    } else {
      set('background', (value) => (value.includes('gradient(') ? color.convertGradient(value) : as('bg')(value)));
    }
  }

  // "border: 1px solid var(--x); border-width: 0" makes Firefox report an empty border-color.
  // The value is then read from a matching element, which may only show up later.
  const HIDEABLE = { 'background-color': 'bg', 'background-image': 'gradient' };
  for (const prop of BORDER_PROPS.slice(0, 4)) HIDEABLE[prop] = 'border';

  function noteHidden(rule, root) {
    const { style, selectorText } = rule;
    if (!selectorText || selectorText.includes('&')) return;
    const props = [];
    for (let i = 0; i < style.length; i++) {
      const prop = style[i];
      if (!(prop in HIDEABLE) || style.getPropertyValue(prop)) continue;
      const shorthand = prop.startsWith('border') ? prop.replace('-color', '') : 'background';
      if (!style.getPropertyValue(shorthand) && !style.getPropertyValue('border')) props.push(prop);
    }
    if (props.length) hidden.push({ rule, root, props });
  }

  function revealHidden() {
    hidden = hidden.filter(({ rule, root, props }) => {
      if (!rule.parentStyleSheet) return false;
      const [, selector, pseudo] = /^(.*?)(::?(?:before|after))?$/s.exec(rule.selectorText.split(',')[0]);
      let el = null;
      try {
        el = root.querySelector(selector);
      } catch {
        return false;
      }
      if (!el) return true;
      const computed = getComputedStyle(el, pseudo || null);
      const declarations = props.flatMap((prop) => {
        const value = computed.getPropertyValue(prop);
        const kind = HIDEABLE[prop];
        const converted = kind === 'gradient' ? color.convertGradient(value) : color.convertValue(value, kind);
        const priority = rule.style.getPropertyPriority(prop);
        return converted === value ? [] : [`${prop}: ${converted}${priority && ' !important'}`];
      });
      if (declarations.length) {
        const parent = rule.parentRule || rule.parentStyleSheet;
        const index = [...parent.cssRules].indexOf(rule) + 1;
        parent.insertRule(`${rule.selectorText} { ${declarations.join('; ')} }`, index);
        overrides.push({ parent, rule: parent.cssRules[index] });
      }
      return false;
    });
  }

  function removeOverrides() {
    for (const { parent, rule } of overrides) {
      const index = [...parent.cssRules].indexOf(rule);
      if (index >= 0) parent.deleteRule(index);
    }
    overrides = [];
    hidden = [];
  }

  function eachRule(rules, fn) {
    for (const rule of rules) {
      fn(rule);
      if (rule.cssRules) eachRule(rule.cssRules, fn);
      else if (rule.styleSheet) eachRule(readRules(rule.styleSheet) || [], fn);
    }
  }

  function readRules(sheet) {
    try {
      return sheet?.cssRules;
    } catch {
      return null;
    }
  }

  function fixSheet(sheet, root) {
    const rules = readRules(sheet);
    if (!rules) {
      if (sheet.ownerNode?.localName === 'link') copyLink(sheet.ownerNode);
      return;
    }
    let seen = seenRules.get(sheet);
    if (!seen) seenRules.set(sheet, seen = { count: 0, rules: new WeakSet() });
    if (seen.count === rules.length) return;
    seen.count = rules.length;
    for (const rule of rules) {
      if (seen.rules.has(rule)) continue;
      if (rule instanceof CSSImportRule && !readRules(rule.styleSheet)) {
        seen.count = -1; // Look again on the next update, the import may still be loading.
        if (rule.styleSheet && sheet.ownerNode?.localName === 'link') copyLink(sheet.ownerNode);
        continue;
      }
      seen.rules.add(rule);
      eachRule([rule], (r) => {
        if (!r.style) return;
        noteHidden(r, root);
        fixStyle(r.style, r.selectorText);
      });
    }
  }

  // The browser hides CSS from other domains, so the background script loads a copy that replaces it.
  async function copyLink(link) {
    const url = link.href;
    if (copies.get(link)?.url === url) return;
    copies.get(link)?.style?.remove();
    const copy = { url, style: null };
    copies.set(link, copy);
    const request = browser.runtime.sendMessage({ type: 'fetchCss', url }).catch(() => null);
    pending.add(request);
    const css = await request;
    pending.delete(request);
    if (!css || !active || !link.isConnected || link.href !== url) {
      if (!active) copies.delete(link);
      return;
    }
    const style = document.createElement('style');
    style.textContent = css;
    style.media = link.media;
    link.after(style);
    if (!style.sheet) {
      style.remove();
      return;
    }
    copy.style = style;
    fixSheet(style.sheet, style.getRootNode());
    link.disabled = true;
  }

  function syncCopies() {
    for (const [link, { url, style }] of copies) {
      if (link.isConnected && link.href === url) {
        if (style && style.media !== link.media) style.media = link.media;
        continue;
      }
      style?.remove();
      copies.delete(link);
      if (link.isConnected) link.disabled = false;
    }
  }

  function fixElement(el) {
    if (!el.style) return;
    const isSvg = el.namespaceURI === 'http://www.w3.org/2000/svg';
    if (isSvg && el.matches(PICTURE_PARTS)) return;
    fixStyle(el.style);
    const hint = (attribute, prop, kind) => {
      const value = el.getAttribute(attribute);
      if (!value || el.style.getPropertyValue(prop)) return;
      const converted = color.convertValue(value, kind);
      if (converted !== value) change(el.style, prop, converted);
    };
    hint('bgcolor', 'background-color', 'bg');
    if (isSvg) {
      hint('fill', 'fill', 'text');
      hint('stroke', 'stroke', 'text');
    } else if (el.localName === 'font') hint('color', 'color', 'text');
    finished.set(el, el.getAttribute('style'));
  }

  const STYLED = '[style], [bgcolor], [fill], [stroke], font[color]';

  function addRoot(root) {
    if (roots.has(root)) return;
    roots.add(root);
    observer.observe(root, OBSERVE);
    root.addEventListener('load', schedule, true);
    root.querySelectorAll(STYLED).forEach(fixElement);
  }

  function addTree(el) {
    if (el.nodeType !== Node.ELEMENT_NODE || !el.isConnected) return;
    if (el.matches(STYLED)) fixElement(el);
    el.querySelectorAll(STYLED).forEach(fixElement);
    if (el.openOrClosedShadowRoot) deepRoots(el.openOrClosedShadowRoot).forEach(addRoot);
    deepRoots(el).slice(1).forEach(addRoot);
  }

  function update() {
    scheduled = false;
    if (!active) return;
    syncCopies();
    for (const root of roots) {
      if (root !== document && !root.host.isConnected) {
        roots.delete(root);
        continue;
      }
      for (const sheet of root.styleSheets) fixSheet(sheet, root);
      for (const sheet of root.adoptedStyleSheets) fixSheet(sheet, root);
    }
    revealHidden();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  function mark() {
    const html = document.documentElement;
    if (html && html.getAttribute('data-tdm') !== frameKind) html.setAttribute('data-tdm', frameKind);
  }

  function onMutations(mutations) {
    mark();
    const changed = new Set();
    for (const m of mutations) {
      if (m.type === 'childList') m.addedNodes.forEach(addTree);
      else if (m.attributeName === 'style') {
        // Our own changes are reported here as well, one by one.
        if (finished.get(m.target) !== m.target.getAttribute('style')) changed.add(m.target);
      } else if (m.attributeName !== 'class') changed.add(m.target);
    }
    changed.forEach(fixElement);
    schedule();
  }

  function rescan() {
    if (!active) return;
    deepRoots(document).forEach(addRoot);
    update();
  }

  function start(options) {
    if (active) return;
    ({ palette, frameKind, darkBase, dark } = options);
    color.usePage({ darkBase, dark });
    active = true;
    observer = new MutationObserver(onMutations);
    mark();
    rescan();
  }

  function stop() {
    if (!active) return;
    active = false;
    observer.disconnect();
    removeOverrides();
    for (const root of roots) {
      root.removeEventListener('load', schedule, true);
      for (const sheet of [...root.styleSheets, ...root.adoptedStyleSheets]) {
        eachRule(readRules(sheet) || [], (r) => r.style && restore(r.style));
      }
      root.querySelectorAll(STYLED).forEach((el) => el.style && restore(el.style));
    }
    roots = new Set();
    seenRules = new WeakMap();
    finished = new WeakMap();
    document.documentElement?.removeAttribute('data-tdm');
  }

  // Resolves when every stylesheet known by now is converted.
  async function settled() {
    if (!active) return;
    update();
    while (active && pending.size) await Promise.all(pending);
  }

  // Undo and redo happen in one task, so nothing is painted in between.
  function whilePaused(fn) {
    if (!active) return fn();
    const html = document.documentElement;
    html.setAttribute('data-tdm-still', '');
    stop();
    try {
      return fn();
    } finally {
      start({ palette, frameKind, darkBase, dark });
      void html.offsetWidth; // Settles the styles before transitions are allowed again.
      html.removeAttribute('data-tdm-still');
    }
  }

  TDM.engine = { start, stop, rescan, settled, whilePaused, isActive: () => active };
})();
