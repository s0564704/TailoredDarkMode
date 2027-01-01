(() => {
  const reveal = () => document.documentElement?.setAttribute('data-tdm-ready', '');
  if (!(document instanceof HTMLDocument) || !/html/.test(document.contentType)) {
    reveal();
    return;
  }
  if (window !== window.top) document.documentElement?.setAttribute('data-tdm-wait', '');

  const { engine, picker, detect, rules, floats, copies, selector } = TDM;
  const isTop = window === window.top;
  let insertedCss = '';
  let currentLook = null;
  let darkBase; // of the page itself: undefined = not measured yet, null = bright
  const isDark = () => typeof darkBase === 'number';
  let brightPart = false; // something on a dark page is bright
  let partObserver = null;
  let state = null;
  let running = null;
  let again = false;

  async function applyState() {
    state = await browser.runtime.sendMessage({ type: 'state' });
    if (!state) return;
    const { mode } = state;
    const keepDark = mode === 'auto' && isDark();
    const active = mode !== 'off' && (!keepDark || brightPart);
    const css = rules.buildCss({ ...state, active, keepDark });
    if (css !== insertedCss) {
      await browser.runtime.sendMessage({ type: 'css', insert: css, remove: insertedCss });
      insertedCss = css;
    }
    copies.sync(state);
    floats.sync(state);
    if (mode === 'force' && darkBase === undefined && document.body) darkBase = engine.whilePaused(detect.darkBase);
    const force = mode === 'force';
    const look = {
      palette: state.palette,
      // Without "force" a page that is dark itself also keeps the color behind it.
      frameKind: isTop && (force || !isDark()) ? 'top' : 'frame',
      darkBase: force ? darkBase ?? (darkBase === null ? null : detect.TYPICAL_DARK) : null,
      dark: isDark(),
    };
    const key = JSON.stringify(look);
    if (!active || currentLook !== key) engine.stop();
    if (active) engine.start(look);
    currentLook = key;
    if (keepDark && !brightPart) waitForBrightPart();
    else stopWaiting();
  }

  function stopWaiting() {
    partObserver?.disconnect();
    partObserver = null;
  }

  // Nothing is converted on a dark page until something bright shows up, for example a dialog.
  function waitForBrightPart() {
    if (partObserver) return;
    let added = [document.documentElement]; // Once in full: unstyled form fields lose our colors only now.
    let timer = 0;
    const look = () => {
      timer = 0;
      const found = added.some((el) => el.isConnected && detect.hasBrightPart(el));
      added = [];
      if (!found) return;
      brightPart = true;
      refresh();
    };
    partObserver = new MutationObserver((mutations) => {
      for (const { addedNodes } of mutations) added.push(...[...addedNodes].filter((node) => node.nodeType === Node.ELEMENT_NODE));
      if (added.length && !timer) timer = setTimeout(look, 300);
    });
    partObserver.observe(document, { childList: true, subtree: true });
    look();
  }

  function refresh() {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await applyState();
      } while (again);
    })().catch((error) => console.warn('[Tailored Dark Mode]', error)).finally(() => { running = null; });
    return running;
  }

  // Looks at the page's own colors.
  async function judge() {
    await refresh();
    if (!state || !document.body) return;
    const [base, bright] = engine.whilePaused(() => {
      const found = detect.darkBase();
      return [found, found !== null && ((brightPart && found === darkBase) || detect.hasBrightPart())];
    });
    if (base === darkBase && bright === brightPart) return;
    darkBase = base;
    brightPart = bright;
    await refresh();
    if (isTop) browser.runtime.sendMessage({ type: 'judged' }).catch(() => {});
  }

  browser.runtime.onConnect.addListener((port) => {
    if (port.name === 'selected') picker.frameSelected(port);
  });

  browser.runtime.onMessage.addListener((message) => {
    switch (message.type) {
      case 'refresh': {
        const before = state?.path;
        refresh().then(() => {
          if (state?.path !== before && document.readyState === 'complete') setTimeout(judge, 500);
        });
        break;
      }
      case 'hold': floats.holdKey(message.down); break;
      case 'is-dark': return Promise.resolve(isDark());
      case 'pick': picker.start(); break;
      case 'pick-stop': picker.stop(); break;
      case 'pick-key': picker.key(message.key); break;
      case 'pick-parent': return Promise.resolve(picker.pickParent());
      case 'reopen': picker.reopen(message.selector); break;
      case 'pick-frame': picker.pickFrame(message.frameId); break;
      case 'sort-fields': return Promise.resolve(copies.fields(message.selector));
      case 'pick-matching': picker.pickMatching(selector.query(message.selector)[0]); break;
      case 'measure': return Promise.resolve(picker.measureSelected());
      case 'pick-hint': picker.pickHint(); break;
      case 'pick-back': picker.pickBack(); break;
      case 'outline': picker.outlineTarget(message.target, message.on); break;
      case 'outline-frame': picker.outlineFrame(message.frameId, message.on); break;
      case 'count': return Promise.resolve(picker.count(message.selector));
    }
  });

  const onDomReady = () => {
    if (document.body) watchTheme();
    if (detect.hasContent()) judge();
  };
  const onLoad = () => {
    if (darkBase === undefined) judge();
    setTimeout(() => {
      engine.rescan();
      judge();
    }, 1500);
  };

  // Many sites set their theme by script, some long after the page has loaded.
  const THEME = ['class', 'data-theme', 'data-color-mode', 'data-bs-theme'];
  let themeTimer = 0;
  const themeObserver = new MutationObserver((mutations) => {
    const changed = mutations.some(({ target, attributeName, oldValue }) => {
      const value = target.getAttribute(attributeName);
      return value !== oldValue && /dark|light|night|theme/i.test(`${value} ${oldValue}`);
    });
    if (!changed) return;
    clearTimeout(themeTimer);
    themeTimer = setTimeout(judge, 300);
  });
  const watchTheme = () => [document.documentElement, document.body].forEach((el) => {
    themeObserver.observe(el, { attributes: true, attributeOldValue: true, attributeFilter: THEME });
  });

  const headIsRead = () => new Promise((done) => {
    if (document.body) done();
    else {
      const observer = new MutationObserver(() => {
        if (!document.body) return;
        observer.disconnect();
        done();
      });
      observer.observe(document, { childList: true, subtree: true });
    }
  });

  setTimeout(reveal, 3000);
  refresh().then(headIsRead).then(engine.settled).finally(reveal);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  else onDomReady();
  if (document.readyState === 'complete') onLoad();
  else window.addEventListener('load', onLoad, { once: true });
})();
