// Only fixed public SAP metadata queries leave the extension. Search and tenant data stay local.
const catalogService =
  'https://fioriappslibrary.hana.ondemand.com/sap/fix/externalViewer/services/SingleApp.xsodata/';
const catalogCacheKey = 'fioriCatalogV1';

async function catalogRows(path) {
  const response = await fetch(catalogService + path, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error('SAP catalog unavailable');
  const { d } = await response.json();
  if (!Array.isArray(d?.results) || !d.results.length || d.__next) {
    throw new Error('Incomplete SAP catalog');
  }
  return d.results;
}

async function latestPublicRelease() {
  const releases = await catalogRows('Releases?$format=json&$top=500');
  const latest = releases
    .filter(
      (r) => r.releaseType === 'SC' && /^S\d+$/.test(r.releaseId) && /^\d{4}$/.test(r.externalName),
    )
    .sort((a, b) => Number(b.releaseRank) - Number(a.releaseRank))[0];
  if (!latest) throw new Error('No Public Cloud release');
  return latest;
}

async function fetchFioriCatalog() {
  const latest = await latestPublicRelease();
  // Shared apps may list another product as their primary release.
  const id = latest.releaseId;
  const filter = encodeURIComponent(`releaseId eq '${id}' or substringof('"${id}"',otherReleases)`);
  const rows = await catalogRows(
    'InputFilterParam(%27%27)/Results?$format=json&$select=appId,AppName,releaseId,IntentsCombined&$filter=' +
      filter,
  );
  const apps = [];
  for (const row of rows) {
    if (typeof row.appId !== 'string' || typeof row.AppName !== 'string' || !row.AppName.trim())
      continue;
    const hashes = new Set();
    for (const [, intent] of String(row.IntentsCombined || '').matchAll(/\$([^$]+)\$/g)) {
      const hash = '#' + intent;
      if (appIntent(hash) === hash) hashes.add(hash);
    }
    apps.push({ id: row.appId, name: row.AppName.trim(), hashes: [...hashes] });
  }
  if (!apps.some((app) => app.hashes.length)) throw new Error('No usable SAP intents');
  apps.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return { release: latest.externalName, apps, updated: Date.now() };
}

async function loadFioriCatalog() {
  const cached = (await chrome.storage.local.get(catalogCacheKey))[catalogCacheKey];
  const valid = cached?.apps?.length && cached.updated <= Date.now();
  if (valid && Date.now() - cached.updated < 86400000) return cached;
  try {
    const catalog = await fetchFioriCatalog();
    // A full local store should not prevent searching the current response.
    await chrome.storage.local.set({ [catalogCacheKey]: catalog }).catch(() => {});
    return catalog;
  } catch (error) {
    if (valid) return { ...cached, stale: true };
    throw error;
  }
}
