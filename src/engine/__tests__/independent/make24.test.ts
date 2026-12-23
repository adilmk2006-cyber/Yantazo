/**
 * Independent ground truth for W16 make-24 (`wing.make24`). Nothing comes
 * from the engine: fractions are BigInt pairs, every expression is built as
 * (an order of the numbers) × (a bracketing shape) × (a sign in each gap),
 * the example is read with a shunting-yard reader, and "ways" are counted
 * with a separately written canonical form (flatten + and ×, sort). Each
 * puzzle is read from its wording, options and interaction.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

type Q = [bigint, bigint];
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
const q = (n: bigint, d: bigint): Q => {
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return [n / g, d / g];
};
const ap = (op: string, a: Q, b: Q): Q | null =>
  op === '+'
    ? q(a[0] * b[1] + b[0] * a[1], a[1] * b[1])
    : op === '-'
      ? q(a[0] * b[1] - b[0] * a[1], a[1] * b[1])
      : op === '*'
        ? q(a[0] * b[0], a[1] * b[1])
        : b[0] === 0n
          ? null
          : q(a[0] * b[1], a[1] * b[0]);

type T = { leaf: number } | { op: string; l: T; r: T };

function permutations(xs: number[]): number[][] {
  if (xs.length <= 1) return [xs];
  const out: number[][] = [];
  const seen = new Set<number>();
  xs.forEach((x, i) => {
    if (seen.has(x)) return;
    seen.add(x);
    for (const p of permutations(xs.filter((_, k) => k !== i))) out.push([x, ...p]);
  });
  return out;
}
/** Every bracketing of leaves[lo..hi), with every sign. */
function trees(leaves: number[], ops: string[]): T[] {
  if (leaves.length === 1) return [{ leaf: leaves[0] }];
  const out: T[] = [];
  for (let k = 1; k < leaves.length; k++) for (const l of trees(leaves.slice(0, k), ops)) for (const r of trees(leaves.slice(k), ops)) for (const op of ops) out.push({ op, l, r });
  return out;
}
const ev = (t: T): Q | null => {
  if ('leaf' in t) return [BigInt(t.leaf), 1n];
  const a = ev(t.l);
  const b = ev(t.r);
  return a && b ? ap(t.op, a, b) : null;
};
/** Canonical form: a sum node lists its added and taken-away terms, a product node its multiplied and divided-by factors, each sorted. */
function canon(t: T): string {
  const gather = (x: T, fam: 'sum' | 'prod', sign: boolean, plus: string[], minus: string[]) => {
    const inFam = !('leaf' in x) && (fam === 'sum' ? x.op === '+' || x.op === '-' : x.op === '*' || x.op === '/');
    if (!inFam) {
      (sign ? plus : minus).push(canon(x));
      return;
    }
    const n = x as { op: string; l: T; r: T };
    gather(n.l, fam, sign, plus, minus);
    gather(n.r, fam, n.op === '+' || n.op === '*' ? sign : !sign, plus, minus);
  };
  if ('leaf' in t) return String(t.leaf);
  const fam = t.op === '+' || t.op === '-' ? 'sum' : 'prod';
  const plus: string[] = [];
  const minus: string[] = [];
  gather(t, fam, true, plus, minus);
  return `${fam}[${plus.sort().join(' ')}][${minus.sort().join(' ')}]`;
}
function ways(numbers: number[], target: number, ops: string[]): Set<string> {
  const goal = q(BigInt(target), 1n);
  const out = new Set<string>();
  for (const p of permutations(numbers))
    for (const t of trees(p, ops)) {
      const v = ev(t);
      if (v && v[0] === goal[0] && v[1] === goal[1]) out.add(canon(t));
    }
  return out;
}
/** Shunting-yard reader: numbers used, signs used, value. */
function read(text: string): { nums: number[]; ops: string[]; v: Q | null } {
  const toks = text
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .match(/\d+|[-+*/()]/g)!;
  const out: (number | string)[] = [];
  const st: string[] = [];
  const prec: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
  const nums: number[] = [];
  const ops: string[] = [];
  for (const t of toks) {
    if (/\d/.test(t)) {
      out.push(Number(t));
      nums.push(Number(t));
    } else if (t === '(') st.push(t);
    else if (t === ')') {
      while (st[st.length - 1] !== '(') out.push(st.pop()!);
      st.pop();
    } else {
      ops.push(t);
      while (st.length && st[st.length - 1] !== '(' && prec[st[st.length - 1]] >= prec[t]) out.push(st.pop()!);
      st.push(t);
    }
  }
  while (st.length) out.push(st.pop()!);
  const vs: Q[] = [];
  for (const x of out) {
    if (typeof x === 'number') vs.push([BigInt(x), 1n]);
    else {
      const b = vs.pop()!;
      const a = vs.pop()!;
      const r = ap(x, a, b);
      if (!r) return { nums, ops, v: null };
      vs.push(r);
    }
  }
  return { nums, ops, v: vs[0] };
}
const SIGN: Record<string, string> = { '+': '+', '−': '-', '×': '*', '÷': '/' };

