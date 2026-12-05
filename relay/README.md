# 강의 대본 중계 (PC2 → 휴대폰)

강의장 PC(PC2)가 지금 띄우고 있는 **화면 고정 ID 하나**만 보관했다가
강사 휴대폰이 읽어 가게 해 주는 아주 작은 서비스다.

- 보관하는 것: `screenId` 하나와 운영 메타데이터(갱신 시각·순번)
- 보관하지 않는 것: 대본, 제목, 화면 번호, 사용자·기기 정보, 이력
- 방향: PC2 → 중계 → 휴대폰. **휴대폰에서 PC2 로 가는 경로는 없다.**

중계가 죽어도, 주소가 비어 있어도 학생용 강의 화면은 그대로 진행된다.

## API

```
PUT /v1/current-screen
  헤더  content-type: application/json
        x-pub-epoch: <발행 문서의 수명 식별자>
        x-pub-seq:   <그 문서 안에서의 순번>
  본문  {"screenId":"hash-meaning"}
  응답  200 {"screenId":"..."}        받아들임
        409 {"screenId":"..."}        더 새 상태가 이미 있음(정상)
        400                           알 수 없는 ID / 잘못된 본문
        429                           과도한 요청

GET /v1/current-screen
  응답  200 {"screenId":"hash-meaning"}
        헤더 x-screen-age-ms: 1234     서버 기준 경과 시간
             x-screen-fresh:  1 | 0    1 이면 PC2 가 살아 있다고 봐도 되는 상태
        204                            아직 아무도 발행하지 않음
```

순번·신선도는 **본문에 섞지 않는다.** 본문의 강의 데이터는 `screenId` 하나뿐이다.

### 오래된 요청이 최신을 덮지 않는 법

`epoch`(문서 수명) → `seq`(문서 내 순번) 순으로 비교해 더 새 것만 받아들인다.
PC2 를 새로고침하면 `epoch` 가 커지므로, 직전 문서의 늦은 요청은 거부된다(409).
Durable Object 가 요청을 직렬화하므로 읽고-쓰는 사이에 다른 요청이 끼어들 수 없다.

### 신선도

서버 시각으로만 판정한다(휴대폰 시계 오차와 무관). 기본 20초.
PC2 는 5초마다 같은 ID 를 다시 보내 살아 있음을 알린다.
중계에 접속되더라도 `x-screen-fresh: 0` 이면 휴대폰은 '연동 중'으로 표시하지 않는다.

## 허용 ID 목록

`src/screen-ids.js` 는 **생성물**이다. 직접 고치지 않는다.

```bash
node relay/tools/gen-screen-ids.mjs          # lecture/screens.js 에서 다시 생성
node relay/tools/gen-screen-ids.mjs --check  # 어긋나면 실패 (검증 스위트에 포함)
```

화면을 추가·변경하면 생성을 다시 돌려야 한다. 돌리지 않으면 `--check` 가 막는다.

## 배포

Workers **Free** 플랜에서 동작한다. 유료 전환이나 결제수단 등록이 필요 없다.
설정은 `wrangler.toml` 에 이미 승인된 값으로 들어 있다(Worker 이름 `lecture-sync`,
Custom Domain `lecture-sync.mrdion.kim`, SQLite 기반 Durable Object).

```bash
cd relay
npx wrangler login      # 브라우저가 열리고 Cloudflare 계정으로 승인
npx wrangler deploy
```

배포하면 Cloudflare 가 다음을 만든다.

| 리소스 | 내용 |
|---|---|
| Worker | `lecture-sync` |
| Durable Object | `ScreenState` (SQLite, migration tag `v1`) |
| Custom Domain | `lecture-sync.mrdion.kim` — DNS 레코드 1건과 인증서를 Cloudflare 가 생성 |

`mrdion.kim` 의 **기존 DNS 레코드는 건드리지 않는다.** `lecture-sync` 하위도메인만 추가된다.
배포 전에 같은 이름의 레코드가 이미 있는지 확인하는 것이 안전하다.

> 공식 문서 기준:
> "Durable Objects are available both on Workers Free and Workers Paid plans.
> **Workers Free plan: Only Durable Objects with SQLite storage backend are available.**"

### 무료 한도와 실제 사용량

| 항목 | Free 한도 | 강의 1회(85분) 예상 |
|---|---|---|
| DO 요청 | 100,000 / 일 | 약 4,400 (PC2 발행 1,020 + 휴대폰 조회 3,400) |
| DO 기간 | 13,000 GB-s / 일 | 약 640 GB-s |
| SQL rows written | 100,000 / 일 | 약 1,000~4,000 |
| SQL 저장 | 5 GB | 레코드 1건 |

