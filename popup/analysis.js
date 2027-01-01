import { connected } from './models.js';
import { evidence, review } from '../ai/reviewer.js';
import { translate, predict } from '../ai/inference.js';

const $ = (id) => document.getElementById('ai' + id);
const ids = { ledger: 'F2217', customer: 'F0711', supplier: 'F0712' };
const label = (name) => t('ai_' + name);
function node(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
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

function display({ n, matched, groups, value, unit }) {
  const root = say('', 'result');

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
  scrollEnd();
}

let pending;
let source,
  origin,
  plan,
  company = '',
  busy = false,
  epoch = 0,
  revision = 0;
const scrollEnd = () => {
  $('Thread').scrollTop = $('Thread').scrollHeight;
};
function say(text, cls) {
  $('Welcome').hidden = true;
  const message = node('div', text, cls);
  $('Log').append(message);
  scrollEnd();
  return message;
}
function lock(value, status = '') {
  busy = value;
  $('Status').textContent = status || (origin ? '' : t('aiNoSite'));
  $('Send').disabled = $('Text').disabled = value || !origin;
  $('New').disabled = value;
  $('Examples')
    .querySelectorAll('button')
    .forEach((b) => (b.disabled = value || !origin));
}
function reset() {
  epoch++;
  pending = null;
  plan = null;
  company = '';
  $('Text').value = '';
  $('Log').replaceChildren();
  $('Welcome').hidden = false;
  lock(false);
}
async function sync() {
  const id = ++revision;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (id !== revision) return;
  const next = fioriOrigin(tab?.url);
  if (source?.id === tab?.id && origin === next) return;
  source = tab;
  origin = next;
  $('Site').textContent = origin ? new URL(origin).hostname.split('.')[0] : 'SAP Fiori';
  reset();
}
function followUp(text, previous) {
  if (!previous) return text;
  const q = text
    .replace(/[\s?!.,]/g, '')
    .replace(/(?:보여줘|보여주세요|알려줘|알려주세요|해줘|해주세요|조회해줘|조회)$/, '')
    .replace(/(?:으로|로|은|는|도)$/, '');
  let { period, app, group, status, operation } = previous;
  if (/^(월별|계정별|거래처별|전체합계)$/.test(q))
    group = { 월별: 'month', 계정별: 'account', 거래처별: 'partner', 전체합계: 'none' }[q];
  else if (/^(올해|작년|지난달|이번달|재작년|\d{4}년(?:\d{1,2}월)?)$/.test(q)) period = q;
  else if (/^(건수|금액|금액합계)$/.test(q)) operation = q === '건수' ? 'count' : 'sum';
  else if (/^(미결|반제|전체)(만)?$/.test(q))
    status = q.startsWith('미결') ? 'open' : q.startsWith('반제') ? 'cleared' : 'all';
  else return text;
  if (/^\d{4}$/.test(period)) period += '년';
  return [
    period,
    { ledger: '원장', customer: '고객', supplier: '공급업체' }[app],
    { month: '월별', account: '계정별', partner: '거래처별', none: '' }[group],
    { all: '', open: '미결', cleared: '반제' }[status],
    operation === 'count' ? '건수' : '금액 합계',
  ].join(' ');
}
function preview(mode) {
  const message = say(mode + ' · 조회 조건을 확인해 주세요.');
  const card = node('form', null, 'query');
  const summary = [
    plan.appId,
    label(plan.app),
    plan.period,
    label(plan.status),
    label(plan.group),
    label(plan.operation),
  ].join(' · ');
  card.append(node('strong', summary));
  const line = node('div', null, 'line');
  const field = node('label', t('aiCompany') + ' ');
  const code = node('input');
  Object.assign(code, {
    type: 'text',
    required: true,
    maxLength: 4,
    pattern: '[a-zA-Z0-9]{4}',
    placeholder: '4자리',
    value: company,
    autocomplete: 'off',
  });
  field.append(code);
  const run = node('button', t('aiRun'), 'btn btn-primary');
  line.append(field, run);
  card.append(line);
  message.append(card);
  scrollEnd();
  card.onsubmit = async (e) => {
    e.preventDefault();
    if (busy || !origin || run.disabled) return;
    const current = epoch;
    company = code.value.toUpperCase();
    run.disabled = code.disabled = true;
    lock(true, t('aiWaiting'));
    try {
      const result = await chrome.runtime.sendMessage({
        action: 'FI_QUERY',
        source: source.id,
        origin,
        plan: { ...plan, company },
      });
      if (current !== epoch) return;
      if (result?.error) {
        say(t(result.error));
        run.disabled = code.disabled = false;
        return;
      }
      display(result);
      run.textContent = '조회 완료';
    } catch {
      if (current === epoch) {
        say(t('aiLayout'));
        run.disabled = code.disabled = false;
      }
    } finally {
      if (current === epoch) lock(false);
    }
  };
}
async function ask(text) {
  if (!text || busy || !origin) return;
  const current = epoch;
  $('Text').value = '';
  say(text, 'user');
  lock(true, t('aiThinking'));
  try {
    if (isCompanyQuestion(text)) {
      const answer = await companyAnswer();
      if (current === epoch) say(answer);
      return;
    }
    if (/^(안녕|안녕하세요|도움말|뭘 할 수 있어)[?!. ]*$/.test(text)) {
      say(
        '원장, 고객, 공급업체의 건수와 금액을 조회할 수 있어요. “올해 원장 건수”로 시작한 뒤 “월별로 보여줘”라고 해 보세요.',
      );
      return;
    }
    const fragment = text.replace(/[?!.]/g, '').trim();
    const q =
      pending && pending.accept.test(fragment)
        ? pending.question + ' ' + fragment
        : followUp(text, plan);
    pending = null;
    const ref = new Date().toLocaleDateString('sv-SE');
    const rule = evidence(q, ref);
    if (rule.kind !== 'candidate') {
      const clarify = {
        '기간 확인': [
          /^(올해|작년|이번 달|지난 달|이번달|지난달|[0-9]{4}년( ?[0-9]{1,2}월)?)$/,
          '언제 기록된 항목을 볼까요? “올해”, “지난달”, “2026년 3월”처럼 답해 주세요.',
        ],
        '업무 대상 확인': [/^(원장|고객|공급업체)$/, '원장, 고객, 공급업체 중 어느 항목을 볼까요?'],
        '집계 방식 확인': [/^(건수|금액|금액 합계)$/, '건수와 금액 합계 중 무엇을 볼까요?'],
      }[rule.reason];
      if (clarify) {
        pending = { question: q, accept: clarify[0] };
        say(clarify[1]);
      } else say(t('aiClarify') + ' 예를 들어 “올해 원장 건수”라고 질문해 주세요.');
      return;
    }
    let values = rule.values;
    let mode = '한국어 규칙';
    if (connected) {
      try {
        const [raw] = await predict(await translate([q]), ref);
        const result = review(q, raw, ref);
        if (result.kind !== 'preview') throw Error();
        values = result.plan;
        mode = 'Gemini Nano' + (result.changes.length ? ' · ' + t('aiCorrected') : '');
      } catch {
        mode = 'AI 응답 실패 · 한국어 규칙';
      }
    }
    if (current !== epoch) return;
    $('Log')
      .querySelectorAll('.query button,.query input')
      .forEach((el) => (el.disabled = true));
    const [app, period, status, group, operation] = values;
    plan = { app, appId: ids[app], period, status, group, operation };
    preview(mode);
  } catch {
    if (current === epoch) say(t('aiModelError'));
  } finally {
    if (current === epoch) {
      lock(false);
      $('Text').focus();
    }
  }
}
await loadLanguage();
$('New').onclick = reset;
$('Form').onsubmit = (e) => {
  e.preventDefault();
  ask($('Text').value.trim());
};
$('Text').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('Form').requestSubmit();
  }
};
for (const q of [
  '현재 접속된 회사명이 뭐예요?',
  t('aiExample1'),
  t('aiExample2'),
  t('aiExample3'),
]) {
  const b = node('button', q);
  b.onclick = () => ask(q);
  $('Examples').append(b);
}
chrome.tabs.onActivated.addListener(sync);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === source?.id && change.url) sync();
});
await sync();
