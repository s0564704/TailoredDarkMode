const ICONS = {
  pick: 'M4 4l7 17 2.5-7.5L21 11z',
  add: 'M12 5v14M5 12h14',
  own: 'M12 4l2.2 5.3 5.8.5-4.4 3.8 1.3 5.6-4.9-3-4.9 3 1.3-5.6L4 9.8l5.8-.5z',
  accept: 'M4 12.5l5.5 5.5L20 7',
  undo: 'M9 14L4 9l5-5M4 9h10a5.5 5.5 0 0 1 0 11h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a5.5 5.5 0 0 0 0 11h3',
  history: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3.5 2',
  moveUp: 'M5 4h14M12 20V9M7.5 13.5L12 9l4.5 4.5',
  back: 'M20 12H5M11 6l-6 6 6 6',
  parent: 'M4 4h16v16H4zM9 9h6v6H9z',
  remove: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  hide: 'M3 3l18 18M10 5.2A10 10 0 0 1 22 12a17 17 0 0 1-3 3.8M6.5 6.7A16 16 0 0 0 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.5-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  dim: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1 1M17.4 17.4l1 1M5.6 18.4l1-1M17.4 6.6l1-1',
  stick: 'M4 4h16M12 20V8M7 13l5-5 5 5',
  unstick: 'M4 4h16M12 8v12M7 15l5 5 5-5',
  popout: 'M10 19H4V5h16v6M13 14h8v6h-8zM7 8l4 4M11 8.5V12H7.5',
  duplicate: 'M8 8h12v12H8zM16 8V4H4v12h4',
  rename: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM13.5 7l3.5 3.5',
  front: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  behind: 'M7 9.5L3 12l9 5 9-5-4-2.5M12 3l6 3.5-6 3.5-6-3.5zM12 17v4M9.5 19l2.5 2.5 2.5-2.5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6 11h12v9H6zM8.5 11V6.5a3.5 3.5 0 0 1 6.9-.8',
  'move-left': 'M20 12H5M11 6l-6 6 6 6',
  'move-up': 'M12 20V5M6 11l6-6 6 6',
  'move-down': 'M12 4v15M6 13l6 6 6-6',
  'move-right': 'M4 12h15M13 6l6 6-6 6',
  wide: 'M3 5v14M21 5v14M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3',
  tall: 'M5 3h14M5 21h14M12 7v10M9 10l3-3 3 3M9 14l3 3 3-3',
  clear: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 15l6-6',
  invert: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 8h7M12 12h9M12 16h7',
  'corner-square': 'M5 20V5h15',
  'corner-slight': 'M5 20V9a4 4 0 0 1 4-4h11',
  'corner-round': 'M5 20v-4A11 11 0 0 1 16 5h4',
  'corner-pill': 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z',
  'border-all': 'M4 4h16v16H4z',
  'border-left': 'M4 4v16M12 4h.01M20 4h.01M20 12h.01M12 20h.01M20 20h.01',
  'border-right': 'M20 4v16M4 4h.01M12 4h.01M4 12h.01M4 20h.01M12 20h.01',
  'border-top': 'M4 4h16M4 12h.01M20 12h.01M4 20h.01M12 20h.01M20 20h.01',
  'border-bottom': 'M4 20h16M4 4h.01M12 4h.01M20 4h.01M4 12h.01M20 12h.01',
};

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

for (const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));
