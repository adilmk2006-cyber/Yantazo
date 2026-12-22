/**
 * Pure helpers for `grid-entry` puzzles, shared by the input component and the
 * result view: cell names, the rule conflicts already on the board (the
 * optional "highlight conflicts" aid — never solution information) and the
 * picture of a filled grid.
 */
import type { GridEntryInteraction, NumGridVisual } from '../types';
import { reaches } from './kenken';
import type { KenOp } from './kenken';

/** "R2C3" — row 2, column 3 (1-based). */
export function gridCellName(i: number, cols: number): string {
  return `R${Math.floor(i / cols) + 1}C${(i % cols) + 1}`;
}

/** Kakuro runs read from the clue cells: the white cells to the right of (or below) each clue, up to the next black cell. */
export function clueRuns(rows: number, cols: number, blocked: NonNullable<GridEntryInteraction['blocked']>): { dir: 'across' | 'down'; clue: number; total: number; cells: number[] }[] {
  const black = new Set(blocked.map((b) => b.cell));
  const out: { dir: 'across' | 'down'; clue: number; total: number; cells: number[] }[] = [];
  for (const b of blocked) {
    const r = Math.floor(b.cell / cols);
    const c = b.cell % cols;
    if (b.across !== undefined) {
      const cells: number[] = [];
      for (let k = c + 1; k < cols && !black.has(r * cols + k); k++) cells.push(r * cols + k);
      out.push({ dir: 'across', clue: b.cell, total: b.across, cells });
    }
    if (b.down !== undefined) {
      const cells: number[] = [];
      for (let k = r + 1; k < rows && !black.has(k * cols + c); k++) cells.push(k * cols + c);
      out.push({ dir: 'down', clue: b.cell, total: b.down, cells });
    }
  }
  return out;
}

