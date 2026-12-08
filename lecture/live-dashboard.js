/* ============================================================
   lecture/live-dashboard.js — L36 의 분산원장 화면에 실제 원장 값을 채운다

   L36 은 강의를 열며 보여준 분산원장 화면을 끝에서 다시 보는 자리다.
   그 자리에 **지금 실제로 돌아가고 있는 원장**의 숫자를 띄우면, "이게 진짜 돌아갑니다" 를
   말이 아니라 올라가는 숫자로 보여줄 수 있다.

   다만 이것은 **덧붙이는 기능**이다. 실패해도 강의가 멈추면 안 된다.
   그래서 정적 재현(screens.js 의 NETWORK_SNAPSHOT)을 먼저 그려 두고, 실시간 값이
   들어오면 그 화면의 숫자만 제자리에서 바꾼다. 들어오지 않으면 정적 재현이 그대로 남고
   작은 라벨 하나만 붙는다.

   ------------------------------------------------------------
   어디서 값을 받는가 — Cloudflare Worker (lecture-live/)

   이 페이지는 원장(RPC)을 직접 부르지 않는다. 읽기 전용 Worker 가 원장을 2초에 한 번
   보고 정리해 둔 상태(GET /v1/chain-status)를 받아 온다. 시청자가 몇 명이든 원장이
   받는 부하는 Worker 조회기 1개뿐이다. iframe 도, 다른 origin 과의 메시지 교환도 없다.

   ------------------------------------------------------------
   언제 조회하는가 — PC2 모드로 L36 에 머무는 동안만

   강의 사이트는 공개돼 있어서 아무나 L36 을 열 때마다 조회가 나가게 둘 이유가 없다.
   그래서 실제로 강의를 진행 중인 화면(PC2)에서만 켠다. 미리보기(Presenter 축소화면 ·
   PDF 생성)에서는 켜지 않는다 — 거기서 필요한 것은 언제 뽑아도 같은 그림이다.
   L36 을 떠나면 app.js 가 거두는 함수를 불러 타이머와 진행 중인 요청을 모두 정리한다.
   탭이 가려져 있는 동안은 조회를 쉰다.

   ------------------------------------------------------------
   판정 (Worker 가 준다)
     live   원장 응답 정상 + 높이가 올라가는 중   → 숫자를 바꾸고 'LIVE · 시각' 표시 (시각은 Worker 의 rpcAt)
     stale  원장 응답 정상 + 높이가 10초 이상 그대로 → 숫자는 맞으니 두고 '갱신 지연' 표시
     error  Worker 가 원장에서 값을 못 받는 중     → 마지막 값을 두고 '원장 응답 없음 · 마지막 갱신 시각' 표시
   Worker 자체에 닿지 못하면(네트워크·503·잘못된 본문) 그 즉시 '조회 실패 · 마지막 갱신 시각' 으로 바꾼다.
   어느 쪽이든 5회(10초) 이어지면 정적 재현으로 되돌린다.
   Worker 가 모르는 값(Validator·Quorum·Consensus 가 null)은 — 로 비우고, 5개 Block 의
   parent → hash 연결이 확인되지 않았으면(linked:false) 이어진 Chain 으로 그리지 않는다.
   ============================================================ */

/** Block 높이 조회 주기. Worker 의 캐시 주기와 같다(2초). */
const LIVE_POLL_MS = 2000;

/** 한 번의 요청을 기다리는 한도. */
const LIVE_REQUEST_TIMEOUT_MS = 4000;

/**
 * 처음 값이 이만큼 안 오면 포기한다.
 *
 * 강의장 Wi-Fi 에서 Worker 가 응답하고 숫자를 띄우기까지가 기준이다. 10초면 느린
 * 회선도 대개 넘기고, 강사가 "안 되는구나" 하고 넘어가기 전에 판정이 끝난다.
 */
const LIVE_READY_TIMEOUT_MS = 10000;

/** 한 번 붙은 뒤 이만큼 연속으로 실패하면 정적 재현으로 되돌린다 (2초 × 5 = 10초). */
const LIVE_FAIL_LIMIT = 5;

