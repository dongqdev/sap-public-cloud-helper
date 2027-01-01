importScripts('../ai/fiori.js', '../shared/shortcuts.js');

const fiApps = {
  F2217: '#GLAccount-displayGLLineItemReportingView',
  F0711: '#Customer-manageLineItems',
  F0712: '#Supplier-manageLineItems',
};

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
  const target = origin + '/ui' + fiApps[appId];
  const tab = await chrome.tabs.create({ url: target, active: false, windowId: original.windowId });
  try {
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const current = await chrome.tabs.get(tab.id);
      if (current.active || (current.url && fioriOrigin(current.url) !== origin))
        return { error: 'aiVisible' };
      if (current.status !== 'complete' || !current.url.startsWith(target)) continue;
      const [data] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        func: queryFiori,
        args: [plan],
      });
      return data.result || { error: 'aiLayout' };
    }
    return { error: 'aiTimeout' };
  } finally {
    const current = await chrome.tabs.get(tab.id).catch(() => null);
    if (current && !current.active && (current.url || current.pendingUrl || '').startsWith(target))
      await chrome.tabs.remove(tab.id).catch(() => {});
  }
}
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (request.action !== 'FI_QUERY' || sender.url !== chrome.runtime.getURL('popup/panel.html'))
    return;
  runAnalysis(request).then(reply, () => reply({ error: 'aiLayout' }));
  return true;
});
