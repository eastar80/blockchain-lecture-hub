/* ============================================================
   lecture-live/src/chain-tracker.js — 원장의 "지금" 을 따라가는 단일 조회기

   mini-financial-dlt 의 frontend/src/app/lecture/useLiveChain.ts 가 브라우저에서
   하던 일을 서버(Durable Object) 한 곳으로 옮긴 것이다.
     - 주기마다 최신 Block 을 보고, 높이가 올라간 만큼만 새 Block 을 받는다
     - 최근 CHAIN_LENGTH 개를 유지한다
     - 높이가 올라가는 것을 관측한 시각으로 STALE 을 판정한다

   이 조회기 하나가 모든 시청자를 대신해 원장을 본다. 그래서
     - 같은 2초 안의 요청은 모두 같은 스냅샷을 받는다 (원장 요청 0건)
     - 동시에 들어온 요청은 진행 중인 조회 하나를 함께 기다린다 (중복 요청 0건)
     - 원장이 응답하지 않아도 2초에 한 번만 다시 시도한다 (장애 중에도 같은 빈도)
   즉 원장이 받는 부하는 시청자 수와 무관하게 "조회기 1개" 로 고정된다.

   판정 두 가지를 구분한다.
     rpc    ok | error      마지막 조회가 성공했는가 (통신 상태)
     chain  advancing | stalled   최근 STALE_AFTER_MS 안에 높이가 올라갔는가 (원장 상태)
   둘을 합친 status 는 화면이 바로 쓰기 위한 요약이다.
     live   rpc ok  + advancing
     stale  rpc ok  + stalled        (원장이 느리거나 멈춤; 숫자는 맞다)
     error  rpc error               (마지막 성공 스냅샷을 그대로 둔다)
   마지막 성공이 GIVE_UP_MS 보다 오래됐거나 스냅샷이 아예 없으면 ok:false 다.

   플랫폼에 기대지 않는다(fetch·시계를 주입받는다). 그래서 Node 로 테스트한다.
   ============================================================ */

import { readValidatorCount, quorumFor } from './qbft.js';

/** 화면에 남길 Block 개수. 정적 재현과 같은 5개다. */
export const CHAIN_LENGTH = 5;
/** 조회·캐시 주기. 사용자 결정으로 우선 2초. */
export const POLL_MS = 2000;
/** 이 시간 이상 새 Block 이 없으면 멈춘 것으로 본다. 2초 Block 기준 5개분이다. */
export const STALE_AFTER_MS = 10000;
/** 이 시간 이상 원장에서 값을 못 받으면 스냅샷을 더 내주지 않는다. */
export const GIVE_UP_MS = 60000;

/**
 * @param {object} options
 * @param {{ getBlock(h): Promise<object>, getBlocks(hs): Promise<object[]> }} options.rpc
 * @param {() => number} [options.now] 밀리초 시계. 테스트에서 바꿔 끼운다.
 * @param {number} [options.pollMs]
 */
export function createChainTracker({ rpc, now = () => Date.now(), pollMs = POLL_MS }) {
  /** 오래된 것부터 최신 순, 길이 ≤ CHAIN_LENGTH. */
  let blocks = [];
  /** 마지막 조회 시도 시각(성공·실패 모두). 조회 빈도는 이 값으로만 제한한다. */
  let attemptedAt = -Infinity;
  /** 마지막으로 원장에서 값을 받은 시각. */
  let okAt = null;
  /** 높이가 올라가는 것을 관측한 시각. 첫 관측 전에는 null(Block timestamp 로 대신). */
  let advancedAt = null;
  let consecutiveFailures = 0;
  /** 진행 중인 조회. 동시 요청은 이것을 함께 기다린다. */
  let inflight = null;
  /** 원장 요청 횟수(테스트·검증용 계수). */
  let rpcCalls = 0;

  async function refresh(t) {
    rpcCalls += 1;
    const latest = await rpc.getBlock('latest');
    const known = blocks.length ? blocks[blocks.length - 1].number : null;

    if (known === null) {
      const first = Math.max(0, latest.number - CHAIN_LENGTH + 1);
      const heights = [];
      for (let h = first; h < latest.number; h++) heights.push(h);
      const earlier = heights.length ? (rpcCalls += 1, await rpc.getBlocks(heights)) : [];
      blocks = [...earlier, latest];
    } else if (latest.number > known) {
      const from = Math.max(known + 1, latest.number - CHAIN_LENGTH + 1);
      const heights = [];
      for (let h = from; h < latest.number; h++) heights.push(h);
      const between = heights.length ? (rpcCalls += 1, await rpc.getBlocks(heights)) : [];
      blocks = [...blocks, ...between, latest].slice(-CHAIN_LENGTH);
      advancedAt = t;
    } else if (latest.number < known) {
      // 높이가 줄었다 — 다른 노드로 바뀌었거나 재구성. 추측하지 않고 처음부터 다시 채운다.
      blocks = [];
      return refresh(t);
    }
    okAt = t;
    consecutiveFailures = 0;
  }

  function build(t) {
    if (!blocks.length || okAt === null || t - okAt > GIVE_UP_MS) {
      return { ok: false, rpc: 'error', consecutiveFailures, rpcCalls };
    }
    const latest = blocks[blocks.length - 1];
    const sinceAdvance = advancedAt === null ? t - latest.timestamp * 1000 : t - advancedAt;
    const advancing = sinceAdvance <= STALE_AFTER_MS;
    const rpcOk = consecutiveFailures === 0;
    const validators = readValidatorCount(latest.extraData);
    const linked = blocks.length >= 2 &&
      blocks.every((b, i) => i === 0 || b.parentHash === blocks[i - 1].hash);

    return {
      ok: true,
      status: !rpcOk ? 'error' : advancing ? 'live' : 'stale',
      rpc: rpcOk ? 'ok' : 'error',
      chain: advancing ? 'advancing' : 'stalled',
      consensus: validators === null ? null : 'QBFT',
      validators,
      quorum: validators === null ? null : quorumFor(validators),
      height: latest.number,
      blocks: blocks.map(b => ({ number: b.number, hash: b.hash, parentHash: b.parentHash, timestamp: b.timestamp, tx: b.tx })),
      linked,
      rpcAt: new Date(okAt).toISOString(),
      ageMs: Math.max(0, Math.round(sinceAdvance)),
      consecutiveFailures,
      rpcCalls
    };
  }

  return {
    /** 현재 상태. 필요하면(주기가 지났으면) 원장을 한 번 조회한 뒤 돌려준다. */
    async status() {
      // 조회가 진행 중이면 결과를 함께 기다린다 — 첫 스냅샷 전에 빈 답을 주지 않기 위해서다.
      if (inflight) {
        await inflight;
        return build(now());
      }
      const t = now();
      if (t - attemptedAt < pollMs) return build(t);
      attemptedAt = t;
      inflight = refresh(t)
        .catch(() => { consecutiveFailures += 1; })
        .finally(() => { inflight = null; });
      await inflight;
      return build(now());
    },
    /** 테스트·검증용. */
    get rpcCalls() { return rpcCalls; }
  };
}
