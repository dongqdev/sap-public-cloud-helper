const normalizeSAP = (q) =>
  q
    .replace(/총계정원장|G\/L 원장|원장/g, ' General Ledger ')
    .replace(/공급업체|공급사|공급처|매입처/g, ' Supplier ')
    .replace(/고객사?|매출처/g, ' Customer ')
    .replace(/미결|미반제|반제되지 않은/g, ' Open items ')
    .replace(/미수금|미지급금/g, ' Open amount ')
    .replace(/반제액/g, ' Cleared amount ')
    .replace(/반제/g, ' Cleared ')
    .replace(/(Customer|Supplier)\s*(별|마다|각각의|단위로)/g, 'by $1 ')
    .replace(/(G\/L\s*)?계정(별|마다| 단위로)/g, ' by GL account ')
    .replace(/월별|월 단위로|매월|달마다|한 달씩/g, ' by month ')
    .replace(/건수|항목 수|몇 건|몇 개|몇 줄|전표 수|행 수|개수/g, ' count ')
    .replace(/총액|금액|거래액|합산액|얼마/g, ' amount ')
    .replace(/\s+/g, ' ');
async function translate(questions) {
  const t = await Translator.create({ sourceLanguage: 'ko', targetLanguage: 'en' });
  try {
    const result = [];
    for (const q of questions) result.push(await t.translate(normalizeSAP(q)));
    return result;
  } finally {
    t.destroy();
  }
}
// The translated question, classification prompt and JSON labels are English.
export const modelLanguages = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

async function predict(translations, referenceDate = '2027-01-01') {
  const month = new Date(referenceDate + 'T00:00:00Z');
  const year = month.getUTCFullYear();
  const previous = new Date(Date.UTC(year, month.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  return (async () => {
    let out = [];
    try {
      const opts = {
        ...modelLanguages,
        initialPrompts: [
          {
            role: 'system',
            content:
              'You classify SAP FI questions. Return JSON. app is ledger for General Ledger, supplier for vendor or supplier, customer for client or customer. period is the posting year YYYY or YYYY-MM. Today is ' +
              referenceDate +
              ', last year ' +
              (year - 1) +
              ', previous month ' +
              previous +
              '. group is partner for by supplier/customer, account for by account, month for monthly, otherwise none. Count means operation count. Amount means operation sum. Status rule: use open ONLY if the question says Open, cleared ONLY if it says Cleared. Otherwise status MUST be all, even when the app is supplier or customer. Never assume an open or cleared filter.',
          },
        ],
      };
      const props = {
        app: { type: 'string', enum: ['ledger', 'supplier', 'customer', 'unknown'] },
        period: { type: 'string' },
        status: { type: 'string', enum: ['all', 'open', 'cleared', 'unknown'] },
        group: { type: 'string', enum: ['partner', 'account', 'month', 'none', 'unknown'] },
        operation: { type: 'string', enum: ['count', 'sum', 'unknown'] },
      };
      const schema = {
        type: 'object',
        properties: props,
        required: Object.keys(props),
        additionalProperties: false,
      };
      const s = await LanguageModel.create(opts);
      for (const q of translations) {
        const c = await s.clone();
        try {
          let j = JSON.parse(await c.prompt(q, { responseConstraint: schema }));
          out.push(Object.keys(props).map((k) => j[k]));
        } catch (e) {
          out.push([e.name]);
        } finally {
          c.destroy();
        }
      }
      s.destroy();
      return out;
    } catch (e) {
      out.push([e.name]);
      return out;
    }
  })();
}
export { translate, predict };