하루 여러 강의도 여유가 있다. 다만 PC2 를 하루 종일 켜 두면 heartbeat 가 계속 쌓여
쓰기 한도(100,000행/일)에 근접할 수 있으므로, 강의가 끝나면 PC2 탭을 닫는 편이 좋다.
한도를 넘으면 요청이 실패할 뿐 과금으로 넘어가지 않는다(`[limits] cpu_ms` 도 걸어 두었다).

## 로컬 검증

배포 없이 같은 계약을 재현한다.

```bash
node relay/tools/local-relay.mjs 8899
# PC2    …/lecture/index.html?mobile-sync=1&relay=http://127.0.0.1:8899#/L01
# 휴대폰 …/lecture/mobile/index.html?relay=http://127.0.0.1:8899
```

`?relay=` 는 **localhost 에서 연 페이지에서만** 받는다. 운영 도메인에서는 무시된다.
로컬 중계에는 테스트 전용 통로(`/__test/reset`, `/__test/age`, `/__test/state`)가 있다.
운영 Worker 에는 없다.

## 현재는 테스트 단계다

지금은 **주소를 아는 누구나 발행(PUT)할 수 있다.** 정식 운영이 아니다.
휴대폰 대본 화면 상단에 `테스트` 표시가 뜨도록 해 두었다
(`lecture/mobile-sync.js` 의 `MOBILE_RELAY_STAGE = 'test'`).

영향 범위는 **'휴대폰에 엉뚱한 대본이 보인다'까지**다.
PC2 에는 중계를 읽는 경로가 없어서 강의 화면 자체는 바뀌지 않는다.

## 쓰기 권한 제한 — 제안 (아직 적용 안 함)

읽는 쪽(대본 조회) 로그인은 나중 과제로 두고, **쓰기만** 막는 방안이다.
셋 다 계정 관리가 필요 없다. 권장은 A 다.

### A. 발행 키 (권장)

PUT 에만 비밀 키를 요구한다. GET 은 그대로 열어 둔다.

```
PC2  →  PUT /v1/current-screen   x-publish-key: <키>
휴대폰 →  GET /v1/current-screen   (키 없음, 그대로)
```

- 키는 저장소에 넣지 않는다. `npx wrangler secret put PUBLISH_KEY` 로 Worker 에만 둔다.
- PC2 는 북마크 주소의 `&key=…` 로 한 번 받고, 받은 즉시
  `history.replaceState` 로 주소창에서 지우고 그 브라우저에 기억시킨다.
  → 프로젝터에 키가 비치지 않고, 다음부터는 주소에 키가 없어도 된다.
- 키가 틀리면 Worker 가 `401` 을 돌려주고 기존 상태는 그대로 둔다.
- 강의장 PC 를 바꾸거나 키가 샜다고 판단되면 `wrangler secret put` 으로 교체하면 끝이다.

작업량: Worker 10줄 내외 + `mobile-sync.js` 발행자 쪽 15줄 내외. 비용 없음.

한계: 강의장 PC 에 키가 남는다. 공용 PC 라면 강의 후 브라우저 데이터를 지우거나
키를 주기적으로 교체하는 편이 좋다.

### B. Cloudflare Access 로 PUT 경로만 보호

Zero Trust 무료 플랜(50명까지)으로 `/v1/current-screen` 의 PUT 만 정책을 건다.
키 관리가 사라지는 대신 PC2 에서 한 번 로그인해야 한다.
읽는 쪽 로그인을 나중에 검토하기로 한 만큼, 그때 같이 보는 편이 자연스럽다.

### C. 강의 세션 코드

강의 시작 때 PC2 가 임의의 코드로 세션을 열고, 이후 그 코드를 가진 발행만 받는다.
키를 미리 나눠 둘 필요가 없지만, 휴대폰에도 코드를 한 번 넣어야 해서 손이 하나 는다.

### 적용하면 바뀌는 것

`MOBILE_RELAY_STAGE` 를 `'production'` 으로 바꾸면 휴대폰의 `테스트` 표시가 사라진다.
그 전까지는 테스트로 본다.

## 한계 (현재 범위)

- 인증이 없다(위 '쓰기 권한 제한' 참고). 직접 링크·CORS·무작위 경로는 권한 통제가 아니다.
- 다만 **PC2 에는 중계를 읽는 경로가 없다.** 중계를 변조해도 PC2 화면은 바뀌지 않는다.
  영향 범위는 '휴대폰에 엉뚱한 대본이 보인다'까지다.
- 강의실 하나·PC2 하나를 전제한다. 복수 강의실은 범위 밖이다.
