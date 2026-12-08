# 강의 L36 용 분산원장 상태 조회 (읽기 전용 Worker)

강의 사이트 L36 이 **지금 실제로 돌아가는 분산원장**의 숫자를 띄울 수 있게,
원장의 공개 RPC 를 대신 보고 정리해 주는 아주 작은 서비스다.

```
분산원장 공개 RPC (POST /rpc)  ←  Cloudflare Worker lecture-live  ←  강의 사이트 L36 (GET)
```

- 하는 것: 최신 Block 5개(번호·Hash·Parent Hash·Tx 수), Block Height, Validator 수, Quorum,
  Consensus, 갱신 시각, LIVE/STALE 판정을 **고정된 모양**으로 돌려준다
- 하지 않는 것: 클라이언트가 보낸 값을 원장에 전달하는 일. 메서드는 코드에 상수로 박혀 있고
  (`eth_getBlockByNumber`), 쿼리·본문·헤더 어느 것도 원장 요청에 들어가지 않는다.
  그래서 범용 RPC 프록시가 될 수 없다
- 분산원장 운영 서버(소스·Caddy·Besu)에는 **아무 변경도 필요 없다.** 이미 공개된 읽기 전용
  경로를 브라우저와 같은 방식으로 부를 뿐이다
- `relay/`(모바일 대본 중계, Worker `lecture-sync`)와는 **완전히 별개**다. 소스·설정·
  Durable Object·Custom Domain 을 공유하지 않고 건드리지 않는다

## API

```
GET /v1/chain-status
  200 {
    "ok": true,
    "status": "live" | "stale" | "error",   화면이 바로 쓰는 요약
    "rpc":   "ok" | "error",                 마지막 원장 조회가 성공했는가 (통신 상태)
    "chain": "advancing" | "stalled",        최근 10초 안에 Block Height 가 올라갔는가
    "consensus": "QBFT" | null, "validators": 4 | null, "quorum": 3 | null,
    "height": 128944,
    "blocks": [ { "number", "hash", "parentHash", "timestamp", "tx" }, … 5개, 오래된 순 ],
    "linked": true,                           5개가 parent → hash 로 실제로 이어져 있는가
    "rpcAt": "2026-12-08T05:12:33.120Z",      마지막으로 원장에서 값을 받은 시각
    "ageMs": 1830                             마지막으로 높이가 올라간 뒤 지난 시간
  }
  503 { "ok": false }   원장에서 60초 넘게 값을 못 받았거나 아직 한 번도 못 받음
  429                   같은 IP 에서 10초에 60건 초과 (2초 polling 은 10초에 5건)
그 외 경로 404, GET·OPTIONS 외 405.
```

`status` 는 두 판정을 합친 것이다. `rpc` 는 통신, `chain` 은 원장의 진행이다.

| status | rpc | chain | 뜻 |
|---|---|---|---|
| `live` | ok | advancing | 정상 |
| `stale` | ok | stalled | 원장이 느리거나 멈춤. 숫자는 맞다 |
| `error` | error | (마지막 값) | Worker 가 원장에서 값을 못 받는 중. 마지막 성공 스냅샷을 그대로 준다 |

### 원장 부하는 시청자 수와 무관하다

Durable Object 하나(`ChainState`, 이름 고정)가 모든 시청자를 대신해 원장을 본다.

- 같은 **2초** 안의 요청은 모두 같은 스냅샷을 받는다 (원장 요청 0건)
- 동시에 들어온 요청은 진행 중인 조회 하나를 함께 기다린다 (중복 요청 0건)
- Block 은 높이별로 불변이므로 **올라간 만큼만** 새로 받는다
- 원장이 응답하지 않아도 2초에 한 번만 다시 시도한다 (장애 중에도 같은 빈도)

→ 원장이 받는 요청은 최대 **0.5건/초(latest) + 새 Block 당 1건**. 브라우저 한 대가
기존 `/lecture` 화면을 열어 둔 것보다 적다(그쪽은 1초 polling).

IP 당 제한(429)은 Worker 자신을 보호하는 것이지 원장 부하와는 무관하다 — 원장 부하는
위 조회기가 이미 고정하고 있다. CORS 는 강의 사이트 origin 하나만 허용한다
(인증이 아니라 다른 사이트의 오호출 방지용). Origin 헤더가 없는 요청(curl)은 막지 않는다.

## 파일

