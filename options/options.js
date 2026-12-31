// options/options.js

document.addEventListener('DOMContentLoaded', async () => {
  const language = await translatePage();
  const selector = document.getElementById('language');
  selector.value = language;
  selector.addEventListener('change', async () => {
    await chrome.storage.local.set({ language: selector.value });
    location.reload();
  });
  const btnExportJson = document.getElementById('btnExportJson');
  const importFileInput = document.getElementById('importFileInput');
  const tenantTableBody = document.getElementById('tenantTableBody');
  const btnClearAll = document.getElementById('btnClearAll');

  // App Shortcut Elements
  const appShortcutTableBody = document.getElementById('appShortcutTableBody');
  const appNameInput = document.getElementById('appNameInput');
  const appHashInput = document.getElementById('appHashInput');
  const btnAddAppShortcut = document.getElementById('btnAddAppShortcut');
  const btnResetAppShortcuts = document.getElementById('btnResetAppShortcuts');

  const optionsVersion = document.getElementById('optionsVersion');
  if (optionsVersion) {
    optionsVersion.textContent = 'SAP PUBLIC CLOUD HELPER v' + chrome.runtime.getManifest().version;
  }

  // --- 1. Tenants Logic ---
  async function getTenants() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['sap_tenants'], (res) => {
        const list = res.sap_tenants || [];
        const envOrder = { DEV: 1, CUST: 2, TEST: 3, PROD: 4 };
        list.sort((a, b) => {
          // 1차: 별칭(회사명) 알파벳순 정렬
          const compAlias = (a.alias || '').localeCompare(b.alias || '', undefined, {
            sensitivity: 'base',
            numeric: true,
          });
          if (compAlias !== 0) {
            return compAlias;
          }
          // 2차: 환경 가중치 순 정렬 (DEV > CUST > TEST > PROD)
          const orderA = envOrder[a.env] || 99;
          const orderB = envOrder[b.env] || 99;
          return orderA - orderB;
        });
        resolve(favoriteFirst(list));
      });
    });
  }

  async function saveTenants(tenants) {
    return saveData({ sap_tenants: tenants });
  }

  async function renderTenantTable() {
    const list = await getTenants();
    tenantTableBody.innerHTML = '';

    if (list.length === 0) {
      tenantTableBody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; color: #94a3b8; padding: 20px;">
            ${t('empty')}
          </td>
        </tr>
      `;
      return;
    }

    list.forEach((tenant, index) => {
      const tr = document.createElement('tr');
      const homeUrl = `https://my${tenant.num}.s4hana.cloud.sap/ui#Shell-home`;
      const apiUrl = `https://my${tenant.num}-api.s4hana.cloud.sap`;

      tr.innerHTML = `
        <td><span class="env-tag ${tenant.env || 'DEV'}">${tenant.env || 'DEV'}</span></td>
        <td><strong>${tenant.favorite ? '★ ' : ''}${escapeHtml(tenant.alias || '')}</strong></td>
        <td><code>my${tenant.num}</code></td>
        <td><a href="${homeUrl}" target="_blank" class="table-link">my${tenant.num}.s4hana.cloud.sap</a></td>
        <td><a href="${apiUrl}" target="_blank" class="table-link table-link-secondary">my${tenant.num}-api.s4hana.cloud.sap</a></td>
        <td>
          <button class="btn btn-danger btn-sm btn-del" data-index="${index}">${t('remove')}</button>
        </td>
      `;
      tenantTableBody.appendChild(tr);
    });

    tenantTableBody.querySelectorAll('.btn-del').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const idx = parseInt(e.target.dataset.index, 10);
        const tenants = await getTenants();
        const target = tenants[idx];
        if (!target) return;
        const env = target.env || 'DEV';
        const alias = target.alias || 'COMPANY';
        const num = target.num || '';

        if (confirm(t('removeConfirm', `[${env}] ${alias} (my${num})`))) {
          tenants.splice(idx, 1);
          if (!(await saveTenants(tenants))) return;
          renderTenantTable();
        }
      });
    });
  }

  // Edit and share shortcuts without changing tenant settings.
  let editing = null;
  const cancelEdit = document.getElementById('cancelEdit');

  function endEdit() {
    editing = null;
    appNameInput.value = '';
    appHashInput.value = '';
    cancelEdit.hidden = true;
    btnAddAppShortcut.textContent = t('add');
  }
  cancelEdit.addEventListener('click', endEdit);

  async function renderAppShortcutTable() {
    appShortcutTableBody.replaceChildren();
    const list = await getAppShortcuts();
    for (const item of favoriteFirst(list)) {
      const tr = document.createElement('tr');
      tr.insertCell().textContent = (item.favorite ? '★ ' : '') + item.name;
      tr.insertCell().textContent = item.hash;
      const actions = tr.insertCell();
      const edit = document.createElement('button');
      edit.className = 'btn btn-secondary btn-sm';
      edit.textContent = t('edit');
      edit.onclick = () => {
        editing = item.hash;
        appNameInput.value = item.name;
        appHashInput.value = item.hash;
        cancelEdit.hidden = false;
        btnAddAppShortcut.textContent = t('save');
        appNameInput.focus();
      };
      const remove = document.createElement('button');
      remove.className = 'btn btn-danger btn-sm';
      remove.textContent = t('remove');
      remove.onclick = async () => {
        if (!confirm(t('removeConfirm', item.name))) return;
        const current = await getAppShortcuts();
        const next = current.filter((app) => app.hash !== item.hash);
        if (!(await saveData({ sap_app_shortcuts: next }))) return;
        if (editing === item.hash) endEdit();
        renderAppShortcutTable();
      };
      actions.append(edit, remove);
      appShortcutTableBody.append(tr);
    }
  }

  btnAddAppShortcut.addEventListener('click', async () => {
    const name = appNameInput.value.trim();
    const hash = appIntent(appHashInput.value);
    if (!name) return alert(t('nameRequired'));
    if (!hash) return alert(t('hashRequired'));
    const list = await getAppShortcuts();
    const index = list.findIndex((app) => app.hash === editing);
    if (list.some((app, i) => app.hash === hash && i !== index)) return alert(t('duplicate'));
    const item = { name, hash, favorite: !!list[index]?.favorite };
    if (index < 0) list.push(item);
    else list[index] = item;
    if (!(await saveData({ sap_app_shortcuts: list }))) return;
    endEdit();
    renderAppShortcutTable();
  });

  btnResetAppShortcuts.addEventListener('click', async () => {
    if (!confirm(t('resetConfirm'))) return;
    if (!(await saveData({ sap_app_shortcuts: defaultShortcuts() }))) return;
    endEdit();
    renderAppShortcutTable();
  });

  async function exportData(scope) {
    const data = {};
    if (scope !== 'apps') data.sap_tenants = await getTenants();
    if (scope !== 'tenants') data.sap_app_shortcuts = await getAppShortcuts();
    const link = document.createElement('a');
    link.href =
      'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
    link.download = `fiori-${scope}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
  }

  btnExportJson.onclick = () => exportData('all');
  document.getElementById('exportApps').onclick = () => exportData('apps');
  document.getElementById('exportTenants').onclick = () => exportData('tenants');

  function parseBackup(raw) {
    const input = Array.isArray(raw) ? { sap_tenants: raw } : raw;
    const tenants = input.sap_tenants ?? [];
    const apps = input.sap_app_shortcuts ?? [];
    if (!Array.isArray(tenants) || !Array.isArray(apps) || !(tenants.length + apps.length)) {
      throw new Error('Empty or malformed backup');
    }
    return {
      tenants: tenants.map((item) => {
        const num = String(item.num).replace(/^my/i, '');
        const env = item.env === 'PRD' ? 'PROD' : item.env || 'DEV';
        if (!/^\d{6}$/.test(num) || !['DEV', 'CUST', 'TEST', 'PROD'].includes(env))
          throw new Error('Tenant');
        return {
          num,
          env,
          alias: item.alias?.trim() || 'COMPANY',
          favorite: item.favorite === true,
        };
      }),
      apps: apps.map((item) => {
        const hash = appIntent(item.hash);
        if (!hash) throw new Error('Intent');
        return {
          hash,
          name: item.name?.trim() || hash.slice(1),
          favorite: item.favorite === true,
          defaultName: item.defaultName === true,
        };
      }),
    };
  }

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files[0];
    if (!file) return;
    importFileInput.value = '';
    let parsed;
    try {
      parsed = parseBackup(JSON.parse(await file.text()));
    } catch {
      return alert(t('invalidFile'));
    }
    const { tenants, apps } = parsed;
    if (!confirm(t('confirmImport', String(tenants.length), String(apps.length)))) return;
    const changes = {};
    if (tenants.length) {
      const merged = new Map((await getTenants()).map((item) => [item.num, item]));
      for (const tenant of tenants) merged.set(tenant.num, tenant);
      changes.sap_tenants = [...merged.values()];
    }
    if (apps.length) {
      const merged = new Map((await getAppShortcuts()).map((item) => [item.hash, item]));
      for (const app of apps) merged.set(app.hash, app);
      changes.sap_app_shortcuts = [...merged.values()];
    }
    if (!(await saveData(changes))) return;
    endEdit();
    await renderTenantTable();
    await renderAppShortcutTable();
    alert(t('imported'));
  });

  btnClearAll.addEventListener('click', async () => {
    if (confirm(t('clearConfirm'))) {
      if (!(await saveTenants([]))) return;
      renderTenantTable();
    }
  });

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  renderTenantTable();
  renderAppShortcutTable();
});
