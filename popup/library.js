// The catalog supplies labels and intent hashes only. Never render remote HTML.
function setupAppLibrary(onSaved) {
  const byId = (id) => document.getElementById('library' + id);
  const button = document.getElementById('btnLibrary');
  const dialog = byId('Dialog');
  const search = byId('Search');
  const query = byId('Query');
  const back = byId('Back');
  const notice = byId('Notice');
  const retry = byId('Retry');
  const results = byId('Results');
  const more = byId('More');
  const form = byId('Form');
  const intent = byId('Intent');
  const folder = byId('Folder');
  const save = byId('Save');
  let catalog;
  let saved;
  let folders;
  let selected;
  let matches;
  let offset;
  let scrollPosition;
  let loading = false;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function renderNext() {
    const page = matches.slice(offset, offset + 40);
    for (const app of page) {
      const row = document.createElement('button');
      row.className = 'library-row';
      const info = document.createElement('span');
      const existing = app.hashes.map((hash) => saved.get(hash)).find(Boolean);
      const routes =
        app.hashes.length > 1
          ? t('libraryRoutes') + ' · ' + app.hashes.length
          : app.hashes[0] || t('libraryMissing');
      info.append(
        element('strong', app.name),
        element('span', app.id, 'library-id'),
        element('small', existing ? existing.group || t('ungrouped') : routes),
      );
      row.disabled = app.hashes.every((hash) => saved.has(hash));
      row.append(
        info,
        element(
          'b',
          existing
            ? '✓ ' + t('libraryAdded') + (row.disabled ? '' : ' ›')
            : app.hashes.length
              ? t('add') + ' ›'
              : '',
        ),
      );
      row.onclick = () => edit(app);
      results.append(row);
    }
    offset += page.length;
    more.hidden = offset >= matches.length;
  }

  function filter() {
    const term = query.value.trim().toLowerCase();
    matches = catalog.apps.filter(
      (app) => app.id.toLowerCase().includes(term) || app.name.toLowerCase().includes(term),
    );
    byId('Count').textContent = t('libraryResults') + ' · ' + matches.length;
    results.replaceChildren();
    offset = 0;
    renderNext();
  }

  function showSearch() {
    back.hidden = form.hidden = true;
    search.hidden = false;
    byId('Heading').textContent = t('libraryTitle');
    notice.textContent = catalog.stale ? t('libraryCached') : '';
    query.focus({ preventScroll: true });
    dialog.scrollTop = scrollPosition;
  }

  async function load() {
    if (loading) return;
    loading = true;
    search.hidden = form.hidden = back.hidden = retry.hidden = true;
    byId('Heading').textContent = t('libraryTitle');
    notice.textContent = t('libraryLoading');
    try {
      const [data, shortcuts, groups] = await Promise.all([
        loadFioriCatalog(),
        getAppShortcuts(),
        getAppGroups(),
      ]);
      catalog = data;
      saved = new Map(shortcuts.map((app) => [app.hash, app]));
      folders = groups;
      byId('Release').textContent = catalog.release;
      filter();
      scrollPosition = 0;
      showSearch();
    } catch {
      notice.textContent = t('libraryError');
      retry.hidden = false;
    } finally {
      loading = false;
    }
  }

  function edit(app) {
    selected = app;
    scrollPosition = dialog.scrollTop;
    search.hidden = true;
    back.hidden = form.hidden = false;
    byId('Heading').textContent = t('librarySave');
    byId('AppName').textContent = app.name;
    byId('AppId').textContent = app.id;
    const multi = app.hashes.length > 1;
    intent.replaceChildren();
    if (multi) intent.add(new Option(t('libraryChoose'), ''));
    for (const hash of app.hashes) {
      const option = new Option(hash, hash);
      if (saved.has(hash)) {
        option.disabled = true;
        option.textContent += ' · ' + t('libraryAdded');
      }
      intent.add(option);
    }
    intent.hidden = byId('Hint').hidden = !multi;
    byId('Hash').hidden = multi;
    byId('Hash').textContent = multi ? '' : app.hashes[0];
    folder.replaceChildren(
      ...folders.map((name) => new Option(name, name)),
      new Option(t('ungrouped'), ''),
    );
    save.disabled = multi;
    dialog.scrollTop = 0;
    (multi ? intent : folder).focus();
  }

  form.onsubmit = async (event) => {
    event.preventDefault();
    const hash = intent.value;
    const group = folder.value;
    if (save.disabled || !selected.hashes.includes(hash) || appIntent(hash) !== hash) return;
    save.disabled = true;
    try {
      const [list, groups] = await Promise.all([getAppShortcuts(), getAppGroups()]);
      if (group && !groups.includes(group)) return load();
      if (list.some((app) => app.hash === hash)) {
        hakuNotice(t('duplicate'));
        return load();
      }
      const app = { name: selected.name, hash, group };
      if (!(await saveData({ sap_app_shortcuts: [...list, app] }))) return;
      saved.set(hash, app);
      folders = groups;
      filter();
      showSearch();
      notice.textContent = t('savedApp');
      await onSaved();
    } finally {
      save.disabled = !intent.value;
    }
  };

  button.classList.remove('hidden');
  button.onclick = () => {
    // Keep the header interactive while isolating the covered workspace.
    dialog.show();
    for (const panel of document.querySelectorAll('main, .nav-tabs')) panel.inert = true;
    load();
  };
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !dialog.open || document.querySelector(':modal')) return;
    event.preventDefault();
    dialog.close();
  });
  dialog.onclose = () => {
    for (const panel of document.querySelectorAll('main, .nav-tabs')) panel.inert = false;
    button.focus();
  };
  byId('Close').onclick = () => dialog.close();
  retry.onclick = load;
  more.onclick = renderNext;
  query.oninput = filter;
  back.onclick = showSearch;
  intent.onchange = () => {
    save.disabled = !intent.value;
  };
}
