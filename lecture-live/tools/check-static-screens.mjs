/* lecture-live/tools/check-static-screens.mjs — 정적 화면과 허용 ID 가 기준 ref 와 그대로인지

   사용:  node lecture-live/tools/check-static-screens.mjs [ref]     (기본 ref: main)

   확인하는 것
     1. L03(why-me) 본문이 기준 ref 의 screens.js 로 그린 것과 바이트 단위로 같다
     2. 화면 수·ID·순서가 기준 ref 와 같다
     3. relay/src/screen-ids.js 가 지금의 screens.js 에서 생성한 것과 같다 (CR 은 무시 — Windows autocrlf)
   하나라도 다르면 종료 코드 1. relay/ 는 읽기만 한다. */
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ref = process.argv[2] || 'main';
const STATIC_IDS = ['why-me'];

function screensOf(src) {
  const ctx = vm.createContext({});
  vm.runInContext(src + '\n;this.SCREENS = SCREENS;', ctx);
  return ctx.SCREENS;
}
const bodyOf = s => JSON.stringify(s.body);

const cur = screensOf(fs.readFileSync(path.join(root, 'lecture/screens.js'), 'utf8'));
const base = screensOf(execFileSync('git', ['show', `${ref}:lecture/screens.js`], { cwd: root }).toString());

let fail = 0;
const say = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fail++; };

for (const id of STATIC_IDS) {
  const a = base.find(s => s.id === id), b = cur.find(s => s.id === id);
  say(Boolean(a && b) && bodyOf(a) === bodyOf(b), `${b ? b.number : '?'} ${id} 본문이 ${ref} 와 바이트 단위로 동일`);
}
say(cur.length === base.length, `화면 수 ${cur.length} (${ref}: ${base.length})`);
say(JSON.stringify(cur.map(s => s.id)) === JSON.stringify(base.map(s => s.id)), `화면 ID·순서가 ${ref} 와 동일`);

const ids = cur.map(s => s.id);
const expected = `/* 이 파일은 생성물이다. 직접 고치지 않는다.
   출처: lecture/screens.js  ·  생성: node relay/tools/gen-screen-ids.mjs
   화면 ${ids.length}개 */
export const SCREEN_IDS = new Set([
${ids.map(id => `  '${id}'`).join(',\n')}
]);
`;
const have = fs.readFileSync(path.join(root, 'relay/src/screen-ids.js'), 'utf8').replace(/\r\n/g, '\n');
say(have === expected, `relay/src/screen-ids.js 가 screens.js 와 일치 (허용 ID ${ids.length}개, CR 무시)`);

process.exit(fail ? 1 : 0);
