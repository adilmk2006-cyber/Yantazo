/**
 * W1 — Mini sudoku (Curiosity Wing, Grid Classics).
 *
 * 4×4 (2×2 boxes) at tier 1 and 6×6 (3×2 boxes) at tiers 2–4, in four
 * variants: classic, diagonal (both long diagonals distinct), parity (shaded
 * cells must be even) and killer-lite (cage sums, tier 4 only).
 *
 * Generation: a random full grid, then givens are removed one at a time while
 * the solution stays unique AND the tier's technique set can still solve it.
 * Grading is by technique: tier 1 naked singles; tier 2 needs hidden singles;
 * tier 3 needs a pointing pair, box–line reduction or naked pair; tier 4 needs
 * a cage or parity deduction. Each tier must NOT be solvable with the tier
 * below. The verifier re-solves with an independent brute force.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, GridEntryInteraction, Puzzle, ShapeKind, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Cage, LogicResult, LogicStep, SudokuSpec, Tech } from '../../grids/sudoku';
import { cellName, countSolutions, logicSolve, randomSolution, specFor, TIER_TECHS, unitsFor } from '../../grids/sudoku';
import { bruteForceSolutions } from '../../grids/sudokuCheck';
import { gridEntryVisual } from '../../grids/entry';

type Variant = 'classic' | 'diagonal' | 'parity' | 'killer';
type Theme = 'digits' | 'letters' | 'gems';

const GEMS: ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'star', 'hexagon'];

interface Symbols {
  theme: Theme;
  symbols: string[];
  keys: string[];
  names: string[];
  glyphs?: Record<string, ShapeKind>;
}

function symbolsFor(theme: Theme, n: number): Symbols {
  const idx = Array.from({ length: n }, (_, i) => i);
  if (theme === 'letters') {
    const s = idx.map((i) => String.fromCharCode(65 + i));
    return { theme, symbols: s, keys: s.map((x) => x.toLowerCase()), names: s };
  }
  if (theme === 'gems') {
    const shapes = GEMS.slice(0, n);
    return { theme, symbols: shapes, keys: idx.map((i) => String(i + 1)), names: shapes, glyphs: Object.fromEntries(shapes.map((g) => [g, g])) };
  }
  const s = idx.map((i) => String(i + 1));
  return { theme, symbols: s, keys: s, names: s };
}

const TITLES: Record<Variant, string[]> = {
  classic: ['Mini sudoku', 'Fill the grid', 'Number place'],
  diagonal: ['Diagonal sudoku', 'Sudoku X', 'Cross-checked grid'],
  parity: ['Even-cell sudoku', 'Odd and even', 'Shaded sudoku'],
  killer: ['Killer-lite sudoku', 'Cage sums', 'Sum sudoku'],
};

const RULE_TEXT: Record<Variant, string[]> = {
  classic: [],
  diagonal: ['Both long diagonals also hold every symbol exactly once.'],
  parity: ['Shaded cells must hold even numbers.'],
  killer: ['The numbers in each dashed cage add up to its total, and no number repeats inside a cage.'],
};

const PROMPTS: ((what: string, n: number) => string)[] = [
  (what, n) => `Fill the ${n}×${n} grid so that every row, every column and every outlined box contains ${what} exactly once.`,
  (what) => `Place ${what} so that no symbol repeats in any row, column or outlined box.`,
  (what, n) => `Complete the grid: each of the ${n} rows, ${n} columns and ${n} boxes must hold ${what}, once each.`,
];

/**
 * The technique that made this grid its tier. Parity is a rule that applies
 * from the start, so it only counts as the key technique at tier 4, where the
 * grid cannot be finished without it.
 */
function hardest(used: Set<Tech>, tier: Difficulty): Tech | 'singles' {
  if (used.has('cage')) return 'cage';
  if (tier === 4 && used.has('parity')) return 'parity';
  if (used.has('pair')) return 'pair';
  if (used.has('pointing')) return 'pointing';
  if (used.has('hidden')) return 'hidden';
  return 'singles';
}

