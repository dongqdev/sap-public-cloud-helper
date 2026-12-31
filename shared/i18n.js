// Use the same message catalog for the browser locale and an explicit UI override.
let messages;
function t(key, ...args) {
  if (!messages) return chrome.i18n.getMessage(key, args);
  return messages[key].message.replace(/\$arg(\d)\$/g, (_, n) => args[n - 1]);
}

async function loadLanguage() {
  const { language } = await chrome.storage.local.get('language');
  if (language && /^[a-z]{2,3}(?:_[A-Z0-9]{2,3})?$/.test(language)) {
    const response = await fetch(chrome.runtime.getURL('_locales/' + language + '/messages.json'));
    if (response.ok) messages = await response.json();
  } else {
    messages = undefined;
  }
  return language;
}

async function translatePage() {
  const language = await loadLanguage();
  document.documentElement.lang = language?.replace('_', '-') || chrome.i18n.getUILanguage();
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
  document.getElementById('themeToggleBtn').dispatchEvent(new Event('translate'));
  document.documentElement.dir = /^(ar|he|fa)(-|$)/.test(document.documentElement.lang)
    ? 'rtl'
    : 'ltr';
  return language || '';
}
