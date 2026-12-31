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

async function getAppGroups() {
  const { sap_app_groups } = await chrome.storage.sync.get('sap_app_groups');
  return sap_app_groups ?? [...defaultAppGroups];
}

async function getAppShortcuts() {
  const { sap_app_shortcuts, sap_app_groups = defaultAppGroups } = await chrome.storage.sync.get([
    'sap_app_shortcuts',
    'sap_app_groups',
  ]);
  const defaults = defaultShortcuts();
  return (sap_app_shortcuts ?? defaults).map((app) => {
    const original = defaults.find((item) => item.hash === app.hash);
    if (!original) return app;
    // A missing group predates folders. An empty string is an explicit choice.
    const group = app.group ?? original.group;
    const result = { ...app, group: sap_app_groups.includes(group) ? group : '' };
    if (app.defaultName || !app.name?.trim()) {
      result.name = original.name;
      result.defaultName = true;
    }
    return result;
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
