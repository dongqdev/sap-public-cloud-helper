let messages;
let fallbackMessages;
let useBrowserLanguage = true;

function t(key, ...args) {
  if (useBrowserLanguage) {
    const native = chrome.i18n.getMessage(key, args);
    if (native) return native;
  }
  const template = messages?.[key]?.message || fallbackMessages?.[key]?.message;
  if (template) return template.replace(/\$arg(\d)\$/g, (_, n) => args[n - 1]);
  return chrome.i18n.getMessage(key, args) || key;
}

function browserLocale() {
  const locale = chrome.i18n.getUILanguage().replaceAll('-', '_');
  const base = locale.split('_')[0];
  if (base === 'zh') return /TW|HK|MO|Hant/i.test(locale) ? 'zh_TW' : 'zh_CN';
  if (base === 'pt') return locale === 'pt_PT' ? 'pt_PT' : 'pt_BR';
  if (['en_GB', 'en_AU', 'es_419'].includes(locale)) return locale;
  return base;
}

async function readLocale(locale) {
  if (!/^[a-z]{2,3}(?:_[A-Z0-9]{2,3})?$/.test(locale)) return;
  try {
    const url = chrome.runtime.getURL('_locales/' + locale + '/messages.json');
    const response = await fetch(url);
    if (response.ok) return await response.json();
  } catch {
    // Chrome may still have native messages available during an extension update.
  }
}

async function loadLanguage() {
  const { language } = await chrome.storage.local.get('language');
  useBrowserLanguage = !language;
  fallbackMessages ||= await readLocale('en');
  const locale = language || browserLocale();
  messages = locale === 'en' ? fallbackMessages : (await readLocale(locale)) || fallbackMessages;
  return language;
}

async function translatePage() {
  const language = await loadLanguage();
  document.documentElement.lang =
    language?.replace('_', '-') ||
    chrome.i18n.getMessage('@@ui_locale').replace('_', '-') ||
    chrome.i18n.getUILanguage();
  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-title]')) {
    node.title = t(node.dataset.i18nTitle);
    node.setAttribute('aria-label', node.title);
  }
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    node.placeholder = t(node.dataset.i18nPlaceholder);
    node.setAttribute('aria-label', node.placeholder);
  }
  document.getElementById('themeToggleBtn')?.dispatchEvent(new Event('translate'));
  document.documentElement.dir = /^(ar|he|fa)(-|$)/.test(document.documentElement.lang)
    ? 'rtl'
    : 'ltr';
  return language || '';
}
