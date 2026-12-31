# Chrome 웹 스토어 등록 자료 (초안)

`chrome.google.com/webstore/devconsole`에 제출할 때 그대로 붙여넣을 수 있도록 준비한 자료입니다.
실제 계정 등록($5 1회 결제)과 제출·심사는 직접 진행해야 합니다.

## 스토어 제목

HAKU Extension for SAP S/4HANA Cloud

## 카테고리

**Developer Tools**

## 짧은 설명 (Short description, 132자 이내)

```
SAP S/4HANA Cloud 테넌트 관리, Fiori 바로가기 및 자동화
```

## 상세 설명 (Detailed description)

```
HAKU Extension for SAP S/4HANA Cloud

SAP S/4HANA Cloud Public Edition을 위한 비공식 Chrome 확장 프로그램입니다. SAP SE와 제휴 관계가 없습니다.

하나의 Fiori 바로가기로 DEV, CUST, TEST, PROD에서 같은 앱을 열 수 있습니다.

현재 탭의 앱을 저장하고 이름이나 해시로 검색하세요. 앱 목록과 테넌트 목록은 JSON으로 따로 공유할 수 있습니다.

Fiori에서 비즈니스 역할 설정과 사용자 정의 카탈로그 확장 게시를 자동화하고 API 주소를 복사할 수 있습니다.

테넌트와 바로가기는 Chrome 동기화 저장소에 보관됩니다. 언어와 테마 설정, 최근 실행한 바로가기의 앱 식별자 최대 3개는 현재 기기에만 저장됩니다.

https://github.com/dongqdev/sap-public-cloud-helper
https://blog.dongqdev.com/sap-public-cloud-helper/privacy.html
```

## 단일 목적 설명 (Single purpose, 심사 폼 필수 항목)

```
SAP S/4HANA Cloud (Public Edition) 테넌트를 다루는 개발자/컨설턴트를 위해, 테넌트 이동과
Fiori 카탈로그 게시 같은 반복적인 관리 작업을 자동화하는 것이 유일한 목적입니다.
```

## 권한 사용 근거 (심사 폼에 권한별로 입력)

| 권한                                                                                    | 근거                                                                                                                                         |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                                                               | 사용자가 등록한 테넌트 목록과 앱 바로가기를 저장합니다.                                                                                      |
| `activeTab`                                                                             | 확장 아이콘/컨텍스트 메뉴 클릭 시 현재 탭에서 자동화 스크립트를 실행합니다.                                                                  |
| `scripting`                                                                             | Fiori 카탈로그 게시 자동화 콘텐츠 스크립트를 대상 탭에 동적으로 주입합니다.                                                                  |
| `tabs`                                                                                  | 등록된 테넌트로 새 탭을 열거나 현재 탭 주소를 변경합니다.                                                                                    |
| `clipboardWrite`                                                                        | 테넌트의 `-api` OData 엔드포인트 주소를 클립보드에 복사합니다.                                                                               |
| `contextMenus`                                                                          | 마우스 우클릭 메뉴로 자주 쓰는 SAP 관리 화면 바로가기를 제공합니다.                                                                          |
| `cookies`                                                                               | 테넌트 전환 시 세션 쿠키를 일괄 삭제합니다 (지정된 SAP 도메인에만 적용).                                                                     |
| `host_permissions` (`*.s4hana.cloud.sap`, `*.oncnd.sap`, `*.sap.com`, `*.ondemand.com`) | 위 자동화 스크립트 주입과 쿠키 삭제 기능의 대상 도메인을 SAP 관련 사이트로 한정합니다. 공개 데이터 조회에는 GitHub의 공개 자료도 사용합니다. |

## 언어

**한국어 포함 53개 언어**

## 게시 자료

- 128px 아이콘은 `icons/helper-128.png`입니다. 원본은 HAKU Desktop과 동일한 `icons/haku.svg`입니다.
- 제품 소개는 https://blog.dongqdev.com/sap-public-cloud-helper/ 에서 확인할 수 있습니다.
- 개인정보 처리방침은 https://blog.dongqdev.com/sap-public-cloud-helper/privacy.html 입니다.
- 기존 항목 ID `ibamkelimcpdpdmkmhdbiplnfijgjhph`에 업데이트합니다. 게시 시 버전을 올리고 스토어용 화면을 최신 버전으로 교체합니다.
- SAP S/4HANA Cloud는 호환 제품명입니다. SAP SE가 제공하거나 후원하는 것으로 표시하지 않습니다.
