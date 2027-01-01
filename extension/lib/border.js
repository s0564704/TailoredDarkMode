(() => {
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const DEFAULTS = { width: '1px', style: 'solid', color: '@border' };
  const isOff = (value) => /^(?:none|hidden)$/.test(value) || parseFloat(value) === 0;

  // "1px 2px" -> [top, right, bottom, left]
  function expand(value) {
    const [top, right = top, bottom = top, left = right] = value.match(/(?:[^\s(]|\([^)]*\))+/g) || [''];
    return [top, right, bottom, left];
  }

  const sides = (props) => SIDES.filter((side) => `border-${side}-style` in props);

  function isVisible(values) {
    const widths = expand(values['border-width'] || '0');
    return expand(values['border-style'] || 'none').some((style, i) => !isOff(style) && !isOff(widths[i]));
  }

  // Sides are written last, so that they win over border-width, border-style and border-color.
  function draw(props, on) {
    const next = Object.fromEntries(Object.entries(props).filter(([prop]) => !/^border-(?:top|right|bottom|left)-(?:width|style|color)$/.test(prop)));
    for (const side of SIDES.filter((s) => on.includes(s))) {
      for (const [part, fallback] of Object.entries(DEFAULTS)) {
        const value = expand(props[`border-${part}`] || fallback)[SIDES.indexOf(side)];
        next[`border-${side}-${part}`] = isOff(value) ? fallback : value;
      }
    }
    return next;
  }

  const sync = (props) => draw(props, sides(props));

  function toggle(props, side) {
    const on = sides(props);
    if (side === 'all') return draw(props, on.length === 4 ? [] : SIDES);
    return draw(props, on.includes(side) ? on.filter((s) => s !== side) : [...on, side]);
  }

  // part: color, width or style. A color alone is invisible on an element without a border, so it draws one.
  function set(props, part, value, computed) {
    const next = { ...props };
    if (value) next[`border-${part}`] = value;
    else delete next[`border-${part}`];
    const on = sides(props);
    if (part !== 'color') return draw(next, isOff(value) ? [] : on);
    if (!value) return draw(next, on.length === 4 ? [] : on);
    const invisible = computed && !on.length && value !== 'transparent' && !isVisible({ ...computed, ...next });
    return draw(next, invisible ? SIDES : on);
  }

  // Computed values of a picked element include the sides drawn by its edit; this takes them out again.
  function original(computed, props) {
    const on = sides(props);
    const styles = expand(computed['border-style'] || 'none').map((style, i) => (on.includes(SIDES[i]) ? 'none' : style));
    return { ...computed, 'border-style': new Set(styles).size === 1 ? styles[0] : styles.join(' ') };
  }

  function describe(props) {
    const on = sides(props);
    if (!on.length) return '';
    return on.length === 4 ? 'border' : `border ${on.join(' and ')}`;
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, { border: { sides, sync, toggle, set, original, describe } });
})();
