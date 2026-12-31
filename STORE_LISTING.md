# Chrome 웹 스토어 등록 자료 (초안)

`chrome.google.com/webstore/devconsole`에 제출할 때 그대로 붙여넣을 수 있도록 준비한 자료입니다.
실제 계정 등록($5 1회 결제)과 제출·심사는 직접 진행해야 합니다.

## 카테고리

**Developer Tools**

## 짧은 설명 (Short description, 132자 이내)

```
SAP S/4HANA Cloud 테넌트 관리, Fiori 바로가기 및 자동화
```

## 상세 설명 (Detailed description)

```
SAP PUBLIC CLOUD HELPER — Smart Automation Pilot Public Cloud Helper

SAP S/4HANA Cloud Public Edition을 위한 비공식 Chrome 확장 프로그램입니다. SAP SE와 제휴 관계가 없습니다.

하나의 Fiori 바로가기로 DEV, TEST, PROD에서 같은 앱을 열 수 있습니다.

현재 탭의 앱을 저장하고 이름이나 해시로 검색하세요. 앱 목록과 테넌트 목록은 JSON으로 따로 공유할 수 있습니다.

Fiori에서 비즈니스 역할 설정과 사용자 정의 카탈로그 확장 게시를 자동화하고 API 주소를 복사할 수 있습니다.

테넌트와 바로가기는 Chrome 동기화 저장소에 보관됩니다. 언어와 테마 설정은 현재 기기에 저장됩니다.

https://github.com/dongqdev/sap-public-cloud-helper
https://dongqdev.github.io/sap-public-cloud-helper/privacy.html
```

## 단일 목적 설명 (Single purpose, 심사 폼 필수 항목)

```
SAP S/4HANA Cloud (Public Edition) 테넌트를 다루는 개발자/컨설턴트를 위해, 테넌트 이동과
Fiori 카탈로그 게시 같은 반복적인 관리 작업을 자동화하는 것이 유일한 목적입니다.
```

## 권한 사용 근거 (심사 폼에 권한별로 입력)

| 권한                                                                                    | 근거                                                                                                                     |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `storage`                                                                               | 사용자가 등록한 테넌트 목록과 앱 바로가기를 저장합니다.                                                                  |
| `activeTab`                                                                             | 확장 아이콘/컨텍스트 메뉴 클릭 시 현재 탭에서 자동화 스크립트를 실행합니다.                                              |
| `scripting`                                                                             | Fiori 카탈로그 게시 자동화 콘텐츠 스크립트를 대상 탭에 동적으로 주입합니다.                                              |
| `tabs`                                                                                  | 등록된 테넌트로 새 탭을 열거나 현재 탭 주소를 변경합니다.                                                                |
| `clipboardWrite`                                                                        | 테넌트의 `-api` OData 엔드포인트 주소를 클립보드에 복사합니다.                                                           |
| `contextMenus`                                                                          | 마우스 우클릭 메뉴로 자주 쓰는 SAP 관리 화면 바로가기를 제공합니다.                                                      |
| `cookies`                                                                               | 테넌트 전환 시 세션 쿠키를 일괄 삭제합니다 (지정된 SAP 도메인에만 적용).                                                 |
| `host_permissions` (`*.s4hana.cloud.sap`, `*.oncnd.sap`, `*.sap.com`, `*.ondemand.com`) | 위 자동화 스크립트 주입과 쿠키 삭제 기능의 대상 도메인을 SAP 관련 사이트로 한정합니다. 그 외 사이트는 접근하지 않습니다. |

## 언어

**한국어 (Korean)**

## 아이콘

`icons/icon128.png` (128×128, 실제 사이즈로 새로 생성됨) 업로드.

## 원격 코드 사용 여부

**아니요, 원격 코드를 사용하지 않습니다.**

```
이 확장 프로그램의 모든 JavaScript는 패키지 안에 포함되어 있으며, 런타임에 외부 서버에서
코드를 내려받거나 eval()로 실행하지 않습니다. 앱 목록, App ID 및 비즈니스 카탈로그 조회 시 SAP에서 공개 메타데이터를 받습니다. CDS View 검색은 GitHub의 SAP 공개 데이터 파일을 사용합니다. 검색어와 테넌트 정보는 이 요청에 포함하지 않습니다.
```

## 데이터 사용 인증

게시 전에 개인정보 보호 관행과 스토어 설명을 privacy.html과 대조하세요. 공개 메타데이터는 SAP와 GitHub에서 받아 기기에서 검색합니다. Fiori 검색 실행 시 선택한 SAP 테넌트에서 검색합니다.

## 스크린샷

Chrome 웹 스토어 요구 규격은 1280×800(또는 640×400)입니다.

- `images/image 4.png`, `images/image 5.png` — 이미 1280×800, 그대로 사용 가능
- `images/image 7.png` (라이트 모드), `images/image 8.png` (다크 모드) — 실제 popup UI를
  샘플 데이터로 채워서 브라우저 프레임 + 기능 소개 문구와 합성한 1280×800 마케팅 스크린샷
- `images/image 1~3.png` — 팝업 UI만 담긴 세로 이미지(380×520~574)라 규격 미달. 스토어용으로
  더 쓰려면 새로 캡처하거나 1280×800 배경 위에 합성이 필요합니다 (최소 1장만 있으면 제출 가능하므로
  필수는 아님).

## 제출 전 확인할 위험 요소

- **이름에 "SAP" 포함**: Chrome 웹 스토어 정책상 타사 상표를 확장 이름에 쓰면 소유권/제휴 오인을
  이유로 반려될 수 있습니다. 상세 설명에 "비공식(Unofficial), SAP SE와 무관"을 명시했지만,
  이름 자체(`SAP PUBLIC CLOUD HELPER`)는 심사에서 걸릴 가능성이 있습니다. 이름을 유지할지,
  `S/4HANA Tenant Helper`처럼 SAP를 빼고 설명문에서만 언급할지는 결정이 필요합니다.
- **넓은 host_permissions**: `*.sap.com`, `*.ondemand.com`은 실제 사용 범위(쿠키 삭제)에 비해
  넓어 보일 수 있습니다. 심사에서 범위 축소를 요구하면 위 표의 근거를 그대로 제출하면 됩니다.
- **개인정보처리방침 URL**: GitHub Pages를 쓴다면 `https://dongqdev.github.io/sap-public-cloud-helper/privacy.html`
  형태가 됩니다. 실제 Pages 배포 도메인과 일치하는지 제출 전 확인하세요.
