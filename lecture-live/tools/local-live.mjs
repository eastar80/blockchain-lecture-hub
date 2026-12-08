/* lecture-live/tools/local-live.mjs — 배포 없이 같은 계약을 로컬에서 재현한다

   사용:
     node lecture-live/tools/local-live.mjs 8898 --fake          가짜 원장 (2초마다 Block 1개, 네트워크 불필요)
     node lecture-live/tools/local-live.mjs 8898 --rpc https://…/rpc   실제 공개 RPC (읽기 전용)
     node lecture-live/tools/local-live.mjs 8898 --fake --down    가짜 원장이 응답하지 않는 상황 (장애 화면 확인)

   L36 확인(저장소 루트에서 python3 -m http.server 8777 뒤):
     http://127.0.0.1:8777/lecture/index.html?mobile-sync=1&live-api=http://127.0.0.1:8898/v1/chain-status#/L36

   테스트 전용 통로(운영 Worker 에는 없다):
     GET /__test/down?on=1|0   원장 장애 켜고 끄기 (--fake 에서만)
     GET /__test/stop          Block 생성 멈춤/재개 (--fake 에서만)   */
import http from 'node:http';
import { createRpc } from '../src/rpc.js';
import { createChainTracker } from '../src/chain-tracker.js';
import { fakeChain } from '../test/fixtures.mjs';
import { ChainState, STATUS_PATH } from '../src/worker.js';

const port = Number(process.argv[2] || 8898);
const fake = process.argv.includes('--fake');
const rpcUrl = process.argv.includes('--rpc') ? process.argv[process.argv.indexOf('--rpc') + 1] : null;
if (!fake && !rpcUrl) { console.error('--fake 또는 --rpc <url> 이 필요하다'); process.exit(2); }

let chain = null;
let minting = true;
if (fake) {
  chain = fakeChain({ start: 128940 });
  chain.failing = process.argv.includes('--down');
  setInterval(() => { if (minting) chain.mint(1); }, 2000);
}
const tracker = createChainTracker({ rpc: fake ? chain.rpc : createRpc({ url: rpcUrl }) });
const state = new ChainState({}, {}, { tracker });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const origin = req.headers.origin || '';
  const cors = {
    'access-control-allow-origin': /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ? origin : '',
    'access-control-allow-methods': 'GET, OPTIONS', 'cache-control': 'no-store', vary: 'origin'
  };
  const send = (status, body, extra = {}) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...cors, ...extra });
    res.end(body === null ? null : JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(204, null);
  if (fake && url.pathname === '/__test/down') { chain.failing = url.searchParams.get('on') === '1'; return send(200, { down: chain.failing }); }
  if (fake && url.pathname === '/__test/stop') { minting = !minting; return send(200, { minting }); }
  if (url.pathname !== STATUS_PATH) return send(404, { error: 'not found' });
  if (req.method !== 'GET') return send(405, { error: 'method not allowed' });
  const r = await state.fetch(new Request(`http://127.0.0.1:${port}${STATUS_PATH}`, { headers: { 'cf-connecting-ip': req.socket.remoteAddress || '' } }));
  const text = await r.text();
  res.writeHead(r.status, { ...Object.fromEntries(r.headers), ...cors });
  res.end(text);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`local-live on http://127.0.0.1:${port}${STATUS_PATH}  (${fake ? 'fake chain' : rpcUrl})`);
});
