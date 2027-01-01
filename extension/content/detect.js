(() => {
  const { color, selector: { deepRoots } } = TDM;
  const GRID = 6;
  const TYPICAL_DARK = 0.07;

  function canvasIsDark() {
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    if (!scheme.includes('dark')) return false;
    return !scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches;
  }

  // 0 to 1, null = a picture, says nothing about the page
  function lightnessBehind(el) {
    // A body background covers the whole window, also below the body box.
    const start = el === document.documentElement && document.body ? document.body : el;
    for (let node = start; node; node = node.parentElement) {
      if (/^(?:img|video|canvas|iframe|picture)$/.test(node.localName)) return null;
      const style = getComputedStyle(node);
      const bg = color.parse(style.backgroundColor);
      const layers = style.backgroundImage;
      if (layers.includes('gradient(')) {
        const stops = (layers.match(/rgba?\([^)]*\)/g) || []).map(color.parse).filter((c) => c && c[3] > 0.9);
        if (stops.length) return Math.min(...stops.map(color.lightness));
      } else if (layers.includes('url(') && node.localName !== 'body' && node.localName !== 'html') return null;
      if (bg && bg[3] >= 0.5) return color.lightness(bg);
    }
    return canvasIsDark() ? 0.12 : 1;
  }

  function sample() {
    const found = [];
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        const el = document.elementFromPoint(((x + 0.5) / GRID) * innerWidth, ((y + 0.5) / GRID) * innerHeight);
        const lightness = lightnessBehind(el || document.documentElement);
        if (lightness !== null) found.push(lightness);
      }
    }
    return found;
  }

  function isBright() {
    const found = sample();
    return found.length ? found.filter((l) => l > 0.6).length > found.length / 2 : !canvasIsDark();
  }

  // Lightness of the most common dark background, null on a bright page.
  function darkBase() {
    if (isBright()) return null;
    const counts = new Map();
    for (const l of sample()) if (l <= 0.6) counts.set(l, (counts.get(l) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? TYPICAL_DARK;
  }

  // Badges, switches and buttons are often bright on purpose, so only large areas and form fields count.
  function isBrightPart(el) {
    const { width, height } = el.getBoundingClientRect();
    if (width * height < (/^(?:input|textarea|select)$/.test(el.localName) ? 1500 : 15000)) return false;
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible') return false;
    const bg = color.parse(style.backgroundColor);
    if (bg && bg[3] >= 0.75) return color.lightness(bg) > 0.85;
    if (!style.backgroundImage.includes('gradient(')) return false;
    const stops = (style.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(color.parse);
    return stops.length > 0 && stops.every((c) => c[3] > 0.9 && color.lightness(c) > 0.85);
  }

  const hasBrightPart = (start = document) => (start !== document && isBrightPart(start))
    || deepRoots(start).some((root) => [...root.querySelectorAll('*')].some(isBrightPart));

  const hasContent = () => !!document.body && document.body.innerText.trim().length > 200;

  TDM.detect = { darkBase, hasBrightPart, hasContent, TYPICAL_DARK };
})();
