/* ============================================================
   lecture/live-dashboard.js — L36 에 실제 분산원장 Dashboard 를 끼운다

   L36 은 강의를 열며 보여준 분산원장 화면을 끝에서 다시 보는 자리다.
   그 자리에 **지금 실제로 돌아가고 있는 원장**을 띄우면, "이게 진짜 돌아갑니다" 를
   말이 아니라 올라가는 숫자로 보여줄 수 있다.

   다만 이것은 **덧붙이는 기능**이다. 실패해도 강의가 멈추면 안 된다.
   그래서 정적 재현을 먼저 그려 두고, 실시간 화면이 "준비됐다" 고 알려올 때만 바꾼다.
   알려오지 않으면 정적 재현이 그대로 남고 작은 라벨 하나만 붙는다.

   ------------------------------------------------------------
   언제 끼우는가 — PC2 모드에서만

   iframe 하나가 뜨면 그 창은 1초마다 원장을 조회한다. 강의장 PC 한 대면 아무 문제가
   없지만, 강의 사이트는 공개돼 있어서 **아무나 L36 을 열 때마다** 운영 중인 Besu 노드로
   조회가 나가게 된다. 강의와 무관한 부하를 공개 원장에 얹을 이유가 없다.

   그래서 실제로 강의를 진행 중인 화면(PC2)에서만 끼운다. 미리보기(Presenter 축소화면 ·
   PDF 생성)에서는 끼우지 않는다 — 거기서 필요한 것은 언제 뽑아도 같은 그림이다.

   ------------------------------------------------------------
   어떻게 믿는가

   iframe 안은 다른 origin(dlt.mrdion.kim)이다. 거기서 오는 메시지를 그대로 믿지 않는다.
     1. event.origin 이 그 주소인가
     2. event.source 가 **내가 만든 그 iframe** 인가 (다른 창이 흉내 낼 수 없다)
     3. 약속한 형식인가
   셋을 모두 통과한 것만 읽고, 읽는 것도 상태 문자열 하나뿐이다.
   ============================================================ */

/** 실시간 화면이 사는 곳. 여기서 온 메시지가 아니면 보지 않는다. */
const LIVE_ORIGIN = 'https://dlt.mrdion.kim';

/** iframe 이 부모에게 상태를 알릴 때 쓰기로 한 형식. */
const LIVE_MESSAGE = 'LECTURE_DLT_STATUS';

/**
 * 준비됐다는 연락을 이만큼 기다린다.
 *
 * 강의장 Wi-Fi 에서 Next.js 화면이 뜨고 원장을 한 번 조회해 숫자를 띄우기까지가 기준이다.
 * 너무 짧으면 멀쩡한 연결을 포기하고, 너무 길면 안 될 것을 붙잡고 있는 동안 강사가
 * 빈 화면을 보게 된다. 11초면 느린 회선도 대개 넘기고, 강사가 "안 되는구나" 하고
 * 넘어가기 전에 판정이 끝난다.
 */
const LIVE_READY_TIMEOUT_MS = 11000;

/**
 * L36 화면에 실시간 Dashboard 를 끼운다.
 *
 * 화면을 다시 그릴 때마다 불린다. 끼울 자리가 없으면(= 다른 화면이면) 아무 일도 하지 않고,
 * 이전 화면에 끼워 둔 것이 있으면 먼저 거둔다 — 안 보이는 iframe 이 뒤에서 계속 원장을
 * 조회하게 두지 않기 위해서다.
 *
 * @param {object} options
 * @param {boolean} options.enabled 끼울 것인가. 호출자가 PC2·미리보기를 판단해 넘긴다.
 * @returns {() => void} 거두는 함수. 다음 호출 때 자동으로 불린다.
 */
