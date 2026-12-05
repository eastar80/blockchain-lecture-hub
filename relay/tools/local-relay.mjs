/* relay/tools/local-relay.mjs — 로컬 검증용 중계

   src/worker.js 와 같은 계약을 Node 하나로 재현한다. Cloudflare 배포 없이
   PC2 ↔ 휴대폰 동작을 끝까지 확인하기 위한 것이다. 운영에 쓰지 않는다.
   Durable Object 의 직렬화는 단일 프로세스·단일 스레드로 대신한다.

   사용: node relay/tools/local-relay.mjs [포트]     (기본 8899)
*/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');

const idsFile = fs.readFileSync(path.join(repo, 'relay', 'src', 'screen-ids.js'), 'utf8');
const SCREEN_IDS = new Set([...idsFile.matchAll(/'([a-z0-9-]+)'/g)].map(m => m[1]));

const FRESH_TTL_MS = 20000;
const PORT = Number(process.argv[2] || 8899);

/** 운영과 달리 테스트에서는 상태를 강제로 비우거나 늙힐 수 있어야 한다. */
let state = null;
let ageOffset = 0;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, PUT, OPTIONS',
  'access-control-allow-headers': 'content-type, x-pub-epoch, x-pub-seq',
  'access-control-expose-headers': 'x-screen-age-ms, x-screen-fresh',
  'cache-control': 'no-store'
};

function send(res, status, body, extra = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...CORS, ...extra });
  res.end(body === null ? undefined : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }

  /* 테스트 전용 조작구 — 운영 Worker 에는 없다 */
  if (url.pathname === '/__test/reset') { state = null; ageOffset = 0; return send(res, 200, { ok: true }); }
  if (url.pathname === '/__test/age') {
    ageOffset = Number(url.searchParams.get('ms') || 0);
    return send(res, 200, { ok: true, ageOffset });
  }
  if (url.pathname === '/__test/state') return send(res, 200, { state, ageOffset });

  if (url.pathname !== '/v1/current-screen') return send(res, 404, { error: 'not found' });

  if (req.method === 'GET') {
    if (!state) { res.writeHead(204, CORS); return res.end(); }
    const age = Math.max(0, Date.now() - state.updatedAt + ageOffset);
    return send(res, 200, { screenId: state.screenId }, {
      'x-screen-age-ms': String(age),
      'x-screen-fresh': age <= FRESH_TTL_MS ? '1' : '0'
    });
  }

  if (req.method === 'PUT') {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 4096) req.destroy(); });
    req.on('end', () => {
      let body;
      try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'bad json' }); }
      const screenId = body && typeof body.screenId === 'string' ? body.screenId.trim() : '';
      if (!SCREEN_IDS.has(screenId)) return send(res, 400, { error: 'unknown screenId' });

      const epoch = Number(req.headers['x-pub-epoch'] || 0);
      const seq = Number(req.headers['x-pub-seq'] || 0);
      if (!Number.isFinite(epoch) || !Number.isFinite(seq)) return send(res, 400, { error: 'bad order headers' });

      const fresher = !state || epoch > state.epoch || (epoch === state.epoch && seq > state.seq);
      if (!fresher) return send(res, 409, { screenId: state.screenId });

      state = { screenId, epoch, seq, updatedAt: Date.now() };
      return send(res, 200, { screenId });
    });
    return;
  }

  return send(res, 405, { error: 'method not allowed' });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`local relay on http://127.0.0.1:${PORT}  (허용 ID ${SCREEN_IDS.size}개)`);
});
