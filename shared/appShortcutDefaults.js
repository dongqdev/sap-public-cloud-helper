// Shared default Fiori app shortcut list, used by both popup.js and options.js.
// Previously duplicated in each file and had drifted out of sync (popup had 8
// entries, options had 11), so the popup silently showed fewer apps than the
// options page's "reset to defaults" would produce.
function defaultShortcuts() {
  return [
    { name: t('role'), hash: '#BusinessUserRole-maintainNew' },
    { name: t('catalog'), hash: '#CustomCatalogExtension-maintain' },
    { name: t('app3'), hash: '#CDSView-worklist' },
    { name: t('app4'), hash: '#ABAPSystem-displayRuntimeErrors' },
    { name: t('app5'), hash: '#CDSView-browse' },
    { name: t('app6'), hash: '#WorkforcePerson-manage_v2' },
    { name: t('app7'), hash: '#SoftwareCollection-export' },
    { name: t('app8'), hash: '#SoftwareCollection-import' },
    { name: t('app9'), hash: '#CommunicationArrangement-maintain' },
    { name: t('app10'), hash: '#CommunicationSystem-maintain' },
    { name: t('app11'), hash: '#CommunicationUser-maintain' },
  ].map((app) => ({ ...app, defaultName: true }));
}
