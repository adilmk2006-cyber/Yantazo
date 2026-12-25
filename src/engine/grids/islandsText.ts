/** Nurikabe in words: names of cells, and the certain steps of a board as sentences. */
import { capitalize, listJoin, plural } from '../util';
import { gridCellName } from './entry';
import type { IslandBreak, IslandSpec, IslandStep } from './islands';

/** What the two kinds of cells are called in a theme. */
export interface IslandWords {
  /** The shaded part, a word without a plural: "water". */
  shade: string;
  /** One numbered area: "island". */
  isle: string;
}

export function islandWords(s: IslandSpec, t: IslandWords) {
  const name = (i: number) => gridCellName(i, s.cols);
  const names = (cells: readonly number[]) => listJoin([...cells].sort((a, b) => a - b).map(name));
  /** "the 3 in R1C4" */
  const number = (i: number) => `the ${s.clues[i]} in ${name(i)}`;
  const isSea = (cells: readonly number[]) => `${names(cells)} ${cells.length === 1 ? 'is' : 'are'} part of the ${t.shade}`;
  const isLand = (cells: readonly number[]) => `${names(cells)} ${cells.length === 1 ? 'belongs' : 'belong'} to ${cells.length === 1 ? 'an' : 'an'} ${t.isle}`.replace(/\ban (?=[^aeiou])/, 'a ');
  const broke = (b: IslandBreak): string =>
    ({
      square: `a whole 2 × 2 square, from ${name(b.cell)} to ${name(b.cell + s.cols + 1)}, would be ${t.shade}`,
      cut: `the ${t.shade} at ${name(b.cell)} would be cut off from the rest`,
      joined: `${s.clues[b.cell] === null ? name(b.cell) : number(b.cell)} would touch another number`,
      big: `${s.clues[b.cell] === null ? name(b.cell) : number(b.cell)} would get too many cells`,
      small: `${s.clues[b.cell] === null ? name(b.cell) : number(b.cell)} would have no room for all its cells`,
      lost: `the ${t.isle} cell ${name(b.cell)} would be cut off from every number`,
    })[b.at];
  return { name, names, number, isSea, isLand, broke };
}

/** How often a kind of step is told in full before the short form is used. */
const FULL = 2;

