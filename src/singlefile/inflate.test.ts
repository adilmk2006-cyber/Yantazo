/**
 * The standalone page's fallback DEFLATE decoder, checked against Node's
 * zlib on stored, fixed-code and dynamic-code blocks and on the real page.
 */
import { describe, expect, it } from 'vitest';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { readFileSync, existsSync } from 'node:fs';
import { inflateRaw, inflateZlib } from './inflate';

const enc = (s: string) => new Uint8Array(Buffer.from(s, 'utf8'));

describe('inflate (fallback for mindvault.html)', () => {
  it('stored blocks (level 0), including an empty input', () => {
    for (const s of ['', 'a', 'hello, vault'.repeat(5000)]) expect(Buffer.from(inflateRaw(deflateRawSync(enc(s), { level: 0 }))).toString()).toBe(s);
  });

  it('fixed-code and dynamic-code blocks match zlib byte for byte', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const texts = ['abc', 'All roses are flowers. No flowers are plants. ', Array.from({ length: 60000 }, () => 'ABCDEFGH abcdefgh {}();'[Math.floor(rnd() * 23)]).join('')];
    for (const t of texts)
      for (const level of [1, 6, 9]) {
        expect(Buffer.from(inflateRaw(deflateRawSync(enc(t), { level }))).toString()).toBe(t);
        expect(Buffer.from(inflateZlib(deflateSync(enc(t), { level }))).toString()).toBe(t);
      }
    const bytes = new Uint8Array(70000).map(() => Math.floor(rnd() * 256)); // incompressible: stored blocks chosen by zlib
    expect(inflateRaw(deflateRawSync(bytes, { level: 9 }))).toEqual(bytes);
  });

  it('unpacks the real standalone page (when built)', () => {
    if (!existsSync('dist-single/index.html')) return;
    const page = readFileSync('dist-single/index.html');
    expect(Buffer.from(inflateZlib(deflateSync(page, { level: 9 }))).equals(page)).toBe(true);
  });

  it('rejects data that is not zlib', () => {
    expect(() => inflateZlib(new Uint8Array([1, 2, 3]))).toThrow();
  });
});
