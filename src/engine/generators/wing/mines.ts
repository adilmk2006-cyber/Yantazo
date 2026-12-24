/**
 * 10.5 — No-guess Minesweeper (Curiosity Wing, Grid Classics).
 *
 * Random fields with an open area to start from, kept only when a solver that
 * never guesses can finish them. The tier is the hardest technique the field
 * needs: single numbers (6 × 6), pairs of numbers (8 or 9 a side), every way
 * to fill a connected edge (up to 10 × 10), the total number of mines (12 × 12
 * or 9 × 16). `verify()` checks each step with a second method: no
 * arrangement of mines may contradict it.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, MinefieldVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import type { Deduction, Level, MinesSpec } from '../../grids/mines';
import { around, countMines, openFrom, solveMines, startKnown, takeStep } from '../../grids/mines';
import { possible } from '../../grids/minesCheck';
import { gridCellName } from '../../grids/entry';
import { tellSteps, TECHNIQUE, stepText } from '../../grids/minesText';
import { listJoin, range, reject } from '../../util';
import { variant, wording } from '../../wording';

interface Setting {
  rows: number;
  cols: number;
  /** Fewest and most mines. */
  mines: [number, number];
}
const SETTINGS: Record<Difficulty, Setting[]> = {
  1: [{ rows: 6, cols: 6, mines: [5, 8] }],
  2: [
    { rows: 8, cols: 8, mines: [9, 13] },
    { rows: 9, cols: 8, mines: [10, 15] },
  ],
  3: [
    { rows: 9, cols: 9, mines: [12, 17] },
    { rows: 10, cols: 8, mines: [12, 17] },
    { rows: 10, cols: 10, mines: [16, 21] },
  ],
  4: [
    { rows: 12, cols: 12, mines: [22, 29] },
    { rows: 16, cols: 9, mines: [22, 30] },
  ],
};
/** How many steps harder than single numbers a field needs, so its tier is felt more than once. */
const HARD: Record<Difficulty, number> = { 1: 0, 2: 2, 3: 3, 4: 4 };
const FEWEST_STEPS = 6;
const MOST_TRIES = 4000;

const THEMES = [
  { id: 'harbour', place: 'harbour', intro: 'Old sea mines still drift in the harbour. The chart shows the squares that have been swept.' },
  { id: 'meadow', place: 'meadow', intro: 'A meadow has to be cleared before the path can open again. Part of it has been checked.' },
  { id: 'orbit', place: 'orbit', intro: 'A supply ship must cross a belt of space mines. The scanner has already cleared some sectors.' },
  { id: 'castle', place: 'castle yard', intro: 'The defenders buried mines in the castle yard and lost the plan. A few flagstones are known to be safe.' },
];

interface MinesHidden {
  level: Level;
  theme: string;
  [k: string]: unknown;
}

