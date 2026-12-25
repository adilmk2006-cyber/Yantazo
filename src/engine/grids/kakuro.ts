/**
 * W9 — Kakuro: a crossword of digits. White cells hold 1–9; every run of
 * white cells (across or down) adds up to the total in the black clue cell
 * before it, and no run repeats a digit.
 *
 * Layout: the top row and the left column are black (they hold clues), and
 * every white run is at least two cells long. The solver works from the
 * run-combination table ("17 in two cells is 8 + 9"), crossing runs,
 * hidden singles and, at the top tier, what-if checks; the counter adds
 * branching. An independent brute force lives in kakuroCheck.ts.
 */
import type { Rng } from '../rng';
import { withArticle } from '../util';

export interface KakuroLayout {
  rows: number;
  cols: number;
  white: boolean[];
}

export interface KakuroRun {
  dir: 'across' | 'down';
  /** The black cell holding the clue. */
  clue: number;
  cells: number[];
  sum: number;
}

export type KakuroTech = 'naked' | 'combo' | 'hidden' | 'cross' | 'probe';

export interface KakuroStep {
  tech: KakuroTech;
  text: string;
  placed: number[];
}

// ---------- the combination table ----------

const bit = (d: number) => 1 << d;
const digitsOf = (m: number) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => m & bit(d));
const pop = (m: number) => digitsOf(m).length;

const TABLE: number[][][] = (() => {
  const t: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
  for (let m = 0; m < 1 << 10; m++) {
    if (m & 1) continue; // bit 0 unused
    const ds = digitsOf(m);
    if (ds.length < 1) continue;
    t[ds.length][ds.reduce((a, b) => a + b, 0)].push(m);
  }
  return t;
})();

/** Digit sets (as masks) of `len` distinct digits 1–9 adding up to `sum`. */
export function combosFor(len: number, sum: number): number[] {
  return len >= 1 && len <= 9 && sum >= 0 && sum <= 45 ? TABLE[len][sum] : [];
}

export function comboText(mask: number): string {
  return digitsOf(mask).join(' + ');
}

// ---------- layouts and runs ----------

export function kCell(i: number, cols: number): string {
  return `R${Math.floor(i / cols) + 1}C${(i % cols) + 1}`;
}

/** Runs of the layout (sums 0 until filled). */
export function runsOf(L: KakuroLayout): KakuroRun[] {
  const runs: KakuroRun[] = [];
  const { rows, cols, white } = L;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (white[i]) continue;
      // across run to the right
      const across: number[] = [];
      for (let k = c + 1; k < cols && white[r * cols + k]; k++) across.push(r * cols + k);
      if (across.length) runs.push({ dir: 'across', clue: i, cells: across, sum: 0 });
      const down: number[] = [];
      for (let k = r + 1; k < rows && white[k * cols + c]; k++) down.push(k * cols + c);
      if (down.length) runs.push({ dir: 'down', clue: i, cells: down, sum: 0 });
    }
  return runs;
}