```
lecture-live/
├─ wrangler.toml        Worker 이름 lecture-live · DO 바인딩 · 공개 변수 (비밀값 없음)
├─ src/worker.js        입구(경로·메서드·CORS) + Durable Object ChainState (IP 제한)
├─ src/chain-tracker.js 단일 조회기 — 캐시·동시 요청 공유·올라간 만큼만 조회·LIVE/STALE 판정
├─ src/rpc.js           읽기 전용 JSON-RPC 클라이언트 (mini-financial-dlt lectureRpc.ts 에서 옮김)
├─ src/qbft.js          extraData 에서 Validator 수·Quorum (qbftExtraData.ts 와 같은 규칙)
├─ src/rlp.js           최소 RLP 디코더 (ethers 대신)
├─ test/                Node 내장 test runner — 외부 의존성 없음
└─ tools/local-live.mjs 배포 없이 같은 계약을 로컬에서 재현
```

`src/rpc.js`·`src/qbft.js` 는 mini-financial-dlt 저장소 `frontend/src/lib/` 의 TypeScript 를
JavaScript 로 옮긴 것이다. 규칙이 바뀌면 양쪽을 함께 본다.

## 정적 화면·허용 ID 가 그대로인지 (머지 뒤에도)

```bash
node lecture-live/tools/check-static-screens.mjs            # 기준 ref 는 main (인수로 바꿀 수 있다)
```

`lecture/screens.js` 를 기준 ref 와 함께 평가해 **L03(`why-me`) 본문이 바이트 단위로 같은지**,
화면 37개의 ID·순서가 같은지, `relay/src/screen-ids.js` 가 `screens.js` 와 일치하는지(CR 무시)를 본다.
`gen-screen-ids.mjs --check` 가 Windows 에서 CRLF 때문에 실패할 때도 이 검사는 같은 사실을 확인한다.

## 테스트

```bash
cd lecture-live && npm test        # = node --test "test/**/*.test.mjs"
```

| 파일 | 확인하는 것 |
|---|---|
| `rlp.test.mjs` | 운영 원장에서 읽은 실제 extraData 해석(`[vanity, validators(4), votes, round, seals(3)]`), 규격 예시, 긴 바이트열·리스트 왕복, 형식 오류 거부 |
| `qbft.test.mjs` | 실제 extraData → Validator 4 · Quorum 3, 형식이 다르면 null, ceil(2n/3) |
| `chain-tracker.test.mjs` | 첫 조회 2건, 2초 캐시, 동시 10건 → 원장 1건, 올라간 만큼만 조회, LIVE↔STALE 를 통신과 구분, 장애 중 빈도·중복 방지 유지, 60초 뒤 ok:false, 시간 초과, 높이 감소, 비정상 extraData |
| `worker.test.mjs` | 고정 경로·GET 만, CORS 허용/거부/없음, 내부 계수 비노출, 503, DO 로 IP 만 전달, IP 제한 429 와 창 만료, 2초 polling 은 제한에 안 걸림 |
| `live-dashboard.test.mjs` | 강의 사이트 `lecture/live-dashboard.js` — PC2 아닐 때 요청 0, LIVE 로 숫자 갱신, STALE 표시, 실패 누적 시 정적 복원, 거둘 때 타이머·진행 중 요청 정리, 가려지면 쉼, 10초 안에 첫 값 없으면 포기, 로컬에서만 주소 덮어쓰기 |

## 로컬 검증

배포 없이 같은 계약을 재현한다.

```bash
node lecture-live/tools/local-live.mjs 8898 --fake           # 가짜 원장. 2초마다 Block 1개. 네트워크 불필요
node lecture-live/tools/local-live.mjs 8898 --rpc https://dlt.mrdion.kim/rpc   # 실제 공개 RPC (읽기 전용)
node relay/tools/local-relay.mjs 8899                        # 로컬 중계 — PC2 모드가 운영 중계에 발행하지 않게 한다
python3 -m http.server 8777                                  # 저장소 루트에서
# PC2 모드로 L36 (relay= 를 빼면 PC2 모드가 운영 중계 Worker lecture-sync 에 화면 ID 를 발행한다 — 반드시 붙인다):
#   http://127.0.0.1:8777/lecture/index.html?mobile-sync=1&relay=http://127.0.0.1:8899&live-api=http://127.0.0.1:8898/v1/chain-status#/L36
```

