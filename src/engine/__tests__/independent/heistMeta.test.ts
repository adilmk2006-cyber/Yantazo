/**
 * Independent brute-force check of the Vault Heist final locks (Phase 5B,
 * H2), for 200 generated weeks. The meaning of every clue is re-implemented
 * here — none of the engine's own evaluation is used — and the three rules
 * are re-checked by exhaustive enumeration:
 *   1. with every fragment, exactly one answer;
 *   2. without any single fragment, at least two answers;
 *   3. with no fragments, at least 1,000 codes (combination) or 50 candidates.
 * The lock's own answer check must accept that answer and reject others with
 * feedback that is true.
 */
import { describe, expect, it } from 'vitest';
import type { ClueSpec } from '../../logic/positional';
import type { ComboClue, MetaDef, WordClue } from '../../heist/meta';
import { checkMeta } from '../../heist/meta';
import { heistMeta, nextWeekId } from '../../../state/heist';
import { dictionary } from '../../content/dictionary';

const WEEKS = 200;

/* ---------------- own semantics ---------------- */

function codes(base: number, len: number): number[][] {
  let out: number[][] = [[]];
  for (let i = 0; i < len; i++) out = out.flatMap((c) => Array.from({ length: base }, (_, s) => [...c, s]));
  return out;
}
function marks(code: number[], guess: number[]) {
  const exact = code.filter((c, i) => c === guess[i]).length;
  let common = 0;
  const left = [...code];
  for (const g of guess) {
    const k = left.indexOf(g);
    if (k >= 0) {
      common++;
      left.splice(k, 1);
    }
  }
  return { exact, near: common - exact };
}
function comboHolds(code: number[], c: ComboClue): boolean {
  if (c.kind === 'tried') {
    const m = marks(code, c.guess);
    return m.exact === c.exact && m.near === c.near;
  }
  if (c.kind === 'odd') return (code[c.pos] & 1) === (c.odd ? 1 : 0);
  if (c.kind === 'sum') return code.reduce((a, b) => a + b, 0) === c.total;
  if (c.kind === 'distinct') return code.every((x, i) => code.indexOf(x) === i);
  if (c.kind === 'is') return code[c.pos] === c.sym;
  if (c.kind === 'isnt') return code[c.pos] !== c.sym;
  if (c.kind === 'greater') return code[c.a] > code[c.b];
  return code.reduce((a, x) => a + (x === c.sym ? 1 : 0), 0) === c.n;
}

function perms(n: number): number[][] {
  const out: number[][] = [];
  const go = (cur: number[]) => {
    if (cur.length === n) return out.push(cur.slice());
    for (let x = 0; x < n; x++) if (!cur.includes(x)) go([...cur, x]);
  };
  go([]);
  return out;
}
/** p[room] = position on the route. */
function routeHolds(p: number[], s: ClueSpec, n: number): boolean {
  const [a, b, c] = s.items;
  const k = s.param ?? 0;
  switch (s.kind) {
    case 'at':
      return p[a] === k;
    case 'notAt':
      return p[a] !== k;
    case 'before':
      return p[a] < p[b];
    case 'justBefore':
      return p[b] - p[a] === 1;
    case 'adjacent':
      return Math.abs(p[a] - p[b]) === 1;
    case 'notAdjacent':
      return Math.abs(p[a] - p[b]) !== 1;
    case 'gap':
      return Math.abs(p[a] - p[b]) === k + 1;
    case 'end':
      return p[a] === 0 || p[a] === n - 1;
    case 'notEnd':
      return p[a] > 0 && p[a] < n - 1;
    case 'between':
      return Math.min(p[b], p[c]) < p[a] && p[a] < Math.max(p[b], p[c]);
    case 'gapAfter':
      return p[b] - p[a] === k;
  }
  throw new Error(`unknown clue ${s.kind}`);
}
/** p[fragment] = position of its letter. */
function wordHolds(p: number[], i: number, c: WordClue, n: number): boolean {
  const me = p[i];
  const other = 'ref' in c ? p[c.ref] : -1;
  if (c.kind === 'first') return me === 0;
  if (c.kind === 'last') return me === n - 1;
  if (c.kind === 'nth') return me === c.k;
  if (c.kind === 'rightAfter') return me - other === 1;
  if (c.kind === 'rightBefore') return other - me === 1;
  if (c.kind === 'twoAfter') return me - other === 2;
  if (c.kind === 'before') return me < other;
  if (c.kind === 'after') return me > other;
  return Math.abs(me - other) >= 2;
}

