/* ============================================================
   lecture-live/src/rlp.js — 최소 RLP 디코더

   QBFT Block Header 의 extraData 를 읽는 데 필요한 만큼만 구현했다.
   바이트열은 '0x…' 소문자 hex 문자열로, 리스트는 배열로 돌려준다.
   (ethers 의 decodeRlp 와 같은 모양. 원래 Dashboard 는 ethers 를 썼지만
    Worker 에 ethers 전체를 넣을 이유가 없어 이 파일로 대신한다.)

   규격: https://ethereum.org/developers/docs/data-structures-and-encoding/rlp
     0x00~0x7f  그 바이트 하나
     0x80~0xb7  길이 0~55 의 바이트열
     0xb8~0xbf  긴 바이트열 (길이의 길이 1~8)
     0xc0~0xf7  길이 0~55 의 리스트
     0xf8~0xff  긴 리스트

   값을 만들어내지 않는다 — 형식이 어긋나면 예외를 던지고, 호출한 쪽이 null 로 처리한다.
   ============================================================ */

function hexToBytes(hex) {
  if (typeof hex !== 'string') throw new TypeError('rlp: hex string expected');
  const s = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex;
  if (s.length % 2 !== 0 || /[^0-9a-fA-F]/.test(s)) throw new RangeError('rlp: malformed hex');
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
}

function bytesToHex(bytes, start, end) {
  let s = '0x';
  for (let i = start; i < end; i++) s += bytes[i].toString(16).padStart(2, '0');
  return s;
}

/** bytes[start .. start+n) 를 big-endian 길이로 읽는다. 선행 0 과 과대 길이는 거부한다. */
function readLength(bytes, start, n) {
  if (n < 1 || n > 8 || start + n > bytes.length) throw new RangeError('rlp: bad length prefix');
  if (bytes[start] === 0) throw new RangeError('rlp: leading zero in length');
  let len = 0;
  for (let i = 0; i < n; i++) len = len * 256 + bytes[start + i];
  if (!Number.isSafeInteger(len)) throw new RangeError('rlp: length too large');
  return len;
}

/** 한 항목을 읽고 [값, 다음 위치] 를 돌려준다. */
function decodeAt(bytes, pos) {
  if (pos >= bytes.length) throw new RangeError('rlp: unexpected end');
  const b = bytes[pos];

  if (b <= 0x7f) return [bytesToHex(bytes, pos, pos + 1), pos + 1];

  if (b <= 0xb7) {
    const len = b - 0x80;
    const end = pos + 1 + len;
    if (end > bytes.length) throw new RangeError('rlp: string overruns input');
    if (len === 1 && bytes[pos + 1] <= 0x7f) throw new RangeError('rlp: non-canonical single byte');
    return [bytesToHex(bytes, pos + 1, end), end];
  }

  if (b <= 0xbf) {
    const n = b - 0xb7;
    const len = readLength(bytes, pos + 1, n);
    if (len <= 55) throw new RangeError('rlp: non-canonical long string');
    const start = pos + 1 + n;
    const end = start + len;
    if (end > bytes.length) throw new RangeError('rlp: string overruns input');
    return [bytesToHex(bytes, start, end), end];
  }

  let len, start;
  if (b <= 0xf7) {
    len = b - 0xc0;
    start = pos + 1;
  } else {
    const n = b - 0xf7;
    len = readLength(bytes, pos + 1, n);
    if (len <= 55) throw new RangeError('rlp: non-canonical long list');
    start = pos + 1 + n;
  }
  const end = start + len;
  if (end > bytes.length) throw new RangeError('rlp: list overruns input');

  const items = [];
  let cur = start;
  while (cur < end) {
    const [item, next] = decodeAt(bytes, cur);
    items.push(item);
    cur = next;
  }
  if (cur !== end) throw new RangeError('rlp: list item overruns list');
  return [items, end];
}

/**
 * RLP 로 인코딩된 hex 문자열 하나를 디코딩한다. 남는 바이트가 있으면 거부한다.
 * @param {string} hex '0x…'
 * @returns {string | Array} 바이트열은 '0x…', 리스트는 배열(중첩 가능)
 */
export function decodeRlp(hex) {
  const bytes = hexToBytes(hex);
  if (bytes.length === 0) throw new RangeError('rlp: empty input');
  const [value, end] = decodeAt(bytes, 0);
  if (end !== bytes.length) throw new RangeError('rlp: trailing bytes');
  return value;
}
