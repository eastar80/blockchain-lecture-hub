import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeRlp } from '../src/rlp.js';
import { REAL_EXTRA_DATA, REAL_VALIDATORS } from './fixtures.mjs';

/* 테스트 전용 인코더 — 디코더와 독립적으로 규격대로 쓴다. 왕복 검증에 쓴다. */
function enc(value) {
  const bytes = value instanceof Uint8Array ? value : null;
  if (bytes) {
    if (bytes.length === 1 && bytes[0] <= 0x7f) return bytes;
    return concat(lenPrefix(bytes.length, 0x80), bytes);
  }
  const body = concat(...value.map(enc));
  return concat(lenPrefix(body.length, 0xc0), body);
}
function lenPrefix(len, base) {
  if (len <= 55) return Uint8Array.of(base + len);
  const digits = [];
  for (let n = len; n > 0; n = Math.floor(n / 256)) digits.unshift(n % 256);
  return Uint8Array.of(base + 55 + digits.length, ...digits);
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const hex = bytes => '0x' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const bytesOf = (n, fill) => new Uint8Array(n).fill(fill);

test('실제 QBFT extraData: [vanity, validators(4), votes, round, seals(3)]', () => {
  const d = decodeRlp(REAL_EXTRA_DATA);
  assert.ok(Array.isArray(d));
  assert.equal(d.length, 5);
  assert.equal(d[0].length, 2 + 64, 'vanity 32 bytes');
  assert.deepEqual(d[1], REAL_VALIDATORS);
  assert.deepEqual(d[2], [], 'votes empty list');
  assert.equal(d[3], '0x', 'round 0 은 빈 바이트열로 인코딩된다');
  assert.equal(d[4].length, 3, 'commit seals');
  for (const seal of d[4]) assert.equal(seal.length, 2 + 130, 'seal 65 bytes');
});

test('규격 예시', () => {
  assert.equal(decodeRlp('0x00'), '0x00');
  assert.equal(decodeRlp('0x7f'), '0x7f');
  assert.equal(decodeRlp('0x80'), '0x', 'empty string');
  assert.deepEqual(decodeRlp('0xc0'), [], 'empty list');
  assert.equal(decodeRlp('0x83646f67'), '0x646f67', '"dog"');
  assert.deepEqual(decodeRlp('0xc88363617483646f67'), ['0x636174', '0x646f67'], '["cat","dog"]');
  assert.deepEqual(decodeRlp('0xc7c0c1c0c3c0c1c0'), [[], [[]], [[], [[]]]], 'set theoretical');
});

test('왕복: 긴 바이트열·긴 리스트·중첩', () => {
  const v = [bytesOf(32, 0), [bytesOf(20, 1), bytesOf(20, 2)], [], Uint8Array.of(0, 0, 0, 0),
    [bytesOf(65, 3), bytesOf(65, 4), bytesOf(65, 5)], bytesOf(300, 9)];
  const d = decodeRlp(hex(enc(v)));
  assert.equal(d[0], hex(bytesOf(32, 0)));
  assert.deepEqual(d[1], [hex(bytesOf(20, 1)), hex(bytesOf(20, 2))]);
  assert.deepEqual(d[2], []);
  assert.equal(d[3], '0x00000000');
  assert.equal(d[4].length, 3);
  assert.equal(d[5].length, 2 + 600);
});

test('형식 오류는 예외 (값을 만들어내지 않는다)', () => {
  assert.throws(() => decodeRlp('0x'), /empty/);
  assert.throws(() => decodeRlp('0xc8836361'), /overruns/, 'list overruns input');
  assert.throws(() => decodeRlp('0x83646f'), /overruns/, 'string overruns input');
  assert.throws(() => decodeRlp('0x8100'), /non-canonical/, 'single byte must be inline');
  assert.throws(() => decodeRlp('0xb80161'), /non-canonical/, 'short string with long prefix');
  assert.throws(() => decodeRlp('0x0001'), /trailing/, 'trailing bytes');
  assert.throws(() => decodeRlp('0xzz'), /hex/);
  assert.throws(() => decodeRlp('0xb90000'), /leading zero/);
  assert.throws(() => decodeRlp(123), TypeError);
});