function draw(rng: Rng, difficulty: Difficulty): { spec: MinesSpec; mines: number[]; numbers: number[]; steps: Deduction[] } {
  const s = rng.pick(SETTINGS[difficulty]);
  const size = s.rows * s.cols;
  const near = around(s.rows, s.cols);
  const total = rng.int(s.mines[0], s.mines[1]);
  const deck = range(size);
  for (let t = 0; t < MOST_TRIES; t++) {
    for (let i = 0; i < total; i++) {
      const j = rng.int(i, size - 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const mines = deck.slice(0, total);
    const numbers = countMines(s.rows, s.cols, mines);
    const empty = numbers.flatMap((n, i) => (n === 0 ? [i] : []));
    if (!empty.length) continue;
    const open = openFrom(
      near,
      numbers,
      numbers.map(() => false),
      rng.pick(empty),
    ).sort((a, b) => a - b);
    const share = open.length / (size - total);
    if (share < 0.12 || share > 0.45) continue;
    const spec: MinesSpec = { rows: s.rows, cols: s.cols, total, open };
    const steps = solveMines(spec, numbers);
    if (!steps) continue;
    const hard = steps.filter((x) => x.level > 1).length;
    if (Math.max(...steps.map((x) => x.level)) !== difficulty || hard < HARD[difficulty] || steps.length < FEWEST_STEPS) continue;
    return { spec, mines: mines.sort((a, b) => a - b), numbers, steps };
  }
  return reject('no field of this kind turned up');
}

export const wingMines: GeneratorDef = {
  id: 'wing.mines',
  category: 'grids',
  version: 1,
  family: 'No-guess Minesweeper',
  description: 'Open every safe cell of a minefield. Each field can be finished by reasoning alone, so a guess is never needed.',
  weight: 1,
  candidates: 2,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const { spec, mines, numbers, steps } = draw(rng, difficulty);
    const { rows, cols, total } = spec;
    const name = (i: number) => gridCellName(i, cols);
    const first = steps.find((d) => d.safe.length)!;
    const level = difficulty as Level;
    const hard = steps.filter((d) => d.level > 1);
    const finished: MinefieldVisual = { kind: 'minefield', rows, cols, total, cells: numbers.map((n) => (n < 0 ? 'M' : String(n))).join('') };
    const task = variant(w, [
      `The field has ${rows} rows and ${cols} columns and hides ${total} mines. Open every cell that is safe.`,
      `Somewhere in these ${rows} by ${cols} cells are ${total} mines. Open all the others.`,
      `Find a way through: ${total} mines, ${rows} rows, ${cols} columns. Every safe cell has to be opened.`,
    ]);
    const kinds = ([1, 2, 3, 4] as Level[]).map((l) => steps.filter((d) => d.level === l).length);
    return {
      title: variant(w, ['No guessing', 'Clear the field', 'Watch your step', 'Mind the mines']),
      prompt: `${theme.intro} ${task} You never have to guess: from the opening on, every step can be worked out.`,
      display: {
        blocks: [
          {
            type: 'list',
            title: 'Rules',
            items: [
              'A number tells how many of the up to eight cells around it are mines, diagonals included. An empty open cell has none around it.',
              'Opening a mine ends the attempt.',
              'A flag marks a cell you believe is a mine. When a number has all its flags, pressing it opens its other neighbours.',
            ],
          },
        ],
      },
      interaction: { type: 'mines', rows, cols, total, open: spec.open },
      answer: { type: 'mines', mines },
      hints: [
        TECHNIQUE[level].how,
        first.level === 2
          ? `Look first at the ${numbers[first.from[0]]} at ${name(first.from[0])} together with the ${numbers[first.from[1]]} at ${name(first.from[1])}. (R2C3 is row 2, column 3.)`
          : `Look first at the ${numbers[first.from[0]]} at ${name(first.from[0])} and the cells around it. (R2C3 is row 2, column 3.)`,
        `A safe cell to start with: ${name(first.safe[0])}.`,
      ],
      explanation: {
        answer: `The ${total} mines are at ${listJoin(mines.map(name))}. Every other cell is safe.`,
        rule: `Each number counts the mines around it, so closed cells are settled one after another. This field needs ${listJoin(([1, 2, 3, 4] as Level[]).filter((l) => kinds[l - 1]).map((l) => TECHNIQUE[l].name))}, and never a guess.`,
        steps: ['Rows are numbered from the top and columns from the left: R2C3 is row 2, column 3.', ...tellSteps(steps, cols, numbers)],
        answerVisual: finished,
        alternatives: [],
        skills: ['deduction', 'constraint satisfaction', 'visual attention'] as Skill[],
      },
      metrics: { rules: level + 1, steps: steps.length },
      fingerprint: {
        structure: `mines|${rows}x${cols}|m${total}|${difficulty === 1 ? `s${Math.ceil(steps.length / 4)}` : `h${Math.min(6, Math.ceil(hard.length / 2))}`}`,
        features: [`size:${rows}x${cols}`, `theme:${theme.id}`],
        detail: `${mines.join()}|${spec.open.join()}`,
      },
      hidden: { level, theme: theme.id } satisfies MinesHidden,
    };
  },
  verify(p: Puzzle) {
    const it = p.interaction;
    const a = p.answer;
    if (it.type !== 'mines' || a.type !== 'mines') return ['wrong interaction'];
    const { level } = p.hidden as MinesHidden;
    const problems: string[] = [];
    const numbers = countMines(it.rows, it.cols, a.mines);
    const steps = solveMines(it, numbers);
    if (!steps) return ['the field needs a guess'];
    if (Math.max(...steps.map((d) => d.level)) !== level) problems.push('the tier is not the hardest technique');
    if (level > 1 && solveMines(it, numbers, (level - 1) as Level)) problems.push('an easier technique is enough');
    // every step must be certain: no arrangement of mines may contradict it
    const k = startKnown(it, numbers);
    const near = around(it.rows, it.cols);
    for (const d of steps) {
      const f = { rows: it.rows, cols: it.cols, total: it.total, seen: k.seen };
      if (d.level > 1) {
        for (const i of d.safe) if (possible(f, i, true)) problems.push(`${gridCellName(i, it.cols)} could be a mine`);
        for (const i of d.mines) if (possible(f, i, false)) problems.push(`${gridCellName(i, it.cols)} could be safe`);
      }
      if (d.safe.some((i) => numbers[i] < 0) || d.mines.some((i) => numbers[i] >= 0)) problems.push(`a step is wrong: ${stepText(d, it.cols, numbers)}`);
      takeStep(near, numbers, k, d);
    }
    const v = p.explanation.answerVisual;
    if (v?.kind !== 'minefield' || [...v.cells].some((x, i) => (x === 'M') !== a.mines.includes(i))) problems.push('the drawing shows other mines');
    return problems;
  },
};
