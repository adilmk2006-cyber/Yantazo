/** Star Battle in words: names of rows, columns and regions, and the certain steps of a board as sentences. */
import { capitalize, listJoin, plural } from '../util';
import { gridCellName } from './entry';
import type { StarSpec, StarStep, Unit } from './stars';

/** What stars and regions are called in a theme. */
export interface StarWords {
  star: string;
  area: string;
  areas: string;
}
export const areaLetter = (k: number) => String.fromCharCode(65 + k);

export function starWords(s: StarSpec, t: StarWords) {
  const spot = (i: number) => gridCellName(i, s.size);
  const spots = (is: readonly number[], conj = 'and') => listJoin(is.map(spot), conj);
  const noun = (u: Unit) => ({ row: 'row', col: 'column', region: t.area })[u.kind];
  const nouns = (u: Unit) => ({ row: 'rows', col: 'columns', region: t.areas })[u.kind];
  const id = (u: Unit) => (u.kind === 'region' ? areaLetter(u.at) : String(u.at + 1));
  /** "sector B", "row 3" */
  const unit = (u: Unit) => `${noun(u)} ${id(u)}`;
  /** "sectors B and D" */
  const units = (us: readonly Unit[]) => (us.length === 1 ? unit(us[0]) : `${nouns(us[0])} ${listJoin(us.map(id))}`);
  return { spot, spots, unit, units, nouns };
}

/** What “ruled out” means, said once before the steps. */
export const ruleOut = (t: StarWords) => `Each ${t.star} rules out the rest of its row, its column and its ${t.area}, and every cell that touches it.`;

export function tellStars(s: StarSpec, steps: readonly StarStep[], t: StarWords): string[] {
  const w = starWords(s, t);
  const gone = (out: readonly number[]) => `${w.spots(out)} ${out.length === 1 ? 'is' : 'are'} ruled out`;
  return steps.map((x) => {
    switch (x.kind) {
      case 'star': {
        const u = x.of[0];
        const alone = u.kind === 'region' && s.regions.filter((r) => r === u.at).length === 1;
        return `${capitalize(w.unit(u))} ${alone ? 'is a single cell' : 'has only one place left'}, so there is a ${t.star} in ${w.spot(x.star!)}.`;
      }
      case 'within': {
        const [u, v] = [x.of[0], x.take![0]];
        return `All places left in ${w.unit(u)} are in ${w.unit(v)}, so the ${t.star} of ${w.unit(v)} is one of them, and ${gone(x.out)}.`;
      }
      case 'common':
        return `The ${t.star} of ${w.unit(x.of[0])} is in ${w.spots(x.left, 'or')}. ${x.left.length === 2 ? 'Either way' : 'Wherever it is'}, ${gone(x.out)}.`;
      case 'sets':
        return `All places left in ${w.units(x.of)} are in ${w.units(x.take!)}. ${x.of.length === 2 ? 'Two' : 'Three'} ${t.star}s for ${x.of.length === 2 ? 'two' : 'three'} ${w.nouns(x.take![0])}: nothing else fits there, so ${gone(x.out)}.`;
      case 'try': {
        const y = x.trial!;
        return `What if there were a ${t.star} in ${w.spot(y.cell)}? ${y.after ? `After ${plural(y.after, `more ${t.star}`)} with only one place left, ` : 'Then '}${w.unit(y.broke)} would have no place left. So ${gone(x.out)}.`;
      }
    }
  });
}
