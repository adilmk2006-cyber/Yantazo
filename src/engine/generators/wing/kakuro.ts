/**
 * W9 — Kakuro (Curiosity Wing, Grid Classics).
 *
 * A crossword of digits: every run of white cells adds up to the total in
 * the black cell before it, with no digit repeated in a run. Layouts are
 * generated with every white run at least two cells long and a half-turn
 * symmetry; a random filling is nudged, one digit at a time, towards totals
 * with few combinations until it is the only solution. Tier 1 is a grid of about
 * 5×5 that falls to "totals with one combination"; tier 2 about 6×6, where
 * crossing runs can decide cells; tier 3 about 7×7 and needs a digit a run
 * must contain; tier 4 about 8×8 and may need a what-if check.
 *
 * Uniqueness by the solver's counter; `verify()` re-solves from the clue
 * cells with an independent brute force over whole runs.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, GridEntryInteraction, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { KakuroLayout, KakuroRun, KakuroTech } from '../../grids/kakuro';
import { comboText, combosFor, fillDigits, kakuroLogicSolve, kCell, makeSolvable, randomLayout } from '../../grids/kakuro';
import { kakuroBruteForce } from '../../grids/kakuroCheck';
import { gridEntryVisual } from '../../grids/entry';
import { narrateSteps } from '../../grids/narrate';

/** Per tier: grid shapes (rows × columns, clue row and column included), black share, longest run, techniques. */
const TIER: Record<Difficulty, { dims: [number, number][]; black: number; maxRun: number; techs: KakuroTech[]; needs?: KakuroTech[] }> = {
  1: { dims: [[5, 5], [5, 6], [6, 5]], black: 0.2, maxRun: 4, techs: ['combo', 'naked'] },
  2: { dims: [[6, 6], [6, 7], [7, 6]], black: 0.25, maxRun: 5, techs: ['combo', 'naked', 'cross'] },
  3: { dims: [[7, 7], [7, 8], [8, 7]], black: 0.28, maxRun: 6, techs: ['combo', 'naked', 'cross', 'hidden'], needs: ['hidden'] },
  4: { dims: [[8, 8], [8, 9], [9, 8]], black: 0.3, maxRun: 6, techs: ['combo', 'naked', 'cross', 'hidden', 'probe'], needs: ['hidden', 'probe'] },
};

const RANK: Record<string, number> = { naked: 0, cross: 1, hidden: 2, probe: 3 };
const NAMES: Record<string, string> = { naked: 'singles', cross: 'crossing runs', hidden: 'digits a run must contain', probe: 'what-if checks' };

function hardest(used: Set<KakuroTech>): KakuroTech {
  for (const t of ['probe', 'hidden', 'cross'] as KakuroTech[]) if (used.has(t)) return t;
  return 'naked';
}

interface Built {
  L: KakuroLayout;
  runs: KakuroRun[];
  grid: number[];
}

function attempt(rng: Rng, tier: Difficulty): Built | null {
  const t = TIER[tier];
  const [rows, cols] = rng.pick(t.dims);
  const L = randomLayout(rng, rows, cols, t.black, t.maxRun);
  if (!L) return null;
  const fill = fillDigits(rng, L);
  if (!fill) return null;
  // a full solve with the tier's techniques proves the grid unique
  const u = makeSolvable(rng, L, fill, 60, new Set(t.techs));
  if (!u) return null;
  const logic = u.logic;
  if (logic.grid.some((v, i) => L.white[i] && v !== u.grid[i])) return null;
  // the tier's key technique must actually be needed (any one of them, for tier 4)
  if (t.needs && !t.needs.some((x) => logic.used.has(x))) return null;
  return { L, runs: u.runs, grid: u.grid };
}

interface KakuroHidden {
  rows: number;
  cols: number;
  white: boolean[];
  grid: number[];
  [k: string]: unknown;
}

const PROMPTS = [
  'Fill every open cell with a digit from 1 to 9 so that each run adds up to its total and no run repeats a digit.',
  'Complete the number crossword: each across or down run of open cells must make the total in the clue cell before it, without repeating a digit.',
  'Put a digit from 1 to 9 in every open cell. Every run reaches the total shown in its clue cell, and no digit appears twice in one run.',
];

