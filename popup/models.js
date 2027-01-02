import { modelLanguages } from '../ai/inference.js';
const models = [
  ['Gemini Nano', globalThis.LanguageModel, modelLanguages],
  ['한국어 → 영어', globalThis.Translator, { sourceLanguage: 'ko', targetLanguage: 'en' }],
  ['영어 → 한국어', globalThis.Translator, { sourceLanguage: 'en', targetLanguage: 'ko' }],
];
const badge = document.getElementById('aiModel');
const list = document.getElementById('aiModels');
const check = document.getElementById('aiCheck');
export let connected = false;
async function refresh() {
  if (check.disabled) return;
  check.disabled = true;
  list.replaceChildren();
  connected = false;
  let count = 0;
  for (const [name, api, options] of models) {
    const row = document.createElement('div');
    row.className = 'line';
    const title = document.createElement('span');
    title.textContent = name;
    const state = document.createElement('small');
    title.append(state);
    row.append(title);
    list.append(row);
    let status;
    try {
      status = await api?.availability(options);
    } catch {
      status = 'error';
    }
    if (status === 'available') {
      count++;
      state.textContent = '준비됨';
      continue;
    }
    if (!['downloadable', 'downloading'].includes(status)) {
      state.textContent =
        status === 'error'
          ? '확인 실패'
          : api
            ? '사용 불가 · 기기 및 Chrome 설정 확인'
            : '이 Chrome에서 미지원';
      continue;
    }
    state.textContent = status === 'downloading' ? '다운로드 중' : '설치 필요';
    const button = document.createElement('button');
    button.textContent = status === 'downloading' ? '진행률 보기' : '설치 및 연결';
    button.onclick = async () => {
      if (check.disabled) return;
      check.disabled = true;
      list.querySelectorAll('button').forEach((b) => (b.disabled = true));
      state.textContent = '준비 중…';
      try {
        const instance = await api.create({
          ...options,
          monitor(m) {
            m.addEventListener('downloadprogress', (e) => {
              state.textContent = '다운로드 ' + Math.round(e.loaded * 100) + '%';
            });
          },
        });
        instance.destroy();
      } catch {
        state.textContent = '설치 실패 · 저장 공간과 네트워크를 확인하세요.';
        list.querySelectorAll('button').forEach((b) => (b.disabled = false));
        check.disabled = false;
        return;
      }
      check.disabled = false;
      await refresh();
    };
    row.append(button);
  }
  connected = count === models.length;
  badge.textContent = connected
    ? 'Gemini Nano 연결됨'
    : list.querySelector('button')
      ? '한국어 규칙 · 모델 설치 가능'
      : '한국어 규칙 · AI 미연결';
  badge.classList.toggle('online', connected);
  check.disabled = false;
}
check.onclick = refresh;
refresh();
