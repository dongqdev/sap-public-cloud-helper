// content/content.js - SAP PUBLIC CLOUD HELPER Content Script (Isolated World)

(() => {
  console.log('[SAP PUBLIC CLOUD HELPER] Content Script Loaded.');

  // Match the same launchpad origin as the tenant picker. A numeric ID alone
  // must not expose a registered alias on API hosts or other SAP subdomains.
  function watchTenantEnvironment() {
    const match = location.origin.match(/^https:\/\/my(\d{6})\.s4hana\.cloud\.sap$/);
    if (!match || window !== window.top) return;
    const label = document.createElement('bdi');
    label.id = 'sap-helper-environment';
    let timer;
    let observed;
    const observer = new MutationObserver(update);

    // Insert only the company before SAP's own environment text. Never replace
    // SAP nodes, shell event handlers or user/system information.
    function findEnvironment() {
      const center = document.elementFromPoint(innerWidth / 2, 12);
      for (let bar = center; bar && bar !== document.body; bar = bar.parentElement) {
        const rect = bar.getBoundingClientRect();
        if (rect.height > 40) break;
        if (rect.top > 4 || rect.height < 16 || rect.width < innerWidth * 0.8) continue;
        const walker = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (label.contains(node)) continue;
          if (!/^\s*(Development|Customizing|Test|Production|Quality)\b/i.test(node.data)) continue;
          if (node.parentElement.closest('button,script,style,[hidden]')) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          if (range.getBoundingClientRect().width) return { bar, node };
        }
      }
    }

    function update() {
      const target = findEnvironment();
      observer.disconnect();
      if (!target) {
        label.remove();
        observed = null;
        return;
      }
      const { bar, node } = target;
      observed = bar;
      if (label.nextSibling !== node) node.before(label);
      label.hidden = false;
      const box = label.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node);
      const first = range.getClientRects()[0];
      const wraps = !first || first.top >= box.bottom || first.bottom <= box.top;
      const overflow = bar.scrollWidth > bar.clientWidth || bar.scrollHeight > bar.clientHeight;
      label.hidden = wraps || overflow || bar.getBoundingClientRect().height > 40;
      observer.observe(bar, { childList: true, subtree: true, characterData: true });
    }

    function render(tenants) {
      const tenant = Array.isArray(tenants)
        ? tenants.find((entry) => String(entry?.num) === match[1])
        : null;
      const alias = tenant?.alias?.trim();
      clearInterval(timer);
      observer.disconnect();
      window.removeEventListener('resize', update);
      label.remove();
      if (!alias || alias === 'COMPANY') return;
      label.textContent = alias;
      update();
      window.addEventListener('resize', update);
      // SAP can replace the entire system bar during navigation.
      timer = setInterval(() => {
        if (!observed?.isConnected || !label.isConnected) update();
      }, 1500);
    }

    chrome.storage.sync.get('sap_tenants', ({ sap_tenants }) => render(sap_tenants));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes.sap_tenants) render(changes.sap_tenants.newValue);
    });
  }

  watchTenantEnvironment();

  const overlayRoles = [
    'surface',
    'color-foreground',
    'btn-primary-bg',
    'btn-primary-ink',
    'line-strong',
    'status-good',
    'status-bad',
    'color-accent',
  ];
  let overlayColors = {};
  function paintWidget(node) {
    if (!node) return;
    for (const key of overlayRoles) {
      const value = overlayColors[key];
      if (value && CSS.supports('color', value)) node.style.setProperty('--helper-' + key, value);
      else node.style.removeProperty('--helper-' + key);
    }
  }
  function updateColors(colors) {
    overlayColors = colors || {};
    paintWidget(document.getElementById('sap-helper-toast'));
    paintWidget(document.getElementById('sap-auto-overlay'));
  }
  chrome.storage.local.get('overlayColors').then((data) => updateColors(data.overlayColors));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.overlayColors) updateColors(changes.overlayColors.newValue);
  });

  // Toast Notification
  function showToast(msg) {
    let toast = document.getElementById('sap-helper-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'sap-helper-toast';
      document.body.appendChild(toast);
    }
    paintWidget(toast);
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
    }, 4000);
  }

  // Progress UI Overlay (Widget)
  let overlay = null;
  let logContainer = null;

  function createProgressOverlay() {
    overlay = document.getElementById('sap-auto-overlay');
    if (overlay) overlay.remove();

    overlay = document.createElement('div');
    overlay.id = 'sap-auto-overlay';
    paintWidget(overlay);
    overlay.innerHTML = `
      <div class="auto-card">
        <div class="auto-card-header">
          <span class="auto-card-title">SAP Fiori Automation Widget</span>
          <button id="btnCloseAutoWidget" class="auto-close-btn" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
        <div id="autoLogArea" class="auto-log-area"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    logContainer = overlay.querySelector('#autoLogArea');
    overlay.querySelector('#btnCloseAutoWidget').addEventListener('click', () => {
      overlay.remove();
    });
  }

  function log(msg, type = 'info') {
    if (!logContainer) return;
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;
    const time = new Date().toLocaleTimeString();
    entry.textContent = `[${time}] ${msg}`;
    logContainer.appendChild(entry);
    logContainer.scrollTop = logContainer.scrollHeight;
  }

  // Config Bridge DOM 생성 및 Main World Script 파일 주입
  function injectMainWorldAutomation(config) {
    // 1. Config Bridge DOM 생성
    let bridgeEl = document.getElementById('sap-helper-config-bridge');
    if (bridgeEl) bridgeEl.remove();

    bridgeEl = document.createElement('div');
    bridgeEl.id = 'sap-helper-config-bridge';
    bridgeEl.style.display = 'none';
    bridgeEl.dataset.config = JSON.stringify(config);
    document.body.appendChild(bridgeEl);

    // 2. Main World 스크립트 파일 주입 (CSP 우회 공식 기법)
    let script = document.getElementById('sap-helper-main-script');
    if (script) script.remove();

    script = document.createElement('script');
    script.id = 'sap-helper-main-script';
    script.src = chrome.runtime.getURL('content/mainWorld.js');
    (document.head || document.documentElement).appendChild(script);
  }

  // Main World 통신 브릿지 수신 리스너
  window.addEventListener('sap-automation-event', (event) => {
    const { action, msg, type, toast } = event.detail || {};
    if (action === 'log') {
      log(msg, type);
    } else if (action === 'toast') {
      showToast(toast);
    }
  });

  // 자동화 기동 함수
  function startAutomation(config) {
    createProgressOverlay();
    const labels = config.labels || {};
    overlay
      .querySelector('#btnCloseAutoWidget')
      .setAttribute('aria-label', labels.close || 'Close');
    overlay.querySelector('.auto-card-title').textContent = labels.automation || 'Fiori automation';
    log(labels.started || 'Fiori automation started');
    log(config.mode === 'CATALOG_EXT' ? labels.catalog : labels.role);

    injectMainWorldAutomation(config);
  }

  // Global Expose for Direct Dynamic Execution (e.g. from popup.js scripts)
  window.startSapFioriAutomation = (config) => {
    startAutomation(config);
  };

  // 기본 로드 시점에 Main World Script 주입 (config 없이 스크립트만 주입하여 이벤트 리스너를 미리 등록해둠)
  function injectMainWorldScriptOnly() {
    let script = document.getElementById('sap-helper-main-script');
    if (!script) {
      script = document.createElement('script');
      script.id = 'sap-helper-main-script';
      script.src = chrome.runtime.getURL('content/mainWorld.js');
      (document.head || document.documentElement).appendChild(script);
    }
  }

  // 초기화 시점 주입 실행
  injectMainWorldScriptOnly();

  // Message Listener
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'RUN_FIORI_AUTOMATION') {
      startAutomation(request);
      sendResponse({ started: true });
      return true;
    }
  });
})();
