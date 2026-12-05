/* PC2 → 휴대폰 연동 검증 — T01~T17
   PC2 와 휴대폰을 서로 다른 브라우저 컨텍스트로 띄워 실제 2기기에 가깝게 확인한다.
   (실제 물리 기기 테스트를 대신하지는 않는다. lecture/README.md 의 현장 체크리스트 참고)

   준비:  python3 -m http.server 8777          # 저장소 루트에서
          node relay/tools/local-relay.mjs 8899
   실행:  node relay/tools/e2e-mobile-sync.mjs [캡처폴더]
   필요:  playwright + chromium (PW_CHROMIUM 으로 실행 파일 경로 지정 가능) */
import { createRequire } from 'node:module';
const require_ = createRequire(import.meta.url);
const { chromium } = require_('playwright');
import fs from 'node:fs';

const SITE  = 'http://127.0.0.1:8777';
const RELAY = 'http://127.0.0.1:8899';
const PC2_URL = n => `${SITE}/lecture/index.html?mobile-sync=1&relay=${RELAY}#/${n}`;
const PHONE_URL = `${SITE}/lecture/mobile/index.html?relay=${RELAY}`;
const SHOTS = process.argv[2] || null;

let pass = 0, fail = 0; const failures = [];
const t = (id, name, ok, extra = '') => {
  if (ok) { pass++; console.log(`  PASS ${id} ${name}`); }
  else { fail++; failures.push(`${id} ${name} — ${extra}`); console.log(`  FAIL ${id} ${name} — ${extra}`); }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function relay(path, init) {
  const res = await fetch(RELAY + path, init);
  return { status: res.status, headers: res.headers, body: res.status === 204 ? null : await res.json().catch(() => null) };
}
const reset = () => fetch(RELAY + '/__test/reset');
const setAge = ms => fetch(RELAY + `/__test/age?ms=${ms}`);

/** 휴대폰 화면에서 읽히는 상태 */
const phoneState = p => p.evaluate(() => ({
  position: document.getElementById('position').textContent.trim(),
  status: document.getElementById('statusText').textContent.trim(),
  statusClass: document.getElementById('status').className,
  title: document.getElementById('title').textContent.trim(),
  script: document.getElementById('script').textContent,
  scriptLen: document.getElementById('script').textContent.length,
  scrollTop: document.getElementById('scroller').scrollTop,
  followVisible: !document.getElementById('jumpBack').hidden,
  cueShown: !document.getElementById('cueBox').hidden,
  cautionShown: !document.getElementById('cautionBox').hidden,
  noticeShown: !document.getElementById('notice').hidden,
  fontPx: getComputedStyle(document.getElementById('script')).fontSize
}));

/** 휴대폰이 특정 번호를 띄울 때까지 기다린다 */
async function waitPos(p, num, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await phoneState(p);
    if (s.position.startsWith(num + ' ')) return Date.now() - t0;
    await sleep(100);
  }
  return -1;
}

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
/* 서로 다른 컨텍스트 = 저장소·서비스워커·BroadcastChannel 이 공유되지 않는다 */
const pc2Ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const phoneCtx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true
});
const pc2 = await pc2Ctx.newPage();
const phone = await phoneCtx.newPage();
const pc2Errors = []; pc2.on('pageerror', e => pc2Errors.push(e.message));
const phoneErrors = []; phone.on('pageerror', e => phoneErrors.push(e.message));

/* ===== T01 기존 데이터 검증 ===== */
console.log('\nT01 기존 데이터');
{
  await pc2.goto(`${SITE}/lecture/mobile/index.html`, { waitUntil: 'domcontentloaded' });
  await pc2.waitForTimeout(300);
  const d = await pc2.evaluate(() => ({
    n: SCREENS.length,
    ids: SCREENS.map(s => s.id),
    noteKeys: Object.keys(PRESENTER_NOTES),
    modes: typeof PRESENTER_MODES === 'object' ? Object.keys(PRESENTER_MODES) : [],
    samples: ['familiar-words', 'hash-meaning', 'learning-to-building', 'closing']
      .map(id => ({ id, script: PRESENTER_NOTES[id].script }))
  }));
  t('T01', '37개 화면', d.n === 37, String(d.n));
  t('T01', 'SCREENS 와 PRESENTER_NOTES 의 ID 가 전부 일치',
    d.ids.length === d.noteKeys.length && d.ids.every(i => d.noteKeys.includes(i)),
    `screens=${d.ids.length} notes=${d.noteKeys.length}`);
  t('T01', '데모 전용 모드는 화면 목록에 없음',
    d.modes.every(m => !d.ids.includes(m)), d.modes.join(','));
  const src = fs.readFileSync('lecture/presenter-notes.js', 'utf8');
  for (const s of d.samples) {
    const esc = JSON.stringify(s.script).slice(1, -1);
    t('T01', `${s.id} 대본 원문·줄바꿈 동일`, src.includes(esc), '소스 문자열 불일치');
  }
}

