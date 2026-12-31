// content/content.js - SAP PUBLIC CLOUD HELPER Content Script (Isolated World)

(() => {
  console.log('[SAP PUBLIC CLOUD HELPER] Content Script Loaded.');

  // Match the same launchpad origin as the tenant picker. A numeric ID alone
  // must not expose a registered alias on API hosts or other SAP subdomains.
  function watchTenantEnvironment() {
    const match = location.origin.match(/^https:\/\/my(\d{6})\.s4hana\.cloud\.sap$/);
    if (!match || window !== window.top) return;
    const id = 'sap-helper-environment';
    const number = match[1];
    let strip = document.getElementById(id);

    // The label sits over the shell without changing SAP's layout. Move it out
    // of the way when the user reaches for a top-row control.
    function onPointerMove(event) {
      strip.toggleAttribute('data-compact', event.clientY < 24);
    }

    function render(tenants) {
      const tenant = Array.isArray(tenants)
        ? tenants.find((entry) => String(entry?.num) === number)
        : null;
      if (!tenant || !['DEV', 'CUST', 'TEST', 'PROD'].includes(tenant.env)) {
        document.removeEventListener('pointermove', onPointerMove, true);
        strip?.remove();
        strip = null;
        return;
      }

      if (!strip) {
        strip = document.createElement('div');
        strip.id = id;
        strip.setAttribute('role', 'status');
        strip.setAttribute('aria-atomic', 'true');
        document.body.append(strip);
      }
      const company = document.createElement('bdi');
      company.textContent = tenant.alias?.trim() || 'COMPANY';
      strip.dataset.env = tenant.env;
      strip.replaceChildren(tenant.env + ' · ', company, ' / my' + number);
      document.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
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