/**
 * L36 에 머문 채 이 시간이 지나면 조회를 멈춘다.
 *
 * Workers Free 플랜의 요청 한도는 계정 전체(모바일 대본 중계 포함)가 함께 쓴다.
 * 강의는 85분이고 L36 은 마지막 화면이라 한 시간이면 충분하다. PC2 탭을 L36 에 둔 채
 * 하루 종일 켜 두어도 중계 쪽 한도를 갉아먹지 않게 하는 안전장치다.
 */
const LIVE_MAX_RUN_MS = 60 * 60 * 1000;

const liveFormatNumber = n => Number(n).toLocaleString('en-US');
/** 정적 재현과 같은 모양: 0x + 8자리 … 4자리 */
const liveShortHash = h => (typeof h === 'string' && h.length > 16 ? `${h.slice(0, 10)}…${h.slice(-4)}` : String(h || ''));
/** Worker 가 준 시각(ISO)을 강의장 PC 의 지역 시각으로. 브라우저의 '지금' 이 아니라 원장에서 값을 받은 시각이다. */
function liveTimeOf(iso) {
  const d = new Date(iso || '');
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('ko-KR', { hour12: false });
}
/** Worker 가 모르는 값(null)은 정적 예시의 숫자를 남기지 않고 — 로 비운다. */
const liveDash = v => (v === null || v === undefined ? '—' : v);

function liveIsLocalHost() {
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '';
}

/**
 * 어디서 상태를 받을지 정한다. 없으면 '' 를 돌려주고, 호출한 쪽은 기능을 끈다.
 *
 * 기본은 figure 의 data-live-api (screens.js 가 넣는다).
 * 페이지에서 덮어쓰려면:  <meta name="lecture-live-api" content="https://…/v1/chain-status">
 * 로컬 테스트에서만:      ?live-api=http://127.0.0.1:8898/v1/chain-status
 *   (localhost 에서 연 페이지에서만 받는다. 운영 도메인에서까지 주소를 바꿀 수 있으면
 *    남이 만든 링크로 엉뚱한 곳을 바라보게 만들 수 있다.)
 */
function liveApiUrl(figure) {
  let base = figure.dataset.liveApi || '';

  const meta = document.querySelector('meta[name="lecture-live-api"]');
  if (meta && meta.content) base = meta.content;

  if (liveIsLocalHost()) {
    const override = new URLSearchParams(location.search).get('live-api');
    if (override) {
      base = override;
      try { sessionStorage.setItem('lecture:live-api-override', override); } catch { /* 무시 */ }
    } else {
      try { base = sessionStorage.getItem('lecture:live-api-override') || base; } catch { /* 무시 */ }
    }
  }

  base = String(base || '').trim();
  if (!base) return '';
  try {
    const url = new URL(base);
    const okScheme = url.protocol === 'https:' || (url.protocol === 'http:' && liveIsLocalHost());
    if (!okScheme) return '';
  } catch {
    return '';
  }
  return base;
}

/**
 * L36 화면의 분산원장 재현에 실제 값을 채운다.
 *
 * 화면을 다시 그릴 때마다 불린다. 채울 자리가 없으면(= 다른 화면이면) 아무 일도 하지 않고,
 * 이전 화면에서 돌던 것이 있으면 app.js 가 먼저 거둔다.
 *
 * @param {object} options
 * @param {boolean} options.enabled 조회할 것인가. 호출자가 PC2·미리보기를 판단해 넘긴다.
 * @returns {() => void} 거두는 함수. 타이머·진행 중인 요청·이벤트 리스너를 모두 정리한다.
 */
