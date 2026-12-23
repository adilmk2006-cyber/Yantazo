/**
 * E5 — embedded figures (visual, `choice`; new id).
 *
 * A small target shape of lines on a dot lattice, and four larger figures
 * with the same number of lines each. Exactly one figure contains the target
 * as a set of its lines — turned, shifted, never flipped over, never resized
 * (all stated). Wrong figures carry the target's mirror image, a near miss
 * (one line moved), or nothing of it; each says how close it comes.
 *
 * Square lattice at tiers 1–3 (diagonals from tier 3), triangular lattice
 * with 60° turns at tier 4. `verify()` re-checks every option by turning
 * the target in screen coordinates (cosines and sines, rounded) rather than
 * the lattice turns used to build it.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { LatticeVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Lattice, P, Seg } from '../../visual/embedded';
import { bestOverlap, boardSegments, isChiral, mirror, placements, screen, segKey, transform, turn, turnsIn } from '../../visual/embedded';

export interface EmbeddedHidden {
  lattice: Lattice;
  target: Seg[];
  figures: Seg[][];
  correct: number;
  [k: string]: unknown;
}

const inBoard = (lat: Lattice, n: number, [x, y]: P) => (lat === 'square' ? x >= 0 && y >= 0 && x < n && y < n : x >= 0 && y >= 0 && x + y <= n);

/** A random connected shape of k segments from the board. */
function growShape(rng: Rng, board: Seg[], k: number): Seg[] {
  const shape: Seg[] = [rng.pick(board)];
  for (let t = 0; t < 200 && shape.length < k; t++) {
    const pts = new Set(shape.flat().map((p) => `${p[0]},${p[1]}`));
    const keys = new Set(shape.map(segKey));
    const next = board.filter((s) => !keys.has(segKey(s)) && s.some((p) => pts.has(`${p[0]},${p[1]}`)));
    if (!next.length) break;
    shape.push(rng.pick(next));
  }
  return shape;
}

/** Place a shape somewhere on the board after a random number of turns; null if it cannot fit. */
function place(rng: Rng, lat: Lattice, n: number, shape: Seg[]): Seg[] | null {
  let s = shape;
  for (let k = rng.int(0, turnsIn(lat) - 1); k > 0; k--) s = transform(s, (p) => turn(lat, p));
  const pts = s.flat();
  const shifts: P[] = [];
  for (let dx = -2 * n; dx <= 2 * n; dx++) for (let dy = -2 * n; dy <= 2 * n; dy++) if (pts.every(([x, y]) => inBoard(lat, n, [x + dx, y + dy]))) shifts.push([dx, dy]);
  if (!shifts.length) return null;
  const [dx, dy] = rng.pick(shifts);
  return transform(s, ([x, y]) => [x + dx, y + dy]);
}

/** Move the shape so its lowest coordinates are 0 (for showing it on its own). */
function normalise(lat: Lattice, shape: Seg[]): { segs: Seg[]; n: number } {
  const pts = shape.flat();
  const mx = Math.min(...pts.map((p) => p[0]));
  const my = Math.min(...pts.map((p) => p[1]));
  const segs = transform(shape, ([x, y]) => [x - mx, y - my]);
  const all = segs.flat();
  const n = lat === 'square' ? Math.max(...all.map((p) => Math.max(p[0], p[1]))) + 1 : Math.max(...all.map((p) => p[0] + p[1]));
  return { segs, n: Math.max(n, lat === 'square' ? 2 : 1) };
}

