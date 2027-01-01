(() => {
  const { color } = TDM;
  const GRID = 6;

  function canvasIsDark() {
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    if (!scheme.includes('dark')) return false;
    return !scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches;
  }

  // true = bright, false = dark, null = a picture, says nothing about the page
  function brightnessBehind(el) {
    // A body background covers the whole window, also below the body box.
    const start = el === document.documentElement && document.body ? document.body : el;
    for (let node = start; node; node = node.parentElement) {
      if (/^(?:img|video|canvas|iframe|picture)$/.test(node.localName)) return null;
      const style = getComputedStyle(node);
      const bg = color.parse(style.backgroundColor);
      const layers = style.backgroundImage;
      if (layers.includes('gradient(')) {
        const stops = (layers.match(/rgba?\([^)]*\)/g) || []).map(color.parse).filter((c) => c && c[3] > 0.9);
        if (stops.length) return stops.every((c) => color.lightness(c) > 0.6);
      } else if (layers.includes('url(') && node.localName !== 'body' && node.localName !== 'html') return null;
      if (bg && bg[3] >= 0.5) return color.lightness(bg) > 0.6;
    }
    return !canvasIsDark();
  }

  function isBright() {
    let bright = 0;
    let dark = 0;
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        const el = document.elementFromPoint(((x + 0.5) / GRID) * innerWidth, ((y + 0.5) / GRID) * innerHeight);
        const verdict = brightnessBehind(el || document.documentElement);
        if (verdict === true) bright++;
        else if (verdict === false) dark++;
      }
    }
    return bright + dark ? bright > dark : !canvasIsDark();
  }

  const hasContent = () => !!document.body && document.body.innerText.trim().length > 200;

  TDM.detect = { isBright, hasContent };
})();
