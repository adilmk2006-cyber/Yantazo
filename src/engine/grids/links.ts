/**
 * Hashi (12.2): islands with numbers, joined along rows and columns by one or
 * two bridges to the next island. Every island has as many bridges as its
 * number says, bridges never cross, and all islands hang together.
 *
 * `settleLinks` works a map out with certain steps only, the easiest kind
 * first. It keeps, for every pair of neighbours, the fewest and the most
 * bridges that are still possible. Each kind of step has a level, and the
 * hardest one needed is the difficulty of the map:
 *  1. counting at one island, and bridges that block others;
 *  2. never joining two islands to each other only (1 and 1, or 2 and 2 with
 *     both bridges) while others are left out;
 *  3. the same for larger groups, pairs without which the map would fall
 *     apart, and all ways to complete one island;
 *  4. a what-if that breaks a rule within a few steps.
 */
import { range, sum } from '../util';

export interface LinkSpec {
  rows: number;
  cols: number;
  /** Islands in reading order: cell and number of bridges. */
  islands: { at: number; n: number }[];
}
export type LinkLevel = 1 | 2 | 3 | 4;
export type LinkBreak = { why: 'short' | 'over' | 'cut' | 'lone'; at: number };
/** New limits for the pair `link`: at least `lo` and at most `hi` bridges. */
export interface LinkChange {
  link: number;
  lo: number;
  hi: number;
  was: [number, number];
}
export interface LinkStep {
  kind: 'count' | 'block' | 'lone' | 'cut' | 'ways' | 'try';
  level: LinkLevel;
  /** The island (count, ways) or the pair (block, lone, cut, try) it is about. */
  at: number;
  changes: LinkChange[];
  /** ways: how many there are. */
  ways?: number;
  trial?: { link: number; more: boolean; than: number; after: number; broke: LinkBreak };
}
export interface LinkSolution {
  steps: LinkStep[];
  links: number[];
}
/** A what-if has to break within this many steps. */
export const LONGEST_CHAIN = 6;
/** Nobody goes through more ways to complete an island than this. */
const MOST_WAYS = 8;

export interface LinkMap {
  /** Pairs of neighbours, by island index; `cells` lie between them. */
  pairs: { a: number; b: number; across: boolean; cells: number[] }[];
  /** For every island its pairs [up, right, down, left], −1 for none. */
  around: number[][];
  /** For every pair the pairs that cross it. */
  crosses: number[][];
}

export function mapOf(s: Pick<LinkSpec, 'rows' | 'cols'> & { islands: readonly { at: number }[] }): LinkMap {
  const { cols } = s;
  const who = new Map(s.islands.map((x, i) => [x.at, i]));
  const pairs: LinkMap['pairs'] = [];
  const around = s.islands.map(() => [-1, -1, -1, -1]);
  s.islands.forEach(({ at }, a) => {
    for (const across of [true, false]) {
      const cells: number[] = [];
      const step = across ? 1 : cols;
      const end = across ? (Math.floor(at / cols) + 1) * cols : s.rows * cols;
      let x = at + step;
      while (x < end && !who.has(x)) {
        cells.push(x);
        x += step;
      }
      if (x >= end) continue;
      const b = who.get(x)!;
      around[a][across ? 1 : 2] = pairs.length;
      around[b][across ? 3 : 0] = pairs.length;
      pairs.push({ a, b, across, cells });
    }
  });
  const crosses = pairs.map((p) => pairs.flatMap((q, k) => (q.across !== p.across && q.cells.some((c) => p.cells.includes(c)) ? [k] : [])));
  return { pairs, around, crosses };
}

/** Groups of islands joined by pairs for which `is` holds. */
export function linkGroups(n: number, m: LinkMap, is: (pair: number) => boolean): { of: number[]; count: number } {
  const of = new Array<number>(n).fill(-1);
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (of[i] >= 0) continue;
    const list = [i];
    of[i] = count;
    for (const x of list)
      for (const k of m.around[x]) {
        if (k < 0 || !is(k)) continue;
        const y = m.pairs[k].a === x ? m.pairs[k].b : m.pairs[k].a;
        if (of[y] < 0) {
          of[y] = count;
          list.push(y);
        }
      }
    count++;
  }
  return { of, count };
}