export const visualEmbedded: GeneratorDef = {
  id: 'visual.embedded',
  category: 'visual',
  version: 1,
  family: 'Hidden shapes',
  description: 'Find the small shape hidden among the lines of a bigger figure — turned, but never flipped.',
  weight: 1,
  candidates: 5,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const lat: Lattice = difficulty === 4 && rng.chance(0.6) ? 'tri' : 'square';
    const diagonals = lat === 'square' && difficulty >= 3;
    const n = lat === 'tri' ? 4 : difficulty === 1 ? 4 : difficulty === 4 ? 6 : 5;
    const k = difficulty === 1 ? 4 : difficulty === 2 ? 5 : rng.int(5, 6);
    const N = difficulty === 1 ? rng.int(9, 10) : lat === 'tri' ? rng.int(13, 15) : difficulty === 4 ? rng.int(18, 21) : rng.int(13, 15);
    const board = boardSegments(lat, n, diagonals);
    const target = growShape(rng, board, k);
    if (target.length < k) reject('shape did not grow');
    const chiral = isChiral(lat, target);
    if (difficulty >= 2 && !chiral && rng.chance(0.7)) reject('prefer shapes with a mirror image');

    const fill = (base: Seg[], ok: (fig: Seg[]) => boolean): Seg[] | null => {
      for (let t = 0; t < 60; t++) {
        const keys = new Set(base.map(segKey));
        const extra = rng.shuffle(board.filter((s) => !keys.has(segKey(s)))).slice(0, N - base.length);
        const fig = [...base, ...extra];
        if (fig.length === N && ok(fig)) return fig;
      }
      return null;
    };
    const absent = (fig: Seg[]) => placements(lat, target, fig).length === 0;

    // the right figure
    const placed = place(rng, lat, n, target);
    if (!placed) reject('target does not fit');
    const right = fill(placed, () => true);
    if (!right) reject('could not fill');
    // wrong figures
    const wrong: { fig: Seg[]; kind: 'mirror' | 'near' | 'noise' }[] = [];
    if (chiral) {
      const m = place(
        rng,
        lat,
        n,
        transform(target, (p) => mirror(lat, p)),
      );
      const fig = m && fill(m, absent);
      if (fig) wrong.push({ fig, kind: 'mirror' });
    }
    for (let t = 0; t < 40 && wrong.length < 3; t++) {
      // a near miss: the target with one line moved to a neighbouring place
      const drop = rng.int(0, target.length - 1);
      const kept = target.filter((_, i) => i !== drop);
      const pts = new Set(kept.flat().map((p) => `${p[0]},${p[1]}`));
      const keys = new Set(target.map(segKey));
      const swaps = boardSegments(lat, n + 2, diagonals)
        .map((s) => transform([s], ([x, y]) => [x - 1, y - 1])[0])
        .filter((s) => !keys.has(segKey(s)) && s.some((p) => pts.has(`${p[0]},${p[1]}`)));
      if (!swaps.length) continue;
      const near = [...kept, rng.pick(swaps)];
      const pos = place(rng, lat, n, near);
      const fig = pos && fill(pos, absent);
      if (fig && !wrong.some((x) => x.fig.map(segKey).sort().join() === fig.map(segKey).sort().join())) wrong.push({ fig, kind: 'near' });
    }
    if (wrong.length < 3) {
      const fig = fill([], absent);
      if (fig) wrong.push({ fig, kind: 'noise' });
    }
    if (wrong.length < 3) reject('not enough wrong figures');
    const shown = wrong.slice(0, 3);
    const vis = (segments: Seg[], highlight?: Seg[]): LatticeVisual => ({ kind: 'lattice', lattice: lat, n, segments, ...(highlight ? { highlight } : {}) });
    const built = buildChoices(
      { key: 'right', visual: vis(right) },
      shown.map((x, i) => {
        const best = bestOverlap(lat, target, x.fig);
        const base = `The closest any turned copy comes is ${best} of the shape's ${k} lines`;
        const reason =
          x.kind === 'mirror' ? `It hides the shape's mirror image — flipped over, which does not count. ${base}.` : x.kind === 'near' ? `${base}: one line is in a different place.` : `${base}.`;
        return { key: `w${i}`, visual: vis(x.fig), reason };
      }),
      rng,
    );
    const figures = built.choices.map((c) => (c.visual as LatticeVisual).segments as Seg[]);
    const where = placements(lat, target, right)[0];
    const t = normalise(lat, target);
    const turnWord = lat === 'square' ? 'quarter turns' : 'turns of 60°';
    return {
      title: variant(w, ['Hidden shape', 'Find the shape', 'Spot it in the lines']),
      prompt: `${variant(w, ['Which figure contains the shape?', 'In which figure is the shape hidden?', 'The shape is hidden in one of the figures. Which?'])} It may be turned (${turnWord}) and moved, but not flipped over or resized, and all of its lines must be there.`,
      display: { blocks: [{ type: 'visual', visual: { kind: 'lattice', lattice: lat, n: t.n, segments: t.segs }, caption: 'The shape' }] },
      interaction: { type: 'choice', choices: built.choices, columns: 2 },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        'Pick out the most distinctive part of the shape — a long straight run, a corner, a fork — and look for it first.',
        'Turn the shape in your head as you look; a mirror image does not count.',
        `Then check every line: the shape has ${k}, and all ${k} must be there.`,
      ],
      explanation: {
        answer: `Option ${built.correctLabel}: the shape is marked.`,
        answerVisual: vis(right, where),
        rule: 'A figure contains the shape when some turned and moved copy of it lies wholly on the figure’s lines; flipping over is not allowed.',
        steps: ['The marked lines are the shape, turned and moved into place.', 'Every other figure misses at least one of its lines, however the shape is turned.'],
        alternatives: built.alternatives,
        skills: ['visual attention', 'mental rotation', 'observation'] as Skill[],
      },
      metrics: { rules: 1, steps: 2, choices: 4 },
      fingerprint: {
        structure: `embedded|${lat}${diagonals ? '+diag' : ''}|k${k}|deg${(() => {
          const deg = new Map<string, number>();
          for (const pt of target.flat()) deg.set(`${pt[0]},${pt[1]}`, (deg.get(`${pt[0]},${pt[1]}`) ?? 0) + 1);
          return [...deg.values()].sort().join('');
        })()}|${shown
          .map((x) => x.kind)
          .sort()
          .join('+')}|${chiral ? 'chiral' : 'symmetric'}`,
        features: [`lattice:${lat}`],
        detail: target.map(segKey).sort().join(';'),
      },
      hidden: { lattice: lat, target, figures, correct: figures.findIndex((f) => f === right || f.map(segKey).sort().join() === right.map(segKey).sort().join()) } satisfies EmbeddedHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as EmbeddedHidden;
    // a second route: turn the target in screen coordinates with cos/sin, round, and slide it over every figure point
    const step = h.lattice === 'square' ? Math.PI / 2 : Math.PI / 3;
    const turns = h.lattice === 'square' ? 4 : 6;
    const sc = (pt: P) => screen(h.lattice, pt);
    const r = (x: number) => Math.round(x * 1000) / 1000 + 0;
    const key = (a: number[], b: number[]) => {
      const ka = `${r(a[0])},${r(a[1])}`;
      const kb = `${r(b[0])},${r(b[1])}`;
      return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    };
    const contains = (fig: Seg[]) => {
      const lines = new Set(fig.map(([a, b]) => key(sc(a), sc(b))));
      const pts = fig.flat().map(sc);
      for (let k = 0; k < turns; k++) {
        const c = Math.cos(k * step);
        const s = Math.sin(k * step);
        const rot = (q: [number, number]) => [q[0] * c - q[1] * s, q[0] * s + q[1] * c];
        const tsegs = h.target.map(([a, b]) => [rot(sc(a)), rot(sc(b))]);
        const anchor = tsegs[0][0];
        for (const p0 of pts) {
          const dx = p0[0] - anchor[0];
          const dy = p0[1] - anchor[1];
          if (tsegs.every(([a, b]) => lines.has(key([a[0] + dx, a[1] + dy], [b[0] + dx, b[1] + dy])))) return true;
        }
      }
      return false;
    };
    const ok = h.figures.map(contains);
    if (ok.filter(Boolean).length !== 1) return [`${ok.filter(Boolean).length} figures contain the shape`];
    if (!ok[h.correct]) return ['the marked figure does not contain the shape'];
    if (new Set(h.figures.map((f) => f.length)).size !== 1) return ['the figures have different numbers of lines'];
    return [];
  },
};
