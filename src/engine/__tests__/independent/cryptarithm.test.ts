/**
 * Independent ground truth for W12 cryptarithms (`wing.cryptarithm`).
 *
 * Each puzzle is read as the player sees it: the calculation from the
 * picture (number questions) or the workbench (full tables), the given
 * letters from the rules, the word asked for from the prompt. It is solved
 * here a third way — every letter gets a weight (its place values, + on the
 * left of "=", − on the right) and the digits must make the weighted total
 * 0; letters are tried heaviest first and a branch is cut when the rest can
 * no longer bring the total back to 0. A product (word × letter) is solved
 * by trying the multiplier first. Then:
 *  - exactly one assignment works, and it is the answer;
 *  - every wrong option's stated reason is true (the given it breaks, the
 *    leading zero it needs, the word it really is, the column a swap breaks);
 *  - the tier is re-graded with this file's own column propagator: tiers 1
 *    falls to single columns; tier 2 needs two neighbouring columns at once
 *    but no more; tiers 3–4 resist both (they need a what-if).
 */
import { describe, expect, it } from 'vitest';
import type { MappingInteraction, Puzzle, SumVisual } from '../../types';
import { listItems, samplePuzzles } from './helpers';

const PER_TIER = Math.max(8, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));
type Sum = { operands: string[]; op: '+' | '−' | '×'; result: string };

function read(p: Puzzle) {
  const rules = listItems(p);
  let sum: Sum;
  if (p.interaction.type === 'mapping') {
    const it = p.interaction as MappingInteraction;
    sum = it.sum!;
  } else {
    const block = p.display.blocks.find((b) => b.type === 'visual');
    const v = (block?.type === 'visual' ? block.visual : null) as SumVisual | null;
    if (!v || v.kind !== 'sum') throw new Error(`${p.id}: no calculation shown`);
    sum = { operands: v.operands, op: v.op, result: v.result };
  }
  const given: Record<string, number> = {};
  const told = rules.map((r) => /^You are told that (.*)\.$/.exec(r)).find(Boolean);
  if (told) for (const m of told[1].matchAll(/([A-Z]) = (\d)/g)) given[m[1]] = Number(m[2]);
  const words = [...sum.operands, sum.result];
  const asked = p.interaction.type === 'number' ? ((p.prompt.match(/\b[A-Z]{2,}\b/g) ?? []).find((w) => words.includes(w)) ?? null) : null;
  return { sum, given, asked, rules };
}

