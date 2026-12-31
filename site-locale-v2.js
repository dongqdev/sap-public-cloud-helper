(async () => {
  const picker = document.querySelector('#language');
  const tabs = [...document.querySelectorAll('button[data-id]')];
  const preview = document.querySelector('#screen');
  const el = (selector) => document.querySelector(selector);
  let active = 0;
  let lang = 'ko';
  let copy;
  function display(index) {
    active = index;
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    const images = { ko: 'blue', ja: 'ja', zh_CN: 'zh_CN', zh_TW: 'zh_TW' };
    const screenLang = images[lang] || 'en';
    preview.src = 'images/haku-' + screenLang + '-' + tabs[index].dataset.id + '.png';
    preview.alt = tabs[index].textContent;
    el('#hint').textContent = copy ? copy.tips[index] : preview.alt;
  }
  tabs.forEach((b, i) => b.addEventListener('click', () => display(i)));
  const data = await fetch('images/locales-v2.json').then((r) => r.json()).catch(() => null);
  if (!data) return;
  const tag = (id) => id.replace('_', '-');
  const keys = Object.keys(data);
  const match = (raw) => {
    const code = raw.replace('_', '-').toLowerCase();
    const base = code.split('-')[0];
    if (base === 'zh') return /-(hant|tw|hk|mo)\b/.test(code) ? 'zh_TW' : 'zh_CN';
    if (base === 'pt') return code === 'pt-pt' ? 'pt_PT' : 'pt_BR';
    if (base === 'nb' || base === 'nn') return 'no';
    return keys.find((id) => tag(id).toLowerCase() === code) || keys.find((id) => id === base);
  };
  const automatic = new Option('Auto', 'auto');
  picker.add(automatic);
  for (const key of keys) {
    const locale = tag(key);
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(locale);
    picker.add(new Option(name, key));
  }
  function render(key) {
    lang = key;
    picker.value = followBrowser ? 'auto' : key;
    copy = data[key];
    automatic.textContent = copy.auto + ' · ' + picker.querySelector('option[value="' + key + '"]').textContent;
    document.documentElement.lang = tag(key);
    document.documentElement.dir = ['ar', 'fa', 'he'].includes(key) ? 'rtl' : 'ltr';
    document.title = 'HAKU Extension | ' + copy.title.replace('\n', ' ');
    el('meta[name="description"]').content = copy.description;
    el('h1').textContent = copy.title;
    el('section > p').textContent = copy.description;
    el('.cta').textContent = key === 'ko' ? 'Chrome 웹 스토어에서 설치 ↗' : 'Chrome Web Store ↗';
    picker.setAttribute('aria-label', copy.language);
    el('section nav:last-of-type').setAttribute('aria-label', 'HAKU Extension');
    el('footer').firstChild.textContent = 'HAKU Extension · dongqdev';
    el('footer a').textContent = copy.privacy + (key === 'ko' ? '' : ' (한국어)');
    tabs.forEach((b, i) => (b.textContent = copy.labels[i]));
    display(active);
  }
  let saved;
  try { saved = localStorage.getItem('hakuSiteLanguage'); } catch {}
  const url = new URL(location.href);
  const requested = match(url.searchParams.get('lang') || '');
  const preferred = requested || (keys.includes(saved) ? saved : null);
  const browserLanguage = () => navigator.languages.map(match).find(Boolean) || 'en';
  let followBrowser = !preferred;
  render(preferred || browserLanguage());
  picker.hidden = false;
  window.addEventListener('languagechange', () => {
    if (followBrowser) render(browserLanguage());
  });
  picker.onchange = () => {
    followBrowser = picker.value === 'auto';
    render(followBrowser ? browserLanguage() : picker.value);
    try {
      if (followBrowser) localStorage.removeItem('hakuSiteLanguage');
      else localStorage.setItem('hakuSiteLanguage', lang);
    } catch {}
    if (followBrowser) url.searchParams.delete('lang');
    else url.searchParams.set('lang', tag(lang));
    history.replaceState(null, '', url);
  };
})();
