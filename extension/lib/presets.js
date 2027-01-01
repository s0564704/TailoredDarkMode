(() => {
  const { size, float, copy } = TDM;

  // "clears" drops leftovers of an opposite action, "lifts" needs a positioned element to have an effect.
  const ACTIONS = {
    remove: { label: 'Remove', done: 'removed', hint: 'Take it out, the space closes', props: { display: 'none' } },
    hide: { label: 'Hide', done: 'hidden', hint: 'Invisible, but keeps its space', props: { visibility: 'hidden' } },
    dim: { label: 'Dim', done: 'dimmed', hint: 'Half transparent', props: { opacity: '0.5' } },
    stick: { label: 'Stick to top', done: 'sticky', hint: 'Stays at the top while scrolling, in a window you can move and resize', props: { position: 'sticky', top: '0', 'z-index': '100' } },
    unstick: { label: 'Unstick', done: 'unstuck', hint: 'Scrolls away with the page', props: { position: 'static' }, clears: ['top', 'z-index'] },
    popout: { label: 'Pop out', done: 'popped out', hint: 'A small window for videos that stays while you scroll. Drag its bar to move it, its corner to resize it', props: { [TDM.float.POPOUT]: '1', right: '16px', bottom: '16px', width: '480px' }, clears: ['position', 'top', 'left', 'z-index'] },
    duplicate: { label: 'Duplicate', done: 'duplicated', hint: 'A second copy right after it that follows the original and can be sorted another way', props: { [copy.PROP]: 'new page' } },
    front: { label: 'To front', done: 'in front', hint: 'Above everything else', props: { 'z-index': '9999' }, lifts: true },
    behind: { label: 'To back', done: 'in the back', hint: 'Behind everything that overlaps it, but in front of the background', props: { 'z-index': '-1' }, lifts: true },
    clear: { label: 'No backdrop', done: 'no backdrop', hint: 'Remove background and shadow', props: { 'background-color': 'transparent', 'background-image': 'none', 'box-shadow': 'none' } },
    invert: { label: 'Invert', done: 'inverted', hint: 'For dark logos and images', props: { filter: 'invert(1) hue-rotate(180deg)' } },
  };
  const STYLES = Object.fromEntries(Object.entries(TDM.ROLES).map(([label, props]) => [label, { label, done: label, props }]));
  STYLES['Border only'].draws = true;
  const ordered = Object.entries(ACTIONS);
  ordered.splice(-2, 0, ...Object.values(size.FILLS).map((fill) => [fill.id, fill]));
  const BUILT_IN = { actions: Object.fromEntries(ordered), styles: STYLES };
  const isFixed = (id) => Object.values(size.FILLS).some((fill) => fill.id === id);

  // What the user made of them: { actions: { <id>: { label, props } }, styles }, null = a built-in one was removed.
  let own = { actions: {}, styles: {} };
  let current = BUILT_IN;

  function complete({ label, props }, base = {}) {
    return {
      label, props,
      done: label === base.label ? base.done : label,
      hint: base.hint,
      clears: base.clears,
      lifts: 'z-index' in props && !('position' in props),
      draws: Object.keys(props).join() === 'border-color',
    };
  }

  function use(saved) {
    own = { actions: { ...saved?.actions }, styles: { ...saved?.styles } };
    current = Object.fromEntries(Object.entries(BUILT_IN).map(([kind, builtIn]) => {
      const ids = new Set([...Object.keys(builtIn), ...Object.keys(own[kind])]);
      return [kind, Object.fromEntries([...ids].filter((id) => own[kind][id] !== null)
        .map((id) => [id, own[kind][id] ? complete(own[kind][id], builtIn[id]) : builtIn[id]]))];
    }));
  }
  const get = (kind) => current[kind];
  const getOwn = () => own;
  const isBuiltIn = (kind, id) => Object.hasOwn(BUILT_IN[kind], id);

  const toCss = (props, css = '') => [...Object.entries(props).map(([prop, value]) => `${prop}: ${value};`), css.trim()].filter(Boolean).join('\n');

  // For imported files: keeps only what the editor itself could have made.
  function sanitize(data) {
    const clean = (kind) => Object.fromEntries(Object.entries(data?.[kind] || {}).flatMap(([id, preset]) => {
      if (!/^[\w -]+$/.test(id) || id === '__proto__') return [];
      if (preset === null) return isBuiltIn(kind, id) ? [[id, null]] : [];
      if (isFixed(id) || typeof preset?.label !== 'string' || !preset.label.trim()) return [];
      const props = Object.fromEntries(Object.entries(preset.props || {})
        .filter(([prop, value]) => /^-{0,2}[a-z][\w-]*$/i.test(prop) && typeof value === 'string' && value && !/[{};]|\/\*|<\//.test(value)));
      return Object.keys(props).length ? [[id, { label: preset.label.trim().slice(0, 40), props }]] : [];
    }));
    return { actions: clean('actions'), styles: clean('styles') };
  }

  // A popout was moved since and a copy sorted, so these do not have to match.
  const applied = (props, preset) => (float.isPopout(preset.props) ? float.isPopout(props)
    : Object.entries(preset.props).every(([k, v]) => (k === copy.PROP ? k in props : props[k] === v)));
  const covers = (big, small) => Object.keys(big.props).length > Object.keys(small.props).length
    && Object.keys(small.props).every((k) => k in big.props);

  // A card also sets the border color, which must not light up "Border only" as well.
  function active(props, presets) {
    const hits = Object.entries(presets).filter(([, preset]) => preset.props && applied(props, preset));
    return hits.filter(([, p]) => !hits.some(([, other]) => covers(other, p))).map(([id]) => id);
  }

  function toggle(props, preset, computed = {}) {
    const on = applied(props, preset);
    if (preset.draws) return TDM.border.set(props, 'color', on ? '' : preset.props['border-color'], computed);
    const leaves = (float.isPopout(props) || float.STUCK in props) && (float.isPopout(preset.props) || preset.props.position);
    const next = leaves ? float.clear(props) : { ...props };
    if (on) {
      for (const prop of Object.keys(preset.props)) delete next[prop];
      if (preset.lifts && next.position === 'relative') delete next.position;
      return TDM.border.sync(next);
    }
    for (const prop of preset.clears || []) delete next[prop];
    Object.assign(next, preset.props);
    if (preset.lifts && !next.position && (computed.position || 'static') === 'static') next.position = 'relative';
    return { ...TDM.border.sync(next), ...preset.props };
  }

  const REACH = { children: 'with children', all: 'with everything inside' };

  // Values of "from" win, sides of a border are put in order again.
  // CSS that is off the page becomes a comment when it meets CSS that is not.
  function merge({ cssOff, ...into }, from) {
    const texts = [{ css: into.css, cssOff }, from].filter((e) => e.css.trim());
    const allOff = texts.length > 0 && texts.every((e) => e.cssOff);
    return {
      ...into,
      props: TDM.border.sync({ ...into.props, ...from.props }),
      css: texts.map((e) => (e.cssOff && !allOff ? `/* ${e.css.trim().replace(/\*\//g, '* /')} */` : e.css.trim())).join('\n'),
      ...(allOff ? { cssOff: true } : {}),
      ...(from.inside ? { inside: from.inside } : {}),
    };
  }

  function describe({ props, css, cssOff, inside }) {
    const used = (presets) => active(props, presets).map((id) => presets[id]);
    const names = [...used(current.actions), ...size.describe(float.isPopout(props) ? float.clear(props) : props), ...used(current.styles)];
    const covered = new Set(names.flatMap((preset) => Object.keys(preset.props)));
    covered.add(float.STUCK);
    if (float.isPopout(props)) float.PLACE.forEach((prop) => covered.add(prop));
    const border = TDM.border.describe(props);
    if (border && !(border === 'border' && names.includes(current.styles['Border only']))) names.push({ done: border });
    if (props.translate) {
      names.push({ done: 'moved' });
      covered.add('translate');
    }
    const radius = props['border-radius'];
    if (radius) {
      names.push({ done: /^0\D*$/.test(radius) ? 'square corners' : 'rounded corners' });
      covered.add('border-radius');
    }
    const isBorder = (prop) => border && /^border-(?!radius)/.test(prop);
    const rest = Object.keys(props).filter((prop) => !covered.has(prop) && !isBorder(prop)).length + (css.trim() && !cssOff ? 1 : 0);
    const more = rest ? [`${names.length ? '+' : ''}${rest} ${rest === 1 ? 'change' : 'changes'}`] : [];
    const words = [...names.map((preset) => preset.done), ...more, ...(css.trim() && cssOff ? ['CSS off'] : [])];
    return words.length && inside ? [...words, REACH[inside]] : words;
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, { presets: { ACTIONS, STYLES, active, toggle, merge, describe, use, get, getOwn, isBuiltIn, isFixed, toCss, sanitize } });
})();
