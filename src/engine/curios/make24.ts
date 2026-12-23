/**
 * W16 — make-24 and friends: combine the given numbers, each exactly once,
 * with + − × ÷ and brackets to reach a target. Everything is exact fractions.
 *
 *  - `solve` searches every expression (combine any two of what is left,
 *    every way, until one value remains) and returns the solutions found.
 *  - `canonical` writes a solution so that rearrangements of + and × (and
 *    of − and ÷ inside them) read the same: commutative and associative
 *    forms count once.
 *  - `parse` reads what a player types (no eval): numbers, + − × ÷ (also
 *    * x / and the minus sign −), and brackets.
 */
import type { Frac } from '../chance/frac';
import { add, div, eq, frac, mul, sub } from '../chance/frac';

export type Op = '+' | '−' | '×' | '÷';
export const OPS: Op[] = ['+', '−', '×', '÷'];

export interface Expr {
  v: Frac;
  /** Readable, fully bracketed where needed. */
  s: string;
  op?: Op;
  l?: Expr;
  r?: Expr;
  /** True if some step along the way was not a whole number. */
  fraction: boolean;
}

const leaf = (n: number): Expr => ({ v: frac(n), s: String(n), fraction: false });
const isWhole = (f: Frac) => f.d === 1;

function combine(a: Expr, b: Expr, op: Op): Expr | null {
  let v: Frac;
  if (op === '+') v = add(a.v, b.v);
  else if (op === '−') v = sub(a.v, b.v);
  else if (op === '×') v = mul(a.v, b.v);
  else {
    if (b.v.n === 0) return null;
    v = div(a.v, b.v);
  }
  const wrap = (e: Expr, right: boolean) => {
    if (!e.op) return e.s;
    // brackets where precedence (or the right side of − and ÷) needs them
    const low = e.op === '+' || e.op === '−';
    const needs = op === '×' || op === '÷' ? low || (right && op === '÷' && !!e.op) : right && op === '−' && low;
    return needs ? `(${e.s})` : e.s;
  };
  return { v, s: `${wrap(a, false)} ${op} ${wrap(b, true)}`, op, l: a, r: b, fraction: a.fraction || b.fraction || !isWhole(v) };
}

/** Every expression that reaches the target (duplicates by rearrangement included; use `canonical`). */
export function solve(numbers: number[], target: number, ops: readonly Op[] = OPS, limit = Infinity): Expr[] {
  const out: Expr[] = [];
  const goal = frac(target);
  const go = (items: Expr[]) => {
    if (out.length >= limit) return;
    if (items.length === 1) {
      if (eq(items[0].v, goal)) out.push(items[0]);
      return;
    }
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const rest = items.filter((_, k) => k !== i && k !== j);
        const a = items[i];
        const b = items[j];
        const cands: (Expr | null)[] = [];
        if (ops.includes('+')) cands.push(combine(a, b, '+'));
        if (ops.includes('×')) cands.push(combine(a, b, '×'));
        if (ops.includes('−')) cands.push(combine(a, b, '−'), combine(b, a, '−'));
        if (ops.includes('÷')) cands.push(combine(a, b, '÷'), combine(b, a, '÷'));
        for (const c of cands) if (c) go([...rest, c]);
      }
  };
  go(numbers.map(leaf));
  return out;
}

/**
 * A canonical form: sums as (sorted terms added | sorted terms taken away),
 * products as (sorted factors multiplied | sorted factors divided by).
 */
export function canonical(e: Expr): string {
  type Norm = { k: 'n'; v: string } | { k: 's' | 'p'; pos: Norm[]; neg: Norm[] };
  const norm = (x: Expr): Norm => {
    if (!x.op) return { k: 'n', v: x.s };
    const sum = x.op === '+' || x.op === '−';
    const kind = sum ? 's' : 'p';
    const parts = (y: Expr): { pos: Norm[]; neg: Norm[] } => {
      const n = norm(y);
      return n.k === kind ? { pos: n.pos, neg: n.neg } : { pos: [n], neg: [] };
    };
    const a = parts(x.l!);
    const b = parts(x.r!);
    const plus = x.op === '+' || x.op === '×';
    return { k: kind, pos: [...a.pos, ...(plus ? b.pos : b.neg)], neg: [...a.neg, ...(plus ? b.neg : b.pos)] };
  };
  const str = (n: Norm): string => (n.k === 'n' ? n.v : `${n.k}(${n.pos.map(str).sort().join(',')}|${n.neg.map(str).sort().join(',')})`);
  return str(norm(e));
}