/* ===== T13(일부) 일반 수강생/preview 는 발행하지 않음 ===== */
console.log('\nT13 격리 (발행 없음)');
{
  await reset();
  const plain = await pc2Ctx.newPage();
  await plain.goto(`${SITE}/lecture/index.html#/L30`, { waitUntil: 'domcontentloaded' });
  await plain.waitForTimeout(1200);
  let r = await relay('/v1/current-screen');
  t('T13', '일반 수강생 주소는 중계에 발행하지 않음', r.status === 204, `status=${r.status}`);

  const prev = await pc2Ctx.newPage();
  await prev.goto(`${SITE}/lecture/index.html?preview=1&mobile-sync=1&relay=${RELAY}#/L12`, { waitUntil: 'domcontentloaded' });
  await prev.waitForTimeout(1200);
  r = await relay('/v1/current-screen');
  t('T13', 'preview 가 함께 와도 발행하지 않음', r.status === 204, `status=${r.status}`);
  await plain.close(); await prev.close();
}

/* ===== T03 서로 다른 기기 ===== */
console.log('\nT03 PC2 → 휴대폰 따라가기');
const latency = [];
{
  await reset();
  await pc2.goto(PC2_URL('L01'), { waitUntil: 'domcontentloaded' });
  await pc2.waitForTimeout(600);
  await phone.goto(PHONE_URL, { waitUntil: 'domcontentloaded' });
  const got = await waitPos(phone, 'L01');
  t('T03', '휴대폰이 L01 을 잡음', got >= 0, 'timeout');
  let s = await phoneState(phone);
  t('T03', '상태 표시가 연동 중', /PC2 연동 중/.test(s.status), s.status);

  for (const [num, id] of [['L02', 'lecture-title'], ['L03', 'why-me']]) {
    const t0 = Date.now();
    await pc2.evaluate(n => { location.hash = '#/' + n; }, num);
    const ms = await waitPos(phone, num);
    t('T03', `${num} 따라감`, ms >= 0, 'timeout');
    if (ms >= 0) latency.push(Date.now() - t0);
    s = await phoneState(phone);
    const expect = await pc2.evaluate(i => PRESENTER_NOTES === undefined ? null : null, id).catch(() => null);
    t('T03', `${num} 번호·제목·대본 표시`, s.position.startsWith(num) && s.title.length > 2 && s.scriptLen > 50,
      JSON.stringify({ p: s.position, tl: s.title.length, sl: s.scriptLen }));
  }
  const worst = Math.max(...latency);
  t('T03', `따라가기 ${worst}ms (목표 3000ms 이내)`, worst <= 3000, `${worst}ms`);
}

/* ===== T04 이동 유형 및 빠른 변경 ===== */
console.log('\nT04 이동 유형·빠른 변경·역방향');
{
  await pc2.keyboard.press('ArrowRight');                              // 키보드
  t('T04', '키보드 이동 따라감', (await waitPos(phone, 'L04')) >= 0, 'timeout');
  await pc2.click('#nextButton');                                      // 하단 버튼
  t('T04', '버튼 이동 따라감', (await waitPos(phone, 'L05')) >= 0, 'timeout');
  await pc2.evaluate(() => { location.hash = '#/L08'; });              // 주소 직접
  t('T04', '주소 이동 따라감', (await waitPos(phone, 'L08')) >= 0, 'timeout');
  await pc2.goBack();                                                  // 뒤로 가기
  t('T04', '뒤로 가기 따라감', (await waitPos(phone, 'L05')) >= 0, 'timeout');

  await pc2.evaluate(() => { location.hash = '#/L08'; });
  await pc2.evaluate(() => { location.hash = '#/L09'; });
  await pc2.evaluate(() => { location.hash = '#/L10'; });              // 빠른 연속 변경
  t('T04', 'L08→L09→L10 빠른 변경 후 최종 L10', (await waitPos(phone, 'L10')) >= 0, 'timeout');
  await pc2.evaluate(() => { location.hash = '#/L08'; });              // 역방향
  t('T04', 'L10→L08 역방향 이동 따라감', (await waitPos(phone, 'L08')) >= 0, 'timeout');
  await sleep(2500);
  t('T04', '역방향 뒤에 되돌아가지 않음', (await phoneState(phone)).position.startsWith('L08'),
    (await phoneState(phone)).position);
}

