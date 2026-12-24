/** The solver's steps for the no-guess Minesweeper (10.5), in plain words. */
import { capitalize, listJoin, plural } from '../util';
import type { Deduction, Level } from './mines';
import { gridCellName } from './entry';

/** What each technique is called and how it works, for the rule and the first hint. */
export const TECHNIQUE: Record<Level, { name: string; how: string }> = {
  1: {
    name: 'single numbers',
    how: 'Take one number at a time. If it already touches all its mines, its other closed cells are safe. If it needs as many mines as it has closed cells, they are all mines.',
  },
  2: {
    name: 'pairs of numbers',
    how: 'When single numbers run out, compare two numbers that share closed cells. The mines one of them needs beyond the other must lie in the cells the other does not touch.',
  },
  3: { name: 'the whole edge', how: 'When pairs run out, follow a connected stretch of the edge and try every way to place its mines. A cell that comes out the same every time is certain.' },
  4: { name: 'the total number of mines', how: 'Keep count of the mines. When the edge alone does not decide, only arrangements that use exactly the mines that are left can be right.' },
};

const names = (cells: readonly number[], cols: number, most = Infinity) => {
  const list = [...cells].sort((a, b) => a - b).map((i) => gridCellName(i, cols));
  return list.length > most ? `${list.slice(0, most - 1).join(', ')} and ${list.length - most + 1} more` : listJoin(list);
};

/** One step as a sentence. `numbers` are the numbers under the cells. */
export function stepText(d: Deduction, cols: number, numbers: readonly number[]): string {
  const at = (i: number) => gridCellName(i, cols);
  const the = (i: number) => `the ${numbers[i]} at ${at(i)}`;
  const safe = d.safe.length ? `${names(d.safe, cols)} ${d.safe.length === 1 ? 'is' : 'are'} safe` : '';
  const mines = d.mines.length ? `${names(d.mines, cols)} ${d.mines.length === 1 ? 'is a mine' : 'are mines'}` : '';
  const both = [mines, safe].filter(Boolean).join(', and ');
  if (d.level === 1) {
    const i = d.from[0];
    return d.safe.length
      ? `${capitalize(the(i))} already touches ${numbers[i] === 1 ? 'its mine' : `its ${numbers[i]} mines`}, so ${safe}.`
      : `${capitalize(the(i))} needs ${plural(d.n[0], 'more mine')} and has only ${plural(d.n[0], 'closed cell')} for ${d.n[0] === 1 ? 'it' : 'them'}, so ${mines}.`;
  }
  if (d.level === 2) {
    const [a, b] = d.from;
    const [x, y] = d.n;
    if (!d.mines.length)
      return `Compare ${the(a)} with ${the(b)}. Each needs ${plural(x, 'more mine')}, and every closed cell of ${at(a)} also touches ${at(b)}. So the ${x === 1 ? 'mine is' : 'mines are'} in those shared cells, and ${safe}.`;
    return `Compare ${the(a)} with ${the(b)}. ${at(a)} needs ${plural(x, 'more mine')} and ${at(b)} needs ${y}, so the cells they share hold at most ${y}. ${at(a)} has only ${plural(d.mines.length, 'closed cell')} of its own for the other ${d.mines.length === 1 ? 'one' : d.mines.length}, so ${both}.`;
  }
  if (d.level === 3)
    return `Follow the edge along ${d.from.length > 5 ? `the ${d.from.length} connected numbers around ${at(d.from[0])}` : names(d.from, cols)} and try every way to place the mines. In all of them, ${both}.`;
  const [left, sea] = d.n;
  if (left === 0) return `All the mines have been found, so ${safe}.`;
  const rest = sea ? `${plural(sea, 'closed cell')} ${sea === 1 ? 'touches' : 'touch'} no open number` : 'every closed cell touches an open number';
  return `Count the mines: ${left} ${left === 1 ? 'is' : 'are'} left, and ${rest}. In every arrangement that uses exactly ${left === 1 ? 'one mine' : `${left} mines`}, ${both}.`;
}

/** The whole solution: hard steps in full, runs of single numbers shortened to their first step. */
export function tellSteps(steps: readonly Deduction[], cols: number, numbers: readonly number[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < steps.length; ) {
    if (steps[i].level > 1) {
      out.push(stepText(steps[i++], cols, numbers));
      continue;
    }
    const from = i;
    while (i < steps.length && steps[i].level === 1) i++;
    // the first run is told step by step, so the idea is clear before it is shortened
    const full = from === 0 ? Math.min(3, i) : 1;
    for (let k = from; k < Math.min(i, from + full); k++) out.push(stepText(steps[k], cols, numbers));
    const rest = steps.slice(from + full, i);
    const mines = rest.flatMap((s) => s.mines);
    const safe = rest.reduce((n, s) => n + s.safe.length, 0);
    if (rest.length)
      out.push(
        `Single numbers settle the next ones the same way: ${[mines.length ? `${names(mines, cols, 8)} ${mines.length === 1 ? 'is a mine' : 'are mines'}` : '', safe ? `${plural(safe, 'more cell')} can be opened` : ''].filter(Boolean).join(', and ')}.`,
      );
  }
  return out;
}
