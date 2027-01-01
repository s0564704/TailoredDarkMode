(() => {
  const { copy } = TDM;
  const LABELLED = /^(?:css|sc|emotion)-[a-z0-9]+-+([A-Za-z][\w-]{2,})$/;
  const CSS_MODULE = /^([A-Za-z][\w-]*?__)[A-Za-z0-9_-]{5,}$/;
  const STATE = /^(?:is-|has-)?(?:active|hover|hovered|focus|focused|focus-visible|selected|open|opened|closed|disabled|loading|visible|hidden|checked|pressed|expanded)$/i;

  const STYLEX = /^x[a-z0-9]{4,7}$/;
  const LANDMARK = /^(?:body|nav|main|aside)$/;

  const mixesLettersAndDigits = (s) =>
    s.split(/[-_]/).some((part) => part.length >= 5 && /\d/.test(part) && /[a-z]/i.test(part) && !/^[a-z]+\d{1,3}$/i.test(part));

  function isStable(name) {
    return name.length > 1 && name.length <= 60
      && /^[A-Za-z_][\w-]*$/.test(name)
      && !/^(?:css|sc|jsx|jss|emotion|svelte|radix|headlessui|mui)-/.test(name)
      && !/\d{4,}|_\d+_\d+_/.test(name)
      && !STATE.test(name)
      && !mixesLettersAndDigits(name);
  }

  // Generated names often carry a stable part: css-1x2y3z-DivCard, Button_root__a1B2c.
  function classToSelector(name) {
    const label = LABELLED.exec(name);
    if (label) return isStable(label[1]) ? `[class*="-${label[1]}"]` : null;
    const module = CSS_MODULE.exec(name);
    if (module && /[A-Z\d]/.test(name.slice(module[1].length))) return `[class*="${module[1]}"]`;
    return isStable(name) ? `.${name}` : null;
  }

  // One StyleX name can look like a word (xeuugli), a whole list of them does not.
  function isAtomic(names) {
    const atoms = names.filter((name) => STYLEX.test(name));
    return atoms.length * 2 > names.length && (atoms.length > 2 || atoms.some(mixesLettersAndDigits));
  }

  const quote = (v) => `"${v.replace(/["\\]/g, '\\$&')}"`;

  function attributes(el) {
    return [...el.attributes]
      .filter(({ name, value }) => (/^data-(?!tdm)/.test(name) || ['name', 'role', 'type'].includes(name))
        && value && value.length <= 60 && !/\d{4,}|^(?:true|false)$|[{\n]/.test(value)
        && !/state|index|active|selected|open|theme|scheme/.test(name) && !mixesLettersAndDigits(value))
      .sort((a, b) => rank(a.name) - rank(b.name))
      .map(({ name, value }) => `[${name}=${quote(value)}]`);
  }
  const rank = (name) => {
    const i = [/^data-(tt|testid|test-id|e2e|test|cy)$/, /^name$/, /^data-/, /^role$/, /^type$/].findIndex((r) => r.test(name));
    return i < 0 ? 9 : i;
  };

  function ownClasses(el) {
    const names = [...el.classList];
    const atomic = names.some((name) => STYLEX.test(name))
      && [el, el.parentElement, el.firstElementChild].some((near) => near && isAtomic([...near.classList]));
    return atomic ? names.filter((name) => !STYLEX.test(name)) : names;
  }

  const classes = (el) => [...new Set(ownClasses(el).map(classToSelector).filter(Boolean))].slice(0, 3);

  function named(el) {
    const tag = CSS.escape(el.localName);
    const own = classes(el);
    const attrs = attributes(el);
    if (own.length) return tag + own.join('');
    if (attrs.length) return tag + attrs[0];
    const parent = el.parentElement;
    if (!parent || parent === el.ownerDocument.documentElement) return tag;
    const anchor = [...attributes(parent), ...classes(parent)][0];
    return anchor ? `${anchor} > ${tag}` : tag;
  }

  // Without any name "similar" would be every div of the page, so take the siblings instead.
  function similar(el) {
    if (el.hasAttribute(copy.ATTR)) return single(el);
    const name = named(el);
    return /^(?:div|span)$/.test(name) ? single(el).replace(/:nth-of-type\(\d+\)$/, '') : name;
  }

  function single(el) {
    const root = el.getRootNode();
    const inCopy = el.closest(`[${copy.ATTR}]`);
    const unique = (s) => [...root.querySelectorAll(s)].filter((found) => inCopy || !found.closest(`[${copy.ATTR}]`)).length === 1;
    const tag = CSS.escape(el.localName);
    if (['html', 'body'].includes(el.localName)) return tag;

    let tail = '';
    for (let node = el; node; node = node.parentElement) {
      const name = CSS.escape(node.localName);
      if (node === inCopy) return copy.selectorFor(node.getAttribute(copy.ATTR)) + tail;
      const steps = inCopy ? [] : [
        ...(node.id && isStable(node.id) ? [`#${node.id}`] : []),
        ...attributes(node).map((a) => name + a),
        ...(classes(node).length ? [name + classes(node).join('')] : []),
      ];
      const hit = steps.map((s) => s + tail).find(unique);
      if (hit) return hit;
      const siblings = node.parentElement
        ? [...node.parentElement.children].filter((c) => c.localName === node.localName && !c.hasAttribute(copy.ATTR)) : [];
      const step = siblings.length > 1 ? `${name}:nth-of-type(${siblings.indexOf(node) + 1})` : name;
      // Other positions may be unique now and match more once the page has loaded further content.
      if (LANDMARK.test(node.localName) && unique(step + tail)) return step + tail;
      tail = ` > ${step}${tail}`;
    }
    return tail.slice(3);
  }

  function deepRoots(root, found = []) {
    found.push(root);
    for (const el of root.querySelectorAll('*')) {
      if (el.openOrClosedShadowRoot && el.localName !== 'tdm-overlay') deepRoots(el.openOrClosedShadowRoot, found);
    }
    return found;
  }

  // Everything a selector means in this frame. Copies only if it names one.
  function query(text) {
    const own = document.querySelector(`[${copy.ATTR}]`) ? copy.skipCopies(text) : text;
    try {
      const all = (root) => [...root.querySelectorAll(own)].filter((el) => text.includes(copy.ATTR) || !el.closest(`[${copy.ATTR}]`));
      const found = all(document);
      return found.length ? found : deepRoots(document).slice(1).flatMap(all);
    } catch {
      return [];
    }
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    selector: { isStable, isAtomic, classToSelector, single, similar, named, deepRoots, query },
  });
})();