const RANK: Record<Tech, number> = { naked: 0, hidden: 1, pointing: 2, pair: 2, parity: 3, cage: 3 };
const isSingle = (t: Tech) => t === 'naked' || t === 'hidden';

const NAMES: Record<Tech, string> = { naked: 'naked singles', hidden: 'hidden singles', pointing: 'pointing pairs', pair: 'naked pairs', parity: 'the even-cell rule', cage: 'cage sums' };
const listing = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const MAX_LINES = 11;

/**
 * The narrated solution: at least the first six steps, and every step up to
 * the last one that is not a single — so "the remaining cells follow by
 * singles" is always true. Routine singles below the puzzle's key technique
 * are summarised between key steps; a chain that is still too long keeps its
 * first nine lines and names (and counts) the deductions that follow.
 */
export function narrate(steps: LogicStep[], top: Tech | 'singles'): string[] {
  const lastHard = steps.reduce((k, s, i) => (isSingle(s.tech) ? k : i), -1);
  const firstTop = top === 'singles' ? -1 : steps.findIndex((s) => s.tech === top);
  const need = Math.min(steps.length, Math.max(6, lastHard + 1, firstTop + 1));
  const topRank = top === 'singles' ? 0 : RANK[top];
  const placed = (list: LogicStep[]) => list.reduce((k, s) => k + s.placed.length, 0);
  const follow = (k: number) => `cell${k === 1 ? '' : 's'} follow${k === 1 ? 's' : ''} by singles.`;
  // entries cover steps [from, to)
  const entries: { text: string; to: number }[] = [];
  let runFrom = -1;
  const flush = (to: number) => {
    if (runFrom >= 0) entries.push({ text: `Then ${placed(steps.slice(runFrom, to))} more ${follow(placed(steps.slice(runFrom, to)))}`, to });
    runFrom = -1;
  };
  steps.slice(0, need).forEach((s, i) => {
    if (need > 10 && i >= 3 && isSingle(s.tech) && RANK[s.tech] < Math.max(1, topRank)) {
      if (runFrom < 0) runFrom = i;
      return;
    }
    flush(i);
    entries.push({ text: s.text, to: i + 1 });
  });
  flush(need);
  if (entries.length > MAX_LINES) {
    const kept = entries.slice(0, 9);
    const after = steps.slice(kept[kept.length - 1].to);
    const hard = after.filter((s) => !isSingle(s.tech));
    const kinds = [...new Set(hard.map((s) => NAMES[s.tech]))];
    const tail = hard.length
      ? `After that, ${hard.length} more deduction${hard.length === 1 ? '' : 's'} (${listing(kinds)}), with singles in between, fill the remaining ${placed(after)} cells.`
      : `The remaining ${placed(after)} ${follow(placed(after))}`;
    return [...kept.map((e) => e.text), tail];
  }
  const rest = placed(steps.slice(need));
  return [...entries.map((e) => e.text), ...(rest ? [`The remaining ${rest} ${follow(rest)}`] : [])];
}

/** Killer-lite cages: connected groups of 2–3 cells with distinct digits. */
function makeCages(rng: Rng, solution: number[], n: number): Cage[] {
  const taken = new Set<number>();
  const cages: Cage[] = [];
  const target = Math.round(n * n * 0.45);
  let covered = 0;
  for (const start of rng.shuffle(Array.from({ length: n * n }, (_, i) => i))) {
    if (covered >= target) break;
    if (taken.has(start)) continue;
    const size = rng.chance(0.55) ? 2 : 3;
    const cells = [start];
    for (let t = 0; t < 12 && cells.length < size; t++) {
      const from = rng.pick(cells);
      const r = Math.floor(from / n);
      const c = from % n;
      const next = rng.pick([
        [r + 1, c],
        [r - 1, c],
        [r, c + 1],
        [r, c - 1],
      ]);
      if (next[0] < 0 || next[1] < 0 || next[0] >= n || next[1] >= n) continue;
      const j = next[0] * n + next[1];
      if (taken.has(j) || cells.includes(j) || cells.some((k) => solution[k] === solution[j])) continue;
      cells.push(j);
    }
    if (cells.length < 2) continue;
    cells.forEach((k) => taken.add(k));
    covered += cells.length;
    cages.push({ cells: cells.sort((a, b) => a - b), sum: cells.reduce((s, k) => s + solution[k], 0) });
  }
  return cages;
}

