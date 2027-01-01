(() => {
  const AXES = ['width', 'height'];
  const FULL = { width: ['100%'], height: ['100%', '100vh'] };
  const FILLS = {
    width: { id: 'wide', label: 'Full width', hint: 'Use all the width the container has' },
    height: { id: 'tall', label: 'Full height', hint: 'Use all the height of the container, or of the window if the container only follows its content' },
  };
  // min: 100% would push flex neighbours out. Shrinking before them fills just the space they leave.
  const FLEX = { 'flex-basis': 'auto', 'flex-shrink': '9999' };
  const STEPS = { px: 10, rem: 1, em: 1 };

  // Flexible boxes and limits of the page would ignore a typed size.
  const EXACT = { flex: 'none' };
  const isExact = (props, axis) => !!parse(props[axis] || '') && props[`max-${axis}`] === 'none' && props.flex === EXACT.flex;
  const fills = (props, axis) => FULL[axis].includes(props[axis]);
  const isFull = (props, axis) => fills(props, axis) && props[`max-${axis}`] === 'none';

  // Until 0.1.0 a typed size was saved as width, min-width and max-width together.
  const isLegacy = (props, axis) => !!props[axis] && (axis === 'width'
    ? props['min-width'] === `min(${props.width}, 100%)`
    : props['min-height'] === props.height && props['max-height'] === 'none');

  const minimum = (props, axis) => (isLegacy(props, axis) ? props[axis] : props[`min-${axis}`]?.replace(/^0$/, '')) || '';

  function tidy(props) {
    const full = AXES.some((axis) => fills(props, axis));
    if (!full) for (const [k, v] of Object.entries(FLEX)) if (props[k] === v) delete props[k];
    const exact = AXES.some((axis) => isExact(props, axis));
    if (!exact && props.flex === EXACT.flex) delete props.flex;
    if (!full && !exact && !AXES.some((axis) => minimum(props, axis)) && props['box-sizing'] === 'border-box') delete props['box-sizing'];
    return props;
  }

  function without(props, ...names) {
    return Object.fromEntries(Object.entries(props).filter(([k]) => !names.includes(k)));
  }

  function clear(props, axis) {
    const max = `max-${axis}`;
    if (isLegacy(props, axis)) return tidy(without(props, axis, `min-${axis}`, max));
    if (isExact(props, axis)) return tidy(without(props, axis, max, ...(props[`min-${axis}`] === '0' ? [`min-${axis}`] : [])));
    if (!fills(props, axis)) return { ...props };
    return tidy(props[max] === 'none' ? without(props, axis, max) : without(props, axis));
  }

  function toggleFull(props, axis, canFill = true) {
    if (isFull(props, axis)) return clear(props, axis);
    const rest = without(clear(props, axis), axis, `max-${axis}`);
    return { ...rest, [axis]: canFill ? '100%' : '100vh', [`max-${axis}`]: 'none', 'box-sizing': 'border-box', ...FLEX };
  }

  // computed: the page's own values, a minimum among them must not stop the element from shrinking.
  function setExact(props, axis, value, computed = {}) {
    const min = `min-${axis}`;
    const rest = without(clear(props, axis), axis);
    if (!value) return tidy(rest);
    const limited = !rest[min] && parseFloat(computed[min]) > parseFloat(value) && value.endsWith('px');
    return { ...rest, [axis]: value, [`max-${axis}`]: 'none', ...(limited ? { [min]: '0' } : {}), 'box-sizing': 'border-box', ...EXACT };
  }

  function setMin(props, axis, value) {
    const min = `min-${axis}`;
    const rest = without(isLegacy(props, axis) ? clear(props, axis) : props, min);
    return tidy(value ? { ...rest, [min]: value, 'box-sizing': 'border-box' } : rest);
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
  function describe(props) {
    const used = (...names) => Object.fromEntries(names.filter((k) => k in props).map((k) => [k, props[k]]));
    return AXES.flatMap((axis) => {
      const [min, max, side] = [`min-${axis}`, `max-${axis}`, axis === 'width' ? 'wide' : 'high'];
      const names = [];
      if (isFull(props, axis)) names.push({ done: `full ${axis}`, props: used(axis, max, 'box-sizing', ...Object.keys(FLEX)) });
      else if (parse(props[axis] || '') && !isLegacy(props, axis)) names.push({ done: `${props[axis]} ${side}`, props: used(axis, ...(isExact(props, axis) ? [max, 'box-sizing', 'flex', ...(props[min] === '0' ? [min] : [])] : [])) });
      if (minimum(props, axis)) {
        names.push({ done: `at least ${minimum(props, axis)} ${side}`, props: used(min, 'box-sizing', ...(isLegacy(props, axis) ? [axis, max] : [])) });
      }
      return names;
    });
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    size: { AXES, FILLS, clear, minimum, setMin, setExact, isFull, toggleFull, parse, step, describe },
  });
})();
