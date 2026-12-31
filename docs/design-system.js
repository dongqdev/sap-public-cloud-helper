// Standalone preview. Keep the extension's saved preferences untouched.
const root = document.documentElement;
const palette = document.getElementById('palette');
const mode = document.getElementById('mode');
function preview() {
  if (palette.value) root.dataset.palette = palette.value;
  else delete root.dataset.palette;
  root.dataset.theme = mode.value;
  root.classList.toggle('dark', mode.value === 'dark');
}
palette.onchange = mode.onchange = preview;
preview();
