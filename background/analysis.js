importScripts('../ai/fiori.js', '../shared/shortcuts.js');

const queryTabs = new Map();
const fiApps = {
  F2217: '#GLAccount-displayGLLineItemReportingView',
  F0711: '#Customer-manageLineItems',
  F0712: '#Supplier-manageLineItems',
};

// Runs on the active launchpad. Return only a supported intent, never the catalog.
async function resolveFiIntent(origin, appId, fallback) {
  if (location.origin !== origin) return null;
  const shell = window.sap?.ushell?.Container;
  if (!shell) return null;
  const resolve = async () => {
    const nav = await shell.getServiceAsync('CrossApplicationNavigation');
    const supported = async (hash) => {
      const [semanticObject, action] = hash.slice(1).split('-');
      const result = await nav.isNavigationSupported([{ target: { semanticObject, action } }]);
      return result?.[0]?.supported === true;
    };
    if (await supported(fallback)) return fallback;
    const names = {
      F0711: /^(managecustomerlineitems|고객(개별|라인)?항목관리)$/,
      F0712: /^(managesupplierlineitems|공급업체(개별|라인)?항목관리)$/,
      F2217: /^(displaylineitemsingeneralledger|총계정원장개별항목조회)$/,
    };
    const links = await nav.getLinks();
    const candidates = new Set();
    for (const link of links.flat(Infinity)) {
      if (!names[appId].test(String(link?.text).replace(/\s/g, '').toLowerCase())) continue;
      if (/^#[A-Za-z0-9_]+-[A-Za-z0-9_]+$/.test(link.intent)) candidates.add(link.intent);
    }
    if (candidates.size !== 1) return '';
    const [hash] = candidates;
    return (await supported(hash)) ? hash : '';
  };
  let timer;
  try {
    return await Promise.race([
      resolve(),
      new Promise((r) => {
        timer = setTimeout(() => r(null), 10000);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function runAnalysis({ source, origin, plan }) {
  const { appId, company, period, group, operation, status } = plan;
  const original = await chrome.tabs.get(source);
  if (
    !Object.hasOwn(fiApps, appId) ||
    !origin ||
    !original.active ||
    fioriOrigin(original.url) !== origin ||
    !/^[A-Z0-9]{4}$/.test(company) ||
    !/^(19|20)\d\d(-(?:0[1-9]|1[012]))?$/.test(period) ||
    !['none', 'partner', 'account', 'month'].includes(group) ||
    !['count', 'sum'].includes(operation) ||
    !['open', 'cleared', 'all'].includes(status)
  )
    return { error: 'aiFilter' };
  const [check] = await chrome.scripting.executeScript({
    target: { tabId: source },
    world: 'MAIN',
    func: resolveFiIntent,
    args: [origin, appId, fiApps[appId]],
  });
  const intent = check?.result;
  if (intent === null || intent === undefined) return { error: 'aiNavigationCheck' };
  if (!/^#[A-Za-z0-9_]+-[A-Za-z0-9_]+$/.test(intent)) return { error: 'aiNavigationMissing' };
  const latest = await chrome.tabs.get(source);
  if (!latest.active || fioriOrigin(latest.url) !== origin) return { error: 'aiVisible' };
  const target = origin + '/ui' + intent;
  const tab = await chrome.tabs.create({ url: target, active: false, windowId: original.windowId });
  queryTabs.set(tab.id, source);
  let timeout;
  let result;
  let closeFailed = false;
  try {
    result = await Promise.race([
      readQueryTab(tab.id, origin, target, plan),
      new Promise((resolve) => {
        timeout = setTimeout(() => resolve({ error: 'aiTimeout' }), 120000);
      }),
    ]);
  } catch {
    result = { error: 'aiLayout' };
  } finally {
    clearTimeout(timeout);
    try {
      await chrome.tabs.remove(tab.id);
    } catch {
      // The user may have closed the temporary tab first.
      closeFailed = await chrome.tabs.get(tab.id).then(
        () => true,
        () => false,
      );
    }
    queryTabs.delete(tab.id);
  }
  return { ...result, closeFailed };
}

async function readQueryTab(tabId, origin, target, plan) {
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const current = await chrome.tabs.get(tabId);
    if (current.active || (current.url && fioriOrigin(current.url) !== origin))
      return { error: 'aiVisible' };
    if (current.status !== 'complete') continue;
    if (!current.url.startsWith(target)) return { error: 'aiNavigationMissing' };
    const [data] = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      world: 'MAIN',
      func: queryFiori,
      args: [plan],
    });
    return data.result || { error: 'aiLayout' };
  }
  return { error: 'aiTimeout' };
}
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (sender.url !== chrome.runtime.getURL('popup/panel.html')) return;
  if (request.action === 'FI_OWNS_TAB') {
    reply({
      owned: queryTabs.has(request.tabId) && queryTabs.get(request.tabId) === request.source,
    });
    return;
  }
  if (request.action !== 'FI_QUERY') return;
  runAnalysis(request).then(reply, () => reply({ error: 'aiLayout' }));
  return true;
});
