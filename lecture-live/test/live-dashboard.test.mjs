/* 강의 사이트 lecture/live-dashboard.js 의 동작 — 브라우저 없이, 작은 가짜 DOM 과 가짜 시계로.
   확인하는 것: PC2 가 아니면 요청 0 · LIVE 로 숫자 갱신 · STALE 표시 · 실패 누적 시 정적 복원 ·
   거둘 때 타이머와 진행 중인 요청 정리 · 가려지면 쉼 · 첫 값 없으면 포기 · 로컬에서만 주소 덮어쓰기 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../lecture/live-dashboard.js'), 'utf8');
const API = 'https://live.example/v1/chain-status';

/* ---------------- 가짜 DOM (필요한 만큼만) ---------------- */
class El {
  constructor(tag, className = '', attrs = {}) {
    this.tagName = tag; this.className = className; this.attrs = { ...attrs };
    this.children = []; this.textContent = ''; this.hidden = 'hidden' in attrs; this.dataset = {};
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
    }
  }
  append(...els) { for (const e of els) this.children.push(e); return this; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  matches(sel) {
    const m = /^([a-z]+)?((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/.exec(sel);
    if (!m) throw new Error(`selector not supported: ${sel}`);
    if (m[1] && m[1] !== this.tagName) return false;
    for (const c of m[2].split('.').filter(Boolean)) if (!this.className.split(/\s+/).includes(c)) return false;
    for (const a of (m[3].match(/\[[^\]]+\]/g) || [])) {
      const am = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(a);
      const have = am[1] in this.attrs || (am[1].startsWith('data-') && this.dataset[am[1].slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] !== undefined);
      if (!have) return false;
      if (am[2] !== undefined && this.attrs[am[1]] !== am[2]) return false;
    }
    return true;
  }
  querySelectorAll(sel) { const out = []; const walk = e => { for (const c of e.children) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

const SNAP = { height: '128,944', blocks: ['128,940', '128,941', '128,942', '128,943', '128,944'] };
function buildFigure(api = API) {
  const figure = new El('figure', 'np np-live', api === null ? {} : { 'data-live-api': api });
  const shot = new El('div', 'np-shot');
  const bar = new El('div', 'np-bar').append(new El('span', 'np-url'), new El('span', 'np-live-state', { 'data-np': 'state', hidden: '' }));
  const meta = new El('ul', 'np-meta');
  for (const [k, v] of [['consensus', 'QBFT'], ['validators', '4'], ['quorum', '3']]) {
    const strong = new El('strong', 'np-v', { 'data-np': k }); strong.textContent = v;
    meta.append(new El('li').append(strong));
  }
  const height = new El('p', 'np-height-v', { 'data-np': 'height' }); height.textContent = SNAP.height;
  const chain = new El('ol', 'np-chain');
  SNAP.blocks.forEach((n, i) => {
    const li = new El('li', 'np-block', { 'data-np': 'block' });
    const a = new El('span', 'np-block-n'); a.textContent = `#${n}`;
    const b = new El('span', 'np-block-h'); b.textContent = `0xhash…${i}`;
    const c = new El('span', 'np-block-p'); c.textContent = `parent 0xpar…${i}`;
    chain.append(li.append(a, b, c));
  });
  const dl = new El('dl', 'np-latest');
  for (const [k, v] of [['latest-hash', '0x7e3309b5…41ac'], ['latest-parent', '0x2b61a7d4…ef08'], ['latest-tx', '0']]) {
    const dd = new El('dd', '', { 'data-np': k }); dd.textContent = v; dl.append(new El('div').append(dd));
  }
  shot.append(bar, new El('div', 'np-page').append(meta, height, chain, dl));
  const note = new El('p', 'np-live-note', { hidden: '' }); note.textContent = '정적 예시 · 실시간 조회 불가';
  const open = new El('p', 'np-live-open', { hidden: '' });
  figure.append(shot, note, open);
  return figure;
}

/* ---------------- 가짜 브라우저 ---------------- */
function browser({ figure = buildFigure(), hostname = 'lecture.example', search = '', hidden = false } = {}) {
  let now = 1_800_000_000_000;
  let seq = 0;
  const timers = new Map();
  const listeners = new Map();
  const fetches = [];
  let responder = () => ({ ok: true, status: 200, json: async () => ({}) });

  const root = new El('body').append(figure);
  const document = {
    hidden,
    querySelector: sel => root.querySelector(sel),
    addEventListener: (t, fn) => listeners.set(t, fn),
    removeEventListener: (t, fn) => { if (listeners.get(t) === fn) listeners.delete(t); },
    dispatch: t => { const fn = listeners.get(t); if (fn) fn(); }
  };
  const window = {
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; },
    clearTimeout: id => { timers.delete(id); }
  };
  const fetch = (url, init) => {
    const call = { url, init, aborted: false };
    fetches.push(call);
    return new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => { call.aborted = true; const e = new Error('aborted'); e.name = 'AbortError'; reject(e); });
      let r;
      try { r = responder(call); } catch (e) { reject(e); return; }
      if (r && r.pending) return;         // abort 될 때까지 끝나지 않는 요청
      resolve(r);
    });
  };
  const FakeDate = class extends Date { static now() { return now; } };
  const ctx = vm.createContext({
    document, window, fetch, location: { hostname, search },
    sessionStorage: { _: {}, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = v; } },
    AbortController, URL, URLSearchParams, Date: FakeDate, console
  });
  vm.runInContext(SCRIPT, ctx);
  const flush = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };
  return {
    figure, document, fetches, ctx,
    mount: opts => vm.runInContext('mountLiveDashboard', ctx)(opts),
    respond: fn => { responder = fn; },
    flush,
    async advance(ms) {
      const target = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next.t.at)) next = { id, t };
        if (!next) break;
        timers.delete(next.id); now = next.t.at; next.t.fn(); await flush();
      }
      now = target; await flush();
    },
    get pendingTimers() { return timers.size; }
  };
}

