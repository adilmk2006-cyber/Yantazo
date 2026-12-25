/**
 * "Show me" for folded paper: every fold swings over, the punch goes through
 * all the layers, and the sheet opens again layer by layer.
 *
 * One number says how far the paper is folded: 1.4 is "fold 1 closed, fold 2
 * 40% over". Opening runs the same number backwards. The holes on the paper
 * with j folds closed are the holes with j + 1 closed plus their mirror images
 * across fold j + 1.
 */
import type { Puzzle } from '../../engine/types';
import { listJoin, plural } from '../../engine/util';
import type { Show, ShowFrame } from './types';

type FoldId = 'L' | 'R' | 'T' | 'B' | 'D1' | 'D2';
type Pt = [number, number];
interface Hidden {
  mode: 'punch' | 'cut' | 'partial' | 'reverse';
  n: number;
  folds: FoldId[];
  punches: Pt[];
}

const HALF: Record<FoldId, string> = {
  L: 'the left half goes over the right half',
  R: 'the right half goes over the left half',
  T: 'the top half goes down over the bottom half',
  B: 'the bottom half goes up over the top half',
  D1: 'the bottom-left triangle goes up over the top-right one',
  D2: 'the top-left triangle goes down over the bottom-right one',
};

interface Fold {
  /** The paper before the fold and the part that stays. */
  before: Pt[];
  stays: Pt[];
  /** A point on the fold line and the unit vector across it, from the part that stays to the part that moves. */
  at: Pt;
  across: Pt;
}

/** How far a point is on the moving side of the line. */
const reach = (f: Fold, [x, y]: Pt) => (x - f.at[0]) * f.across[0] + (y - f.at[1]) * f.across[1];
const mirror = (f: Fold, p: Pt): Pt => {
  const d = reach(f, p);
  return [p[0] - 2 * d * f.across[0], p[1] - 2 * d * f.across[1]];
};

function plan(n: number, ids: readonly FoldId[]): Fold[] {
  let [x0, y0, x1, y1] = [0, 0, n, n];
  return ids.map((id) => {
    const box = (a: number, b: number, c: number, d: number): Pt[] => [
      [a, b],
      [c, b],
      [c, d],
      [a, d],
    ];
    const before = box(x0, y0, x1, y1);
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const s = Math.SQRT1_2;
    switch (id) {
      case 'L':
        x0 = mx;
        return { before, stays: box(x0, y0, x1, y1), at: [mx, my], across: [-1, 0] };
      case 'R':
        x1 = mx;
        return { before, stays: box(x0, y0, x1, y1), at: [mx, my], across: [1, 0] };
      case 'T':
        y0 = my;
        return { before, stays: box(x0, y0, x1, y1), at: [mx, my], across: [0, -1] };
      case 'B':
        y1 = my;
        return { before, stays: box(x0, y0, x1, y1), at: [mx, my], across: [0, 1] };
      // a diagonal fold only ever comes last, so the paper before it is a square
      case 'D1':
        return { before, stays: [before[0], before[1], before[2]], at: [mx, my], across: [-s, s] };
      case 'D2':
        return { before, stays: [before[1], before[2], before[3]], at: [mx, my], across: [-s, -s] };
    }
  });
}

const cellOf = ([x, y]: Pt) => `${String.fromCharCode(65 + Math.floor(x))}${Math.floor(y) + 1}`;
const inOrder = (a: Pt, b: Pt) => a[1] - b[1] || a[0] - b[0];

