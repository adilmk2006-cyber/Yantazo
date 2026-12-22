/**
 * An independent check for cryptarithms (W12), used by `verify()`: every
 * assignment of different digits to the letters is tried, as permutations,
 * with no number starting with 0. Letters are assigned in order of the
 * lowest place they occupy, and a branch is cut as soon as the last k digits
 * of the equation disagree (the sum taken modulo 10^k). No code is shared
 * with the column solver in `cryptarithm.ts`.
 */

export interface PlainSum {
  operands: string[];
  op: '+' | '−' | '×';
  result: string;
}

export function permutationSolutions(s: PlainSum, given: Record<string, number>, limit = 2): Record<string, number>[] {
  const words = [...s.operands, s.result];
  const letters = [...new Set(words.join(''))];
  if (letters.length > 10) return [];
  // the lowest place (0 = units) each letter occupies in any word
  const low = (ch: string) => Math.min(...words.map((w) => (w.includes(ch) ? w.length - 1 - w.lastIndexOf(ch) : 99)));
  const order = letters.slice().sort((a, b) => low(a) - low(b) || a.localeCompare(b));
  const nonzero = new Set(words.map((w) => w[0]));
  const digit = new Map<string, number>();
  const tail = (w: string, k: number) => {
    let v = 0;
    let p = 1;
    for (let i = w.length - 1; i >= Math.max(0, w.length - k); i--) {
      v += digit.get(w[i])! * p;
      p *= 10;
    }
    return v;
  };
  const full = (w: string) => tail(w, w.length);
  // after assigning order[0..i], the number of low places whose letters are all known
  const longest = Math.max(...words.map((w) => w.length));
  const placesKnown = order.map((_, i) => {
    const known = new Set(order.slice(0, i + 1));
    let k = 0;
    while (k < longest && words.every((w) => k >= w.length || known.has(w[w.length - 1 - k]))) k++;
    return k;
  });
  const holdsMod = (k: number) => {
    const mod = 10 ** k;
    const [a, b] = s.operands;
    if (s.op === '+') return s.operands.reduce((t, w) => t + tail(w, k), 0) % mod === tail(s.result, k) % mod;
    if (s.op === '−') return (((tail(a, k) - tail(b, k) - tail(s.result, k)) % mod) + mod) % mod === 0;
    return (tail(a, k) * digit.get(b)!) % mod === tail(s.result, k) % mod;
  };
  const holds = () => {
    const [a, b] = s.operands;
    if (s.op === '+') return s.operands.reduce((t, w) => t + full(w), 0) === full(s.result);
    if (s.op === '−') return full(a) - full(b) === full(s.result);
    return full(a) * full(b) === full(s.result);
  };
  const out: Record<string, number>[] = [];
  const usedDigits = new Set<number>();
  const go = (i: number) => {
    if (out.length >= limit) return;
    if (i === order.length) {
      if (holds()) out.push(Object.fromEntries(letters.map((ch) => [ch, digit.get(ch)!])));
      return;
    }
    const ch = order[i];
    const options = ch in given ? [given[ch]] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (const d of options) {
      if (usedDigits.has(d) || (d === 0 && nonzero.has(ch))) continue;
      digit.set(ch, d);
      usedDigits.add(d);
      const k = placesKnown[i];
      // the multiplier must be known before a product's last digits can be checked
      const ready = s.op !== '×' || digit.has(s.operands[1]);
      if (!(k > (i > 0 ? placesKnown[i - 1] : 0) && ready) || holdsMod(k)) go(i + 1);
      usedDigits.delete(d);
      digit.delete(ch);
    }
  };
  go(0);
  return out;
}
