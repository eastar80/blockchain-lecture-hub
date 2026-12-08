# 강의 화면 (lecture/)

최종 강의자료 `블록체인_강의자료_v2.1.pdf` 28페이지를 강의 진행용 **37개 HTML 화면**으로 재구성한 화면입니다.
PDF 복사본이 아니라 실제 강의를 진행하는 화면이며, 체험도구와 한 번의 조작으로 왕복합니다.

`materials/lecture.pdf` 는 이 37화면을 그대로 담은 PDF 입니다.
수강생 배포용이자 강사 비상 백업이며, 사이트에서 여는 유일한 PDF 입니다.

실제 Stage 를 `?preview=1` 로 띄워 한 문서로 인쇄한 것이라 **글자를 선택·검색할 수 있습니다.**
화면을 다시 그리지 않으므로 PDF 와 프로젝터 화면이 어긋나지 않습니다.
화면을 고치면 PDF 도 다시 뽑아야 합니다.

원본 교재 PDF(28쪽)는 커밋 `3456109` 에 남아 있습니다.

원본에 없는 신규 화면이 일곱 있습니다 — L01(들어본 말들), L03(강사 포지셔닝), L08(Hash 회수), L22(과거 재작성), L35~L37(에필로그).

## 파일

```
lecture/
├─ index.html    화면 셸 (진행 표시기 / 본문 / 하단 Navigation / 목차)
├─ screens.js    37개 화면 콘텐츠 — 원본 문구의 단일 출처
├─ presenter.html   강사용 제어화면 (Presenter View)
├─ presenter.css    Presenter 전용 레이아웃
├─ presenter.js     Presenter 로직 — 상태 · 미리보기 · 대본 · 시간
├─ presenter-notes.js  강의자용 대본 · 목표 시간 (Presenter 만 읽는다)
├─ lecture-sync.js  Presenter ↔ Stage 연결 (BroadcastChannel + localStorage · 같은 PC 안)
├─ mobile-sync.js   PC2 → 휴대폰 연결 (HTTPS 중계 · 다른 기기 사이)
├─ live-dashboard.js  L36 의 분산원장 화면에 실제 값 채우기 (Worker 조회 · PC2 에서만)
├─ lecture.css   강의 화면 전용 레이아웃 (토큰은 ../shared.css 재사용)
├─ app.js        Router / Renderer / Navigation
├─ mobile/       강사 휴대폰 대본 화면 (index.html · mobile.css · mobile.js · sw.js)
└─ qr/           체험 진입용 QR (현재 화면에서는 쓰지 않음)
```

중계 서비스(Cloudflare Worker) 소스는 저장소 루트의 `relay/` 에, L36 원장 상태 조회 Worker 는 `lecture-live/` 에 따로 있습니다.
GitHub Pages 배포와 분리되어 있습니다.

## 화면 ID — 고정 ID 와 화면 번호

화면마다 두 개의 값을 가집니다.

| 값 | 예 | 쓰는 곳 |
|---|---|---|
| `id` | `pow-challenge` | **고정 ID.** 화면 번호가 바뀌어도 그대로입니다. 체험 복귀·목차 이동·Presenter 연결은 전부 이 값 기준입니다. |
| `number` | `L16` | 화면에 표시하고 주소로 쓰는 번호. 강의 중 "지금 몇 번" 을 말하기 위한 값입니다.<br />화면 객체에는 적지 않습니다. `screens.js` 끝에서 **순서대로 자동으로 매깁니다.** |

내부 연결에 번호를 쓰지 않기 때문에, 화면을 중간에 끼워 넣어 번호가 밀려도
체험 왕복과 목차가 깨지지 않습니다. (v2.2 에서 화면 4개가 늘었고 Ethereum 후반 순서가 바뀌었습니다.)

```js
{ id: 'pow-challenge', … }        // number 는 순서에서 나온다 → L16
experience: { kind: 'pow', returnTo: 'pow-interpret', … }   // 번호가 아니라 고정 ID
```

## 라우팅

URL hash 가 현재 화면의 단일 출처입니다.

```
lecture/index.html#/L16            화면 번호 — 평소 쓰는 주소
lecture/index.html#/pow-challenge  고정 ID — 같은 화면을 열고 주소를 #/L16 로 정리한다
```

- 화면이 바뀌면 주소의 hash 도 항상 함께 바뀝니다. 주소를 복사하거나 QR로 만들면 같은 위치로 다시 들어옵니다.
- 새로고침 / URL 직접 접속 / QR 접속 모두 해당 화면으로 바로 진입합니다.
- 허용되지 않은 ID(`#/L99` 등)는 `L01` 로 안전하게 되돌립니다.
- 검증은 `SCREEN_INDEX` 한 곳에서만 합니다. 화면 목록에 없는 값은 어디서도 통과하지 못합니다.
- `<html data-screen="L16" data-screen-id="pow-challenge">` 로 현재 화면을 노출합니다. (Presenter 연결용)
- `sessionStorage` 는 첫 화면의 `이어서 보기` 를 위한 **보조** 수단일 뿐이며, URL 을 덮어쓰지 않습니다.

## 강의 ↔ 체험 왕복

강의 화면은 다음 형태로 체험도구를 엽니다.

```
experience/index.html?from=L07&return=L09#hash
```

