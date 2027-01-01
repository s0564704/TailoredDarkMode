// Elements that leave their place on the page: "popout" floats in a corner, "stick" holds on to the top.
// "front", "back" and "moved" stay in the page, but need help across the layers of a page.
(() => {
  const POPOUT = '--tdm-popout';
  const STUCK = '--tdm-stuck'; // where a held "stick" was dragged to and its size, such as "left 20px top 60px width 300px"
  const RATIO = '--tdm-ratio'; // "keep" or "free" while resizing, without it pictures and videos keep theirs
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const PLACE = [...SIDES, 'position', 'z-index', 'width', 'height', RATIO];

  const isPopout = (props = {}) => POPOUT in props;

  function kind({ props = {}, enabled }) {
    if (enabled === false) return null;
    if (isPopout(props)) return 'popout';
    if (props.position === 'sticky' && props.top && props.top !== 'auto') return 'stick';
    return level(props);
  }

  function level(props) {
    const layer = Number(props['z-index'] || 0);
    if (layer >= 9999) return 'front';
    if (layer < 0) return 'back';
    return props.translate || props.width || props.height ? 'moved' : null;
  }

  const without = (props, names) => Object.fromEntries(Object.entries(props).filter(([prop]) => !names.includes(prop)));
  const clear = (props) => without(props, isPopout(props) ? [POPOUT, STUCK, ...PLACE] : [STUCK, 'position', 'top', 'z-index']);

  function stuck(props) {
    const words = (props[STUCK] || '').split(' ');
    return Object.fromEntries(words.flatMap((word, i) => (i % 2 ? [[words[i - 1], word]] : [])));
  }
  const geometry = (props) => (isPopout(props) ? props : stuck(props));

  // Measured from the closer sides, so it stays in its corner when the window changes its size.
  function sides({ left, top, width, height }, view) {
    const [right, bottom] = [view.width - left - width, view.height - top - height];
    const px = (n) => `${Math.max(0, Math.round(n))}px`;
    return {
      ...(left < right ? { left: px(left) } : { right: px(right) }),
      ...(top < bottom ? { top: px(top) } : { bottom: px(bottom) }),
    };
  }
  // to: new sides, a new size or both. An empty value takes one away.
  function move(props, to) {
    const old = geometry(props);
    const both = { ...(SIDES.some((side) => side in to) ? without(old, SIDES) : old), ...to };
    const next = without(both, Object.keys(both).filter((key) => both[key] === ''));
    return isPopout(props) ? next : { ...props, [STUCK]: Object.entries(next).flat().join(' ') };
  }

  // content/floats.js sets the attribute and the variables. The ids only add weight.
  const CSS = `
[data-tdm-float]:not(:fullscreen, #tdm#tdm#tdm#tdm) {
  position: var(--tdm-float-position, fixed) !important; inset: var(--tdm-float-inset) !important; z-index: var(--tdm-float-z) !important;
  width: var(--tdm-float-width) !important; height: var(--tdm-float-height) !important; aspect-ratio: var(--tdm-float-ratio) !important;
  min-width: 0 !important; max-width: none !important; min-height: var(--tdm-float-min, 0) !important; max-height: none !important;
  margin: 0 !important; transform: var(--tdm-float-scale, none) !important; transform-origin: var(--tdm-float-origin, 0 0) !important; translate: var(--tdm-float-move, none) !important; box-sizing: border-box !important; transition: none !important; clip-path: var(--tdm-float-clip, none) !important;
}
[data-tdm-below] { top: var(--tdm-below) !important; }
[data-tdm-ground] { isolation: isolate !important; }
[data-tdm-lower] { z-index: -1 !important; }
[data-tdm-float~="sized"]:not(:fullscreen, #tdm#tdm#tdm#tdm) { overflow: auto !important; }
[data-tdm-float~="bare"]:not(:fullscreen, #tdm#tdm#tdm#tdm) { padding: 0 !important; }
[data-tdm-float~="backed"]:not(:fullscreen, #tdm#tdm#tdm#tdm) { background-color: var(--tdm-float-back) !important; }
[data-tdm-float]:popover-open { border: 0; padding: 0; background: transparent; color: inherit; overflow: clip; }
`;

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    float: { POPOUT, STUCK, RATIO, SIDES, PLACE, CSS, isPopout, kind, level, clear, geometry, sides, move },
  });
})();
