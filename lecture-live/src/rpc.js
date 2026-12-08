/* ============================================================
   lecture-live/src/rpc.js — 읽기 전용 JSON-RPC 클라이언트

   mini-financial-dlt 의 frontend/src/lib/lectureRpc.ts 에서 필요한 부분만 옮겼다.
   Worker 가 원장에 보내는 메서드는 이 파일에 적힌 것이 전부다.
   호출하는 쪽(브라우저)에서 받은 값은 어떤 것도 여기로 들어오지 않는다 —
   그래서 이 Worker 는 범용 RPC 프록시가 될 수 없다.

   cache: 'no-store' 는 필수다. 이 화면의 1순위 요구사항이 "Block Height 가 올라가는
   것이 보인다" 인데, 중간 어디든 캐시가 끼면 숫자가 멈춘 것처럼 보인다.
   ============================================================ */

export const RPC_TIMEOUT_MS = 4000;

/** 원장 쪽 로그에서 이 Worker 의 요청을 구분하기 위한 표시. 비밀값이 아니다. */
export const USER_AGENT = 'lecture-live/1 (+read-only chain status)';

export class RpcError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RpcError';
  }
}

function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

async function post(url, fetchImpl, body) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: timeoutSignal(RPC_TIMEOUT_MS)
  });
  if (!response.ok) throw new RpcError(`HTTP ${response.status}`);
  return response.json();
}

/**
 * 읽기 전용 RPC 클라이언트를 만든다.
 * @param {{ url: string, fetch?: typeof fetch }} options
 */
export function createRpc({ url, fetch: fetchImpl = globalThis.fetch.bind(globalThis) }) {
  if (typeof url !== 'string' || !/^https?:\/\//.test(url)) throw new TypeError('rpc: url required');

  async function call(method, params) {
    const payload = await post(url, fetchImpl, { jsonrpc: '2.0', id: 1, method, params });
    if (payload && payload.error) throw new RpcError(`${method}: ${payload.error.message} (${payload.error.code})`);
    if (!payload || payload.result === undefined || payload.result === null) throw new RpcError(`${method}: empty`);
    return payload.result;
  }

  /** JSON-RPC 일괄 요청. 응답 순서는 규격상 보장되지 않으므로 id 로 제자리에 꽂는다. */
  async function callBatch(requests) {
    if (requests.length === 0) return [];
    const payload = await post(url, fetchImpl,
      requests.map((r, id) => ({ jsonrpc: '2.0', id, method: r.method, params: r.params })));
    if (!Array.isArray(payload)) {
      const message = payload && payload.error ? payload.error.message : 'not an array';
      throw new RpcError(`batch: ${message}`);
    }
    const out = new Array(requests.length);
    let filled = 0;
    for (const entry of payload) {
      if (entry.error) throw new RpcError(`batch: ${entry.error.message} (${entry.error.code})`);
      if (typeof entry.id !== 'number' || entry.id < 0 || entry.id >= requests.length) continue;
      if (entry.result === undefined || entry.result === null) throw new RpcError('batch: empty item');
      out[entry.id] = entry.result;
      filled += 1;
    }
    if (filled !== requests.length) throw new RpcError(`batch: ${filled}/${requests.length}`);
    return out;
  }

  const tag = height => (height === 'latest' ? 'latest' : `0x${height.toString(16)}`);

  return {
    /** Chain ID. 접근 실측용 한 번만 쓴다. */
    chainId: () => call('eth_chainId', []),

    /** Block 하나. Transaction 은 Hash 목록만 받는다(false) — 길이만 쓴다. */
    async getBlock(height) {
      const block = await call('eth_getBlockByNumber', [tag(height), false]);
      return normalizeBlock(block, height);
    },

    /** 연속한 Block 들을 요청 한 건으로 받는다. */
    async getBlocks(heights) {
      const blocks = await callBatch(heights.map(h => ({ method: 'eth_getBlockByNumber', params: [tag(h), false] })));
      return blocks.map((b, i) => normalizeBlock(b, heights[i]));
    }
  };
}

const HASH = /^0x[0-9a-fA-F]{64}$/;

function hexToInt(hex, what) {
  if (typeof hex !== 'string' || !/^0x[0-9a-fA-F]+$/.test(hex)) throw new RpcError(`${what}: not hex`);
  const n = Number(BigInt(hex));
  if (!Number.isSafeInteger(n)) throw new RpcError(`${what}: out of range`);
  return n;
}

/** 화면에 필요한 필드만 추리고 형식을 확인한다. 원장 응답을 그대로 흘리지 않는다. */
export function normalizeBlock(block, expected) {
  if (!block || typeof block !== 'object') throw new RpcError('block: missing');
  const number = hexToInt(block.number, 'block.number');
  if (expected !== 'latest' && number !== expected) throw new RpcError(`block: expected ${expected}, got ${number}`);
  if (!HASH.test(block.hash) || !HASH.test(block.parentHash)) throw new RpcError('block: bad hash');
  if (!Array.isArray(block.transactions)) throw new RpcError('block: transactions');
  return {
    number,
    hash: block.hash.toLowerCase(),
    parentHash: block.parentHash.toLowerCase(),
    timestamp: hexToInt(block.timestamp, 'block.timestamp'),
    tx: block.transactions.length,
    extraData: typeof block.extraData === 'string' ? block.extraData : ''
  };
}