| parameter | 뜻 |
|---|---|
| `#hash` | 실행할 체험 종류 (`hash` / `block` / `chain` / `pow`) |
| 경로 | Ethereum 체험만 별도 모듈이다 — `experience/world-computer/index.html?from=L26&return=L27` (hash 없음) |
| `from` | 체험 직전 강의 화면 → 체험도구의 `← 강의로 돌아가기` |
| `return` | 체험 후 이어서 진행할 강의 화면 → 체험도구의 `강의 계속하기 →` |

- 복귀 위치의 기준값은 URL parameter 입니다.
- `return` / `from` 은 `L01 ~ L37` 만 허용하며, 그 밖의 값(임의 URL 포함)은 무시합니다.
- `return` 이 없으면 체험도구 상단바를 표시하지 않습니다. (체험도구에 직접 접속한 경우)
- `from` 이 없으면 `return` 바로 앞 화면으로 보정합니다.

체험 연결은 다음 다섯 곳입니다. 화면 데이터에는 고정 ID 로 적고, 체험도구에 넘길 때만 번호로 바꿉니다.

| 진입 화면 | 체험 | 복귀 화면 |
|---|---|---|
| L07 `hash-question` Hash — 기록의 지문 | `hash` | L08 `hash-meaning` |
| L09 `block` Block이란 무엇일까? | `block` | L10 `chain` |
| L11 `tamper` 하나를 바꾸면? | `chain` | L12 `centralized-chain` |
| L16 `pow-challenge` ‘00’ 을 먼저 찾아라 | `pow` | L17 `pow-interpret` |
| L26 `state-experience` 실습 ③ 디지털 티켓 판매기 | `world-computer` (별도 모듈) | L27 `state-interpret` |

Ethereum 체험만 별도 모듈(`experience/world-computer/`)이고 나머지 넷은 한 도구의 STEP 1~4 입니다.

### 학생은 QR 을 한 번만 찍는다

학생용 QR 은 **첫 체험 화면(L07)에 한 번만** 둡니다.

```
lecture/qr/experience.svg  →  https://blockchain.mrdion.kim/experience/#hash
```

주소는 배포 도메인(`CNAME`)의 학생용 체험 페이지입니다. `screens.js` 의 `SITE_ORIGIN` 에 있습니다.
배포 도메인이 바뀌면 그 값과 QR 파일을 함께 다시 만들어야 합니다.

- L09 · L11 · L16 · L26 에서는 QR 을 다시 띄우지 않습니다. 이미 열어둔 체험 페이지를
  가리키는 한 줄(`joinedHint`)만 둡니다.
- 다섯 체험 중 **PoW 만 다 같이** 합니다. 나머지는 강사가 프로젝터에서 시연하고
  학생 완료를 기다리지 않습니다.
- 강사용 체험 진입(화면 버튼 · Presenter Action)은 그대로입니다. 학생 QR 과 별개입니다.

## 조작

| 입력 | 동작 |
|---|---|
| `→` / `Space` | 다음 화면 |
| `←` | 이전 화면 |
| `Esc` | 목차 열기 / 닫기 |

입력 폼 위에서는 단축키가 동작하지 않습니다. 체험도구에는 강의 단축키를 두지 않습니다.

## 화면 목록

