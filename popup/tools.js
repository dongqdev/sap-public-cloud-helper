const toolIcons = {
  open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" /></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>',
};

// Query only public release metadata. All user input and tenant matching stay on device.
async function publicMetadata(kind) {
  const key = 'tools-v1-' + kind;
  const cached = (await chrome.storage.local.get(key))[key];
  if (cached && Date.now() - cached.updated < 86400000) return cached;
  try {
    let rows, release;
    if (kind === 'catalogTool') {
      const latest = await latestPublicRelease();
      release = latest.externalName;
      const filter = encodeURIComponent(
        "releaseId eq '" +
          latest.releaseId +
          "' and releaseGroupText eq 'SAP S/4HANA Public Cloud'",
      );
      const records = await catalogRows(
        'BusinessCatalogPerApp?$format=json&$select=fioriId,releaseId,BusinessCatalogName,BusinessCatalog&$filter=' +
          filter,
      );
      rows = records
        .filter((r) => r.releaseId === latest.releaseId && r.BusinessCatalogName && r.fioriId)
        .map((r) => [r.BusinessCatalogName, r.BusinessCatalog, r.fioriId]);
    } else {
      const response = await fetch(
        'https://raw.githubusercontent.com/SAP/abap-atc-cr-cv-s4hc/main/src/objectReleaseInfoLatest.json',
        {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          signal: AbortSignal.timeout(45000),
        },
      );
      if (!response.ok) throw new Error('CDS metadata unavailable');
      const data = await response.json();
      rows = data.objectReleaseInfo
        .filter((r) => r.tadirObject === 'DDLS' && r.objectType === 'CDS_STOB' && r.objectKey)
        .map((r) => [
          r.objectKey,
          r.applicationComponent,
          r.state,
          r.softwareComponent,
          r.successors?.map((s) => s.objectKey).join(', '),
        ]);
    }
    if (!rows.length) throw new Error('Missing metadata');
    rows.sort((a, b) => a[0].localeCompare(b[0], 'en'));
    const result = { rows, release, updated: Date.now() };
    await chrome.storage.local.set({ [key]: result }).catch(() => {});
    return result;
  } catch (error) {
    if (cached) return { ...cached, stale: true };
    throw error;
  }
}

