(() => {
  const { rules: { splitParts, readDeclaration } } = TDM;
  const SIDE = /^border-(top|right|bottom|left)-(?:width|style|color)$/;
  const short = (text) => (text.length > 40 ? `${text.slice(0, 39)}…` : text);

  function findError(part, { supports, slots }) {
    if (part.includes('/*')) return 'A comment is not closed with */.';
    if (/[{}]/.test(part)) return 'Only "property: value;" works here, no selectors or { }.';
    const declaration = readDeclaration(part);
    if (!declaration) {
      return part.includes(':') ? `"${short(part)}" is not a complete "property: value".` : `"${short(part)}" needs a colon, like "color: red".`;
    }
    const [prop, value] = declaration;
    if (prop.startsWith('--')) return '';
    if (!supports(prop, 'initial')) return `There is no property "${prop}".`;
    const unknown = (value.match(/@[a-z][a-z-]*/g) || []).find((name) => !slots.includes(name.slice(1)));
    if (unknown) return `${unknown} is not a color of the palette.`;
    const plain = value.replace(/@[a-z][a-z-]*/g, 'red');
    if (supports(prop, plain)) return '';
    if (/\n\s*-{0,2}[a-z][\w-]*\s*:/i.test(value)) return `A ; is missing after "${short(`${prop}: ${value.split('\n')[0].trim()}`)}".`;
    if (/^-?[\d.]+$/.test(value) && supports(prop, `${value}px`)) return `${prop}: ${value} needs a unit, like ${value}px.`;
    return `"${short(value)}" does not work for ${prop}.`;
  }

  // supports(prop, value) and longhands(prop) come from the browser, labels name the controls of the editor.
  function check({ css, props = {} }, { supports, longhands, slots, labels }) {
    const errors = [];
    const items = Object.entries(props).map(([prop, value]) => ({ prop, value, control: true }));
    for (const part of splitParts(css)) {
      const error = findError(part, { supports, slots });
      if (error) errors.push(error);
      else {
        const [prop, value] = readDeclaration(part);
        items.push({ prop, value });
      }
    }

    const owner = new Map(); // longhand -> the last item that sets it
    for (const item of items) {
      item.parts = item.prop.startsWith('--') ? [item.prop] : longhands(item.prop);
      for (const part of item.parts) owner.set(part, item);
    }
    const notes = [];
    const replaced = new Map(); // item -> controls it makes useless
    for (const item of items) {
      if (!item.parts.length || item.parts.some((part) => owner.get(part) === item)) continue;
      const winner = owner.get(item.parts[0]);
      if (!item.control) notes.push(`"${short(`${item.prop}: ${item.value}`)}" is overwritten by "${short(`${winner.prop}: ${winner.value}`)}" below.`);
      else if (!winner.control) {
        const name = labels[item.prop] || item.prop.replace(SIDE, 'border-$1');
        replaced.set(winner, (replaced.get(winner) || new Set()).add(name));
      }
    }
    for (const [{ prop }, names] of replaced) {
      const list = [...names];
      notes.push(`${prop} overwrites what is set above: ${list.slice(0, 4).join(', ')}${list.length > 4 ? ' …' : ''}.`);
    }
    return { errors, notes };
  }

  globalThis.TDM = Object.assign(globalThis.TDM || {}, { cssHints: { check } });
})();