| 화면 | 고정 ID | 원본 | Section | 제목 | 노선 | Bridge | 주요 Action |
|---|---|---:|---|---|---|:-:|---|
| L01 | `familiar-words` | — | 도입 | 어디선가 한 번쯤 들어본 이야기들 … | intro |  | 다음 |
| L02 | `lecture-title` | 1 | 도입 | 블록체인은 왜 ‘블록 체인’ 일까? | intro |  | 다음 |
| L03 | `why-me` | — | 도입 | 제가 오늘 이 이야기를 드리는 이유 | intro |  | 다음 |
| L04 | `simplify-first` | 2 | 도입 | 오늘은 조금 단순하게 설명하겠습니다 | intro |  | 다음 |
| L05 | `ledger-trust` | 3 | 장부에 대한 믿음 | 장부에 대한 믿음은 어디에서 오는가? | intro |  | 다음 |
| L06 | `no-central-authority` | 4 | 장부에 대한 믿음 | “이게 공식 장부입니다”라고 말할 수 있는 신뢰있는 존재가 없다면? | intro |  | 다음 |
| L07 | `hash-question` | 5 | Hash → Block → Chain | Hash — 기록의 지문 | 1 |  | **hash 체험** → hash-meaning 복귀 |
| L08 | `hash-meaning` | — | Hash → Block → Chain | 방금 Hash에서 무엇을 본 걸까? | 1 | ○ | 다음 |
| L09 | `block` | 6 | Hash → Block → Chain | Block이란 무엇일까? | 1 | ○ | **block 체험** → chain 복귀 |
| L10 | `chain` | 7 | Hash → Block → Chain | 왜 Chain 일까? | 1 | ○ | 다음 |
| L11 | `tamper` | 8 | Hash → Block → Chain | 하나를 바꾸면? | 1 |  | **chain 체험** → centralized-chain 복귀 |
| L12 | `centralized-chain` | 9 | Hash → Block → Chain | 그런데 여기까지만이라면? | 1 | ○ | 다음 |
| L13 | `distributed-vs-servers` | 10 | Distributed Ledger → Consensus | 서버가 여러 대면 분산원장일까? | 1 |  | 다음 |
| L14 | `consensus-question` | 11 | Distributed Ledger → Consensus | 장부가 서로 다르면? | 1 |  | 다음 |
| L15 | `consensus-methods` | 12 | Distributed Ledger → Consensus | Consensus 에는 여러 방법이 있습니다 | 1 |  | 다음 |
| L16 | `pow-challenge` | 13 | Proof of Work | ‘00’ 을 먼저 찾아라 | 1 |  | **pow 체험** → pow-interpret 복귀 |
| L17 | `pow-interpret` | 14 | Proof of Work | 방금 ‘어려운 수학문제’를 풀었을까? | 1 | ○ | 다음 |
| L18 | `pow-repeat` | 14 | Proof of Work | 조건을 만족할 때까지 반복해서 시도한다 | 1 |  | 다음 |
| L19 | `pow-proposal` | 15 | Proof of Work | 그래서 먼저 찾으면 무엇을 하나? | 1 |  | 다음 |
| L20 | `pow-verification` | 16 | Proof of Work | 제안했다고 끝이 아니다 | 1 |  | 다음 |
| L21 | `pow-ledger-commit` | 16 | Proof of Work | 제안 ≠ 인정 | 1 |  | 다음 |
| L22 | `pow-chain-security` | — | Proof of Work | 그렇다면 과거 Block 을 바꾸려면? | 1 |  | 다음 |
| L23 | `ledger-line-recap` | 17 | 첫 번째 노선 회수 · 환승 | 장부에 대한 믿음은 어디에서 올까? | 1 |  | 다음 |
| L24 | `ethereum-transition` | 18 | 첫 번째 노선 회수 · 환승 | 기록만 적어야 할까? | transfer |  | 다음 |
| L25 | `state-model` | 19 | Ethereum · World Computer | 컴퓨터가 하는 일을 아주 단순하게 보면 | 2 |  | 다음 |
| L26 | `state-experience` | 20 | Ethereum · World Computer | 실습 ③ 디지털 티켓 판매기 | 2 |  | **world-computer 체험** → state-interpret 복귀 |
| L27 | `state-interpret` | 21 | Ethereum · World Computer | 방금 무엇이 실행되었을까? | 2 | ○ | 다음 |
| L28 | `multi-node-execution` | 22 | Ethereum · World Computer | 한 컴퓨터에서 여러 노드로 | 2 |  | 다음 |
| L29 | `world-computer` | 23 | Ethereum · World Computer | 그래서 World Computer | 2 |  | 다음 |
| L30 | `smart-contract-name` | 25 | Ethereum · World Computer | 방금 본 것이 Smart Contract 입니다 | 2 |  | 다음 |
| L31 | `dapp-reveal` | 26 | Ethereum · World Computer | 그렇다면 DApp 은? | 2 |  | 다음 |
| L32 | `evm-boundary` | 24 | Ethereum · World Computer | 여기서 지도를 조금 더 확대하면… | 2 |  | 다음 |
| L33 | `two-lines-map` | 27 | 두 개의 노선도 | 오늘 만든 두 개의 블록체인 노선도 | both |  | 다음 |
| L34 | `blockchain-close` | 28 | 두 개의 노선도 | 오늘 만든 것은 블록체인의 ‘지하철 노선도’입니다 | both |  | 다음 |
| L35 | `learning-to-building` | — | 에필로그 · 배우고, 해보고, 다시 배우기 | From Learning to Building | epilogue |  | 다음 |
| L36 | `real-network` | — | 에필로그 · 배우고, 해보고, 다시 배우기 | 처음보다 뭐가 좀 보이시나요? | epilogue | ○ | 다음 |
| L37 | `closing` | — | 에필로그 · 배우고, 해보고, 다시 배우기 | 배우고, 해보고, 다시 이해합니다. | epilogue |  | 강의 홈 / 처음부터 |

## 원본 페이지 ↔ 화면 대응

내용을 줄이는 대신 화면을 나눴습니다. 삭제한 콘텐츠는 없습니다.

| 원본 페이지 | 화면 |
|---:|---|
| 1 | L02 |
| 2 | L04 |
| 3 | L05 |
| 4 | L06 |
| 5 | L07 |
| 6 | L09 |
| 7 | L10 |
| 8 | L11 |
| 9 | L12 |
| 10 | L13 |
| 11 | L14 |
| 12 | L15 |
| 13 | L16 |
| 14 | L17, L18 |
| 15 | L19 |
| 16 | L20, L21 |
| 17 | L23 |
| 18 | L24 |
| 19 | L25 |
| 20 | L26 |
| 21 | L27 |
| 22 | L28 |
| 23 | L29 |
| 24 | L32 |
| 25 | L30 |
| 26 | L31 |
| 27 | L33 |
| 28 | L34 |
| — (신규) | L01, L03, L08, L22, L35, L36, L37 |

p24(EVM)은 v2.2 에서 화면 위치가 L32 로 내려갔습니다.
World Computer → Smart Contract → DApp 을 먼저 지나고 마지막에 EVM 경계를 긋습니다.

## 설명 구조 표현 요소

원본 PDF 의 비교·인과·공간 관계를 살리기 위한 표현들이다. 모든 것을 흰 카드로 만들지 않는다.