/* 늦게 온 과거 요청이 최신을 덮지 않는지 — 계약 수준에서 직접 확인 */
{
  await reset();
  const e = Date.now();
  await relay('/v1/current-screen', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-pub-epoch': String(e), 'x-pub-seq': '5' }, body: JSON.stringify({ screenId: 'chain' }) });
  const late = await relay('/v1/current-screen', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-pub-epoch': String(e), 'x-pub-seq': '2' }, body: JSON.stringify({ screenId: 'block' }) });
  const after = await relay('/v1/current-screen');
  t('T04', '늦게 온 과거 순번 거부(409)', late.status === 409, `status=${late.status}`);
  t('T04', '최신 상태 유지', after.body && after.body.screenId === 'chain', JSON.stringify(after.body));
  const older = await relay('/v1/current-screen', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-pub-epoch': String(e - 1000), 'x-pub-seq': '99' }, body: JSON.stringify({ screenId: 'block' }) });
  t('T04', '이전 문서(epoch 작음)의 늦은 발행 거부', older.status === 409, `status=${older.status}`);
}

/* ===== T05 읽기 편의 ===== */
console.log('\nT05 읽기 편의');
{
  await reset();
  await pc2.goto(PC2_URL('L35'), { waitUntil: 'domcontentloaded' });   // 가장 긴 대본
  await pc2.waitForTimeout(400);
  await phone.reload({ waitUntil: 'domcontentloaded' });
  t('T05', '긴 대본 화면(L35) 따라감', (await waitPos(phone, 'L35')) >= 0, 'timeout');

  let s = await phoneState(phone);
  t('T05', '기본 대본 글씨 23px', s.fontPx === '23px', s.fontPx);
  const stageTag = await phone.evaluate(() => {
    const e = document.getElementById('stage');
    return { shown: !e.hidden, text: e.textContent.trim(), stage: MOBILE_RELAY_STAGE };
  });
  /* 'test' 면 표시가 보이고 'production' 이면 숨는다. 선언한 단계와 화면이 어긋나지 않아야 한다. */
  t('T05', `단계 표시가 MOBILE_RELAY_STAGE('${stageTag.stage}')와 일치`,
    stageTag.stage === 'test' ? (stageTag.shown && stageTag.text === '테스트') : !stageTag.shown,
    JSON.stringify(stageTag));
  t('T05', '진행 큐·주의사항 표시', s.cueShown && s.cautionShown, JSON.stringify(s));
  const folds = await phone.evaluate(() => [...document.querySelectorAll('.fold')].map(f => f.open));
  t('T05', '접힘이 기본값', folds.every(o => o === false), JSON.stringify(folds));

  /* 안전 영역·가로 스크롤·터치 영역 */
  const layout = await phone.evaluate(() => {
    const d = document.documentElement;
    const navBtns = [...document.querySelectorAll('.nav')].map(b => b.getBoundingClientRect().height);
    const nav = document.querySelector('.bar-bottom').getBoundingClientRect();
    return { sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight,
             navBtns, navBottom: nav.bottom, vh: window.innerHeight };
  });
  t('T05', '가로 스크롤 없음', layout.sw <= layout.cw + 1, `${layout.sw}>${layout.cw}`);
  t('T05', '페이지 전체는 고정(대본만 스크롤)', layout.sh <= layout.ch + 1, `${layout.sh}>${layout.ch}`);
  t('T05', '이동 버튼 44px 이상', layout.navBtns.every(h => h >= 44), JSON.stringify(layout.navBtns));
  t('T05', '하단 바가 화면 안에 있음', layout.navBottom <= layout.vh + 1, `${layout.navBottom}>${layout.vh}`);

  /* 긴 대본 스크롤 가능 */
  const scrollable = await phone.evaluate(() => {
    const s = document.getElementById('scroller');
    return { can: s.scrollHeight > s.clientHeight + 10, h: s.scrollHeight, c: s.clientHeight };
  });
  t('T05', '긴 대본 스크롤 가능', scrollable.can, JSON.stringify(scrollable));

  /* 같은 ID heartbeat 동안 읽던 위치 유지 */
  await phone.evaluate(() => { document.getElementById('scroller').scrollTop = 600; });
  await phone.evaluate(() => document.getElementById('cueBox').open = true);
  await sleep(4000);                                       // polling 여러 번 + PC2 heartbeat
  s = await phoneState(phone);
  const cueStillOpen = await phone.evaluate(() => document.getElementById('cueBox').open);
  t('T05', '같은 ID 반복 수신에도 스크롤 유지', s.scrollTop === 600, `scrollTop=${s.scrollTop}`);
  t('T05', '같은 ID 에서 펼침 상태 유지', cueStillOpen === true, String(cueStillOpen));

  /* 글씨 크기 조절 + 저장 */
  await phone.click('#fontUp'); await phone.click('#fontUp');
  s = await phoneState(phone);
  t('T05', 'A+ 로 글씨 커짐', s.fontPx === '27px', s.fontPx);
  await phone.reload({ waitUntil: 'domcontentloaded' });
  await waitPos(phone, 'L35');
  s = await phoneState(phone);
  t('T05', '글씨 크기가 기기에 유지됨', s.fontPx === '27px', s.fontPx);
  await phone.click('#fontDown'); await phone.click('#fontDown');
}

/* ===== T06 휴대폰 수동 보기 ===== */
console.log('\nT06 수동 보기');
{
  await pc2.goto(PC2_URL('L18'), { waitUntil: 'domcontentloaded' });
  await pc2.waitForTimeout(400);
  t('T06', '먼저 PC2 위치(L18)로 맞춤', (await waitPos(phone, 'L18')) >= 0, 'timeout');

  await phone.click('#jump');
  await phone.click('.sheet-item:nth-child(35)');                      // L35 로 수동 이동
  await sleep(300);
  let s = await phoneState(phone);
  t('T06', '휴대폰만 L35 로 이동', s.position.startsWith('L35'), s.position);
  t('T06', "'수동 보기 · PC2는 L18' 표시", /수동 보기/.test(s.status) && /L18/.test(s.status), s.status);
  t('T06', 'PC2 따라가기 버튼 노출', s.followVisible, 'hidden');
  const pc2Now = await pc2.evaluate(() => document.documentElement.dataset.screen);
  t('T06', 'PC2 는 원위치(L18)', pc2Now === 'L18', pc2Now);

  await sleep(3000);                                                   // 동일 ID 폴링이 덮지 않아야 한다
  s = await phoneState(phone);
  t('T06', '폴링이 수동 탐색을 덮지 않음', s.position.startsWith('L35'), s.position);

  await phone.click('#followButton');
  t('T06', "'PC2 따라가기' 로 복귀", (await waitPos(phone, 'L18')) >= 0, 'timeout');
  s = await phoneState(phone);
  t('T06', '복귀 후 연동 중 표시', /PC2 연동 중/.test(s.status), s.status);
}

/* ===== T07 휴대폰 인터넷 단절 ===== */
console.log('\nT07 휴대폰 단절');
{
  await phoneCtx.setOffline(true);
  await sleep(3000);
  t('T07', '끊긴 직후 몇 초는 깜빡이지 않는다(유예)',
    /PC2 연동 중/.test((await phoneState(phone)).status), (await phoneState(phone)).status);
  await sleep(8000);                                                   // 유예(8초)를 넘긴다
  let s = await phoneState(phone);
  t('T07', '마지막 대본 유지', s.position.startsWith('L18'), s.position);
  t('T07', '연동 끊김 표시', /연동 끊김/.test(s.status), s.status);
  t('T07', '안내 문구 노출', s.noticeShown, 'hidden');

  await phone.click('#next');                                          // 끊긴 동안 수동 이동
  s = await phoneState(phone);
  t('T07', '끊긴 동안 수동 이동 가능', s.position.startsWith('L19'), s.position);

  await pc2.evaluate(() => { location.hash = '#/L22'; });              // PC2 는 그대로 진행
  await sleep(600);
  const pc2Now = await pc2.evaluate(() => document.documentElement.dataset.screen);
  t('T07', 'PC2 는 정상 이동', pc2Now === 'L22', pc2Now);

  await phoneCtx.setOffline(false);
  await phone.evaluate(() => window.dispatchEvent(new Event('online')));
  t('T07', '복구 후 최신 PC2(L22)로 자동 복귀', (await waitPos(phone, 'L22')) >= 0, 'timeout');
}

/* ===== T08 PC2 / 중계 장애 ===== */
console.log('\nT08 PC2·중계 장애');
{
  await pc2Ctx.setOffline(true);                                       // PC2 인터넷만 끊는다

  /* 한 동작마다 화면이 실제로 바뀌는 데 걸린 시간을 잰다.
     (중계가 죽은 동안에도 이동이 기다려지지 않아야 한다는 것이 요점이다) */
  async function move(action, expect) {
    const t0 = Date.now();
    await action();
    const ok = await pc2.waitForFunction(
      n => document.documentElement.dataset.screen === n, expect, { timeout: 3000 }
    ).then(() => true).catch(() => false);
    return { ok, ms: Date.now() - t0 };
  }
  const m1 = await move(() => pc2.evaluate(() => { location.hash = '#/L24'; }), 'L24');
  const m2 = await move(() => pc2.click('#nextButton'), 'L25');
  const m3 = await move(() => pc2.keyboard.press('ArrowRight'), 'L26');
  const moveMs = Math.max(m1.ms, m2.ms, m3.ms);
  const pc2Now = await pc2.evaluate(() => document.documentElement.dataset.screen);
  t('T08', 'PC2 화면 이동이 막히지 않음(주소·버튼·키보드)',
    m1.ok && m2.ok && m3.ok && pc2Now === 'L26', `${JSON.stringify([m1, m2, m3])} now=${pc2Now}`);
  t('T08', `PC2 이동이 지연되지 않음 (최대 ${moveMs}ms)`, moveMs < 1500, `${moveMs}ms`);
  const visible = await pc2.evaluate(() => document.body.innerText);
  t('T08', '프로젝터에 오류·로딩 표시 없음',
    !/오류|error|실패|로딩|연결/i.test(visible.replace(/Chain|Block/g, '')), 'unexpected text');

  /* 중계는 살아 있지만 PC2 신호가 오래된 경우 */
  await setAge(60000);
  await sleep(2500);
  const s = await phoneState(phone);
  t('T08', 'PC2 신호가 오래되면 연동 중으로 표시하지 않음', !/PC2 연동 중/.test(s.status), s.status);
  t('T08', '그래도 대본은 유지', s.scriptLen > 50, String(s.scriptLen));
  await setAge(0);
  await pc2Ctx.setOffline(false);
  await pc2.evaluate(() => window.dispatchEvent(new Event('online')));
  t('T08', '복구 후 현재 ID 일치(L26)', (await waitPos(phone, 'L26')) >= 0, 'timeout');
}

/* ===== T09 잠금/백그라운드 ===== */
console.log('\nT09 잠금·백그라운드');
{
  await phone.evaluate(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }));
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  for (const n of ['L28', 'L30', 'L32']) {                            // 잠금 중 여러 장 이동
    await pc2.evaluate(x => { location.hash = '#/' + x; }, n);
    await sleep(250);
  }
  await phone.evaluate(() => Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }));
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const ms = await waitPos(phone, 'L32');
  t('T09', '잠금 해제 후 과거 재생 없이 현재(L32)로 복구', ms >= 0, 'timeout');
  t('T09', `복구 ${ms}ms (목표 3000ms 이내)`, ms >= 0 && ms <= 3000, `${ms}ms`);

  /* 같은 화면으로 돌아온 경우 읽던 위치 유지 */
  await phone.evaluate(() => { document.getElementById('scroller').scrollTop = 300; });
  await phone.evaluate(() => Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }));
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(800);
  await phone.evaluate(() => Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }));
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(1500);
  const s = await phoneState(phone);
  t('T09', '같은 화면 복귀 시 읽던 위치 유지', s.scrollTop === 300, `scrollTop=${s.scrollTop}`);
}

