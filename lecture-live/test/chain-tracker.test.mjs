import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChainTracker, POLL_MS, STALE_AFTER_MS, GIVE_UP_MS, CHAIN_LENGTH } from '../src/chain-tracker.js';
import { fakeChain, fakeClock } from './fixtures.mjs';

function setup(opts = {}) {
  const clock = fakeClock();
  const chain = fakeChain({ now: clock, ...opts });
  const tracker = createChainTracker({ rpc: chain.rpc, now: clock });
  return { clock, chain, tracker };
}

test('첫 조회: latest 1건 + 이전 4개 일괄 1건, Block 5개가 이어져 있고 LIVE', async () => {
  const { chain, tracker } = setup({ start: 100 });
  const s = await tracker.status();
  assert.equal(s.ok, true);
  assert.equal(s.status, 'live');
  assert.equal(s.rpc, 'ok');
  assert.equal(s.chain, 'advancing');
  assert.equal(s.height, 100);
  assert.deepEqual(s.blocks.map(b => b.number), [96, 97, 98, 99, 100]);
  assert.equal(s.linked, true);
  assert.equal(s.consensus, 'QBFT');
  assert.equal(s.validators, 4);
  assert.equal(s.quorum, 3);
  assert.deepEqual(chain.calls, [['getBlock', 'latest'], ['getBlocks', [96, 97, 98, 99]]]);
  assert.equal(tracker.rpcCalls, 2);
  assert.ok(!('extraData' in s.blocks[0]), '원장 응답을 그대로 흘리지 않는다');
});

test('2초 안의 요청은 원장을 다시 묻지 않는다', async () => {
  const { clock, chain, tracker } = setup();
  await tracker.status();
  const before = chain.calls.length;
  for (let i = 0; i < 20; i++) { clock.advance(50); await tracker.status(); }   // 1초 경과
  assert.equal(chain.calls.length, before);
  clock.advance(POLL_MS);
  await tracker.status();
  assert.equal(chain.calls.length, before + 1, '주기가 지나면 latest 1건');
});

test('동시 요청은 진행 중인 조회 하나를 공유한다', async () => {
  const { chain, tracker } = setup();
  let release;
  chain.delay = new Promise(r => { release = r; });
  const pending = Array.from({ length: 10 }, () => tracker.status());
  await Promise.resolve();
  assert.equal(chain.calls.length, 1, '10건이 동시에 와도 원장 요청은 1건');
  release();
  const results = await Promise.all(pending);
  assert.equal(new Set(results.map(r => r.height)).size, 1, '모두 같은 스냅샷');
  assert.equal(chain.calls.length, 2, 'latest + 이전 4개 일괄');
});

test('새 Block: 올라간 만큼만 받는다 (+1 이면 latest 1건, +3 이면 latest + 사이 2개 일괄)', async () => {
  const { clock, chain, tracker } = setup({ start: 100 });
  await tracker.status();
  chain.mint(1); clock.advance(POLL_MS);
  let s = await tracker.status();
  assert.equal(s.height, 101);
  assert.deepEqual(chain.calls.at(-1), ['getBlock', 'latest']);
  assert.deepEqual(s.blocks.map(b => b.number), [97, 98, 99, 100, 101]);

  chain.mint(3); clock.advance(POLL_MS);
  s = await tracker.status();
  assert.equal(s.height, 104);
  assert.deepEqual(chain.calls.at(-1), ['getBlocks', [102, 103]]);
  assert.deepEqual(s.blocks.map(b => b.number), [100, 101, 102, 103, 104]);
  assert.equal(s.linked, true);

  chain.mint(20); clock.advance(POLL_MS);
  s = await tracker.status();
  assert.equal(s.height, 124);
  assert.deepEqual(chain.calls.at(-1), ['getBlocks', [120, 121, 122, 123]], '상한은 CHAIN_LENGTH-1');
  assert.equal(s.blocks.length, CHAIN_LENGTH);
});

