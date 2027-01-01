(() => {
  if (!(document instanceof HTMLDocument) || !/html/.test(document.contentType)) return;

  const { engine, picker, detect, rules } = TDM;
  const isTop = window === window.top;
  let insertedCss = '';
  let currentPalette = null;
  let state = null;
  let running = null;
  let again = false;

  async function applyState() {
    state = await browser.runtime.sendMessage({ type: 'state' });
    if (!state) return;
    const { mode, bright } = state;
    // Without a verdict for this address yet, keep what the page shows now.
    const active = mode === 'on' || (mode === 'auto' && (bright ?? engine.isActive()));
    const css = rules.buildCss({ ...state, active });
    if (css !== insertedCss) {
      await browser.runtime.sendMessage({ type: 'css', insert: css, remove: insertedCss });
      insertedCss = css;
    }
    const palette = JSON.stringify(state.palette);
    if (!active || currentPalette !== palette) engine.stop();
    if (active) engine.start({ palette: state.palette, frameKind: isTop ? 'top' : 'frame' });
    currentPalette = palette;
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

  async function judge() {
    await refresh();
    if (!isTop || state?.mode !== 'auto' || !document.body) return;
    const bright = engine.whilePaused(detect.isBright);
    if (bright !== state.bright) await browser.runtime.sendMessage({ type: 'verdict', bright });
  }

  browser.runtime.onMessage.addListener((message) => {
    switch (message.type) {
      case 'refresh': {
        const before = state?.path;
        refresh().then(() => {
          if (state?.bright !== undefined || document.readyState !== 'complete') return;
          setTimeout(judge, state?.path === before ? 0 : 500);
        });
        break;
      }
      case 'pick': picker.start(); break;
      case 'pick-stop': picker.stop(); break;
      case 'pick-key': picker.key(message.key); break;
      case 'pick-parent': return Promise.resolve(picker.pickParent());
      case 'flash': picker.flashFirst(message.selector); break;
      case 'pick-frame': picker.pickFrame(message.frameId); break;
      case 'pick-hint': picker.pickHint(); break;
      case 'pick-back': picker.pickBack(); break;
      case 'outline-hint': picker.outlineHint(message.on); break;
      case 'outline-frame': picker.outlineFrame(message.frameId, message.on); break;
      case 'count': return Promise.resolve(picker.count(message.selector));
    }
  });

  const onDomReady = () => {
    if (detect.hasContent()) refresh().then(() => state?.bright === undefined && judge());
  };
  const onLoad = () => {
    refresh().then(() => state?.bright === undefined && judge());
    setTimeout(() => {
      engine.rescan();
      judge();
    }, 1500);
  };

  refresh();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  else onDomReady();
  if (document.readyState === 'complete') onLoad();
  else window.addEventListener('load', onLoad, { once: true });
})();
