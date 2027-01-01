function residual(q) {
  return q
    .replace(/[\s?!.,~。…·:]/g, '')
    .replace(
      /(?:19|20)\d{2}(?:[-/]\d{1,2}|\d{2}|년(?:도)?(?:\d{1,2}월)?)|(?:재작년|작년|지난해|전년도?|올해|금년)(?:도)?(?:\d{1,2}월)?|지지난달|지난달|전월|이번달|당월/g,
      '',
    )
    .replace(/총계정원장|원장|g\/l|공급업체|공급사|공급처|매입처|고객사?|매출처|거래처|계정/g, '')
    .replace(/반제되지않은|반제안된|미반제|미결|미수금|미지급금|반제액|반제|완료|상태|처리/g, '')
    .replace(/매월|한달씩|달마다|월단위|월별|개별|각각|별|마다|단위|그룹|분류/g, '')
    .replace(
      /잔액이아닌|총액|합계액|금액|거래액|합산액|합산|합계|총합|항목|건수|거래|전표|금액|건|몇|줄|개수|행|내역|얼마|횟수|개|총|전체|모두|다더|전부|기록/g,
      '',
    )
    .replace(
      /해당기간|기준자료|남아있는|잡힌|궁금합니다|궁금해요?|알려|보여|뽑아|해주세요|해줘|주세요|해요|합니다|드립니다|부탁|표시|자료|현황|조회|추이|집계|나눠|구분해서|구분|합쳐|합치면|정리|묶어|세어|더하면|더해|했어|만들어|결과|아직|있었어|있나요|있어|볼래|로만|으로|에서|입니까|인가요|인지|이었지|이었나요|였나요|이죠|이야|인가|수|씩|은|는|이|가|에|의|을|를|로|만|된|한|해|줘|봐|요|인|야|지|표/g,
      '',
    );
}
// Korean SAP FI plan reviewer. Local only. No calls to SAP and no automatic execution.
const fields = ['app', 'period', 'status', 'group', 'operation'];
function periodOf(q, ref) {
  if (!/^\d{4}-\d\d-\d\d$/.test(ref)) return null;
  const d = new Date(ref + 'T00:00:00Z');
  if (!Number.isFinite(+d) || d.toISOString().slice(0, 10) !== ref) return null;
  const yr = d.getUTCFullYear();
  const terms =
    q.match(
      /(?:19|20)\d{2}(?:[-./]\d{1,2}|년(?:도)?(?:\d{1,2}월)?)|(?:재작년|작년|지난해|전년도?|올해|금년)(?:도)?(?:\d{1,2}월)?|지지난달|지난달|전월|이번달|당월/g,
    ) || [];
  if (terms.length !== 1 || /\d/.test(q.replace(terms[0], ''))) return null;
  const text = terms[0];
  const delta = { 이번달: 0, 당월: 0, 전월: -1, 지난달: -1, 지지난달: -2 }[text];
  if (delta !== undefined)
    return new Date(Date.UTC(yr, d.getUTCMonth() + delta, 1)).toISOString().slice(0, 7);
  const y =
    parseInt(text, 10) ||
    yr - (/^재작년/.test(text) ? 2 : /^(작년|지난해|전년)/.test(text) ? 1 : 0);
  const m = text.match(/(?:[-./]|년(?:도)?|해)(\d{1,2})월?$/);
  if (!m) return String(y);
  if (+m[1] < 1 || +m[1] > 12) return null;
  return y + '-' + m[1].padStart(2, '0');
}
function evidence(question, ref) {
  const stop = (reason) => ({ kind: 'clarify', reason });
  if (typeof question !== 'string' || question.length > 300) return stop('질문 범위');
  const q = question.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  if (
    /삭제|승인|취소|전송|변경|등록|수정|실행|메일|보내|생성|저장|전기해|전표작성|반제처리해|보여준뒤|첨부|발송|출력해줘|업로드|지급해|다운로드|이체|명령/.test(
      q,
    )
  )
    return stop('조회 이외 동작');
  if (
    /매출원장|매출액|매출통계|순위|상위|하위|평균|최대|최소|잔액|비교|대비|증감|이상|이하|초과|미만|제외|빼고|말고|부터|까지|분기|반기|주별|일별|통화|달러|유로|원화|회사코드|법인|지점|특정|국내|해외|기준일|잔고|[가-힣]사만/.test(
      q.replace('잔액이아닌', ''),
    ) ||
    /[a-z]/.test(q.replace(/g\/l/g, ''))
  )
    return stop('별도 필터 또는 계산');
  if (residual(q)) return stop('인식되지 않은 조건');
  const period = periodOf(q, ref);
  if (!period) return stop('기간 확인');
  const app = [
    ['customer', /고객|매출처/],
    ['supplier', /매입처|공급업체|공급처|공급사/],
    ['ledger', /원장/],
  ].filter(([, p]) => p.test(q));
  if (app.length !== 1) return stop('업무 대상 확인');
  const open = /미결|미반제|미수금|미지급금|반제되지않|반제안된/.test(q);
  const cleared = /반제/.test(q.replace(/미반제|반제되지않|반제안된/g, ''));
  if (
    /반제(?!되지않|안된).{0,3}(아니|아닌|안한|않은)|미결.{0,3}(아닌|아니)|미결제|반품|취소분|출고|부가세|영업이익|마진|단가|수량|계정과목|센터|상품별|건별|공급가액|누계|누적|환율|순액|순매출|순이익|최근|평잔|불러와|날짜별|분류별|사업장|국가별|외화|원단위|전년동기|기간별|일자|지난주|이번주|항목만빼|취소|현금흐름/.test(
      q,
    )
  )
    return stop('지원 범위 확인');
  if (open && cleared) return stop('상태 충돌');
  const group = [
    ['month', /월별|매월|월단위|달마다|한달씩/],
    ['account', /계정(별|마다|단위|각각)/],
    ['partner', /(고객사?|매출처|매입처|공급업체|공급사|공급처|거래처)(별|마다|각각|단위)/],
  ].filter(([, p]) => p.test(q));
  if (group.length > 1 || (!group.length && /별|단위|마다|각각/.test(q.replace(/개별/g, ''))))
    return stop('분류 기준 확인');
  if (
    (group[0]?.[0] === 'partner' && app[0][0] === 'ledger') ||
    (group[0]?.[0] === 'account' && app[0][0] !== 'ledger')
  )
    return stop('그룹 지원 확인');
  const count = /건수|항목수|전표수|몇(건|줄|개)|행수|개수|세어/.test(q);
  const amount = /금액|거래액|총액|합계액|합산액|얼마|반제액|미수금|미지급금/.test(q);
  if (count && amount) return stop('금액과 건수 구분');
  if (!count && !amount && !/더해|합산|총합|합계/.test(q)) return stop('집계 방식 확인');
  return {
    kind: 'candidate',
    values: [
      app[0][0],
      period,
      open ? 'open' : cleared ? 'cleared' : 'all',
      group[0]?.[0] ?? 'none',
      count ? 'count' : 'sum',
    ],
  };
}
function review(question, model, ref, stage = 4) {
  const e = evidence(question, ref);
  if (e.kind !== 'candidate') return e;
  if (!Array.isArray(model) || model.length !== 5 || !model.every((x) => typeof x === 'string'))
    return { kind: 'clarify', reason: '모델 응답 없음' };
  const plan = model.slice(),
    changes = [];
  for (const i of [1, 3, 2, 4, 0].slice(0, stage + 1))
    if (plan[i] !== e.values[i]) {
      plan[i] = e.values[i];
      changes.push(fields[i]);
    }
  return { kind: 'preview', plan, changes, requiresConfirmation: true };
}
export { evidence, review };