/* ===== T10 새로고침 / 재접속 ===== */
console.log('\nT10 새로고침·재접속');
{
  await pc2.goto(PC2_URL('L18'), { waitUntil: 'domcontentloaded' });
  await pc2.waitForTimeout(500);
  await phone.reload({ waitUntil: 'domcontentloaded' });
  t('T10', '휴대폰 새로고침 후 L18 자동 표시', (await waitPos(phone, 'L18')) >= 0, 'timeout');

  const tab2 = await phoneCtx.newPage();
  await tab2.goto(PHONE_URL, { waitUntil: 'domcontentloaded' });
  t('T10', '새 탭에서도 L18', (await waitPos(tab2, 'L18')) >= 0, 'timeout');
  await tab2.close();

  /* PC2 자체 새로고침 후에도 실제 URL 의 ID 를 발행 */
  await pc2.evaluate(() => { location.hash = '#/L21'; });
  await waitPos(phone, 'L21');
  await pc2.reload({ waitUntil: 'domcontentloaded' });
  await sleep(1500);
  const r = await relay('/v1/current-screen');
  t('T10', 'PC2 새로고침 후에도 현재 URL 의 ID 발행',
    r.body && r.body.screenId === 'pow-ledger-commit', JSON.stringify(r.body));
  t('T10', '휴대폰이 그대로 L21', (await waitPos(phone, 'L21')) >= 0, 'timeout');
}

