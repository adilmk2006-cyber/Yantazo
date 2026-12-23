/**
 * G4 — truels: three shooters take turns in a fixed order; each hits with a
 * stated chance. On a turn a shooter fires at a standing opponent or into
 * the air. The game ends when one is left.
 *
 * Stated strategies: with three standing, everyone except the shooter in
 * question aims at the most dangerous opponent (the best shot still
 * standing); with two left, each fires at the other. The shooter in question
 * (`chooser`) picks a target — or the air — for the three-way stage.
 *
 * `survival` solves the absorbing Markov chain exactly: one unknown per
 * (who is standing, whose turn) and survivor, solved by Gaussian
 * elimination in fractions.
 */
import type { Frac } from '../chance/frac';
import { add, div, eq, frac, mul, sub } from '../chance/frac';

export interface Truel {
  names: string[];
  p: Frac[];
  /** Firing order (indices into names). */
  order: number[];
}

export type Aim = number | 'air';

/** Who `s` aims at with `alive` standing, given the chooser's three-way choice. */
export function aimOf(t: Truel, s: number, alive: number[], chooser: number, choice: Aim): Aim {
  const others = alive.filter((x) => x !== s);
  if (others.length === 1) return others[0];
  if (s === chooser) return choice;
  // the most dangerous opponent: the best shot standing
  return others.reduce((a, b) => (t.p[b].n * t.p[a].d > t.p[a].n * t.p[b].d ? b : a));
}

interface State {
  alive: number[];
  pos: number; // index into order of whose turn it is (that shooter is alive)
}
const key = (s: State) => `${s.alive.join('')}|${s.pos}`;

function nextPos(t: Truel, alive: number[], pos: number): number {
  for (let k = 1; k <= t.order.length; k++) {
    const q = (pos + k) % t.order.length;
    if (alive.includes(t.order[q])) return q;
  }
  return pos;
}

/** Exact survival chances [for each shooter] from the start (first in order shoots first). */
export function survival(t: Truel, chooser: number, choice: Aim): Frac[] {
  // enumerate reachable non-absorbing states
  const states: State[] = [];
  const index = new Map<string, number>();
  const push = (s: State) => {
    if (s.alive.length < 2 || index.has(key(s))) return;
    index.set(key(s), states.length);
    states.push(s);
  };
  push({ alive: [0, 1, 2], pos: 0 });
  for (let i = 0; i < states.length; i++) {
    const s = states[i];
    const shooter = t.order[s.pos];
    const aim = aimOf(t, shooter, s.alive, chooser, choice);
    const np = nextPos(t, s.alive, s.pos);
    push({ alive: s.alive, pos: np });
    if (aim !== 'air') {
      const left = s.alive.filter((x) => x !== aim);
      push({ alive: left, pos: nextPos(t, left, s.pos) });
    }
  }
  const n = states.length;
  // for each survivor w: v = M v + b, i.e. (I − M) v = b
  return [0, 1, 2].map((w) => {
    const A: Frac[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? frac(1) : frac(0))));
    states.forEach((s, i) => {
      const shooter = t.order[s.pos];
      const aim = aimOf(t, shooter, s.alive, chooser, choice);
      const pHit = aim === 'air' ? frac(0) : t.p[shooter];
      const miss = sub(frac(1), pHit);
      const np = nextPos(t, s.alive, s.pos);
      // miss (or air): same people, next turn
      A[i][index.get(key({ alive: s.alive, pos: np }))!] = sub(A[i][index.get(key({ alive: s.alive, pos: np }))!], miss);
      if (aim !== 'air') {
        const left = s.alive.filter((x) => x !== aim);
        if (left.length === 1) A[i][n] = add(A[i][n], left[0] === w ? pHit : frac(0));
        else {
          const j = index.get(key({ alive: left, pos: nextPos(t, left, s.pos) }))!;
          A[i][j] = sub(A[i][j], pHit);
        }
      }
    });
    // Gaussian elimination
    for (let c = 0; c < n; c++) {
      let r = c;
      while (r < n && A[r][c].n === 0) r++;
      [A[c], A[r]] = [A[r], A[c]];
      const piv = A[c][c];
      for (let j = c; j <= n; j++) A[c][j] = div(A[c][j], piv);
      for (let i = 0; i < n; i++) {
        if (i === c || A[i][c].n === 0) continue;
        const f = A[i][c];
        for (let j = c; j <= n; j++) A[i][j] = sub(A[i][j], mul(f, A[c][j]));
      }
    }
    return A[0][n];
  });
}

/** The chooser's survival chance for each choice of aim in the three-way stage. */
export function choices(t: Truel, chooser: number): { aim: Aim; s: Frac[] }[] {
  const aims: Aim[] = [...[0, 1, 2].filter((x) => x !== chooser), 'air'];
  return aims.map((aim) => ({ aim, s: survival(t, chooser, aim) }));
}

export const fracWord = (f: Frac) => `${f.n}/${f.d}`;
export const sameFrac = eq;