| helper | 쓰는 곳 | 표현하는 관계 |
|---|---|---|
| `conclusion` | 원본 하단 결론 | 결론을 작은 note 가 아니라 본문급으로 |
| `bridge`(화면 필드) | L08 · L09 · L10 · L12 · L17 · L27 · L36 | 체험 직후 `방금 한 일` 회수 |
| `recall` | L18 · L21 · L22 · L32 | 앞 화면 맥락 회수 |
| `nextHint` | L08 · L20 | 다음 화면 질문 예고 |
| `wordCloud` | L01 | 들어는 본 말들이 떠 있는 모양 — 설명하지 않는다 |
| `observations` | L08 | 체험에서 본 것 네 칸 |
| `loopFlow` | L18 | 조건을 만족할 때까지 되돌아가는 반복 |
| `miniContrast` | L17 | 찾기 ↔ 검증처럼 짧은 두 칸 대비 |
| `causalFlow` + `checkList` | L20 | 입력 → 검사 → 결과 |
| `ledgerCopies` | L21 | 같은 Block 이 각자의 장부에 |
| `rewriteRace` | L22 | 과거를 다시 쓰는 쪽 ↔ 계속 앞으로 가는 쪽 |
| `routeWithRoles` | L23 | 개념을 잇는 노선 + 각 역의 역할 |
| `treeOrg` / `meshOrg` / `orgCompare` | L13 | 중앙 트리 ↔ 분산 네트워크 |
| `gather` | L09 | 흩어진 거래가 Block 안으로 |
| `branchTree` | L15 | 상위 개념 → 하위 방식 |
| `changeTrail` | L11 | 변경이 어디까지 번지는가 |
| `mapCompare` | L04 | 같은 역을 실제 지도 ↔ 노선도로 두 번 그려 대비 |
| `simplifyExample` | L04 | ‘단순화란 무엇인가’를 여는 예시와 되묻는 질문 |
| `closingMessage` | L34 | 키워드 나열과 당부를 한 흐름으로 |
| `presenterCard` | L03 | 누가 이 이야기를 하는가 |
| `networkPreview` | L03 · L36 | 실제 분산원장 화면 — 처음에 보여주고 마지막에 회수 |
| `numberedCards` | L06 | 중앙 관리자가 없을 때 생기는 세 가지 문제 |
| `toolThumbs` | L35 | 오늘 쓴 체험도구를 한눈에 |
| `cycleFlow` | L35 | 배운다 → 해본다 → 막힌다 → 다시 배운다 |
| `boundaryStack` | L32 | 층을 쌓다가 오늘 강의의 경계에서 멈춘다 |

`converge` 와 `sharedNodes` 는 정의만 남아 있고 지금은 쓰는 화면이 없습니다.

`networkPreview` 는 실제 Dashboard(`dlt.mrdion.kim/lecture` · LIVE DISTRIBUTED LEDGER)의 구성을
그대로 옮겨 그립니다. 캡처 이미지가 아니라 화면으로 그리는 이유는 프로젝터에서 글자가 살아 있어야 하기 때문입니다.
표시 값(Block Height · 최근 블록 다섯 개)은 `screens.js` 의 `NETWORK_SNAPSHOT` 한 곳에 있고,
고치면 L03·L36 에 함께 반영됩니다. 블록의 `parent` 는 앞 블록 `hash` 에서 계산하므로 따로 적지 않습니다.

## Presenter View — 강사용 제어화면

```
lecture/presenter.html     강사 노트북 화면
lecture/index.html         프로젝터 화면 (Stage)
```

Windows 디스플레이를 **확장(Extend)** 으로 두고, Presenter 는 노트북에,
Stage 는 프로젝터 쪽 창에 둡니다. Presenter 의 `[Stage 열기]` 를 누르면
Stage 가 새 창으로 열립니다. 그 창을 프로젝터로 옮기고 전체화면(F11)으로 쓰면 됩니다.

### 한 화면에서 보는 것

| 자리 | 내용 |
|---|---|
| 위 | 지금 화면 번호·제목 · 경과시간 / 목표 누적 / 차이 · Stage 연결 상태 |
| 가운데 왼쪽 | **CURRENT** — 실제 Stage 를 그대로 축소한 미리보기 |
| 가운데 오른쪽 | **NEXT** — 다음 화면 미리보기 (마지막에서는 ‘강의 종료’) |
| 가운데 아래 | **SPEAKER NOTES** — SCRIPT / CUE / CAUTION |
| 아래 | 이전 · 현재 위치 · 다음 · 목차 · 체험 · Network |

미리보기는 별도로 만든 축소 UI 가 아니라 **실제 Stage 를 `?preview=1` 로 띄운 것**입니다.
그래서 프로젝터에 나갈 화면과 언제나 같습니다.
미리보기 안에서는 저장·단축키·연결이 모두 꺼져 있어, 눌러도 실제 강의가 움직이지 않습니다.

대본·다음 화면·시간·강사용 버튼은 Presenter 에만 있습니다. 프로젝터에는 나가지 않습니다.

### 단축키

| 입력 | 동작 |
|---|---|
| `→` / `Space` | 다음 |
| `←` | 이전 |
| `G` | 목차 |
| `N` | 실제 Network 보기 (L36 에서만) |
| `Esc` | 목차 닫기 |

체험 시작에는 단축키를 두지 않았습니다. 강의 중 실수로 열리면 안 되기 때문입니다.

### 두 창을 잇는 방법

`lecture-sync.js` 의 `BroadcastChannel('blockchain-lecture')` 하나가 전부입니다.
외부 서버도 WebSocket 도 쓰지 않습니다.

| 명령 | 방향 | 뜻 |
|---|---|---|
| `NEXT` / `PREV` / `GOTO` | Presenter → Stage | 화면 이동 |
| `OPEN_EXPERIENCE` | Presenter → Stage | 체험도구 열기 |
| `OPEN_NETWORK` | Presenter → Stage | 실제 Network 열기 |
| `RETURN_FROM_DEMO` | Presenter → Stage·체험도구 | 체험·Demo 끝내고 복귀 |
| `READY` | 양쪽 | 창이 열렸다 |
| `STATE_SYNC` | Presenter → Stage | 지금 여기다 |
| `STAGE_STATE` | Stage·체험도구 → Presenter | 지금 이것을 띄우고 있다 |