/* ===== T11 장시간 정지 ===== */
console.log('\nT11 장시간 정지 (heartbeat)');
{
  await phone.evaluate(() => { document.getElementById('scroller').scrollTop = 200; });
  const before = await phoneState(phone);
  await sleep(50000);                                                  // TTL(45s) 을 넘겨 머문다
  const after = await phoneState(phone);
  t('T11', '한 화면에 45초 넘게 머물러도 연동 유지', /PC2 연동 중/.test(after.status), after.status);
  t('T11', '대본이 반복 초기화되지 않음', after.scrollTop === before.scrollTop,
    `${before.scrollTop} -> ${after.scrollTop}`);
  t('T11', '화면 번호 그대로', after.position === before.position, `${before.position} -> ${after.position}`);
}

/* ===== T11b 일시적 조회 실패에 깜빡이지 않는다 ===== */
console.log('\nT11b 일시적 실패 유예');
{
  const before = await phoneState(phone);
  /* 중계 조회를 딱 3번만 실패시킨다 (1.5초 주기 → 약 4.5초, 유예 8초 안) */
  let dropped = 0;
  await phone.route('**/v1/current-screen*', route => {
    if (dropped < 3) { dropped += 1; return route.abort('failed'); }
    return route.continue();
  });
  await sleep(5000);
  const mid = await phoneState(phone);
  t('T11b', '조회가 몇 번 실패해도 연동 중을 유지', /PC2 연동 중/.test(mid.status), mid.status);
  t('T11b', '대본도 그대로', mid.position === before.position, `${before.position} -> ${mid.position}`);
  await phone.unroute('**/v1/current-screen*');
  await sleep(2500);
  t('T11b', '복구 후에도 정상', /PC2 연동 중/.test((await phoneState(phone)).status),
    (await phoneState(phone)).status);

  /* 유예를 넘겨 계속 실패하면 정직하게 끊김으로 간다 */
  await phone.route('**/v1/current-screen*', route => route.abort('failed'));
  await sleep(11000);
  t('T11b', '유예를 넘기면 끊김으로 전환', /연동 끊김/.test((await phoneState(phone)).status),
    (await phoneState(phone)).status);
  await phone.unroute('**/v1/current-screen*');
  await sleep(2500);
  t('T11b', '다시 복구됨', /PC2 연동 중/.test((await phoneState(phone)).status),
    (await phoneState(phone)).status);
}

