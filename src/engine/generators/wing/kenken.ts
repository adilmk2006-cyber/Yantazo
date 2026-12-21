/**
 * W3 — KenKen (Curiosity Wing, Grid Classics).
 *
 * A Latin square split into cages, each with a target and an operation:
 * 3×3 with + and − at tier 1, 4×4 at tier 2 (× and ÷ join), 5×5 at tier 3,
 * 6×6 at tier 4 — where a third of the grids hide the operations and show
 * only the targets.
 *
 * Generation: a random Latin square and a random partition into connected
 * cages of 1–4 cells, operations drawn per cage from those the tier allows
 * (− and ÷ only on two-cell cages, ÷ only when it divides). Kept when the
 * solution is unique AND the narrating solver finishes it with the tier's
 * techniques. Depth grows with the tier: bigger grids, more operations,
 * fewer one-cell cages and a minimum number of deduction rounds; the hidden
 * variant may need the "must" rule, a pair or a what-if. The verifier
 * re-solves with an independent cage-by-cage search (`grids/kenkenCheck.ts`).
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, GridEntryInteraction, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { KenCage, KenLogicResult, KenOp, KenTech } from '../../grids/kenken';
import { cageLabel, cageName, countKenSolutions, kenLogicSolve, KEN_TIER_TECHS, randomCages } from '../../grids/kenken';
import { randomLatin } from '../../grids/skyscrapers';
import { kenBruteForce } from '../../grids/kenkenCheck';
import { gridEntryVisual } from '../../grids/entry';
import { narrateSteps } from '../../grids/narrate';

type Theme = 'cages' | 'garden' | 'floorplan';

interface ThemeText {
  /** What a cage is called. */
  cage: string;
  titles: string[];
}

const THEMES: Record<Theme, ThemeText> = {
  cages: { cage: 'cage', titles: ['KenKen', 'Calculation cages', 'Number cages'] },
  garden: { cage: 'plot', titles: ['Garden plots', 'Seed beds', 'The allotment'] },
  floorplan: { cage: 'room', titles: ['Floor plan', 'House of numbers', 'Rooms and sums'] },
};

/** Per tier: grid size, cage-size weights (1..4 cells), the most one-cell cages allowed and the fewest deduction rounds. */
const TIER: Record<Difficulty, { n: 3 | 4 | 5 | 6; sizes: number[]; maxSingles: number; minWaves: number }> = {
  1: { n: 3, sizes: [0.15, 0.55, 0.3, 0], maxSingles: 2, minWaves: 2 },
  2: { n: 4, sizes: [0.1, 0.5, 0.3, 0.1], maxSingles: 2, minWaves: 3 },
  3: { n: 5, sizes: [0.06, 0.46, 0.36, 0.12], maxSingles: 1, minWaves: 4 },
  4: { n: 6, sizes: [0.05, 0.42, 0.38, 0.15], maxSingles: 1, minWaves: 5 },
};

const RANK: Record<KenTech, number> = { single: 0, naked: 0, hidden: 1, cage: 1, must: 2, pair: 2, probe: 3 };
const NAMES: Record<KenTech, string> = { single: 'one-cell cages', naked: 'naked singles', hidden: 'hidden singles', cage: 'cage combinations', must: 'numbers a cage must hold', pair: 'pairs', probe: 'what-if checks' };

function hardest(used: Set<KenTech>): KenTech {
  for (const t of ['probe', 'pair', 'must'] as KenTech[]) if (used.has(t)) return t;
  return 'cage';
}

function chooseOps(rng: Rng, groups: number[][], solution: number[], tier: Difficulty, hidden: boolean): KenCage[] {
  return groups.map((cells) => {
    const v = cells.map((i) => solution[i]);
    if (cells.length === 1) return { cells, target: v[0], op: '=' as KenOp };
    let op: KenOp;
    if (cells.length === 2) {
      const hi = Math.max(...v);
      const lo = Math.min(...v);
      // ÷ is offered twice when it divides: it is the most telling clue
      const choices: KenOp[] = tier === 1 ? ['+', '-'] : ['+', '-', '×', ...(hi % lo === 0 ? (['÷', '÷'] as KenOp[]) : [])];
      op = rng.pick(choices);
    } else op = tier === 1 ? '+' : rng.pick<KenOp>(['+', '×']);
    const target = op === '+' ? v.reduce((a, b) => a + b, 0) : op === '×' ? v.reduce((a, b) => a * b, 1) : op === '-' ? Math.abs(v[0] - v[1]) : Math.max(...v) / Math.min(...v);
    return { cells, target, op: hidden ? '?' : op };
  });
}

