/* ============================================================
   lecture-live/src/worker.js — 강의 L36 용 분산원장 상태 (읽기 전용)

     GET /v1/chain-status
       200 { ok:true, status:"live"|"stale"|"error", rpc, chain, consensus,
             validators, quorum, height, blocks:[…5개], linked, rpcAt, ageMs }
       503 { ok:false }     원장에서 60초 넘게 값을 못 받았거나 아직 한 번도 못 받음
     그 외 경로 404, GET·OPTIONS 외 405. 쿼리·본문·헤더로 받는 입력이 없다.

   원장 조회는 Durable Object 하나(chain-tracker.js)가 모든 시청자를 대신해 한다.
   같은 2초 안의 요청은 같은 스냅샷을, 동시 요청은 진행 중인 조회 하나를 공유한다.
   그래서 원장이 받는 부하는 시청자 수와 무관하다.

   relay/(모바일 대본 중계)와는 완전히 별개다. 파일·설정·DO·도메인을 공유하지 않는다.
   ============================================================ */

import { createRpc } from './rpc.js';
import { createChainTracker } from './chain-tracker.js';

/** Worker 자체를 보호하는 최소한의 제한. 인증이 아니다. 원장 부하는 조회기가 따로 고정한다. */
const WINDOW_MS = 10000;
const LIMIT_PER_IP = 60;         // 2초 polling 이면 10초에 5건. 12배 여유.
const TRACKED_IPS_MAX = 1000;    // 창 밖 IP 는 지운다. 메모리 상한.

export const STATUS_PATH = '/v1/chain-status';

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
}

/**
 * CORS 헤더. 허용 목록에 있는 Origin 만 돌려준다.
 * Origin 헤더가 없는 요청(curl·wrangler dev 확인)은 CORS 대상이 아니므로 막지 않는다 —
 * CORS 는 인증이 아니라 다른 사이트의 오호출 방지용이다.
 */
function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const allowed = allowedOrigins(env);
  const h = {
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-max-age': '86400',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    vary: 'origin'
  };
  if (origin && allowed.includes(origin)) h['access-control-allow-origin'] = origin;
  return { headers: h, originRejected: Boolean(origin) && !allowed.includes(origin) };
}

function json(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extra }
  });
}

/* ------------------------------------------------------------
   조회기 — 인스턴스 하나만 쓴다 (이름 'chain' 고정)
   ------------------------------------------------------------ */
export class ChainState {
  /**
   * @param {object} ctx  Durable Object state (storage 는 쓰지 않는다 — 메모리만)
   * @param {object} env
   * @param {object} [deps] 테스트용 주입: { tracker, now }
   */
  constructor(ctx, env, deps = {}) {
    this.ctx = ctx;
    this.now = deps.now || (() => Date.now());
    this.tracker = deps.tracker || createChainTracker({
      rpc: createRpc({ url: env.RPC_URL }),
      now: this.now
    });
    /** ip → 최근 요청 시각들 */
    this.windows = new Map();
  }

  overLimit(ip) {
    const t = this.now();
    if (this.windows.size > TRACKED_IPS_MAX) {
      for (const [k, v] of this.windows) if (!v.length || t - v[v.length - 1] >= WINDOW_MS) this.windows.delete(k);
    }
    const w = (this.windows.get(ip) || []).filter(x => t - x < WINDOW_MS);
    if (w.length >= LIMIT_PER_IP) { this.windows.set(ip, w); return true; }
    w.push(t);
    this.windows.set(ip, w);
    return false;
  }

  async fetch(request) {
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405);
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (this.overLimit(ip)) return json({ ok: false, error: 'too many requests' }, 429, { 'retry-after': '10' });

    const s = await this.tracker.status();
    if (!s.ok) return json({ ok: false }, 503, { 'retry-after': '2' });
    const { consecutiveFailures, rpcCalls, ...body } = s;   // 내부 계수는 밖으로 내지 않는다
    return json(body, 200);
  }
}

/* ------------------------------------------------------------
   입구
   ------------------------------------------------------------ */
export default {
  async fetch(request, env) {
    const { headers: cors, originRejected } = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    if (url.pathname !== STATUS_PATH) return json({ error: 'not found' }, 404, cors);
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405, cors);
    if (originRejected) return json({ error: 'origin not allowed' }, 403, cors);

    /* 원장은 하나다. 이름 하나로 고정해 같은 조회기를 쓴다. */
    const id = env.CHAIN_STATE.idFromName('chain');
    const stub = env.CHAIN_STATE.get(id);
    /* DO 로는 IP 만 넘긴다. 쿼리·본문·다른 헤더는 전달하지 않는다. */
    const res = await stub.fetch(new Request(url.origin + STATUS_PATH, {
      method: 'GET',
      headers: { 'cf-connecting-ip': request.headers.get('cf-connecting-ip') || '' }
    }));

    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  }
};