function setupTools({ activeOrigin, intent, getTenants, tenantCompany, showStatus, openApp }) {
  const el = (id) => document.getElementById(id);
  const nav = document.querySelector('[data-tab="tabTools"]');
  const switches = document.querySelectorAll('#tabTools [data-pane]');
  let pane = 'activeTool';
  const data = {};
  const requests = {};
  let results = [],
    offset = 0;
  const make = (tag, text, cls) => {
    const n = document.createElement(tag);
    n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  function action(text, handler, variant = 'btn-outline') {
    const btn = make('button', text, 'btn btn-sm ' + variant);
    btn.onclick = handler;
    return btn;
  }
  function iconButton(btn, icon, title) {
    btn.className = 'btn btn-sm tool-icon ' + (icon === 'copy' ? 'btn-copy-icon' : 'btn-primary');
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.innerHTML = toolIcons[icon];
    return btn;
  }
  function copyButton(value, label) {
    return iconButton(
      action('', () => copy(value)),
      'copy',
      t('copy') + ' · ' + label,
    );
  }
  iconButton(el('copyIntent'), 'copy', t('copy') + ' · ' + intent);
  iconButton(el('copyShare'), 'copy', t('copyLink'));
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      showStatus(t('copyDone'));
    } catch {
      showStatus(t('copyFailed'));
    }
  }
  const query = () => el(pane === 'catalogTool' ? 'catalogQuery' : 'cdsQuery');
  const cloudStates = new Map([
    ['released', ['✓', 'released']],
    ['notToBeReleased', ['×', 'unreleased']],
    ['deprecated', ['!', 'deprecated']],
  ]);
  function appendPage() {
    const catalog = pane === 'catalogTool';
    const page = results.slice(offset, offset + 25);
    for (const row of page) {
      const [name, description, status] = row;
      const card = make('div', '', 'tool-block');
      const head = make('div', '', 'tool-heading');
      const text = catalog ? [status, name, description].join(' · ') : name;
      head.append(make('code', name), copyButton(text, catalog ? name + ' · ' + status : name));
      card.append(head);
      if (catalog) {
        head.insertBefore(make('small', 'App ID · ' + status), head.lastChild);
        card.append(make('div', description));
      } else {
        card.classList.add('cds-row');
        const code = head.firstChild;
        code.title = name;
        const [symbol, tone] = cloudStates.get(status) || ['?', 'unknown'];
        const badge = make('small', 'Cloud ' + symbol, 'tool-state ' + tone);
        badge.title = 'SAP Cloud · ' + (status || '?');
        badge.setAttribute('aria-label', badge.title);
        head.insertBefore(badge, code.nextSibling);
        const browser = action(
          t('openView'),
          () => {
            const key = encodeURIComponent(name).replaceAll("'", '%27%27');
            openApp("#CDSView-browse&/viewDetails/CDSVIEWS('" + key + "')");
          },
          'btn-quiet',
        );
        iconButton(browser, 'open', t('openView') + ' · ' + t('app5') + ' · ' + name);
        head.append(browser);
      }
      el('toolResults').append(card);
    }
    offset += page.length;
    el('toolMore').hidden = offset >= results.length;
  }
  function filter() {
    const set = data[pane];
    if (!set) return;
    const term = query().value.trim().toLowerCase();
    const exact =
      pane === 'catalogTool' && term && set.rows.some((r) => r[2].toLowerCase() === term);
    results = set.rows.filter((row) =>
      exact ? row[2].toLowerCase() === term : row.join(' ').toLowerCase().includes(term),
    );
    offset = 0;
    el('toolResults').replaceChildren();
    el('toolCount').textContent = [
      set.release && 'Public Cloud ' + set.release,
      results.length ? t('libraryResults') + ' · ' + results.length : t('lookupEmpty'),
      set.stale && t('libraryCached'),
    ]
      .filter(Boolean)
      .join(' / ');
    appendPage();
  }
  async function load(kind) {
    el('toolResults').replaceChildren();
    el('toolMore').hidden = el('toolRetry').hidden = true;
    if (data[kind]) return filter();
    el('toolCount').textContent = t('metadataLoading');
    try {
      requests[kind] ||= publicMetadata(kind);
      data[kind] = await requests[kind];
      if (pane === kind) filter();
    } catch {
      if (pane === kind) {
        el('toolCount').textContent = t('metadataError');
        el('toolRetry').hidden = false;
      }
    } finally {
      delete requests[kind];
    }
  }
  function choose(kind) {
    pane = kind;
    for (const b of switches) {
      const on = b.dataset.pane === kind;
      b.setAttribute('aria-pressed', String(on));
      el(b.dataset.pane).hidden = !on;
    }
    el('toolData').hidden = kind === 'activeTool';
    document.querySelector('.content-container').scrollTop = 0;
    if (kind !== 'activeTool') load(kind);
  }
  for (const b of switches) b.onclick = () => choose(b.dataset.pane);
  el('toolRetry').onclick = () => load(pane);
  el('toolMore').onclick = appendPage;
  el('catalogQuery').oninput = el('cdsQuery').oninput = filter;
  if (!intent) return;
  el('toolEmpty').hidden = true;
  el('appTools').hidden = false;
  const split = intent.indexOf('-');
  el('semanticObject').textContent = intent.slice(1, split);
  el('semanticAction').textContent = intent.slice(split + 1);
  el('copyIntent').onclick = () => copy(intent);
  el('lookupApp').onclick = async () => {
    const box = el('appIds');
    el('lookupApp').disabled = true;
    box.textContent = t('metadataLoading');
    try {
      const catalog = await loadFioriCatalog();
      const matches = catalog.apps.filter((app) => app.hashes.includes(intent));
      box.textContent = matches.length ? '' : t('lookupEmpty');
      if (catalog.stale) box.append(make('small', t('libraryCached')));
      for (const app of matches) {
        const row = make('div', '', 'tool-line');
        row.append(
          action(app.id + ' · ' + app.name, () => {
            el('catalogQuery').value = app.id;
            choose('catalogTool');
          }),
          copyButton(app.id, app.id),
        );
        box.append(row);
      }
    } catch {
      box.textContent = t('metadataError');
    } finally {
      el('lookupApp').disabled = false;
    }
  };
  const share = el('shareTarget');
  const update = () => {
    el('shareUrl').textContent = share.value;
    el('shareUrl').title = share.value;
  };
  share.onchange = update;
  el('copyShare').onclick = () => copy(share.value);
  nav.addEventListener('click', async () => {
    const tenants = (await getTenants()).filter((r) => /^\d{6}$/.test(r.num));
    const origin = (r) => 'https://my' + r.num + '.s4hana.cloud.sap';
    const current = tenants.find((r) => origin(r) === activeOrigin);
    const list = el('toolTenants');
    list.replaceChildren();
    share.replaceChildren();
    if (!current) {
      list.textContent = t('unregisteredTenant');
      share.add(new Option(t('current'), activeOrigin + '/ui' + intent));
    } else {
      for (const tenant of tenants.filter(
        (r) =>
          r === current ||
          (tenantCompany(current) !== 'COMPANY' && tenantCompany(r) === tenantCompany(current)),
      )) {
        const env = tenant.env || 'DEV';
        const url = origin(tenant) + '/ui' + intent;
        const label = tenantCompany(tenant) + ' · my' + tenant.num;
        const row = make('div', '', 'tool-line');
        row.title = label;
        row.append(make('span', env, 'env-tag ' + env), make('span', 'my' + tenant.num));
        row.append(
          current === tenant
            ? make('span', t('activeTenant'), 'status-active')
            : iconButton(
                action('', () => chrome.tabs.create({ url })),
                'open',
                t('jump') + ' · ' + env + ' · ' + label,
              ),
        );
        list.append(row);
        share.add(new Option(env + ' · ' + label, url, false, tenant === current));
      }
    }
    update();
  });
}
