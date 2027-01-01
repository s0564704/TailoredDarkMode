(() => {
  const { size } = TDM;

  // "clears" drops leftovers of an opposite action, "lifts" needs a positioned element to have an effect.
  const ACTIONS = {
    remove: { label: 'Remove', done: 'removed', hint: 'Take it out, the space closes', props: { display: 'none' } },
    hide: { label: 'Hide', done: 'hidden', hint: 'Invisible, but keeps its space', props: { visibility: 'hidden' } },
    dim: { label: 'Dim', done: 'dimmed', hint: 'Half transparent', props: { opacity: '0.5' } },
    stick: { label: 'Stick to top', done: 'sticky', hint: 'Stays visible while scrolling', props: { position: 'sticky', top: '0', 'z-index': '100' } },
    unstick: { label: 'Unstick', done: 'unstuck', hint: 'Scrolls away with the page', props: { position: 'static' }, clears: ['top', 'z-index'] },
    front: { label: 'To front', done: 'in front', hint: 'Above everything else', props: { 'z-index': '9999' }, lifts: true },
    clear: { label: 'No backdrop', done: 'no backdrop', hint: 'Remove background and shadow', props: { 'background-color': 'transparent', 'background-image': 'none', 'box-shadow': 'none' } },
    invert: { label: 'Invert', done: 'inverted', hint: 'For dark logos and images', props: { filter: 'invert(1) hue-rotate(180deg)' } },
  };
  const STYLES = Object.fromEntries(Object.entries(TDM.ROLES).map(([label, props]) => [label, { label, done: label, props }]));
  STYLES['Border only'].draws = true;

  const applied = (props, preset) => Object.entries(preset.props).every(([k, v]) => props[k] === v);
  const covers = (big, small) => big !== small && Object.keys(small.props).every((k) => k in big.props);

  // A card also sets the border color, which must not light up "Border only" as well.
  function active(props, presets) {
    const hits = Object.entries(presets).filter(([, preset]) => applied(props, preset));
    return hits.filter(([, p]) => !hits.some(([, other]) => covers(other, p))).map(([id]) => id);
  }

  function toggle(props, preset, computed = {}) {
    const on = applied(props, preset);
    if (preset.draws) return TDM.border.set(props, 'color', on ? '' : preset.props['border-color'], computed);
    const next = { ...props };
    if (on) {
      for (const prop of Object.keys(preset.props)) delete next[prop];
      if (preset.lifts && next.position === 'relative') delete next.position;
      return TDM.border.sync(next);
    }
    for (const prop of preset.clears || []) delete next[prop];
    Object.assign(next, preset.props);
    if (preset.lifts && !next.position && computed.position === 'static') next.position = 'relative';
    return TDM.border.sync(next);
  }

  const REACH = { children: 'with children', all: 'with everything inside' };

  // Values of "from" win, sides of a border are put in order again.
  function merge(into, from) {
    return {
      ...into,
      props: TDM.border.sync({ ...into.props, ...from.props }),
      css: [into.css.trim(), from.css.trim()].filter(Boolean).join('\n'),
      ...(from.inside ? { inside: from.inside } : {}),
    };
  }

  function describe({ props, css, inside }) {
    const used = (presets) => active(props, presets).map((id) => presets[id]);
    const names = [...used(ACTIONS), ...size.describe(props), ...used(STYLES)];
    const covered = new Set(names.flatMap((preset) => Object.keys(preset.props)));
    const border = TDM.border.describe(props);
    if (border && !(border === 'border' && names.includes(STYLES['Border only']))) names.push({ done: border });
    const isBorder = (prop) => border && /^border-(?!radius)/.test(prop);
    const rest = Object.keys(props).filter((prop) => !covered.has(prop) && !isBorder(prop)).length + (css.trim() ? 1 : 0);
    const more = rest ? [`${names.length ? '+' : ''}${rest} ${rest === 1 ? 'change' : 'changes'}`] : [];
    const words = [...names.map((preset) => preset.done), ...more];
    return words.length && inside ? [...words, REACH[inside]] : words;
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, { presets: { ACTIONS, STYLES, active, toggle, merge, describe } });
})();