export const wingKakuro: GeneratorDef = {
  id: 'wing.kakuro',
  category: 'grids',
  // v2: "needs an 8" was "needs a 8".
  version: 2,
  family: 'Kakuro',
  description: 'Cross sums: runs of open cells add up to the totals in the clue cells, no digit repeated in a run — from about 5×5 up to 8×9.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    let built: Built | null = null;
    for (let k = 0; k < 40 && !built; k++) built = attempt(rng, difficulty);
    if (!built) reject('no grid of exactly this difficulty');
    const { L, runs, grid } = built;
    const n = L.rows * L.cols;
    const told = kakuroLogicSolve(L, runs, new Set(TIER[difficulty].techs));
    const top = hardest(told.used);
    const symbols = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const blocked: { cell: number; across?: number; down?: number }[] = [];
    for (let i = 0; i < n; i++) {
      if (L.white[i]) continue;
      const across = runs.find((r) => r.clue === i && r.dir === 'across');
      const down = runs.find((r) => r.clue === i && r.dir === 'down');
      blocked.push({ cell: i, ...(across ? { across: across.sum } : {}), ...(down ? { down: down.sum } : {}) });
    }
    const interaction: GridEntryInteraction = {
      type: 'grid-entry',
      rows: L.rows,
      cols: L.cols,
      symbols,
      keys: symbols,
      symbolNames: symbols,
      givens: L.white.map((w) => (w ? null : '')),
      blocked,
    };
    const solution = grid.map((v, i) => (L.white[i] ? String(v) : ''));
    const w = wording(rng);
    const rules = [
      'Fill every open cell with a digit from 1 to 9.',
      'Each run of open cells, across or down, adds up to the total in the shaded clue cell before it: the number above a clue cell’s diagonal is the total of the run to its right, the number below it the total of the run underneath.',
      'No digit repeats within a run.',
    ];
    // the run that is easiest to start from: one combination, fewest cells
    const runName = (r: KakuroRun) => `${r.dir} ${r.sum} (${r.cells.length} cells from ${kCell(r.cells[0], L.cols)})`;
    const singleCombo = runs.filter((r) => combosFor(r.cells.length, r.sum).length === 1).sort((a, b) => a.cells.length - b.cells.length);
    const techHint: Record<KakuroTech, string> = {
      combo: '',
      naked: 'Look for totals that can only be made one way: 3 in two cells is 1 + 2, 17 in two cells is 8 + 9, 6 in three cells is 1 + 2 + 3.',
      cross: 'Where an across run and a down run cross, the digit has to suit both: compare the combinations each run still allows.',
      hidden: 'A digit that every way of making a run needs must go somewhere in that run — if only one of its cells can take it, it goes there.',
      probe: 'When nothing else moves, pick a cell with only two possible digits, try one and follow it: if some run can no longer reach its total, the other digit is right.',
    };
    const keyStep = told.steps.find((s) => s.tech === top) ?? told.steps[0];
    const steps = narrateSteps(told.steps, { top, rank: RANK, names: NAMES, isSingle: (t) => t === 'naked' });
    const need: Record<KakuroTech, string> = {
      combo: 'totals with one combination and singles',
      naked: 'totals with one combination and singles',
      cross: 'crossing runs, where only one digit suits both',
      hidden: 'a digit that every combination of a run needs',
      probe: 'a what-if check that ends in a contradiction',
    };
    const keyUses = told.steps.filter((s) => s.tech === top).length;
    const whites = L.white.filter(Boolean).length;
    const longest = Math.max(...runs.map((r) => r.cells.length));
    return {
      title: variant(w, ['Cross sums', 'Number crossword', 'Kakuro']),
      prompt: variant(w, PROMPTS),
      display: { blocks: [{ type: 'list', title: 'Rules', items: rules }] },
      interaction,
      answer: { type: 'grid-entry', solution },
      hints: [
        techHint[top === 'naked' ? 'naked' : top],
        singleCombo.length
          ? `A good first run: ${runName(singleCombo[0])} — it can only be ${comboText(combosFor(singleCombo[0].cells.length, singleCombo[0].sum)[0])}.`
          : 'Start with the shortest runs and the most extreme totals.',
        `Key step: ${keyStep.text}`,
      ],
      explanation: {
        answer: 'The completed grid is shown below.',
        answerVisual: gridEntryVisual(interaction, solution),
        rule: `${rules.join(' ')} This grid needs ${need[top]}.`,
        steps: ['Cells are named R(row)C(column): R2C3 is row 2, column 3. A run is named by its direction, total and first cell.', ...steps],
        alternatives: [],
        skills: ['deduction', 'numerical reasoning', 'constraint satisfaction'] as Skill[],
      },
      metrics: { rules: told.used.size + 1, steps: told.steps.length },
      fingerprint: {
        // reasoning shape: grid shape, key technique and how often it is needed, how many runs have
        // only one way to make their total (the easy ways in), and the longest run
        structure: `kakuro|${L.rows}x${L.cols}|${top}|${keyUses <= 2 ? 'few' : keyUses <= 6 ? 'several' : 'many'}|one-way-${singleCombo.length <= 1 ? 'scarce' : singleCombo.length <= 3 ? 'some' : 'plenty'}|longest-${longest}`,
        features: [`size:${L.rows}x${L.cols}`, `whites:${Math.round(whites / 5) * 5}`, `runs:${runs.length}`, ...[...told.used].map((x) => `tech:${x}`)],
        detail: `${L.white.map((x) => (x ? 1 : 0)).join('')}|${runs.map((r) => r.sum).join('.')}`,
      },
      hidden: { rows: L.rows, cols: L.cols, white: L.white, grid } satisfies KakuroHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as KakuroHidden;
    if (p.interaction.type !== 'grid-entry' || p.answer.type !== 'grid-entry') return ['wrong interaction'];
    const it = p.interaction;
    const sols = kakuroBruteForce(it.rows, it.cols, it.blocked ?? [], 2);
    if (sols.length !== 1) return [`independent check found ${sols.length} solutions`];
    const want = p.answer.solution;
    if (sols[0].some((v, i) => (it.blocked!.some((b) => b.cell === i) ? want[i] !== '' : String(v) !== want[i]))) return ['the independent solution differs from the answer'];
    if (h.white.some((w, i) => w !== (it.givens[i] === null))) return ['white cells differ from the layout'];
    return [];
  },
};