interface Built {
  n: number;
  cages: KenCage[];
  solution: number[];
  hidden: boolean;
}

/** One attempt at a grid for this tier, or null. */
export function attemptKen(rng: Rng, tier: Difficulty, hidden: boolean): Built | null {
  const { n, sizes, maxSingles, minWaves } = TIER[tier];
  const solution = randomLatin(n, rng);
  const groups = randomCages(n, rng, sizes);
  if (groups.filter((g) => g.length === 1).length > maxSingles) return null;
  const cages = chooseOps(rng, groups, solution, tier, hidden);
  if (tier >= 2 && !hidden && !cages.some((c) => c.op === '×' || c.op === '÷')) return null;
  if (countKenSolutions(n, cages) !== 1) return null;
  const logic = kenLogicSolve(n, cages, new Set(KEN_TIER_TECHS[tier]));
  if (!logic.solved || logic.grid.some((v, i) => v !== solution[i]) || logic.waves < minWaves) return null;
  return { n, cages, solution, hidden };
}

interface KenHidden {
  n: number;
  theme: Theme;
  cages: KenCage[];
  solution: number[];
  [k: string]: unknown;
}

const PROMPTS: ((n: number, cage: string) => string)[] = [
  (n, cage) => `Fill the ${n}×${n} grid with the numbers 1 to ${n}, once in every row and column, so that each outlined ${cage} makes its target.`,
  (n, cage) => `Every row and column holds 1 to ${n} once. Make the numbers in each ${cage} reach the target shown in its corner.`,
  (n, cage) => `Complete the ${n}×${n} grid: no number repeats in a row or column, and every ${cage} works out to its target.`,
];