const live = (height = 3639170, status = 'live', extra = {}) => ({
  ok: true, status, rpc: status === 'error' ? 'error' : 'ok', chain: status === 'stale' ? 'stalled' : 'advancing',
  consensus: 'QBFT', validators: 4, quorum: 3, height,
  blocks: Array.from({ length: 5 }, (_, i) => ({ number: height - 4 + i, hash: `0x${'a'.repeat(60)}${(height - 4 + i).toString(16).padStart(4, '0')}`, parentHash: `0x${'b'.repeat(64)}`, tx: i, timestamp: 1 })),
  linked: true, rpcAt: '2026-12-08T00:00:00.000Z', ageMs: 500, ...extra
});
const okJson = body => ({ ok: true, status: 200, json: async () => body });
const text = (figure, sel) => figure.querySelector(sel).textContent;

test('PC2 가 아니면(enabled:false) 요청이 한 건도 나가지 않는다', async () => {
  const b = browser();
  const cleanup = b.mount({ enabled: false });
  await b.advance(10000);
  assert.equal(b.fetches.length, 0);
  assert.equal(typeof cleanup, 'function');
  assert.equal(b.pendingTimers, 0);
});

test('채울 자리(figure)가 없는 화면이면 아무 일도 하지 않는다', async () => {
  const b = browser({ figure: new El('div') });
  b.mount({ enabled: true });
  await b.advance(10000);
  assert.equal(b.fetches.length, 0);
});

