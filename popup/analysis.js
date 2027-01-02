import { clarify } from '../ai/clarify.js';
import { connected } from './models.js';
import { evidence } from '../ai/reviewer.js';
import { converse } from '../ai/agent.js';
const historyTurns = [];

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
  historyTurns.length = 0;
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
  if (busy && source && tab && tab.id !== source.id) {
    const reply = await chrome.runtime
      .sendMessage({ action: 'FI_OWNS_TAB', source: source.id, tabId: tab.id })
      .catch(() => null);
    if (id !== revision || reply?.owned) return;
  }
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
  const message = say(
    mode +
      (company
        ? ' · 조회 조건을 확인해 주세요.'
        : ' · 어느 회사 코드를 조회할까요? 카드나 채팅에 4자리를 입력해 주세요.'),
  );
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
      if (result?.closeFailed) say('임시 조회 탭을 닫지 못했습니다. 해당 탭을 직접 닫아 주세요.');
      if (result?.error) {
        if (result.error === 'aiNavigationMissing') {
          say(
            plan.appId +
              ' · ' +
              label(plan.app) +
              ' 앱의 이동 대상을 확인할 수 없습니다. Fiori 앱 찾기에서 앱을 열 수 있는지 확인해 주세요. 앱이 보이지 않으면 관리자에게 역할과 앱 매핑 확인을 요청해 주세요.',
          );
        } else if (result.error === 'aiNavigationCheck') {
          say('Fiori 탐색 정보를 읽지 못했습니다. 홈 화면이 모두 로드된 뒤 다시 시도해 주세요.');
        } else say(t(result.error));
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
function askForDetails(step) {
  pending = step.resolve ? step : null;
  $('Log')
    .querySelectorAll('.query button,.query input')
    .forEach((el) => (el.disabled = true));
  const message = say(step.message);
  const choices = node('div', null, 'choices');
  for (const [index, answer] of step.choices.entries()) {
    const b = node('button', answer);
    b.onclick = () => ask(answer, step.original?.[index]);
    choices.append(b);
  }
  message.append(choices);
  scrollEnd();
}
async function ask(text, selection) {
  if (!text || busy || !origin) return;
  const current = epoch;
  $('Text').value = '';
  $('Log')
    .querySelectorAll('.choices button')
    .forEach((b) => (b.disabled = true));
  const previous = pending;
  pending = null;
  say(text, 'user');
  lock(true, t('aiThinking'));
  try {
    const code = text.match(/^(?:회사\s*코드\s*)?((?=[a-zA-Z0-9]*[0-9])[a-zA-Z0-9]{4})$/);
    const field = $('Log').querySelector('.query input:enabled');
    if (!previous && code && field) {
      field.value = code[1].toUpperCase();
      const card = field.closest('form');
      say('회사 코드를 반영했어요. 조건을 확인한 뒤 조회를 눌러 주세요.').append(card);
      scrollEnd();
      return;
    }
    const ref = new Date().toLocaleDateString('sv-SE');
    if (connected) {
      $('Status').textContent = 'Gemini Nano가 대화 문맥과 요청을 확인하고 있어요…';
      const { turn, message, labels, record } = await converse(text, historyTurns, ref, selection);
      if (current !== epoch) return;
      historyTurns.push(record);
      if (historyTurns.length > 5) historyTurns.shift();
      if (turn.action === 'tenant') {
        const alias = await companyAnswer();
        if (current === epoch) say(alias);
        return;
      }
      if (turn.action === 'live_unavailable') {
        say('실시간 정보를 확인할 수 없어요. 현재 날씨나 뉴스는 외부 서비스에서 확인해 주세요.');
        return;
      }
      if (turn.action === 'clarify') {
        askForDetails({ message, choices: labels, original: turn.choices });
        return;
      }
      if (turn.action !== 'preview') {
        say(message);
        return;
      }
      $('Log')
        .querySelectorAll('.query button,.query input')
        .forEach((el) => (el.disabled = true));
      const { app, period, status, group, operation } = turn;
      plan = { app, appId: ids[app], period, status, group, operation };
      preview('Gemini Nano');
      return;
    }
    if (isCompanyQuestion(text)) {
      const answer = await companyAnswer();
      if (current === epoch) {
        say(answer);
        if (previous) askForDetails(previous);
      }
      return;
    }
    if (/^(안녕|안녕하세요|도움말|뭘 할 수 있어)[?!. ]*$/.test(text)) {
      say(
        '원장, 고객, 공급업체의 건수와 금액을 조회할 수 있어요. “올해 원장 건수”로 시작한 뒤 “월별로 보여줘”라고 해 보세요.',
      );
      return;
    }
    const resolved = previous?.resolve(text);
    const q = resolved || (previous ? text : followUp(text, plan));
    const rule = evidence(q, ref);
    if (rule.kind !== 'candidate') {
      if (previous && !resolved && text.length <= 5 && rule.reason === '인식되지 않은 조건') {
        askForDetails(previous);
        return;
      }
      askForDetails(clarify(q, rule.reason));
      return;
    }
    const values = rule.values;
    const mode = '한국어 규칙';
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
