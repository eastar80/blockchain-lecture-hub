/* ============================================================
   lecture/mobile-sync.js — PC2 → 휴대폰 단방향 중계 클라이언트

   기존 lecture-sync.js 와는 완전히 별개다.
     lecture-sync.js  같은 PC 안의 Presenter ↔ Stage   (BroadcastChannel)
     mobile-sync.js   다른 기기 사이 PC2 → 휴대폰      (HTTPS)

   오가는 강의 데이터는 화면 고정 ID 하나뿐이다.
     PUT  /v1/current-screen   {"screenId":"hash-meaning"}   PC2 가 발행
     GET  /v1/current-screen   {"screenId":"hash-meaning"}   휴대폰이 조회

   순번·신선도 같은 운영 메타데이터는 본문에 섞지 않고 HTTP 헤더로만 주고받는다.

   방향은 한쪽뿐이다. 휴대폰은 조회만 하고, PC2 는 발행만 한다.
   PC2 에는 중계 결과로 화면을 바꾸는 경로 자체가 없다.
   중계가 죽어도, 주소가 틀려도, 학생용 강의 화면은 그대로 돌아간다.
   ============================================================ */

/* ------------------------------------------------------------
   구성값 — 중계 주소

   운영 주소가 정해지면 MOBILE_RELAY_BASE 한 곳만 채우면 된다.
   비어 있으면 중계 기능 전체가 꺼진 채로 동작한다(강의는 정상).

   페이지에서 덮어쓰려면:  <meta name="lecture-relay" content="https://...">
   로컬 테스트에서만:      ?relay=http://127.0.0.1:8899
                           (localhost 에서 연 페이지에서만 받는다. 운영 도메인에서는 무시)
   ------------------------------------------------------------ */
const MOBILE_RELAY_BASE = 'https://lecture-sync.mrdion.kim';

/**
 * 중계의 운영 단계. 'test' 면 휴대폰 화면 상단에 '테스트' 표시가 붙는다.
 *
 * 실제 기기에서 연동·수동 이동·체험 왕복을 확인한 뒤 'production' 으로 바꿨다.
 * 단절·복구(R8~R10)는 실제 기기에서는 해보지 않았다 — 사용자 판단으로 생략했다.
 * 같은 동작은 자동 테스트가 실제 Cloudflare 런타임 상대로 확인하고 있다
 * (T07 휴대폰 단절 · T08 PC2 단절 · T11b 일시적 실패 유예).
 *
 * 쓰기 권한 제한(발행 키 등)은 이번 범위가 아니다 — 이 값과 무관하다.
 */
const MOBILE_RELAY_STAGE = 'production';

/**
 * 조회가 실패해도 이 시간 동안은 '끊겼다'고 말하지 않는다.
 *
 * 휴대폰은 1.5초마다 묻는다. 모바일 데이터에서는 요청 하나쯤 실패하는 일이 흔한데,
 * 그때마다 '연동 끊김'이 떴다 사라지면 강의 중에 오히려 방해가 된다.
 * 연속으로 이만큼 실패해야 비로소 끊긴 것으로 본다.
 *
 * 서버가 '오래됐다'(x-screen-fresh: 0)고 답한 경우는 이 유예를 적용하지 않는다.
 * 그건 네트워크 문제가 아니라 PC2 가 실제로 신호를 멈췄다는 판정이기 때문이다.
 */
const MOBILE_LINK_GRACE_MS = 8000;

/** PC2 가 같은 화면에 머물러도 이 간격으로 같은 ID 를 다시 발행한다(생존 신호). */
const MOBILE_PUBLISH_HEARTBEAT_MS = 5000;

/** 휴대폰이 최신 ID 를 확인하는 간격. 화면이 보이는 동안에만 돈다. */
const MOBILE_POLL_INTERVAL_MS = 1500;

/** 한 번의 중계 요청을 기다리는 한도. 넘으면 실패로 보고 다음 주기에 다시 시도한다. */
const MOBILE_REQUEST_TIMEOUT_MS = 4000;

function mobileIsLocalHost() {
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '';
}

/**
 * 중계 주소를 정한다. 없으면 '' 를 돌려주고, 호출한 쪽은 기능을 끈다.
 *
 * ?relay= 를 로컬에서만 받는 이유: 운영 도메인에서까지 주소를 바꿀 수 있으면
 * 남이 만든 링크로 엉뚱한 중계를 바라보게 만들 수 있다. 테스트용 통로일 뿐이다.
 */
function mobileRelayBase() {
  let base = MOBILE_RELAY_BASE;

  const meta = document.querySelector('meta[name="lecture-relay"]');
  if (meta && meta.content) base = meta.content;

  /* 로컬 검증 전용 통로. 운영 도메인에서는 아예 들어오지 않는다.
     체험 왕복에서 복귀 주소에 query 가 남지 않으므로 탭에 기억해 둔다 —
     그래야 로컬에서도 실제와 같은 경로를 확인할 수 있다. */
  if (mobileIsLocalHost()) {
    const override = new URLSearchParams(location.search).get('relay');
    if (override) {
      base = override;
      try { sessionStorage.setItem('lecture:relay-override', override); } catch { /* 무시 */ }
    } else {
      try { base = sessionStorage.getItem('lecture:relay-override') || base; } catch { /* 무시 */ }
    }
  }

  base = String(base || '').trim().replace(/\/+$/, '');
  if (!base) return '';

  try {
    const url = new URL(base);
    const okScheme = url.protocol === 'https:' ||
      (url.protocol === 'http:' && mobileIsLocalHost());
    if (!okScheme) return '';
  } catch {
    return '';
  }
  return base;
}

