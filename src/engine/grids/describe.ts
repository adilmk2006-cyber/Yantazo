/** Screen-reader descriptions for grid visuals (kept in the engine so they are tested). */
import type { NumGridVisual } from '../types';

const cell = (i: number, cols: number) => `R${Math.floor(i / cols) + 1}C${(i % cols) + 1}`;

export function describeNumGrid(v: NumGridVisual): string {
  const name = (x: string | null) => (x === null ? 'blank' : (v.names?.[x] ?? x));
  const parts = [`${v.rows} by ${v.cols} grid.`];
  for (let r = 0; r < v.rows; r++) parts.push(`Row ${r + 1}: ${v.values.slice(r * v.cols, (r + 1) * v.cols).map(name).join(', ')}.`);
  if (v.shaded?.length) parts.push(`Shaded (even) cells: ${v.shaded.map((i) => cell(i, v.cols)).join(', ')}.`);
  if (v.diagonals) parts.push('Both long diagonals are part of the rules.');
  for (const c of v.cages ?? []) parts.push(`Cage ${c.label}: ${c.cells.map((i) => cell(i, v.cols)).join(', ')}.`);
  if (v.edges) {
    const e = describeEdges(v.edges);
    if (e) parts.push(e);
  }
  if (v.wrong?.length) parts.push(`Wrong cells: ${v.wrong.map((i) => cell(i, v.cols)).join(', ')}.`);
  return parts.join(' ');
}

/** Edge clues as text ("Edge clues — top of column 1: 3; …."), or '' when there are none. */
export function describeEdges(edges: NonNullable<NumGridVisual['edges']>): string {
  const clue = (side: string, list: (string | null)[]) => list.map((x, i) => (x === null ? null : `${side} ${i + 1}: ${x}`)).filter(Boolean);
  const all = [...clue('top of column', edges.top), ...clue('bottom of column', edges.bottom), ...clue('left of row', edges.left), ...clue('right of row', edges.right)];
  return all.length ? `Edge clues — ${all.join('; ')}.` : '';
}