명령에는 번호가 아니라 **고정 ID** 를 싣습니다.

- 늦게 열린 쪽이 상대 위치를 따라갑니다. Stage 를 나중에 열면 Presenter 위치로 맞춰집니다.
- Stage 에서 직접 넘겨도(버튼·단축키·목차) Presenter 가 따라옵니다.
- 새로고침하면 `localStorage` 의 `lecture:current-screen` 등으로 위치와 시간을 되살립니다.
  채널이 살아 있으면 언제나 채널이 우선입니다.
- 체험도구도 이 채널을 듣습니다. Presenter 의 `[체험 종료 · 강의 계속]` 한 번으로 강의로 돌아옵니다.
  체험 내용 자체는 건드리지 않았습니다.
- 외부 Dashboard 는 우리 코드가 아니라 채널이 닿지 않습니다. 그래서 Demo 복귀는
  `[Stage 열기]` 로 연 창 손잡이로 처리합니다. Stage 를 직접 연 경우에는
  `[Demo 종료]` 가 Stage 창을 새로 열 수 있습니다.

### 시간

`presenter-notes.js` 의 `targetSeconds` 를 누적해 **이 화면에 도착했어야 하는 시각**을 계산합니다.
전체 목표는 76:15 입니다. 조금 늦어도 붉은 경고나 깜빡임을 쓰지 않습니다 — `+01:12` 처럼만 적습니다.
`[강의 시작]` 을 눌러야 시계가 갑니다. `[일시정지]` / `[초기화]` 는 보조입니다.

### 화면 크기

1920×1080 · 1600×900 · 1366×768 에서 스크롤 없이 들어갑니다.
Presenter 는 강의용 PC 전용 화면입니다. 모바일 대응은 하지 않았습니다(Stage 는 그대로 대응합니다).

## Network Demo

강의 화면에는 강사용 control 을 두지 않습니다. Demo 는 Presenter 에서만 시작합니다.

- 실제 Dashboard 는 `https://dlt.mrdion.kim/lecture` 입니다. `screens.js` 의 `real-network`
  화면 `demo.url` 에 들어 있고, 비우면 Presenter 가 `Network Demo URL 미설정` 으로 표시합니다.
- Presenter 없이 확인할 때는 콘솔에서 아래를 쓸 수 있습니다.

```js
window.lectureCommand('OPEN_NETWORK')       // 프로젝터 화면이 Dashboard 로 바뀐다
window.lectureCommand('RETURN_FROM_DEMO')   // demo.returnTo — closing 화면으로 돌아온다
```

- Demo 대본(Node → Block → Block Height → Transaction → Validator → 회수)과 2분 제한은
  `presenter-notes.js` 의 `PRESENTER_MODES['network-demo']` 에 있습니다.

## L36 실시간 분산원장 Dashboard

L36(`real-network`)의 분산원장 재현에 **지금 실제로 돌아가는 원장**의 값을 채웁니다.
화면을 나가지 않고 숫자가 올라가는 것을 그대로 보여줄 수 있습니다.

이 페이지가 원장(RPC)을 직접 부르지 않습니다. 읽기 전용 Cloudflare Worker(`lecture-live/`)가
원장을 2초에 한 번 보고 정리해 둔 상태를 받아 옵니다. iframe 도, 다른 origin 과의 메시지
교환도 없습니다.

```
분산원장 공개 RPC  →  Cloudflare Worker (lecture-live)  →  L36 (이 페이지가 직접 그린다)
```

### 언제 조회하나 — PC2 모드로 L36 에 머무는 동안만

| 상황 | 보이는 것 |
|---|---|
| 일반 진행 (PC2 아님) | 지금까지와 똑같은 **정적 재현**. Worker 로도 원장으로도 요청이 한 건도 나가지 않는다 |
| PC2 (`?mobile-sync=1`) | L36 에 들어오면 2초마다 Worker 에 묻고 숫자를 바꾼다. L36 을 떠나면 타이머와 진행 중인 요청을 모두 거둔다. 탭이 가려져 있으면 쉰다 |
| 미리보기 (`?preview=1`) | 정적 재현. PDF 는 언제 뽑아도 같은 그림이어야 한다 |

강의 사이트는 공개돼 있어 **아무나 L36 을 열 때마다** 요청이 나가게 둘 이유가 없습니다.
그래서 실제로 강의를 진행 중인 화면에서만 켭니다. 시청자가 몇 명이든 원장이 받는 부하는
Worker 조회기 1개뿐입니다(Worker 가 같은 2초 안의 요청을 하나로 합칩니다).
L36 에 한 시간 넘게 머물면 조회를 스스로 멈춥니다 — Workers Free 플랜의 요청 한도는
모바일 대본 중계와 계정 단위로 함께 쓰기 때문입니다.

### 무엇이 바뀌나

정적 재현의 칸(Consensus · Validators · Quorum · BLOCK HEIGHT · 최근 Block 5개의 번호 ·
Hash · Parent · Tx)에 실제 값을 **제자리에서** 씁니다. DOM 을 바꿔 끼우지 않으므로
칸 높이가 흔들리지 않습니다. 주소 표시줄 오른쪽에 상태가 붙습니다.

