(() => {
  const LIMIT = 50;
  const MODES = { auto: 'Auto', force: 'Force', off: 'Off' };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const create = (site) => ({ entries: [{ label: 'Start', detail: '', site: structuredClone(site) }], index: 0 });
  const current = ({ entries, index }) => structuredClone(entries[index].site);

  function push({ entries, index }, site, { label, detail = '' }) {
    const next = [...entries.slice(0, index + 1), { label, detail, site: structuredClone(site) }].slice(-LIMIT);
    return { entries: next, index: next.length - 1 };
  }

  const go = (history, index) => ({ ...history, index: Math.min(history.entries.length - 1, Math.max(0, index)) });

  // The saved history may be older than the site, for example after a change in another window.
  function restore(saved, site) {
    if (!saved) return create(site);
    return same(current(saved), site) ? saved : push(saved, site, name(current(saved), site));
  }

  const readable = (prop) => prop.replace(/^-+/, '').replace(/-/g, ' ');

  function nameEdit(before, after) {
    if (before.enabled !== after.enabled) return after.enabled ? 'Turned on' : 'Turned off';
    if (before.name !== after.name) return after.name ? `Renamed to “${after.name}”` : 'Name removed';
    if (before.path !== after.path) return after.path ? `Only on ${after.path}` : 'On all pages';
    if (before.selector !== after.selector) return 'Selector changed';
    if (before.inside !== after.inside) {
      return { children: 'Applied to children', all: 'Applied to all inside' }[after.inside] || 'Applied to the element only';
    }
    if (!before.cssOff !== !after.cssOff && before.css === after.css) return after.cssOff ? 'Custom CSS taken off' : 'Custom CSS applied';
    const { float } = TDM;
    if (float.kind(before) && float.kind(before) === float.kind(after)) {
      const [was, is] = [float.geometry(before.props), float.geometry(after.props)];
      if (was[float.RATIO] !== is[float.RATIO]) return is[float.RATIO] === 'keep' ? 'Popout keeps its aspect ratio' : 'Popout can be stretched';
      if (['width', 'height'].some((key) => was[key] !== is[key])) return 'Popout resized';
      if (float.SIDES.some((side) => was[side] !== is[side])) return 'Popout moved';
    }
    const words = (e) => TDM.presets.describe({ props: e.props, css: '' }).filter((word) => !/^\+?\d+ changes?$/.test(word));
    const [old, now] = [words(before), words(after)];
    const gained = now.filter((word) => !old.includes(word));
    if (gained.length) return gained.join(', ');
    const lost = old.filter((word) => !now.includes(word));
    if (lost.length) return `no longer ${lost.join(', ')}`;
    const prop = [...new Set([...Object.keys(before.props), ...Object.keys(after.props)])].find((p) => before.props[p] !== after.props[p]);
    if (prop === 'translate') return 'Moved';
    if (prop === TDM.copy.PROP) return TDM.copy.read(after.props)?.order === 'page' ? 'Copy in the order of the page' : 'Copy sorted';
    if (prop) return `${readable(prop)}: ${after.props[prop]?.replace('@', '') || 'reset'}`;
    return before.css.trim() && !after.css.trim() ? 'Custom CSS cleared' : 'Custom CSS';
  }

  function name(before, after) {
    if (before.mode !== after.mode) return { label: `Mode: ${MODES[after.mode]}` };
    if (!before.dimMedia !== !after.dimMedia) return { label: after.dimMedia ? 'Pictures and videos dimmed' : 'Pictures and videos back to normal' };
    const find = (list, id) => list.find((e) => e.id === id);
    const added = after.edits.filter((e) => !find(before.edits, e.id));
    const removed = before.edits.filter((e) => !find(after.edits, e.id));
    if (added.length > 1) return { label: `${added.length} edits imported` };
    if (added.length) {
      const [e] = added;
      return { label: nameEdit({ ...e, props: {}, css: '' }, e), detail: e.selector };
    }
    if (removed.length) return { label: 'Edit deleted', detail: removed[0].selector };
    const changed = after.edits.find((e) => !same(e, find(before.edits, e.id)));
    return changed ? { label: nameEdit(find(before.edits, changed.id), changed), detail: changed.selector } : { label: 'Changed' };
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    history: { create, current, push, go, restore, name },
  });
})();
