import { evidence, review } from '../ai/reviewer.js';
import { translate, predict, modelLanguages } from '../ai/inference.js';

const $ = (id) => document.getElementById('ai' + id);
const ids = { ledger: 'F2217', customer: 'F0711', supplier: 'F0712' };
const label = (name) => t('ai_' + name);
const source = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
const origin = fioriOrigin(source?.url);
let plan,
  busy = false;
function node(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function view(id) {
  for (const key of ['Start', 'Plan', 'Result']) $(key).hidden = key !== id;
  $('Text').readOnly = id !== 'Start';
  $('Code').readOnly = id !== 'Start';
  $('Status').textContent = '';
}
function lock(value) {
  busy = value;
  for (const b of document.querySelectorAll('#tabAI button,#tabAI input,#tabAI textarea'))
    b.disabled = value;
}
function edit() {
  view('Start');
  plan = null;
  $('Data').replaceChildren();
  $('Text').focus();
}
async function ready() {
  try {
    return (
      typeof LanguageModel !== 'undefined' &&
      typeof Translator !== 'undefined' &&
      (await LanguageModel.availability(modelLanguages)) === 'available' &&
      (await Translator.availability({ sourceLanguage: 'ko', targetLanguage: 'en' })) ===
        'available'
    );
  } catch {
    return false;
  }
}
function describe() {
  const dl = $('Plan').querySelector('dl');
  dl.replaceChildren();
  for (const [key, val] of [
    ['App', plan.appId + ' · ' + label(plan.app)],
    ['Period', plan.period],
    ['StatusLabel', label(plan.status)],
    ['Group', label(plan.group) + ' · ' + label(plan.operation)],
  ]) {
    const row = node('div');
    row.append(node('dt', t('ai' + key)), node('dd', val));
    dl.append(row);
  }
  view('Plan');
}
$('Tab').addEventListener('click', async () => {
  if (!origin) return;
  $('Site').textContent = new URL(origin).hostname.split('.')[0];
  if (!plan && !busy) $('Model').textContent = (await ready()) ? 'Gemini Nano' : t('aiRules');
  if (!$('Examples').childElementCount) {
    for (let i = 1; i <= 3; i++) {
      const example = node('button', t('aiExample' + i));
      example.lang = 'ko';
      example.onclick = () => {
        $('Status').textContent = '';
        $('Text').value = example.textContent;
        $('Text').focus();
      };
      $('Examples').append(example);
    }
  }
});
// Answer Korean tenant identity questions without sending them to the FI parser.
function isCompanyQuestion(q) {
  const text = q.replace(/[\s?？.!]+/g, '');
  return /^(?:현재|지금|내가|제가|접속한|접속된|접속중인|로그인한|이|테넌트의)*(?:회사명|회사이름|회사별칭|회사)(?:이|가|은|는|을|를)?(?:뭐예요|뭐에요|뭔가요|뭐야|어디예요|어디야|무엇인가요|알려줘|알려주세요|확인)?$/.test(
    text,
  );
}

async function companyAnswer() {
  const number = origin.match(/^https:\/\/my(\d{6})\.s4hana\.cloud\.sap$/i)?.[1];
  if (!number) return '이 주소에서는 등록된 테넌트를 확인할 수 없습니다.';
  const { sap_tenants: entries = [] } = await chrome.storage.sync.get('sap_tenants');
  const names = new Set(
    entries
      .filter((entry) => String(entry.num) === number)
      .map((entry) => entry.alias?.trim())
      .filter((name) => name && name !== 'COMPANY'),
  );
  if (!names.size)
    return '현재 테넌트에 등록된 회사 별칭이 없습니다. 테넌트 이동에서 등록해 주세요.';
  if (names.size > 1) return '등록된 회사 별칭이 여러 개입니다. 테넌트 이동에서 확인해 주세요.';
  return (
    'HAKU에 등록된 회사 별칭은 “' + [...names][0] + '”입니다. SAP의 공식 회사명과 다를 수 있습니다.'
  );
}

$('Text').addEventListener('input', () => {
  $('Status').textContent = '';
});
$('Preview').onclick = async () => {
  if (busy) return;
  const q = $('Text').value.trim();
  if (isCompanyQuestion(q)) {
    lock(true);
    try {
      $('Status').textContent = await companyAnswer();
    } catch {
      $('Status').textContent = '등록된 회사 별칭을 불러오지 못했습니다.';
    } finally {
      lock(false);
    }
    return;
  }
  const ref = new Date().toLocaleDateString('sv-SE');
  const rule = evidence(q, ref);
  if (rule.kind !== 'candidate') {
    $('Status').textContent = t('aiClarify');
    return;
  }
  lock(true);
  try {
    $('Status').textContent = t('aiThinking');
    let values = rule.values;
    let mode = t('aiRules');
    if (await ready()) {
      const [raw] = await predict(await translate([q]), ref);
      const result = review(q, raw, ref);
      if (result.kind !== 'preview') throw new Error();
      values = result.plan;
      mode = 'Gemini Nano' + (result.changes.length ? ' · ' + t('aiCorrected') : '');
    }
    $('Model').textContent = mode;
    const [app, period, status, group, operation] = values;
    plan = { app, appId: ids[app], period, status, group, operation };
    describe();
    $('Code').readOnly = false;
  } catch {
    $('Status').textContent = t('aiModelError');
  } finally {
    lock(false);
  }
};
function display({ n, matched, groups, value, unit }) {
  const root = $('Data');
  root.replaceChildren();
  const fmt = (v) =>
    String(v).replace(/^-?\d+/, (whole) => whole.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  root.append(node('div', plan.appId + ' · ' + plan.period + ' · ' + label(plan.group), 'ai-note'));
  root.append(node('strong', fmt(value || 0) + ' ' + (unit || label(plan.operation))));
  root.append(node('div', t('aiChecked') + ' ' + matched + ' / ' + n, 'ai-note'));
  if (plan.group === 'month' && plan.operation === 'count' && groups.length) {
    const bars = node('div', null, 'ai-bars');
    const max = Math.max(...groups.map(([, v]) => Number(v)));
    for (const [key, v] of groups) {
      const col = node('div');
      const bar = node('i');
      bar.style.height = (90 * Number(v)) / max + 'px';
      col.append(node('b', fmt(v)), bar, node('span', key.slice(-2)));
      bars.append(col);
    }
    root.append(bars);
  } else if (plan.group !== 'none') {
    for (const [key, v] of groups) {
      const row = node('div', null, 'ai-value');
      row.append(node('span', key), node('b', fmt(v)));
      root.append(row);
    }
  }
  view('Result');
}
$('Run').onclick = async () => {
  if (!plan || busy) return;
  if (!origin) {
    $('Status').textContent = t('aiNoSite');
    return;
  }
  const company = $('Code').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(company)) {
    $('Status').textContent = t('aiCodeError');
    $('Code').focus();
    return;
  }
  lock(true);
  $('Status').textContent = t('aiWaiting');
  try {
    const result = await chrome.runtime.sendMessage({
      action: 'FI_QUERY',
      source: source.id,
      origin,
      plan: { ...plan, company },
    });
    if (result?.error) {
      $('Status').textContent = t(result.error);
      return;
    }
    display(result);
  } catch {
    $('Status').textContent = t('aiLayout');
  } finally {
    lock(false);
  }
};
$('Edit').onclick = edit;
$('Back').onclick = () => {
  describe();
  $('Code').readOnly = false;
};
$('Reset').onclick = () => {
  $('Text').value = '';
  edit();
};