/** The distinct solutions, one expression per canonical form, simplest first. */
export function distinctSolutions(numbers: number[], target: number, ops: readonly Op[] = OPS): Expr[] {
  const seen = new Map<string, Expr>();
  for (const e of solve(numbers, target, ops)) {
    const c = canonical(e);
    const prev = seen.get(c);
    if (!prev || e.s.length < prev.s.length) seen.set(c, e);
  }
  return [...seen.values()].sort((a, b) => Number(a.fraction) - Number(b.fraction) || a.s.length - b.s.length || (a.s < b.s ? -1 : 1));
}

/** The steps of a solution, innermost first: "8 ÷ 3 = 8/3". */
export function stepsOf(e: Expr): string[] {
  if (!e.op) return [];
  const show = (f: Frac) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);
  const name = (x: Expr) => (x.op ? show(x.v) : x.s);
  return [...stepsOf(e.l!), ...stepsOf(e.r!), `${name(e.l!)} ${e.op} ${name(e.r!)} = ${show(e.v)}`];
}

// ---------- reading what the player types ----------

export interface Parsed {
  ok: boolean;
  value?: Frac;
  numbers?: number[];
  ops?: Op[];
  error?: string;
}

/** Parse and evaluate exactly. Unary minus is not allowed: the numbers are used as given. */
export function parse(text: string): Parsed {
  const src = text.replace(/[*x×]/g, '×').replace(/[/÷]/g, '÷').replace(/[-–−]/g, '−');
  const tokens = src.match(/\d+|[+−×÷()]|\S/g) ?? [];
  let i = 0;
  const numbers: number[] = [];
  const ops: Op[] = [];
  const fail = (error: string): Parsed => ({ ok: false, error });
  let err: string | null = null;
  const primary = (): Frac | null => {
    const t = tokens[i];
    if (t === undefined) {
      err = 'the expression ends too soon';
      return null;
    }
    if (/^\d+$/.test(t)) {
      i++;
      numbers.push(Number(t));
      return frac(Number(t));
    }
    if (t === '(') {
      i++;
      const v = sum();
      if (v === null) return null;
      if (tokens[i] !== ')') {
        err = 'a bracket is not closed';
        return null;
      }
      i++;
      return v;
    }
    err = t === '−' ? 'a minus sign needs a number before it (numbers are used as given)' : `“${t}” is not allowed here`;
    return null;
  };
  const product = (): Frac | null => {
    let v = primary();
    while (v !== null && (tokens[i] === '×' || tokens[i] === '÷')) {
      const op = tokens[i++] as Op;
      ops.push(op);
      const r = primary();
      if (r === null) return null;
      if (op === '÷' && r.n === 0) {
        err = 'it divides by zero';
        return null;
      }
      v = op === '×' ? mul(v, r) : div(v, r);
    }
    return v;
  };
  const sum = (): Frac | null => {
    let v = product();
    while (v !== null && (tokens[i] === '+' || tokens[i] === '−')) {
      const op = tokens[i++] as Op;
      ops.push(op);
      const r = product();
      if (r === null) return null;
      v = op === '+' ? add(v, r) : sub(v, r);
    }
    return v;
  };
  if (!tokens.length) return fail('nothing typed yet');
  const v = sum();
  if (v === null) return fail(err ?? 'cannot read it');
  if (i < tokens.length) return fail(tokens[i] === ')' ? 'there is a closing bracket too many' : `“${tokens[i]}” is not allowed here`);
  return { ok: true, value: v, numbers, ops };
}

/** Is this typed answer a correct solution? With the reason when it is not. */
export function judge(text: string, numbers: number[], target: number, allowed: readonly Op[]): { ok: boolean; reason: string; value?: Frac } {
  const p = parse(text);
  if (!p.ok) return { ok: false, reason: p.error! };
  const want = [...numbers].sort((a, b) => a - b).join(',');
  const got = [...p.numbers!].sort((a, b) => a - b).join(',');
  if (want !== got) return { ok: false, reason: `it must use ${numbers.join(', ')} — each once — but uses ${p.numbers!.join(', ') || 'none'}`, value: p.value };
  const bad = p.ops!.find((o) => !allowed.includes(o));
  if (bad) return { ok: false, reason: `${bad} is not allowed in this puzzle`, value: p.value };
  if (!eq(p.value!, frac(target))) return { ok: false, reason: `it makes ${p.value!.d === 1 ? p.value!.n : `${p.value!.n}/${p.value!.d}`}, not ${target}`, value: p.value };
  return { ok: true, reason: '', value: p.value };
}
