// content/content.js - HAKU Extension Content Script (Isolated World)

(() => {
  console.log('[HAKU Extension] Content Script Loaded.');

  // Match the same launchpad origin as the tenant picker. A numeric ID alone
  // must not expose a registered alias on API hosts or other SAP subdomains.
  function watchTenantEnvironment() {
    const match = location.origin.match(/^https:\/\/my(\d{6})\.s4hana\.cloud\.sap$/);
    if (!match || window !== window.top) return;
    const icon = document.createElement('link');
    const colors = new Map([
      ['DEV', '#087941'],
      ['CUST', '#1262ce'],
      ['TEST', '#b35800'],
      ['PROD', '#cf2536'],
    ]);
    // Keep the site's icons intact. UI5 may replace them after navigation.
    // A second installation can also claim the last favicon. Never compete
    // indefinitely with it (including older builds without a marker).
    let lastRestore = -Infinity;
    const iconObserver = new MutationObserver(() => {
      const icons = document.head.querySelectorAll('link[rel~="icon" i]');
      if (icons[icons.length - 1] === icon) return;
      const now = performance.now();
      if (now - lastRestore < 1000) return;
      lastRestore = now;
      document.head.append(icon);
    });

    function updateIcon(env) {
      iconObserver.disconnect();
      const restoring = icon.isConnected && !colors.has(env);
      icon.remove();
      // Chromium can retain the previous favicon after removing a link alone.
      if (restoring && document.head) {
        const original = document.head.querySelectorAll('link[rel~="icon" i]');
        if (original.length) document.head.append(original[original.length - 1]);
      }
      if (!colors.has(env) || !document.head) return;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = colors.get(env);
      ctx.beginPath();
      // Center a 1.6:1 trapezoid in the square tab icon.
      ctx.moveTo(0, 6);
      ctx.lineTo(32, 6);
      ctx.lineTo(16, 26);
      ctx.lineTo(0, 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(env[0], 11, 23);
      icon.rel = 'icon';
      icon.type = 'image/png';
      icon.href = canvas.toDataURL();
      document.head.append(icon);
      iconObserver.observe(document.head, {
        childList: true,
        attributes: true,
        attributeFilter: ['rel', 'href'],
        subtree: true,
      });
    }

    const label = document.createElement('bdi');
    label.id = 'sap-helper-environment';
    let timer;
    let observed;
    const observer = new MutationObserver(update);

    // Inspect the top strip only. UI5 may split the system/client across spans
    // or place the whole status line inside an interactive control.
    function findSystem() {
      const seen = new Set();
      for (const fraction of [0.5, 0.25, 0.75, 0.1, 0.9]) {
        const x = innerWidth * fraction;
        let hit = document.elementFromPoint(x, 14);
        while (hit?.shadowRoot) {
          const inner = hit.shadowRoot.elementFromPoint(x, 14);
          if (!inner || inner === hit) break;
          hit = inner;
        }
        for (let bar = hit; bar && bar !== document.body; bar = bar.parentElement) {
          if (seen.has(bar)) break;
          seen.add(bar);
          const rect = bar.getBoundingClientRect();
          if (rect.height > 64 || rect.top > 28) break;
          if (!rect.height || bar === label || !bar.textContent.includes('/')) continue;
          const walker = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT);
          let text = '';
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (label.contains(node) || node.parentElement.closest('script,style,[hidden]'))
              continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            if (!range.getBoundingClientRect().width) continue;
            const start = text.length;
            text += node.data;
            const id = /[A-Z][A-Z0-9]{2}\s*\/\s*\d{3}(?!\d)/.exec(text);
            if (id) return { bar, node, offset: id.index + id[0].length - start };
          }
        }
      }
    }

    function update() {
      observer.disconnect();
      // Prefer an existing environment badge from another installed copy.
      const existing = document.getElementById(label.id);
      if (existing && existing !== label) {
        label.remove();
        observed = null;
        return;
      }
      const target = findSystem();
      if (!target) {
        label.remove();
        observed = null;
        return;
      }
      const { bar, node, offset } = target;
      observed = bar;
      if (offset < node.length) node.splitText(offset);
      if (node.nextSibling !== label) node.after(label);
      observer.observe(bar, { childList: true, subtree: true, characterData: true });
    }

    function render(tenants) {
      const tenant = Array.isArray(tenants)
        ? tenants.find((entry) => String(entry?.num) === match[1])
        : null;
      updateIcon(tenant?.env);
      const alias = tenant?.alias?.trim();
      clearInterval(timer);
      observer.disconnect();
      window.removeEventListener('resize', update);
      label.remove();
      if (!alias || alias === 'COMPANY') return;
      label.textContent = '\u00a0(' + alias + ')';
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
