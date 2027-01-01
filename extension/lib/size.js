(() => {
  const AXES = ['width', 'height'];
  const SHARED = ['box-sizing', 'flex-basis', 'flex-shrink'];
  const FILLS = {
    width: { id: 'wide', label: 'Full width', hint: 'Use all the width the container has' },
    height: { id: 'tall', label: 'Full height', hint: 'Use all the height of the container, or of the window if the container only follows its content' },
  };
  const FULL = { width: ['100%'], height: ['100%', '100vh'] };
  const STEPS = { px: 10, rem: 1, em: 1 };

  function build(axis, value) {
    const min = `min-${axis}`;
    const max = `max-${axis}`;
    // min: 100% would push flex neighbours out. Shrinking before them fills just the space they leave.
    if (value === '100%') return { [axis]: value, [max]: 'none', 'box-sizing': 'border-box', 'flex-basis': 'auto', 'flex-shrink': '9999' };
    // The plain width stretches shrink-to-fit parents, where a percentage alone has nothing to refer to.
    if (axis === 'width') return { width: value, [min]: `min(${value}, 100%)`, [max]: '100%', 'box-sizing': 'border-box' };
    return { height: value, [min]: value, [max]: 'none', 'box-sizing': 'border-box' };
  }

  const added = (props, axis) =>
    Object.entries(props[axis] ? build(axis, props[axis]) : {}).filter(([k, v]) => props[k] === v).map(([k]) => k);

  const isBuilt = (props, axis) => !!props[axis]
    && Object.entries(build(axis, props[axis])).every(([k, v]) => SHARED.includes(k) || props[k] === v);

  function clear(props, axis) {
    const next = { ...props };
    const other = AXES.find((a) => a !== axis);
    const needed = isBuilt(props, other) ? added(props, other) : [];
    for (const prop of added(props, axis)) if (!needed.includes(prop)) delete next[prop];
    return next;
  }

  function set(props, axis, value) {
    const next = clear(props, axis);
    if (!value) return next;
    for (const prop of [axis, `min-${axis}`, `max-${axis}`]) delete next[prop];
    return Object.assign(next, build(axis, value));
  }

  const isFull = (props, axis) => FULL[axis].includes(props[axis]) && props[`max-${axis}`] === 'none';

  function toggleFull(props, axis, canFill = true) {
    return set(props, axis, isFull(props, axis) ? '' : canFill ? '100%' : '100vh');
  }

  // '' for an empty field, null for anything that is not a size.
  function parse(text) {
    const [, number, unit = 'px'] = text.trim().toLowerCase().match(/^(\d+\.?\d*|\.\d+)(px|%|vh|vw|rem|em)?$/) || [];
    return number ? `${Number(number)}${unit}` : text.trim() ? null : '';
  }

  function step(value, direction) {
    const number = parseFloat(value);
    const unit = value.replace(/^[\d.]+/, '');
    const next = number + direction * (STEPS[unit] || 5);
    return next > 0 ? `${Number(next.toFixed(2))}${unit}` : value;
  }

  // Same shape as the presets, so both can be listed together.
  const describe = (props) => AXES.filter((axis) => parse(props[axis] || '')).map((axis) => ({
    done: isFull(props, axis) ? `full ${axis}` : `${props[axis]} ${axis === 'width' ? 'wide' : 'high'}`,
    props: Object.fromEntries(added(props, axis).map((prop) => [prop, props[prop]])),
  }));

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    size: { AXES, FILLS, clear, set, isFull, toggleFull, parse, step, describe },
  });
})();
