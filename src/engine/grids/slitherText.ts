/** Slitherlink (12.2) in words: where a line lies, and why a step is certain. */
import type { Break, LoopStep, SlitherSpec } from './slither';
import { cornersOf, shapeOf } from './slither';
import { gridCellName } from './entry';
import { listJoin, plural } from '../util';

export const SIDE_WORD = ['top', 'right', 'bottom', 'left'];
const CORNER_WORD = ['top left', 'top right', 'bottom right', 'bottom left'];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function loopWords(s: SlitherSpec) {
  const g = shapeOf(s.rows, s.cols);
  const name = (i: number) => gridCellName(i, s.cols);
  /** "between R2C3 and R2C4", or "on the left side of R2C1" at the edge of the board. */
  const place = (e: number) => {
    const cs = g.cells[e];
    return cs.length === 2 ? `between ${name(cs[0])} and ${name(cs[1])}` : `on the ${SIDE_WORD[g.sides[cs[0]].indexOf(e)]} side of ${name(cs[0])}`;
  };
  /** "the top and left sides of R2C3" */
  const sidesOf = (i: number, edges: readonly number[]) => {
    const w = SIDE_WORD.filter((_, k) => edges.includes(g.sides[i][k]));
    return `the ${listJoin(w)} ${w.length === 1 ? 'side' : 'sides'} of ${name(i)}`;
  };
  /** A list of sides, each named by the first of the given cells it belongs to. */
  const sides = (cells: readonly number[], edges: readonly number[]) => {
    const parts: string[] = [];
    let left = edges.slice();
    for (const i of cells) {
      const own = left.filter((e) => g.sides[i].includes(e));
      if (own.length) parts.push(sidesOf(i, own));
      left = left.filter((e) => !own.includes(e));
    }
    return listJoin([...parts, ...left.map((e) => `the one ${place(e)}`)]);
  };
  /** "the side between R2C3 and R2C4", or "the left side of R2C1" */
  const side = (e: number) => (g.cells[e].length === 2 ? `the side ${place(e)}` : sides(g.cells[e], [e]));
  /** "the bottom right corner of R2C3" */
  const corner = (d: number) => {
    for (const k of [2, 3, 1, 0]) {
      const i = s.clues.findIndex((_, c) => cornersOf(s.cols, c)[k] === d);
      if (i >= 0) return `the ${CORNER_WORD[k]} corner of ${name(i)}`;
    }
    return 'a corner';
  };
  const broke = (b: Break): string => {
    if (b.why === 'many') return `${name(b.cell)} would have more than ${plural(s.clues[b.cell]!, 'line')}`;
    if (b.why === 'few') return `${name(b.cell)} could no longer get its ${plural(s.clues[b.cell]!, 'line')}`;
    if (b.why === 'fork') return `three lines would meet at ${corner(b.dot)}`;
    if (b.why === 'end') return `a line would stop at ${corner(b.dot)}`;
    return 'a loop would close too soon';
  };
  return { name, place, side, sides, corner, broke };
}

/** How many steps of a kind are told in full before the rest are put briefly; a board solved by counting alone gets more of it. */
const FULL = 3;
const FULL_COUNTING = 10;

