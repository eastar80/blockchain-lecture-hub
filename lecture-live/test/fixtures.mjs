/* 테스트 공용 — 실제 원장에서 읽은 extraData 와 가짜 원장 */
import { normalizeBlock } from '../src/rpc.js';
const normalize = (b, h) => normalizeBlock(b, h);

/** 운영 원장 Block 0x3786a0 의 extraData (2026-12-08 실측). Validator 4, commit seal 3. */
export const REAL_EXTRA_DATA =
  '0xf90144a0000000000000000000000000000000000000000000626573752032362e372e31f8549420c3611eb1930533f39d8aff6cabc8d6ff62387094574e4be53b2219d6a5976dad42866d728f54b39e949b3a859d439276b48dce01a4577014ced24fd3af94d75aedf0210caab43f830e31233ddddb870ec4a4c080f8c9b8419b1ac4ea937a7cfef3d6ee8d43e9e1f08cf00e2bc95f72638e513dd286022567008c32861e4d2c7c1b23ca66eaa5dc45c7500c82898e8c0383c8c25b3fda1e1100b841a489d134771dd303e58868974e0acf762a280a9a24fd9f14c932602a45cec8ea62779b11a9053584bc127b82392a60214b0898a44667618c7b5f03498894214201b841a8990d10c8d550b9e50e27c98f366f32f9ebe16fc4291167b417283f59ec79b13a5fd6ec361c7b12edad98a7cbca2e33344926141b7810705efcb9ff942a8a3801';

export const REAL_VALIDATORS = [
  '0x20c3611eb1930533f39d8aff6cabc8d6ff623870',
  '0x574e4be53b2219d6a5976dad42866d728f54b39e',
  '0x9b3a859d439276b48dce01a4577014ced24fd3af',
  '0xd75aedf0210caab43f830e31233ddddb870ec4a4'
];

const hex64 = n => '0x' + n.toString(16).padStart(64, '0');

/**
 * 가짜 원장. mint() 로 Block 을 만들고, rpc 객체는 chain-tracker 가 기대하는 모양이다.
 * 반환 형식은 원장 JSON-RPC 응답(hex 문자열)과 같게 해 normalizeBlock 까지 거친다.
 */
export function fakeChain({ start = 100, now = () => Date.now(), extraData = REAL_EXTRA_DATA } = {}) {
  const blocks = new Map();
  let height = -1;
  const raw = n => {
    const b = blocks.get(n);
    return b && {
      number: '0x' + b.number.toString(16),
      hash: b.hash,
      parentHash: b.parentHash,
      timestamp: '0x' + b.timestamp.toString(16),
      extraData: b.extraData,
      transactions: b.transactions
    };
  };
  const chain = {
    mint(count = 1) {
      for (let i = 0; i < count; i++) {
        const number = height + 1;
        const parentHash = number === 0 ? hex64(0) : blocks.get(height).hash;
        blocks.set(number, {
          number, parentHash, hash: hex64(0xabc000 + number), timestamp: Math.floor(now() / 1000),
          extraData, transactions: []
        });
        height = number;
      }
      return height;
    },
    /** 높이를 줄여 다른 노드로 바뀐 상황을 흉내 낸다. */
    rewind(to) { for (let n = height; n > to; n--) blocks.delete(n); height = to; },
    get height() { return height; },
    failing: false,
    delay: null,                 // Promise — 설정되면 getBlock 이 그것을 먼저 기다린다
    calls: [],
    rpc: {
      async getBlock(h) {
        chain.calls.push(['getBlock', h]);
        if (chain.delay) await chain.delay;
        if (chain.failing) throw new Error('rpc down');
        const n = h === 'latest' ? height : h;
        const b = raw(n);
        if (!b) throw new Error('no block');
        return normalize(b, h);
      },
      async getBlocks(hs) {
        chain.calls.push(['getBlocks', hs]);
        if (chain.failing) throw new Error('rpc down');
        return hs.map(h => normalize(raw(h), h));
      }
    }
  };
  // start 높이까지 미리 만든다
  chain.mint(start + 1);
  return chain;
}


/** 조정 가능한 시계 */
export function fakeClock(startMs = 1_800_000_000_000) {
  let t = startMs;
  const clock = () => t;
  clock.advance = ms => { t += ms; };
  clock.set = ms => { t = ms; };
  return clock;
}
