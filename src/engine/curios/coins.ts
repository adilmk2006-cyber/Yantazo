/**
 * W19 — the counterfeit coin. N coins look alike; exactly one is fake and is
 * either heavier or lighter (sometimes the puzzle says which). A weighing
 * puts equal numbers of coins on two pans: the left pan goes down, the right
 * pan goes down, or they balance.
 *
 *  - Hypotheses: "coin i is heavy" / "coin i is light" (2N, or N when the
 *    direction is known). `consistent` keeps those that agree with every
 *    result.
 *  - Guarantees: coins fall into four kinds — unknown (could be heavy or
 *    light), possibly-heavy, possibly-light, known genuine — and coins of a
 *    kind are interchangeable, so a weighing is described by how many of
 *    each kind go on each pan. `solvable(state, k)` is an exhaustive minimax
 *    over every such weighing, memoised: can k more weighings always single
 *    out the fake and say whether it is heavy or light?
 */
export interface Hyp {
  coin: number;
  heavy: boolean;
}
export interface Weighing {
  left: number[];
  right: number[];
}
export type Tilt = 'left' | 'right' | 'level';

export function outcome(w: Weighing, h: Hyp): Tilt {
  const onLeft = w.left.includes(h.coin);
  const onRight = w.right.includes(h.coin);
  if (!onLeft && !onRight) return 'level';
  return onLeft === h.heavy ? 'left' : 'right';
}

export function hypotheses(N: number, known?: 'heavy' | 'light'): Hyp[] {
  const out: Hyp[] = [];
  for (let c = 1; c <= N; c++) {
    if (known !== 'light') out.push({ coin: c, heavy: true });
    if (known !== 'heavy') out.push({ coin: c, heavy: false });
  }
  return out;
}

export function consistent(N: number, ws: Weighing[], rs: Tilt[], known?: 'heavy' | 'light'): Hyp[] {
  return hypotheses(N, known).filter((h) => ws.every((w, i) => outcome(w, h) === rs[i]));
}

// ---------- guarantees by kinds ----------

export interface Kinds {
  u: number;
  h: number;
  l: number;
  g: number;
}
export interface PanCounts {
  u: number;
  h: number;
  l: number;
  g: number;
}

const memo = new Map<string, boolean>();
const hypCount = (s: Kinds) => 2 * s.u + s.h + s.l;

/** After a weighing with these pans, the state for each result. */
export function afterWeighing(s: Kinds, L: PanCounts, R: PanCounts): Record<Tilt, Kinds> {
  const N = s.u + s.h + s.l + s.g;
  const leftDown: Kinds = { u: 0, h: L.u + L.h, l: R.u + R.l, g: 0 };
  leftDown.g = N - leftDown.h - leftDown.l;
  const rightDown: Kinds = { u: 0, h: R.u + R.h, l: L.u + L.l, g: 0 };
  rightDown.g = N - rightDown.h - rightDown.l;
  const level: Kinds = { u: s.u - L.u - R.u, h: s.h - L.h - R.h, l: s.l - L.l - R.l, g: 0 };
  level.g = N - level.u - level.h - level.l;
  return { left: leftDown, right: rightDown, level };
}

/** Every weighing as counts of each kind per pan (equal numbers of coins on each pan, at least one each). */
export function* weighings(s: Kinds): Generator<[PanCounts, PanCounts]> {
  for (let lu = 0; lu <= s.u; lu++)
    for (let lh = 0; lh <= s.h; lh++)
      for (let ll = 0; ll <= s.l; ll++)
        for (let lg = 0; lg <= s.g; lg++)
          for (let ru = 0; ru <= s.u - lu; ru++)
            for (let rh = 0; rh <= s.h - lh; rh++)
              for (let rl = 0; rl <= s.l - ll; rl++) {
                const rg = lu + lh + ll + lg - ru - rh - rl;
                if (rg < 0 || rg > s.g - lg || lu + lh + ll + lg === 0) continue;
                yield [
                  { u: lu, h: lh, l: ll, g: lg },
                  { u: ru, h: rh, l: rl, g: rg },
                ];
              }
}

/** Can k more weighings always find the fake and whether it is heavy or light? */
export function solvable(s: Kinds, k: number): boolean {
  const n = hypCount(s);
  if (n <= 1) return true;
  if (k === 0 || n > 3 ** k) return false;
  const key = `${s.u},${s.h},${s.l},${Math.min(s.g, 2 * s.u + s.h + s.l)},${k}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let ok = false;
  for (const [L, R] of weighings(s)) {
    const a = afterWeighing(s, L, R);
    if (solvable(a.left, k - 1) && solvable(a.right, k - 1) && solvable(a.level, k - 1)) {
      ok = true;
      break;
    }
  }
  memo.set(key, ok);
  return ok;
}

/** The starting state: all unknown, or all possibly-heavy / possibly-light when the direction is known; plus spare genuine coins. */
export const start = (N: number, known?: 'heavy' | 'light', genuine = 0): Kinds =>
  known === 'heavy' ? { u: 0, h: N, l: 0, g: genuine } : known === 'light' ? { u: 0, h: 0, l: N, g: genuine } : { u: N, h: 0, l: 0, g: genuine };

export function firstWeighingWorks(s: Kinds, L: PanCounts, R: PanCounts, k: number): boolean {
  const a = afterWeighing(s, L, R);
  return solvable(a.left, k - 1) && solvable(a.right, k - 1) && solvable(a.level, k - 1);
}

export function minWeighings(N: number, known?: 'heavy' | 'light', genuine = 0): number {
  for (let k = 0; k < 8; k++) if (solvable(start(N, known, genuine), k)) return k;
  return Infinity;
}

export const coinList = (cs: number[]) => cs.join(' ');