function mountLiveDashboard({ enabled }) {
  const figure = document.querySelector('.np-live[data-live-api]');
  if (!figure || !enabled) return () => {};

  const api = liveApiUrl(figure);
  const shot = figure.querySelector('.np-shot');
  const note = figure.querySelector('.np-live-note');
  const open = figure.querySelector('.np-live-open');
  const state = figure.querySelector('[data-np="state"]');
  if (!api || !shot) return () => {};

  /* 전체 Dashboard 로 나가는 길은 실시간을 시도하는 순간부터 열어 둔다.
     실시간이 실패하더라도 강사가 직접 열어 보여 줄 수 있어야 하기 때문이다. */
  if (open) open.hidden = false;

  /* 채울 자리. 정적 재현의 각 칸에 screens.js 가 data-np 를 붙여 두었다. */
  const slots = {
    consensus: shot.querySelector('[data-np="consensus"]'),
    validators: shot.querySelector('[data-np="validators"]'),
    quorum: shot.querySelector('[data-np="quorum"]'),
    height: shot.querySelector('[data-np="height"]'),
    blocks: Array.from(shot.querySelectorAll('[data-np="block"]')),
    latestHash: shot.querySelector('[data-np="latest-hash"]'),
    latestParent: shot.querySelector('[data-np="latest-parent"]'),
    latestTx: shot.querySelector('[data-np="latest-tx"]')
  };

  /* 되돌릴 때 쓸 정적 재현의 원래 글자. DOM 을 지우지 않고 글자만 바꾸므로 이것으로 충분하다. */
  const original = new Map();
  const remember = el => { if (el && !original.has(el)) original.set(el, el.textContent); };
  for (const el of [slots.consensus, slots.validators, slots.quorum, slots.height,
    slots.latestHash, slots.latestParent, slots.latestTx]) remember(el);
  for (const li of slots.blocks) for (const sel of ['.np-block-n', '.np-block-h', '.np-block-p']) remember(li.querySelector(sel));

  const put = (el, text) => { if (el && text !== null && text !== undefined) el.textContent = String(text); };

  /** Worker 응답을 정적 재현의 칸에 쓴다. 비어 있는 값(null)은 칸을 건드리지 않는다. */
  function paint(s) {
    put(slots.consensus, liveDash(s.consensus));
    put(slots.validators, liveDash(s.validators));
    put(slots.quorum, liveDash(s.quorum));
    put(slots.height, liveFormatNumber(s.height));
    const blocks = Array.isArray(s.blocks) ? s.blocks : [];
    /* 정적 재현의 칸 수(5)에 맞춰 오래된 것부터 채운다. 받은 Block 이 모자라면 앞칸을 비운다. */
    const offset = slots.blocks.length - blocks.length;
    slots.blocks.forEach((li, i) => {
      const b = blocks[i - offset];
      put(li.querySelector('.np-block-n'), b ? `#${liveFormatNumber(b.number)}` : '');
      put(li.querySelector('.np-block-h'), b ? liveShortHash(b.hash) : '');
      put(li.querySelector('.np-block-p'), b ? `parent ${liveShortHash(b.parentHash)}` : '');
    });
    const latest = blocks[blocks.length - 1];
    if (latest) {
      put(slots.latestHash, liveShortHash(latest.hash));
      put(slots.latestParent, liveShortHash(latest.parentHash));
      put(slots.latestTx, latest.tx);
    }
    /* Worker 가 5개의 parent → hash 연결을 직접 대조한 결과다. 확인되지 않았으면 이어진 Chain 으로 그리지 않는다. */
    figure.dataset.linked = s.linked === true ? 'yes' : 'no';
    shot.setAttribute('aria-label', `실제 분산원장 화면 — 블록 높이 ${liveFormatNumber(s.height)} 와 최근 블록 ${blocks.length}개${s.linked === true ? '가 이어진 모습' : ' (연결 미확인)'}`);
  }

  function showState(kind, text) {
    figure.dataset.live = kind;
    if (state) { state.textContent = text; state.hidden = false; }
  }

  /* ---------------- polling ---------------- */
  let settled = false;      // 첫 값을 받았는가
  let stopped = false;      // 거두었거나 포기했는가
  let failures = 0;         // 연속 실패 수
  let inflight = false;     // 요청이 진행 중인가 — 같은 순간에 두 번 묻지 않는다
  let lastRpcAt = '';       // Worker 가 마지막으로 원장에서 값을 받은 시각(ISO)
  let timer = 0;
  let readyTimer = 0;
  let controller = null;
  const startedAt = Date.now();

  function stopPolling() {
    stopped = true;
    window.clearTimeout(timer);
    window.clearTimeout(readyTimer);
    if (controller) { controller.abort(); controller = null; }
    document.removeEventListener('visibilitychange', onVisible);
  }

  /** 실시간을 포기한다. 조회를 멈추고 정적 재현의 글자로 되돌린 뒤 라벨을 붙인다. */
  function giveUp() {
    if (stopped) return;
    stopPolling();
    for (const [el, text] of original) el.textContent = text;
    shot.removeAttribute('aria-label');
    delete figure.dataset.live;
    delete figure.dataset.linked;
    if (state) { state.hidden = true; state.textContent = ''; }
    if (note) note.hidden = false;
  }

  function schedule() {
    if (stopped) return;
    timer = window.setTimeout(tick, LIVE_POLL_MS);
  }

  function fail(text) {
    failures += 1;
    if (!settled) return;   // 첫 값 전의 실패는 readyTimer 가 판정한다 — 몇 번이냐보다 얼마나 기다렸느냐가 기준이다
    if (failures >= LIVE_FAIL_LIMIT) { giveUp(); return; }
    /* LIVE 표시를 바로 거둔다. 숫자는 마지막 값 그대로 두되, 지금 보이는 것이 몇 시 값인지 적는다. */
    showState('error', text);
  }

  async function tick() {
    if (stopped || inflight) return;
    if (Date.now() - startedAt > LIVE_MAX_RUN_MS) { giveUp(); return; }
    /* 가려져 있으면 조회를 건너뛴다. 타이머는 유지해 돌아왔을 때 바로 이어간다. */
    if (document.hidden) { schedule(); return; }

    inflight = true;
    controller = new AbortController();
    const signal = controller.signal;
    const abortTimer = window.setTimeout(() => controller && controller.abort(), LIVE_REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(api, { method: 'GET', cache: 'no-store', signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const s = await res.json();
      if (!s || s.ok !== true || typeof s.height !== 'number') throw new Error('bad payload');
      if (stopped) return;

      if (s.status === 'error') {
        /* Worker 는 살아 있지만 원장을 못 보는 중. 마지막 값을 두고, 그 값이 몇 시 것인지 적는다. 이어지면 포기한다. */
        fail(`원장 응답 없음 · 마지막 갱신 ${liveTimeOf(s.rpcAt || lastRpcAt)}`);
        return;
      }
      failures = 0;
      lastRpcAt = s.rpcAt || lastRpcAt;
      paint(s);
      if (!settled) { settled = true; window.clearTimeout(readyTimer); if (note) note.hidden = true; }
      const linkNote = s.linked === true ? '' : ' · Block 연결 미확인';
      if (s.status === 'stale') {
        const sec = Math.round((s.ageMs || 0) / 1000);
        showState('stale', `갱신 지연 · 마지막 Block ${sec}초 전${linkNote}`);
      } else {
        showState('on', `LIVE · ${liveTimeOf(s.rpcAt)}${linkNote}`);
      }
    } catch {
      /* 거둔 뒤의 abort 는 실패가 아니다. 그 밖의 네트워크 오류·시간 초과·503·잘못된 본문은 실패다. */
      if (stopped) return;
      fail(`조회 실패 · 마지막 갱신 ${liveTimeOf(lastRpcAt)}`);
    } finally {
      window.clearTimeout(abortTimer);
      controller = null;
      inflight = false;
      schedule();
    }
  }

  /** 가려졌다 돌아오면 다음 주기를 기다리지 않고 바로 다시 본다. 요청이 진행 중이면 그것이 끝나며 다음을 잡는다. */
  function onVisible() {
    if (document.hidden || stopped || inflight) return;
    window.clearTimeout(timer);
    void tick();
  }
  document.addEventListener('visibilitychange', onVisible);

  readyTimer = window.setTimeout(() => { if (!settled) giveUp(); }, LIVE_READY_TIMEOUT_MS);
  void tick();

  return function cleanup() {
    stopPolling();
    if (note) note.hidden = true;
    if (open) open.hidden = true;
  };
}
