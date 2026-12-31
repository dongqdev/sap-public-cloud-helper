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

async function readShortcutSettings() {
  const {
    sap_app_groups: groups,
    sap_app_shortcuts: apps,
    sap_folder_defaults_v1: initialized,
  } = await chrome.storage.sync.get([
    'sap_app_groups',
    'sap_app_shortcuts',
    'sap_folder_defaults_v1',
  ]);
  // Old backups and resets could store both [] and blank group names.
  // Once folders have been edited, an empty list is intentional.
  const legacy = !initialized && !groups?.length && !apps?.some((app) => app.group);
  // Older app-only saves left the group names on apps but an empty folder list.
  // Deleting a folder explicitly clears those references.
  const orphaned = !groups?.length && apps?.some((app) => defaultAppGroups.includes(app.group));
  return {
    apps,
    groups: legacy || orphaned ? [...defaultAppGroups] : (groups ?? [...defaultAppGroups]),
    legacy,
  };
}

async function getAppGroups() {
  return (await readShortcutSettings()).groups;
}

async function getAppShortcuts() {
  const { apps: sap_app_shortcuts, groups, legacy } = await readShortcutSettings();
  const defaults = defaultShortcuts();
  return (sap_app_shortcuts ?? defaults).map((app) => {
    const original = defaults.find((item) => item.hash === app.hash);
    if (!original) return app;
    const group = legacy ? original.group : (app.group ?? original.group);
    const result = { ...app, group: groups.includes(group) ? group : '' };
    if (app.defaultName || !app.name?.trim()) {
      result.name = original.name;
      result.defaultName = true;
    }
    return result;
  });
}

async function saveData(data) {
  try {
    if (data.sap_app_groups && !data.sap_app_shortcuts && (await readShortcutSettings()).legacy) {
      data = { ...data, sap_app_shortcuts: await getAppShortcuts() };
    }
    if (data.sap_app_shortcuts && !data.sap_app_groups) {
      data = { ...data, sap_app_groups: await getAppGroups() };
    }
    if (data.sap_app_groups || data.sap_app_shortcuts) {
      data = { ...data, sap_folder_defaults_v1: true };
    }
    await chrome.storage.sync.set(data);
    return true;
  } catch {
    hakuNotice(t('storageError'));
    return false;
  }
}

function bindTenantRegistration(companyForm, cancel, getTenants, onSaved) {
  const tenantAliasInput = companyForm.querySelector('#tenantAlias');
  const tenantInputs = [...companyForm.querySelectorAll('input[data-env]')];
  const btnAddTenant = companyForm.querySelector('#btnAddTenant');
  companyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (btnAddTenant.disabled) return;
    const alias = tenantAliasInput.value.trim();
    if (!alias) return tenantAliasInput.focus();
    const pending = [];
    for (const input of tenantInputs) {
      const raw = input.value.trim();
      if (!raw) continue;
      const num = raw.replace(/^my/i, '');
      if (!/^\d{6}$/.test(num)) {
        hakuNotice(t('invalid'));
        return input.focus();
      }
      if (pending.some((item) => item.num === num)) {
        hakuNotice(t('duplicateTenant'));
        return input.focus();
      }
      pending.push({ num, alias, env: input.dataset.env });
    }
    if (!pending.length) {
      hakuNotice(t('invalid'));
      return tenantInputs[0].focus();
    }
    btnAddTenant.disabled = cancel.disabled = true;
    try {
      const list = await getTenants();
      for (const entry of pending) {
        if (list.some((item) => String(item.num) === entry.num)) {
          hakuNotice(t('duplicateTenant'));
          return document.getElementById('tenant' + entry.env).focus();
        }
      }
      if (!(await saveData({ sap_tenants: [...list, ...pending] }))) return;
      await onSaved(alias);
    } finally {
      btnAddTenant.disabled = cancel.disabled = false;
    }
  });
}