/** Cells that break a rule given by the interaction, judged only from what is on the board. */
export function gridConflicts(it: GridEntryInteraction, cells: readonly (string | null)[]): Set<number> {
  const bad = new Set<number>();
  for (const group of it.unique ?? []) {
    const at = new Map<string, number[]>();
    for (const i of group) {
      const v = cells[i];
      if (v === null || v === undefined) continue;
      at.set(v, [...(at.get(v) ?? []), i]);
    }
    for (const list of at.values()) if (list.length > 1) list.forEach((i) => bad.add(i));
  }
  for (const m of it.marks ?? []) {
    if (m.style !== 'even') continue;
    for (const i of m.cells) {
      const n = Number(cells[i]);
      if (cells[i] !== null && Number.isInteger(n) && n % 2 !== 0) bad.add(i);
    }
  }
  if (it.sumCages)
    for (const cage of it.cages ?? []) {
      const total = Number(cage.label);
      const vals = cage.cells.map((i) => cells[i]);
      const filled = vals.filter((v): v is string => v !== null && v !== undefined).map(Number);
      const sum = filled.reduce((s, x) => s + x, 0);
      // over the total already, or full and short of it
      if (sum > total || (filled.length === vals.length && sum !== total)) cage.cells.forEach((i) => cells[i] !== null && bad.add(i));
    }
  if (it.cageRule === 'arith')
    for (const cage of it.cages ?? []) {
      const vals = cage.cells.map((i) => cells[i]);
      if (vals.some((v) => v === null || v === undefined)) continue;
      const m = cage.label.match(/^(\d+)([+−×÷]?)$/);
      if (!m) continue;
      const op: KenOp = ({ '+': '+', '−': '-', '×': '×', '÷': '÷' } as Record<string, KenOp>)[m[2]] ?? (cage.cells.length === 1 ? '=' : '?');
      if (!reaches(vals.map(Number), op, Number(m[1]))) cage.cells.forEach((i) => bad.add(i));
    }
  if (it.blocked)
    for (const run of clueRuns(it.rows, it.cols, it.blocked)) {
      const vals = run.cells.map((i) => cells[i]).filter((v): v is string => v !== null && v !== undefined && v !== '');
      const seenDigits = new Map<string, number[]>();
      run.cells.forEach((i) => {
        const v = cells[i];
        if (v) seenDigits.set(v, [...(seenDigits.get(v) ?? []), i]);
      });
      for (const list of seenDigits.values()) if (list.length > 1) list.forEach((i) => bad.add(i));
      const sum = vals.reduce((s, v) => s + Number(v), 0);
      if (sum > run.total || (vals.length === run.cells.length && sum !== run.total)) run.cells.forEach((i) => cells[i] && bad.add(i));
    }
  if (it.lines) {
    const full: { cells: number[]; sum: number }[] = [];
    for (const line of it.lines.cells) {
      const vals = line.map((i) => cells[i]);
      const sum = vals.reduce((s, v) => s + (v ? Number(v) : 0), 0);
      const isFull = vals.every((v) => v !== null && v !== undefined && v !== '');
      if (it.lines.total !== undefined && (sum > it.lines.total || (isFull && sum !== it.lines.total))) line.forEach((i) => cells[i] && bad.add(i));
      if (isFull) full.push({ cells: line, sum });
    }
    // with no total stated, full lines must at least agree with each other
    if (it.lines.total === undefined && new Set(full.map((f) => f.sum)).size > 1) for (const f of full) f.cells.forEach((i) => bad.add(i));
  }
  if (it.edgeRule === 'visible' && it.edges) {
    const seen = (hs: number[]) => hs.reduce((acc, h) => (h > acc.max ? { max: h, n: acc.n + 1 } : acc), { max: 0, n: 0 }).n;
    const check = (line: number[], start: string | null, end: string | null) => {
      if (line.some((i) => cells[i] === null || cells[i] === undefined)) return;
      const hs = line.map((i) => Number(cells[i]));
      if ((start !== null && seen(hs) !== Number(start)) || (end !== null && seen(hs.slice().reverse()) !== Number(end))) line.forEach((i) => bad.add(i));
    };
    for (let r = 0; r < it.rows; r++) check(Array.from({ length: it.cols }, (_, c) => r * it.cols + c), it.edges.left[r], it.edges.right[r]);
    for (let c = 0; c < it.cols; c++) check(Array.from({ length: it.rows }, (_, r) => r * it.cols + c), it.edges.top[c], it.edges.bottom[c]);
  }
  return bad;
}

/** The grid as a picture (result view): the interaction's structure with these values. */
export function gridEntryVisual(it: GridEntryInteraction, values: readonly (string | null)[], wrong: number[] = []): NumGridVisual {
  const even = (it.marks ?? []).filter((m) => m.style === 'even').flatMap((m) => m.cells);
  const names = Object.fromEntries(it.symbols.map((s, i) => [s, it.symbolNames[i]]).filter(([s, n]) => s !== n));
  return {
    kind: 'numgrid',
    rows: it.rows,
    cols: it.cols,
    values: values.slice(),
    given: it.givens.map((g) => g !== null),
    ...(it.boxes ? { boxes: it.boxes } : {}),
    ...(it.cages ? { cages: it.cages } : {}),
    ...(it.cageLines ? { cageLines: it.cageLines } : {}),
    ...(even.length ? { shaded: even } : {}),
    ...((it.marks ?? []).some((m) => m.style === 'diagonal') ? { diagonals: true } : {}),
    ...(it.edges ? { edges: it.edges } : {}),
    ...(it.glyphs ? { glyphs: it.glyphs } : {}),
    ...(Object.keys(names).length ? { names } : {}),
    ...(wrong.length ? { wrong } : {}),
    ...(it.blocked ? { blocked: it.blocked } : {}),
  };
}

/** Open cells whose value differs from the solution (empty ones included). */
export function gridWrongCells(it: GridEntryInteraction, solution: readonly string[], cells: readonly (string | null)[]): number[] {
  return it.givens.map((g, i) => (g === null && cells[i] !== solution[i] ? i : -1)).filter((i) => i >= 0);
}