/** Top row and left column black, every white run 2–`maxRun` long, white cells connected. */
export function layoutOK(L: KakuroLayout, maxRun = 9): boolean {
  const { rows, cols, white } = L;
  for (let c = 0; c < cols; c++) if (white[c]) return false;
  for (let r = 0; r < rows; r++) if (white[r * cols]) return false;
  const runs = runsOf(L);
  if (runs.some((x) => x.cells.length < 2 || x.cells.length > maxRun)) return false;
  const whites = white.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
  if (whites.length < 4) return false;
  const seen = new Set([whites[0]]);
  const stack = [whites[0]];
  while (stack.length) {
    const v = stack.pop()!;
    const r = Math.floor(v / cols);
    const c = v % cols;
    for (const [rr, cc] of [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]) {
      const j = rr * cols + cc;
      if (rr >= 0 && cc >= 0 && rr < rows && cc < cols && white[j] && !seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.size === whites.length;
}

/**
 * A random layout, symmetric under a half turn: start with the whole
 * interior white and add black cells (in mirrored pairs) one at a time,
 * keeping only those that leave every run at least two cells long and the
 * white cells in one piece, until the longest run is at most `maxRun` and
 * about `black` of the interior is black.
 */
export function randomLayout(rng: Rng, rows: number, cols: number, black: number, maxRun: number): KakuroLayout | null {
  const white = new Array<boolean>(rows * cols).fill(false);
  for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++) white[r * cols + c] = true;
  const L = { rows, cols, white };
  const interior = (rows - 1) * (cols - 1);
  const mirrorOf = (i: number) => (rows - Math.floor(i / cols)) * cols + (cols - (i % cols));
  const longest = () => Math.max(...runsOf(L).map((x) => x.cells.length));
  const valid = () => layoutOK(L, 9);
  const order = rng.shuffle(white.map((w, i) => (w ? i : -1)).filter((i) => i >= 0));
  for (let pass = 0; pass < 3; pass++)
    for (const i of order) {
      const blacks = interior - L.white.filter(Boolean).length;
      if (blacks >= black * interior && longest() <= maxRun) return L;
      if (!white[i]) continue;
      const j = mirrorOf(i);
      // prefer cells on runs that are still too long once the density target is met
      if (blacks >= black * interior) {
        const onLong = runsOf(L).some((x) => x.cells.length > maxRun && (x.cells.includes(i) || x.cells.includes(j)));
        if (!onLong) continue;
      }
      white[i] = false;
      white[j] = false;
      if (!valid()) {
        white[i] = true;
        white[j] = true;
      }
    }
  return layoutOK(L, maxRun) ? L : null;
}

/** Fill the white cells with digits so that no run repeats one (random backtracking). */
export function fillDigits(rng: Rng, L: KakuroLayout): number[] | null {
  const runs = runsOf(L);
  const runsAt = new Map<number, KakuroRun[]>();
  for (const r of runs) for (const c of r.cells) runsAt.set(c, [...(runsAt.get(c) ?? []), r]);
  const cells = L.white.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
  const grid = new Array<number>(L.rows * L.cols).fill(0);
  let budget = 20000;
  const go = (k: number): boolean => {
    if (--budget < 0) return false;
    if (k === cells.length) return true;
    const i = cells[k];
    let used = 0;
    for (const r of runsAt.get(i)!) for (const c of r.cells) used |= bit(grid[c]);
    for (const d of rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      if (used & bit(d)) continue;
      grid[i] = d;
      if (go(k + 1)) return true;
      grid[i] = 0;
    }
    return false;
  };
  return go(0) ? grid : null;
}

export function withSums(L: KakuroLayout, grid: readonly number[]): KakuroRun[] {
  return runsOf(L).map((r) => ({ ...r, sum: r.cells.reduce((s, c) => s + grid[c], 0) }));
}

// ---------- the solver ----------

class Contradiction extends Error {}

interface Ctx {
  L: KakuroLayout;
  runs: KakuroRun[];
  runsAt: Map<number, number[]>;
  cand: number[];
  val: number[];
  combos: number[][];
  allowed: ReadonlySet<KakuroTech>;
  steps: KakuroStep[];
  used: Set<KakuroTech>;
  narrate: boolean;
}

function runName(ctx: Ctx, k: number): string {
  const r = ctx.runs[k];
  return `${r.dir} ${r.sum} (${r.cells.length} cells from ${kCell(r.cells[0], ctx.L.cols)})`;
}

function makeCtx(L: KakuroLayout, runs: KakuroRun[], allowed: ReadonlySet<KakuroTech>, narrate: boolean): Ctx {
  const runsAt = new Map<number, number[]>();
  runs.forEach((r, k) => r.cells.forEach((c) => runsAt.set(c, [...(runsAt.get(c) ?? []), k])));
  return {
    L,
    runs,
    runsAt,
    cand: L.white.map((w) => (w ? 0b1111111110 : 0)),
    val: new Array(L.rows * L.cols).fill(0),
    combos: runs.map((r) => combosFor(r.cells.length, r.sum).slice()),
    allowed,
    steps: [],
    used: new Set(),
    narrate,
  };
}

function place(ctx: Ctx, i: number, d: number) {
  if (!(ctx.cand[i] & bit(d))) throw new Contradiction();
  ctx.val[i] = d;
  ctx.cand[i] = bit(d);
  for (const k of ctx.runsAt.get(i)!)
    for (const c of ctx.runs[k].cells) {
      if (c === i) continue;
      ctx.cand[c] &= ~bit(d);
      if (!ctx.cand[c]) throw new Contradiction();
    }
}

/** Can the digits of `mask` be spread over the run's open cells, one each, within their candidates? */
function fits(ctx: Ctx, k: number, mask: number): boolean {
  const r = ctx.runs[k];
  let need = mask;
  const open: number[] = [];
  for (const c of r.cells) {
    if (ctx.val[c]) {
      if (!(mask & bit(ctx.val[c]))) return false;
      need &= ~bit(ctx.val[c]);
    } else open.push(c);
  }
  if (pop(need) !== open.length) return false;
  // match the needed digits to the open cells
  const ds = digitsOf(need);
  const usedCells = new Array(open.length).fill(false);
  const match = (j: number): boolean => {
    if (j === ds.length) return true;
    for (let t = 0; t < open.length; t++) {
      if (usedCells[t] || !(ctx.cand[open[t]] & bit(ds[j]))) continue;
      usedCells[t] = true;
      if (match(j + 1)) return true;
      usedCells[t] = false;
    }
    return false;
  };
  return match(0);
}

/** Narrowing every run's combinations and its cells' candidates (the "combo" technique). */
function narrowRuns(ctx: Ctx): boolean {
  let changed = false;
  ctx.runs.forEach((r, k) => {
    const before = ctx.combos[k].length;
    ctx.combos[k] = ctx.combos[k].filter((m) => fits(ctx, k, m));
    if (!ctx.combos[k].length) throw new Contradiction();
    if (ctx.combos[k].length !== before) changed = true;
    const union = ctx.combos[k].reduce((a, m) => a | m, 0);
    for (const c of r.cells) {
      if (ctx.val[c]) continue;
      const next = ctx.cand[c] & union;
      if (!next) throw new Contradiction();
      if (next !== ctx.cand[c]) {
        ctx.cand[c] = next;
        changed = true;
      }
    }
  });
  return changed;
}

function why(ctx: Ctx, i: number): string {
  // describe the two runs through cell i by their remaining combinations
  return ctx.runsAt
    .get(i)!
    .map((k) => {
      const cs = ctx.combos[k];
      return cs.length === 1 ? `${runName(ctx, k)} can only be ${comboText(cs[0])}` : cs.length <= 3 ? `${runName(ctx, k)} can be ${cs.map(comboText).join(' or ')}` : `${runName(ctx, k)} has ${cs.length} possible combinations`;
    })
    .join('; ');
}

function step(ctx: Ctx, tech: KakuroTech, text: string, placed: number[]) {
  ctx.used.add(tech);
  if (ctx.narrate) ctx.steps.push({ tech, text, placed });
}

/** One round of deductions; true when something was placed or ruled out. */
function round(ctx: Ctx): boolean {
  const cols = ctx.L.cols;
  if (narrowRuns(ctx)) ctx.used.add('combo');
  // naked singles: one digit left for a cell, given both its runs — every such cell in one pass
  let placedAny = false;
  for (let i = 0; i < ctx.cand.length; i++) {
    if (!ctx.L.white[i] || ctx.val[i] || pop(ctx.cand[i]) !== 1) continue;
    const d = digitsOf(ctx.cand[i])[0];
    const runs = ctx.runsAt.get(i)!;
    // 'naked' when one of its runs is down to a single combination; 'cross' when only the two runs together decide it
    const tech: KakuroTech = runs.some((k) => ctx.combos[k].length === 1) ? 'naked' : 'cross';
    if (!ctx.allowed.has(tech)) continue;
    const text =
      tech === 'cross'
        ? `${kCell(i, cols)} = ${d}: it is the only digit that both runs through it still allow — ${why(ctx, i)}.`
        : `${kCell(i, cols)} = ${d}: ${why(ctx, i)}, and ${d} is all that is left for this cell.`;
    place(ctx, i, d);
    step(ctx, tech, text, [i]);
    placedAny = true;
  }
  if (placedAny) return true;
  // hidden singles: a digit every remaining combination of a run needs, with one cell able to take it
  if (ctx.allowed.has('hidden'))
    for (let k = 0; k < ctx.runs.length; k++) {
      const r = ctx.runs[k];
      const need = ctx.combos[k].reduce((a, m) => a & m, 0b1111111110);
      for (const d of digitsOf(need)) {
        if (r.cells.some((c) => ctx.val[c] === d)) continue;
        const spots = r.cells.filter((c) => !ctx.val[c] && ctx.cand[c] & bit(d));
        if (spots.length !== 1) continue;
        const i = spots[0];
        const text = `${kCell(i, cols)} = ${d}: ${runName(ctx, k)} needs ${withArticle(d)} (${ctx.combos[k].length === 1 ? `it is ${comboText(ctx.combos[k][0])}` : `every way to make it uses one`}), and ${kCell(i, cols)} is the only cell of that run that can take it.`;
        place(ctx, i, d);
        step(ctx, 'hidden', text, [i]);
        return true;
      }
    }
  return false;
}

function settle(ctx: Ctx): void {
  for (let guard = 0; guard < 500; guard++) if (!round(ctx)) return;
}

function snapshot(ctx: Ctx) {
  return { cand: ctx.cand.slice(), val: ctx.val.slice(), combos: ctx.combos.map((c) => c.slice()) };
}
function restore(ctx: Ctx, s: ReturnType<typeof snapshot>) {
  ctx.cand = s.cand;
  ctx.val = s.val;
  ctx.combos = s.combos;
}

/** What-if checks on two-candidate cells: a digit that leads to a contradiction is ruled out. */
function probe(ctx: Ctx): boolean {
  const cols = ctx.L.cols;
  for (let i = 0; i < ctx.cand.length; i++) {
    if (!ctx.L.white[i] || ctx.val[i] || pop(ctx.cand[i]) !== 2) continue;
    for (const d of digitsOf(ctx.cand[i])) {
      const s = snapshot(ctx);
      const quiet = { ...ctx, narrate: false, steps: [] as KakuroStep[], used: new Set<KakuroTech>(), allowed: new Set<KakuroTech>(['naked', 'cross', 'hidden', 'combo']) };
      let broke = false;
      try {
        place(quiet, i, d);
        settle(quiet);
      } catch (e) {
        if (!(e instanceof Contradiction)) throw e;
        broke = true;
      }
      restore(ctx, s);
      if (broke) {
        const other = digitsOf(ctx.cand[i] & ~bit(d))[0];
        const [lo, hi] = [Math.min(d, other), Math.max(d, other)];
        place(ctx, i, other);
        step(ctx, 'probe', `${kCell(i, cols)} = ${other}: it can only be ${lo} or ${hi}, and ${d} would leave some run with no way to reach its total.`, [i]);
        return true;
      }
    }
  }
  return false;
}

export interface KakuroLogicResult {
  solved: boolean;
  grid: number[];
  steps: KakuroStep[];
  used: Set<KakuroTech>;
}

export function kakuroLogicSolve(L: KakuroLayout, runs: KakuroRun[], allowed: ReadonlySet<KakuroTech>): KakuroLogicResult {
  const ctx = makeCtx(L, runs, allowed, true);
  try {
    for (let guard = 0; guard < 400; guard++) {
      settle(ctx);
      if (L.white.every((w, i) => !w || ctx.val[i])) break;
      if (!allowed.has('probe') || !probe(ctx)) break;
    }
  } catch (e) {
    if (!(e instanceof Contradiction)) throw e;
    return { solved: false, grid: ctx.val, steps: ctx.steps, used: ctx.used };
  }
  return { solved: L.white.every((w, i) => !w || ctx.val[i]), grid: ctx.val, steps: ctx.steps, used: ctx.used };
}

/** Count solutions (up to `limit`) by deduction plus branching; also returns the first two found. */
export function countKakuroSolutions(L: KakuroLayout, runs: KakuroRun[], limit = 2): { count: number; grids: number[][] } {
  const all = new Set<KakuroTech>(['naked', 'cross', 'hidden', 'combo']);
  const grids: number[][] = [];
  const go = (ctx: Ctx) => {
    if (grids.length >= limit) return;
    try {
      settle(ctx);
    } catch (e) {
      if (!(e instanceof Contradiction)) throw e;
      return;
    }
    let best = -1;
    for (let i = 0; i < ctx.cand.length; i++) if (L.white[i] && !ctx.val[i] && (best < 0 || pop(ctx.cand[i]) < pop(ctx.cand[best]))) best = i;
    if (best < 0) {
      grids.push(ctx.val.slice());
      return;
    }
    for (const d of digitsOf(ctx.cand[best])) {
      const s = snapshot(ctx);
      try {
        place(ctx, best, d);
        go(ctx);
      } catch (e) {
        if (!(e instanceof Contradiction)) throw e;
      }
      restore(ctx, s);
      if (grids.length >= limit) return;
    }
  };
  go(makeCtx(L, runs, all, false));
  return { count: grids.length, grids };
}

/** Change digits where two solutions disagree until the fill is the only solution (or give up). */
export function makeUnique(rng: Rng, L: KakuroLayout, start: number[], tries: number): { grid: number[]; runs: KakuroRun[] } | null {
  let grid = start.slice();
  const runs0 = runsOf(L);
  const runsAt = new Map<number, KakuroRun[]>();
  for (const r of runs0) for (const c of r.cells) runsAt.set(c, [...(runsAt.get(c) ?? []), r]);
  for (let t = 0; t < tries; t++) {
    const runs = withSums(L, grid);
    const { count, grids } = countKakuroSolutions(L, runs, 2);
    if (count === 1) return { grid, runs };
    if (count === 0) return null;
    const other = grids.find((g) => g.some((v, i) => v !== grid[i]))!;
    const diff = grid.map((v, i) => (L.white[i] && v !== other[i] ? i : -1)).filter((i) => i >= 0);
    const i = rng.pick(diff);
    let used = 0;
    for (const r of runsAt.get(i)!) for (const c of r.cells) if (c !== i) used |= bit(grid[c]);
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !(used & bit(d)) && d !== grid[i]);
    if (!free.length) return null;
    // pick the digit that leaves its two runs with the fewest combinations (ties at random)
    const score = (d: number) =>
      runsAt.get(i)!.reduce((acc, r) => acc * combosFor(r.cells.length, r.cells.reduce((sum, c) => sum + (c === i ? d : grid[c]), 0)).length, 1);
    const best = Math.min(...free.map(score));
    grid = grid.slice();
    grid[i] = rng.pick(free.filter((d) => score(d) === best));
  }
  return null;
}

/**
 * Nudge digits until the tier's techniques solve the whole grid: a full
 * logical solve proves the solution unique, so no counting is needed (the
 * generator's verify() still re-checks with an independent brute force).
 * Each nudge changes a cell the solver could not reach, to the digit that
 * leaves its runs with the fewest combinations.
 */
export function makeSolvable(rng: Rng, L: KakuroLayout, start: number[], tries: number, techs: ReadonlySet<KakuroTech>): { grid: number[]; runs: KakuroRun[]; logic: KakuroLogicResult } | null {
  let grid = start.slice();
  const runsAt = new Map<number, KakuroRun[]>();
  for (const r of runsOf(L)) for (const c of r.cells) runsAt.set(c, [...(runsAt.get(c) ?? []), r]);
  for (let t = 0; t < tries; t++) {
    const runs = withSums(L, grid);
    const logic = kakuroLogicSolve(L, runs, techs);
    if (logic.solved) return { grid, runs, logic };
    const stuck = L.white.map((w, i) => (w && !logic.grid[i] ? i : -1)).filter((i) => i >= 0);
    if (!stuck.length) return null;
    const i = rng.pick(stuck);
    let used = 0;
    for (const r of runsAt.get(i)!) for (const c of r.cells) if (c !== i) used |= bit(grid[c]);
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !(used & bit(d)) && d !== grid[i]);
    if (!free.length) continue;
    const score = (d: number) => runsAt.get(i)!.reduce((acc, r) => acc * combosFor(r.cells.length, r.cells.reduce((sum, c) => sum + (c === i ? d : grid[c]), 0)).length, 1);
    const best = Math.min(...free.map(score));
    grid = grid.slice();
    grid[i] = rng.pick(free.filter((d) => score(d) === best));
  }
  return null;
}
