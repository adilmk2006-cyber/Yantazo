/**
 * A small DEFLATE decoder (RFC 1951) for the standalone `mindvault.html`,
 * used only where the browser has no `DecompressionStream`. Canonical
 * Huffman codes are decoded bit by bit, as in zlib's reference `puff.c`:
 * slow next to native code, but small, and it only runs once at start-up.
 */
const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

interface Huffman {
  counts: Uint16Array;
  symbols: Uint16Array;
}

function huffman(lengths: ArrayLike<number>, n: number): Huffman {
  const counts = new Uint16Array(16);
  for (let i = 0; i < n; i++) counts[lengths[i]]++;
  counts[0] = 0;
  const offs = new Uint16Array(16);
  for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + counts[i - 1];
  const symbols = new Uint16Array(n);
  for (let i = 0; i < n; i++) if (lengths[i]) symbols[offs[lengths[i]]++] = i;
  return { counts, symbols };
}

/** Decode raw DEFLATE data. */
export function inflateRaw(src: Uint8Array): Uint8Array {
  let pos = 0;
  let buf = 0;
  let cnt = 0;
  let out = new Uint8Array(Math.max(1024, src.length * 4));
  let len = 0;
  const need = (n: number) => {
    if (len + n <= out.length) return;
    let size = out.length * 2;
    while (size < len + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(out.subarray(0, len));
    out = next;
  };
  const bits = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      if (cnt === 0) {
        if (pos >= src.length) throw new Error('inflate: out of input');
        buf = src[pos++];
        cnt = 8;
      }
      v |= (buf & 1) << i;
      buf >>= 1;
      cnt--;
    }
    return v;
  };
  const decode = (h: Huffman) => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let l = 1; l < 16; l++) {
      code |= bits(1);
      const count = h.counts[l];
      if (code - count < first) return h.symbols[index + (code - first)];
      index += count;
      first += count;
      first <<= 1;
      code <<= 1;
    }
    throw new Error('inflate: bad code');
  };
  const codes = (lit: Huffman, dist: Huffman) => {
    for (;;) {
      const sym = decode(lit);
      if (sym < 256) {
        need(1);
        out[len++] = sym;
      } else if (sym === 256) return;
      else {
        const s = sym - 257;
        if (s >= 29) throw new Error('inflate: bad length');
        const n = LBASE[s] + bits(LEXT[s]);
        const d = decode(dist);
        const back = DBASE[d] + bits(DEXT[d]);
        if (back > len) throw new Error('inflate: distance too far');
        need(n);
        for (let i = 0; i < n; i++, len++) out[len] = out[len - back];
      }
    }
  };
  let fixed: [Huffman, Huffman] | null = null;
  for (let last = 0; !last; ) {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      cnt = 0; // stored: skip to the byte boundary
      const n = src[pos] | (src[pos + 1] << 8);
      pos += 4;
      need(n);
      out.set(src.subarray(pos, pos + n), len);
      pos += n;
      len += n;
    } else if (type === 1) {
      if (!fixed) {
        const l = new Uint8Array(288);
        l.fill(8, 0, 144);
        l.fill(9, 144, 256);
        l.fill(7, 256, 280);
        l.fill(8, 280, 288);
        fixed = [huffman(l, 288), huffman(new Uint8Array(30).fill(5), 30)];
      }
      codes(fixed[0], fixed[1]);
    } else if (type === 2) {
      const nlen = bits(5) + 257;
      const ndist = bits(5) + 1;
      const ncode = bits(4) + 4;
      const cl = new Uint8Array(19);
      for (let i = 0; i < ncode; i++) cl[ORDER[i]] = bits(3);
      const clh = huffman(cl, 19);
      const lengths = new Uint8Array(nlen + ndist);
      for (let i = 0; i < nlen + ndist; ) {
        const sym = decode(clh);
        if (sym < 16) lengths[i++] = sym;
        else {
          let rep = 0;
          let val = 0;
          if (sym === 16) {
            if (i === 0) throw new Error('inflate: repeat with no previous length');
            val = lengths[i - 1];
            rep = 3 + bits(2);
          } else if (sym === 17) rep = 3 + bits(3);
          else rep = 11 + bits(7);
          if (i + rep > nlen + ndist) throw new Error('inflate: too many lengths');
          lengths.fill(val, i, i + rep);
          i += rep;
        }
      }
      codes(huffman(lengths, nlen), huffman(lengths.subarray(nlen), ndist));
    } else throw new Error('inflate: bad block type');
  }
  return out.slice(0, len);
}

/** Decode zlib-wrapped data (2-byte header, DEFLATE, Adler-32 — not checked). */
export function inflateZlib(src: Uint8Array): Uint8Array {
  if ((src[0] & 0x0f) !== 8 || ((src[0] << 8) | src[1]) % 31 !== 0) throw new Error('inflate: not zlib data');
  return inflateRaw(src.subarray(2));
}
