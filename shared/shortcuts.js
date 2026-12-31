function fioriOrigin(url) {
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol === 'https:' &&
      /\.(s4hana\.cloud\.sap|oncnd\.sap)$/i.test(parsed.hostname)
    ) {
      return parsed.origin;
    }
  } catch {
    // A new or restricted browser tab may have no URL.
  }
  return '';
}

function appIntent(value) {
  let hash = value.trim();
  if (/^https?:/i.test(hash)) {
    if (!fioriOrigin(hash)) return '';
    hash = new URL(hash).hash;
  }
  if (!hash.startsWith('#')) hash = '#' + hash;
  // Keep the app intent, excluding individual record paths and query parameters.
  const intent = hash.split(/[?&/]/)[0];
  return /^#[\w.]+-[\w.-]+$/.test(intent) && !/^#Shell-/i.test(intent) ? intent : '';
}

async function getAppShortcuts() {
  const { sap_app_shortcuts } = await chrome.storage.sync.get('sap_app_shortcuts');
  const defaults = defaultShortcuts();
  if (!sap_app_shortcuts) return defaults;
  return sap_app_shortcuts.map((app) => {
    const original = defaults.find((item) => item.hash === app.hash);
    return (app.defaultName || !app.name?.trim()) && original
      ? { ...app, name: original.name, defaultName: true }
      : app;
  });
}

async function saveData(data) {
  try {
    await chrome.storage.sync.set(data);
    return true;
  } catch {
    alert(t('storageError'));
    return false;
  }
}

function favoriteFirst(items) {
  return [...items].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));
}

function setStar(button, favorite) {
  button.textContent = favorite ? '★' : '☆';
  button.title = t(favorite ? 'unpin' : 'pin');
  button.setAttribute('aria-label', button.title);
  button.setAttribute('aria-pressed', String(!!favorite));
}
