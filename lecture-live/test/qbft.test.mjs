import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readValidatorCount, quorumFor } from '../src/qbft.js';
import { REAL_EXTRA_DATA } from './fixtures.mjs';

test('실제 extraData → Validator 4, Quorum 3', () => {
  const n = readValidatorCount(REAL_EXTRA_DATA);
  assert.equal(n, 4);
  assert.equal(quorumFor(n), 3);
});

test('QBFT 형식이 아니면 null (추측하지 않는다)', () => {
  assert.equal(readValidatorCount('0x'), null, 'empty');
  assert.equal(readValidatorCount('0x00'), null, 'not a list');
  assert.equal(readValidatorCount('0xc0'), null, 'empty list');
  assert.equal(readValidatorCount('0xc180'), null, 'one item only');
  assert.equal(readValidatorCount('0xc280c0'), null, 'validators empty');
  // validators 자리에 20바이트가 아닌 항목
  assert.equal(readValidatorCount('0xc480c28101'), null, 'not addresses');
  assert.equal(readValidatorCount('garbage'), null);
  assert.equal(readValidatorCount(undefined), null);
});

test('Validator 목록만 바꿔도 개수를 따라간다', () => {
  // [vanity(0 bytes), [addr,addr], [], 0x00000000, []]
  const addr = '94' + 'ab'.repeat(20);              // 21 bytes
  const list = 'ea' + addr + addr;                   // 0xc0 + 42 → 0xea
  const data = '0x' + 'f3' + '80' + list + 'c0' + '8400000000' + 'c0';   // 0xc0 + 51 → 0xf3
  assert.equal(readValidatorCount(data), 2);
  assert.equal(quorumFor(2), 2);
});

test('정족수 ceil(2n/3)', () => {
  assert.equal(quorumFor(1), 1);
  assert.equal(quorumFor(3), 2);
  assert.equal(quorumFor(4), 3);
  assert.equal(quorumFor(5), 4);
  assert.equal(quorumFor(7), 5);
});