function check(p: Puzzle) {
  if (p.interaction.type === 'choice') {
    // "Which set cannot make 24?" — exactly the marked set has no way
    expect(p.prompt).toMatch(/cannot|no way/);
    const correct = p.answer.type === 'choice' ? p.answer.correct : '';
    for (const c of p.interaction.choices) {
      const nums = c.text!.split(', ').map(Number);
      expect(nums.length).toBe(4);
      expect(ways(nums, 24, ['+', '-', '*', '/']).size === 0, `${c.text}`).toBe(c.id === correct);
    }
    return;
  }
  if (p.interaction.type !== 'expression' || p.answer.type !== 'expression') throw new Error('unexpected interaction');
  const it = p.interaction;
  // the prompt states the numbers and target; the interaction agrees
  expect(p.prompt).toContain(it.numbers.join(', '));
  expect(p.prompt).toContain(String(it.target));
  const banned = ['+', '−', '×', '÷'].filter((o) => !it.operators.includes(o as never));
  for (const b of banned) expect(p.prompt).toContain(`without ${b}`);
  // the example: every number once, allowed signs only, the target exactly
  const r = read(p.answer.example);
  expect([...r.nums].sort((a, b) => a - b)).toEqual([...it.numbers].sort((a, b) => a - b));
  for (const o of r.ops) expect(it.operators.map((x) => SIGN[x])).toContain(o);
  expect(r.v).toEqual([BigInt(it.target), 1n]);
  // the number of ways the explanation states
  const last = p.explanation.steps[p.explanation.steps.length - 1];
  if (it.numbers.length <= 4) {
    const n = ways(
      it.numbers,
      it.target,
      it.operators.map((x) => SIGN[x]),
    ).size;
    const m = /There are (\d+) different ways/.exec(last);
    if (/only way/.test(last)) expect(n, p.id).toBe(1);
    else expect(n, p.id).toBe(Number(m![1]));
    if (p.difficulty === 4) expect(n).toBe(1);
    if (p.difficulty <= 2) expect(n).toBeGreaterThan(1);
  }
  // tier 4 fraction sets: no way at all without a fraction step
  if (p.difficulty === 4 && banned.length === 0) expect(p.explanation.steps.some((s) => /= -?\d+\/\d+/.test(s))).toBe(true);
}

describe('wing.make24 — independent check', () => {
  const puzzles = samplePuzzles('wing.make24', PER_TIER, 'ind-m24');
  it('samples every tier', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(
      puzzles.some((p) => p.interaction.type === 'choice'),
      'some "which set cannot" puzzles',
    ).toBe(true);
    expect(
      puzzles.some((p) => p.interaction.type === 'expression' && p.interaction.operators.length === 3),
      'some puzzles with a sign forbidden',
    ).toBe(true);
    expect(
      puzzles.some((p) => p.interaction.type === 'expression' && p.interaction.numbers.length === 5),
      'some five-number puzzles',
    ).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