| 표시 | 뜻 |
|---|---|
| `LIVE · 14:02:11` | 원장 응답 정상, 높이가 올라가는 중 |
| `갱신 지연 · 마지막 Block n초 전` | 원장은 응답하지만 10초 넘게 새 Block 이 없음. 숫자는 맞다 |
| `원장 응답 없음 · 마지막 갱신 시각` | Worker 가 원장에서 값을 못 받는 중. 마지막 값을 그대로 둔다 |
| `조회 실패 · 마지막 갱신 시각` | 이 페이지가 Worker 에 닿지 못함(네트워크·503). 즉시 LIVE 표시를 거두고 마지막 값을 둔다 |
| `… · Block 연결 미확인` | Worker 가 5개 Block 의 parent → hash 연결을 확인하지 못함. 화살표 대신 `?` 를 그린다 |

시각은 모두 브라우저의 '지금' 이 아니라 **Worker 가 원장에서 값을 받은 시각(`rpcAt`)** 입니다.
Worker 가 모르는 값(Validator · Quorum · Consensus 가 null)은 정적 예시의 숫자를 남기지 않고 `—` 로 비웁니다.

### 실패하면 어떻게 되나

처음 값이 **10초** 안에 오지 않으면, 또는 한 번 붙은 뒤 **10초(5회) 연속** 실패하면
조회를 멈추고 정적 재현의 글자로 되돌립니다. 이때 오른쪽 위에
`정적 예시 · 실시간 조회 불가` 라벨이 붙습니다 —
**멈춘 그림을 살아 있는 것처럼 보여주지 않기 위해서입니다.**

강의는 어느 쪽이든 그대로 이어집니다. 강사가 할 일은 없습니다.
`전체 Dashboard 열기 ↗` 링크는 실시간 성공 여부와 관계없이 남겨 둡니다.

### 서버 쪽에 필요한 것

분산원장 운영 서버(소스·Caddy·Besu)에는 **아무 변경도 필요 없습니다.** Worker 는 이미
공개돼 있는 읽기 전용 RPC 경로를 브라우저와 같은 방식으로 부를 뿐입니다.
Worker 의 배포·주소는 `lecture-live/README.md` 를 보세요.

### 주소

| | |
|---|---|
| 상태 조회 (Worker) | `screens.js` 의 `NETWORK_LIVE_API` — `https://lecture-live.mrdion.kim/v1/chain-status` (Custom Domain 승인 뒤 확정) |
| 전체 Dashboard | `https://dlt.mrdion.kim/lecture` (`NETWORK_SNAPSHOT.url`) |

로컬 확인: `lecture-live/README.md` 의 "로컬 검증" — `?live-api=` 는 **localhost 에서 연
페이지에서만** 받습니다. PC2 모드(`?mobile-sync=1`)는 화면 ID 를 중계에 발행하므로, 로컬에서는
반드시 `&relay=http://127.0.0.1:8899`(로컬 중계)를 함께 붙여 **운영 중계 Worker 에 발행되지 않게** 합니다.

## 화면 크기

프로젝터를 1순위로 본다. 큰 글자는 화면 폭과 **높이**를 함께 보고(`min(vw, vh)`),
낮은 해상도에서는 여백만 줄인다. 콘텐츠는 줄이지 않는다.

| 해상도 | 37개 화면 중 세로 스크롤이 생기는 화면 |
|---|---|
| 1920×1080 | 0개 |
| 1366×768 | 0개 |
| 1280×720 | 0개 |

## 노트북 없이 진행하기 — PC2 모드와 휴대폰 대본

개인 노트북을 가져가지 않고 **강의장 PC(PC2) + 휴대폰**으로 진행하는 방식입니다.
기존 Presenter 방식과 병행할 수 있고, 한 강의에서 둘을 같이 쓰지는 않습니다.

| 누가 | 주소 | 하는 일 |
|---|---|---|
| 강의장 PC2 | `…/lecture/index.html?mobile-sync=1#/L01` | 학생 화면만 전체화면. 현재 화면 ID 를 발행 |
| 강사 휴대폰 | `…/lecture/mobile/` | 현재 슬라이드의 대본만 크게 표시 |
| 일반 수강생 | `…/lecture/index.html#/L01` | 기존 그대로. 중계에 참여하지 않음 |
| 기존 Presenter | `…/lecture/presenter.html` | 기존 로컬 연동 그대로 |

PC2 주소는 강사만 쓰는 북마크입니다. 접근 통제가 아니라 구분일 뿐입니다.
학생용 홈·목차·QR 에는 휴대폰 대본 링크를 넣지 않았습니다.

### 어떻게 이어지나

```
PC2 (학생 화면)  ──화면 복제──  빔프로젝터
      │  PUT /v1/current-screen  {"screenId":"hash-meaning"}
      ▼
   중계 (마지막 화면 ID 하나만 보관)
      ▲
      │  GET /v1/current-screen
   휴대폰 (screens.js + presenter-notes.js 로 대본 표시)

  ※ 휴대폰 → PC2 제어 명령 없음
  ※ 대본·제목·번호는 중계로 보내지 않음
```

- PC2 는 화면이 바뀔 때, 그리고 5초마다 같은 ID 를 다시 보냅니다(생존 신호).
- 휴대폰은 1.5초마다 최신 ID 를 조회합니다. 화면이 보이는 동안에만 돕니다.
- 중계 상태가 **45초** 넘게 갱신되지 않으면 '연동 중'으로 표시하지 않습니다.
- 휴대폰 조회가 실패해도 **8초**까지는 '연동 중'을 유지합니다.
  모바일 데이터에서 요청 하나쯤 실패하는 일은 흔한데, 그때마다 '끊김'이 깜빡이면
  강의 중에 오히려 방해가 되기 때문입니다. 유예가 지나면 정직하게 끊김으로 넘어갑니다.