/** Judges a set of bridges by the rules alone. */
export function judgeLinks(s: LinkSpec, links: readonly number[]): { done: boolean; built: number; total: number; has: number[]; right: number; groups: number; crossed: number[] } {
  const m = mapOf(s);
  const has = m.around.map((ks) => sum(ks.map((k) => (k < 0 ? 0 : (links[k] ?? 0)))));
  const right = s.islands.filter((x, i) => has[i] === x.n).length;
  const crossed = m.pairs.flatMap((_, k) => (links[k] && m.crosses[k].some((q) => links[q]) ? [k] : []));
  const groups = linkGroups(s.islands.length, m, (k) => (links[k] ?? 0) > 0).count;
  return {
    done: links.length === m.pairs.length && links.every((x) => x >= 0 && x <= 2) && right === s.islands.length && groups === 1 && !crossed.length,
    built: sum(links),
    total: sum(s.islands.map((x) => x.n)) / 2,
    has,
    right,
    groups,
    crossed,
  };
}

interface Work {
  s: LinkSpec;
  m: LinkMap;
  lo: number[];
  hi: number[];
}
type Found = Omit<LinkStep, 'level'>;
const own = (w: Work, i: number) => w.m.around[i].filter((k) => k >= 0);

function broken(w: Work): LinkBreak | null {
  const { s, m, lo, hi } = w;
  for (let i = 0; i < s.islands.length; i++) {
    const ks = own(w, i);
    if (sum(ks.map((k) => hi[k])) < s.islands[i].n) return { why: 'short', at: i };
    if (sum(ks.map((k) => lo[k])) > s.islands[i].n) return { why: 'over', at: i };
  }
  const g = linkGroups(s.islands.length, m, (k) => hi[k] > 0);
  if (g.count > 1) {
    // name an island of the smallest part
    const size = range(g.count).map((c) => g.of.filter((x) => x === c).length);
    const small = size.indexOf(Math.min(...size));
    return { why: 'cut', at: g.of.indexOf(small) };
  }
  const built = linkGroups(s.islands.length, m, (k) => lo[k] > 0);
  for (let c = 0; c < built.count; c++) {
    const isles = range(s.islands.length).filter((i) => built.of[i] === c);
    if (isles.length < s.islands.length && isles.every((i) => sum(own(w, i).map((k) => lo[k])) === s.islands[i].n)) return { why: 'lone', at: isles[0] };
  }
  return null;
}

const change = (w: Work, link: number, lo: number, hi: number): LinkChange => ({ link, lo, hi, was: [w.lo[link], w.hi[link]] });

/** Level 1: counting at one island, and bridges in the way of others. */
function* local(w: Work): Generator<Found> {
  const { s, m, lo, hi } = w;
  for (let k = 0; k < m.pairs.length; k++) {
    if (!lo[k]) continue;
    const shut = m.crosses[k].filter((q) => hi[q] > 0);
    if (shut.length) yield { kind: 'block', at: k, changes: shut.map((q) => change(w, q, 0, 0)) };
  }
  for (let i = 0; i < s.islands.length; i++) {
    const ks = own(w, i);
    const { n } = s.islands[i];
    const [least, most] = [sum(ks.map((k) => lo[k])), sum(ks.map((k) => hi[k]))];
    const changes = ks.flatMap((k) => {
      const l = Math.max(lo[k], n - (most - hi[k]));
      const h = Math.min(hi[k], n - (least - lo[k]));
      return l !== lo[k] || h !== hi[k] ? [change(w, k, l, h)] : [];
    });
    if (changes.length) yield { kind: 'count', at: i, changes };
  }
}

/** Would `extra` bridges per pair finish a group and leave other islands out? */
function closes(w: Work, extra: ReadonlyMap<number, number>): boolean {
  const { s, m, lo } = w;
  const v = (k: number) => Math.max(lo[k], extra.get(k) ?? 0);
  const g = linkGroups(s.islands.length, m, (k) => v(k) > 0);
  if (g.count === 1) return false;
  const start = m.pairs[[...extra.keys()][0]].a;
  return g.of.every((x, i) => x !== g.of[start] || sum(own(w, i).map(v)) === s.islands[i].n);
}

/** A bridge that would finish a group too early: of two islands (level 2), or of any size (level 3). */
function* lone(w: Work, two: boolean): Generator<Found> {
  const { m, lo, hi } = w;
  const single = (i: number) => own(w, i).every((k) => !lo[k]);
  for (let k = 0; k < m.pairs.length; k++) {
    const { a, b } = m.pairs[k];
    if (two && !(lo[k] ? [a, b].every((i) => own(w, i).every((q) => q === k || !lo[q])) : single(a) && single(b))) continue;
    for (let v = Math.max(1, lo[k] + 1); v <= hi[k]; v++)
      if (closes(w, new Map([[k, v]]))) {
        yield { kind: 'lone', at: k, changes: [change(w, k, lo[k], v - 1)] };
        break;
      }
  }
}

