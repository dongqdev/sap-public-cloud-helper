// popup.js - HAKU Extension Logic

document.addEventListener('DOMContentLoaded', async () => {
  await translatePage();
  // DOM Elements
  const navTabs = document.querySelectorAll('.nav-tab');
  const tabContents = document.querySelectorAll('.tab-content');

  // Tenant Form Elements
  const companyForm = document.getElementById('companyForm');
  const companyBack = document.getElementById('companyBack');
  const companyTitle = document.getElementById('companyTitle');
  const openCompanyForm = document.getElementById('openCompanyForm');
  let expandedCompany = '';
  const tenantAliasInput = document.getElementById('tenantAlias');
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
    tab.setAttribute('aria-pressed', String(tab.classList.contains('active')));
    tab.addEventListener('click', () => {
      navTabs.forEach((item) => {
        item.classList.toggle('active', item === tab);
        item.setAttribute('aria-pressed', String(item === tab));
      });
      tabContents.forEach((c) => c.classList.remove('active'));

      document.querySelector('.content-container').scrollTop = 0;
      const targetContent = document.getElementById(tab.dataset.tab);
      if (targetContent) targetContent.classList.add('active');
    });
  });

  // 2. Load Active Tab Info & Auto-fill Tenant ID from Current Url
  const [activeTabObj] = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeOrigin = fioriOrigin(activeTabObj?.url);
  const match = activeOrigin.match(/^https:\/\/my(\d{6})(?:-api)?\./i);
  if (match) document.getElementById('activeTenantId').append(new Option('', 'my' + match[1]));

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
        resolve(list);
      });
    });
  }

  async function saveTenants(tenants) {
    return saveData({ sap_tenants: tenants });
  }

  function tenantCompany(tenant) {
    return tenant.alias?.trim() || 'COMPANY';
  }

  function setCompanyView(registering) {
    companyForm.classList.toggle('hidden', !registering);
    tenantListContainer.classList.toggle('hidden', registering);
    tenantCountBadge.classList.toggle('hidden', registering);
    openCompanyForm.classList.toggle('hidden', registering);
    companyBack.classList.toggle('hidden', !registering);
    companyTitle.textContent = registering ? t('register') : t('companies');
    document.querySelector('.content-container').scrollTop = 0;
  }

  function groupTenants(tenants) {
    const companies = new Map();
    for (const tenant of tenants) {
      const name = tenantCompany(tenant);
      if (!companies.has(name)) companies.set(name, []);
      companies.get(name).push(tenant);
    }
    return companies;
  }

  async function renderTenantList() {
    const companies = groupTenants(await getTenants());
    if (!companies.has(expandedCompany)) expandedCompany = '';
    setCompanyView(false);
    tenantListContainer.replaceChildren();
    tenantCountBadge.textContent = companies.size;
    if (!companies.size) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = t('empty');
      tenantListContainer.append(empty);
      return;
    }

    for (const [name, entries] of companies) {
      const row = document.createElement('button');
      row.className = 'company-row';
      const label = document.createElement('span');
      label.className = 'tenant-alias';
      label.textContent = name;
      row.append(label);
      for (const env of new Set(entries.map((entry) => entry.env || 'DEV'))) {
        const tag = document.createElement('span');
        tag.className = 'env-tag ' + env;
        tag.textContent = env;
        row.append(tag);
      }
      const panel = document.createElement('div');
      panel.className = 'company-tenants';
      panel.id = 'company-tenants-' + tenantListContainer.childElementCount;
      row.setAttribute('aria-controls', panel.id);
      panel.hidden = expandedCompany !== name;
      row.setAttribute('aria-expanded', String(!panel.hidden));
      row.onclick = () => {
        expandedCompany = panel.hidden ? name : '';
        for (const button of tenantListContainer.querySelectorAll('.company-row')) {
          const open = button === row && expandedCompany === name;
          button.setAttribute('aria-expanded', String(open));
          document.getElementById(button.getAttribute('aria-controls')).hidden = !open;
        }
        row.scrollIntoView({ block: 'nearest' });
      };
      tenantListContainer.append(row, panel);
      entries.forEach((tenant) => {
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
            <span class="tenant-num-badge">my${numStr}</span>
          </div>
        </div>
        <div class="tenant-item-actions">
          <button class="btn btn-primary btn-sm btn-jump" data-url="${homeUrl}" title="${escapeHtml(t('home'))}" aria-label="${escapeHtml(t('home'))} · my${numStr}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" /></svg></button>
          <button class="btn btn-copy-icon btn-sm btn-api-copy" data-url="${apiUrl}" title="${escapeHtml(t('copyApi'))}" aria-label="${escapeHtml(t('copyApi'))} · my${numStr}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg></button>
          <button class="btn btn-delete-icon btn-sm btn-del" data-alias="${escapeHtml(alias)}" data-num="${numStr}" data-env="${env}" title="${escapeHtml(t('remove'))}" aria-label="${escapeHtml(t('remove'))} · my${numStr}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13" /></svg></button>
        </div>
      `;
        panel.appendChild(item);
      });
    }

    // Event Delegation for tenant list buttons
    tenantListContainer.querySelectorAll('.btn-jump').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        chrome.tabs.create({ url: e.currentTarget.dataset.url });
      });
    });

    tenantListContainer.querySelectorAll('.btn-api-copy').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        try {
          await navigator.clipboard.writeText(e.currentTarget.dataset.url);
          showStatus(t('copied'));
        } catch {
          showStatus(t('copyFailed'));
        }
      });
    });

    tenantListContainer.querySelectorAll('.btn-del').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const alias = e.currentTarget.dataset.alias || '';
        const num = e.currentTarget.dataset.num || '';
        const env = e.currentTarget.dataset.env || 'DEV';

        if (confirm(t('removeConfirm', `[${env}] ${alias} (my${num})`))) {
          const list = await getTenants();
          const idx = list.findIndex(
            (item) =>
              String(item.num) === num &&
              (item.alias || 'COMPANY') === alias &&
              (item.env || 'DEV') === env,
          );
          if (idx < 0) return renderTenantList();
          list.splice(idx, 1);
          if (!(await saveTenants(list))) return;
          await renderTenantList();
          await renderAppShortcutsTab();
          showStatus(t('removed'));
        }
      });
    });
  }

  companyBack.onclick = () => setCompanyView(false);

  openCompanyForm.onclick = () => {
    companyForm.reset();
    setCompanyView(true);
    tenantAliasInput.focus();
  };

  bindTenantRegistration(companyForm, companyBack, getTenants, async (alias) => {
    expandedCompany = alias;
    await renderTenantList();
    const row = [...tenantListContainer.querySelectorAll('.company-row')].find(
      (button) => button.firstElementChild.textContent === alias,
    );
    row?.scrollIntoView({ block: 'start' });
    await renderAppShortcutsTab();
    showStatus(t('savedTenant', alias));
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
      labels[key] = t(key, '$arg1$', '$arg2$', '$arg3$');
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
  let apps = [];
  let groups = [];
  const { collapsedGroups = [] } = await chrome.storage.local.get('collapsedGroups');
  const collapsed = new Set(collapsedGroups);

  const { recentApps = [] } = await chrome.storage.local.get('recentApps');
  function rememberApp(hash) {
    if (hash !== appIntent(hash) || !apps.some((app) => app.hash === hash)) return;
    const next = [hash, ...recentApps.filter((value) => value !== hash)].slice(0, 3);
    return chrome.storage.local.set({ recentApps: next }).catch(() => {});
  }

  async function openApp(hash, target = selectTargetTenant.value) {
    if (target === 'CURRENT' && !activeOrigin) return alert(t('selectTenant'));
    await rememberApp(hash);
    if (target === 'CURRENT') {
      chrome.tabs.update(activeTabObj.id, { url: activeOrigin + '/ui' + hash });
    } else {
      chrome.tabs.create({ url: `https://my${target}.s4hana.cloud.sap/ui${hash}` });
    }
    window.close();
  }

  const tenantMenu = document.getElementById('tenantMenu');
  const picker = selectTargetTenant.closest('.tenant-picker');

  function setPickerOpen(open) {
    tenantMenu.hidden = !open;
    selectTargetTenant.setAttribute('aria-expanded', String(open));
    if (!open) return;
    const selected = tenantMenu.querySelector('[aria-pressed="true"]');
    const company = selected?.closest('details');
    if (company) company.open = true;
    tenantMenu.scrollTop = 0;
    if (
      selected &&
      selected.getBoundingClientRect().bottom > tenantMenu.getBoundingClientRect().bottom
    ) {
      tenantMenu.scrollTop =
        selected.getBoundingClientRect().bottom - tenantMenu.getBoundingClientRect().bottom + 4;
    }
  }

  selectTargetTenant.addEventListener('click', () => setPickerOpen(tenantMenu.hidden));
  for (const event of ['pointerdown', 'focusin']) {
    document.addEventListener(event, (e) => {
      if (!tenantMenu.hidden && !picker.contains(e.target)) setPickerOpen(false);
    });
  }
  picker.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || tenantMenu.hidden) return;
    event.preventDefault();
    setPickerOpen(false);
    selectTargetTenant.focus();
  });

  function pickerLabel(className, text) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
  }

  let activeTenantOption;
  function selectTenant(option) {
    selectTargetTenant.value = option.value;
    // Keep CURRENT navigation in the active tab while showing its registered identity.
    const display = option.value === 'CURRENT' ? activeTenantOption || option : option;
    const name = display.closest('details')?.querySelector('.picker-name');
    selectTargetTenant.replaceChildren();
    if (name) selectTargetTenant.append(name.cloneNode(true));
    for (const node of display.childNodes) selectTargetTenant.append(node.cloneNode(true));
    for (const item of tenantMenu.querySelectorAll('.picker-option')) {
      item.setAttribute('aria-pressed', String(item === option));
    }
  }

  function pickerOption(tenant) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'picker-option';
    option.value = tenant ? String(tenant.num) : 'CURRENT';
    if (tenant) {
      const env = tenant.env || 'DEV';
      option.append(pickerLabel('env-tag ' + env, env), 'my' + tenant.num);
    } else {
      option.textContent = t('current');
    }
    option.addEventListener('click', () => {
      selectTenant(option);
      setPickerOpen(false);
      selectTargetTenant.focus();
    });
    return option;
  }

  async function renderAppShortcutsTab() {
    const tenants = await getTenants();
    [apps, groups] = await Promise.all([getAppShortcuts(), getAppGroups()]);
    const current = pickerOption(null);
    tenantMenu.replaceChildren(current);
    let selected = current;
    activeTenantOption = null;
    for (const [company, entries] of groupTenants(tenants)) {
      const details = document.createElement('details');
      details.name = 'target-tenant-company';
      const summary = document.createElement('summary');
      const count = entries.length + (document.documentElement.lang.startsWith('ko') ? '개' : '');
      summary.append(pickerLabel('picker-name', company), pickerLabel('picker-count', count));
      details.append(summary);
      for (const tenant of entries) {
        const option = pickerOption(tenant);
        if (activeOrigin === 'https://my' + option.value + '.s4hana.cloud.sap') {
          activeTenantOption = option;
        }
        if (option.value === selectTargetTenant.value) selected = option;
        details.append(option);
      }
      tenantMenu.append(details);
    }
    selectTenant(selected);
    renderHome(tenants);
    renderTiles();
  }

  document.getElementById('createFolder').onclick = async () => {
    const name = prompt(t('groupName'))?.trim();
    if (!name) return;
    if (name.length > 60) return alert(t('groupName') + ' (≤ 60)');
    const current = await getAppGroups();
    if (current.includes(name) || name === t('ungrouped')) return alert(t('duplicateGroup'));
    if (!(await saveData({ sap_app_groups: [...current, name] }))) return;
    filter.value = '';
    await renderAppShortcutsTab();
    const heading = appShortcutList.querySelectorAll('summary')[current.length];
    heading?.scrollIntoView({ block: 'nearest' });
  };

  let draggedHash;
  function endDrag() {
    draggedHash = null;
    appShortcutList.classList.remove('dragging');
    for (const target of appShortcutList.querySelectorAll('.drop-target')) {
      target.classList.remove('drop-target');
    }
  }

  function allowDrop(section, group) {
    section.ondragover = (event) => {
      if (!draggedHash) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      section.classList.add('drop-target');
    };
    section.ondragleave = (event) => {
      if (!section.contains(event.relatedTarget)) section.classList.remove('drop-target');
    };
    section.ondrop = async (event) => {
      if (!draggedHash) return;
      event.preventDefault();
      const hash = draggedHash;
      endDrag();
      const list = await getAppShortcuts();
      const app = list.find((item) => item.hash === hash);
      if (!app || (group && !(await getAppGroups()).includes(group))) {
        return renderAppShortcutsTab();
      }
      if ((app.group || '') === group) return;
      app.group = group;
      if (!(await saveData({ sap_app_shortcuts: list }))) return;
      collapsed.delete(group);
      await chrome.storage.local.set({ collapsedGroups: [...collapsed] });
      await renderAppShortcutsTab();
    };
  }

  function renderHome(tenants) {
    const el = (id) => document.getElementById(id);
    const current = tenants.find((r) => activeOrigin === `https://my${r.num}.s4hana.cloud.sap`);
    const go = (tab) => document.querySelector(`[data-tab="${tab}"]`).click();
    const label = (text, cls) => {
      const node = document.createElement('span');
      node.className = cls;
      node.textContent = text;
      return node;
    };
    const button = (text, handler, cls = 'btn btn-secondary') => {
      const node = document.createElement('button');
      node.className = cls;
      node.textContent = text;
      node.onclick = handler;
      return node;
    };
    const badge = (r) => label(r.env || 'DEV', 'env-tag ' + (r.env || 'DEV'));
    const identity = el('homeTenant');
    const appLine = el('homeApp');
    identity.replaceChildren();
    appLine.replaceChildren();
    if (current) {
      identity.append(
        label(tenantCompany(current), 'home-company'),
        badge(current),
        label('my' + current.num, 'home-number'),
      );
    } else {
      identity.append(
        label(activeOrigin ? new URL(activeOrigin).hostname : t('selectTenant'), 'home-message'),
        button(t('tenants'), () => go('tabTenants'), 'btn btn-primary btn-sm'),
      );
    }
    const active = apps.find((app) => app.hash === intent);
    if (activeOrigin) {
      appLine.append(
        label(intent ? active?.name || intent.slice(1) : 'SAP Fiori', 'home-name'),
        button(
          'Fiori ' + t('homeTab') + ' ↗',
          () => chrome.tabs.create({ url: activeOrigin + '/ui#Shell-home' }),
          'btn btn-quiet btn-sm',
        ),
      );
      appLine.lastChild.title = t('home');
      appLine.lastChild.setAttribute('aria-label', t('home'));
    }
    const targets = el('homeTargets');
    targets.replaceChildren();
    if (current && tenantCompany(current) !== 'COMPANY') {
      for (const tenant of tenants) {
        if (tenant === current || tenantCompany(tenant) !== tenantCompany(current)) continue;
        const link = button('', () => openApp(intent || '#Shell-home', tenant.num), 'home-target');
        link.append(badge(tenant), label('my' + tenant.num, 'home-number'));
        targets.append(link);
      }
    }
    el('homeSwitch').hidden = !targets.childElementCount;
    el('homeSwitch').querySelector('h2').textContent = t(intent ? 'switchApp' : 'tenants');
    const recent = recentApps.map((hash) => apps.find((a) => a.hash === hash)).filter(Boolean);
    el('homeListTitle').textContent = t(recent.length ? 'recentApps' : 'apps');
    const list = el('homeList');
    list.replaceChildren();
    for (const app of recent.length ? recent : apps.slice(0, 3)) {
      const row = button(
        '',
        () => {
          if (activeOrigin) return openApp(app.hash, 'CURRENT');
          go('tabAppShortcuts');
          filter.value = app.name;
          renderTiles();
          selectTargetTenant.focus();
          setPickerOpen(true);
        },
        'home-recent',
      );
      row.append(appGlyph(app), label(app.name, 'home-name'));
      list.append(row);
    }
    if (!list.childElementCount)
      list.append(button(t('manageApps'), () => btnManageShortcuts.click()));
  }

  function renderTiles() {
    appShortcutList.replaceChildren();
    const query = filter.value.trim().toLowerCase();
    const sections = new Map(groups.map((group) => [group, []]));
    sections.set('', []);
    for (const app of apps) {
      if (!`${app.name} ${app.hash}`.toLowerCase().includes(query)) continue;
      const bucket = sections.get(app.group) || sections.get('');
      bucket.push(app);
    }
    const hasMatches = [...sections.values()].some((items) => items.length);
    for (const [group, items] of sections) {
      if (group && query && !hasMatches) continue;
      const grid = document.createElement('div');
      grid.className = 'shortcut-grid';
      for (const app of items) grid.append(createTile(app));
      const section = document.createElement('details');
      allowDrop(section, group);
      if (group && query && !items.length) section.classList.add('drag-only');
      const heading = document.createElement('summary');
      heading.textContent = group || t('ungrouped');
      const count = document.createElement('span');
      count.textContent = items.length;
      heading.append(count);
      section.open = !!query || !collapsed.has(group);
      heading.addEventListener('click', (event) => {
        if (query) return;
        event.preventDefault();
        section.open = !section.open;
        if (section.open) collapsed.delete(group);
        else collapsed.add(group);
        chrome.storage.local.set({ collapsedGroups: [...collapsed] });
      });
      section.append(heading, grid);
      appShortcutList.append(section);
    }
    if (query && !hasMatches) appShortcutList.prepend(t('noResults'));
  }

  function appGlyph(app) {
    const glyph = document.createElement('span');
    glyph.className = 'app-glyph';
    glyph.setAttribute('aria-hidden', 'true');
    const symbol = app.hash.slice(1);
    const paths = {
      'BusinessUserRole-maintainNew': 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 12l3 3 5-6',
      'CustomCatalogExtension-maintain': 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h6m-3-3v6',
      'WorkforcePerson-manage_v2':
        'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 20a7 6 0 0 1 14 0M17 5q5 4 0 7M19 15q3 1 3 5',
      'CDSView-worklist':
        'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
      'ABAPSystem-displayRuntimeErrors': 'M12 3 2 21h20zM12 10v4m0 3v.2',
      'CDSView-browse':
        'M3 4h17v6M3 4v15h6M3 9h10M8 4v15M19 15a4 4 0 1 1-8 0 4 4 0 1 1 8 0M18 18l4 4',
      'SoftwareCollection-export': 'M4 14v6h16v-6M12 15V3m-5 5 5-5 5 5',
      'SoftwareCollection-import': 'M4 14v6h16v-6M12 3v12m-5-5 5 5 5-5',
      'CommunicationArrangement-maintain':
        'M9 2h6v6H9zM3 16h6v6H3zM15 16h6v6h-6zM12 8v4M6 16v-4h12v4',
      'CommunicationSystem-maintain': 'M3 4h18v12H3zM12 16v4m-5 0h10',
      'CommunicationUser-maintain':
        'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 20a7 6 0 0 1 14 0M18 8l2 2 3-4',
    };
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', paths[symbol] || 'M3 4h18v16H3zM3 9h18M7 6.5h.1m3 0h.1');
    icon.append(path);
    glyph.append(icon);
    return glyph;
  }

  function createTile(app) {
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
    const glyph = appGlyph(app);
    open.append(glyph, name, hash);
    open.title = app.name + '\n' + app.hash;
    open.addEventListener('click', () => openApp(app.hash));
    open.draggable = true;
    open.ondragstart = (event) => {
      draggedHash = app.hash;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('application/x-fiori-shortcut', app.hash);
      requestAnimationFrame(() => {
        if (draggedHash) appShortcutList.classList.add('dragging');
      });
    };
    open.ondragend = endDrag;
    const remove = document.createElement('button');
    remove.className = 'shortcut-remove';
    remove.title = t('remove') + ' · ' + app.name;
    remove.setAttribute('aria-label', remove.title);
    remove.innerHTML =
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8m0-8-8 8"/></svg>';
    remove.onclick = async () => {
      if (!confirm(t('removeConfirm', app.name))) return;
      const current = await getAppShortcuts();
      const next = current.filter((item) => item.hash !== app.hash);
      if (await saveData({ sap_app_shortcuts: next })) await renderAppShortcutsTab();
    };
    tile.append(open, remove);
    return tile;
  }

  if (!/^ko(?:-|$)/i.test(document.documentElement.lang)) {
    setupAppLibrary(async () => {
      filter.value = '';
      await renderAppShortcutsTab();
    });
  }
  filter.addEventListener('input', renderTiles);
  const capture = document.getElementById('captureApp');
  const intent = activeOrigin && appIntent(activeTabObj.url);
  setupTools({ activeOrigin, intent, getTenants, tenantCompany, showStatus, openApp });
  capture.disabled = !intent;
  capture.addEventListener('click', async () => {
    const list = await getAppShortcuts();
    if (list.some((app) => app.hash === intent)) return showStatus(t('duplicate'));
    const name = prompt(t('appName'), activeTabObj.title || intent.slice(1))?.trim();
    if (!name) return;
    list.push({ name, hash: intent });
    if (!(await saveData({ sap_app_shortcuts: list }))) return;
    filter.value = '';
    await renderAppShortcutsTab();
    showStatus(t('savedApp'));
  });

  if (btnManageShortcuts) {
    btnManageShortcuts.addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#shortcuts') });
    });
  }

  // 5-2. Fiori App Search Logic
  const appSearchQueryInput = filter;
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
  let statusTimer;
  function showStatus(msg) {
    const footer = statusMessage.closest('.app-footer');
    clearTimeout(statusTimer);
    statusMessage.textContent = msg;
    footer.hidden = false;
    statusTimer = setTimeout(() => {
      footer.hidden = true;
    }, 3200);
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