interface SudokuHidden {
  n: 4 | 6;
  variant: Variant;
  theme: Theme;
  diagonal: boolean;
  even: number[];
  cages: Cage[];
  givens: number[];
  solution: number[];
  [k: string]: unknown;
}

interface Built {
  spec: SudokuSpec;
  variant: Variant;
  givens: number[];
  solution: number[];
  logic: LogicResult;
}

function techSet(tier: Difficulty, variant: Variant, withVariant: boolean): Set<Tech> {
  const s = new Set<Tech>(TIER_TECHS[tier]);
  if (withVariant && variant === 'parity') s.add('parity');
  if (withVariant && variant === 'killer') s.add('cage');
  return s;
}

/** One attempt: a grid whose difficulty matches the tier exactly, or null. */
/**
 * Which variants each tier deals (picked once per puzzle, so they appear in
 * equal shares) and how many attempts each may take — budgets follow the
 * measured success rate per attempt (docs/PROGRESS.md, W1). Classic grids are
 * left out of tier 3: a classic 6×6 almost never needs a pair technique
 * (0 of 150 attempts; 2 of 300 minimal unique grids).
 */
const PLAN: Record<Difficulty, { variants: Variant[]; tries: Partial<Record<Variant, number>>; fallback: Variant }> = {
  1: { variants: ['classic', 'diagonal', 'parity'], tries: {}, fallback: 'classic' },
  2: { variants: ['classic', 'diagonal', 'parity'], tries: { classic: 12, diagonal: 6, parity: 12 }, fallback: 'diagonal' },
  3: { variants: ['diagonal', 'parity'], tries: { diagonal: 16, parity: 60 }, fallback: 'diagonal' },
  4: { variants: ['killer', 'parity'], tries: {}, fallback: 'parity' },
};

export function attempt(rng: Rng, tier: Difficulty, variant: Variant): Built | null {
  // 4×4 only at tier 1: every uniquely solvable classic 4×4 falls to naked
  // singles (checked exhaustively, see docs/PROGRESS.md), so a 4×4 can never
  // need the tier-2 technique.
  const n: 4 | 6 = tier === 1 ? 4 : 6;
  // at tier 4 the cage or parity rule can also sit on a diagonal grid
  const base = specFor(n, { diagonal: variant === 'diagonal' || (tier === 4 && rng.chance(0.35)) });
  const solution = randomSolution(base, rng);
  const even = variant === 'parity' ? rng.sample(solution.map((v, i) => (v % 2 === 0 ? i : -1)).filter((i) => i >= 0), Math.round(((n * n) / 2) * (0.5 + rng.next() * 0.25))) : [];
  const cages = variant === 'killer' ? makeCages(rng, solution, n) : [];
  const spec: SudokuSpec = { ...base, even: even.sort((a, b) => a - b), cages };
  const allowed = techSet(tier, variant, true);
  let givens = solution.slice();
  for (const i of rng.shuffle(Array.from({ length: n * n }, (_, k) => k))) {
    const trial = givens.slice();
    trial[i] = 0;
    if (countSolutions(spec, trial) !== 1) continue;
    if (!logicSolve(spec, trial, allowed).solved) continue;
    givens = trial;
  }
  // the tier must need its top technique: the tier below cannot finish it
  if (tier >= 2) {
    const lower = tier === 4 ? techSet(3, variant, false) : techSet((tier - 1) as Difficulty, variant, true);
    const lowerSpec = tier === 4 ? { ...spec, even: [], cages: [] } : spec;
    if (logicSolve(lowerSpec, givens, lower).solved) return null;
  }
  const logic = logicSolve(spec, givens, allowed);
  if (!logic.solved || logic.grid.some((v, i) => v !== solution[i])) return null;
  return { spec, variant, givens, solution, logic };
}

