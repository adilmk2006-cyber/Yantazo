/** Screen-reader descriptions for grid visuals (kept in the engine so they are tested). */
import type { NumGridVisual, PixelsVisual } from '../types';

const cell = (i: number, cols: number) => `R${Math.floor(i / cols) + 1}C${(i % cols) + 1}`;

/** "clue: across 16, down 7", or "black" for a black cell without clues. */
export function blockText(b: { across?: number; down?: number }): string {
  const parts = [b.across !== undefined ? `across ${b.across}` : '', b.down !== undefined ? `down ${b.down}` : ''].filter(Boolean);
  return parts.length ? `clue ${parts.join(', ')}` : 'black';
}

export function describeNumGrid(v: NumGridVisual): string {
  const blocks = new Map((v.blocked ?? []).map((b) => [b.cell, b]));
  const name = (x: string | null, i: number) => (blocks.has(i) ? `(${blockText(blocks.get(i)!)})` : x === null ? 'blank' : (v.names?.[x] ?? x));
  const parts = [`${v.rows} by ${v.cols} grid.`];
  for (let r = 0; r < v.rows; r++)
    parts.push(
      `Row ${r + 1}: ${v.values
        .slice(r * v.cols, (r + 1) * v.cols)
        .map((x, c) => name(x, r * v.cols + c))
        .join(', ')}.`,
    );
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

/** "columns 3 to 5 and 8" — filled runs along a line, 1-based. */
function runText(on: boolean[]): string {
  const parts: string[] = [];
  for (let k = 0; k < on.length; k++) {
    if (!on[k] || (k > 0 && on[k - 1])) continue;
    let e = k;
    while (e + 1 < on.length && on[e + 1]) e++;
    parts.push(e === k ? `${k + 1}` : `${k + 1} to ${e + 1}`);
  }
  return parts.length ? parts.join(', ') : 'none';
}

export function describePixels(v: PixelsVisual): string {
  const head = `${v.rows} by ${v.cols} picture${v.name ? ` of ${v.name}` : ''}. Filled cells, row by row (column numbers):`;
  const rows = Array.from({ length: v.rows }, (_, r) => `row ${r + 1}: ${runText(v.cells.slice(r * v.cols, (r + 1) * v.cols))}`);
  const wrong = v.wrong?.length ? ` Wrong cells: ${v.wrong.map((i) => cell(i, v.cols)).join(', ')}.` : '';
  return `${head} ${rows.join('; ')}.${wrong}`;
}
