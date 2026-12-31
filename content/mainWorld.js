// content/mainWorld.js - HAKU Extension Main World Script (SAP UI5 Control API & CSP bypass)

(() => {
  console.log('[HAKU Extension] Main World Script Injected & Executed.');

  function message(key, ...args) {
    const template = labels[key] || key;
    return template.replace(/\$arg(\d+)\$/g, (_, n) => args[n - 1]);
  }

  let labels = {};
  class FioriUi5AutomationEngine {
    constructor(cfg) {
      this.config = cfg;
    }

    log(msg, type = 'info') {
      window.dispatchEvent(
        new CustomEvent('sap-automation-event', {
          detail: { action: 'log', msg, type },
        }),
      );
    }

    toast(msg) {
      window.dispatchEvent(
        new CustomEvent('sap-automation-event', {
          detail: { action: 'toast', toast: msg },
        }),
      );
    }

    async delay(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    // SAP UI5 글로벌 BusyIndicator, 특정 중요 컴포넌트 Busy, OData 모델 Pending Requests를 종합 체크하여 대기 (Registry 루프 제거로 CPU 오버헤드 박멸)
    async waitForUi5(timeout = 8000) {
      const startTime = Date.now();
      await this.delay(100); // 변경 정보 인지 및 Busy 상태 진입 대기를 위한 미세 지연

      while (Date.now() - startTime < timeout) {
        let isBusy = false;

        // 1. 글로벌 BusyIndicator 확인
        if (typeof sap !== 'undefined' && sap.ui && sap.ui.core && sap.ui.core.BusyIndicator) {
          if (
            typeof sap.ui.core.BusyIndicator.isBusy === 'function' &&
            sap.ui.core.BusyIndicator.isBusy()
          ) {
            isBusy = true;
          }
        }

        // 2. 최상위 Fiori App 컨테이너 및 다이얼로그 Busy 여부만 타깃 검사 (순회 루프 없음)
        if (!isBusy && typeof sap !== 'undefined' && sap.ui && sap.ui.getCore) {
          const core = sap.ui.getCore();
          if (core) {
            // 다이얼로그 Busy 체크
            if (sap.m && sap.m.InstanceManager) {
              const dialogs = sap.m.InstanceManager.getOpenDialogs() || [];
              for (const dlg of dialogs) {
                if (dlg && typeof dlg.getBusy === 'function' && dlg.getBusy()) {
                  isBusy = true;
                  break;
                }
              }
            }

            // 최상위 컨테이너 Busy 체크
            if (!isBusy) {
              const appContainer = document.querySelector(
                '.sapUShellShell, .sapMApp, .sapUComponentContainer',
              );
              if (appContainer && appContainer.id) {
                const oAppCtrl = core.byId(appContainer.id);
                if (oAppCtrl && typeof oAppCtrl.getBusy === 'function' && oAppCtrl.getBusy()) {
                  isBusy = true;
                }
              }
            }
          }
        }

        // 3. OData Model의 Pending Request(백엔드 Draft 통신 중) 체크
        if (!isBusy && typeof sap !== 'undefined' && sap.ui && sap.ui.getCore) {
          const core = sap.ui.getCore();
          if (core) {
            const models =
              core.getComponent && core.getComponent() && core.getComponent().getModels
                ? core.getComponent().getModels()
                : core.mModels || {};

            for (const name in models) {
              const model = models[name];
              if (
                model &&
                typeof model.hasPendingRequests === 'function' &&
                model.hasPendingRequests()
              ) {
                isBusy = true;
                break;
              }
            }
          }
        }

        // 아무런 Busy 상태도 발견되지 않으면 즉시 완료 처리로 탈출
        if (!isBusy) {
          return true;
        }

        await this.delay(100);
      }
      return false;
    }

    // UI5 컨트롤 탐색 (DOM 쿼리 브릿지를 결합하여 루프 순회를 100% 제거)
    findControl(partialId) {
      if (typeof sap === 'undefined' || !sap.ui || !sap.ui.getCore) return null;
      const core = sap.ui.getCore();

      // 1. 정확한 ID로 우선 검색
      let oCtrl = core.byId(partialId);
      if (oCtrl) return oCtrl;

      // 2. DOM Selector Bridge: 브라우저 고속 CSS 쿼리로 해당 부분 ID를 가진 DOM을 얻고, ID 추출하여 1회에 획득
      const selector = `[id$="--${partialId}"], [id$="-${partialId}"], [id*="${partialId}"]`;
      const el = document.querySelector(selector);
      if (el && el.id) {
        oCtrl = core.byId(el.id);
        if (oCtrl) {
          return oCtrl;
        }
      }

      // 3. Fallback: 레지스트리 순회 (DOM에 아직 그려지지 않았을 경우 작동)
      const registry = (sap.ui.core.Element && sap.ui.core.Element.registry) || core.mElements;
      if (registry) {
        const allItems = registry.all ? registry.all() : registry;
        const keys = Object.keys(allItems);
        for (const key of keys) {
          if (key.indexOf(partialId) !== -1) {
            const ctrl = registry.get ? registry.get(key) : registry[key];
            if (ctrl) {
              return ctrl;
            }
          }
        }
      }
      return null;
    }

    // 가시성 및 활성화 상태 검사를 포함한 컨트롤 획득 대기 (폴링 100ms로 속도 최적화)
    // requireEnabled=false로 호출하면 getEnabled() 상태와 무관하게 존재 여부만으로 반환 (프로그램적 API 호출은 disabled 상태에서도 동작하기 때문)
    async waitForControl(partialId, timeout = 12000, requireEnabled = true) {
      const startTime = Date.now();
      while (Date.now() - startTime < timeout) {
        const oCtrl = this.findControl(partialId);
        if (oCtrl) {
          const isEnabled = typeof oCtrl.getEnabled === 'function' ? oCtrl.getEnabled() : true;
          if (!requireEnabled || isEnabled) {
            return oCtrl;
          }
        }
        await this.delay(100);
      }
      return null;
    }

    // SAP UI5 IconTabBar용 탭 전환 및 재시도 헬퍼 함수
    async switchTab(tabCtrl, tabName = labels.tab, retries = 3) {
      if (!tabCtrl) return false;
      const parentBar = tabCtrl.getParent ? tabCtrl.getParent() : null;
      if (!parentBar || typeof parentBar.setSelectedKey !== 'function') {
        if (typeof tabCtrl.fireSelect === 'function') {
          tabCtrl.fireSelect();
          return true;
        }
        return false;
      }

      const key = tabCtrl.getKey ? tabCtrl.getKey() : '';

      for (let i = 1; i <= retries; i++) {
        try {
          this.log(message('step1', tabName, i, retries));

          parentBar.setSelectedKey(key);
          parentBar.fireSelect({
            selectedItem: tabCtrl,
            selectedKey: key,
          });

          await this.waitForUi5();
          await this.delay(150);

          if (parentBar.getSelectedKey() === key) {
            this.log(message('step2', tabName), 'success');
            return true;
          }
        } catch (e) {
          this.log(message('step3', e.message), 'warning');
        }
        await this.delay(800);
      }

      throw new Error(message('step4', tabName));
    }

    // 현재 선택된 항목의 텍스트가 '무제한'인지 확인하는 헬퍼 함수
    isUnrestrictedSelected(selectCtrl) {
      const selected =
        typeof selectCtrl.getSelectedItem === 'function' ? selectCtrl.getSelectedItem() : null;
      const text =
        (selected && typeof selected.getText === 'function' ? selected.getText() : '') || '';
      const upperText = text.toUpperCase();
      return (
        /무제한|無制限|无限制|無限制/.test(text) ||
        upperText.includes('UNRESTRICTED') ||
        upperText.includes('UNLIMITED')
      );
    }

    // 셀렉트박스 권한 항목을 지능적으로 무제한으로 매핑 및 대기하는 헬퍼 함수
    // 비즈니스 카탈로그 등록 직후에는 값이 설정되어도 UI5 바인딩이 되돌리는 경우가 있어, 실제 반영을 확인할 때까지 최대 5회 재시도
    async setSelectToUnrestricted(selectCtrl, fieldName = labels.write, maxAttempts = 5) {
      if (!selectCtrl) return;

      this.log(message('step5', fieldName));

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        // 셀렉트 박스가 활성화된 직후에도 items(Value Help) 목록은 비동기로 늦게 채워질 수 있어 최대 3초간 폴링 대기
        let items = [];
        const itemsWaitStart = Date.now();
        while (Date.now() - itemsWaitStart < 3000) {
          items = typeof selectCtrl.getItems === 'function' ? selectCtrl.getItems() : [];
          if (items.length > 0) break;
          await this.delay(150);
        }

        // 1) 항목의 실제 표시 텍스트로 '무제한' 항목을 탐색 (Key 값은 화면마다 달라질 수 있어 신뢰 불가)
        const unrestrictedItem = items.find((item) => {
          const text = (typeof item.getText === 'function' ? item.getText() : '') || '';
          const upperText = text.toUpperCase();
          return (
            /무제한|無制限|无限制|無限制/.test(text) ||
            upperText.includes('UNRESTRICTED') ||
            upperText.includes('UNLIMITED')
          );
        });

        if (unrestrictedItem && typeof selectCtrl.setSelectedItem === 'function') {
          this.log(
            message(
              'step6',
              attempt,
              maxAttempts,
              typeof unrestrictedItem.getKey === 'function' ? unrestrictedItem.getKey() : '?',
            ),
          );
          selectCtrl.setSelectedItem(unrestrictedItem);
          if (
            typeof selectCtrl.setSelectedKey === 'function' &&
            typeof unrestrictedItem.getKey === 'function'
          ) {
            selectCtrl.setSelectedKey(unrestrictedItem.getKey());
          }
          selectCtrl.fireChange({ selectedItem: unrestrictedItem });
        } else if (items.length > 0 && typeof selectCtrl.setSelectedItem === 'function') {
          // 2) Fallback: 텍스트 매칭 실패 시에만 첫 번째 항목으로 대체 (기존 값과 동일할 수 있어 최후의 수단)
          this.log(message('step7', attempt, maxAttempts), 'warning');
          selectCtrl.setSelectedItem(items[0]);
          selectCtrl.fireChange({ selectedItem: items[0] });
        } else {
          this.log(message('step8', attempt, maxAttempts, fieldName), 'warning');
        }

        await this.waitForUi5();
        await this.delay(200);

        if (this.isUnrestrictedSelected(selectCtrl)) {
          this.log(message('step9', fieldName, attempt, maxAttempts), 'success');
          return;
        }

        if (attempt < maxAttempts) {
          this.log(message('step10', fieldName), 'warning');
          await this.delay(400);
        }
      }

      this.log(message('step11', fieldName, maxAttempts), 'warning');
    }

    async start() {
      try {
        if (this.config.mode === 'CATALOG_EXT') {
          await this.processCatalogExtension();
          this.log(message('step12'), 'success');
          this.toast(message('step13'));
        } else {
          if (this.config.role_id) {
            await this.processBusinessRole();
          }
          this.log(message('step14'), 'success');
          this.toast(message('step15'));
        }
      } catch (err) {
        this.log(message('step16', err.message), 'error');
        console.error('[HAKU Extension Automation Error]', err);
      }
    }

    // --- 사용자 정의 카탈로그 확장 (Custom Catalog Extension) 자동화 ---
    async processCatalogExtension() {
      const rawId = this.config.iam_id || '';
      if (!rawId) {
        throw new Error(message('step17'));
      }

      let iamId = rawId.trim().toUpperCase();
      if (!iamId.startsWith('YY1_')) {
        iamId = 'YY1_' + iamId;
      }
      if (!iamId.endsWith('_UI5R')) {
        iamId = iamId + '_UI5R';
      }

      this.log(message('step18', iamId));

      // 1. 화면 해시 이동
      const targetHash = `#CustomCatalogExtension-maintain&/aps_iam_app_bcat_ddl/${iamId}`;
      if (
        !window.location.hash.includes(
          `CustomCatalogExtension-maintain&/aps_iam_app_bcat_ddl/${iamId}`,
        )
      ) {
        this.log(message('step19'));
        window.location.hash = targetHash;
        await this.delay(1000);
      }
      await this.waitForUi5();

      // 2. 화면 로드 대기 검증 (Title 컨트롤 유무로 판별)
      this.log(message('step20'));
      const titleCtrl = await this.waitForControl('details--businesscatalogtitle', 10000);
      if (!titleCtrl) {
        const errorCtrl = this.findControl('objectNotFound--page-text');
        if (errorCtrl && typeof errorCtrl.getText === 'function') {
          throw new Error(message('step21', errorCtrl.getText()));
        }
        throw new Error(message('step22'));
      }
      this.log(message('step23'), 'success');

      // 3. '추가' 버튼 클릭
      const addBtn = await this.waitForControl('details--buttonAddCatalogRole');
      if (!addBtn) {
        throw new Error(message('step24'));
      }
      this.log(message('step25'));
      addBtn.firePress();
      await this.waitForUi5();
      await this.delay(200);

      // 4. 역할 선택 다이얼로그에서 역할 검색 및 다중 체크 진행
      const rolesInput = this.config.catalog_roles || '';
      const targetRoles = rolesInput
        ? rolesInput
            .split(',')
            .map((r) => r.trim())
            .filter(Boolean)
        : ['SAP_CORE_BC_EXT_CBO', 'SAP_CORE_BC_EXT_UI'];

      for (const roleId of targetRoles) {
        this.log(message('step26', roleId));
        const searchField = await this.waitForControl('selectCatalogRolesDialog-searchField');
        if (!searchField) {
          throw new Error(message('step27'));
        }

        searchField.setValue(roleId);
        searchField.fireSearch({ query: roleId });
        await this.waitForUi5();
        await this.delay(300);

        // 테이블 아이템을 뒤져 100% 텍스트 일치 행 선택
        const table = this.findControl('selectCatalogRolesDialog-table');
        if (!table) {
          this.log(message('step28'), 'error');
          continue;
        }

        const items = table.getItems ? table.getItems() : [];
        let checked = false;

        for (const item of items) {
          const cells = item.getCells ? item.getCells() : [];
          let isExactMatch = false;

          for (const cell of cells) {
            if (typeof cell.getText === 'function' && cell.getText().trim() === roleId) {
              isExactMatch = true;
              break;
            }
            if (typeof cell.getTitle === 'function' && cell.getTitle().trim() === roleId) {
              isExactMatch = true;
              break;
            }
          }

          if (isExactMatch) {
            const isSelected = item.getSelected ? item.getSelected() : false;
            if (!isSelected) {
              this.log(message('step29', roleId));
              table.setSelectedItem(item, true);
              table.fireSelectionChange({ listItem: item, selected: true, listItems: [item] });
              await this.delay(100);
            } else {
              this.log(message('step30', roleId));
            }
            checked = true;
            break;
          }
        }

        if (!checked) {
          this.log(message('step31', roleId), 'error');
        }
      }

      // 최종 "확인" 버튼 클릭하여 다이얼로그 설정 반영
      const okBtn = await this.waitForControl('selectCatalogRolesDialog-ok');
      if (okBtn) {
        this.log(message('step32'));
        okBtn.firePress();
        await this.waitForUi5();
        await this.delay(300);
      } else {
        throw new Error(message('step33'));
      }

      // 5. 최종 '게시 (Publish)' 진행
      // 메인 테이블의 '모두 선택' 체크박스 클릭
      const detailsTable = this.findControl('details--businesscatalogTable');
      if (detailsTable) {
        this.log(message('step34'));
        if (typeof detailsTable.selectAll === 'function') {
          detailsTable.selectAll();
          detailsTable.fireSelectionChange({ selectAll: true });
        } else {
          const items = detailsTable.getItems ? detailsTable.getItems() : [];
          items.forEach((item) => {
            if (typeof item.setSelected === 'function') item.setSelected(true);
          });
          detailsTable.fireSelectionChange({ listItems: items });
        }
        await this.delay(100);
      } else {
        this.log(message('step35'), 'error');
      }

      // '게시' 버튼 활성화 대기 및 클릭
      const publishBtn = await this.waitForControl('buttonActiveCatalogRol');
      if (publishBtn) {
        this.log(message('step36'));
        publishBtn.firePress();
        await this.waitForUi5();
        await this.delay(300);

        // 게시 확인 MessageBox (Dialog) 동적 감지
        let confirmPublishBtn = null;
        const searchMboxStartTime = Date.now();
        while (Date.now() - searchMboxStartTime < 4000) {
          const dialogs = sap.m.InstanceManager.getOpenDialogs();
          for (const dlg of dialogs) {
            const btns = dlg.getButtons ? dlg.getButtons() : [];
            for (const btn of btns) {
              const hasGetText = btn.getText && typeof btn.getText === 'function';
              const txt = hasGetText ? (btn.getText() || '').toUpperCase() : '';
              if (
                /확인|確認|确认|確定|确定/.test(txt) ||
                txt.includes('OK') ||
                txt.includes('YES') ||
                /예|はい|^是$/.test(txt)
              ) {
                confirmPublishBtn = btn;
                break;
              }
            }
            if (confirmPublishBtn) break;
          }
          if (confirmPublishBtn) break;
          await this.delay(50);
        }

        if (confirmPublishBtn) {
          this.log(message('step37'));
          confirmPublishBtn.firePress();
          await this.waitForUi5();
          await this.delay(500);
        }

        // 최종 새로 고침 버튼 클릭
        const refreshBtn = this.findControl('buttonDetailsRefresh');
        if (refreshBtn) {
          this.log(message('step38'));
          refreshBtn.firePress();
          await this.waitForUi5();
          await this.delay(200);
        }
        this.log(message('step39'), 'success');
      } else {
        this.log(message('step40'), 'error');
      }
    }

    // --- 비즈니스 역할 유지보수 (Maintain Business Roles) 자동화 ---
    async processBusinessRole() {
      const roleId = this.config.role_id;
      const roleTitle = this.config.role_desc || roleId;
      const catalogId = this.config.catalog_id;

      this.log(message('step41', roleId));

      // 현재 사용자가 직접 역할을 클릭해 들어가서 '편집' 버튼까지 누른 상세 편집 화면인지 판정
      const isAlreadyInDetails =
        window.location.hash.includes('maintainNew') &&
        !this.findControl('btnFooterMainAction') &&
        this.findControl('iconTabFilter.BusinessCatalog');

      if (isAlreadyInDetails) {
        this.log(message('step42'));
        this.log(message('step43'));
      } else {
        // 1. 화면 해시 이동
        const targetHash = '#BusinessUserRole-maintainNew';
        if (!window.location.hash.includes('BusinessUserRole-maintainNew')) {
          this.log(message('step44'));
          window.location.hash = targetHash;
          await this.delay(1000);
        }
        await this.waitForUi5();

        // 2. '신규' 버튼 탐색 및 클릭
        this.log(message('step45'));
        const createBtn = await this.waitForControl('btnFooterMainAction');
        if (!createBtn) {
          throw new Error(message('step46'));
        }

        this.log(message('step47'));
        createBtn.firePress();
        await this.waitForUi5();
        await this.delay(300);

        // 다이얼로그 로드 및 필드 감지
        const roleIdInput = await this.waitForControl('RoleIdInput');
        const roleDescInput = await this.waitForControl('RoleDescInput');

        if (roleIdInput && roleDescInput) {
          this.log(message('step48', roleId));
          roleIdInput.setValue(roleId);
          roleIdInput.fireChange({ value: roleId, newValue: roleId });

          this.log(message('step49', roleTitle));
          roleDescInput.setValue(roleTitle);
          roleDescInput.fireChange({ value: roleTitle, newValue: roleTitle });

          await this.delay(100);

          // 비동기 OData Validation 및 중복 검사 대기 (최대 2초 폴링)
          let isDuplicate = false;
          const checkStartTime = Date.now();
          while (Date.now() - checkStartTime < 2000) {
            if (roleIdInput.getValueState && roleIdInput.getValueState() === 'Error') {
              isDuplicate = true;
              break;
            }
            await this.delay(100);
          }

          if (isDuplicate) {
            this.log(message('step50'), 'error');
            const cancelBtn = this.findControl('newBusinessRoleDialogCancelBtn');
            if (cancelBtn) {
              this.log(message('step51'));
              cancelBtn.firePress();
              await this.waitForUi5();
              await this.delay(100);
            }

            // 메인 화면 검색창에 역할 ID 입력 및 검색 실행
            this.log(message('step52', roleId));
            const filterSearchInput = this.findControl('FilterBar-btnBasicSearch');
            if (filterSearchInput) {
              filterSearchInput.setValue(roleId);
              if (typeof filterSearchInput.fireSearch === 'function') {
                filterSearchInput.fireSearch({ query: roleId });
              } else if (typeof filterSearchInput.fireChange === 'function') {
                filterSearchInput.fireChange({ value: roleId, newValue: roleId });
              }

              const goBtn = this.findControl('FilterBar-btnGo');
              if (goBtn) {
                this.log(message('step53'));
                goBtn.firePress();
                await this.waitForUi5();
                await this.delay(500);
              }
            }
            return; // 자동화 조기 종료
          }

          // '생성' 버튼 클릭
          const dialogCreateBtn = await this.waitForControl('newBusinessRoleDialogCreateBtn');
          if (dialogCreateBtn) {
            this.log(message('step54'));
            dialogCreateBtn.firePress();
            await this.waitForUi5();

            // 상세화면 로드 대기 (아이콘 탭 필터 감지)
            this.log(message('step55'));
            await this.waitForControl('iconTabFilter.BusinessCatalog', 10000);
            await this.waitForUi5();
            await this.delay(200);
          }
        }
      }

      // 상세화면 로드 후 '편집' 모드가 활성화되어 있지 않고 '편집' 버튼이 노출되어 있다면 클릭
      const editBtn = this.findControl('button.BusinessRolePageEditRole-button');
      if (editBtn) {
        const isEnabled = typeof editBtn.getEnabled === 'function' ? editBtn.getEnabled() : true;
        const isVisible = typeof editBtn.getVisible === 'function' ? editBtn.getVisible() : true;
        if (isVisible && isEnabled) {
          this.log(message('step56'));
          editBtn.firePress();
          await this.waitForUi5();
          await this.delay(500);
        }
      }

      // 3. Business Catalog 탭으로 이동 및 카탈로그 추가
      if (catalogId) {
        const catalogIds = catalogId
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        this.log(message('step57', catalogIds.join(', ')));

        const catalogTab = await this.waitForControl('iconTabFilter.BusinessCatalog');
        if (catalogTab) {
          await this.switchTab(catalogTab, labels.businessCatalog);
        }

        const addBtn = await this.waitForControl('button.BusinessCatalogAssignmentTableAdd');
        if (addBtn) {
          this.log(message('step58'));
          addBtn.firePress();
          await this.waitForUi5();
          await this.delay(200);

          // 다이어로그 내의 테이블 스위치 끄기 조작 (sap.m.Switch)
          const tableSwitch = await this.waitForControl('switch.AddBusinessCatalogAssignmentTable');
          if (tableSwitch) {
            this.log(message('step59'));
            if (typeof tableSwitch.setState === 'function') {
              tableSwitch.setState(false);
            }
            if (typeof tableSwitch.fireChange === 'function') {
              tableSwitch.fireChange({ state: false });
            }
            await this.waitForUi5();
            await this.delay(200);
          }

          // 다중 ID 순회 검색 및 누적 체크박스 선택 & 적용(종속성 포함)
          for (const targetCatalogId of catalogIds) {
            const searchInput = await this.waitForControl(
              'searchField.AddBusinessCatalogAssignmentTable',
            );
            if (searchInput) {
              this.log(message('step60', targetCatalogId));
              searchInput.setValue(targetCatalogId);
              searchInput.fireSearch({ query: targetCatalogId });
              await this.waitForUi5();
              await this.delay(300);

              const table =
                this.findControl('table.AddBusinessCatalogAssignment') ||
                this.findControl('AddBusinessCatalogAssignmentTable');
              if (table) {
                // 테이블 바인딩 완료 대기 (최대 5초)
                const bindStartTime = Date.now();
                while (Date.now() - bindStartTime < 5000) {
                  if (table.getItems && table.getItems().length > 0) break;
                  await this.delay(100);
                }

                const items = table.getItems ? table.getItems() : [];
                let targetCheck = null;

                for (const item of items) {
                  const cells = item.getCells ? item.getCells() : [];
                  let isExactMatch = false;

                  for (const cell of cells) {
                    const hasGetText = cell.getText && typeof cell.getText === 'function';
                    const hasGetTitle = cell.getTitle && typeof cell.getTitle === 'function';
                    const text = hasGetText ? cell.getText() || '' : '';
                    const title = hasGetTitle ? cell.getTitle() || '' : '';

                    if (
                      text.trim() === targetCatalogId ||
                      title.trim() === targetCatalogId ||
                      text.indexOf(targetCatalogId) !== -1 ||
                      title.indexOf(targetCatalogId) !== -1
                    ) {
                      isExactMatch = true;
                      break;
                    }
                  }
                  if (isExactMatch) {
                    targetCheck = item;
                    break;
                  }
                }

                if (targetCheck) {
                  this.log(message('step61', targetCatalogId));
                  if (typeof targetCheck.setSelected === 'function') {
                    targetCheck.setSelected(true);
                  }
                  table.setSelectedItem(targetCheck, true);
                  table.fireSelectionChange({
                    listItem: targetCheck,
                    selected: true,
                    listItems: [targetCheck],
                  });

                  // Hybrid Fallback: 물리적 DOM 체크박스 클릭 트리거 (100% 확실한 체크박스 활성화 보장)
                  const itemEl = targetCheck.getDomRef ? targetCheck.getDomRef() : null;
                  if (itemEl) {
                    const cb = itemEl.querySelector(
                      '.sapMCb, input[type="checkbox"], .sapMListTblSelCol',
                    );
                    if (cb) {
                      cb.click();
                    }
                  }
                  await this.delay(300);

                  // 1. 적용(Apply) 버튼을 동적으로 찾아서 클릭
                  let applyBtn = null;
                  const core = sap.ui.getCore ? sap.ui.getCore() : null;
                  const registry =
                    (sap.ui.core.Element && sap.ui.core.Element.registry) ||
                    (core && core.mElements);
                  if (registry) {
                    const allItems = registry.all ? registry.all() : registry;
                    const keys = Object.keys(allItems);
                    for (const key of keys) {
                      if (key.indexOf('AddBusinessCatalogAssignmentDialog') !== -1) {
                        const ctrl = registry.get ? registry.get(key) : registry[key];
                        if (ctrl && ctrl.getText && typeof ctrl.getText === 'function') {
                          const txt = ctrl.getText().toUpperCase();
                          if (/적용|適用|应用|應用/.test(txt) || txt.includes('APPLY')) {
                            applyBtn = ctrl;
                            break;
                          }
                        }
                      }
                    }
                  }

                  if (applyBtn) {
                    this.log(message('step62', targetCatalogId));
                    applyBtn.firePress();
                    await this.waitForUi5();
                    await this.delay(500);
                  }

                  // 2. 종속성 다이얼로그 탐색 및 자동화 처리
                  let dependencyDlg = null;
                  if (sap.m && sap.m.InstanceManager) {
                    const dialogs = sap.m.InstanceManager.getOpenDialogs() || [];
                    for (const dlg of dialogs) {
                      const title = dlg.getTitle ? dlg.getTitle() || '' : '';
                      if (
                        title.indexOf('종속') !== -1 ||
                        title.toUpperCase().indexOf('DEPENDENCY') !== -1
                      ) {
                        dependencyDlg = dlg;
                        break;
                      }
                    }
                  }

                  if (dependencyDlg) {
                    this.log(message('step63'));

                    // 최종 '적용' 또는 '확인' 버튼 클릭하여 종속성 다이얼로그 즉시 닫기
                    let applyDepBtn = null;
                    const buttons = dependencyDlg.getButtons ? dependencyDlg.getButtons() : [];
                    for (const btn of buttons) {
                      const txt = btn.getText ? (btn.getText() || '').toUpperCase() : '';
                      if (
                        /적용|適用|应用|應用/.test(txt) ||
                        /확인|確認|确认|確定|确定/.test(txt) ||
                        txt.includes('OK') ||
                        txt.includes('APPLY')
                      ) {
                        if (btn.getEnabled && btn.getEnabled()) {
                          applyDepBtn = btn;
                          break;
                        }
                      }
                    }

                    if (applyDepBtn) {
                      this.log(message('step64'));
                      applyDepBtn.firePress();
                      await this.waitForUi5();
                      await this.delay(300);
                    }
                  }
                } else {
                  this.log(message('step65', targetCatalogId), 'warning');
                }
              }
            }
          }

          // 모든 카탈로그와 종속성 추가 완료 후, 최종적으로 다이얼로그를 닫아줌 (취소 클릭)
          const cancelBtn = this.findControl('button.AddBusinessCatalogAssignmentDialogCancel');
          if (cancelBtn) {
            this.log(message('step66'));
            cancelBtn.firePress();
            await this.waitForUi5();
            await this.delay(200);
          }
        }
      }

      // 4. 일반 역할 세부사항 탭으로 이동하여 무제한 설정
      if (this.config.role_unrestricted) {
        const generalTab = await this.waitForControl('icontabfilter.brov');
        if (generalTab) {
          await this.switchTab(generalTab, labels.roleInfo);
        }

        // 셀렉트 박스 컨트롤이 완전히 렌더링될 때까지 최대 5초 대기 (getEnabled() 상태는 요구하지 않음 - disabled 상태에서도 프로그램적 선택 API는 정상 동작)
        var oSelect = await this.waitForControl('select.WriteAccess', 5000, false);
        if (oSelect) {
          await this.setSelectToUnrestricted(oSelect, labels.write);
        } else {
          this.log(message('step67'), 'warning');
        }
      }

      this.log(message('step68'), 'success');
    }
  }

  // Config Bridge 요소를 탐색하여 설정값 복구 및 자동화 구동
  const bridgeEl = document.getElementById('sap-helper-config-bridge');
  if (bridgeEl && bridgeEl.dataset.config) {
    try {
      const config = JSON.parse(bridgeEl.dataset.config);
      labels = config.labels || {};
      bridgeEl.remove(); // Config Bridge Clean-up

      // 자동화 시작 전 SAP UI5 체크
      if (typeof sap === 'undefined' || !sap.ui || !sap.ui.getCore) {
        console.error('[HAKU Extension] SAP UI5 Core unavailable in Main World');
        window.dispatchEvent(
          new CustomEvent('sap-automation-event', {
            detail: {
              action: 'log',
              msg: message('step69'),
              type: 'error',
            },
          }),
        );
      } else {
        const engine = new FioriUi5AutomationEngine(config);
        engine.start();
      }
    } catch (e) {
      console.error('[HAKU Extension] Config parse error in Main World:', e);
    }
  }

  // SAP Fiori 상단 정보 주입 및 프로필 치환 로직
  function runProfileInformationInjector() {
    // UI5 프레임워크가 완전히 로드될 때까지 대기
    if (
      typeof sap === 'undefined' ||
      !sap.ui ||
      !sap.ui.getCore ||
      !sap.ushell ||
      !sap.ushell.Container
    ) {
      setTimeout(runProfileInformationInjector, 500);
      return;
    }

    // Fiori Shell UI 화면이 실제로 그려질 때까지 대기 (화면 생성 완료 대기)
    const shellHeader =
      document.getElementById('shell-header') || document.querySelector('.sapUShellShell');
    if (!shellHeader) {
      setTimeout(runProfileInformationInjector, 500);
      return;
    }

    let userInfo = null;
    function fetchUserInfo() {
      if (userInfo) return userInfo;
      try {
        const service = sap.ushell.Container.getService('UserInfo');
        const user = service.getUser();
        if (user) {
          userInfo = {
            email: user.getEmail() || '',
            name: user.getFullName() || user.getId() || '',
            id: user.getId() || '',
          };
          console.log('[HAKU Extension] Fetched user info:', userInfo);
        }
      } catch (e) {
        // 아직 로딩 중일 수 있으므로 실패 시 null 유지
      }
      return userInfo;
    }

    // ⓘ 정보 트리거 아이콘을 생성해 컨테이너에 부착하는 헬퍼 함수 (bdi 치환/폴백 치환/수동 배너 세 경로가 공유)
    function ensureInfoTrigger(container) {
      if (!container) return;
      if (document.getElementById('sap-helper-info-trigger')) return;

      const infoTrigger = document.createElement('span');
      infoTrigger.id = 'sap-helper-info-trigger';
      infoTrigger.innerText = ' ⓘ';
      infoTrigger.style.cssText = `
        cursor: pointer;
        margin-left: 4px;
        color: #ffffff;
        font-weight: bold;
        display: inline-block;
        transition: transform 0.2s ease;
      `;

      infoTrigger.style.transform = 'scale(1)';
      infoTrigger.addEventListener('mouseenter', () => {
        infoTrigger.style.transform = 'scale(1.2)';
      });
      infoTrigger.addEventListener('mouseleave', () => {
        infoTrigger.style.transform = 'scale(1)';
      });

      infoTrigger.addEventListener('click', (e) => {
        e.stopPropagation();

        // 내부 클릭 헬퍼 함수 정의
        function clickTarget(aboutDom) {
          if (!aboutDom) return;
          const innerTarget = aboutDom.shadowRoot ? aboutDom.shadowRoot.querySelector('li') : null;
          if (innerTarget) {
            innerTarget.click();
          } else {
            setTimeout(() => {
              const retryTarget = aboutDom.shadowRoot
                ? aboutDom.shadowRoot.querySelector('li')
                : aboutDom;
              retryTarget?.click();
            }, 50);
          }
        }

        // 프로필 및 정보 버튼 자동 클릭 트리거
        const profileDom =
          document.querySelector('#meAreaHeaderButton') ||
          document.querySelector('#userActionsMenuHeaderButton') ||
          document.querySelector('[id*="userActionsMenuHeaderButton"]');

        if (!profileDom) {
          console.log('[HAKU Extension] 프로필 버튼 DOM을 찾을 수 없습니다.');
          return;
        }

        const existingAbout = document.querySelector(
          '[text="정보"],[text="About"],[text="情報"],[text="关于"],[text="關於"]',
        );
        if (existingAbout) {
          clickTarget(existingAbout);
          return;
        }

        const observer = new MutationObserver((mutations, obs) => {
          const aboutDom = document.querySelector(
            '[text="정보"],[text="About"],[text="情報"],[text="关于"],[text="關於"]',
          );
          if (aboutDom) {
            obs.disconnect();
            requestAnimationFrame(() => {
              clickTarget(aboutDom);
            });
          }
        });

        observer.observe(document.body, { childList: true, subtree: true });
        profileDom.click();
        setTimeout(() => observer.disconnect(), 2000);
      });

      container.appendChild(infoTrigger);
    }

    // ShellBarView 내부의 ShellBar 바로 위에 검정 배경 배너를 삽입하는 헬퍼 함수
    function injectTopBannerBar(fullText) {
      const shellBarView = document.getElementById('__component0---ShellBarView');
      if (!shellBarView) return;

      let banner = document.getElementById('sap-helper-top-banner');
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'sap-helper-top-banner';
        banner.style.cssText = `
          background-color: #000000;
          color: #ffffff;
          text-align: center;
          font-size: 13px;
          font-weight: bold;
          padding: 3px 0;
          width: 100%;
          box-sizing: border-box;
          top: 0;
          left: 0;
          z-index: 2147483647;
          border-bottom: 1px solid #333333;
        `;
      }

      if (shellBarView.firstChild !== banner) {
        shellBarView.insertBefore(banner, shellBarView.firstChild);
      }

      let textSpan = banner.querySelector('#sap-helper-top-banner-text');
      if (!textSpan) {
        textSpan = document.createElement('span');
        textSpan.id = 'sap-helper-top-banner-text';
        banner.appendChild(textSpan);
      }
      if (textSpan.innerText !== fullText) {
        textSpan.innerText = fullText;
      }

      ensureInfoTrigger(banner);
    }

    // BFS를 통해 특정 키워드를 품은 상단 60px 이내의 말단 요소를 탐색하는 헬퍼 함수
    function findSystemInfoElementDeep(root, keywords) {
      const queue = [root];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node) continue;

        const text = node.innerText || '';
        if (keywords.some((k) => text.includes(k))) {
          let foundInChild = false;
          if (node.children) {
            for (let i = 0; i < node.children.length; i++) {
              const childText = node.children[i].innerText || '';
              if (keywords.some((k) => childText.includes(k))) {
                foundInChild = true;
                break;
              }
            }
          }
          if (!foundInChild) {
            const rect = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
            if (rect && rect.top >= 0 && rect.top < 60 && rect.height > 0 && rect.height < 60) {
              return node;
            }
          }
        }

        if (node.shadowRoot) {
          const sc = node.shadowRoot.children;
          if (sc) {
            for (let i = 0; i < sc.length; i++) {
              queue.push(sc[i]);
            }
          }
        }
        if (node.children) {
          for (let i = 0; i < node.children.length; i++) {
            queue.push(node.children[i]);
          }
        }
      }
      return null;
    }

    // 1초마다 정보를 확인하고 화면 요소들을 덮어씀
    setInterval(() => {
      const user = fetchUserInfo();
      if (!user) return;

      // 시스템 정보 획득을 위한 검색 키워드 정의
      let keywords = ['TEST', 'HD8/100', 'HD8', '100'];
      const host = window.location.hostname;
      const tenantMatch = host.match(/my\d+/);
      if (tenantMatch) {
        keywords.push(tenantMatch[0].toUpperCase());
      }

      // 회사명은 content.js가 별도 노드로 관리하므로 시스템 원문에 복사하지 않는다.
      function systemText(element) {
        const label = element.querySelector('#sap-helper-environment');
        const text = element.innerText;
        return label ? text.replace(label.innerText, '') : text;
      }

      // 시스템 정보 획득 시도 (표준 셀렉터 -> Deep Search 순)
      let infoBar = document.querySelector(
        '.sapUshellSystemInfoBar, .sapUshellSysInfoBar, [id*="SystemInfoBar"], [id*="SysInfoBar"], [class*="SystemInfoBar"], [class*="SysInfoBar"]',
      );
      if (!infoBar) {
        infoBar = findSystemInfoElementDeep(document.body, keywords);
      }

      let sysInfo = '';
      if (infoBar) {
        // textBdi가 있으면 전체 innerText 대신 textBdi의 원래 값만 참고 (subTextBdi 혼입 방지)
        const textBdi = infoBar.querySelector('[id*="-text-bdi"]');
        const rawText = systemText(textBdi || infoBar);

        if (rawText) {
          if (rawText.includes(user.email)) {
            sysInfo = rawText.split(' - ')[0].trim();
          } else {
            // 줄바꿈이 포함된 경우 첫 줄만 가져와 무한 증식 방지
            sysInfo = rawText.split('\n')[0].trim();
          }
        }
      }

      if (!sysInfo) {
        try {
          const system = sap.ushell.Container.getLogonSystem();
          if (system) {
            sysInfo = system.getName() || system.getClient() || '';
          }
        } catch (e) {}
      }
      if (!sysInfo) sysInfo = 'S4HANA'; // 기본값

      const fullText = `${sysInfo} - ${user.name} - ${user.email}`;

      // [방안 A] Fiori 상단 시스템 배너 영역 덮어쓰기
      if (infoBar) {
        // 기존에 임시로 삽입된 배너 띠가 있다면 제거
        const manualBanner = document.getElementById('sap-helper-top-banner');
        if (manualBanner) {
          manualBanner.remove();
        }

        // UI5 DOM 구조 파괴를 방지하기 위해 전체 innerText를 덮어쓰지 않고, 내부 bdi 요소들의 텍스트만 안전하게 치환
        const textBdi = infoBar.querySelector('[id*="-text-bdi"]');
        const subTextBdi = infoBar.querySelector('[id*="-subText-bdi"]');

        if (textBdi && subTextBdi) {
          if (systemText(textBdi) !== sysInfo) {
            textBdi.innerText = sysInfo;
          }

          // 기존 subTextBdi 값에서 클라이언트 정보(H3G/100 등)를 보존하고 그 뒤에 유저 정보를 추가
          let clientInfo = '';
          const rawSubText = systemText(subTextBdi).trim();
          if (rawSubText.includes(user.email)) {
            clientInfo = rawSubText.split(' - ')[0];
          } else {
            clientInfo = rawSubText;
          }

          const subTextContent = `${clientInfo} - ${user.name} - ${user.email}`;
          if (systemText(subTextBdi) !== subTextContent) {
            subTextBdi.innerText = subTextContent;
          }

          // 정보창 ⓘ 아이콘 추가 및 이벤트 바인딩
          ensureInfoTrigger(subTextBdi.parentNode);
        } else {
          // bdi 구조를 찾지 못한 경우, 별도 텍스트 span으로 치환하여 매 틱마다 트리거를 지우지 않도록 함
          let fallbackText = infoBar.querySelector('#sap-helper-fallback-text');
          if (!fallbackText) {
            infoBar.innerHTML = '';
            fallbackText = document.createElement('span');
            fallbackText.id = 'sap-helper-fallback-text';
            infoBar.appendChild(fallbackText);
          }
          if (systemText(fallbackText) !== fullText) {
            fallbackText.innerText = fullText;
          }
          ensureInfoTrigger(infoBar);
        }
      } else {
        // 배너를 찾지 못했으므로 최상단에 강제로 배너 띠를 주입하여 항상 노출시킴
        injectTopBannerBar(fullText);
      }

      // [방안 B] 프로필 팝오버 메뉴 내 이름 덮어쓰기 (열렸을 때)
      const popovers = document.querySelectorAll(
        'ui5-popover, ui5-responsive-popover, .sapMPopover, [id*="popover"]',
      );
      for (const popover of popovers) {
        const isVisible =
          popover.hasAttribute('open') ||
          popover.classList.contains('sapMPopoverOpen') ||
          (popover.style &&
            popover.style.display !== 'none' &&
            popover.style.visibility !== 'hidden');
        if (isVisible) {
          replaceProfileNameInContainer(popover, user.name, fullText);
        }
      }
    }, 1000);
  }

  function replaceProfileNameInContainer(root, targetName, newText) {
    const queue = [root];
    while (queue.length > 0) {
      const node = queue.shift();
      if (!node) continue;

      // Shadow Root 내부 자식 추가
      if (node.shadowRoot) {
        const children = node.shadowRoot.children;
        if (children) {
          for (let i = 0; i < children.length; i++) {
            queue.push(children[i]);
          }
        }
      }

      // 일반 자식 노드 추가
      if (node.children) {
        for (let i = 0; i < node.children.length; i++) {
          queue.push(node.children[i]);
        }
      }

      // 1. Web Component 특수 속성 (text, title, heading 등) 매칭 및 치환
      if (node.getAttribute) {
        ['text', 'title', 'heading', 'subtitle'].forEach((attr) => {
          const val = node.getAttribute(attr);
          if (val && val.trim() === targetName && val !== newText) {
            node.setAttribute(attr, newText);
          }
        });
      }

      // 2. 일반 텍스트 노드 매칭 및 치환
      if (
        node.children &&
        node.children.length === 0 &&
        (!node.shadowRoot || node.shadowRoot.children.length === 0)
      ) {
        if (
          node.textContent &&
          node.textContent.trim() === targetName &&
          node.textContent !== newText
        ) {
          node.textContent = newText;
        }
      }
    }
  }

  // 주입 실행
  runProfileInformationInjector();
})();
