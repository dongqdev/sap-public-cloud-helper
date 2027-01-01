importScripts('analysis.js');
// 메시지 수신기 (Content script <-> Popup 간 통신)
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'OPEN_TAB') {
    chrome.tabs.create({ url: request.url });
    sendResponse({ status: 'ok' });
  } else if (request.action === 'GET_ACTIVE_TAB') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      sendResponse({ tab: tabs[0] });
    });
    return true; // 비동기 응답 처리
  }
});