export function foldingShow(p: Puzzle): Show | null {
  const h = p.hidden as unknown as Hidden;
  const { n, folds: ids } = h;
  const folds = plan(n, ids);
  const k = folds.length;
  const cut = h.mode === 'cut';
  const what = cut ? 'cut-out' : 'hole';
  const layers = 2 ** k;

  // holes[j] = the holes on the paper with j folds closed
  const holes: Pt[][] = [];
  holes[k] = h.punches.map(([x, y]) => [x + 0.5, y + 0.5]);
  for (let j = k - 1; j >= 0; j--) {
    const all = [...holes[j + 1], ...holes[j + 1].map((q) => mirror(folds[j], q))];
    holes[j] = all.filter((q, i) => all.findIndex((r) => Math.hypot(q[0] - r[0], q[1] - r[1]) < 0.01) === i).sort(inOrder);
  }

  const steps = p.explanation.steps.length;
  const at = (i: number) => Math.min(i, steps - 1);
  const frames: ShowFrame[] = [{ caption: 'The square sheet, before any fold.', step: 0, state: [0, 0] }];
  ids.forEach((id, i) => frames.push({ caption: `Fold ${i + 1}: ${HALF[id]}. The paper is now ${2 ** (i + 1)} layers thick.`, step: 0, state: [i + 1, 0] }));
  const places = listJoin(holes[k].map(cellOf));
  frames.push({
    caption: cut
      ? `Snip off the square at ${places}. The scissors go through ${layers === 2 ? 'both' : `all ${layers}`} layers.`
      : `Punch at ${places}. The punch goes through ${layers === 2 ? 'both' : `all ${layers}`} layers.`,
    step: 0,
    state: [k, 1],
  });
  const stop = h.mode === 'partial' ? k - 1 : 0;
  for (let j = k - 1; j >= stop; j--)
    frames.push({
      caption: `Undo fold ${j + 1}: every ${what} gets a mirror image across that fold line. Now there ${holes[j].length === 1 ? 'is' : 'are'} ${plural(holes[j].length, what)}.`,
      // punch and cut puzzles have one explanation step for each fold undone
      step: at(h.mode === 'partial' || h.mode === 'reverse' ? 0 : k - j),
      state: [j, 1],
    });
  const label = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)?.label : '';
  const where = listJoin(holes[stop].map(cellOf));
  frames.push({
    caption:
      h.mode === 'partial'
        ? `Only the last fold is open, so this is the answer: ${what}s at ${where}. That is option ${label}.`
        : h.mode === 'reverse'
          ? `The open sheet has ${what}s at ${where}, exactly as in the picture. That is option ${label}.`
          : `The sheet is fully open, with ${what}s at ${where}. That is option ${label}.`,
    step: steps - 1,
    state: [stop, 1],
  });

  const U = 30;
  const PAD = 26;
  const S = n * U + 2 * PAD;
  const X = (x: number) => +(PAD + x * U).toFixed(2);
  const pts = (list: readonly Pt[]) => list.map(([x, y]) => `${X(x)},${X(y)}`).join(' ');
  const outline = ([x, y]: Pt, size: number): Pt[] =>
    cut
      ? [
          [x - size / 2, y - size / 2],
          [x + size / 2, y - size / 2],
          [x + size / 2, y + size / 2],
          [x - size / 2, y + size / 2],
        ]
      : Array.from({ length: 24 }, (_, i) => [x + size * 0.22 * Math.cos((i * Math.PI) / 12), y + size * 0.22 * Math.sin((i * Math.PI) / 12)] as Pt);

  return {
    frames,
    draw: ({ state: [folded, punched] }) => {
      const j = Math.min(k - 1, Math.floor(folded + 1e-9));
      const f = folds[Math.max(0, j)];
      const part = Math.min(1, folded - j);
      const swing = part > 1e-6 && part < 1 - 1e-6;
      const closed = part >= 1 - 1e-6;
      // while a flap swings, it is seen edge-on halfway; it is lifted a little so the turn can be seen
      const move = (q: Pt): Pt => {
        const d = Math.max(0, reach(f, q));
        const a = part * Math.PI;
        const lift = d * Math.sin(a);
        return [q[0] - (1 - Math.cos(a)) * d * f.across[0] + 0.22 * lift, q[1] - (1 - Math.cos(a)) * d * f.across[1] - 0.3 * lift];
      };
      const flat = closed || swing ? f.stays : f.before;
      const onFlat = closed || swing ? holes[j + 1] : holes[j];
      const hole = (q: Pt, i: number, map: (q: Pt) => Pt) => (
        <polygon key={i} points={pts(outline(q, punched).map(map))} className={cut ? 'sm-cut' : 'sm-hole'} data-hole={map === move ? 'flap' : 'flat'} />
      );
      return (
        <svg viewBox={`0 0 ${S} ${S}`} className="sm-svg sm-paper">
          <rect x={X(0)} y={X(0)} width={n * U} height={n * U} className="paper-ghost" />
          <polygon points={pts(flat)} className="paper sm-sheet" />
          {punched > 0 && onFlat.map((q, i) => hole(q, i, (x) => x))}
          {swing && (
            <>
              <polygon points={pts(f.stays.map((q) => move(mirror(f, q))))} className={`paper sm-flap${part > 0.5 ? ' is-over' : ''}`} />
              {punched > 0 && holes[j + 1].map((q, i) => hole(mirror(f, q), i, move))}
            </>
          )}
          {Array.from({ length: n }, (_, i) => (
            <g key={i} className="sm-axis">
              <text x={X(i + 0.5)} y={PAD - 9} textAnchor="middle">
                {String.fromCharCode(65 + i)}
              </text>
              <text x={PAD - 12} y={X(i + 0.5) + 4} textAnchor="middle">
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      );
    },
  };
}