/** The whole solution in words; runs of counting are summed up. */
export function tellLoop(s: SlitherSpec, steps: readonly LoopStep[]): string[] {
  const w = loopWords(s);
  const g = shapeOf(s.rows, s.cols);
  const out: string[] = [];
  const full = steps.some((x) => x.level > 1) ? FULL : FULL_COUNTING;
  const told = { count: 0, around: 0, early: 0 };
  let cells: number[] = [];
  let marks = 0;
  const drawn = new Set<number>();
  const flush = () => {
    if (marks) {
      const where =
        cells.length > 5 ? `, at ${cells.length} numbers and at the corners between them` : cells.length ? `, at ${listJoin(cells.map(w.name))} and at the corners around` : ' at the corners';
      out.push(`${told.count >= full ? 'Counting on' : 'Counting'} settles ${plural(marks, 'more side')}${where}.`);
    }
    cells = [];
    marks = 0;
  };
  const result = (x: LoopStep, at: readonly number[]) =>
    listJoin([
      ...(x.on.length ? [`${w.sides(at, x.on)} ${x.on.length === 1 ? 'is' : 'are'} drawn`] : []),
      ...(x.off.length ? [`${w.sides(at, x.off)} ${x.off.length === 1 ? 'is' : 'are'} crossed out`] : []),
    ]);
  /** One step of counting in full. */
  const counted = (x: LoopStep): string => {
    if (x.kind === 'cell') {
      const i = x.at[0];
      const k = s.clues[i]!;
      if (x.off.length) return `${w.name(i)} already has ${k === 1 ? 'its line' : `its ${k} lines`}, so ${result(x, [i])}.`;
      const has = g.sides[i].filter((e) => drawn.has(e)).length;
      return `${w.name(i)} needs ${plural(k, 'line')}${has ? ` and has ${has}` : ''}. Only ${plural(x.on.length, 'side is', 'sides are')} still open, so ${result(x, [i])}.`;
    }
    const at = w.corner(x.at[0]);
    const lines = g.at[x.at[0]].filter((e) => drawn.has(e)).length;
    if (x.on.length) return `A line reaches ${at}, and there is only one way on: ${w.side(x.on[0])} is drawn.`;
    const rest = `${listJoin(x.off.map(w.side))} ${x.off.length === 1 ? 'is' : 'are'} crossed out`;
    return lines === 2 ? `The loop already passes through ${at}, so ${rest}.` : `At ${at} only one side is still open, and a line there would lead nowhere. So ${rest}.`;
  };
  const zeros = s.clues.flatMap((k, i) => (k === 0 ? [i] : []));
  if (zeros.length)
    out.push(`${zeros.length === 1 ? `${w.name(zeros[0])} is 0, so none of its` : `${listJoin(zeros.map(w.name))} are 0, so none of their`} sides is part of the loop: cross them out.`);
  for (const x of steps) {
    if (x.level === 1) {
      if (x.kind === 'cell' && s.clues[x.at[0]] === 0) continue;
      if (x.kind === 'rest') {
        flush();
        out.push('The loop is closed and every number has its lines, so everything else is crossed out.');
      } else if (told.count < full && (x.kind === 'cell' || full === FULL_COUNTING)) {
        // keep the order: what was summed up so far comes first
        flush();
        told.count++;
        out.push(counted(x));
      } else {
        marks += x.on.length + x.off.length;
        if (x.kind === 'cell' && !cells.includes(x.at[0])) cells.push(x.at[0]);
      }
    } else {
      flush();
      if (x.kind === 'around') {
        const i = x.at[0];
        out.push(
          told.around++ < FULL
            ? `${w.name(i)} needs ${plural(s.clues[i]!, 'line')}. No line may stop or branch at its corners, and in every way that fits, ${result(x, [i])}.`
            : `${w.name(i)} and its corners in the same way: ${result(x, [i])}.`,
        );
      } else if (x.kind === 'early') {
        const at = w.place(x.off[0]);
        out.push(told.early++ < FULL ? `A line ${at} would close a loop before every number has its lines, so that side is crossed out.` : `A line ${at} would close a loop too soon as well.`);
      } else if (x.kind === 'two') {
        const [a, b] = x.at;
        out.push(`Take ${w.name(a)} (${s.clues[a]}) and ${w.name(b)} (${s.clues[b]}) together. In every way of drawing both that fits, ${result(x, [a, b])}.`);
      } else if (x.trial) {
        const t = x.trial;
        const how = t.after ? `Counting on from there settles ${plural(t.after, 'more side')}, and then ${w.broke(t.broke)}` : `Then ${w.broke(t.broke)}`;
        out.push(`What if there ${t.as === 'on' ? 'were a line' : 'were no line'} ${w.place(t.edge)}? ${how}. So there is ${t.as === 'on' ? 'no line' : 'a line'} there.`);
      }
    }
    x.on.forEach((e) => drawn.add(e));
  }
  flush();
  return out.map(cap);
}
