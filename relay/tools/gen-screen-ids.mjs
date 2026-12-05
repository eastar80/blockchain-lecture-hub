/* relay/tools/gen-screen-ids.mjs — screens.js 의 고정 ID 목록을 중계용 상수로 옮긴다.
   손으로 적지 않는다. 화면이 늘거나 ID 가 바뀌면 이 스크립트를 다시 돌린다.
   사용: node relay/tools/gen-screen-ids.mjs            (생성)
         node relay/tools/gen-screen-ids.mjs --check    (어긋나면 비정상 종료) */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const src = path.join(repo, 'lecture', 'screens.js');
const out = path.join(repo, 'relay', 'src', 'screen-ids.js');

const code = fs.readFileSync(src, 'utf8');
const ids = [...code.matchAll(/^\s{4}id:\s*'([a-z0-9-]+)'/gm)].map(m => m[1]);
if (ids.length === 0) throw new Error('screens.js 에서 고정 ID 를 찾지 못했다');
if (new Set(ids).size !== ids.length) throw new Error('고정 ID 가 중복된다');

const body = `/* 이 파일은 생성물이다. 직접 고치지 않는다.
   출처: lecture/screens.js  ·  생성: node relay/tools/gen-screen-ids.mjs
   화면 ${ids.length}개 */
export const SCREEN_IDS = new Set([
${ids.map(id => `  '${id}'`).join(',\n')}
]);
`;

if (process.argv.includes('--check')) {
  const have = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (have !== body) {
    console.error(`FAIL relay/src/screen-ids.js 가 screens.js 와 어긋난다 (화면 ${ids.length}개). node relay/tools/gen-screen-ids.mjs 로 다시 생성하라.`);
    process.exit(1);
  }
  console.log(`ok  중계 허용 ID ${ids.length}개가 screens.js 와 일치`);
} else {
  fs.writeFileSync(out, body);
  console.log(`wrote ${out}  (${ids.length} ids)`);
}
