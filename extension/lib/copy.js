// A second copy of an element, with an order of its own: what is saved about it, and how its entries are sorted.
(() => {
  const PROP = '--tdm-copy'; // "<id> page", "<id> reverse", "<id> up <key>" or "<id> down <key>"
  const ATTR = 'data-tdm-copy';
  const PLACE = ['visibility', 'position', 'top', 'right', 'bottom', 'left', 'translate', 'z-index'];

  function read(props = {}) {
    const [, id, order, key = ''] = /^(\w+) (page|reverse|up|down)(?: (\S+))?$/.exec(props[PROP] || '') || [];
    return id && (key || !/up|down/.test(order)) ? { id, order, key } : null;
  }
  const write = ({ id, order, key }) => [id, order, ...(/up|down/.test(order) ? [key] : [])].join(' ');
  const newId = () => crypto.randomUUID().slice(0, 8);
  const selectorFor = (id) => `[${ATTR}="${id}"]`;

  // Copies must not shift the positions in saved selectors, nor be hit by them: their entries have another order.
  function skipCopies(selector) {
    if (!selector.includes(':nth-of-type(') || selector.includes(ATTR)) return selector;
    const counted = selector.replace(/([\w-]+):nth-of-type\((\d+)\)/g, `$1:nth-child($2 of $1:not([${ATTR}]))`);
    return selector.includes('::') ? counted : `:is(${counted}):not([${ATTR}], [${ATTR}] *)`;
  }

  // What the original looks like, without where it is or that it is hidden.
  const look = (props) => Object.fromEntries(Object.entries(props)
    .filter(([prop, value]) => prop !== PROP && !PLACE.includes(prop) && !(prop === 'display' && value === 'none')));

  const SCALE = { k: 1e3, tsd: 1e3, m: 1e6, mio: 1e6, b: 1e9, mrd: 1e9 };
  const SECONDS = [[/^(?:s$|se)/, 1], [/^(?:mo)/, 2629800], [/^(?:m)/, 60], [/^(?:h|st)/, 3600], [/^(?:d|t)/, 86400], [/^w/, 604800], [/^[yj]/, 31557600]];

  function toNumber(digits, scaled) {
    let text = digits.replace(/[\s\u00a0\u202f'’]/g, '');
    const separators = text.match(/[.,]/g) || [];
    const last = separators.at(-1);
    const mixed = new Set(separators).size > 1;
    const grouped = !mixed && (separators.length > 1 || (!scaled && /^-?[1-9]\d{0,2}[.,]\d{3}$/.test(text)));
    if (grouped || !last) text = text.replace(/[.,]/g, '');
    else {
      const at = text.lastIndexOf(last);
      text = `${text.slice(0, at).replace(/[.,]/g, '')}.${text.slice(at + 1)}`;
    }
    return Number(text);
  }

  function readNumber(text) {
    const clock = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(text);
    if (clock) return Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
    const found = /[-−]?\d(?:[\d.,'’\u00a0\u202f]*\d)?/.exec(text);
    if (!found) return null;
    const [, unit = ''] = /^\s?(k|m|b|tsd|mio|mrd)\b/i.exec(text.slice(found.index + found[0].length)) || [];
    // "Chapter 3 of the long story" is a text.
    const words = text.replace(found[0], ' ').match(/\p{L}+/gu) || [];
    if (words.length > 2 || words.join('').length > 16) return null;
    const number = toNumber(found[0].replace('−', '-'), !!unit) * (SCALE[unit.toLowerCase()] || 1);
    return Number.isFinite(number) ? number : null;
  }

  function readDate(text, now) {
    const [, amount, unit] = /^(?:vor )?(\d+|an?|eine[mnr]?) ?([a-z]+)(?: ago)?\.?$/i.exec(/ ago$|^vor /i.test(text) ? text : '') || [];
    if (unit) {
      const [, seconds] = SECONDS.find(([start]) => start.test(unit.toLowerCase())) || [];
      return seconds ? now - (Number(amount) || 1) * seconds * 1000 : null;
    }
    const [, day, month, year] = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\b/.exec(text) || [];
    if (year) return Date.UTC(year, month - 1, day);
    const dated = /^\d{4}-\d\d-\d\d/.test(text) || (/\b\d{4}\b/.test(text) && /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(text));
    const time = dated ? Date.parse(text) : NaN;
    return Number.isNaN(time) ? null : time;
  }

  // values: one per entry, undefined where an entry has none
  function measure(values, now = Date.now()) {
    const given = values.filter((value) => value !== undefined);
    for (const [kind, parse] of [['date', readDate], ['number', readNumber]]) {
      const parsed = values.map((value) => (value === undefined ? null : parse(value, now)));
      if (given.length && parsed.filter((value) => value !== null).length >= given.length * 0.8) return { kind, parsed };
    }
    return { kind: 'text', parsed: values.map((value) => value ?? null) };
  }

  // rows: for every entry a map from the place of a text in it to the text
  function columns(rows) {
    const keys = new Set(rows.flatMap((row) => [...row.keys()]));
    return [...keys].flatMap((key) => {
      const values = rows.map((row) => row.get(key));
      const given = values.filter((value) => value !== undefined);
      if (given.length < rows.length * 0.6 || new Set(given).size < 2) return [];
      return [{ key, sample: given[0].slice(0, 40), kind: measure(values).kind }];
    }).slice(0, 10);
  }

  // The places of the entries in their new order. Entries without a value come last.
  function arrange(rows, { order, key }, now) {
    const places = rows.map((row, i) => i);
    if (order === 'reverse') return places.reverse();
    if (order === 'page') return places;
    const { kind, parsed } = measure(rows.map((row) => row.get(key)), now);
    const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const direction = order === 'down' ? -1 : 1;
    return places.sort((a, b) => {
      const [x, y] = [parsed[a], parsed[b]];
      if (x === null || y === null) return (x === null) - (y === null);
      return direction * (kind === 'text' ? compare(x, y) : x - y);
    });
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, {
    copy: { PROP, ATTR, read, write, newId, selectorFor, skipCopies, look, readNumber, readDate, columns, arrange },
  });
})();
