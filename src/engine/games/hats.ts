/**
 * G6 — hat puzzles, deduction only. People stand in a line (each sees
 * everyone in front of them; the first named is at the back) or a circle
 * (each sees everyone else). There are `counts[c]` hats of colour c; each
 * person gets one, the rest are hidden. Nobody sees their own hat.
 *
 * A world is one assignment of colours. Person i knows their colour in world
 * w, among the worlds W still possible, when every world in W that looks the
 * same to i (same hats on everyone i sees) gives i the same colour.
 * Statements ("I can't tell", "I know") are public and truthful: each removes
 * the worlds in which it would be false.
 */
export type Layout = 'line' | 'circle';

export interface HatGame {
  n: number;
  counts: number[];
  layout: Layout;
}

export const sees = (g: HatGame, i: number, j: number) => (g.layout === 'circle' ? i !== j : j > i);

export function worlds(g: HatGame): number[][] {
  const out: number[][] = [];
  const rec = (acc: number[]) => {
    if (acc.length === g.n) {
      out.push(acc);
      return;
    }
    for (let c = 0; c < g.counts.length; c++) if (acc.filter((x) => x === c).length < g.counts[c]) rec([...acc, c]);
  };
  rec([]);
  return out;
}

/** Can person i tell their colour in world w, among W? */
export function knows(g: HatGame, W: number[][], i: number, w: number[]): boolean {
  const alike = W.filter((v) => v.every((x, j) => !sees(g, i, j) || x === w[j]));
  return alike.every((v) => v[i] === alike[0][i]);
}

export interface Said {
  who: number;
  know: boolean;
}

export function run(g: HatGame, said: Said[]): number[][][] {
  let W = worlds(g);
  const stages: number[][][] = [];
  for (const s of said) {
    W = W.filter((w) => knows(g, W, s.who, w) === s.know);
    stages.push(W);
  }
  return stages;
}