> 브라우저는 창이 뒤로 가면 타이머를 최대 1분까지 늦춥니다. PC2 를 전체화면으로 두면
> 문제가 없지만, 다른 창으로 잠깐 넘어가면 생존 신호가 늦어질 수 있습니다.
> 45초 한도는 그런 짧은 전환을 견디기 위한 값이고, 더 오래 가려 있었더라도
> PC2 가 다시 보이는 순간 바로 재발행해서 1~2초 안에 복구됩니다.
- **PC2 에는 중계를 읽는 경로가 없습니다.** 휴대폰·다른 수강생·중계 오류로
  PC2 슬라이드가 움직이는 일은 구조적으로 생기지 않습니다.
- PC2 모드에서는 기존 Presenter 채널(BroadcastChannel)에 참여하지 않습니다.

### 휴대폰 화면

대본 읽기 하나만 최적화했습니다. 학생용 슬라이드를 넣지 않았습니다.

- 대본 기본 23px, 줄간격 1.62. `A− / A+` 로 18~32px, 기기에 저장됩니다.
- 원문 줄바꿈과 빈 줄을 그대로 보여줍니다. 요약하거나 고치지 않습니다.
- `진행 큐` · `주의사항`은 접힌 상태로 두고, 없는 화면에서는 아예 표시하지 않습니다.
- 상·하단은 고정하고 대본만 스크롤합니다. 같은 화면이 반복 수신되어도
  읽던 위치와 펼침 상태가 그대로 남습니다.
- 하단 `이전 / Lxx 이동 / 다음`은 **휴대폰 대본만** 바꿉니다. PC2 에는 영향이 없습니다.

| 상태 | 표시 | 동작 |
|---|---|---|
| 정상 | `PC2 연동 중 · Lxx` | PC2 를 따라갑니다 |
| 최초 확인 전 | `PC2 연결 대기` | 마지막으로 보던 대본 또는 L01. 수동 이동 가능 |
| 끊김 | `연동 끊김 · 수동 이동 가능` | 마지막 대본 유지. 복구되면 최신 PC2 위치로 자동 복귀 |
| 연결 중 수동 탐색 | `수동 보기 · PC2는 Lxx` | `PC2 따라가기` 를 누르면 복귀 |
| 중계 주소 없음 | `단독 사용` | 대본 읽기와 수동 이동만. 강의에는 지장 없음 |

잠금 해제·새로고침·네트워크 재접속 시에는 자동 따라가기로 돌아옵니다.
최신 ID 를 받기 전에는 보던 대본을 지우지 않습니다.

### 체험도구에 다녀올 때

체험도구의 복귀 주소(`강의 계속하기 →`)에는 query 가 붙지 않습니다.
그래서 PC2 모드를 **그 탭에 기억**해 둡니다. 체험에 다녀와도 발행이 이어집니다.

- `sessionStorage` 라서 같은 탭 안에서만, 탭을 닫을 때까지만 남습니다.
- 끄려면 `?mobile-sync=0` 으로 열면 됩니다. 기억도 함께 지워집니다.
- 체험도구 쪽 복귀 흐름은 건드리지 않았습니다.

### 오프라인

`lecture/mobile/sw.js` 가 대본 화면의 정적 자원만 캐시합니다.
범위를 `/lecture/mobile/` 로 묶어 두어 **학생 Stage · Presenter · 체험도구는
이 서비스워커의 제어를 받지 않습니다.** 중계 API 는 캐시하지 않습니다.

한 번 온라인으로 열어 두면, 인터넷이 끊긴 상태에서 새로고침하거나 다시 열어도
대본을 읽고 수동으로 넘길 수 있습니다. 브라우저가 저장 데이터를 지운 경우는 보장되지 않습니다.
`mobile/` 안의 파일을 고치면 `sw.js` 의 `CACHE` 버전을 올려야 합니다.

### 중계 주소 설정

중계 주소는 `lecture/mobile-sync.js` 의 `MOBILE_RELAY_BASE` 에 들어 있습니다.

```
https://lecture-sync.mrdion.kim
```

페이지 단위로 덮어쓰려면 `lecture/mobile/index.html` 의
`<meta name="lecture-relay" content="…">` 를 씁니다.
비우면 PC2 발행과 휴대폰 따라가기만 꺼지고 나머지는 전부 정상입니다.

중계는 Cloudflare Workers **Free** 플랜 + SQLite Durable Object 로 돌아갑니다.
배포·한도·비용은 `relay/README.md` 를 보세요.

### 현장 순서

강의 전
1. PC2 와 빔프로젝터를 화면 복제로 연결합니다.
2. PC2 에서 `?mobile-sync=1` 주소를 열고 L01 을 띄운 뒤 전체화면(F11)으로 둡니다.
3. 휴대폰에서 `lecture/mobile/` 을 열고 `PC2 연동 중 · L01` 을 확인합니다.
4. PC2 에서 L02 → L03 → L01 로 움직여 휴대폰이 따라오는지 봅니다.
   휴대폰에서 번호 이동을 해도 PC2 가 그대로인지 확인한 뒤 `PC2 따라가기` 를 누릅니다.
5. 연동이 안 되면 강의를 미루지 말고 휴대폰을 수동 이동으로 씁니다.

