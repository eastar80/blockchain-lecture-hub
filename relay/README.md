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

## 배포 (아직 수행하지 않음)

Cloudflare 계정·과금·도메인 확인이 필요하므로 **이 저장소 작업에서는 배포하지 않았다.**
배포할 때는 다음 순서로 한다.

```bash
cp relay/wrangler.toml.example relay/wrangler.toml   # ALLOWED_ORIGINS 확인
cd relay && npx wrangler deploy
```

배포 후 받은 주소를 **두 곳**에 넣는다.

1. `lecture/mobile-sync.js` 의 `MOBILE_RELAY_BASE`
2. 또는 `lecture/mobile/index.html` 의 `<meta name="lecture-relay" content="...">`

둘 다 비어 있으면 PC2 발행과 휴대폰 따라가기만 꺼지고, 나머지는 정상 동작한다.

### 비용·플랜

Durable Object 는 SQLite 기반 클래스(`new_sqlite_classes`)로 선언해 두었다.
요청량은 강의 1회 기준 PC2 발행 약 1,000건 + 휴대폰 조회 약 3,000건 수준이다.
실제 플랜 한도와 과금은 배포 전 Cloudflare 계정에서 확인해야 한다.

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

## 한계 (현재 범위)

- 인증이 없다. 주소를 아는 사람은 누구나 발행·조회할 수 있다.
  직접 링크·CORS·무작위 경로는 권한 통제가 아니다.
- 다만 **PC2 에는 중계를 읽는 경로가 없다.** 중계를 변조해도 PC2 화면은 바뀌지 않는다.
  영향 범위는 '휴대폰에 엉뚱한 대본이 보인다'까지다.
- 강의실 하나·PC2 하나를 전제한다. 복수 강의실은 범위 밖이다.