/** Every assignment that works (up to `limit`), by weights and bounds. `zeroOk`: letters allowed to be 0 although they lead. */
function solve(sum: Sum, given: Record<string, number>, limit = 2, zeroOk: string[] = []): Record<string, number>[] {
  const letters = [...new Set([...sum.operands.join(''), ...sum.result])];
  const lead = new Set([...sum.operands, sum.result].map((w) => w[0]).filter((L) => !zeroOk.includes(L)));
  const out: Record<string, number>[] = [];
  const place = (w: string, sign: number, scale: number, weight: Map<string, number>) => [...w].forEach((L, i) => weight.set(L, (weight.get(L) ?? 0) + sign * scale * 10 ** (w.length - 1 - i)));
  const run = (fixed: Record<string, number>, weight: Map<string, number>, constant: number) => {
    const free = letters.filter((L) => !(L in fixed)).sort((a, b) => Math.abs(weight.get(b) ?? 0) - Math.abs(weight.get(a) ?? 0));
    const used = new Set(Object.values(fixed));
    const digit: Record<string, number> = { ...fixed };
    const go = (k: number, total: number) => {
      if (out.length >= limit) return;
      if (k === free.length) {
        if (total === 0) out.push({ ...digit });
        return;
      }
      // can the remaining letters still bring the total to 0?
      let lo = 0;
      let hi = 0;
      for (let q = k; q < free.length; q++) {
        const w = weight.get(free[q]) ?? 0;
        const min = lead.has(free[q]) ? 1 : 0;
        lo += Math.min(w * min, w * 9);
        hi += Math.max(w * min, w * 9);
      }
      if (total + lo > 0 || total + hi < 0) return;
      const L = free[k];
      for (let d = lead.has(L) ? 1 : 0; d <= 9; d++) {
        if (used.has(d)) continue;
        used.add(d);
        digit[L] = d;
        go(k + 1, total + (weight.get(L) ?? 0) * d);
        used.delete(d);
        delete digit[L];
      }
    };
    go(0, constant + Object.entries(fixed).reduce((t, [L, d]) => t + (weight.get(L) ?? 0) * d, 0));
  };
  if (Object.entries(given).some(([L, d]) => lead.has(L) && d === 0) || new Set(Object.values(given)).size !== Object.keys(given).length) return out;
  if (sum.op === '×') {
    const [x, m] = sum.operands;
    for (let dm = lead.has(m) ? 1 : 0; dm <= 9; dm++) {
      if (m in given && given[m] !== dm) continue;
      if (Object.entries(given).some(([L, d]) => L !== m && d === dm)) continue;
      const weight = new Map<string, number>();
      place(x, 1, dm, weight);
      place(sum.result, -1, 1, weight);
      // the multiplier's own place values become a constant
      const constant = (weight.get(m) ?? 0) * dm;
      weight.delete(m);
      run({ ...given, [m]: dm }, weight, constant - (Object.keys(given).includes(m) ? 0 : 0));
    }
    return out.filter((a) => valueOf(x, a) * a[m] === valueOf(sum.result, a));
  }
  const weight = new Map<string, number>();
  if (sum.op === '+') sum.operands.forEach((w) => place(w, 1, 1, weight));
  else {
    place(sum.operands[0], 1, 1, weight);
    place(sum.operands[1], -1, 1, weight);
  }
  place(sum.result, -1, 1, weight);
  run(given, weight, 0);
  return out;
}
const valueOf = (w: string, a: Record<string, number>) => [...w].reduce((v, L) => v * 10 + a[L], 0);
const PLACES = ['units', 'tens', 'hundreds', 'thousands', 'ten-thousands', 'hundred-thousands', 'millions'];

/** The first column (from the units) that fails, in the addition reading: [place, digit it ends in, letter that should hold it]. */
function brokenColumn(sum: Sum, a: Record<string, number>): [string, number, string] | null {
  const addends = sum.op === '−' ? [sum.operands[1], sum.result] : sum.operands;
  const total = sum.op === '−' ? sum.operands[0] : sum.result;
  let carry = 0;
  for (let j = 0; j < total.length; j++) {
    const at = (w: string) => (w.length > j ? a[w[w.length - 1 - j]] : null);
    const t = sum.op === '×' ? (at(addends[0]) ?? 0) * a[addends[1]] + carry : addends.reduce((s, w) => s + (at(w) ?? 0), 0) + carry;
    const want = total[total.length - 1 - j];
    if (t % 10 !== a[want]) return [PLACES[j], t % 10, want];
    carry = Math.floor(t / 10);
  }
  return null;
}

