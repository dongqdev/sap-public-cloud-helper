// Synchronous, device-local preferences avoid a flash of the wrong palette.
(function () {
  const modeKey = 'sap-helper-theme';
  const paletteKey = 'sap-helper-palette';
  const palettes = ['sap', 'jade', 'pink', 'github', 'claude', 'nord', 'dracula', 'hc'];
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const ICONS = {
    system:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    light:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>',
  };

  const LABELS = { system: 'theme', light: 'light', dark: 'dark' };

  const NEXT = { system: 'light', light: 'dark', dark: 'system' };

  function read(key, valid) {
    try {
      const value = localStorage.getItem(key);
      if (valid.includes(value)) return value;
    } catch {
      /* Use the device default if storage is disabled. */
    }
    return valid[0];
  }

  let mode = read(modeKey, Object.keys(NEXT));
  let palette = read(paletteKey, palettes);

  // Export only resolved color roles for our isolated automation overlay.
  // Loading the global palette stylesheet in a launchpad would restyle SAP itself.
  let lastColors;
  function syncOverlay() {
    const style = getComputedStyle(root);
    const roles = [
      'surface',
      'color-foreground',
      'btn-primary-bg',
      'btn-primary-ink',
      'line-strong',
      'status-good',
      'status-bad',
      'color-accent',
    ];
    const colors = Object.fromEntries(
      roles.map((key) => [key, style.getPropertyValue('--' + key).trim()]),
    );
    const snapshot = JSON.stringify(colors);
    if (colors.surface && snapshot !== lastColors) {
      lastColors = snapshot;
      chrome.storage.local.set({ overlayColors: colors }).catch(() => {});
    }
  }
  function apply() {
    const dark = mode === 'system' ? system.matches : mode === 'dark';
    root.dataset.theme = dark ? 'dark' : 'light';
    root.classList.toggle('dark', dark);
    if (palette === 'jade') delete root.dataset.palette;
    else root.dataset.palette = palette;
    if (document.readyState !== 'loading') syncOverlay();
  }

  apply();
  system.addEventListener('change', apply);

  function wireControls() {
    const toggle = document.getElementById('themeToggleBtn');
    const colors = document.getElementById('paletteSelect');
    const appearance = document.getElementById('appearanceSelect');

    function render() {
      apply();
      if (colors) colors.value = palette;
      if (appearance) appearance.value = mode;
      toggle.innerHTML = ICONS[mode];
      toggle.title = t(LABELS[mode]);
      toggle.setAttribute('aria-label', toggle.title);
    }
    function change(key, value) {
      if (key === modeKey) mode = value;
      else palette = value;
      render();
      try {
        localStorage.setItem(key, value);
      } catch {
        /* Continue with the current tab's preference. */
      }
    }

    toggle.addEventListener('translate', render);
    toggle.addEventListener('click', () => change(modeKey, NEXT[mode]));
    colors?.addEventListener('change', () => change(paletteKey, colors.value));
    appearance?.addEventListener('change', () => change(modeKey, appearance.value));
    window.addEventListener('storage', (event) => {
      if (event.key === modeKey || event.key === paletteKey || event.key === null) {
        mode = read(modeKey, Object.keys(NEXT));
        palette = read(paletteKey, palettes);
        render();
      }
    });
    render();
  }

  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', wireControls);
  else wireControls();
})();