test('LIVE: 숫자를 제자리에서 바꾸고 2초마다 다시 묻는다', async () => {
  const b = browser();
  b.respond(() => okJson(live(3639170)));
  b.mount({ enabled: true });
  await b.flush();
  assert.equal(b.fetches.length, 1, '시작하자마자 한 번');
  assert.equal(b.fetches[0].url, API);
  assert.equal(b.fetches[0].init.cache, 'no-store');
  const f = b.figure;
  assert.equal(f.dataset.live, 'on');
  assert.equal(text(f, '[data-np="height"]'), '3,639,170');
  assert.equal(text(f, '[data-np="validators"]'), '4');
  assert.equal(text(f, '[data-np="quorum"]'), '3');
  assert.equal(text(f, '[data-np="consensus"]'), 'QBFT');
  const lis = f.querySelectorAll('[data-np="block"]');
  assert.equal(lis[0].querySelector('.np-block-n').textContent, '#3,639,166');
  assert.equal(lis[4].querySelector('.np-block-n').textContent, '#3,639,170');
  assert.match(lis[4].querySelector('.np-block-h').textContent, /^0xaaaaaaaa…[0-9a-f]{4}$/);
  assert.match(lis[4].querySelector('.np-block-p').textContent, /^parent 0xbbbbbbbb…bbbb$/);
  assert.equal(text(f, '[data-np="latest-tx"]'), '4');
  assert.match(text(f, '[data-np="state"]'), /^LIVE · /);
  assert.equal(f.querySelector('[data-np="state"]').hidden, false);
  assert.equal(f.querySelector('.np-live-note').hidden, true);
  assert.equal(f.querySelector('.np-live-open').hidden, false);

  await b.advance(1000);
  assert.equal(b.fetches.length, 1, '2초 전에는 다시 묻지 않는다');
  b.respond(() => okJson(live(3639171)));
  await b.advance(1000);
  assert.equal(b.fetches.length, 2);
  assert.equal(text(f, '[data-np="height"]'), '3,639,171');
  await b.advance(6000);
  assert.equal(b.fetches.length, 5, '2초 간격 유지');
});

test('STALE: 숫자는 두고 갱신 지연을 표시한다', async () => {
  const b = browser();
  b.respond(() => okJson(live(500, 'stale', { ageMs: 12345 })));
  b.mount({ enabled: true });
  await b.flush();
  assert.equal(b.figure.dataset.live, 'stale');
  assert.equal(text(b.figure, '[data-np="height"]'), '500');
  assert.equal(text(b.figure, '[data-np="state"]'), '갱신 지연 · 마지막 Block 12초 전');
});

test('Worker 가 error 를 이어서 주면 마지막 값을 두다가 10초(5회) 뒤 정적 재현으로 되돌린다', async () => {
  const b = browser();
  b.respond(() => okJson(live(777)));
  b.mount({ enabled: true });
  await b.flush();
  b.respond(() => okJson(live(777, 'error')));
  await b.advance(2000);
  assert.equal(b.figure.dataset.live, 'error');
  assert.equal(text(b.figure, '[data-np="height"]'), '777', '마지막 값 유지');
  assert.match(text(b.figure, '[data-np="state"]'), /^원장 응답 없음/);
  await b.advance(6000);                       // 실패 4회
  assert.equal(b.figure.dataset.live, 'error');
  await b.advance(2000);                       // 실패 5회 → 포기
  assert.equal(b.figure.dataset.live, undefined);
  assert.equal(text(b.figure, '[data-np="height"]'), SNAP.height, '정적 글자로 복원');
  assert.equal(b.figure.querySelectorAll('[data-np="block"]')[0].querySelector('.np-block-n').textContent, '#128,940');
  assert.equal(text(b.figure, '[data-np="latest-tx"]'), '0');
  assert.equal(b.figure.querySelector('.np-live-note').hidden, false);
  assert.equal(b.figure.querySelector('[data-np="state"]').hidden, true);
  assert.equal(b.figure.querySelector('.np-live-open').hidden, false, '전체 Dashboard 링크는 남긴다');
  const n = b.fetches.length;
  await b.advance(20000);
  assert.equal(b.fetches.length, n, '포기한 뒤에는 요청이 없다');
  assert.equal(b.pendingTimers, 0);
});

test('네트워크 오류·503·잘못된 본문도 실패로 세고, 5회 연속이면 되돌린다. 성공하면 계수가 초기화된다', async () => {
  const b = browser();
  b.respond(() => okJson(live(1)));
  b.mount({ enabled: true });
  await b.flush();
  const kinds = [
    () => { throw new TypeError('network'); },
    () => ({ ok: false, status: 503, json: async () => ({ ok: false }) }),
    () => okJson({ ok: false }),
    () => okJson({ nonsense: true })
  ];
  for (const k of kinds) { b.respond(k); await b.advance(2000); }
  assert.equal(b.figure.dataset.live, 'error', '4회까지는 되돌리지 않되 LIVE 표시는 즉시 거둔다');
  assert.match(text(b.figure, '[data-np="state"]'), /^조회 실패 · 마지막 갱신 /);
  assert.equal(text(b.figure, '[data-np="height"]'), '1', '숫자는 마지막 값 그대로');
  b.respond(() => okJson(live(2)));
  await b.advance(2000);
  assert.equal(text(b.figure, '[data-np="height"]'), '2');
  assert.equal(b.figure.dataset.live, 'on', '성공하면 LIVE 로 돌아온다');
  for (const k of kinds) { b.respond(k); await b.advance(2000); }
  assert.equal(b.figure.dataset.live, 'error', '성공으로 계수가 초기화돼 다시 4회까지는 되돌리지 않는다');
  b.respond(kinds[0]);
  await b.advance(2000);
  assert.equal(b.figure.dataset.live, undefined, '5회째에 되돌린다');
});