/* ===== T12 잘못된 입력 ===== */
console.log('\nT12 잘못된 입력');
{
  const before = await phoneState(phone);
  let r = await relay('/v1/current-screen', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-pub-epoch': String(Date.now() + 9e6), 'x-pub-seq': '1' }, body: JSON.stringify({ screenId: 'not-a-real-screen' }) });
  t('T12', '알 수 없는 ID 거부(400)', r.status === 400, `status=${r.status}`);
  r = await relay('/v1/current-screen', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-pub-epoch': String(Date.now() + 9e6), 'x-pub-seq': '1' }, body: '{nope' });
  t('T12', 'malformed 본문 거부(400)', r.status === 400, `status=${r.status}`);
  r = await relay('/nope');
  t('T12', '알 수 없는 경로 404', r.status === 404, `status=${r.status}`);
  await sleep(2000);
  const after = await phoneState(phone);
  t('T12', '휴대폰 기존 대본 유지', after.position === before.position, `${before.position} -> ${after.position}`);
  const pc2Now = await pc2.evaluate(() => document.documentElement.dataset.screen);
  t('T12', 'PC2 영향 없음', pc2Now === 'L21', pc2Now);
}

/* ===== T13(나머지) 일반 수강생이 움직여도 휴대폰은 PC2 를 본다 ===== */
console.log('\nT13 격리 (일반 수강생 이동)');
{
  const student = await pc2Ctx.newPage();
  await student.goto(`${SITE}/lecture/index.html#/L30`, { waitUntil: 'domcontentloaded' });
  await student.waitForTimeout(1500);
  const s = await phoneState(phone);
  t('T13', '일반 수강생이 L30 으로 가도 휴대폰은 PC2(L21) 유지', s.position.startsWith('L21'), s.position);
  await student.close();
}

/* ===== T14 기존 Presenter 회귀 ===== */
console.log('\nT14 기존 Presenter 회귀');
{
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const pres = await ctx.newPage();
  const errs = []; pres.on('pageerror', e => errs.push(e.message));
  await pres.goto(`${SITE}/lecture/presenter.html`, { waitUntil: 'domcontentloaded' });
  await pres.waitForTimeout(1200);

  const frames = await pres.evaluate(() => [...document.querySelectorAll('iframe')]
    .map(f => ({ src: f.getAttribute('src'), w: f.getBoundingClientRect().width, h: f.getBoundingClientRect().height })));
  t('T14', '현재/다음 preview 정상', frames.length >= 2 && frames.every(f => /preview=1/.test(f.src) && f.w > 100 && f.h > 60),
    JSON.stringify(frames));
  t('T14', 'preview 에 mobile-sync 가 붙지 않음', frames.every(f => !/mobile-sync/.test(f.src)), JSON.stringify(frames));

  const before = await pres.evaluate(() => document.body.innerText.match(/\bL\d\d\b/)?.[0] || '');
  await pres.keyboard.press('Space');
  await pres.waitForTimeout(500);
  const after = await pres.evaluate(() => document.body.innerText.match(/\bL\d\d\b/)?.[0] || '');
  t('T14', 'NEXT 동작', before !== after, `${before} -> ${after}`);

  /* 일반 Stage 가 Presenter 명령을 따르는지 (기존 동작) */
  const stage = await ctx.newPage();
  await stage.goto(`${SITE}/lecture/index.html#/L01`, { waitUntil: 'domcontentloaded' });
  await stage.waitForTimeout(600);
  await pres.evaluate(() => new BroadcastChannel('blockchain-lecture').postMessage({ type: 'GOTO', screenId: 'tamper', at: Date.now() }));
  await stage.waitForTimeout(800);
  const moved = await stage.evaluate(() => document.documentElement.dataset.screen);
  t('T14', '일반 Stage 는 기존대로 GOTO 를 따름', moved === 'L11', moved);

  /* PC2 모드는 같은 명령을 따르지 않아야 한다 (채널 분리) */
  const pc2Before = await pc2.evaluate(() => document.documentElement.dataset.screen);
  await pres.evaluate(() => new BroadcastChannel('blockchain-lecture').postMessage({ type: 'GOTO', screenId: 'tamper', at: Date.now() }));
  await pc2.waitForTimeout(800);
  const pc2After = await pc2.evaluate(() => document.documentElement.dataset.screen);
  t('T14', 'PC2 모드는 Presenter 명령에 끌려가지 않음', pc2After === pc2Before, `${pc2Before} -> ${pc2After}`);

  t('T14', 'Presenter 콘솔 오류 없음', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ===== T15 외부 페이지 이동 ===== */
console.log('\nT15 외부/체험 페이지');
{
  await pc2.goto(PC2_URL('L16'), { waitUntil: 'domcontentloaded' });
  await pc2.waitForTimeout(400);
  await waitPos(phone, 'L16');

  /* PC2 가 체험도구로 나간다 — 연동 주소가 아니므로 발행이 멈춘다 */
  await pc2.goto(`${SITE}/experience/index.html`, { waitUntil: 'domcontentloaded' });
  await sleep(1200);
  let s = await phoneState(phone);
  t('T15', '체험으로 나가도 마지막 대본 유지', s.position.startsWith('L16'), s.position);
  t('T15', '데모·체험 대본이 뜨지 않음', !/network-demo/.test(s.title), s.title);

  await setAge(60000);                                                 // 신호 만료를 앞당긴다
  await sleep(2500);
  s = await phoneState(phone);
  t('T15', '신호 만료 후 연동 대기/끊김으로 표시', !/PC2 연동 중/.test(s.status), s.status);
  await phone.click('#next');
  s = await phoneState(phone);
  t('T15', '그 동안 수동 선택 가능', s.position.startsWith('L17'), s.position);
  await setAge(0);

  /* 연동 주소로 복귀하면 자동 동기화 */
  await pc2.goto(PC2_URL('L17'), { waitUntil: 'domcontentloaded' });
  await pc2.evaluate(() => { location.hash = '#/L19'; });
  t('T15', '연동 주소 복귀 시 최신 ID(L19)로 자동 동기화', (await waitPos(phone, 'L19')) >= 0, 'timeout');
}

/* ===== T15b 체험 왕복 뒤에도 PC2 모드가 유지된다 ===== */
console.log('\nT15b 체험 왕복');
{
  await reset();
  await pc2.goto(PC2_URL('L07'), { waitUntil: 'domcontentloaded' });   // 체험 진입 화면
  await pc2.waitForTimeout(600);
  await waitPos(phone, 'L07');

  /* 강의 화면의 체험 버튼을 실제로 누른다 (같은 탭 이동) */
  await pc2.click('.cta-button');
  await pc2.waitForLoadState('domcontentloaded');
  await sleep(800);
  const onExp = await pc2.evaluate(() => location.pathname);
  t('T15b', '체험도구로 이동함', /experience/.test(onExp), onExp);

  /* 체험의 '강의 계속하기 →' 로 복귀 — 이 주소에는 query 가 없다 */
  const back = await pc2.getAttribute('#returnNext', 'href').catch(() => null);
  t('T15b', '복귀 주소에 query 가 없다(기존 흐름 그대로)', !!back && !/mobile-sync/.test(back), String(back));
  await pc2.click('#returnNext');
  await pc2.waitForLoadState('domcontentloaded');
  await sleep(900);

  const url = await pc2.evaluate(() => location.href);
  t('T15b', '강의 화면으로 돌아옴', /lecture\/index\.html/.test(url), url);
  t('T15b', '복귀 주소에는 여전히 query 가 없다', !/mobile-sync/.test(url), url);

  /* 그래도 발행이 계속되어야 한다 */
  const num = await pc2.evaluate(() => document.documentElement.dataset.screen);
  t('T15b', `복귀 뒤에도 휴대폰이 따라옴 (${num})`, (await waitPos(phone, num)) >= 0, 'timeout');
  await pc2.evaluate(() => { location.hash = '#/L12'; });
  t('T15b', '복귀 뒤 이동도 따라옴', (await waitPos(phone, 'L12')) >= 0, 'timeout');
  t('T15b', '연동 중 표시 유지', /PC2 연동 중/.test((await phoneState(phone)).status),
    (await phoneState(phone)).status);

  /* ?mobile-sync=0 으로 끌 수 있어야 한다 */
  await pc2.goto(`${SITE}/lecture/index.html?mobile-sync=0&relay=${RELAY}#/L20`, { waitUntil: 'domcontentloaded' });
  await sleep(1200);
  const r = await relay('/v1/current-screen');
  t('T15b', '?mobile-sync=0 으로 끄면 발행하지 않음',
    r.body && r.body.screenId !== 'pow-verification', JSON.stringify(r.body));
  await pc2.goto(`${SITE}/lecture/index.html?relay=${RELAY}#/L21`, { waitUntil: 'domcontentloaded' });
  await sleep(1200);
  const r2 = await relay('/v1/current-screen');
  t('T15b', '끈 뒤에는 기억도 지워짐', r2.body && r2.body.screenId !== 'pow-ledger-commit', JSON.stringify(r2.body));
}

/* ===== T16 오프라인 캐시 ===== */
console.log('\nT16 오프라인 캐시');
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  await p.goto(PHONE_URL, { waitUntil: 'load' });
  await p.waitForTimeout(500);
  const reg = await p.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    return r ? { scope: r.scope, active: Boolean(r.active || r.installing || r.waiting) } : null;
  });
  t('T16', '서비스워커 등록', Boolean(reg && reg.active), JSON.stringify(reg));
  t('T16', '범위가 /lecture/mobile/ 로 제한됨', Boolean(reg && reg.scope.endsWith('/lecture/mobile/')), reg && reg.scope);

  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForTimeout(1500);
  const cached = await p.evaluate(async () => {
    /* 캐시 이름은 sw.js 에서 올라갈 수 있으므로 고정하지 않고 찾아 쓴다 */
    const names = (await caches.keys()).filter(n => n.startsWith('lecture-mobile-'));
    const out = [];
    for (const n of names) out.push(...(await (await caches.open(n)).keys()).map(r => new URL(r.url).pathname));
    return out.sort();
  });
  t('T16', '대본·화면 데이터가 캐시됨',
    cached.some(u => u.endsWith('/presenter-notes.js')) && cached.some(u => u.endsWith('/screens.js')),
    JSON.stringify(cached));
  t('T16', '중계 API 는 캐시하지 않음', !cached.some(u => u.includes('current-screen')), JSON.stringify(cached));

  /* 인터넷을 끊고 새로고침 */
  await ctx.setOffline(true);
  await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  const served = await p.waitForSelector('#position', { timeout: 8000 }).then(() => true).catch(() => false);
  t('T16', '오프라인에서 페이지 자체가 다시 열림', served, 'navigation failed');
  if (!served) { await ctx.close(); throw new Error('offline reload failed'); }
  await p.waitForTimeout(800);
  const s = await phoneState(p);
  t('T16', '오프라인 새로고침 후에도 대본 열람 가능', s.scriptLen > 50, `len=${s.scriptLen}`);
  await p.click('#next');
  const s2 = await phoneState(p);
  t('T16', '오프라인에서 수동 이동 가능', s2.position !== s.position, `${s.position} -> ${s2.position}`);
  await ctx.setOffline(false);

  /* 학생 Stage 는 이 서비스워커의 제어를 받지 않아야 한다 */
  const stage = await ctx.newPage();
  await stage.goto(`${SITE}/lecture/index.html#/L05`, { waitUntil: 'domcontentloaded' });
  await stage.waitForTimeout(500);
  const controlled = await stage.evaluate(() => Boolean(navigator.serviceWorker.controller));
  t('T16', '학생 Stage 는 서비스워커 제어를 받지 않음', controlled === false, String(controlled));
  await ctx.close();
}

/* ===== T17 페이로드 및 읽기 전용 ===== */
console.log('\nT17 페이로드·읽기 전용');
{
  await reset();
  const seen = [];
  pc2.on('request', r => { if (r.url().includes('/v1/current-screen')) seen.push({ m: r.method(), body: r.postData() }); });
  const phoneSeen = [];
  phone.on('request', r => { if (r.url().includes('/v1/current-screen')) phoneSeen.push({ m: r.method(), body: r.postData() }); });

  await pc2.goto(PC2_URL('L14'), { waitUntil: 'domcontentloaded' });
  await pc2.waitForTimeout(1500);
  await waitPos(phone, 'L14');
  await sleep(1500);

  t('T17', 'PC2 는 PUT 만 보냄', seen.length > 0 && seen.every(r => r.m === 'PUT'), JSON.stringify(seen.slice(0, 3)));
  const bodies = seen.map(r => { try { return JSON.parse(r.body); } catch { return null; } }).filter(Boolean);
  t('T17', '본문은 screenId 하나뿐',
    bodies.length > 0 && bodies.every(b => Object.keys(b).length === 1 && typeof b.screenId === 'string'),
    JSON.stringify(bodies.slice(0, 2)));
  t('T17', '대본·제목·번호가 중계로 가지 않음',
    !JSON.stringify(bodies).match(/안녕하세요|script|title|L\d\d/), JSON.stringify(bodies.slice(0, 2)));
  t('T17', '휴대폰은 GET 만 보냄',
    phoneSeen.length > 0 && phoneSeen.every(r => r.m === 'GET' && !r.body), JSON.stringify(phoneSeen.slice(0, 3)));

  /* 중계 ID 를 바꿔도 PC2 는 움직이지 않는다 */
  const pc2Before = await pc2.evaluate(() => document.documentElement.dataset.screen);
  await relay('/v1/current-screen', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-pub-epoch': String(Date.now() + 9e6), 'x-pub-seq': '1' }, body: JSON.stringify({ screenId: 'closing' }) });
  await sleep(2000);
  const pc2After = await pc2.evaluate(() => document.documentElement.dataset.screen);
  t('T17', '중계 ID 변조로 PC2 가 이동하지 않음', pc2After === pc2Before, `${pc2Before} -> ${pc2After}`);
  t('T17', '휴대폰은 변조된 값을 따라감(읽기 전용 확인)', (await waitPos(phone, 'L37')) >= 0, 'timeout');
}

/* ===== T02 PC2 화면에 대본·제어 UI 노출 없음 ===== */
console.log('\nT02 PC2 프로젝터 화면');
{
  await pc2.goto(PC2_URL('L08'), { waitUntil: 'domcontentloaded' });
  await pc2.waitForTimeout(600);
  const text = await pc2.evaluate(() => document.body.innerText);
  const notes = await pc2.evaluate(() => typeof PRESENTER_NOTES);
  t('T02', 'PC2 는 대본 데이터를 불러오지 않음', notes === 'undefined', notes);
  t('T02', '대본 문장이 화면에 없음', !text.includes('안녕하세요. 김동규입니다'), 'script leaked');
  t('T02', '연동 상태·설정 UI 없음', !/연동|중계|relay|PC2/i.test(text), 'sync UI leaked');
  const overflow = await pc2.evaluate(() => ({
    x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    y: document.documentElement.scrollHeight - document.documentElement.clientHeight
  }));
  t('T02', '기존 가독성 레이아웃 유지(넘침 없음)', overflow.x <= 1 && overflow.y <= 2, JSON.stringify(overflow));
  t('T02', 'PC2 콘솔 오류 없음', pc2Errors.length === 0, pc2Errors.join(' | '));
  t('T02', '휴대폰 콘솔 오류 없음', phoneErrors.length === 0, phoneErrors.join(' | '));
}

/* ===== 캡처 ===== */
if (SHOTS) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await reset();
  await pc2.goto(PC2_URL('L19'), { waitUntil: 'domcontentloaded' });   // 짧은 대본
  await pc2.waitForTimeout(400);
  await phone.reload({ waitUntil: 'domcontentloaded' });
  await waitPos(phone, 'L19');
  await phone.screenshot({ path: `${SHOTS}/phone-short.png` });

  await pc2.goto(PC2_URL('L35'), { waitUntil: 'domcontentloaded' });   // 긴 대본 + 펼침
  await waitPos(phone, 'L35');
  await phone.evaluate(() => { document.getElementById('cueBox').open = true; });
  await phone.screenshot({ path: `${SHOTS}/phone-long.png` });

  await phone.click('#jump');                                          // 번호 이동 시트
  await phone.waitForTimeout(250);
  await phone.screenshot({ path: `${SHOTS}/phone-jump.png` });
  await phone.click('#sheetClose');

  await phone.click('#next');                                          // 수동 보기
  await phone.waitForTimeout(400);
  await phone.screenshot({ path: `${SHOTS}/phone-manual.png` });

  await phoneCtx.setOffline(true);                                     // 단절
  await phone.waitForTimeout(2600);
  await phone.screenshot({ path: `${SHOTS}/phone-offline.png` });
  await phoneCtx.setOffline(false);

  await pc2.screenshot({ path: `${SHOTS}/pc2-stage.png` });
  console.log('\n캡처 저장:', SHOTS);
}

await browser.close();
console.log(`\n==================== ${pass} passed, ${fail} failed ====================`);
if (failures.length) { console.log('\n실패 목록:'); failures.forEach(f => console.log('  - ' + f)); }
process.exit(fail ? 1 : 0);
