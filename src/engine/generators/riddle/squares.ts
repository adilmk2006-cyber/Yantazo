/** "How many squares / rectangles?" counting puzzles on generated grids. */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle } from '../../types';
import type { Cell } from '../../spatial/poly';
import { isConnected } from '../../spatial/poly';
import { reject } from '../../util';
import { variant, wording } from '../../wording';

export function countShapes(cells: Cell[], W: number, H: number, squaresOnly: boolean): Map<string, number> {
  const has = new Set(cells.map(([x, y]) => `${x},${y}`));
  const out = new Map<string, number>();
  for (let h = 1; h <= H; h++)
    for (let w = 1; w <= W; w++) {
      if (squaresOnly && w !== h) continue;
      let c = 0;
      for (let y = 0; y + h <= H; y++)
        for (let x = 0; x + w <= W; x++) {
          let full = true;
          for (let dy = 0; dy < h && full; dy++) for (let dx = 0; dx < w && full; dx++) if (!has.has(`${x + dx},${y + dy}`)) full = false;
          if (full) c++;
        }
      if (c) out.set(`${w}×${h}`, c);
    }
  return out;
}

function reachesOutside(start: Cell, missing: Cell[], W: number, H: number): boolean {
  const gone = new Set(missing.map(([x, y]) => `${x},${y}`));
  const seen = new Set([`${start[0]},${start[1]}`]);
  const stack: Cell[] = [start];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) return true;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const k = `${x + dx},${y + dy}`;
      if (gone.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([x + dx, y + dy]);
      }
    }
  }
  return false;
}

/** Rectangles whose four sides are drawn lines (every cell draws its own outline). */
export function countDrawnRectangles(cells: Cell[], W: number, H: number, squaresOnly: boolean): number {
  const drawn = new Set<string>();
  for (const [x, y] of cells) for (const e of [`h${x},${y}`, `h${x},${y + 1}`, `v${x},${y}`, `v${x + 1},${y}`]) drawn.add(e);
  let n = 0;
  for (let x1 = 0; x1 < W; x1++)
    for (let x2 = x1 + 1; x2 <= W; x2++)
      for (let y1 = 0; y1 < H; y1++)
        for (let y2 = y1 + 1; y2 <= H; y2++) {
          if (squaresOnly && x2 - x1 !== y2 - y1) continue;
          let closed = true;
          for (let x = x1; x < x2 && closed; x++) closed = drawn.has(`h${x},${y1}`) && drawn.has(`h${x},${y2}`);
          for (let y = y1; y < y2 && closed; y++) closed = drawn.has(`v${x1},${y}`) && drawn.has(`v${x2},${y}`);
          if (closed) n++;
        }
  return n;
}

interface SqHidden {
  cells: Cell[];
  W: number;
  H: number;
  squaresOnly: boolean;
  [k: string]: unknown;
}

