// Executed in the background Fiori tab. Keep all SAP objects and records in this realm.
async function queryFiori({ appId, company, period, group, status, operation }) {
  const fail = (code) => {
    throw new Error(code);
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const until = async (test, seconds = 20) => {
    const end = Date.now() + seconds * 1000;
    do {
      if (!document.hidden) fail('aiVisible');
      const result = await test();
      if (result) return result;
      await sleep(250);
    } while (Date.now() < end);
    fail('aiTimeout');
  };
  try {
    const shell = await until(() => window.sap?.ushell?.Container, 45);
    const lifecycle = await shell.getServiceAsync('AppLifeCycle');
    await until(
      () =>
        lifecycle
          .getCurrentApplication()
          ?.componentInstance?.getManifestEntry('sap.fiori')
          ?.registrationIds?.includes(appId),
      65,
    );
    const core = sap.ui.getCore();
    const elements = () => Object.values(sap.ui.core.Element.registry.all());
    const form = await until(() => {
      core.applyChanges();
      return elements().find(
        (x) =>
          x.isA('sap.ui.comp.smartfilterbar.SmartFilterBar') &&
          x.isInitialised() &&
          x.getDomRef() &&
          x.getAllFilterItems().some((i) => i.getName() === 'CompanyCode'),
      );
    }, 45);
    const control = (name) =>
      form
        .getAllFilterItems()
        .find((i) => i.getName() === name)
        ?.getControl();
    const select =
      control('StatusSelection') ||
      control('clearingStatusFilter') ||
      elements().find((x) => x.isA('sap.m.Select') && x.getId().endsWith('SelectClearingStatus'));
    const all = select
      ?.getItems()
      .find(
        (x) =>
          x.getKey() === 'DDLB_STATUS_ALL' ||
          /^(모든 항목|전체 항목|all items)$/i.test(x.getText().trim()),
      );
    if (!all) fail('aiLayout');
    select.setSelectedItem(all);
    select.fireChange({ selectedItem: all });
    core.applyChanges();
    const date = await until(() => control('PostingDate'));
    const [y, m] = period.split('-').map(Number);
    const from = new Date(y, m ? m - 1 : 0, 1),
      to = new Date(y, m || 12, 0);
    const range = { operator: 'DATERANGE', values: [from, to] };
    form.setFilterData({ CompanyCode: { items: [{ key: company, text: company }] } });
    date.setValue(range);
    date.fireChange({ value: range, valid: true });
    await until(() => !form.isPending());
    const tokens = control('CompanyCode').getTokens();
    const dates = date.getValue()?.values;
    if (
      tokens.length !== 1 ||
      tokens[0].getKey() !== company ||
      select.getSelectedKey() !== all.getKey() ||
      +dates?.[0] !== +from ||
      +dates?.[1] !== +to ||
      date.getValueState() === 'Error'
    )
      fail('aiFilter');
    const table = await until(() =>
      elements().find((x) => x.isA('sap.ui.table.AnalyticalTable') && x.getDomRef()),
    );
    let received = false,
      bad = false;
    const onResponse = (e) => {
      received = true;
      if (e.getParameter('error')) bad = true;
    };
    const bind = () => table.getBinding('rows');
    const watch = () => bind()?.attachDataReceived(onResponse);
    table.attachModelContextChange(watch);
    const smart = elements().find(
      (x) => x.isA('sap.ui.comp.smarttable.SmartTable') && x.getTable() === table,
    );
    if (!smart) fail('aiLayout');
    smart.attachBeforeRebindTable((e) => {
      const params = e.getParameter('bindingParams');
      const old = params.events?.dataReceived;
      params.events = {
        ...params.events,
        dataReceived: function (event) {
          onResponse(event);
          return old?.apply(this, arguments);
        },
      };
    });
    if (!document.hidden) fail('aiVisible');
    form.search();
    const b = await until(() => {
      if (bad) fail('aiFilter');
      const binding = bind();
      if (!binding?.getTotalSize) return false;
      binding.getContexts(0, 1, 0);
      return received && !table.getBusy() && binding.getTotalSize() >= 0 && binding;
    }, 45);
    const n = b.getTotalSize();
    if (n > 5000) fail('aiLimit');
    if (!n) return { n: 0, matched: 0, groups: [] };
    const result = new Map(),
      keys = new Set();
    let matched = 0,
      total = 0n;
    const amount = 'AmountInCompanyCodeCurrency',
      currency = 'CompanyCodeCurrency';
    const decimal = (value) => {
      if (!/^-?\d+(\.\d{1,14})?$/.test(String(value))) fail('aiIncomplete');
      const [a, d = ''] = String(value).replace('-', '').split('.');
      return BigInt(a + d.padEnd(14, '0')) * (String(value).startsWith('-') ? -1n : 1n);
    };
    const money = (value) => {
      const str = String(value < 0n ? -value : value).padStart(15, '0');
      return (
        (value < 0n ? '-' : '') + str.slice(0, -14) + '.' + str.slice(-14).replace(/0{1,12}$/, '')
      );
    };
    let unit;
    for (let start = 0; start < n; start += 100) {
      const size = Math.min(100, n - start);
      const rows = await until(() => {
        if (bad) fail('aiIncomplete');
        const batch = b.getContexts(start, size, 0);
        return batch.length === size && batch.filter(Boolean).length === size && batch;
      });
      for (const row of rows) {
        const path = row.getPath();
        const read = (k) => row.getProperty(k);
        if (keys.has(path) || read('CompanyCode') !== company) fail('aiIncomplete');
        keys.add(path);
        const posting = read('PostingDate');
        if (!(posting instanceof Date)) fail('aiLayout');
        const stamp = posting.toISOString().slice(0, 7);
        if (!stamp.startsWith(period)) fail('aiFilter');
        let value = 1n;
        if (operation === 'sum') {
          unit ??= read(currency);
          if (!unit || read(currency) !== unit) fail('aiIncomplete');
          value = decimal(read(amount));
          total += value;
        }
        if (status !== 'all') {
          const clearing = read('ClearingDate');
          if (clearing !== null && !(clearing instanceof Date)) fail('aiLayout');
          if ((status === 'open') !== (clearing === null)) continue;
        }
        const key =
          group === 'month'
            ? stamp
            : group === 'account'
              ? read('GLAccount')
              : group === 'partner'
                ? read(appId === 'F0711' ? 'Customer' : 'Supplier')
                : 'all';
        if (!key) fail('aiLayout');
        matched++;
        result.set(key, (result.get(key) || 0n) + value);
      }
    }
    if (keys.size !== n || b.getTotalSize() !== n || bad || !document.hidden) fail('aiIncomplete');
    if (operation === 'sum') {
      const sum = b.getGrandTotalContext();
      if (sum?.getProperty(currency) !== unit || decimal(sum.getProperty(amount)) !== total)
        fail('aiIncomplete');
    }
    const fmt = (v) => (operation === 'sum' ? money(v) : String(v));
    return {
      n,
      matched,
      unit: unit || '',
      value: fmt([...result.values()].reduce((a, b) => a + b, 0n)),
      groups: [...result].map(([key, v]) => [key, fmt(v)]).sort(([a], [b]) => a.localeCompare(b)),
    };
  } catch (e) {
    return { error: /^ai[A-Z]\w+$/.test(e.message) ? e.message : 'aiLayout' };
  }
}
