/* ============================================================
   relay/src/worker.js — PC2 → 휴대폰 단방향 중계

   보관하는 것은 '지금 PC2 가 띄우고 있는 화면 고정 ID' 하나뿐이다.
   이력도, 대본도, 제목도, 사용자·기기 정보도 두지 않는다.

     PUT  /v1/current-screen   {"screenId":"hash-meaning"}   PC2 가 발행
     GET  /v1/current-screen   {"screenId":"hash-meaning"}   휴대폰이 조회

   순번·신선도는 본문에 섞지 않고 HTTP 헤더로만 주고받는다.
     요청  x-pub-epoch  발행 문서의 수명 식별자 (새로고침하면 커진다)
           x-pub-seq    그 문서 안에서의 발행 순번
     응답  x-screen-age-ms  서버 기준 경과 시간
           x-screen-fresh   1 이면 PC2 가 살아 있다고 봐도 되는 상태

   상태를 Durable Object 한 곳에 둔다. Worker 프로세스 메모리나
   최종 일관성 캐시에 기대면 조회하는 곳마다 다른 화면이 나올 수 있다.
   ============================================================ */

import { SCREEN_IDS } from './screen-ids.js';

/** 이 시간이 지나도록 발행이 없으면 PC2 가 살아 있다고 보지 않는다. */
const FRESH_TTL_MS = 45000;

/** 최소한의 과부하 보호. 인증이 아니다. */
const WRITE_WINDOW_MS = 10000;
const WRITE_LIMIT = 60;          // PC2 는 5초에 한 번이면 충분하다

function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '')
    .split(',').map(s => s.trim()).filter(Boolean);
  const ok = allowed.length === 0 ? '*' : (allowed.includes(origin) ? origin : '');
  const h = {
    'access-control-allow-methods': 'GET, PUT, OPTIONS',
    'access-control-allow-headers': 'content-type, x-pub-epoch, x-pub-seq',
    /* 휴대폰이 신선도 헤더를 읽어야 한다. 노출하지 않으면 JS 에서 보이지 않는다. */
    'access-control-expose-headers': 'x-screen-age-ms, x-screen-fresh',
    'access-control-max-age': '86400',
    'cache-control': 'no-store',
    vary: 'origin'
  };
  if (ok) h['access-control-allow-origin'] = ok;
  return h;
}

function json(body, status, extra) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...extra }
  });
}

/* ------------------------------------------------------------
   상태 보관소 — 인스턴스 하나만 쓴다
   ------------------------------------------------------------ */
export class ScreenState {
  constructor(ctx) {
    this.ctx = ctx;
    this.writes = [];            // 과부하 보호용 타임스탬프 창
  }

  async fetch(request) {
    if (request.method === 'GET') return this.readState();
    if (request.method === 'PUT') return this.writeState(request);
    return json({ error: 'method not allowed' }, 405);
  }

  async readState() {
    const cur = await this.ctx.storage.get('state');
    if (!cur) return new Response(null, { status: 204 });

    const age = Math.max(0, Date.now() - cur.updatedAt);
    return json({ screenId: cur.screenId }, 200, {
      'x-screen-age-ms': String(age),
      'x-screen-fresh': age <= FRESH_TTL_MS ? '1' : '0'
    });
  }

  async writeState(request) {
    const now = Date.now();
    this.writes = this.writes.filter(t => now - t < WRITE_WINDOW_MS);
    if (this.writes.length >= WRITE_LIMIT) return json({ error: 'too many requests' }, 429);
    this.writes.push(now);

    let body;
    try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }

    const screenId = body && typeof body.screenId === 'string' ? body.screenId.trim() : '';
    /* 허용 목록에 없는 ID 는 정상 상태를 덮지 못한다. 목록은 screens.js 에서 생성된다. */
    if (!SCREEN_IDS.has(screenId)) return json({ error: 'unknown screenId' }, 400);

    const epoch = Number(request.headers.get('x-pub-epoch') || 0);
    const seq = Number(request.headers.get('x-pub-seq') || 0);
    if (!Number.isFinite(epoch) || !Number.isFinite(seq)) return json({ error: 'bad order headers' }, 400);

    const cur = await this.ctx.storage.get('state');

    /* 늦게 도착한 과거 요청이 최신 상태를 덮지 않게 한다.
       - 더 새 문서(새로고침 뒤)는 epoch 가 크므로 언제나 이긴다.
       - 같은 문서 안에서는 순번이 큰 쪽만 이긴다.
       Durable Object 가 요청을 직렬화하므로 읽고-쓰는 사이에 끼어들 수 없다. */
    const fresher = !cur || epoch > cur.epoch || (epoch === cur.epoch && seq > cur.seq);
    if (!fresher) {
      return json({ screenId: cur.screenId }, 409, { 'x-screen-age-ms': String(Math.max(0, now - cur.updatedAt)) });
    }

    await this.ctx.storage.put('state', { screenId, epoch, seq, updatedAt: now });
    return json({ screenId }, 200);
  }
}

/* ------------------------------------------------------------
   입구
   ------------------------------------------------------------ */
export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    if (url.pathname !== '/v1/current-screen') {
      return json({ error: 'not found' }, 404, cors);
    }
    if (request.method !== 'GET' && request.method !== 'PUT') {
      return json({ error: 'method not allowed' }, 405, cors);
    }
    if (!cors['access-control-allow-origin']) {
      return json({ error: 'origin not allowed' }, 403, cors);
    }

    /* 강의는 한 번에 하나다. 이름 하나로 고정해 같은 인스턴스를 쓴다. */
    const id = env.SCREEN_STATE.idFromName('current');
    const stub = env.SCREEN_STATE.get(id);
    const res = await stub.fetch(new Request(url.toString(), request));

    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  }
};
