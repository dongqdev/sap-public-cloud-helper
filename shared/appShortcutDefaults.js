const defaultAppGroups = ['IAM', 'ABAP / CDS', 'Software Collection', 'Communication'];

// Shared default Fiori app shortcut list, used by both popup.js and options.js.
// Previously duplicated in each file and had drifted out of sync (popup had 8
// entries, options had 11), so the popup silently showed fewer apps than the
// options page's "reset to defaults" would produce.
function defaultShortcuts() {
  const [iam, development, software, communication] = defaultAppGroups;
  return [
    { name: t('role'), hash: '#BusinessUserRole-maintainNew', group: iam },
    { name: t('catalog'), hash: '#CustomCatalogExtension-maintain', group: iam },
    { name: t('app3'), hash: '#CDSView-worklist', group: development },
    { name: t('app4'), hash: '#ABAPSystem-displayRuntimeErrors', group: development },
    { name: t('app5'), hash: '#CDSView-browse', group: development },
    { name: t('app6'), hash: '#WorkforcePerson-manage_v2', group: iam },
    { name: t('app7'), hash: '#SoftwareCollection-export', group: software },
    { name: t('app8'), hash: '#SoftwareCollection-import', group: software },
    { name: t('app9'), hash: '#CommunicationArrangement-maintain', group: communication },
    { name: t('app10'), hash: '#CommunicationSystem-maintain', group: communication },
    { name: t('app11'), hash: '#CommunicationUser-maintain', group: communication },
  ].map((app) => ({ ...app, defaultName: true }));
}