/** AbortSignal.timeout 이 없는 환경에서도 똑같이 동작하게 한다. */
function mobileTimeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  try {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------
   PC2 발행자

   render() 가 끝난 뒤 실제로 표시된 screen.id 만 받는다.
   URL 문자열을 따로 들여다보지 않는다 — 검증되지 않은 ID 를 보내지 않기 위해서다.

   발행은 전부 비동기다. 화면 이동·키보드·목차는 이 함수를 기다리지 않는다.
   실패는 콘솔에만 남기고 프로젝터에는 아무것도 띄우지 않는다.
   ------------------------------------------------------------ */
function createScreenPublisher(options) {
  const base = (options && options.base) || '';
  const heartbeatMs = (options && options.heartbeatMs) || MOBILE_PUBLISH_HEARTBEAT_MS;

  /* 문서가 살아 있는 동안 고정. 새로고침하면 새 값이 된다.
     서버는 epoch 가 더 큰 문서를 '더 새 문서'로 보고,
     새로고침 전 문서의 늦은 요청이 지금 문서를 덮어쓰지 못하게 막는다. */
  const epoch = Date.now();

  let seq = 0;
  let currentId = null;     // 지금 PC2 가 띄우고 있는 화면
  let pending = false;      // 보낼 것이 남아 있는가
  let inFlight = false;
  let timer = null;

  async function flush() {
    if (inFlight || !pending || !currentId || !base) return;
    inFlight = true;
    pending = false;
    const id = currentId;
    seq += 1;

    try {
      const res = await fetch(base + '/v1/current-screen', {
        method: 'PUT',
        cache: 'no-store',
        headers: {
          'content-type': 'application/json',
          'x-pub-epoch': String(epoch),
          'x-pub-seq': String(seq)
        },
        body: JSON.stringify({ screenId: id }),
        signal: mobileTimeoutSignal(MOBILE_REQUEST_TIMEOUT_MS)
      });
      if (!res.ok && res.status !== 409) {
        /* 409 는 '더 새 상태가 이미 있다'는 정상 응답이다. 그 외는 다음 주기에 다시 보낸다. */
        pending = true;
      }
    } catch {
      /* 네트워크 실패 — 과거 이벤트를 쌓지 않고 '현재 ID 하나'만 다시 보낸다. */
      pending = true;
    } finally {
      inFlight = false;
    }
  }

  function publish(screenId) {
    if (!screenId) return;
    currentId = screenId;
    pending = true;
    flush();
  }

  function heartbeat() {
    if (!currentId) return;
    pending = true;
    flush();
  }

  function start() {
    if (!base || timer) return;
    timer = setInterval(heartbeat, heartbeatMs);
    /* 돌아왔을 때는 기다리지 않고 바로 현재 ID 를 다시 알린다. */
    window.addEventListener('online', heartbeat);
    window.addEventListener('pageshow', heartbeat);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') heartbeat();
    });
  }

  return { publish, start, enabled: Boolean(base) };
}

/* ------------------------------------------------------------
   휴대폰 조회자

   조회만 한다. 발행 함수를 들고 있지 않다.
   늦게 도착한 응답이 최신 상태를 덮지 않도록 요청마다 번호를 붙인다.
   ------------------------------------------------------------ */
function createScreenReader(options) {
  const base = (options && options.base) || '';
  let ticket = 0;
  let inFlight = false;

  /**
   * 결과는 네 가지로만 구분한다. 화면 표시 문구가 여기에 달려 있다.
   *   { state: 'live',    screenId }  PC2 가 살아 있고 이 화면을 띄우고 있다
   *   { state: 'stale',   screenId }  중계는 붙지만 PC2 신호가 오래됐다
   *   { state: 'empty' }              중계는 붙지만 아직 아무도 발행하지 않았다
   *   { state: 'error' }              중계에 닿지 못했다
   */
  async function read() {
    if (!base) return { state: 'error' };
    if (inFlight) return null;          // 동시에 하나만
    inFlight = true;
    const mine = ++ticket;

    try {
      const res = await fetch(base + '/v1/current-screen', {
        method: 'GET',
        cache: 'no-store',
        signal: mobileTimeoutSignal(MOBILE_REQUEST_TIMEOUT_MS)
      });
      if (mine !== ticket) return null;          // 더 새 요청이 이미 떠났다
      if (res.status === 204) return { state: 'empty' };
      if (!res.ok) return { state: 'error' };

      const data = await res.json();
      if (mine !== ticket) return null;
      const screenId = data && typeof data.screenId === 'string' ? data.screenId : null;
      if (!screenId) return { state: 'empty' };

      const fresh = res.headers.get('x-screen-fresh') === '1';
      return { state: fresh ? 'live' : 'stale', screenId };
    } catch {
      return { state: 'error' };
    } finally {
      inFlight = false;
    }
  }

  return { read, enabled: Boolean(base) };
}
