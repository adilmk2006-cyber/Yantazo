/** Screen-reader descriptions for grid visuals (kept in the engine so they are tested). */
import type { LinksVisual, LoopVisual, MagicVisual, MarkedVisual, MinefieldVisual, PipesVisual, NumGridVisual, PersonsVisual, PixelsVisual } from '../types';
import { magicLetters, magicLines } from './magic';
import { kindOf } from './pipes';
import { KIND_WORD, pointsText } from './pipesText';
import { listJoin } from '../util';
import { shapeOf } from './slither';
import { SIDE_WORD } from './slitherText';
import { areaLetter } from './starsText';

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
  if (v.star !== undefined) parts.push(`The starred cell is ${cell(v.star, v.cols)}.`);
  return parts.join(' ');
}

/** "A magic triangle of 9 circles. Line A, B, D, G: 4, empty, starred, 2. …" */
export function describeMagic(v: MagicVisual): string {
  const L = magicLetters(v.shape);
  const val = (p: number) => (p === v.star ? 'starred' : v.values[p] === null ? 'empty' : String(v.values[p]));
  const lines = magicLines(v.shape).map((line) => `line ${line.map((p) => L[p]).join(', ')}: ${line.map(val).join(', ')}`);
  const head =
    v.shape === 'triangle'
      ? 'A magic triangle of 9 circles lettered A to I, three along each side between the corners.'
      : 'A five-point star of 10 circles lettered A to J: five tips and the five crossings of its lines.';
  return `${head} ${lines.join('; ')}.`;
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

const MINE_WORDS: Record<string, string> = {
  '#': 'closed',
  '0': 'empty',
  F: 'flag',
  M: 'mine',
  X: 'mine that was opened',
  W: 'wrong flag',
  S: 'closed, certainly safe',
  D: 'closed, certainly a mine',
};
/** "9 by 9 field with 10 mines. Row 1: closed, 1, empty, …" */
export function describeMinefield(v: MinefieldVisual): string {
  const rows = Array.from({ length: v.rows }, (_, r) => `Row ${r + 1}: ${[...v.cells.slice(r * v.cols, (r + 1) * v.cols)].map((x) => MINE_WORDS[x] ?? x).join(', ')}.`);
  return `${v.rows} by ${v.cols} field with ${v.total} mines. ${rows.join(' ')}`;
}

/** "Row 1: Ada (baker), criminal; Ben (farmer), innocent. …" with wrong marks named. */
export function describePersons(v: PersonsVisual): string {
  const state = (x: PersonsVisual['people'][number]) => `${x.state ?? 'not marked'}${x.wrong ? ' (wrong)' : ''}`;
  const rows = Array.from(
    { length: v.rows },
    (_, r) =>
      `Row ${r + 1}: ${v.people
        .slice(r * v.cols, (r + 1) * v.cols)
        .map((x) => `${x.name} (${x.job}), ${state(x)}`)
        .join('; ')}.`,
  );
  return `${v.rows} by ${v.cols} grid of people. ${rows.join(' ')}`;
}

/** "4 by 4 board of pipes, source at row 1, column 2. Row 1: corner pointing right and down, …" */
export function describePipes(v: PipesVisual): string {
  const tile = (i: number) => {
    if (v.tiles[i] === '.') return 'blocked';
    const m = parseInt(v.tiles[i], 16);
    return `${KIND_WORD[kindOf(m)]} pointing ${pointsText(m)}${v.locked?.includes(i) ? ' (locked)' : ''}`;
  };
  const rows = Array.from({ length: v.rows }, (_, r) => `Row ${r + 1}: ${Array.from({ length: v.cols }, (_, c) => tile(r * v.cols + c)).join('; ')}.`);
  return `${v.rows} by ${v.cols} board of pipes, source at row ${Math.floor(v.source / v.cols) + 1}, column ${(v.source % v.cols) + 1}. ${rows.join(' ')}`;
}

/** "5 by 5 board, a loop of 24 lines. Row 1: 3 with lines top, right and left; …" (cells without a number or a line are left out) */
export function describeLoop(v: LoopVisual): string {
  const g = shapeOf(v.rows, v.cols);
  const sides = (i: number, list: readonly number[]) => listJoin(SIDE_WORD.filter((_, k) => list.includes(g.sides[i][k])));
  const cell = (i: number) => {
    const on = sides(i, v.on);
    const off = v.off ? sides(i, v.off) : '';
    if (v.clues[i] === null && !on && !off) return null;
    return `column ${(i % v.cols) + 1} ${v.clues[i] === null ? 'empty' : `number ${v.clues[i]}`}${on ? `, lines ${on}` : ''}${off ? `, crossed out ${off}` : ''}`;
  };
  const rows = Array.from({ length: v.rows }, (_, r) => {
    const cells = Array.from({ length: v.cols }, (_, c) => cell(r * v.cols + c)).filter((x) => x !== null);
    return cells.length ? `Row ${r + 1}: ${cells.join('; ')}.` : `Row ${r + 1}: empty.`;
  });
  return `${v.rows} by ${v.cols} board with ${v.on.length} ${v.on.length === 1 ? 'line' : 'lines'} drawn. ${rows.join(' ')}`;
}

/**
 * "5 by 5 board, 12 cells shaded. Row 1: 2, shaded, dot, …" With regions:
 * "6 by 6 board in 6 regions, 6 stars. Row 1: A blank, A star, …"
 */
export function describeMarked(v: MarkedVisual): string {
  const on = v.mark === 'star' ? 'star' : 'shaded';
  const one = (i: number) => (v.clues?.[i] != null ? String(v.clues[i]) : v.on.includes(i) ? on : v.off?.includes(i) ? 'dot' : 'blank');
  const area = (i: number) => (v.regions ? `${areaLetter(v.regions[i])} ` : '');
  const rows = Array.from({ length: v.rows }, (_, r) => `Row ${r + 1}: ${Array.from({ length: v.cols }, (_, c) => area(r * v.cols + c) + one(r * v.cols + c)).join(', ')}.`);
  const wrong = v.wrong?.length ? ` Wrong cells: ${v.wrong.map((i) => cell(i, v.cols)).join(', ')}.` : '';
  const n = v.on.length;
  const what = v.mark === 'star' ? `${n} ${n === 1 ? 'star' : 'stars'}` : `${n} ${n === 1 ? 'cell' : 'cells'} shaded`;
  return `${v.rows} by ${v.cols} board${v.regions ? ` in ${new Set(v.regions).size} regions` : ''}, ${what}. ${rows.join(' ')}${wrong}`;
}

/** "6 by 6 map with 8 islands and 11 bridges. Row 1: column 2, 3, right 2, down 1; …" (what goes up or left is said at the other end) */
export function describeLinks(v: LinksVisual): string {
  const rows = Array.from({ length: v.rows }, (_, r) => {
    const mine = v.islands.filter((x) => Math.floor(x.at / v.cols) === r);
    const one = (x: (typeof mine)[number]) => {
      const to = v.spans.filter((s) => s.from === x.at);
      const go = (across: boolean) => to.find((s) => (s.to - s.from < v.cols && Math.floor(s.to / v.cols) === r) === across)?.n;
      return `${x.n} in column ${(x.at % v.cols) + 1}${go(true) ? `, right ${go(true)}` : ''}${go(false) ? `, down ${go(false)}` : ''}`;
    };
    return `Row ${r + 1}: ${mine.length ? mine.map(one).join('; ') : 'empty'}.`;
  });
  const all = v.spans.reduce((a, s) => a + s.n, 0);
  return `${v.rows} by ${v.cols} map, ${v.islands.length} numbers with ${all} ${all === 1 ? 'link' : 'links'} between them. ${rows.join(' ')}`;
}
