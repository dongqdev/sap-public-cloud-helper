// Scope the same Haku color roles used by the app to small, independent live previews.
function loadPreviewStyles() {
  const shared = [...document.styleSheets].find((sheet) =>
    sheet.href?.endsWith('/shared/theme.css'),
  );
  const tokens = [...shared.cssRules].find(
    (rule) => rule instanceof CSSImportRule && rule.href.endsWith('haku-desktop-colors.css'),
  );
  const styles = new CSSStyleSheet();
  styles.replaceSync(
    [...tokens.styleSheet.cssRules]
      .map((rule) => rule.cssText.replaceAll(':root', '.preview-root'))
      .join('\n'),
  );
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
}

function setupPreferences() {
  const links = document.querySelectorAll('.settings-sidebar nav a');
  function navigate() {
    const current = [...links].find((link) => link.hash === location.hash) || links[0];
    for (const link of links) {
      const page = document.getElementById(link.hash.slice(1));
      page.hidden = link !== current;
      if (link === current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
  }
  navigate();
  window.addEventListener('hashchange', navigate);
  loadPreviewStyles();

  const colors = document.getElementById('paletteSelect');
  const appearance = document.getElementById('appearanceSelect');
  function build(select) {
    const list = document.getElementById(select.id + 'List');
    for (const option of select.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.value = option.value;
      const label = document.createElement('span');
      label.className = 'preview-label';
      label.textContent = option.textContent;
      const sample = document.createElement('span');
      sample.className = 'sample';
      sample.setAttribute('aria-hidden', 'true');
      if (select === colors) {
        sample.innerHTML = '<span class="preview-root"><i></i><i></i><i></i><i></i></span>';
      } else {
        const modes = option.value === 'system' ? ['light', 'dark'] : [option.value];
        for (const mode of modes) {
          const scene = document.createElement('span');
          scene.className = 'preview-root';
          scene.dataset.theme = mode;
          scene.innerHTML = '<i></i><i></i><i></i><i></i>';
          sample.append(scene);
        }
      }
      button.append(sample, label);
      button.addEventListener('click', () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      list.append(button);
    }
  }

  function update() {
    for (const select of [colors, appearance]) {
      const list = document.getElementById(select.id + 'List');
      for (const button of list.children) {
        button.setAttribute('aria-pressed', String(button.value === select.value));
        for (const sample of button.querySelectorAll('.preview-root')) {
          const palette = select === colors ? button.value : colors.value;
          if (palette === 'jade') delete sample.dataset.palette;
          else sample.dataset.palette = palette;
          if (select === colors) sample.dataset.theme = document.documentElement.dataset.theme;
          sample.classList.toggle('dark', sample.dataset.theme === 'dark');
        }
      }
    }
  }
  build(colors);
  build(appearance);
  update();
  colors.addEventListener('change', update);
  appearance.addEventListener('change', update);
  document.getElementById('themeToggleBtn').addEventListener('click', update);
  window.addEventListener('storage', update);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
}
