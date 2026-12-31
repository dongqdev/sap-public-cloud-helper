// Keep the GPU surface decorative. The real button and SVG stay in the DOM.
(() => {
  const home = document.querySelector('.home-tab');
  const target = home.querySelector('.home-lens');
  const reduced = matchMedia(
    '(prefers-reduced-transparency: reduce), (prefers-reduced-motion: reduce), (forced-colors: active)',
  );
  let lens;
  let loading;
  function enabled() {
    return !reduced.matches && document.documentElement.dataset.palette !== 'hc';
  }
  function sync() {
    if (!enabled()) {
      lens?.destroy?.();
      lens = null;
      target.removeAttribute('style');
      home.classList.remove('glass-ready');
      return;
    }
    if (lens || loading) return;
    if (!window.liquidGL) {
      loading = document.createElement('script');
      loading.src = chrome.runtime.getURL('popup/vendor/liquidGL.js');
      loading.onload = () => {
        loading = null;
        if (window.liquidGL) sync();
      };
      document.head.append(loading);
      return;
    }
    try {
      lens = window.liquidGL({
        engine: 'webgl',
        target: '.home-lens',
        snapshot: '.nav-tabs',
        resolution: 1,
        refraction: 0.04,
        bevelDepth: 0.1,
        bevelWidth: 0.2,
        shadow: false,
        specular: true,
        tilt: false,
        reveal: 'none',
        on: { init: () => home.classList.toggle('glass-ready', enabled()) },
      });
    } catch {
      home.classList.remove('glass-ready');
    }
  }
  reduced.addEventListener('change', sync);
  new MutationObserver(sync).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-palette'],
  });
  window.addEventListener('load', sync, { once: true });
})();
