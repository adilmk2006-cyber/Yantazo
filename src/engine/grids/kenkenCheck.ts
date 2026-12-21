/**
 * Independent KenKen solver for the verifier. It shares no code with
 * `kenken.ts`: every cage's combinations are listed by counting through all
 * value tuples in base N, then the search assigns whole cages (fewest
 * combinations first) and keeps per-row and per-column sets of used numbers.
 */
export interface CheckCage {
  cells: number[];
  target: number;
  /** '+', '-', '×', '÷', '=' (one cell) or '?' (hidden: any operation). */
  op: string;
}

function fits(vals: number[], op: string, target: number): boolean {
  if (op === '=') return vals.length === 1 && vals[0] === target;
  if (op === '?') return vals.length === 1 ? vals[0] === target : ['+', '×', '-', '÷'].some((o) => fits(vals, o, target));
  if (op === '+') {
    let s = 0;
    for (const v of vals) s += v;
    return s === target;
  }
  if (op === '×') {
    let p = 1;
    for (const v of vals) p *= v;
    return p === target;
  }
  if (vals.length !== 2) return false;
  const big = Math.max(vals[0], vals[1]);
  const small = Math.min(vals[0], vals[1]);
  return op === '-' ? big - small === target : op === '÷' ? small * target === big : false;
}

function combinations(cage: CheckCage, n: number): number[][] {
  const k = cage.cells.length;
  const out: number[][] = [];
  const total = n ** k;
  for (let code = 0; code < total; code++) {
    const vals: number[] = [];
    let x = code;
    for (let j = 0; j < k; j++) {
      vals.push((x % n) + 1);
      x = Math.floor(x / n);
    }
    let ok = true;
    for (let a = 0; a < k && ok; a++)
      for (let b = a + 1; b < k && ok; b++) {
        const sameRow = Math.floor(cage.cells[a] / n) === Math.floor(cage.cells[b] / n);
        const sameCol = cage.cells[a] % n === cage.cells[b] % n;
        if ((sameRow || sameCol) && vals[a] === vals[b]) ok = false;
      }
    if (ok && fits(vals, cage.op, cage.target)) out.push(vals);
  }
  return out;
}

/** All solutions up to `limit`, each a flat row-major array. */
export function kenBruteForce(n: number, cages: readonly CheckCage[], limit = 2): number[][] {
  const covered = new Set(cages.flatMap((c) => c.cells));
  if (covered.size !== n * n || cages.reduce((s, c) => s + c.cells.length, 0) !== n * n) return [];
  const options = cages.map((c) => combinations(c, n));
  const order = cages.map((_, k) => k).sort((a, b) => options[a].length - options[b].length);
  const rowUsed = Array.from({ length: n }, () => new Set<number>());
  const colUsed = Array.from({ length: n }, () => new Set<number>());
  const grid = new Array<number>(n * n).fill(0);
  const found: number[][] = [];
  const walk = (depth: number) => {
    if (found.length >= limit) return;
    if (depth === order.length) {
      found.push(grid.slice());
      return;
    }
    const cage = cages[order[depth]];
    for (const vals of options[order[depth]]) {
      let free = true;
      for (let j = 0; j < vals.length && free; j++) {
        const i = cage.cells[j];
        if (rowUsed[Math.floor(i / n)].has(vals[j]) || colUsed[i % n].has(vals[j])) free = false;
      }
      if (!free) continue;
      vals.forEach((v, j) => {
        const i = cage.cells[j];
        rowUsed[Math.floor(i / n)].add(v);
        colUsed[i % n].add(v);
        grid[i] = v;
      });
      walk(depth + 1);
      vals.forEach((v, j) => {
        const i = cage.cells[j];
        rowUsed[Math.floor(i / n)].delete(v);
        colUsed[i % n].delete(v);
        grid[i] = 0;
      });
    }
  };
  walk(0);
  return found;
}