`?live-api=`·`?relay=` 는 **localhost 에서 연 페이지에서만** 받는다. 운영 도메인에서는 무시된다.
가짜 원장에는 테스트 전용 통로가 있다(`/__test/down?on=1` 원장 장애, `/__test/stop` Block 생성 멈춤).
운영 Worker 에는 없다.

### 실제 Cloudflare 런타임에서 RPC 접근 확인 (배포·DNS 변경 없음)

```bash
cd lecture-live && npx wrangler dev --remote      # edge 에서 실행된다. 회사망 TLS 재서명과 무관
curl -sS http://127.0.0.1:8787/v1/chain-status
```

기대: `"ok":true,"status":"live"`, `validators: 4`, `quorum: 3`, `blocks` 5개.
이 호출은 `eth_getBlockByNumber` 읽기뿐이며 브라우저로 `/lecture` 를 여는 것과 같은 성격이다.

## 배포 (별도 승인 뒤)

Workers **Free** 플랜에서 동작한다. 설정은 `wrangler.toml` 에 들어 있다
(Worker 이름 `lecture-live`, SQLite 기반 Durable Object `ChainState`).

```bash
cd lecture-live
npx wrangler login
npx wrangler deploy
```

| 리소스 | 내용 |
|---|---|
| Worker | `lecture-live` |
| Durable Object | `ChainState` (SQLite, migration tag `v1`; 저장소는 쓰지 않고 메모리만) |
| 주소 | 기본은 `workers.dev` (DNS 변경 없음). Custom Domain `lecture-live.mrdion.kim` 은 `wrangler.toml` 의 `[[routes]]` 주석을 풀고 배포하면 Cloudflare 가 DNS 레코드 1건과 인증서를 만든다 |
| workers.dev 주소 | Custom Domain 이 붙은 뒤에는 `workers_dev = false` 를 함께 켜서 **공개 주소를 하나로** 줄인다(`wrangler.toml` 에 주석으로 준비돼 있다). 둘 다 끄면 Worker 에 주소가 없어지므로 반드시 routes 와 함께 바꾼다 |

`mrdion.kim` 의 **기존 DNS 레코드는 건드리지 않는다.** 기존 Worker `lecture-sync` 와
그 Custom Domain 도 그대로다. 주소가 확정되면 `lecture/screens.js` 의 `NETWORK_LIVE_API` 를 맞춘다.

### 무료 한도 — 계정 단위로 함께 쓴다

Workers Free 의 요청 한도(100,000/일)와 Durable Object 한도는 **계정 전체**, 즉 `lecture-sync`
(모바일 대본 중계)와 이 Worker 가 함께 쓴다.

| 항목 | Free 한도 | 이 Worker, 강의 1회(85분, PC2 1대, L36 에 머무는 시간 ≤ 1시간) |
|---|---|---|
| Worker 요청 | 100,000 / 일 | ≤ 1,800 (2초 polling) |
| DO 요청 | 100,000 / 일 | ≤ 1,800 |
| DO 기간 | 13,000 GB-s / 일 | 수십 GB-s |
| SQL rows written | 100,000 / 일 | 0 (저장소를 쓰지 않는다) |

중계 쪽(`relay/README.md`: 강의 1회 약 4,400)과 합쳐도 하루 여러 강의에 여유가 있다.
그래도 두 가지 안전장치를 두었다.

- L36 클라이언트는 **PC2 모드로 L36 에 머무는 동안만**, 탭이 보일 때만 묻고, 한 시간이 지나면 스스로 멈춘다
- Worker 는 IP 당 10초 60건을 넘으면 429 로 끊는다 (429 도 요청 수에는 세어지므로 완전한 보호는 아니다 —
  Custom Domain 을 쓰면 zone 의 WAF/Rate limiting 규칙을 앞에 둘 수 있다)

한도를 넘으면 요청이 실패할 뿐 과금으로 넘어가지 않는다. (`[limits] cpu_ms` 는 Free 플랜에서 배포가 거부되므로 두지 않는다 — Free 의 기본 CPU 한도 10 ms 가 그대로 적용된다.)
그 경우 L36 은 정적 재현으로 떨어지고, 중계(`lecture-sync`)도 같은 한도의 영향을 받을 수 있다.

## 비밀값

없다. `RPC_URL`·`ALLOWED_ORIGINS` 는 이미 공개된 값이다. 로그에 IP·헤더를 남기지 않는다.