export const wingKenken: GeneratorDef = {
  id: 'wing.kenken',
  category: 'grids',
  version: 1,
  family: 'KenKen',
  description: 'Latin squares split into arithmetic cages — 3×3 with + and − up to 6×6 with hidden operations.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    // hidden operations at tier 4, chosen once per puzzle so the share stays a third
    const hidden = difficulty === 4 && rng.chance(1 / 3);
    let built: Built | null = null;
    for (let t = 0; t < 60 && !built; t++) built = attemptKen(rng, difficulty, hidden);
    if (!built) reject('no grid of this difficulty');
    const { n, cages, solution } = built;
    const w = wording(rng);
    const theme = variant(w, ['cages', 'garden', 'floorplan'] as Theme[]);
    const T = THEMES[theme];
    const told: KenLogicResult = kenLogicSolve(n, cages, new Set(KEN_TIER_TECHS[difficulty]));
    const top = hardest(told.used);
    const symbols = Array.from({ length: n }, (_, k) => String(k + 1));
    const labelled = cages.map((c) => ({ cells: c.cells, label: cageLabel(c) }));
    const interaction: GridEntryInteraction = {
      type: 'grid-entry',
      rows: n,
      cols: n,
      symbols,
      keys: symbols,
      symbolNames: symbols,
      givens: new Array(n * n).fill(null),
      cages: labelled,
      // KenKen draws cage borders as thick lines (like sudoku boxes), with only the labels on top
      boxes: (() => {
        const owner = new Array<number>(n * n).fill(0);
        cages.forEach((c, k) => c.cells.forEach((i) => (owner[i] = k)));
        return owner;
      })(),
      cageLines: 'none',
      // for the optional conflict highlighter only
      unique: [...Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => r * n + c)), ...Array.from({ length: n }, (_, c) => Array.from({ length: n }, (_, r) => r * n + c))],
      cageRule: 'arith',
    };
    const opsUsed = new Set(cages.filter((c) => c.cells.length > 1).map((c) => c.op));
    const rules = [
      `Every row and every column holds each number from 1 to ${n} exactly once.`,
      built.hidden
        ? `Each outlined ${T.cage} shows only a target: its numbers must reach it with one of +, −, × or ÷ — you work out which (− and ÷ only for two cells).`
        : `Each outlined ${T.cage} shows a target and an operation: its numbers must reach the target with that operation (for − and ÷, take the larger number first).`,
      `A ${T.cage} may repeat a number if the repeats are in different rows and columns; a one-cell ${T.cage} simply shows its number.`,
    ];
    const singles = cages.filter((c) => c.cells.length === 1).length;
    const keyUses = told.steps.filter((s) => s.tech === top).length;
    // Reasoning shape: which operations are in play, the key technique and how often it is needed,
    // and whether the grid gives a free start (one-cell cages).
    const opsShape = built.hidden ? 'hidden' : [...opsUsed].sort().join('');
    const largest = Math.max(...cages.map((c) => c.cells.length));
    const shape = `${opsShape}|${top}|${keyUses <= 3 ? 'few' : keyUses <= 8 ? 'several' : 'many'}|${singles ? 'free-start' : 'no-free-start'}|largest-${largest}`;
    const firstCage = told.steps.find((s) => s.tech === 'cage');
    const firstCageObj = firstCage ? cages.find((c) => firstCage.text.toLowerCase().startsWith(cageName(c, n).toLowerCase())) : undefined;
    const keyStep = told.steps.find((s) => s.tech === top) ?? told.steps[0];
    const techHint: Record<KenTech, string> = {
      single: '',
      naked: '',
      hidden: '',
      cage: built.hidden
        ? 'With the operations hidden, ask what each target could be as a sum, difference, product or quotient — small two-cell cages narrow fastest.'
        : `Start with the ${T.cage}s that allow the fewest combinations: one-cell ${T.cage}s, ÷ and − pairs, and large products.`,
      must: `If every option for a ${T.cage} puts the same number somewhere in one row (or column), no other cell of that line can have it.`,
      pair: 'Two cells of a line that can only hold the same two numbers claim them: rule those numbers out of the rest of the line.',
      probe: `When nothing else moves, try a number in a tight cell and follow it: if a ${T.cage} can no longer reach its target, that number is wrong there.`,
    };
    const need: Record<KenTech, string> = {
      single: 'cage combinations and singles',
      naked: 'cage combinations and singles',
      hidden: 'cage combinations and singles',
      cage: 'cage combinations and singles',
      must: `the rule that a number every option of a ${T.cage} needs leaves the rest of its line`,
      pair: 'a pair of cells that share two numbers',
      probe: 'a what-if check that ends in a contradiction',
    };
    const tidy = (t: string) => t.replace(/ cage /g, ` ${T.cage} `).replace(/^The cage /, `The ${T.cage} `).replace(/one-cell cage/g, `one-cell ${T.cage}`);
    const names = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [k, v.replace(/cage/g, T.cage)]));
    const steps = narrateSteps(
      told.steps.map((s) => ({ ...s, text: tidy(s.text) })),
      { top, rank: RANK, names, isSingle: (t) => t === 'naked' || t === 'hidden' },
    );
    return {
      title: variant(w, T.titles),
      prompt: variant(w, PROMPTS)(n, T.cage),
      display: { blocks: [{ type: 'list', title: 'Rules', items: rules }] },
      interaction,
      answer: { type: 'grid-entry', solution: solution.map(String) },
      hints: [
        techHint[top],
        firstCageObj ? `A good first ${T.cage}: ${tidy(cageName(firstCageObj, n))}.` : `Begin with the one-cell ${T.cage}s, then their neighbours.`,
        `Key step: ${tidy(keyStep.text)}`,
      ],
      explanation: {
        answer: 'The completed grid is shown below.',
        answerVisual: gridEntryVisual(interaction, solution.map(String)),
        rule: `${rules.join(' ')} This grid needs ${need[top]}.`,
        steps: ['Cells are named R(row)C(column): R2C3 is row 2, column 3.', ...steps],
        alternatives: [],
        skills: ['deduction', 'numerical reasoning', 'constraint satisfaction'] as Skill[],
      },
      metrics: { rules: told.used.size + 1, steps: told.steps.length },
      fingerprint: {
        structure: `kenken|${n}|${shape}`,
        features: [`size:${n}`, ...(built.hidden ? ['hidden-ops'] : [...opsUsed].map((o) => `op:${o}`)), `cages:${cages.length}`, ...[...told.used].map((t) => `tech:${t}`)],
        detail: cages.map((c) => `${c.cells.join('.')}${cageLabel(c)}`).join('/'),
      },
      hidden: { n, theme, cages, solution } satisfies KenHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as KenHidden;
    const sols = kenBruteForce(h.n, h.cages, 2);
    if (sols.length !== 1) return [`independent solver found ${sols.length} solutions`];
    if (sols[0].some((v, i) => v !== h.solution[i])) return ['independent solution differs'];
    if (p.interaction.type !== 'grid-entry' || p.answer.type !== 'grid-entry') return ['wrong interaction'];
    const it = p.interaction;
    if (p.answer.solution.some((s, i) => s !== String(h.solution[i]))) return ['answer does not match the solution'];
    const shown = it.cages ?? [];
    if (shown.length !== h.cages.length || shown.some((c, k) => c.label !== cageLabel(h.cages[k]) || c.cells.join() !== h.cages[k].cells.join())) return ['cages shown differ from the puzzle'];
    return [];
  },
};