function mountLiveDashboard({ enabled }) {
  const figure = document.querySelector('.np-live[data-live-src]');
  if (!figure || !enabled) return () => {};

  const stack = figure.querySelector('.np-stack');
  const note = figure.querySelector('.np-live-note');
  const open = figure.querySelector('.np-live-open');
  const src = figure.dataset.liveSrc;
  if (!stack || !src) return () => {};

  /* 전체 Dashboard 로 나가는 길은 실시간을 시도하는 순간부터 열어 둔다.
     실시간이 실패하더라도 강사가 직접 열어 보여 줄 수 있어야 하기 때문이다. */
  if (open) open.hidden = false;

  const frame = document.createElement('iframe');
  frame.className = 'np-live-frame';
  frame.src = src;
  frame.title = '실시간 분산원장 Dashboard';
  /* 학생에게 보여주는 화면이고 누를 것이 없다. Tab 으로 들어가지 않게 한다. */
  frame.tabIndex = -1;
  frame.setAttribute('loading', 'eager');
  /* 저쪽은 referrer 의 origin 으로 "강의 사이트가 띄운 것인가" 를 판단한다.
     기본값에 맡기지 않고 origin 까지는 반드시 가도록 못 박는다. */
  frame.setAttribute('referrerpolicy', 'origin');
  /* 읽기 전용 화면이라 폼·팝업·상위창 이동·다운로드를 모두 막는다.
     allow-same-origin 은 빼면 안 된다 — 빼면 iframe 이 **출처 없는 창**이 되어
     (1) 보내오는 메시지의 origin 이 "null" 로 바뀌어 아래 검사를 통과할 수 없고
     (2) 저쪽이 자기 /rpc 를 부르는 것조차 교차 출처가 되어 막힌다.
     이 값은 자기 자신의 origin 을 유지하라는 뜻이지 이 사이트와 같아지라는 뜻이 아니다 —
     다른 origin 이므로 iframe 은 여전히 이 페이지를 들여다볼 수 없다. */
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');

  let settled = false;
  let timer = 0;

  function cleanup() {
    window.removeEventListener('message', onMessage);
    window.clearTimeout(timer);
    frame.remove();
    figure.removeAttribute('data-live');
    if (note) note.hidden = true;
    if (open) open.hidden = true;
  }

  /** 실시간으로 바꾼다. 정적 재현은 CSS 가 감춘다(제거하지는 않는다). */
  function goLive() {
    settled = true;
    window.clearTimeout(timer);
    figure.dataset.live = 'on';
    if (note) note.hidden = true;
  }

  /** 실시간을 포기한다. iframe 을 거둬 조회를 멈추고 정적 재현만 남긴다. */
  function giveUp() {
    settled = true;
    window.clearTimeout(timer);
    window.removeEventListener('message', onMessage);
    frame.remove();
    figure.removeAttribute('data-live');
    if (note) note.hidden = false;
  }

  function onMessage(event) {
    if (event.origin !== LIVE_ORIGIN) return;
    // 같은 origin 의 다른 창이 끼어들 수 없게, 내가 만든 그 창인지까지 본다.
    if (event.source !== frame.contentWindow) return;
    const data = event.data;
    if (!data || data.type !== LIVE_MESSAGE) return;

    if (data.status === 'ready' || data.status === 'stale') {
      /* stale 은 원장이 잠깐 느린 것이지 화면이 틀린 것이 아니다.
         실시간 화면이 스스로 "갱신 지연" 이라고 적어 두므로 그대로 보여준다. */
      goLive();
      return;
    }
    if (data.status === 'error') giveUp();
  }

  window.addEventListener('message', onMessage);
  timer = window.setTimeout(() => { if (!settled) giveUp(); }, LIVE_READY_TIMEOUT_MS);

  /* iframe 이 아예 뜨지 못하는 경우(차단·오프라인)도 기다리지 않고 접는다.
     차단은 load 가 아니라 error 로 오기도 하고, 아무 일도 안 일어나기도 한다 —
     후자는 위의 timeout 이 받는다. */
  frame.addEventListener('error', () => { if (!settled) giveUp(); });

  stack.appendChild(frame);
  return cleanup;
}
