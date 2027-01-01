(() => {
  const close = (a, b) => Math.abs(a - b) <= Math.min(8, a / 4);
  const sameSize = (a, b) => close(a.width, b.width) && close(a.height, b.height);
  const area = (a) => a.width * a.height;
  const isStuck = (a) => a.position === 'sticky' || a.position === 'fixed';

  // Levels are { width, height, position, box, alone, root, maxWidth, clips }, ancestors go from the inside out.
  // "alone" means nothing but the way down to the picked element is visible in there.
  function suggest(picked, ancestors, { view, framed }) {
    if (picked.root) return framed ? { index: -1, reason: 'frame' } : null;
    if (!area(picked)) return null;
    const fillsPage = (a) => a.width >= view.width * 0.9 && a.height >= view.height * 0.9;
    const around = ancestors.filter((a) => !a.root);
    const chain = around.filter((a) => a.alone);

    const stuck = isStuck(picked) ? -1 : around.findIndex((a) => isStuck(a)
      && (a.alone ? !fillsPage(picked) : !fillsPage(a) && area(picked) >= area(a) / 2));
    if (stuck >= 0) return { index: stuck, reason: 'sticky' };

    const box = picked.box ? -1 : chain.findIndex((a) => a.box);
    if (box >= 0 && !fillsPage(chain[box])
      && (chain[box].height - picked.height <= 96 || picked.height >= chain[box].height / 2)) {
      return { index: box, reason: chain[box].box };
    }

    if (framed && (fillsPage(picked) || ancestors.some((a) => a.root && a.alone))) return { index: -1, reason: 'frame' };

    const end = chain.findIndex((a) => !sameSize(picked, a) || fillsPage(a));
    const same = (end < 0 ? chain.length : end) - 1;
    if (same >= 0) return { index: same, reason: 'same' };

    const limit = chain.findIndex((a, i) => {
      const room = (around[i + 1]?.width ?? view.width) > a.width + 8;
      const narrows = a.maxWidth && a.width >= a.maxWidth - 1 && picked.width >= a.width * 0.8 && room;
      const cuts = a.clips && (picked.width > a.width + 8 || picked.height > a.height + 8);
      return !fillsPage(a) && (narrows || cuts);
    });
    return limit >= 0 ? { index: limit, reason: 'limit' } : null;
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, { wrapper: { suggest } });
})();