test('처음 값이 10초 안에 오지 않으면 포기한다 (요청도 멈춘다)', async () => {
  const b = browser();
  b.respond(() => { throw new TypeError('network'); });
  b.mount({ enabled: true });
  await b.advance(9000);
  assert.equal(b.figure.querySelector('.np-live-note').hidden, true, '아직 기다리는 중');
  await b.advance(1500);
  assert.equal(b.figure.querySelector('.np-live-note').hidden, false);
  const n = b.fetches.length;
  assert.ok(n <= 6, `10초 동안 요청 ${n}건`);
  await b.advance(10000);
  assert.equal(b.fetches.length, n);
  assert.equal(b.pendingTimers, 0);
});

test('거두면(L36 이탈) 진행 중인 요청을 abort 하고 타이머를 모두 지운다', async () => {
  const b = browser();
  b.respond(() => ({ pending: true }));
  const cleanup = b.mount({ enabled: true });
  await b.flush();
  assert.equal(b.fetches.length, 1);
  assert.equal(b.fetches[0].aborted, false);
  cleanup();
  await b.flush();
  assert.equal(b.fetches[0].aborted, true, '진행 중인 요청 abort');
  assert.equal(b.pendingTimers, 0, '타이머 없음');
  await b.advance(30000);
  assert.equal(b.fetches.length, 1, '이후 요청 없음');
  assert.equal(b.figure.querySelector('.np-live-open').hidden, true);
  assert.equal(b.figure.querySelector('.np-live-note').hidden, true, 'abort 는 실패가 아니다');
});

test('요청 시간 초과(4초)는 실패로 세고 다음 주기로 넘어간다', async () => {
  const b = browser();
  b.respond(() => okJson(live(5)));
  b.mount({ enabled: true });
  await b.flush();
  b.respond(() => ({ pending: true }));
  await b.advance(2000);
  assert.equal(b.fetches.length, 2);
  await b.advance(4100);
  assert.equal(b.fetches[1].aborted, true, '4초 뒤 abort');
  b.respond(() => okJson(live(6)));
  await b.advance(2000);
  assert.equal(text(b.figure, '[data-np="height"]'), '6', '다음 주기에 정상 복귀');
});

test('탭이 가려져 있으면 묻지 않고, 돌아오면 바로 묻는다', async () => {
  const b = browser({ hidden: true });
  b.respond(() => okJson(live(9)));
  b.mount({ enabled: true });
  await b.advance(6000);
  assert.equal(b.fetches.length, 0);
  b.document.hidden = false;
  b.document.dispatch('visibilitychange');
  await b.flush();
  assert.equal(b.fetches.length, 1);
  assert.equal(text(b.figure, '[data-np="height"]'), '9');
});

test('한 시간 넘게 L36 에 머물면 스스로 멈춘다 (Free 플랜 한도 보호)', async () => {
  const b = browser();
  b.respond(() => okJson(live(1)));
  b.mount({ enabled: true });
  await b.advance(60 * 60 * 1000 + 3000);
  assert.equal(b.figure.dataset.live, undefined);
  assert.equal(b.figure.querySelector('.np-live-note').hidden, false);
  assert.ok(b.fetches.length <= 1801 && b.fetches.length >= 1799, `요청 ${b.fetches.length}건`);
  assert.equal(b.pendingTimers, 0);
});