export function tellIslands(s: IslandSpec, steps: readonly IslandStep[], t: IslandWords): string[] {
  const w = islandWords(s, t);
  const out: string[] = [];
  const told: Partial<Record<IslandStep['kind'], number>> = {};
  const again = (k: IslandStep['kind']) => (told[k] = (told[k] ?? 0) + 1) > FULL;
  const both = (x: IslandStep) => listJoin([...(x.land.length ? [w.isLand(x.land)] : []), ...(x.sea.length ? [w.isSea(x.sea)] : [])]);
  const cap = capitalize;
  for (let k = 0; k < steps.length; k++) {
    const x = steps[k];
    // neighbouring steps of the same simple kind are told together
    const same: IslandStep[] = [x];
    const ones = (y: IslandStep) => y.kind === 'full' && s.clues[y.at[0]] === 1;
    if (ones(x)) while (k + 1 < steps.length && ones(steps[k + 1])) same.push(steps[++k]);
    if (x.kind === 'between') while (k + 1 < steps.length && steps[k + 1].kind === 'between') same.push(steps[++k]);
    const sea = same.flatMap((y) => y.sea);
    switch (x.kind) {
      case 'full':
        if (ones(x))
          out.push(
            `${same.length === 1 ? `The 1 in ${w.name(x.at[0])} is` : `The 1s in ${w.names(same.map((y) => y.at[0]))} are each`} complete ${same.length === 1 ? 'by itself' : 'as they are'}, so everything next to ${same.length === 1 ? 'it' : 'them'} is ${t.shade}: ${w.isSea(sea)}.`,
          );
        else out.push(`${cap(w.number(x.at[0]))} has all its ${s.clues[x.at[0]]} cells, so everything next to them is ${t.shade}: ${w.isSea(sea)}.`);
        break;
      case 'between':
        out.push(
          same.length === 1
            ? `${w.name(x.sea[0])} lies between ${w.number(x.at[0])} and ${w.number(x.at[1])}. Two ${t.isle}s may not touch, so ${w.isSea(x.sea)}.`
            : `${w.names(sea)} each lie between two ${t.isle}s with a number. Two ${t.isle}s may not touch, so they are part of the ${t.shade}.`,
        );
        break;
      case 'square':
        out.push(
          again('square')
            ? `${w.names(x.at)} are ${t.shade} too, so the last cell of that square is not: ${w.isLand(x.land)}.`
            : `${w.names(x.at)} are ${t.shade}. A 2 × 2 square may never be all ${t.shade}, so its last cell is not: ${w.isLand(x.land)}.`,
        );
        break;
      case 'grow':
        if (s.clues[x.at[0]] === null)
          out.push(`${w.name(x.at[0])} belongs to ${/^[aeiou]/.test(t.isle) ? 'an' : 'a'} ${t.isle}, but has no number yet, and there is only one way on from there. So ${w.isLand(x.land)}.`);
        else
          out.push(
            again('grow')
              ? `Only ${w.name(x.land[0])} is open to ${w.number(x.at[0])}, so ${w.isLand(x.land)}.`
              : `${cap(w.number(x.at[0]))} needs more cells and can only grow one way, so ${w.isLand(x.land)}.`,
          );
        break;
      case 'exit':
        out.push(
          again('exit')
            ? `The ${t.shade} at ${w.name(x.at[0])} has only one way out as well, so ${w.isSea(x.sea)}.`
            : `The ${t.shade} at ${w.name(x.at[0])} must join the rest of the ${t.shade}, and there is only one way out. So ${w.isSea(x.sea)}.`,
        );
        break;
      case 'far':
        out.push(
          `No number can reach ${w.names(x.sea).replace(/ and (?=\S+$)/, ' or ')}: every one is too small, too far away or shut in. So ${x.sea.length === 1 ? 'it is' : 'they are all'} part of the ${t.shade}.`,
        );
        break;
      case 'split':
        out.push(
          again('split')
            ? `Without ${w.name(x.sea[0])} the ${t.shade} would fall apart as well, so ${w.isSea(x.sea)}.`
            : `If ${w.name(x.sea[0])} belonged to ${/^[aeiou]/.test(t.isle) ? 'an' : 'a'} ${t.isle}, the ${t.shade} would fall into two parts. So ${w.isSea(x.sea)}.`,
        );
        break;
      case 'shapes': {
        const [c, ways] = x.at;
        const why = [...(x.land.length ? [`contain ${w.names(x.land)}`] : []), ...(x.sea.length ? [`touch ${w.names(x.sea)} from outside`] : [])];
        out.push(
          ways === 1
            ? `There is only one way left to complete ${w.number(c)}. So ${both(x)}.`
            : `There are ${ways} ways left to complete ${w.number(c)}, and all of them ${listJoin(why)}. So ${both(x)}.`,
        );
        break;
      }
      case 'try': {
        const y = x.trial!;
        const as = y.as === 'sea' ? `were part of the ${t.shade}` : `belonged to ${/^[aeiou]/.test(t.isle) ? 'an' : 'a'} ${t.isle}`;
        const then = y.after ? `That would settle ${plural(y.after, 'more cell')}, and then ${w.broke(y.broke)}` : `Then ${w.broke(y.broke)}`;
        out.push(`What if ${w.name(y.cell)} ${as}? ${then}. So ${both(x)}.`);
        break;
      }
      case 'rest':
        out.push(
          x.land.length
            ? `All ${s.clues.length - s.clues.reduce<number>((a, v) => a + (v ?? 0), 0)} cells of the ${t.shade} are found, so what is left belongs to the ${t.isle}s: ${w.names(x.land)}.`
            : `Every ${t.isle} is complete, so everything else is ${t.shade}: ${w.isSea(x.sea)}.`,
        );
    }
  }
  return out;
}
