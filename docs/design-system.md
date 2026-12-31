# HAKU Extension 디자인 시스템

새 화면을 만들기 전에 [컴포넌트 미리보기](design-system.html)를 로컬 브라우저에서 연다. 설정값과 샘플 데이터는 저장하지 않는다. 제품의 기본값은 Jade와 기기 밝기이며 미리보기는 비교를 위해 Jade 라이트로 시작한다.

## 공통 파일

| 파일                                           | 수정하는 경우                                             |
| ---------------------------------------------- | --------------------------------------------------------- |
| [하쿠 색상](../shared/haku-desktop-colors.css) | 팔레트의 원본 색상이 변경될 때                            |
| [토큰](../shared/tokens.css)                   | 글자 크기, 간격, 높이, 모서리, 상태 색상 연결을 변경할 때 |
| [공통 컴포넌트](../shared/theme.css)           | 여러 화면에서 사용할 버튼, 필드, 상태 표시를 변경할 때    |
| [테마 전환](../shared/theme.js)                | 저장된 팔레트와 기기 밝기 적용 방식이 변경될 때           |

팝업과 설정은 theme.css를 먼저 불러온다. 이 파일이 색상과 토큰을 순서대로 가져온다. 화면별 CSS에는 배치와 화면 고유의 차이만 둔다. SAP 페이지에는 전역 스타일을 주입하지 않는다. 상단 회사명은 원래 SAP 글꼴과 색상을 상속한다.

## 크기와 색상

- 기본 글꼴은 Noto Sans KR이다. 긴 기술 이름과 ID에는 `--font-mono`를 쓴다.
- 보조 문구 12px, 본문 13px, 팝업 제목 17px, 설정 제목 20px에 각각 `--type-caption`, `--type-body`, `--type-section`, `--type-page`를 쓴다.
- `--space-1/2/3/4/6`은 각각 4, 8, 12, 16, 24px이다. 입력창은 `--radius-sm`, 묶음은 `--radius-md`를 쓴다.
- `--control-sm/md/lg`는 목록 버튼 30px, 일반 조작 36px, 바로가기 44px 기준이다. 터치 화면에서는 호버 없이 조작할 수 있어야 한다.
- 배경은 `--frame`, 내용은 `--surface`, 구분선은 `--line`, 일반 글자는 `--text-main`, 설명은 `--text-muted`를 쓴다. 작은 글자의 명암 대비 목표는 4.5 대 1이다.
- 기본 동작과 선택된 탭에만 강조를 집중한다. 반복되는 행에는 얇은 구분선을 쓰고 고대비 모드에서는 그림자에 의존하지 않는다.

## 새 기능에 적용하기

```html
<button class="btn btn-primary" data-i18n="save"></button>
<button class="btn btn-secondary" data-i18n="cancel"></button>
<button class="btn btn-outline btn-sm" data-i18n="copy"></button>
<button class="btn btn-quiet btn-sm" data-i18n="openView"></button>
<button class="btn btn-danger" data-i18n="remove"></button>
<span class="env-tag CUST">CUST</span>
<span class="status-active" data-i18n="activeTenant"></span>
```

1. 한 작업에 주 버튼 하나를 둔다. 테넌트 이동과 등록은 primary, 보조 열기는 quiet, 텍스트 복사는 outline, 삭제는 danger로 표시한다. 삭제 전 대상 이름을 포함해 확인한다.
2. 상태는 글자로 표시한다. 현재 환경은 활성 라벨을 쓰며 이동 버튼을 함께 노출하지 않는다. 실제 클릭 동작에는 button을 쓴다.
3. 입력창은 label로 연결하고, 아이콘 버튼에는 번역된 접근성 이름을 지정한다. 새 문구는 53개 로케일에 추가한다. 색상과 번역을 화면 코드에 직접 넣지 않는다.
4. 여러 화면에서 재사용할 요소는 공통 CSS와 [미리보기](design-system.html)를 함께 수정한다. 새 영역을 추가할 때 기존 선택자와 상태 클래스를 우선 사용한다.

## 팝업 헤더와 탐색

- 제목 아래에는 Smart Automation for Cloud ERP을 표시한다. 헤더와 공식 앱 검색 화면은 같은 높이 변수 `--header-height`를 참조한다.
- 하단 탐색은 4개 열을 균등하게 나눈다. 420px 화면의 좌우 여백은 각각 8px, 열 간격은 4px, 탭 한 개의 폭은 98px이다. 긴 번역은 줄바꿈하고 같은 행의 높이를 맞춘다.
- 선택한 탭만 주 버튼 배경과 굵은 글자를 사용한다. 키보드 포커스와 선택 상태는 별도로 표시하고 `aria-pressed`를 갱신한다.

## PR 확인 항목

- 팝업 420×596, 설정 390px 및 데스크톱에서 실제 화면을 확인한다. 긴 이름과 RTL을 검사한다.
- Jade, Blue, Pink, GitHub, Claude, Nord, Dracula, 고대비를 라이트와 다크로 확인한다.
- Tab 및 Shift+Tab 순서와 포커스, 선택, 비활성, 오류, 빈 결과를 해당 기능에 맞게 검사한다.
- 실제 팝업과 설정에서 저장 후 다시 열어 확인한다. 미리보기는 데이터 저장을 실행하지 않는다.

## 설정 페이지

- 상단에 제품명과 언어·밝기 설정을 두고 네 영역은 해시 링크로 연결한다. 선택한 메뉴는 밑줄과 aria-current로 구분한다.
- 본문은 최대 1080px 한 열로 배치한다. 900px 이하에서는 표의 각 행을 세로로 묶고, 720px 이하에서는 메뉴를 두 열로 배치한다.
- 팔레트는 실제 테마 색상으로 표시하고 선택한 항목에는 체크 표시와 aria-pressed를 함께 적용한다.

## 평면 버튼

- 주 버튼, 탭, 앱 아이콘, 테마 견본과 입력란에는 그라데이션, 입체 그림자, 누를 때의 위치 이동을 사용하지 않는다. 포커스 윤곽선과 선택 표시는 유지한다.
- 테넌트의 API 주소 복사는 `btn btn-sm btn-copy-icon`으로 표시한다. 17px SVG와 테마별 배경 및 테두리를 사용하고, 터치 환경에서는 44px로 확장한다.
- 아이콘의 title에는 번역한 동작을, aria-label에는 동작과 테넌트 ID를 제공한다. 성공과 실패는 상태 영역에 알린다.
