// popup.js - SAP PUBLIC CLOUD HELPER Logic

document.addEventListener('DOMContentLoaded', async () => {
  await translatePage();
  // DOM Elements
  const navTabs = document.querySelectorAll('.nav-tab');
  const tabContents = document.querySelectorAll('.tab-content');

  // Tenant Form Elements
  const tenantNumInput = document.getElementById('tenantNum');
  const tenantAliasInput = document.getElementById('tenantAlias');
  const tenantEnvSelect = document.getElementById('tenantEnv');
  const btnAddTenant = document.getElementById('btnAddTenant');
  const tenantListContainer = document.getElementById('tenantList');
  const tenantCountBadge = document.getElementById('tenantCount');

  // Automation Form Elements
  const radioAutoModes = document.querySelectorAll('input[name="autoMode"]');
  const sectionIAM = document.getElementById('sectionIAM');
  const sectionCatalog = document.getElementById('sectionCatalog');
  const sectionRole = document.getElementById('sectionRole');
  const btnStartAutomation = document.getElementById('btnStartAutomation');

  // App Shortcuts Elements
  const selectTargetTenant = document.getElementById('selectTargetTenant');
  const appShortcutList = document.getElementById('appShortcutList');
  const btnManageShortcuts = document.getElementById('btnManageShortcuts');
  const btnDeleteCookies = document.getElementById('btnDeleteCookies');
  const btnOptions = document.getElementById('btnOptions');
  const statusMessage = document.getElementById('statusMessage');

  // 1. Navigation Tabs Switcher
  navTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      navTabs.forEach((t) => t.classList.remove('active'));
      tabContents.forEach((c) => c.classList.remove('active'));

      tab.classList.add('active');
      const targetContent = document.getElementById(tab.dataset.tab);
      if (targetContent) targetContent.classList.add('active');
    });
  });

  // 2. Load Active Tab Info & Auto-fill Tenant ID from Current Url
  const [activeTabObj] = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeOrigin = fioriOrigin(activeTabObj?.url);
  const match = activeOrigin.match(/^https:\/\/my(\d{6})(?:-api)?\./i);
  if (match) tenantNumInput.value = 'my' + match[1];

  // 3. SAP Tenants Storage Logic (Using chrome.storage.sync for persistence)
  async function getTenants() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['sap_tenants'], (result) => {
        const list = result.sap_tenants || [];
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

  async function renderTenantList() {
    const tenants = await getTenants();
    tenantCountBadge.textContent = tenants.length;
    tenantListContainer.innerHTML = '';

    if (tenants.length === 0) {
      tenantListContainer.innerHTML = `
        <div class="empty-state">
          ${t('empty')}
        </div>
      `;
      return;
    }

    tenants.forEach((tenant, index) => {
      const item = document.createElement('div');
      item.className = 'tenant-item';
      const numStr = tenant.num;
      const alias = tenant.alias || `COMPANY`;
      const env = tenant.env || 'DEV';
      const homeUrl = `https://my${numStr}.s4hana.cloud.sap/ui#Shell-home`;
      const apiUrl = `https://my${numStr}-api.s4hana.cloud.sap`;

      item.innerHTML = `
        <div class="tenant-info">
          <div class="tenant-main-line">
            <span class="env-tag ${env}">${env}</span>
            <span class="tenant-alias">${tenant.favorite ? '★ ' : ''}${escapeHtml(alias)}</span>
            <span class="tenant-num-badge">(my${numStr})</span>
          </div>
          <div class="tenant-url-preview">my${numStr}.s4hana.cloud.sap</div>
        </div>
        <div class="tenant-item-actions">
          <button class="btn btn-primary btn-sm btn-jump" data-url="${homeUrl}" title="${t('home')}">${t('jump')}</button>
          <button class="btn btn-secondary btn-sm btn-api-copy" data-url="${apiUrl}" title="${t('copyApi')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>${t('copy')}</button>
          <button class="btn btn-outline btn-sm btn-del" data-index="${index}" data-alias="${escapeHtml(alias)}" data-num="${numStr}" data-env="${env}" title="${t('remove')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13" /></svg></button>
        </div>
      `;
      tenantListContainer.appendChild(item);
    });

    // Event Delegation for tenant list buttons
    tenantListContainer.querySelectorAll('.btn-jump').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        chrome.tabs.create({ url: e.currentTarget.dataset.url });
      });
    });

    tenantListContainer.querySelectorAll('.btn-api-copy').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const apiUrl = e.currentTarget.dataset.url;
        navigator.clipboard.writeText(apiUrl).then(() => {
          showStatus(t('copied'));
        });
      });
    });

    tenantListContainer.querySelectorAll('.btn-del').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const idx = parseInt(e.currentTarget.dataset.index, 10);
        const alias = e.currentTarget.dataset.alias || '';
        const num = e.currentTarget.dataset.num || '';
        const env = e.currentTarget.dataset.env || 'DEV';

        if (confirm(t('removeConfirm', `[${env}] ${alias} (my${num})`))) {
          const list = await getTenants();
          list.splice(idx, 1);
          if (!(await saveTenants(list))) return;
          await renderTenantList();
          await renderAppShortcutsTab();
          showStatus(t('removed'));
        }
      });
    });
  }

  // Add Tenant Action
  btnAddTenant.addEventListener('click', async () => {
    const rawNum = tenantNumInput.value.trim();
    const cleanNum = rawNum.replace(/^my/i, '');

    if (!/^\d{6}$/.test(cleanNum)) {
      alert(t('invalid'));
      tenantNumInput.focus();
      return;
    }

    const alias = tenantAliasInput.value.trim() || 'COMPANY';
    const env = tenantEnvSelect.value;

    const list = await getTenants();
    const existingIdx = list.findIndex((t) => t.num === cleanNum);
    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], num: cleanNum, alias, env };
    } else {
      list.push({ num: cleanNum, alias, env });
    }

    if (!(await saveTenants(list))) return;
    tenantNumInput.value = '';
    tenantAliasInput.value = '';
    await renderTenantList();
    await renderAppShortcutsTab();
    showStatus(t('savedTenant', `${alias} (my${cleanNum})`));
  });

  // Enter Key Fast Add
  tenantNumInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') btnAddTenant.click();
  });

  // Test Auto-Fill Action
  const btnAutoTestFill = document.getElementById('btnAutoTestFill');
  if (btnAutoTestFill) {
    btnAutoTestFill.addEventListener('click', (e) => {
      e.preventDefault();
      const autoRoleId = document.getElementById('autoRoleId');
      const autoRoleDesc = document.getElementById('autoRoleDesc');
      const autoCatalogId = document.getElementById('autoCatalogId');

      if (autoRoleId) autoRoleId.value = 'ZBR_TEST_001';
      if (autoRoleDesc) autoRoleDesc.value = t('testData');
      if (autoCatalogId) autoCatalogId.value = 'ZBC_BP_PROD';

      showStatus(t('filled'));
    });
  }

  // 4. Automation UI Toggle
  radioAutoModes.forEach((radio) => {
    radio.addEventListener('change', () => {
      const mode = document.querySelector('input[name="autoMode"]:checked').value;
      const sectionCatalogExtOnly = document.getElementById('sectionCatalogExtOnly');
      if (mode === 'CATALOG_EXT') {
        if (sectionCatalogExtOnly) sectionCatalogExtOnly.classList.remove('hidden');
        if (sectionIAM) sectionIAM.classList.add('hidden');
        if (sectionCatalog) sectionCatalog.classList.add('hidden');
        if (sectionRole) sectionRole.classList.add('hidden');
      } else {
        if (sectionCatalogExtOnly) sectionCatalogExtOnly.classList.add('hidden');
        if (sectionIAM) sectionIAM.classList.add('hidden');
        if (sectionCatalog) sectionCatalog.classList.add('hidden');
        if (sectionRole) sectionRole.classList.remove('hidden');
      }
    });
  });

  // Pass only the active language's automation messages to the page bridge.
  function automationLabels() {
    const keys = [
      'started',
      'role',
      'catalog',
      'close',
      'automation',
      'tab',
      'write',
      'businessCatalog',
      'roleInfo',
    ];
    const labels = Object.fromEntries(keys.map((key) => [key, t(key)]));
    for (let i = 1; i <= 69; i++) {
      const key = 'step' + i;
      labels[key] =
        messages?.[key].message || chrome.i18n.getMessage(key, ['$arg1$', '$arg2$', '$arg3$']);
    }
    return labels;
  }

  // Start Automation Action
  btnStartAutomation.addEventListener('click', () => {
    const mode = document.querySelector('input[name="autoMode"]:checked').value;
    const isCatalogExt = mode === 'CATALOG_EXT';

    const deployAppName = isCatalogExt
      ? document.getElementById('autoDeployAppName').value.trim()
      : '';

    const catalogId = isCatalogExt ? '' : document.getElementById('autoCatalogId').value.trim();

    const catalogRoles = isCatalogExt
      ? document.getElementById('autoCatalogRolesExt').value.trim()
      : '';

    const config = {
      action: 'RUN_FIORI_AUTOMATION',
      labels: automationLabels(),
      mode: mode,
      deploy_app_name: deployAppName,
      iam_id: isCatalogExt ? deployAppName : document.getElementById('autoIamId').value.trim(),
      iam_desc: isCatalogExt ? '' : document.getElementById('autoIamDesc').value.trim(),
      iam_service: isCatalogExt ? '' : document.getElementById('autoIamService').value.trim(),
      catalog_id: catalogId,
      catalog_desc: '',
      catalog_roles: catalogRoles,
      role_id: isCatalogExt ? '' : document.getElementById('autoRoleId').value.trim(),
      role_desc: isCatalogExt ? '' : document.getElementById('autoRoleDesc').value.trim(),
      role_unrestricted: isCatalogExt
        ? false
        : document.getElementById('autoRoleWriteUnrestricted').checked,
    };

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs || !tabs[0]) {
        alert(t('noTab'));
        return;
      }

      const activeTab = tabs[0];
      if (!fioriOrigin(activeTab.url)) {
        alert(t('launchFirst'));
        return;
      }

      // Send automation command to Content Script (CSP-safe messaging bridge)
      function sendCommandToTab(tabId) {
        chrome.tabs.sendMessage(tabId, config, (response) => {
          if (chrome.runtime.lastError || !response) {
            console.log('[SAP Helper] Injecting content script dynamically...');
            chrome.scripting
              .insertCSS({
                target: { tabId: tabId },
                files: ['content/content.css'],
              })
              .catch(() => {});

            chrome.scripting.executeScript(
              {
                target: { tabId: tabId },
                files: ['content/content.js'],
              },
              () => {
                // content.js가 로드되어 리스너가 등록될 때까지 잠시 대기 후 메시지 전송
                setTimeout(() => {
                  chrome.tabs.sendMessage(tabId, config, (res) => {
                    if (chrome.runtime.lastError) {
                      console.error('[SAP Helper] Message retry error:', chrome.runtime.lastError);
                    } else {
                      showStatus(t('started'));
                      setTimeout(() => window.close(), 400);
                    }
                  });
                }, 200);
              },
            );
          } else {
            showStatus(t('started'));
            setTimeout(() => window.close(), 400);
          }
        });
      }

      sendCommandToTab(activeTab.id);
    });
  });

  // 5. App Shortcuts Tab Logic
  const filter = document.getElementById('filterShortcuts');
  const pinTenant = document.getElementById('pinTenant');
  let apps = [];
  let tenants = [];

  function openApp(hash) {
    const target = selectTargetTenant.value;
    if (target === 'CURRENT') {
      if (!activeOrigin) return alert(t('selectTenant'));
      chrome.tabs.update(activeTabObj.id, { url: activeOrigin + '/ui' + hash });
    } else {
      chrome.tabs.create({ url: `https://my${target}.s4hana.cloud.sap/ui${hash}` });
    }
    window.close();
  }

  function updateTenantPin() {
    const selected = tenants.find((item) => item.num === selectTargetTenant.value);
    pinTenant.disabled = !selected;
    setStar(pinTenant, selected?.favorite);
  }

  selectTargetTenant.addEventListener('change', updateTenantPin);
  pinTenant.addEventListener('click', async () => {
    const list = await getTenants();
    const item = list.find((tenant) => tenant.num === selectTargetTenant.value);
    if (!item) return;
    item.favorite = !item.favorite;
    if (!(await saveTenants(list))) return;
    await renderTenantList();
    await renderAppShortcutsTab();
  });

  async function renderAppShortcutsTab() {
    const previous = selectTargetTenant.value;
    tenants = await getTenants();
    apps = favoriteFirst(await getAppShortcuts());
    selectTargetTenant.replaceChildren(new Option(t('current'), 'CURRENT'));
    for (const tenant of tenants) {
      const label = `${tenant.favorite ? '★ ' : ''}[${tenant.env}] ${tenant.alias} (my${tenant.num})`;
      selectTargetTenant.add(new Option(label, tenant.num));
    }
    const preferred = !activeOrigin && tenants.find((item) => item.favorite);
    selectTargetTenant.value = tenants.some((item) => item.num === previous)
      ? previous
      : preferred?.num || 'CURRENT';
    updateTenantPin();
    renderTiles();
  }

  function renderTiles() {
    appShortcutList.replaceChildren();
    const query = filter.value.trim().toLowerCase();
    for (const app of apps) {
      if (!`${app.name} ${app.hash}`.toLowerCase().includes(query)) continue;
      const tile = document.createElement('div');
      tile.className = 'shortcut-tile';
      const open = document.createElement('button');
      open.className = 'app-link';
      const name = document.createElement('span');
      name.className = 'shortcut-tile-name';
      name.textContent = app.name;
      const hash = document.createElement('span');
      hash.className = 'shortcut-tile-hash';
      hash.textContent = app.hash;
      open.append(name, hash);
      open.title = app.name;
      open.addEventListener('click', () => openApp(app.hash));
      const star = document.createElement('button');
      star.className = 'star';
      setStar(star, app.favorite);
      star.addEventListener('click', async () => {
        const list = await getAppShortcuts();
        const item = list.find((entry) => entry.hash === app.hash);
        if (!item) return;
        item.favorite = !item.favorite;
        if (await saveData({ sap_app_shortcuts: list })) await renderAppShortcutsTab();
      });
      tile.append(open, star);
      appShortcutList.append(tile);
    }
    if (!appShortcutList.childElementCount) appShortcutList.textContent = t('noResults');
  }

  filter.addEventListener('input', renderTiles);
  const capture = document.getElementById('captureApp');
  const intent = activeOrigin && appIntent(activeTabObj.url);
  capture.disabled = !intent;
  capture.addEventListener('click', async () => {
    const list = await getAppShortcuts();
    if (list.some((app) => app.hash === intent)) return showStatus(t('duplicate'));
    const name = prompt(t('appName'), activeTabObj.title || intent.slice(1))?.trim();
    if (!name) return;
    list.push({ name, hash: intent, favorite: true });
    if (!(await saveData({ sap_app_shortcuts: list }))) return;
    filter.value = '';
    await renderAppShortcutsTab();
    showStatus(t('savedApp'));
  });

  if (btnManageShortcuts) {
    btnManageShortcuts.addEventListener('click', () => {
      if (chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      } else {
        chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html') });
      }
    });
  }

  // 5-2. Fiori App Search Logic
  const appSearchQueryInput = document.getElementById('appSearchQuery');
  const btnSearchApp = document.getElementById('btnSearchApp');

  async function performAppSearch() {
    const query = appSearchQueryInput.value.trim();
    if (!query) {
      alert(t('enterSearch'));
      appSearchQueryInput.focus();
      return;
    }

    const filterObj = {
      dataSource: {
        type: 'Category',
        id: 'All',
        label: t('all'),
        labelPlural: t('all'),
      },
      searchTerm: query,
      rootCondition: {
        type: 'Complex',
        operator: 'And',
        conditions: [],
      },
    };
    const targetHash = `#Action-search&/top=10&filter=${encodeURIComponent(JSON.stringify(filterObj))}`;

    openApp(targetHash);
  }

  if (btnSearchApp && appSearchQueryInput) {
    btnSearchApp.addEventListener('click', performAppSearch);
    appSearchQueryInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        performAppSearch();
      }
    });
  }

  if (btnDeleteCookies) {
    btnDeleteCookies.addEventListener('click', () => {
      if (confirm(t('clearCookies'))) {
        chrome.cookies.getAll({}, (cookies) => {
          const targetCookies = cookies.filter(
            (cookie) =>
              cookie.domain.endsWith('.s4hana.cloud.sap') ||
              cookie.domain === 's4hana.cloud.sap' ||
              cookie.domain.endsWith('.oncnd.sap') ||
              cookie.domain === 'oncnd.sap' ||
              cookie.domain.endsWith('.sap.com') ||
              cookie.domain === 'sap.com' ||
              cookie.domain.endsWith('.ondemand.com') ||
              cookie.domain === 'ondemand.com',
          );

          if (targetCookies.length === 0) {
            showStatus(t('noCookies'));
            return;
          }

          let deletedCount = 0;
          let removePromises = targetCookies.map((cookie) => {
            return new Promise((resolve) => {
              const protocol = cookie.secure ? 'https:' : 'http:';
              const domain = cookie.domain.startsWith('.') ? cookie.domain.slice(1) : cookie.domain;
              const url = `${protocol}//${domain}${cookie.path}`;

              chrome.cookies.remove({ url: url, name: cookie.name }, (details) => {
                if (details) deletedCount++;
                resolve();
              });
            });
          });

          Promise.all(removePromises).then(() => {
            showStatus(t('deletedCookies', String(deletedCount)));
          });
        });
      }
    });
  }

  if (btnOptions) {
    btnOptions.addEventListener('click', () => {
      if (chrome.runtime.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      } else {
        chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html') });
      }
    });
  }

  // Utility
  const DEFAULT_STATUS = 'SAP PUBLIC CLOUD HELPER v' + chrome.runtime.getManifest().version;
  if (statusMessage) statusMessage.textContent = DEFAULT_STATUS;

  function showStatus(msg) {
    statusMessage.textContent = msg;
    setTimeout(() => {
      statusMessage.textContent = DEFAULT_STATUS;
    }, 4000);
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Initial Render
  await renderTenantList();
  await renderAppShortcutsTab();
});
