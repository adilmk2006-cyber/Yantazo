/** Hashi in words: names of islands, and the certain steps of a map as sentences. */
import { capitalize, listJoin, numberWord, plural, sum } from '../util';
import { gridCellName } from './entry';
import type { LinkBreak, LinkChange, LinkMap, LinkSpec, LinkStep } from './links';

/** What islands and bridges are called in a theme. */
export interface LinkWords {
  isle: string;
  link: string;
}

export function linkWords(s: LinkSpec, m: LinkMap, t: LinkWords) {
  const spot = (i: number) => gridCellName(s.islands[i].at, s.cols);
  /** "the 3 in R1C4" */
  const isle = (i: number) => `the ${s.islands[i].n} in ${spot(i)}`;
  const both = (k: number) => `between ${isle(m.pairs[k].a)} and ${isle(m.pairs[k].b)}`;
  const between = (k: number) => `between ${spot(m.pairs[k].a)} and ${spot(m.pairs[k].b)}`;
  /** "at least one bridge", "no bridge", … */
  const amount = (c: { lo: number; hi: number }) =>
    c.hi === 0 ? `no ${t.link}` : c.lo === 2 ? `two ${t.link}s` : c.lo === c.hi ? `exactly one ${t.link}` : c.lo === 1 ? `at least one ${t.link}` : `at most one ${t.link}`;
  /** "at least one bridge each to R1C4 and R3C1, and no bridge to R5C4", seen from island i. */
  const from = (i: number, changes: readonly LinkChange[]) => {
    const groups = new Map<string, string[]>();
    for (const c of changes) {
      const p = m.pairs[c.link];
      groups.set(amount(c), [...(groups.get(amount(c)) ?? []), spot(p.a === i ? p.b : p.a)]);
    }
    const parts = [...groups].map(([what, to]) => `${what}${to.length > 1 && !what.startsWith('no ') ? ' each' : ''} to ${listJoin(to, what.startsWith('no ') ? 'or' : 'and')}`);
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}` : parts[0];
  };
  const pair = (c: LinkChange) => `there ${c.lo === 2 ? 'are' : 'is'} ${amount(c)} ${between(c.link)}`;
  const broke = (b: LinkBreak) =>
    ({
      short: `${isle(b.at)} could not get all its ${t.link}s`,
      over: `${isle(b.at)} would get too many ${t.link}s`,
      cut: `the part around ${isle(b.at)} would be cut off`,
      lone: `the group around ${isle(b.at)} would be complete without the other ${t.isle}s`,
    })[b.why];
  return { spot, isle, both, between, amount, from, pair, broke };
}

export function tellLinks(s: LinkSpec, m: LinkMap, steps: readonly LinkStep[], t: LinkWords): string[] {
  const w = linkWords(s, m, t);
  const lo = m.pairs.map(() => 0);
  const hi = m.pairs.map((p) => Math.min(2, s.islands[p.a].n, s.islands[p.b].n));
  let counted = 0;
  const out: string[] = [];
  for (const x of steps) {
    const c = x.changes[0];
    switch (x.kind) {
      case 'count': {
        const ks = m.around[x.at].filter((k) => k >= 0);
        const { n } = s.islands[x.at];
        const [has, room] = [sum(ks.map((k) => lo[k])), sum(ks.map((k) => hi[k]))];
        const me = capitalize(w.isle(x.at));
        const verdict = w.from(x.at, x.changes);
        if (has === n) {
          // nothing more goes anywhere: no bridge where there was none, no second one where there is one
          const to = (most: number) => x.changes.filter((y) => y.hi === most).map((y) => w.spot(m.pairs[y.link].a === x.at ? m.pairs[y.link].b : m.pairs[y.link].a));
          const no = [...(to(0).length ? [`no ${t.link} to ${listJoin(to(0), 'or')}`] : []), ...(to(1).length ? [`no second ${t.link} to ${listJoin(to(1), 'or')}`] : [])];
          out.push(`${me} has ${n === 1 ? `its ${t.link}` : `all its ${n} ${t.link}s`} already, so it has ${listJoin(no)}.`);
        } else if (ks.length === 1) out.push(`${me} has only one neighbour, so it has ${verdict}.`);
        else if (room === n && n === 1) out.push(`${me} has only one place left for its ${t.link}, so it has ${verdict}.`);
        else if (room === n) out.push(`${me} has room for exactly ${plural(n, t.link)}, so it needs them all: it has ${verdict}.`);
        else if (x.changes.some((y) => y.lo > y.was[0]))
          out.push(
            ++counted > 2
              ? `${me} has room for only ${plural(room, t.link)}, so it has ${verdict}.`
              : `${me} has room for only ${plural(room, t.link)}: at most ${listJoin(ks.filter((k) => hi[k]).map((k) => `${numberWord(hi[k])} to ${w.spot(m.pairs[k].a === x.at ? m.pairs[k].b : m.pairs[k].a)}`))}. To reach ${n}, it has ${verdict}.`,
          );
        else out.push(`${me} needs only ${plural(n - has, `more ${t.link}`)}, so it has ${verdict}.`);
        break;
      }
      case 'block':
        out.push(`The ${t.link} ${w.between(x.at)} is in the way: ${listJoin(x.changes.map(w.pair))}.`);
        break;
      case 'lone': {
        const p = m.pairs[x.at];
        const two = m.around[p.a].concat(m.around[p.b]).every((k) => k < 0 || k === x.at || !lo[k]);
        const more = c.hi === 1 ? `Two ${t.link}s` : `A ${t.link}`;
        out.push(
          `${more} ${w.both(x.at)} would ${two ? `use up both numbers and leave the other ${t.isle}s out` : `complete the whole group they belong to and leave the other ${t.isle}s out`}. So ${w.pair(c)}.`,
        );
        break;
      }
      case 'cut':
        out.push(`Without a ${t.link} ${w.both(x.at)} the map would fall into two parts. So ${w.pair(c)}.`);
        break;
      case 'ways':
        out.push(
          x.ways === 1
            ? `There is only one way left to complete ${w.isle(x.at)} without closing a group too early. So it has ${w.from(x.at, x.changes)}.`
            : `There are ${x.ways} ways left to complete ${w.isle(x.at)} without closing a group too early. In all of them it has ${w.from(x.at, x.changes)}.`,
        );
        break;
      case 'try': {
        const y = x.trial!;
        const what = y.more ? (y.than ? `were two ${t.link}s` : `were a ${t.link}`) : y.than === 2 ? `were not two ${t.link}s` : `were no ${t.link}`;
        out.push(`What if there ${what} ${w.both(x.at)}? ${y.after ? `After ${plural(y.after, 'more certain step')}, ` : 'Then '}${w.broke(y.broke)}. So ${w.pair(c)}.`);
      }
    }
    for (const y of x.changes) [lo[y.link], hi[y.link]] = [y.lo, y.hi];
  }
  return out;
}