/** Answers left with only the clues in `keep`. */
function count(m: MetaDef, keep: (i: number) => boolean): number {
  if (m.type === 'combo') return codes(m.base, m.length).filter((x) => m.clues.every((c, i) => !keep(i) || comboHolds(x, c))).length;
  if (m.type === 'route') return perms(m.rooms.length).filter((p) => m.clues.every((c, i) => !keep(i) || routeHolds(p, c, m.rooms.length))).length;
  return perms(m.letters.length).filter((p) => m.clues.every((c, i) => !keep(i) || wordHolds(p, i, c, m.letters.length))).length;
}
const fragmentCount = (m: MetaDef) => (m.type === 'word' ? m.letters.length : m.clues.length);

describe('heist final locks — independent check over 200 weeks', () => {
  const metas: { week: string; m: MetaDef }[] = [];
  let w = '2027-W01';
  for (let i = 0; i < WEEKS; i++) {
    metas.push({ week: w, m: heistMeta(w).meta });
    w = nextWeekId(w);
  }
  const wordsOfLength = (n: number) => [...dictionary().all].filter((x) => x.length === n && /^[a-z]+$/.test(x)).length;

  it('uses all three kinds of lock', () => {
    expect(new Set(metas.map((x) => x.m.type))).toEqual(new Set(['combo', 'route', 'word']));
  });

  it('rule 1 — every fragment together: exactly one answer, the lock’s own', () => {
    for (const { week, m } of metas) {
      expect(
        count(m, () => true),
        week,
      ).toBe(1);
      if (m.type === 'combo')
        expect(
          m.clues.every((c) => comboHolds(m.answer, c)),
          week,
        ).toBe(true);
      if (m.type === 'route')
        expect(
          m.clues.every((c) => routeHolds(m.answer, c, m.rooms.length)),
          week,
        ).toBe(true);
      if (m.type === 'word') {
        const p = m.letters.map((l) => m.answer.indexOf(l));
        expect(
          m.clues.every((c, i) => wordHolds(p, i, c, m.letters.length)),
          week,
        ).toBe(true);
        expect([...m.letters].sort().join(''), week).toBe([...m.answer].sort().join(''));
      }
    }
  });

  it('rule 2 — every fragment is needed: dropping any one leaves at least two answers', () => {
    for (const { week, m } of metas)
      for (let i = 0; i < fragmentCount(m); i++)
        expect(
          count(m, (j) => j !== i),
          `${week} fragment ${i + 1}`,
        ).toBeGreaterThanOrEqual(2);
  });

  it('rule 3 — no fragments: too many answers to guess', () => {
    for (const { week, m } of metas) {
      if (m.type === 'combo') expect(m.base ** m.length, week).toBeGreaterThanOrEqual(1000);
      else if (m.type === 'route') expect(perms(m.rooms.length).length, week).toBeGreaterThanOrEqual(50);
      else expect(wordsOfLength(m.letters.length), week).toBeGreaterThanOrEqual(50);
    }
  });

  it('the lock accepts its answer and gives true feedback for wrong attempts', () => {
    for (const { week, m } of metas.slice(0, 60)) {
      if (m.type === 'combo') {
        expect(checkMeta(m, { type: 'combo', code: m.answer }).ok, week).toBe(true);
        const wrong = m.answer.map((x, i) => (i === 0 ? (x + 1) % m.base : x));
        const v = checkMeta(m, { type: 'combo', code: wrong });
        const f = marks(m.answer, wrong);
        expect(v.ok).toBe(false);
        expect(v.message).toContain(`${f.exact} `);
        expect(v.message).toContain(`and ${f.near} more`);
      } else if (m.type === 'route') {
        const order = m.answer.map((_, slot) => m.answer.indexOf(slot));
        expect(checkMeta(m, { type: 'route', order }).ok, week).toBe(true);
        const swapped = [order[1], order[0], ...order.slice(2)];
        const v = checkMeta(m, { type: 'route', order: swapped });
        expect(v.ok).toBe(false);
        const pos = m.answer.map((_, r) => swapped.indexOf(r));
        const broken = m.clues.findIndex((c) => !routeHolds(pos, c, m.rooms.length));
        if (broken >= 0) expect(v.message, week).toContain(`fragment ${broken + 1}`);
      } else {
        expect(checkMeta(m, { type: 'word', word: m.answer.toLowerCase() }).ok, week).toBe(true);
        const sw = m.answer[1] + m.answer[0] + m.answer.slice(2);
        const v = checkMeta(m, { type: 'word', word: sw });
        expect(v.ok).toBe(false);
        const p = m.letters.map((l) => sw.indexOf(l));
        const broken = m.clues.findIndex((c, i) => !wordHolds(p, i, c, m.letters.length));
        expect(broken).toBeGreaterThanOrEqual(0);
        expect(v.message, week).toContain(`fragment ${broken + 1}`);
      }
    }
  });
});