강의 중
- PC2 에서 `→` / `Space` / 하단 버튼으로 넘깁니다. 휴대폰은 따라옵니다.
- 끊기면 PC2 는 그대로 진행하고 휴대폰은 이전/다음/번호 이동을 씁니다.
- 체험·외부 데모로 나갔다가 `?mobile-sync=1` 주소로 돌아오면 자동으로 다시 맞춰집니다.

강의 종료
- L37 을 띄우고 마칩니다. PC2 를 닫으면 중계 상태는 20초 뒤 만료됩니다.
  별도 종료 조작은 필요 없습니다.

### 리허설 검증 — 어디까지 확인했나

실제 강의장 PC + 실제 휴대폰으로 **R1~R7 · R11 · R12 를 확인**했습니다.
연동·따라가기·수동 보기·체험 왕복이 모두 정상이었습니다.

**R8~R10(휴대폰 단절 · 복구 · PC2 단절)은 실제 기기에서 해보지 않았습니다.**
테스트가 번거로워 사용자 판단으로 생략했습니다. 다만 같은 동작을
자동 테스트가 실제 Cloudflare 런타임 상대로 브라우저 수준까지 확인하고 있습니다
(`T07` 휴대폰 단절 · `T08` PC2 단절 · `T11b` 일시적 실패 유예).
남은 불확실성은 '그 휴대폰, 그 통신망에서도 같은가' 입니다.

`MOBILE_RELAY_STAGE` 는 `'production'` 이고 `테스트` 표시는 떼었습니다.
나중에 아래 셋만 해보시면 그 불확실성도 사라집니다 — 2분이면 됩니다.

| # | 확인할 것 | 통과 기준 |
|---|---|---|
| R1 | PC2 를 `?mobile-sync=1` 주소로 열고 F11 전체화면 | 학생 화면만 보이고 대본·연동 UI 가 없다 |
| R2 | 휴대폰에서 `lecture/mobile/` 을 연다 | `PC2 연동 중 · L01` 이 뜬다 |
| R3 | PC2 에서 L02 → L03 → L01 로 이동 | 휴대폰이 3초 안에 같은 대본으로 따라온다 |
| R4 | 키보드 `→` / `Space` / 하단 버튼 / 목차로 이동 | 어느 경로든 따라온다 |
| R5 | 휴대폰을 잠갔다가 그 사이 PC2 를 여러 장 넘기고 잠금 해제 | 중간 화면을 거치지 않고 현재 화면으로 바로 맞춰진다 |
| R6 | 휴대폰에서 `다음` 을 눌러 앞질러 본다 | PC2 는 그대로. `수동 보기 · PC2는 Lxx` 와 `PC2 따라가기` 가 보인다 |
| R7 | `PC2 따라가기` 를 누른다 | 현재 PC2 대본으로 돌아온다 |
| R8 | 휴대폰을 비행기 모드로 | `연동 끊김 · 수동 이동 가능`. 이전/다음/번호 이동이 된다 |
| R9 | 비행기 모드를 끈다 | 최신 PC2 위치로 자동 복귀한다 |
| R10 | PC2 의 인터넷만 끊고 화면을 넘겨 본다 | PC2 이동이 느려지거나 멈추지 않는다. 오류 팝업이 없다 |
| R11 | 한 화면에 1분 이상 머문다 | `PC2 연동 중` 이 유지되고 읽던 위치가 초기화되지 않는다 |
| R12 | 긴 대본(L35)에서 스크롤하고 `A+` 로 키워 본다 | 스크롤·글씨 크기가 유지된다 |

R8~R10 이 실강에서 가장 중요합니다. **중계가 죽어도 PC2 강의는 그대로 진행되고,
강사는 휴대폰에서 수동으로 대본을 넘길 수 있어야 합니다.**

### 연결이 끊겼을 때

수동 이동(`이전` / `Lxx 이동` / `다음`)은 없애지 않습니다. 상시 대비책입니다.

- 끊긴 동안의 수동 이동은 '따라가기 의도'를 유지합니다.
  연결이 돌아오면 묻지 않고 최신 PC2 위치로 복귀합니다.
- 연결이 살아 있는 동안의 수동 이동만 '임시 수동 보기'가 되고,
  `PC2 따라가기` 를 눌러야 돌아옵니다.
- 잠금 해제·새로고침·네트워크 재접속 시에는 자동 따라가기로 복구됩니다.

### 알려진 한계

- 인증이 없습니다. 주소를 아는 사람은 대본을 보거나 중계에 발행할 수 있습니다.
  쓰기 제한은 이번 범위에서 제외했습니다(`relay/README.md` 참고).
  다만 PC2 에는 수신 경로가 없어 중계 변조로 **강의 화면이 바뀌지는 않고**,
  휴대폰은 수동 이동으로 계속 진행할 수 있습니다.
- 실습도구·외부 Network Dashboard·MetaMask 상태는 연동하지 않습니다.
  체험도구 안에서 무엇을 하는지는 휴대폰에 전해지지 않고, 대본은 체험 진입 화면에 머뭅니다.
  체험을 마치고 `강의 계속하기 →` 로 돌아오면 그 화면부터 다시 따라옵니다.
- 강의실 하나·PC2 하나를 전제합니다.

## 콘텐츠를 고칠 때

원본 문구는 전부 `screens.js` 안에 있습니다. 화면 컴포넌트에는 문구를 두지 않습니다.
새 화면 유형이 필요하면 `screens.js` 상단의 helper(`duo` / `chainDiagram` / `flow` 등)를 늘리고,
스타일은 `lecture.css` 에 같은 이름으로 추가합니다.
