/**
 * A second way to find every make-24 solution (W16), used by `verify()`:
 * every reverse-Polish sequence — push an unused number, or apply a sign to
 * the top two values — is tried, keeping the expression tree so solutions
 * can be put in canonical form. No code is shared with `solve`.
 */
import type { Expr, Op } from './make24';
import { canonical } from './make24';
import type { Frac } from '../chance/frac';
import { add, div, eq, frac, mul, sub } from '../chance/frac';

export function rpnCanonicalSolutions(numbers: number[], target: number, ops: readonly Op[]): Set<string> {
  const found = new Set<string>();
  const goal = frac(target);
  const used = numbers.map(() => false);
  const stack: Expr[] = [];
  const apply = (op: Op, a: Frac, b: Frac): Frac | null => (op === '+' ? add(a, b) : op === '−' ? sub(a, b) : op === '×' ? mul(a, b) : b.n === 0 ? null : div(a, b));
  const go = (pushed: number) => {
    if (pushed === numbers.length && stack.length === 1) {
      if (eq(stack[0].v, goal)) found.add(canonical(stack[0]));
      return;
    }
    // push the next unused number (skipping equal numbers already tried at this point)
    const tried = new Set<number>();
    for (let i = 0; i < numbers.length; i++) {
      if (used[i] || tried.has(numbers[i])) continue;
      tried.add(numbers[i]);
      used[i] = true;
      stack.push({ v: frac(numbers[i]), s: String(numbers[i]), fraction: false });
      go(pushed + 1);
      stack.pop();
      used[i] = false;
    }
    if (stack.length >= 2) {
      const b = stack.pop()!;
      const a = stack.pop()!;
      for (const op of ops) {
        const v = apply(op, a.v, b.v);
        if (!v) continue;
        stack.push({ v, s: '', op, l: a, r: b, fraction: false });
        go(pushed);
        stack.pop();
      }
      stack.push(a, b);
    }
  };
  go(0);
  return found;
}
