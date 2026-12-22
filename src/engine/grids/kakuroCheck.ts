/**
 * Independent check for W9 Kakuro (shares no code with kakuro.ts): read
 * the runs from the clue cells alone, list every ordered way to fill each
 * run (distinct digits 1–9 reaching its total), trim those lists by what
 * the crossing runs allow at each shared cell, then try whole runs one at a
 * time — fewest options first — and count complete fillings.
 */
export interface Clue {
  cell: number;
  across?: number;
  down?: number;
}

interface Run {
  cells: number[];
  sum: number;
  options: number[][];
}

/** Every ordered tuple of `len` distinct digits 1–9 adding to `sum`. */
function tuples(len: number, sum: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (left: number, used: number) => {
    if (cur.length === len) {
      if (left === 0) out.push(cur.slice());
      return;
    }
    const slots = len - cur.length;
    for (let d = 1; d <= 9; d++) {
      if (used & (1 << d) || d > left) continue;
      // the remaining slots need at least 1 + 2 + … more
      if (left - d < ((slots - 1) * slots) / 2) continue;
      cur.push(d);
      go(left - d, used | (1 << d));
      cur.pop();
    }
  };
  go(sum, 0);
  return out;
}

export function kakuroBruteForce(rows: number, cols: number, clues: readonly Clue[], limit = 2): number[][] {
  const isBlack = new Set(clues.map((c) => c.cell));
  const runs: Run[] = [];
  for (const c of clues) {
    const r = Math.floor(c.cell / cols);
    const col = c.cell % cols;
    if (c.across !== undefined) {
      const cells: number[] = [];
      for (let k = col + 1; k < cols && !isBlack.has(r * cols + k); k++) cells.push(r * cols + k);
      runs.push({ cells, sum: c.across, options: tuples(cells.length, c.across) });
    }
    if (c.down !== undefined) {
      const cells: number[] = [];
      for (let k = r + 1; k < rows && !isBlack.has(k * cols + col); k++) cells.push(k * cols + col);
      runs.push({ cells, sum: c.down, options: tuples(cells.length, c.down) });
    }
  }
  // every white cell must be covered by an across and a down run
  const cover = new Map<number, number>();
  for (const run of runs) for (const cell of run.cells) cover.set(cell, (cover.get(cell) ?? 0) + 1);
  for (let i = 0; i < rows * cols; i++) if (!isBlack.has(i) && cover.get(i) !== 2) return [];

  // trim: a digit survives at a cell only if every run through it can put it there
  for (let pass = 0; pass < 6; pass++) {
    const allow = new Map<number, Set<number>>();
    for (const run of runs)
      run.cells.forEach((cell, t) => {
        const here = new Set(run.options.map((o) => o[t]));
        const prev = allow.get(cell);
        allow.set(cell, prev ? new Set([...prev].filter((d) => here.has(d))) : here);
      });
    let changed = false;
    for (const run of runs) {
      const kept = run.options.filter((o) => run.cells.every((cell, t) => allow.get(cell)!.has(o[t])));
      if (kept.length !== run.options.length) changed = true;
      run.options = kept;
      if (!kept.length) return [];
    }
    if (!changed) break;
  }

  const order = runs.slice().sort((a, b) => a.options.length - b.options.length);
  const grid = new Array<number>(rows * cols).fill(0);
  const found: number[][] = [];
  const go = (k: number) => {
    if (found.length >= limit) return;
    if (k === order.length) {
      found.push(grid.slice());
      return;
    }
    const run = order[k];
    for (const o of run.options) {
      if (run.cells.some((cell, t) => grid[cell] !== 0 && grid[cell] !== o[t])) continue;
      const set = run.cells.filter((cell) => grid[cell] === 0);
      run.cells.forEach((cell, t) => (grid[cell] = o[t]));
      go(k + 1);
      for (const cell of set) grid[cell] = 0;
      if (found.length >= limit) return;
    }
  };
  go(0);
  return found;
}
