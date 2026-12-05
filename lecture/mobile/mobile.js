/* ============================================================
   lecture/mobile/mobile.js — 강사 휴대폰 대본 화면

   하는 일은 둘뿐이다.
     1. screens.js + presenter-notes.js 로 대본을 읽어 크게 보여준다.
     2. 중계에서 PC2 의 현재 화면 ID 를 받아 따라간다.

   2번이 안 되어도 1번은 그대로 된다. 중계가 죽든, 주소가 비었든,
   비행기 모드든 — 대본은 메모리에 있고 이전/다음/번호 이동은 살아 있다.
   PC2 로는 아무것도 보내지 않는다. 여기에는 발행 함수 자체가 없다.

   읽는 위치(displayId)와 PC2 의 위치(pc2Id)는 끝까지 별개로 둔다.
   그래야 '수동으로 앞 대본을 들춰보는 중'과 '연결이 끊긴 것'이 섞이지 않는다.
   ============================================================ */

(function () {
  'use strict';

  const TOTAL = SCREENS.length;
  const FIRST = SCREENS[0].id;
  const STORE = {
    font: 'lecture-mobile:font-size',
    last: 'lecture-mobile:last-screen'
  };
  const FONT_MIN = 18;
  const FONT_MAX = 32;
  const FONT_STEP = 2;

  const el = {
    position: document.getElementById('position'),
    status: document.getElementById('status'),
    statusText: document.getElementById('statusText'),
    title: document.getElementById('title'),
    script: document.getElementById('script'),
    cueBox: document.getElementById('cueBox'),
    cue: document.getElementById('cue'),
    cautionBox: document.getElementById('cautionBox'),
    caution: document.getElementById('caution'),
    notice: document.getElementById('notice'),
    scroller: document.getElementById('scroller'),
    prev: document.getElementById('prev'),
    next: document.getElementById('next'),
    jump: document.getElementById('jump'),
    jumpLabel: document.getElementById('jumpLabel'),
    followBack: document.getElementById('jumpBack'),
    followButton: document.getElementById('followButton'),
    fontUp: document.getElementById('fontUp'),
    fontDown: document.getElementById('fontDown'),
    sheet: document.getElementById('sheet'),
    sheetBackdrop: document.getElementById('sheetBackdrop'),
    sheetClose: document.getElementById('sheetClose'),
    sheetGrid: document.getElementById('sheetGrid'),
    stageTag: document.getElementById('stage')
  };

  /* 쓰기 제한이 들어가기 전까지는 '테스트'임을 화면에 남긴다.
     강의 중에 이 표시를 보고 정식 운영과 헷갈리지 않게 하기 위한 것이다. */
  if (typeof MOBILE_RELAY_STAGE === 'string' && MOBILE_RELAY_STAGE === 'test') {
    el.stageTag.hidden = false;
  }

  /* ------------------------------------------------------------
     상태

     displayId  지금 휴대폰이 보여주는 화면
     pc2Id      중계에서 마지막으로 확인한 PC2 화면
     mode       follow | manual
     link       waiting | live | stale | error | off
     ------------------------------------------------------------ */
  const state = {
    displayId: null,
    pc2Id: null,
    mode: 'follow',
    link: 'waiting',
    everLinked: false,
    lastLiveAt: 0        // 마지막으로 PC2 신호를 정상 수신한 시각
  };

  /* ------------------------------------------------------------
     보조
     ------------------------------------------------------------ */
  function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function write(key, value) { try { localStorage.setItem(key, String(value)); } catch { /* 무시 */ } }

  function indexOfId(id) {
    for (let i = 0; i < TOTAL; i += 1) if (SCREENS[i].id === id) return i;
    return -1;
  }
  /** SCREENS 에 없는 ID 는 전부 거부한다. 중계가 무엇을 보내든 여기서 걸린다. */
  function isKnown(id) { return typeof id === 'string' && indexOfId(id) !== -1; }
  function screenOf(id) {
    const i = indexOfId(id);
    return i === -1 ? null : SCREENS[i];
  }

  /** 제목은 HTML 을 들고 있다. 태그를 걷어내고 순수 텍스트로만 쓴다. */
  function plainTitle(screen) {
    if (!screen) return '';
    const raw = screen.title || screen.eyebrow || '';
    const box = document.createElement('div');
    box.innerHTML = String(raw).replace(/<br\s*\/?>/gi, ' ');
    return (box.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function notesOf(id) {
    return (typeof PRESENTER_NOTES === 'object' && PRESENTER_NOTES && PRESENTER_NOTES[id]) || null;
  }

  /* ------------------------------------------------------------
     그리기

     화면을 다시 그리는 것은 '보여줄 ID 가 실제로 바뀐 순간' 뿐이다.
     같은 ID 를 heartbeat 로 몇 번 더 받아도 스크롤과 펼침 상태는 그대로 남는다.
     ------------------------------------------------------------ */
  function renderScreen(id) {
    const screen = screenOf(id);
    if (!screen) return;
    const notes = notesOf(id);

    el.position.textContent = `${screen.number} / ${TOTAL}`;
    el.jumpLabel.textContent = screen.number;
    el.title.textContent = plainTitle(screen) || screen.number;

    /* 대본은 원문 그대로. textContent 로만 넣어 HTML 로 실행되지 않게 한다. */
    el.script.textContent = (notes && notes.script) || '이 화면에는 등록된 대본이 없습니다.';

    if (notes && notes.cue) {
      el.cue.textContent = notes.cue;
      el.cueBox.hidden = false;
      el.cueBox.open = false;
    } else {
      el.cueBox.hidden = true;
    }

    if (notes && notes.caution) {
      el.caution.textContent = notes.caution;
      el.cautionBox.hidden = false;
      el.cautionBox.open = false;
    } else {
      el.cautionBox.hidden = true;
    }

    const i = indexOfId(id);
    el.prev.disabled = i <= 0;
    el.next.disabled = i >= TOTAL - 1;

    el.scroller.scrollTop = 0;
    write(STORE.last, id);
  }

  /** 보여줄 화면을 정한다. 바뀐 경우에만 실제로 다시 그린다. */
  function show(id) {
    if (!isKnown(id) || id === state.displayId) return;
    state.displayId = id;
    renderScreen(id);
  }

  /* ------------------------------------------------------------
     상태 표시

     색만으로 구분하지 않는다. 문구가 늘 함께 바뀐다.
     ------------------------------------------------------------ */
  function renderStatus() {
    const pc2 = state.pc2Id ? (screenOf(state.pc2Id) || {}).number : null;
    let cls = 'status-waiting';
    let text = 'PC2 연결 대기';
    let notice = '';

    if (state.link === 'off') {
      cls = 'status-off';
      text = '단독 사용';
      notice = '중계 주소가 설정되지 않아 PC2 따라가기는 꺼져 있습니다. 대본은 아래 버튼으로 직접 넘기시면 됩니다.';
    } else if (state.mode === 'manual' && state.link === 'live') {
      cls = 'status-manual';
      text = pc2 ? `수동 보기 · PC2는 ${pc2}` : '수동 보기';
    } else if (state.link === 'live') {
      cls = 'status-live';
      text = pc2 ? `PC2 연동 중 · ${pc2}` : 'PC2 연동 중';
    } else if (state.link === 'stale' || (state.link === 'error' && state.everLinked)) {
      cls = 'status-stale';
      text = '연동 끊김 · 수동 이동 가능';
      notice = 'PC2 신호가 끊겼습니다. 강의는 PC2 에서 그대로 진행하시고, 대본은 아래 버튼으로 넘기시면 됩니다. 연결이 돌아오면 PC2 위치로 자동 복귀합니다.';
    } else if (state.link === 'error') {
      cls = 'status-waiting';
      text = 'PC2 연결 대기';
      notice = '아직 PC2 와 이어지지 않았습니다. 대본은 지금도 직접 넘겨 보실 수 있습니다.';
    }

    el.status.className = `status ${cls}`;
    el.statusText.textContent = text;

    /* '따라가기' 버튼은 돌아갈 곳이 실제로 있을 때만 보여준다. */
    const canFollowBack = state.mode === 'manual' && state.link === 'live' &&
      state.pc2Id && state.pc2Id !== state.displayId;
    el.followBack.hidden = !canFollowBack;

    if (notice) {
      el.notice.textContent = notice;
      el.notice.hidden = false;
    } else {
      el.notice.hidden = true;
    }
  }

  /* ------------------------------------------------------------
     중계에서 받은 결과 반영
     ------------------------------------------------------------ */
  function applyRelay(result) {
    if (!result) return;                      // 이미 더 새 요청이 떠난 경우

    if (result.state === 'live' && isKnown(result.screenId)) {
      state.link = 'live';
      state.everLinked = true;
      state.lastLiveAt = Date.now();
      state.pc2Id = result.screenId;
      /* 따라가기 중이면 PC2 를 따라간다. 같은 ID 면 show() 가 아무것도 하지 않는다. */
      if (state.mode === 'follow') show(result.screenId);
    } else if (result.state === 'live' || result.state === 'stale') {
      /* 'stale' 은 서버가 'PC2 신호가 멈췄다'고 판정한 것이다. 유예 없이 그대로 반영한다.
         살아 있다 해도 모르는 ID 면 정상 연동으로 보지 않는다. 기존 대본은 그대로 둔다. */
      state.link = result.state === 'stale' ? 'stale' : 'error';
      if (result.state === 'stale' && isKnown(result.screenId)) state.pc2Id = result.screenId;
    } else if (result.state === 'empty') {
      state.link = state.everLinked ? 'stale' : 'error';
    } else {
      /* 조회 자체가 실패했다 — 네트워크 문제일 수 있다.
         직전까지 잘 받고 있었다면 잠깐은 '연동 중'을 유지한다.
         깜빡임을 막는 것이 목적이고, 유예가 지나면 정직하게 끊김으로 넘어간다. */
      const within = state.lastLiveAt && (Date.now() - state.lastLiveAt) < MOBILE_LINK_GRACE_MS;
      state.link = within ? 'live' : 'error';
    }

    renderStatus();
  }

  /* ------------------------------------------------------------
     조회 루프

     화면이 보이는 동안에만 돈다. 잠금·백그라운드에서는 타이머를 믿지 않고,
     돌아온 순간에 한 번 즉시 조회한다.
     ------------------------------------------------------------ */
  const reader = createScreenReader({ base: mobileRelayBase() });
  let timer = null;

  async function poll() {
    if (!reader.enabled) return;
    applyRelay(await reader.read());
  }

  function startPolling() {
    if (!reader.enabled || timer) return;
    timer = setInterval(() => {
      if (document.visibilityState === 'visible') poll();
    }, MOBILE_POLL_INTERVAL_MS);
  }

  /**
   * 다시 보이게 됐을 때의 복구.
   * 요청서대로 이 시점에는 자동 따라가기로 되돌린다 — 잠깐 들춰보던 수동 보기는 끝낸다.
   * 단, 최신 ID 를 받기 전에는 지금 대본을 지우지 않는다.
   */
  function resumeFollow() {
    state.mode = 'follow';
    renderStatus();
    poll();
  }

  /* ------------------------------------------------------------
     수동 이동 — 휴대폰 대본만 움직인다
     ------------------------------------------------------------ */
  function manualGo(id) {
    if (!isKnown(id)) return;
    /* 연결이 살아 있을 때의 수동 이동만 '임시 수동 보기'다.
       끊긴 동안의 이동은 따라가기 의도를 유지한다 — 복구되면 PC2 로 돌아간다. */
    if (state.link === 'live') state.mode = 'manual';
    show(id);
    renderStatus();
  }

  function manualByOffset(step) {
    const i = indexOfId(state.displayId);
    if (i === -1) return;
    const next = SCREENS[i + step];
    if (next) manualGo(next.id);
  }

  /* ------------------------------------------------------------
     번호 이동 시트
     ------------------------------------------------------------ */
  function buildSheet() {
    el.sheetGrid.innerHTML = '';
    SCREENS.forEach(screen => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sheet-item';
      if (screen.id === state.displayId) b.classList.add('current');
      if (screen.id === state.pc2Id) b.classList.add('pc2');
      b.textContent = screen.number;
      b.addEventListener('click', () => {
        closeSheet();
        manualGo(screen.id);
      });
      el.sheetGrid.appendChild(b);
    });
  }
  function openSheet() {
    buildSheet();
    el.sheet.hidden = false;
    el.sheetBackdrop.hidden = false;
  }
  function closeSheet() {
    el.sheet.hidden = true;
    el.sheetBackdrop.hidden = true;
  }

  /* ------------------------------------------------------------
     글씨 크기
     ------------------------------------------------------------ */
  function applyFont(size) {
    const px = Math.min(FONT_MAX, Math.max(FONT_MIN, size));
    document.documentElement.style.setProperty('--script-size', px + 'px');
    write(STORE.font, px);
    el.fontDown.disabled = px <= FONT_MIN;
    el.fontUp.disabled = px >= FONT_MAX;
    return px;
  }
  function currentFont() {
    const saved = parseInt(read(STORE.font) || '', 10);
    return Number.isFinite(saved) ? saved : 23;
  }

  /* ------------------------------------------------------------
     이벤트
     ------------------------------------------------------------ */
  el.prev.addEventListener('click', () => manualByOffset(-1));
  el.next.addEventListener('click', () => manualByOffset(1));
  el.jump.addEventListener('click', openSheet);
  el.sheetClose.addEventListener('click', closeSheet);
  el.sheetBackdrop.addEventListener('click', closeSheet);

  el.followButton.addEventListener('click', () => {
    state.mode = 'follow';
    renderStatus();
    /* 최신 상태를 새로 받아 거기로 간다. 못 받으면 지금 대본을 그대로 둔다. */
    poll();
  });

  el.fontUp.addEventListener('click', () => applyFont(currentFont() + FONT_STEP));
  el.fontDown.addEventListener('click', () => applyFont(currentFont() - FONT_STEP));

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resumeFollow();
  });
  window.addEventListener('pageshow', resumeFollow);     // BFCache 복귀 포함
  window.addEventListener('online', resumeFollow);

  document.addEventListener('keydown', event => {
    if (!el.sheet.hidden && event.key === 'Escape') closeSheet();
  });

  /* ------------------------------------------------------------
     시작

     중계를 기다리지 않는다. 먼저 읽을 것을 띄우고, 조회는 그 다음이다.
     ------------------------------------------------------------ */
  (function init() {
    applyFont(currentFont());

    const saved = read(STORE.last);
    show(isKnown(saved) ? saved : FIRST);

    if (!reader.enabled) {
      state.link = 'off';
      renderStatus();
      return;
    }

    renderStatus();
    poll();
    startPolling();
  })();

  /* 오프라인에서 새로고침해도 대본을 읽을 수 있게 한다.
     등록 범위를 이 폴더로 묶어 학생 Stage·Presenter·체험도구에는 영향이 없다. */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { /* 없어도 그만 */ });
    });
  }
})();
