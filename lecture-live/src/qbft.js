/* ============================================================
   lecture-live/src/qbft.js — QBFT Block Header 에서 Validator 수와 정족수를 읽는다

   mini-financial-dlt 의 frontend/src/lib/qbftExtraData.ts 와 같은 규칙이다.

   공개 RPC(node1)는 ETH,NET 만 열려 있어 qbft_getValidatorsByBlockNumber 는
   '-32604 Method not enabled' 로 막힌다(의도된 경계). 그러나 같은 사실이
   모든 Block 의 extraData 안에 RLP 로 들어 있다.

       extraData = RLP[ vanity, validators[], votes, round, commitSeals[] ]

   여기서는 validators 의 **개수**만 쓴다.
   값을 만들어내지 않는다 — 구조가 예상과 다르면 추측하지 않고 null 을 돌려주고,
   화면은 그 항목을 비운다.
   ============================================================ */

import { decodeRlp } from './rlp.js';

const ADDRESS = /^0x[0-9a-f]{40}$/;

/**
 * Validator 수. extraData 가 QBFT 형식이 아니면 null.
 * @param {string} extraData
 * @returns {number | null}
 */
export function readValidatorCount(extraData) {
  let decoded;
  try {
    decoded = decodeRlp(extraData);
  } catch {
    return null;
  }
  if (!Array.isArray(decoded) || decoded.length < 2) return null;
  const validators = decoded[1];
  if (!Array.isArray(validators) || validators.length === 0) return null;
  // 20바이트 주소만 들어 있어야 Validator 목록으로 인정한다.
  if (!validators.every(entry => typeof entry === 'string' && ADDRESS.test(entry))) return null;
  return validators.length;
}

/**
 * QBFT 정족수. Validator n 개에서 ceil(2n/3). (4 → 3)
 * @param {number} validators
 */
export function quorumFor(validators) {
  return Math.ceil((2 * validators) / 3);
}
