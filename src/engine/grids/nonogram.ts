/**
 * Nonogram engine. Cells are 0 unknown, 1 filled, 2 empty; a picture is a
 * boolean array (row-major).
 *
 * - `solveLine`: exact line logic — of all the ways a line's clue can be
 *   laid out over what is already known, which cells are filled in every way
 *   and which are empty in every way. (This includes the overlap, simple
 *   boxes and simple spaces rules and everything else one line can tell.)
 * - `nonoLogicSolve`: applies line logic line by line, narrating each step;
 *   with `probe` allowed it also tries a cell both ways when line logic
 *   stalls ("if this were filled, column 4 could not fit its clue").
 * - `countNonoSolutions`: line logic plus branching, for uniqueness.
 *
 * The verifier uses an independent enumeration of row patterns
 * (`grids/nonogramCheck.ts`).
 */
export type Cell = 0 | 1 | 2;

export function runsOf(cells: readonly boolean[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const c of cells) {
    if (c) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out;
}

export function picClues(pic: readonly boolean[], rows: number, cols: number): { rows: number[][]; cols: number[][] } {
  return {
    rows: Array.from({ length: rows }, (_, r) => runsOf(pic.slice(r * cols, r * cols + cols))),
    cols: Array.from({ length: cols }, (_, c) => runsOf(Array.from({ length: rows }, (_, r) => pic[r * cols + c]))),
  };
}

/**
 * Exact line logic. Returns the line with every forced cell decided, or null
 * when no layout of the clue fits what is known.
 */
export function solveLine(clue: readonly number[], line: readonly Cell[]): Cell[] | null {
  const n = line.length;
  const k = clue.length;
  // memo over (block j, first free cell i): which cells can be filled / empty in some layout of blocks j.. from i
  const memo = new Map<number, [number, number] | null>();
  const go = (j: number, i: number): [number, number] | null => {
    const key = j * 64 + i;
    if (memo.has(key)) return memo.get(key)!;
    let fill = 0;
    let empty = 0;
    let ok = false;
    if (j === k) {
      ok = true;
      for (let c = i; c < n; c++) {
        if (line[c] === 1) {
          ok = false;
          break;
        }
        empty |= 1 << c;
      }
      const res: [number, number] | null = ok ? [0, empty] : null;
      memo.set(key, res);
      return res;
    }
    const len = clue[j];
    for (let s = i; s + len <= n; s++) {
      // cells i..s-1 stay empty: a known filled cell before s ends the search
      if (s > i && line[s - 1] === 1) break;
      let fits = true;
      for (let c = s; c < s + len; c++)
        if (line[c] === 2) {
          fits = false;
          break;
        }
      if (!fits) continue;
      const end = s + len;
      if (end < n && line[end] === 1) continue;
      const rest = end < n ? go(j + 1, end + 1) : j + 1 === k ? ([0, 0] as [number, number]) : null;
      if (!rest) continue;
      ok = true;
      for (let c = i; c < s; c++) empty |= 1 << c;
      for (let c = s; c < end; c++) fill |= 1 << c;
      if (end < n) empty |= 1 << end;
      fill |= rest[0];
      empty |= rest[1];
    }
    const res: [number, number] | null = ok ? [fill, empty] : null;
    memo.set(key, res);
    return res;
  };
  const r = go(0, 0);
  if (!r) return null;
  const out = line.slice() as Cell[];
  for (let c = 0; c < n; c++) {
    const f = (r[0] >> c) & 1;
    const e = (r[1] >> c) & 1;
    if (f && !e) out[c] = 1;
    else if (e && !f) out[c] = 2;
    else if (!f && !e) return null;
  }
  return out;
}

export interface NonoLine {
  name: string;
  clue: number[];
  cells: number[];
}

export function nonoLines(rows: number, cols: number, clues: { rows: number[][]; cols: number[][] }): NonoLine[] {
  return [
    ...Array.from({ length: rows }, (_, r) => ({ name: `row ${r + 1}`, clue: clues.rows[r], cells: Array.from({ length: cols }, (_, c) => r * cols + c) })),
    ...Array.from({ length: cols }, (_, c) => ({ name: `column ${c + 1}`, clue: clues.cols[c], cells: Array.from({ length: rows }, (_, r) => r * cols + c) })),
  ];
}

export type NonoTech = 'line' | 'probe';

export interface NonoStep {
  tech: NonoTech;
  text: string;
  /** Cells decided in this step (filled or empty). */
  placed: number[];
  /** Line steps: the line had nothing decided yet (its clue alone did it). */
  fresh?: boolean;
}

const clueText = (clue: readonly number[]) => (clue.length ? clue.join(' ') : '0');
const cellName = (i: number, cols: number) => `R${Math.floor(i / cols) + 1}C${(i % cols) + 1}`;

/** "C2–C4" style ranges of positions along a line (1-based, prefix R or C). */
export function ranges(positions: number[], prefix: string): string {
  const out: string[] = [];
  let a = -1;
  let b = -1;
  for (const p of [...positions].sort((x, y) => x - y)) {
    if (a >= 0 && p === b + 1) b = p;
    else {
      if (a >= 0) out.push(a === b ? `${prefix}${a + 1}` : `${prefix}${a + 1}–${prefix}${b + 1}`);
      a = b = p;
    }
  }
  if (a >= 0) out.push(a === b ? `${prefix}${a + 1}` : `${prefix}${a + 1}–${prefix}${b + 1}`);
  return out.join(', ');
}

/** Propagates line logic to a fixed point. Returns false on a contradiction. */
function propagate(state: Cell[], lines: NonoLine[], onStep?: (l: NonoLine, filled: number[], emptied: number[], fresh: boolean) => void): { ok: boolean; why?: string } {
  const dirty = new Set(lines.map((_, k) => k));
  const linesOf = new Map<number, number[]>();
  lines.forEach((l, k) => l.cells.forEach((i) => linesOf.set(i, [...(linesOf.get(i) ?? []), k])));
  while (dirty.size) {
    // the next line in order (rows first), for a stable narration
    const k = Math.min(...dirty);
    dirty.delete(k);
    const l = lines[k];
    const before = l.cells.map((i) => state[i]);
    const after = solveLine(l.clue, before);
    if (!after) return { ok: false, why: `${l.name} could no longer fit its clue ${clueText(l.clue)}` };
    const filled: number[] = [];
    const emptied: number[] = [];
    l.cells.forEach((i, p) => {
      if (before[p] === after[p]) return;
      state[i] = after[p];
      (after[p] === 1 ? filled : emptied).push(i);
      for (const other of linesOf.get(i)!) if (other !== k) dirty.add(other);
    });
    if (filled.length || emptied.length) onStep?.(l, filled, emptied, before.every((v) => v === 0));
  }
  return { ok: true };
}

export interface NonoLogicResult {
  solved: boolean;
  state: Cell[];
  steps: NonoStep[];
  used: Set<NonoTech>;
}

/** Line logic (and, if allowed, single-cell what-ifs), narrated. */
export function nonoLogicSolve(rows: number, cols: number, clues: { rows: number[][]; cols: number[][] }, allowProbe: boolean): NonoLogicResult {
  const lines = nonoLines(rows, cols, clues);
  const state = new Array<Cell>(rows * cols).fill(0);
  const steps: NonoStep[] = [];
  const used = new Set<NonoTech>();
  const narrate = (l: NonoLine, filled: number[], emptied: number[], fresh: boolean) => {
    const isRow = l.name.startsWith('row');
    const pos = (i: number) => (isRow ? i % cols : Math.floor(i / cols));
    const prefix = isRow ? 'C' : 'R';
    const parts = [filled.length ? `${ranges(filled.map(pos), prefix)} ${filled.length === 1 ? 'is' : 'are'} filled` : '', emptied.length ? `${ranges(emptied.map(pos), prefix)} ${emptied.length === 1 ? 'is' : 'are'} empty` : ''].filter(Boolean);
    used.add('line');
    steps.push({ tech: 'line', text: `${l.name.charAt(0).toUpperCase()}${l.name.slice(1)} (${clueText(l.clue)}): ${parts.join('; ')}.`, placed: [...filled, ...emptied], fresh });
  };
  if (!propagate(state, lines, narrate).ok) return { solved: false, state, steps, used };
  while (allowProbe && state.includes(0)) {
    let progressed = false;
    for (let i = 0; i < state.length && !progressed; i++) {
      if (state[i]) continue;
      for (const guess of [1, 2] as Cell[]) {
        const trial = state.slice();
        trial[i] = guess;
        const r = propagate(trial, lines);
        if (r.ok) continue;
        const actual: Cell = guess === 1 ? 2 : 1;
        state[i] = actual;
        used.add('probe');
        steps.push({ tech: 'probe', text: `Suppose ${cellName(i, cols)} were ${guess === 1 ? 'filled' : 'empty'}: then ${r.why}. So ${cellName(i, cols)} is ${actual === 1 ? 'filled' : 'empty'}.`, placed: [i] });
        if (!propagate(state, lines, narrate).ok) return { solved: false, state, steps, used };
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }
  return { solved: !state.includes(0), state, steps, used };
}

/** Counts solutions up to `limit`: line logic, then branching on the first unknown cell. */
export function countNonoSolutions(rows: number, cols: number, clues: { rows: number[][]; cols: number[][] }, limit = 2): number {
  const lines = nonoLines(rows, cols, clues);
  let count = 0;
  const go = (state: Cell[]) => {
    if (count >= limit) return;
    if (!propagate(state, lines).ok) return;
    const i = state.indexOf(0);
    if (i < 0) {
      count++;
      return;
    }
    for (const v of [1, 2] as Cell[]) {
      const next = state.slice();
      next[i] = v;
      go(next);
      if (count >= limit) return;
    }
  };
  go(new Array<Cell>(rows * cols).fill(0));
  return count;
}