/** Single-column propagation (and, if asked, two neighbouring columns at once); true when every letter is settled. */
function propagates(sum: Sum, given: Record<string, number>, pairs: boolean): boolean {
  const letters = [...new Set([...sum.operands.join(''), ...sum.result])];
  const lead = new Set([...sum.operands, sum.result].map((w) => w[0]));
  const dom = new Map(letters.map((L) => [L, new Set(L in given ? [given[L]] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => d > 0 || !lead.has(L)))]));
  const mult = sum.op === '×' ? sum.operands[1] : null;
  const addends = sum.op === '−' ? [sum.operands[1], sum.result] : sum.op === '×' ? [sum.operands[0]] : sum.operands;
  const total = sum.op === '−' ? sum.operands[0] : sum.result;
  const n = total.length;
  const maxCarry = mult ? 8 : addends.length - 1;
  const carries = Array.from({ length: n + 1 }, (_, k) => new Set(k === 0 || k === n ? [0] : Array.from({ length: maxCarry + 1 }, (_, c) => c)));
  const termsAt = (j: number) => addends.filter((w) => w.length > j).map((w) => w[w.length - 1 - j]);
  /** Every way the columns j0..j1 can work: narrows the domains; false if none. */
  const narrow = (j0: number, j1: number): boolean | 'none' => {
    const choose = [...new Set([...Array.from({ length: j1 - j0 + 1 }, (_, k) => termsAt(j0 + k)).flat(), ...(mult ? [mult] : [])])];
    const seenL = new Map<string, Set<number>>();
    const seenC = new Map<number, Set<number>>();
    let any = false;
    const pick = (k: number, val: Map<string, number>) => {
      if (k === choose.length) {
        for (const cin of carries[j0]) {
          const v = new Map(val);
          const cs = new Map([[j0, cin]]);
          let carry = cin;
          let ok = true;
          for (let j = j0; j <= j1 && ok; j++) {
            const ts = termsAt(j);
            const t = (mult ? (ts.length ? v.get(ts[0])! * v.get(mult)! : 0) : ts.reduce((s, L) => s + v.get(L)!, 0)) + carry;
            const R = total[total.length - 1 - j];
            const d = t % 10;
            if (v.has(R)) ok = v.get(R) === d;
            else if (!dom.get(R)!.has(d) || [...v.values()].includes(d)) ok = false;
            else v.set(R, d);
            carry = Math.floor(t / 10);
            if (!carries[j + 1].has(carry)) ok = false;
            cs.set(j + 1, carry);
          }
          if (!ok) continue;
          any = true;
          for (const [L, d] of v) (seenL.get(L) ?? seenL.set(L, new Set()).get(L)!).add(d);
          for (const [k2, c] of cs) (seenC.get(k2) ?? seenC.set(k2, new Set()).get(k2)!).add(c);
        }
        return;
      }
      for (const d of dom.get(choose[k])!) {
        if ([...val.values()].includes(d)) continue;
        val.set(choose[k], d);
        pick(k + 1, val);
        val.delete(choose[k]);
      }
    };
    pick(0, new Map());
    if (!any) return 'none';
    let changed = false;
    for (const [L, ds] of seenL)
      for (const d of [...dom.get(L)!])
        if (!ds.has(d)) {
          dom.get(L)!.delete(d);
          changed = true;
        }
    for (const [k2, cs] of seenC)
      for (const c of [...carries[k2]])
        if (!cs.has(c)) {
          carries[k2].delete(c);
          changed = true;
        }
    return changed;
  };
  const distinct = () => {
    for (let again = true; again; ) {
      again = false;
      for (const [L, ds] of dom)
        if (ds.size === 1) {
          const d = [...ds][0];
          for (const [K, es] of dom) if (K !== L && es.delete(d)) again = true;
        }
      if (letters.length === 10)
        for (let d = 0; d <= 9; d++) {
          const holders = letters.filter((L) => dom.get(L)!.has(d));
          if (holders.length === 1 && dom.get(holders[0])!.size > 1) {
            dom.set(holders[0], new Set([d]));
            again = true;
          }
        }
    }
  };
  distinct();
  for (let round = 0; round < 500; round++) {
    let changed = false;
    for (let j = 0; j < n; j++) if (narrow(j, j) === true) changed = true;
    distinct();
    if (!changed && pairs)
      for (let j = 0; j + 1 < n && !changed; j++) {
        const size = [...termsAt(j), ...termsAt(j + 1)].reduce((p, L) => p * dom.get(L)!.size, 1);
        if (size <= 20000 && narrow(j, j + 1) === true) changed = true;
      }
    distinct();
    if (!changed) break;
  }
  return letters.every((L) => dom.get(L)!.size === 1);
}