test('주소 덮어쓰기(?live-api=)는 localhost 에서만 받는다. 운영 도메인에서 http 주소는 쓰지 않는다', async () => {
  const prod = browser({ hostname: 'lecture.example', search: '?live-api=http://127.0.0.1:1/v1/chain-status' });
  prod.respond(() => okJson(live(1)));
  prod.mount({ enabled: true });
  await prod.flush();
  assert.equal(prod.fetches[0].url, API, '운영에서는 무시');

  const local = browser({ hostname: '127.0.0.1', search: '?live-api=http://127.0.0.1:8898/v1/chain-status' });
  local.respond(() => okJson(live(1)));
  local.mount({ enabled: true });
  await local.flush();
  assert.equal(local.fetches[0].url, 'http://127.0.0.1:8898/v1/chain-status');

  const insecure = browser({ figure: buildFigure('http://plain.example/v1/chain-status') });
  insecure.mount({ enabled: true });
  await insecure.advance(5000);
  assert.equal(insecure.fetches.length, 0, '운영 도메인에서 http 는 끈다');
});

test('한 시간 자동 종료 뒤 L36 에 다시 들어오면(다시 mount) 조회가 정상 재개된다', async () => {
  const b = browser();
  b.respond(() => okJson(live(1)));
  const cleanup = b.mount({ enabled: true });
  await b.advance(60 * 60 * 1000 + 3000);
  assert.equal(b.figure.dataset.live, undefined, '자동 종료');
  const stopped = b.fetches.length;
  cleanup();                                   // 화면을 떠난다

  /* 같은 figure 로 다시 들어오는 경우(화면을 다시 그리지 않은 최악의 가정)에도 재개돼야 한다 */
  b.respond(() => okJson(live(2)));
  const cleanup2 = b.mount({ enabled: true });
  await b.flush();
  assert.equal(b.fetches.length, stopped + 1, '재진입 즉시 다시 묻는다');
  assert.equal(b.figure.dataset.live, 'on');
  assert.equal(text(b.figure, '[data-np="height"]'), '2');
  assert.equal(b.figure.querySelector('.np-live-note').hidden, true, '라벨이 걷힌다');
  assert.equal(b.figure.querySelector('.np-live-open').hidden, false);
  await b.advance(4000);
  assert.equal(b.fetches.length, stopped + 3, '2초 간격으로 이어진다');
  cleanup2();

  /* 화면을 다시 그린 경우(새 figure) — 실제 app.js 의 render 경로 */
  const fresh = browser();
  fresh.respond(() => okJson(live(3)));
  fresh.mount({ enabled: true });
  await fresh.flush();
  assert.equal(fresh.fetches.length, 1);
  assert.equal(text(fresh.figure, '[data-np="height"]'), '3');
});

const localTime = iso => new Date(iso).toLocaleTimeString('ko-KR', { hour12: false });

test('Validator·Quorum·Consensus 가 null 이면 정적 예시 값을 남기지 않고 — 로 비운다', async () => {
  const b = browser();
  b.respond(() => okJson(live(10, 'live', { consensus: null, validators: null, quorum: null })));
  b.mount({ enabled: true });
  await b.flush();
  assert.equal(text(b.figure, '[data-np="consensus"]'), '—');
  assert.equal(text(b.figure, '[data-np="validators"]'), '—');
  assert.equal(text(b.figure, '[data-np="quorum"]'), '—');
  assert.equal(text(b.figure, '[data-np="height"]'), '10');
  // 되돌리면 정적 예시 값으로
  b.respond(() => { throw new TypeError('network'); });
  await b.advance(10000);
  assert.equal(text(b.figure, '[data-np="validators"]'), '4');
  assert.equal(text(b.figure, '[data-np="consensus"]'), 'QBFT');
});

