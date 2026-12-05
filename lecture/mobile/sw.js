/* ============================================================
   lecture/mobile/sw.js — 휴대폰 대본 화면 전용 오프라인 캐시

   목적은 하나다. 강의장에서 인터넷이 끊긴 채로 휴대폰을 새로고침하거나
   페이지를 다시 열어도 대본을 계속 읽을 수 있어야 한다.
   (이미 열어 둔 페이지는 서비스워커 없이도 메모리에서 그대로 동작한다.)

   범위를 /lecture/mobile/ 로 묶어 둔다.
   학생용 Stage, Presenter, 체험도구는 이 서비스워커의 제어를 받지 않는다.
   중계 API 는 절대 캐시하지 않는다 — 오래된 화면 ID 를 되살리면 안 된다.

   파일을 고치면 CACHE 버전을 올린다. 올리지 않으면 예전 사본이 남는다.
   ============================================================ */

const CACHE = 'lecture-mobile-v4';

/* 대본 화면이 혼자 서려면 이만큼이 필요하다. */
const ASSETS = [
  './',
  './index.html',
  './mobile.css',
  './mobile.js',
  '../screens.js',
  '../presenter-notes.js',
  '../mobile-sync.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => { /* 한 번 실패해도 다음 방문에 다시 시도한다 */ })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  /* 중계는 '지금'을 묻는 요청이다. 캐시에 넣지도, 캐시에서 꺼내지도 않는다. */
  if (url.pathname.indexOf('/v1/current-screen') !== -1) return;

  /* 다른 출처(중계 도메인 등)는 건드리지 않는다. */
  if (url.origin !== self.location.origin) return;

  /* 캐시를 먼저 주고 뒤에서 조용히 갱신한다(stale-while-revalidate).
     오프라인에서는 캐시가, 온라인에서는 다음 방문부터 최신이 쓰인다. */
  /* ?relay=… 같은 query 가 붙어도 같은 파일로 본다.
     여기 담는 자원 중 query 로 내용이 달라지는 것은 없다.
     이걸 빼면 북마크에 query 가 하나라도 붙은 순간 오프라인 새로고침이 깨진다. */
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(hit => {
      const live = fetch(request).then(res => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);

      return hit || live;
    })
  );
});