export const riddleSquares: GeneratorDef = {
  id: 'riddle.squares',
  category: 'riddle',
  // v2: a missing cell surrounded by other cells was invisible in the drawing but
  // still removed from the count; such figures are now rejected.
  // v3: varied titles and prompts (E10).
  version: 3,
  family: 'Counting figures',
  description: 'Count every square or rectangle hidden in a grid figure.',
  weight: 0.8,
  candidates: 5,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const [W, H] =
      difficulty === 1
        ? rng.pick([
            [2, 2],
            [3, 2],
            [2, 3],
            [3, 3],
          ])
        : difficulty === 2
          ? rng.pick([
              [3, 3],
              [4, 2],
              [2, 4],
              [3, 2],
            ])
          : difficulty === 3
            ? rng.pick([
                [4, 3],
                [3, 4],
                [3, 3],
              ])
            : rng.pick([
                [4, 4],
                [5, 3],
                [4, 3],
                [3, 5],
              ]);
    const squaresOnly = difficulty === 1 ? W * H > 6 || rng.chance(0.6) : difficulty === 2 ? rng.chance(0.6) : difficulty === 3 ? rng.chance(0.5) : W * H > 12;
    const all: Cell[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) all.push([x, y]);
    const missingCount = difficulty === 1 ? 0 : difficulty === 2 ? rng.int(0, 1) : difficulty === 3 ? rng.int(0, 2) : rng.int(1, 2);
    const missing = rng.sample(all, missingCount);
    const cells = all.filter((c) => !missing.includes(c));
    if (!isConnected(cells)) reject('figure falls apart');
    // A missing cell boxed in by present cells is invisible (its four edges are
    // still drawn by its neighbours), so the drawing would show a full grid.
    // Every missing cell must reach the outside through missing cells.
    if (missing.some((m) => !reachesOutside(m, missing, W, H))) reject('a missing cell would be invisible');
    const counts = countShapes(cells, W, H, squaresOnly);
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    const unit = counts.get('1×1') ?? 0;
    const what = squaresOnly ? 'squares' : 'rectangles (squares count as rectangles too)';
    const largestMissed = total - ([...counts.entries()].pop()?.[1] ?? 0);
    const traps = [
      { v: unit, why: `that counts only the small single squares` },
      { v: largestMissed, why: 'that forgets the largest shape(s)' },
      { v: total + 1, why: 'this counts one shape that is not complete' },
      { v: total - 1, why: 'one shape is missing from the count' },
      { v: total + 2, why: 'some shapes have been counted twice' },
      { v: unit * 2, why: 'doubling the small squares does not match how larger shapes are formed' },
    ];
    const seen = new Set([total]);
    const d = traps.filter((t) => t.v > 0 && !seen.has(t.v) && (seen.add(t.v), true)).slice(0, 3);
    if (d.length < 3) reject('not enough distractors');
    const built = buildChoices(
      { key: String(total), text: String(total) },
      d.map((t) => ({ key: String(t.v), text: String(t.v), reason: `${t.v}: ${t.why}.` })),
      rng,
    );
    const breakdown = [...counts.entries()].map(([k, v]) => `${k}: ${v}`);
    return {
      title: squaresOnly ? variant(w, ['How many squares?', 'Count the squares', 'Squares within squares']) : variant(w, ['How many rectangles?', 'Count the rectangles', 'Rectangles everywhere']),
      prompt: variant(w, [
        `How many ${what} of any size can you find in this figure?`,
        squaresOnly
          ? 'Count every square in the figure, large and small. How many are there?'
          : 'Count every rectangle in the figure, large and small — squares count as rectangles too. How many are there?',
      ]),
      display: { blocks: [{ type: 'visual', visual: { kind: 'cells', w: W, h: H, gridLines: true, layers: [{ cells, style: 'outline' }] }, size: 'md' }] },
      interaction: { type: 'number', placeholder: 'Count', fallback: built.choices },
      answer: { type: 'number', value: total, fallbackCorrect: built.correctId },
      hints: [
        'Count by size: first the smallest, then larger ones made of several small cells.',
        `There are ${unit} of the smallest size.`,
        `List every size from 1×1 up to ${squaresOnly ? `${Math.min(W, H)}×${Math.min(W, H)}` : `${W}×${H}`} and count each separately.`,
      ],
      explanation: {
        answer: `${total}`,
        rule: `Count each size separately and add: ${breakdown.join(', ')}.`,
        steps: [...breakdown.map((b) => `${b.replace(':', ' shapes:')}`), `Total: ${total}.`],
        alternatives: built.alternatives,
        skills: ['visual attention', 'numerical reasoning', 'spatial visualisation'],
      },
      metrics: { rules: 1, steps: counts.size, choices: 4 },
      fingerprint: {
        structure: `count|${squaresOnly ? 'sq' : 'rect'}|${W}x${H}|${missingCount}`,
        features: [squaresOnly ? 'count:squares' : 'count:rectangles', `missing:${missingCount}`],
        detail: JSON.stringify(missing),
      },
      hidden: { cells, W, H, squaresOnly } satisfies SqHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as SqHidden;
    const total = [...countShapes(h.cells, h.W, h.H, h.squaresOnly).values()].reduce((a, b) => a + b, 0);
    // Independent count from the drawing itself: rectangles whose sides are all drawn lines.
    const drawn = countDrawnRectangles(h.cells, h.W, h.H, h.squaresOnly);
    if (drawn !== total || p.answer.type !== 'number' || p.answer.value !== total) return [`count mismatch: ${total} by cells, ${drawn} in the drawing`];
    return [];
  },
};