test('표시 시각은 브라우저의 지금이 아니라 Worker 의 rpcAt 이다 (LIVE · 원장 응답 없음 · 조회 실패 모두)', async () => {
  const RPC_AT = '2026-12-08T05:12:33.120Z';
  const b = browser();
  b.respond(() => okJson(live(10, 'live', { rpcAt: RPC_AT })));
  b.mount({ enabled: true });
  await b.flush();
  assert.equal(text(b.figure, '[data-np="state"]'), `LIVE · ${localTime(RPC_AT)}`);

  // Worker 는 살아 있지만 원장을 못 보는 중 — Worker 가 준 마지막 성공 시각을 쓴다
  const OLD = '2026-12-08T05:10:00.000Z';
  b.respond(() => okJson(live(10, 'error', { rpcAt: OLD })));
  await b.advance(2000);
  assert.equal(b.figure.dataset.live, 'error');
  assert.equal(text(b.figure, '[data-np="state"]'), `원장 응답 없음 · 마지막 갱신 ${localTime(OLD)}`);

  // Worker 자체에 닿지 못함 — 마지막으로 성공한 응답의 rpcAt
  b.respond(() => okJson(live(11, 'live', { rpcAt: RPC_AT })));
  await b.advance(2000);
  assert.equal(b.figure.dataset.live, 'on');
  b.respond(() => { throw new TypeError('network'); });
  await b.advance(2000);
  assert.equal(b.figure.dataset.live, 'error', '조회 실패 즉시 LIVE 표시를 거둔다');
  assert.equal(text(b.figure, '[data-np="state"]'), `조회 실패 · 마지막 갱신 ${localTime(RPC_AT)}`);
  assert.equal(text(b.figure, '[data-np="height"]'), '11', '숫자는 마지막 값 그대로');
});

test('visibilitychange 가 요청 도중에 오면 중복 요청을 만들지 않고, 거둔 뒤에는 아무 요청도 없다', async () => {
  const b = browser();
  b.respond(() => ({ pending: true }));
  const cleanup = b.mount({ enabled: true });
  await b.flush();
  assert.equal(b.fetches.length, 1);
  b.document.hidden = false;
  b.document.dispatch('visibilitychange');
  b.document.dispatch('visibilitychange');
  await b.flush();
  assert.equal(b.fetches.length, 1, '진행 중이면 새 요청을 만들지 않는다');
  assert.equal(b.pendingTimers, 2, '타이머는 readyTimer 와 요청 시간 초과 하나씩뿐(중복 polling 없음)');

  // 요청이 끝나면 다음 주기 하나만 잡힌다
  b.respond(() => okJson(live(1)));
  await b.advance(4100);                      // 4초 시간 초과 → 실패 → 2초 뒤 다음 주기
  const n = b.fetches.length;
  b.document.dispatch('visibilitychange');    // 가려졌다 돌아옴(진행 중 아님) → 즉시 1건
  await b.flush();
  assert.equal(b.fetches.length, n + 1);
  await b.advance(1000);
  assert.equal(b.fetches.length, n + 1, '즉시 조회가 다음 주기를 대신한다(2초 전에는 또 묻지 않는다)');
  await b.advance(1000);
  assert.equal(b.fetches.length, n + 2);

  cleanup();
  const after = b.fetches.length;
  b.document.dispatch('visibilitychange');
  await b.advance(30000);
  assert.equal(b.fetches.length, after, '거둔 뒤 visibilitychange 는 무시된다');
  assert.equal(b.pendingTimers, 0);
  assert.equal(b.fetches.every(f => f.aborted || f.url), true);
});

test('Worker 의 linked:false 면 이어진 Chain 으로 표시하지 않는다', async () => {
  const b = browser();
  b.respond(() => okJson(live(10, 'live', { linked: false })));
  b.mount({ enabled: true });
  await b.flush();
  assert.equal(b.figure.dataset.live, 'on');
  assert.equal(b.figure.dataset.linked, 'no');
  assert.match(text(b.figure, '[data-np="state"]'), / · Block 연결 미확인$/);
  assert.match(b.figure.querySelector('.np-shot').getAttribute('aria-label'), /연결 미확인/);
  b.respond(() => okJson(live(11, 'live', { linked: true })));
  await b.advance(2000);
  assert.equal(b.figure.dataset.linked, 'yes');
  assert.doesNotMatch(text(b.figure, '[data-np="state"]'), /연결 미확인/);
  b.respond(() => okJson(live(11, 'stale', { linked: false })));
  await b.advance(2000);
  assert.equal(b.figure.dataset.linked, 'no');
  assert.match(text(b.figure, '[data-np="state"]'), /^갱신 지연 .* · Block 연결 미확인$/);
  // 되돌리면 표시도 걷힌다
  b.respond(() => { throw new TypeError('network'); });
  await b.advance(10000);
  assert.equal(b.figure.dataset.linked, undefined);
});
