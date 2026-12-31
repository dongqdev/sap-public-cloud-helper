# Chrome 웹 스토어 등록 자료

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
SAP S/4HANA Cloud에서 개발하던 Fiori 앱을 테스트 환경에서도 열어야 하나요? HAKU Extension 홈에서 현재 회사와 환경을 확인하고, 원하는 환경을 선택하세요. 같은 앱을 다시 검색할 필요가 없습니다.

■ 회사별 테넌트 관리
DEV, CUST, TEST, PROD 중 사용하는 환경만 등록하세요. 등록된 테넌트의 탭 아이콘에 색상과 D·C·T·P가 표시되어 같은 앱을 여러 환경에서 열어도 구분하기 쉽습니다.

■ Fiori 앱 바로가기
현재 앱을 저장하고, 업무별 폴더로 정리하세요. 이름이나 실행 경로로 바로가기를 찾고 홈에서 최근 사용한 앱을 다시 열 수 있습니다.

■ 개발 도구
현재 앱의 기술 정보와 실행 경로를 확인하고 다른 환경의 앱 링크를 복사하세요. 앱 ID로 비즈니스 카탈로그를 찾거나 CDS 뷰 기술명으로 검색해 뷰 브라우저 상세 화면을 열 수 있습니다.

■ Fiori 자동화
비즈니스 역할 유지보수와 사용자 정의 카탈로그 확장 작업을 지원합니다. 실행 전에 대상 회사, 환경과 입력값을 확인하세요.

■ 사용 전 확인
SAP S/4HANA Cloud Public Edition용입니다. SAP 화면을 열거나 작업을 실행하려면 해당 환경에 로그인하고 필요한 권한을 보유해야 합니다. 공개 자료의 검색 결과는 실제 사용자 권한과 다를 수 있습니다.

테넌트와 바로가기는 Chrome 동기화 저장소에 보관합니다. 최근 실행한 바로가기 식별자는 최대 3개까지 기기에 저장합니다. 앱과 카탈로그, CDS 정보 조회에는 SAP와 GitHub에서 제공하는 공개 자료를 사용합니다.

기존 SAP Public Cloud Helper가 HAKU Extension으로 변경되었습니다. SAP SE와 제휴하지 않은 독립 확장 프로그램입니다.

https://blog.dongqdev.com/sap-public-cloud-helper/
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
| `activeTab`                                                                             | 확장 아이콘 클릭 후 현재 탭에서 자동화 스크립트를 실행합니다.                                                                  |
| `scripting`                                                                             | Fiori 카탈로그 게시 자동화 콘텐츠 스크립트를 대상 탭에 동적으로 주입합니다.                                                                  |
| `tabs`                                                                                  | 등록된 테넌트로 새 탭을 열거나 현재 탭 주소를 변경합니다.                                                                                    |
| `clipboardWrite`                                                                        | 테넌트의 `-api` OData 엔드포인트 주소를 클립보드에 복사합니다.                                                                               |
| `cookies`                                                                               | 사용자 확인 후 세션 쿠키를 삭제합니다 (지정된 SAP 도메인에만 적용).                                                                     |
| `host_permissions` (`*.s4hana.cloud.sap`, `*.oncnd.sap`, `*.sap.com`, `*.ondemand.com`) | 위 자동화 스크립트 주입과 쿠키 삭제 기능의 대상 도메인을 SAP 관련 사이트로 한정합니다. 공개 데이터 조회에는 GitHub의 공개 자료도 사용합니다. |

## 언어

**한국어 포함 53개 언어**

## 게시 자료

- 128px 아이콘은 `icons/helper-128.png`입니다. 원본은 HAKU Desktop과 동일한 `icons/haku.svg`입니다.
- 제품 소개는 https://blog.dongqdev.com/sap-public-cloud-helper/ 에서 확인할 수 있습니다.
- 개인정보 처리방침은 https://blog.dongqdev.com/sap-public-cloud-helper/privacy.html 입니다.
- 기존 항목 ID `ibamkelimcpdpdmkmhdbiplnfijgjhph`에 업데이트합니다. 게시 시 버전을 올리고 스토어용 화면을 최신 버전으로 교체합니다.
- SAP S/4HANA Cloud는 호환 제품명입니다. SAP SE가 제공하거나 후원하는 것으로 표시하지 않습니다.