describe('wing.cryptarithm — independent check', () => {
  const sample = samplePuzzles('wing.cryptarithm', PER_TIER, 'ind-cry');

  it('samples every tier, numbers and tables', () => {
    expect(new Set(sample.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(sample.map((p) => p.interaction.type))).toEqual(new Set(['number', 'mapping']));
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: exactly one assignment works, and it is the answer', (_, p) => {
    const { sum, given, asked } = read(p);
    const sols = solve(sum, given);
    expect(sols, 'assignments that work').toHaveLength(1);
    const a = sols[0];
    if (p.answer.type === 'number') {
      expect(asked).not.toBeNull();
      expect(p.answer.value).toBe(valueOf(asked!, a));
    } else if (p.answer.type === 'mapping') {
      expect(Object.fromEntries(Object.entries(p.answer.solution).map(([L, d]) => [L, Number(d)]))).toEqual(a);
      const it = p.interaction as MappingInteraction;
      expect(Object.fromEntries(Object.entries(it.given ?? {}).map(([L, d]) => [L, Number(d)]))).toEqual(given);
    } else throw new Error('unexpected answer');
  });

  it.each(sample.filter((p) => p.interaction.type === 'number').map((p) => [p.id, p] as const))('%s: every wrong option says truly why it is wrong', (_, p) => {
    const { sum, given, asked } = read(p);
    const a = solve(sum, given)[0];
    if (p.interaction.type !== 'number' || p.answer.type !== 'number') throw new Error('not a number question');
    const fallback = p.interaction.fallback!;
    const correctId = p.answer.fallbackCorrect;
    const right = fallback.find((c) => c.id === correctId)!;
    const rightText = right.text ?? '';
    expect(rightText).toBe(String(p.answer.value));
    for (const alt of p.explanation.alternatives) {
      const opt = fallback.find((c) => c.id === alt.choiceId)!;
      const v = Number(opt.text);
      expect(v).not.toBe(p.answer.value);
      expect(opt.text).toHaveLength(rightText.length);
      const r = alt.reason;
      let m: RegExpExecArray | null;
      if ((m = /^(\d+) would need ([A-Z]) = (\d), but you are told \2 = (\d)\.$/.exec(r))) {
        expect(given[m[2]]).toBe(Number(m[4]));
        const other = solve(sum, { ...given, [m[2]]: Number(m[3]) }, 50);
        expect(
          other.some((x) => valueOf(asked!, x) === v),
          r,
        ).toBe(true);
      } else if ((m = /^(\d+) only works with ([A-Z]) = 0, and then ([A-Z]+) would start with 0\.$/.exec(r))) {
        expect(m[3][0]).toBe(m[2]);
        expect([...sum.operands, sum.result]).toContain(m[3]);
        const other = solve(sum, given, 50, [m[2]]);
        expect(
          other.some((x) => x[m![2]] === 0 && valueOf(asked!, x) === v),
          r,
        ).toBe(true);
      } else if ((m = /^(\d+) is ([A-Z]+), not ([A-Z]+)\.$/.exec(r))) {
        expect(m[3]).toBe(asked);
        expect(valueOf(m[2], a)).toBe(v);
      } else if (
        (m = /^(\d+) swaps ([A-Z]) and ([A-Z]) \(\2 = (\d), \3 = (\d)\): then the (\S+) column would end in (\d), but ([A-Z]) (?:is|would be) (\d)( \(checking by adding back\))?\.$/.exec(r))
      ) {
        const sw = { ...a, [m[2]]: a[m[3]], [m[3]]: a[m[2]] };
        expect([sw[m[2]], sw[m[3]]]).toEqual([Number(m[4]), Number(m[5])]);
        expect(valueOf(asked!, sw)).toBe(v);
        expect(brokenColumn(sum, sw), r).toEqual([m[6], Number(m[7]), m[8]]);
        expect(sw[m[8]]).toBe(Number(m[9]));
      } else throw new Error(`${p.id}: unread reason “${r}”`);
    }
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: the tier needs the reasoning it claims', (_, p) => {
    const { sum, given } = read(p);
    const singles = propagates(sum, given, false);
    const withPairs = propagates(sum, given, true);
    if (p.difficulty === 1) expect(singles, 'single columns settle every letter').toBe(true);
    if (p.difficulty === 2) {
      expect(singles, 'single columns stop short').toBe(false);
      expect(withPairs, 'two columns at once finish it').toBe(true);
    }
    if (p.difficulty >= 3) expect(withPairs, 'columns and pairs stop short').toBe(false);
  });
});
