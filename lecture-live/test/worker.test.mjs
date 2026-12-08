import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { ChainState, STATUS_PATH } from '../src/worker.js';
import { fakeClock } from './fixtures.mjs';

const ORIGIN = 'https://lecture.example';
const BASE = 'https://live.example';

function fakeTracker(result) {
  return { calls: 0, async status() { this.calls += 1; return typeof result === 'function' ? result() : result; } };
}

const LIVE = {
  ok: true, status: 'live', rpc: 'ok', chain: 'advancing', consensus: 'QBFT', validators: 4, quorum: 3,
  height: 10, blocks: [], linked: true, rpcAt: '2026-12-08T00:00:00.000Z', ageMs: 100,
  consecutiveFailures: 0, rpcCalls: 7
};

/** DO namespace 흉내: 이름 하나 → ChainState 인스턴스 하나 */
function env(trackerResult, clock = fakeClock()) {
  const state = new ChainState({}, { ALLOWED_ORIGINS: ORIGIN }, { tracker: fakeTracker(trackerResult), now: clock });
  const received = [];
  return {
    env: {
      ALLOWED_ORIGINS: ORIGIN,
      CHAIN_STATE: {
        idFromName: name => ({ name }),
        get: () => ({ fetch: req => { received.push(req); return state.fetch(req); } })
      }
    },
    state, received, clock
  };
}

const get = (e, headers = {}, path = STATUS_PATH, method = 'GET') =>
  worker.fetch(new Request(BASE + path, { method, headers }), e.env);

test('고정 경로 GET 만 받는다: 404 / 405 / OPTIONS 204', async () => {
  const e = env(LIVE);
  assert.equal((await get(e, {}, '/v1/other')).status, 404);
  assert.equal((await get(e, {}, '/')).status, 404);
  assert.equal((await get(e, {}, STATUS_PATH, 'POST')).status, 405);
  assert.equal((await get(e, {}, STATUS_PATH, 'PUT')).status, 405);
  const opt = await get(e, { origin: ORIGIN }, STATUS_PATH, 'OPTIONS');
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get('access-control-allow-methods'), 'GET, OPTIONS');
  assert.equal(e.state.tracker.calls, 0, '거부된 요청은 조회기에 닿지 않는다');
});

test('CORS: 허용 Origin 은 echo, 다른 Origin 은 403, Origin 없음(curl)은 허용하되 헤더 없음', async () => {
  const e = env(LIVE);
  const ok = await get(e, { origin: ORIGIN });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
  assert.equal(ok.headers.get('vary'), 'origin');
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');

  const bad = await get(e, { origin: 'https://evil.example' });
  assert.equal(bad.status, 403);
  assert.equal(bad.headers.get('access-control-allow-origin'), null);

  const curl = await get(e);
  assert.equal(curl.status, 200);
  assert.equal(curl.headers.get('access-control-allow-origin'), null);
});

test('응답 본문: 내부 계수는 빠지고 상태·Block 만', async () => {
  const e = env(LIVE);
  const body = await (await get(e, { origin: ORIGIN })).json();
  assert.equal(body.ok, true);
  assert.equal(body.status, 'live');
  assert.equal(body.height, 10);
  assert.ok(!('consecutiveFailures' in body));
  assert.ok(!('rpcCalls' in body));
});

test('조회기가 ok:false 면 503 (본문에 원인 문자열 없음)', async () => {
  const e = env({ ok: false, rpc: 'error', consecutiveFailures: 40, rpcCalls: 99 });
  const res = await get(e, { origin: ORIGIN });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { ok: false });
  assert.equal(res.headers.get('retry-after'), '2');
});

test('DO 로는 IP 만 전달한다 (쿼리·본문·다른 헤더 없음)', async () => {
  const e = env(LIVE);
  await worker.fetch(new Request(BASE + STATUS_PATH + '?method=eth_sendRawTransaction', {
    headers: { origin: ORIGIN, 'cf-connecting-ip': '203.0.113.9', 'x-custom': '1', authorization: 'x' }
  }), e.env);
  assert.equal(e.received.length, 1);
  const req = e.received[0];
  assert.equal(new URL(req.url).search, '');
  assert.equal(req.method, 'GET');
  assert.equal(req.headers.get('cf-connecting-ip'), '203.0.113.9');
  assert.equal(req.headers.get('x-custom'), null);
  assert.equal(req.headers.get('authorization'), null);
});

test('IP 당 10초 60건 초과면 429, 다른 IP 는 영향 없음, 창이 지나면 다시 허용', async () => {
  const e = env(LIVE);
  const hit = ip => get(e, { origin: ORIGIN, 'cf-connecting-ip': ip });
  for (let i = 0; i < 60; i++) assert.equal((await hit('198.51.100.1')).status, 200);
  const blocked = await hit('198.51.100.1');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '10');
  assert.equal((await hit('198.51.100.2')).status, 200);
  const calls = e.state.tracker.calls;
  await hit('198.51.100.1');
  assert.equal(e.state.tracker.calls, calls, '429 는 조회기에 닿지 않는다');
  e.clock.advance(10001);
  assert.equal((await hit('198.51.100.1')).status, 200);
});

test('2초 polling 한 대는 제한에 걸리지 않는다 (10초 5건)', async () => {
  const e = env(LIVE);
  for (let i = 0; i < 100; i++) {
    const res = await get(e, { origin: ORIGIN, 'cf-connecting-ip': '192.0.2.1' });
    assert.equal(res.status, 200, `request ${i}`);
    e.clock.advance(2000);
  }
});
