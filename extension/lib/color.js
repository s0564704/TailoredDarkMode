(() => {
  const COLOR = /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab)\([^()]*\)|(?<![\w-])(?:white|black|whitesmoke|snow|gainsboro|lightgr[ae]y|silver|gr[ae]y|darkgr[ae]y|dimgr[ae]y)(?![\w-])/gi;
  const NAMED = {
    white: 255, snow: 251, whitesmoke: 245, gainsboro: 220, lightgray: 211, lightgrey: 211, silver: 192,
    darkgray: 169, darkgrey: 169, gray: 128, grey: 128, dimgray: 105, dimgrey: 105, black: 0,
  };

  const clamp = (n, max) => Math.min(max, Math.max(0, n));

  function hslToRgb(h, s, l) {
    const f = (n) => {
      const k = (n + h / 30) % 12;
      return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return [f(0), f(8), f(4)];
  }

  function rgbToHsl([r, g, b]) {
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    const d = max - min;
    const l = (max + min) / 2;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const [R, G, B] = [r / 255, g / 255, b / 255];
    const h = max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    return [h * 60, s, l];
  }

  function oklabToRgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((c) => 255 * clamp(c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055, 1));
  }

  // Returns [r, g, b, a] with channels 0-255 and alpha 0-1, or null.
  function parse(token) {
    const t = token.trim().toLowerCase();
    if (t in NAMED) return [NAMED[t], NAMED[t], NAMED[t], 1];
    if (t[0] === '#') {
      let h = t.slice(1);
      if (h.length < 6) h = [...h].map((c) => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      const n = h.match(/../g).map((x) => parseInt(x, 16));
      return [n[0], n[1], n[2], n.length > 3 ? n[3] / 255 : 1];
    }
    const fn = /^(rgb|hsl|oklch|oklab)a?\((.*)\)$/.exec(t);
    if (!fn) return null;
    const parts = fn[2].replace(/\bnone\b/g, '0').match(/-?[\d.]+(?:e-?\d+)?(?:%|[a-z]+)?/g);
    if (!parts || parts.length < 3) return null;
    const num = (s, full) => (s.endsWith('%') ? (parseFloat(s) / 100) * full : parseFloat(s));
    const hue = (s) => {
      const unit = { turn: 360, rad: 180 / Math.PI, grad: 0.9 }[s.replace(/[-\d.]/g, '')] || 1;
      return (((parseFloat(s) * unit) % 360) + 360) % 360;
    };
    const alpha = parts[3] ? clamp(num(parts[3], 1), 1) : 1;
    let rgb;
    if (fn[1] === 'rgb') rgb = parts.slice(0, 3).map((p) => clamp(num(p, 255), 255));
    else if (fn[1] === 'hsl') rgb = hslToRgb(hue(parts[0]), parseFloat(parts[1]) / 100, parseFloat(parts[2]) / 100);
    else if (fn[1] === 'oklab') rgb = oklabToRgb(num(parts[0], 1), num(parts[1], 0.4), num(parts[2], 0.4));
    else {
      const c = num(parts[1], 0.4);
      const h = (hue(parts[2]) * Math.PI) / 180;
      rgb = oklabToRgb(num(parts[0], 1), c * Math.cos(h), c * Math.sin(h));
    }
    return [...rgb, alpha];
  }

  const spread = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);
  const isNeutral = (c) => spread(c) <= 20;
  const lightness = ([r, g, b]) => (Math.max(r, g, b) + Math.min(r, g, b)) / 510;
  const luminance = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  const slot = (name, alpha = 1) => {
    if (alpha >= 0.995) return `var(--tdm-${name})`;
    return `color-mix(in srgb, var(--tdm-${name}) ${Math.round(alpha * 100)}%, transparent)`;
  };

  function shiftLightness(c, l, saturation = 1) {
    const [h, s] = rgbToHsl(c);
    const rgb = hslToRgb(h, s * saturation, l).map(Math.round).join(', ');
    return c[3] === 1 ? `rgb(${rgb})` : `rgba(${rgb}, ${+c[3].toFixed(3)})`;
  }

  // Lightness of the page's own dark background while that theme is replaced, otherwise null.
  let base = null;
  let keepDark = false; // a dark page whose own dark colors stay
  function usePage({ darkBase = null, dark = false } = {}) {
    base = darkBase;
    keepDark = dark && darkBase === null;
  }
  // Dark themes often use slate tones, which are a bit too blue to count as neutral.
  const isSlate = (c) => spread(c) <= 45;

  // Returns null for colors that are handled like on a bright page.
  function convertDark(c, kind) {
    const l = lightness(c);
    const a = c[3];
    if (kind === 'text') return l > 0.5 && a > 0.3 ? slot(l > 0.75 ? 'text' : 'muted', a) : null;
    if (kind === 'border') return l < 0.6 && a > 0.35 ? slot(l < 0.3 ? 'border' : 'border-strong', a) : null;
    if (kind === 'shadow') return l > 0.05 && l < 0.6 && a > 0.9 ? slot('border', a) : null;
    if (l > 0.6 || a < 0.75) return null;
    const above = l - base;
    if (above < -0.015) return slot('sunken', a);
    if (above <= 0.015) return slot('bg', a);
    return slot(above <= 0.07 ? 'surface' : 'raised', a);
  }

  function convert(token, kind) {
    const c = parse(token);
    if (!c || c[3] === 0) return token;
    const l = lightness(c);
    const a = c[3];

    const replaced = base !== null && isSlate(c) && convertDark(c, kind);
    if (replaced) return replaced;
    if (!isNeutral(c)) {
      if (kind === 'text' && luminance(c) < 0.22) {
        let light = 0.6;
        while (light < 0.95 && luminance(parse(shiftLightness(c, light))) < 0.3) light += 0.02;
        return shiftLightness(c, light);
      }
      if (kind === 'bg' && l > 0.85 && a >= 0.5) return shiftLightness(c, 0.25, 0.5);
      return token;
    }
    if (kind === 'text') {
      if (l > 0.5) return token;
      if (a < 1) return slot('text', Math.min(1, a + 0.12));
      return slot(l < 0.3 ? 'text' : 'muted');
    }
    if (keepDark && l < 0.6) return token;
    if (kind === 'border') {
      if (l < 0.3 && a <= 0.35) return slot('text', Math.min(0.2, a + 0.05));
      if (a < 0.5 && l >= 0.3) return token;
      return slot(l > 0.7 ? 'border' : 'border-strong', a);
    }
    if (kind === 'shadow') return l > 0.85 && a > 0.5 ? slot('border', a) : token;
    if (l < 0.3 && a <= 0.2) return slot('text', a + 0.07);
    if (a < 0.5) return token;
    if (l > 0.985) return slot('bg', a);
    if (l > 0.93) return slot('surface', a);
    return l > 0.6 ? slot('raised', a) : token;
  }

  const KINDS = ['bg', 'text', 'border'];
  const VARIANT = /--tdm(-|$)/;

  // var(--x) becomes var(--x--tdm-bg, var(--x)); the engine defines that variant next to --x.
  function rewriteVars(value, kind) {
    let out = '';
    let i = 0;
    while (i < value.length) {
      const start = value.indexOf('var(', i);
      if (start < 0) break;
      let depth = 1;
      let end = start + 4;
      while (end < value.length && depth) {
        if (value[end] === '(') depth++;
        else if (value[end] === ')') depth--;
        end++;
      }
      const original = value.slice(start, end);
      const inner = original.slice(4, -1);
      const comma = inner.indexOf(',');
      const name = (comma < 0 ? inner : inner.slice(0, comma)).trim();
      out += value.slice(i, start);
      if (VARIANT.test(name)) out += original;
      else {
        const fallback = comma < 0 ? '' : `,${rewriteVars(inner.slice(comma + 1), kind)}`;
        out += `var(${name}--tdm-${kind}, var(${name}${fallback}))`;
      }
      i = end;
    }
    return out + value.slice(i);
  }

  function outsideUrls(value, fn) {
    const urls = [];
    const masked = value.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/gi, (u) => `\u0001${urls.push(u) - 1}\u0001`);
    return fn(masked).replace(/\u0001(\d+)\u0001/g, (_, i) => urls[i]);
  }

  const TINT = /(?<![\w-])(?:black|#000(?:000)?|rgb\(0, 0, 0\))(?= ([\d.]+)%, ?transparent\))/gi;

  function convertValue(value, kind) {
    return outsideUrls(value, (v) => {
      let tinted = v;
      if (kind === 'bg' && v.includes('color-mix(')) {
        tinted = v.replace(TINT, (t, pct) => (pct <= 20 ? 'var(--tdm-text)' : t));
      }
      return rewriteVars(tinted.replace(COLOR, (t) => convert(t, kind)), VAR_KIND[kind] || kind);
    });
  }
  const VAR_KIND = { shadow: 'border' };

  const isLight = (c) => c && isNeutral(c) && lightness(c) > 0.85;

  // Scrims over images and colorful gradients stay; only gradients with an opaque light stop are backgrounds.
  function convertGradient(value) {
    if (!/gradient\(/.test(value)) return value;
    return outsideUrls(value, (v) => {
      const opaque = (v.match(COLOR) || []).map(parse).filter((c) => c && c[3] > 0.9);
      if (base !== null && opaque.length && opaque.every((c) => isSlate(c) && lightness(c) < 0.5)) {
        return rewriteVars(v.replace(COLOR, (t) => convert(t, 'bg')), 'bg');
      }
      const lightBase = opaque.some(isLight);
      const stops = lightBase
        ? v.replace(COLOR, (t) => {
          const c = parse(t);
          return isLight(c) ? slot('bg', c[3]) : t;
        })
        : v;
      return rewriteVars(stops, 'bg');
    });
  }

  // "255 255 255" or "0 0% 100%", used as rgb(var(--x)) and hsl(var(--x)).
  function convertTriple(value, kind, palette) {
    const m = /^\s*([\d.]+)(?:deg)?(\s*,\s*|\s+)([\d.]+)(%?)\2([\d.]+)\4\s*$/.exec(value);
    if (!m) return null;
    const isHsl = m[4] === '%';
    const converted = convert(isHsl ? `hsl(${m[1]} ${m[3]}% ${m[5]}%)` : `rgb(${m[1]} ${m[3]} ${m[5]})`, kind);
    const name = /^var\(--tdm-([\w-]+)\)$/.exec(converted);
    const rgb = parse(name ? palette[name[1]] : converted);
    if (!rgb) return value;
    if (!isHsl) return rgb.slice(0, 3).map(Math.round).join(m[2]);
    const [h, s, l] = rgbToHsl(rgb);
    return [Math.round(h), `${Math.round(s * 100)}%`, `${Math.round(l * 100)}%`].join(m[2]);
  }

  const mayHoldColor = (value) => value.includes('var(') || value.search(COLOR) >= 0;

  function isColorful(value) {
    return (value.match(COLOR) || []).some((t) => {
      const c = parse(t);
      if (!c || isNeutral(c) || (base !== null && isSlate(c) && lightness(c) < 0.5)) return false;
      return c[3] > 0.5 && lightness(c) <= 0.85;
    });
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    color: {
      KINDS, VARIANT, parse, isNeutral, lightness, luminance, contrast, convert, usePage,
      convertValue, convertGradient, convertTriple, mayHoldColor, isColorful,
    },
  });
})();