/** Level 3: larger groups, pairs that hold the map together, and all ways to complete one island. */
function wide(w: Work): Found | null {
  const { s, m, lo, hi } = w;
  const group = lone(w, false).next().value as Found | undefined;
  if (group) return group;
  for (let k = 0; k < m.pairs.length; k++)
    if (!lo[k] && hi[k] && linkGroups(s.islands.length, m, (q) => q !== k && hi[q] > 0).count > 1) return { kind: 'cut', at: k, changes: [change(w, k, 1, hi[k])] };
  let best: Found | null = null;
  for (let i = 0; i < s.islands.length; i++) {
    const ks = own(w, i).filter((k) => lo[k] < hi[k]);
    if (ks.length < 2) continue;
    const need = s.islands[i].n - sum(own(w, i).map((k) => (ks.includes(k) ? 0 : lo[k])));
    let all: number[][] = [[]];
    for (const k of ks) all = all.flatMap((x) => range(hi[k] - lo[k] + 1).map((d) => [...x, lo[k] + d]));
    all = all.filter((x) => sum(x) === need && !closes(w, new Map(ks.map((k, j) => [k, x[j]]))));
    if (!all.length || all.length > MOST_WAYS || (best && best.ways! <= all.length)) continue;
    const changes = ks.flatMap((k, j) => {
      const l = Math.min(...all.map((x) => x[j]));
      const h = Math.max(...all.map((x) => x[j]));
      return l !== lo[k] || h !== hi[k] ? [change(w, k, l, h)] : [];
    });
    if (changes.length) best = { kind: 'ways', at: i, ways: all.length, changes };
  }
  return best;
}

function put(w: Work, changes: readonly LinkChange[]) {
  for (const c of changes) [w.lo[c.link], w.hi[c.link]] = [c.lo, c.hi];
}

/** Level 4: the what-if that breaks soonest. */
function guess(w: Work): Found | null {
  const { m, lo, hi } = w;
  let best: Found | null = null;
  for (let k = 0; k < m.pairs.length; k++) {
    if (lo[k] === hi[k]) continue;
    for (const more of [true, false]) {
      const most = best ? best.trial!.after - 1 : LONGEST_CHAIN;
      const t: Work = { ...w, lo: lo.slice(), hi: hi.slice() };
      if (more) t.lo[k]++;
      else t.hi[k]--;
      let after = 0;
      let broke = broken(t);
      while (!broke) {
        const f = (local(t).next().value ?? lone(t, false).next().value) as Found | undefined;
        if (!f || ++after > most) break;
        put(t, f.changes);
        broke = broken(t);
      }
      if (!broke || after > most) continue;
      best = {
        kind: 'try',
        at: k,
        changes: [more ? change(w, k, lo[k], lo[k]) : change(w, k, hi[k], hi[k])],
        trial: { link: k, more, than: more ? lo[k] : hi[k], after, broke },
      };
      if (!after) return best;
    }
  }
  return best;
}

/** The certain steps that settle every pair, or null when that needs more than `upTo` or the map has no or several solutions. */
export function settleLinks(s: LinkSpec, upTo: LinkLevel = 4): LinkSolution | null {
  const m = mapOf(s);
  const w: Work = { s, m, lo: m.pairs.map(() => 0), hi: m.pairs.map((p) => Math.min(2, s.islands[p.a].n, s.islands[p.b].n)) };
  const steps: LinkStep[] = [];
  while (w.lo.some((x, k) => x !== w.hi[k])) {
    if (broken(w)) return null;
    let level: LinkLevel = 1;
    let f = (local(w).next().value ?? null) as Found | null;
    if (!f && upTo >= 2) [f, level] = [(lone(w, true).next().value ?? null) as Found | null, 2];
    if (!f && upTo >= 3) [f, level] = [wide(w), 3];
    if (!f && upTo >= 4) [f, level] = [guess(w), 4];
    if (!f) return null;
    put(w, f.changes);
    steps.push({ ...f, level });
  }
  return judgeLinks(s, w.lo).done ? { steps, links: w.lo } : null;
}