export const wingSudoku: GeneratorDef = {
  id: 'wing.sudoku',
  category: 'grids',
  version: 1,
  family: 'Mini sudoku',
  description: 'Small sudokus — classic, diagonal, even-cell and cage-sum variants — graded by the techniques they need.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    let built: Built | null = null;
    const plan = PLAN[difficulty];
    const chosen = rng.pick(plan.variants);
    for (let t = 0; t < (plan.tries[chosen] ?? 4) && !built; t++) built = attempt(rng, difficulty, chosen);
    // rare variants fall back to the tier's most productive one
    for (let t = 0; t < 16 && !built && chosen !== plan.fallback; t++) built = attempt(rng, difficulty, plan.fallback);
    if (!built) reject('no grid of exactly this difficulty');
    const { spec, variant: v, givens, solution, logic } = built;
    const { n } = spec;
    const w = wording(rng);
    const theme: Theme = v === 'parity' || v === 'killer' ? 'digits' : variant(w, ['digits', 'letters', 'gems'] as Theme[]);
    const sym = symbolsFor(theme, n);
    const name = (d: number) => sym.names[d - 1];
    // re-narrate with the player's symbols
    const allowed = new Set(logic.used);
    const told = logicSolve(spec, givens, allowed, name);
    const units = unitsFor(spec, false);
    const what = theme === 'digits' ? `the numbers 1 to ${n}` : theme === 'letters' ? `the letters A to ${sym.symbols[n - 1]}` : `each of the ${n} shapes`;
    const marks: GridEntryInteraction['marks'] = [];
    if (spec.even.length) marks.push({ cells: spec.even, style: 'even' });
    if (spec.diagonal) marks.push({ cells: Array.from({ length: n }, (_, i) => i * n + i).concat(Array.from({ length: n }, (_, i) => i * n + (n - 1 - i))), style: 'diagonal' });
    const cages = spec.cages.map((c) => ({ cells: c.cells, label: String(c.sum) }));
    const interaction: GridEntryInteraction = {
      type: 'grid-entry',
      rows: n,
      cols: n,
      symbols: sym.symbols,
      keys: sym.keys,
      symbolNames: sym.names,
      givens: givens.map((d) => (d ? sym.symbols[d - 1] : null)),
      boxes: units.boxOf,
      ...(cages.length ? { cages } : {}),
      ...(marks.length ? { marks } : {}),
      ...(sym.glyphs ? { glyphs: sym.glyphs } : {}),
      // for the optional conflict highlighter only
      unique: [...units.full.map((u) => u.cells), ...spec.cages.map((c) => c.cells)],
      ...(cages.length ? { sumCages: true } : {}),
    };
    const solved = gridEntryVisual(interaction, solution.map((d) => sym.symbols[d - 1]));
    const top = hardest(told.used, difficulty);
    // Reasoning shape: how long the chain of singles is (tier 1), or how often the key technique is needed.
    const keyUses = told.steps.filter((s) => s.tech === top).length;
    const plain = hardest(new Set([...told.used].filter((t) => t !== 'cage' && t !== 'parity')), difficulty);
    const shape =
      difficulty === 4 ? `with-${plain}` : top === 'singles' ? (told.waves <= 3 ? 'short' : 'long') : keyUses <= 1 ? 'once' : keyUses <= 3 ? 'few' : 'many';
    const label = spec.diagonal && v !== 'diagonal' ? `${v}+diagonal` : v;
    const rules = [`Every row, column and outlined box holds ${what} exactly once.`, ...RULE_TEXT[v], ...(spec.diagonal && v !== 'diagonal' ? RULE_TEXT.diagonal : [])];
    if (theme === 'gems') rules.push(`Type ${sym.keys.map((k, i) => `${k} for the ${sym.names[i]}`).join(', ')}, or use the buttons.`);
    const hardStep = (top !== 'singles' && told.steps.find((s) => s.tech === top)) || told.steps.find((s) => s.tech !== 'naked') || told.steps[0];
    const first = told.steps[0];
    const techHint: Record<string, string> = {
      singles: 'Look for a cell whose row, column and box already contain every symbol but one.',
      hidden: 'Pick one symbol and one row, column or box: if the symbol fits in only one of its cells, it must go there.',
      pointing: 'When every place for a symbol inside a box lies on one line, that line cannot hold the symbol anywhere else.',
      pair: 'Two cells in the same line or box that can only hold the same two symbols claim both of them: rule those symbols out elsewhere.',
      parity: 'Shaded cells can only take even numbers — that halves their options before you start.',
      cage: 'List the ways each small cage can reach its total with different numbers; few cages allow more than one or two.',
    };
    return {
      title: variant(w, TITLES[v]),
      prompt: variant(w, PROMPTS)(what, n),
      display: { blocks: [{ type: 'list', title: 'Rules', items: rules }] },
      interaction,
      answer: { type: 'grid-entry', solution: solution.map((d) => sym.symbols[d - 1]) },
      hints: [
        techHint[top],
        first.placed.length ? `A good first cell is ${cellName(first.placed[0], n)} (row ${Math.floor(first.placed[0] / n) + 1}, column ${(first.placed[0] % n) + 1}).` : 'Start with the shaded or caged cells: their rules narrow the options at once.',
        `Key step: ${hardStep.text}`,
      ],
      explanation: {
        answer: 'The completed grid is shown below.',
        answerVisual: solved,
        rule: `${rules.slice(0, theme === 'gems' ? -1 : undefined).join(' ')} This grid needs ${top === 'singles' ? 'only naked singles' : top === 'hidden' ? 'hidden singles' : top === 'pointing' ? 'a pointing pair or box–line reduction' : top === 'pair' ? 'a naked pair' : top === 'parity' ? 'the even-cell rule' : 'cage sums'}.`,
        steps: [`Cells are named R(row)C(column): R2C3 is row 2, column 3.`, ...narrate(told.steps, top)],
        alternatives: [],
        skills: (v === 'killer' ? ['deduction', 'constraint satisfaction', 'numerical reasoning'] : ['deduction', 'constraint satisfaction']) as Skill[],
      },
      metrics: { rules: told.used.size + 1, steps: told.steps.length },
      fingerprint: {
        structure: `sudoku|${n}|${label}|${top}|${shape}`,
        features: [`variant:${v}`, `size:${n}`, ...(spec.diagonal ? ['rule:diagonal'] : []), ...[...told.used].map((t) => `tech:${t}`)],
        detail: `${givens.join('')}|${spec.even.join('.')}|${spec.cages.map((c) => `${c.cells.join('.')}=${c.sum}`).join('/')}`,
      },
      hidden: { n, variant: v, theme, diagonal: spec.diagonal, even: spec.even, cages: spec.cages, givens, solution } satisfies SudokuHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as SudokuHidden;
    const sols = bruteForceSolutions({ n: h.n, boxW: h.n === 4 ? 2 : 3, boxH: 2, diagonal: h.diagonal, even: h.even, cages: h.cages }, h.givens, 2);
    if (sols.length !== 1) return [`independent solver found ${sols.length} solutions`];
    if (sols[0].some((v, i) => v !== h.solution[i])) return ['independent solution differs'];
    if (p.interaction.type !== 'grid-entry' || p.answer.type !== 'grid-entry') return ['wrong interaction'];
    const it = p.interaction;
    if (p.answer.solution.some((s, i) => s !== it.symbols[h.solution[i] - 1])) return ['answer does not match the solution'];
    if (it.givens.some((g, i) => (g === null) !== (h.givens[i] === 0))) return ['givens do not match'];
    return [];
  },
};
