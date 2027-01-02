// Each answer produces a new question for the same reviewer, never an executable plan.
const dates =
  /(?:19|20)\d{2}(?:[-./]\d{1,2}|년(?:도)?(?:\d{1,2}월)?)|(?:재작년|작년|지난해|전년도?|올해|금년)(?:도)?(?:\d{1,2}월)?|지지난달|지난달|전월|이번달|당월/g;
const apps = /총계정원장|원장|고객사?|매출처|공급업체|공급사|공급처|매입처/g;
const groups =
  /월별|매월|월단위|달마다|한달씩|(?:계정|거래처|고객사?|매출처|매입처|공급업체|공급사|공급처)(?:별|마다|각각|단위)/g;
const datesList = ['이번 달', '지난달', '올해', '작년'];
const sources = ['원장', '고객', '공급업체'];
const metric = ['건수', '금액 합계'];
const compact = (s) => s.replace(/[\s?!.,。]/g, '');
function prompt(message, choices, resolve) {
  return {
    message,
    choices,
    resolve(answer) {
      const a = compact(answer).replace(/(?:으로|로|이요|요|주세요|보여줘|해주세요)$/, '');
      const picked = choices.find((c) => compact(c) === a);
      return resolve(picked || a);
    },
  };
}
export function clarify(question, reason) {
  const q = question.replace(/[\s?!。]/g, '');
  const periods = q.match(dates) || [];
  const period = periods.length === 1 ? periods[0] : '';
  const replace = (message, choices, base, accept) =>
    prompt(message, choices, (a) => {
      if (!choices.includes(a) && !accept?.test(a)) return null;
      return base + ' ' + a;
    });
  if (reason === '조회 이외 동작')
    return {
      message: '이 패널에서는 조회만 할 수 있어요. 어떤 데이터를 확인할까요?',
      choices: [],
      resolve: () => null,
    };
  if (
    /^(?:매출(?:액|원장|통계)?|매출금액)(?:은요?|는요?|이요?|요|얼마야|얼마예요|알려줘|보여줘)?$/.test(
      q.replace(dates, ''),
    ) &&
    periods.length <= 1
  ) {
    const options = {
      '계정별 원장 금액': '원장 계정별 금액 합계',
      '고객별 거래 금액': '고객별 금액 합계',
    };
    return prompt(
      (period ? period + ' ' : '') +
        '매출을 확인하려면 매출 계정 범위가 필요해요. 아래 금액은 확정 매출액이 아닙니다. 어떤 내역부터 볼까요?',
      Object.keys(options),
      (a) => (Object.hasOwn(options, a) ? period + ' ' + options[a] : null),
    );
  }
  switch (reason) {
    case '기간 확인': {
      const base = q.replace(dates, '');
      if (/\d/.test(base)) break;
      return replace(
        periods.length
          ? '기간이 여러 개예요. 어느 기간을 먼저 볼까요?'
          : '언제 기록된 항목을 볼까요? 연도나 월을 직접 입력하셔도 됩니다.',
        periods.length ? [...new Set(periods)] : datesList,
        base,
        /^(?:19|20)\d{2}년(?:(?:0?[1-9]|1[012])월)?$|^(?:재작년|전월|당월)$/,
      );
    }
    case '업무 대상 확인': {
      const found = q.match(apps) || [];
      return replace(
        found.length ? '대상이 여러 개예요. 어느 항목부터 볼까요?' : '어떤 항목을 조회할까요?',
        sources,
        q.replace(apps, ''),
      );
    }
    case '집계 방식 확인':
    case '금액과 건수 구분':
      return replace(
        '건수와 금액 중 무엇을 집계할까요?',
        metric,
        q.replace(/건수|항목수|전표수|몇건|개수|금액|총액|거래액|얼마|합계/g, ''),
        /^금액$/,
      );
    case '상태 충돌':
      return replace(
        '미결과 반제가 함께 있어요. 어떤 상태를 볼까요?',
        ['미결', '반제', '전체'],
        q.replace(/반제되지않은|반제안된|미반제|미결|반제/g, ''),
      );
    case '분류 기준 확인':
    case '그룹 지원 확인': {
      const base = q.replace(
        groups,
        (g) => g.replace(/(?:별|마다|각각|단위)$/, '').match(apps)?.[0] || '',
      );
      return replace(
        '이 조회에서는 한 가지 기준으로 묶을 수 있어요. 어떻게 정리할까요?',
        ['전체', '월별', q.includes('원장') ? '계정별' : '거래처별'],
        base,
      );
    }
  }
  if (reason === '인식되지 않은 조건') {
    return {
      message:
        '현재 한국어 규칙 모드에서는 SAP 항목 조회만 지원해요. 자연어 대화를 사용하려면 연결 설정에서 Gemini Nano와 양방향 번역 모델을 준비해 주세요.',
      choices: [],
    };
  }
  const examples = sources.map((s) => (period ? period + ' ' : '') + s + ' 건수');
  return prompt(
    '요청하신 조건을 모두 확인하지 못했어요. 아래 예시로 새 조회를 시작하거나 조건을 다시 적어 주세요.',
    examples,
    (a) => (examples.includes(a) ? a : null),
  );
}