test('LIVE ↔ STALE 는 높이 증가 관측으로, RPC 통신과 구분해 판정한다', async () => {
  const { clock, chain, tracker } = setup();
  await tracker.status();
  // 원장은 응답하지만 새 Block 이 없다
  for (let t = 0; t <= STALE_AFTER_MS; t += POLL_MS) { clock.advance(POLL_MS); await tracker.status(); }
  clock.advance(POLL_MS);
  let s = await tracker.status();
  assert.equal(s.rpc, 'ok', '통신은 정상');
  assert.equal(s.chain, 'stalled');
  assert.equal(s.status, 'stale');
  assert.ok(s.ageMs > STALE_AFTER_MS);
  // 새 Block 이 오면 바로 LIVE
  chain.mint(1); clock.advance(POLL_MS);
  s = await tracker.status();
  assert.equal(s.status, 'live');
  assert.equal(s.chain, 'advancing');
  assert.ok(s.ageMs < POLL_MS);
});

test('RPC 장애: 스냅샷은 유지하고 status=error, 조회 빈도와 중복 방지는 그대로', async () => {
  const { clock, chain, tracker } = setup({ start: 50 });
  await tracker.status();
  chain.failing = true;
  clock.advance(POLL_MS);
  const before = chain.calls.length;
  const burst = await Promise.all(Array.from({ length: 10 }, () => tracker.status()));
  assert.equal(chain.calls.length, before + 1, '장애 중 동시 10건 → 원장 요청 1건');
  for (const s of burst) {
    assert.equal(s.ok, true);
    assert.equal(s.status, 'error');
    assert.equal(s.rpc, 'error');
    assert.equal(s.height, 50, '마지막 성공 스냅샷 유지');
  }
  clock.advance(1000);
  await tracker.status();
  assert.equal(chain.calls.length, before + 1, '2초 안에는 재시도 없음');
  clock.advance(1000);
  await tracker.status();
  assert.equal(chain.calls.length, before + 2, '2초마다 한 번만 재시도');
  // 복구
  chain.failing = false; chain.mint(1); clock.advance(POLL_MS);
  const s = await tracker.status();
  assert.equal(s.rpc, 'ok');
  assert.equal(s.height, 51);
  assert.equal(s.status, 'live');
});

test('60초 넘게 못 받으면 ok:false, 처음부터 실패해도 ok:false', async () => {
  const { clock, chain, tracker } = setup();
  await tracker.status();
  chain.failing = true;
  let s;
  for (let t = 0; t <= GIVE_UP_MS; t += POLL_MS) { clock.advance(POLL_MS); s = await tracker.status(); }
  assert.equal(s.ok, false);
  assert.equal(s.rpc, 'error');

  const fresh = setup();
  fresh.chain.failing = true;
  const first = await fresh.tracker.status();
  assert.equal(first.ok, false);
  assert.equal(fresh.chain.calls.length, 1);
});

test('시간 초과(abort)도 장애로 센다', async () => {
  const { clock, chain, tracker } = setup();
  await tracker.status();
  chain.rpc.getBlock = async () => { const e = new Error('aborted'); e.name = 'TimeoutError'; throw e; };
  clock.advance(POLL_MS);
  const s = await tracker.status();
  assert.equal(s.status, 'error');
  assert.equal(s.ok, true);
});

test('높이가 줄면 추측하지 않고 다시 채운다', async () => {
  const { clock, chain, tracker } = setup({ start: 100 });
  await tracker.status();
  chain.rewind(90); clock.advance(POLL_MS);
  const s = await tracker.status();
  assert.equal(s.height, 90);
  assert.deepEqual(s.blocks.map(b => b.number), [86, 87, 88, 89, 90]);
  assert.equal(s.linked, true);
});

test('extraData 가 QBFT 형식이 아니면 Validator·Quorum·Consensus 를 비운다', async () => {
  const { tracker } = setup({ extraData: '0x00' });
  const s = await tracker.status();
  assert.equal(s.validators, null);
  assert.equal(s.quorum, null);
  assert.equal(s.consensus, null);
  assert.equal(s.height, 100, '나머지 값은 그대로');
});
