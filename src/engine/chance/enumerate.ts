/**
 * Brute-force ground truth for the Chance room (W5). Every answer is found by
 * walking the whole sample space — every die face, card, coin sequence,
 * family, colour choice, prize position and host action — with its weight,
 * never by the closed-form formula the explanation uses.
 *
 * Penney's game has no finite sample space; it is followed flip by flip as
 * probability mass over "last flips" states until all but 1e-12 of the mass
 * has been decided, and the unique simple fraction inside the resulting
 * bounds is returned.
 */
import type { Frac } from './frac';
import { frac } from './frac';

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export type Rank = (typeof RANKS)[number];

/** What is asked of a second card drawn without replacement after a first with the same property. */
export type CardProp = { kind: 'suit'; suit: Suit } | { kind: 'rank'; rank: Rank } | { kind: 'red' } | { kind: 'face' };

export type Scenario =
  | { mode: 'dice-sum'; target: number }
  | { mode: 'dice-atleast'; target: number }
  | { mode: 'coins-k'; n: number; k: number }
  | { mode: 'card-or'; suit: Suit; rank: Rank }
  | { mode: 'dice-extreme'; which: 'max' | 'min'; m: number }
  | { mode: 'second-card'; prop: CardProp }
  | { mode: 'at-least-one-six'; rolls: number; sides?: number }
  | { mode: 'both-given-one'; item: 'dice'; faces: number[] }
  | { mode: 'both-given-one'; item: 'cards'; prop: CardProp }
  | { mode: 'both-given-one'; item: 'coins' | 'children' }
  | { mode: 'monty'; doors: number; opened: number; host: 'knows' | 'random'; stay?: boolean }
  | { mode: 'both-given-specific'; item: 'children' | 'dice'; faces?: number[] }
  | { mode: 'collision'; people: number; colours: number }
  | { mode: 'penney'; a: string; b: string }
  | { mode: 'trait-boy'; trait: 'weekday' | 'month' | 'season' }
  | { mode: 'dice-cycle'; dice: number[][] }
  | { mode: 'sum-given-one'; face: number; target: number };

const DIE = [1, 2, 3, 4, 5, 6];

function deck() {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
}
type Card = ReturnType<typeof deck>[number];
function hasProp(c: Card, p: CardProp): boolean {
  if (p.kind === 'suit') return c.suit === p.suit;
  if (p.kind === 'rank') return c.rank === p.rank;
  if (p.kind === 'red') return c.suit === 'hearts' || c.suit === 'diamonds';
  return c.rank === 'J' || c.rank === 'Q' || c.rank === 'K';
}

/** Counts favourable / possible over equally likely outcomes. */
function count<T>(outcomes: Iterable<T>, possible: (o: T) => boolean, favourable: (o: T) => boolean): Frac {
  let p = 0;
  let f = 0;
  for (const o of outcomes) {
    if (!possible(o)) continue;
    p++;
    if (favourable(o)) f++;
  }
  return frac(f, p);
}

function* rolls(n: number, sides = 6): Generator<number[]> {
  const cur = new Array<number>(n).fill(1);
  for (;;) {
    yield cur.slice();
    let k = 0;
    while (k < n && cur[k] === sides) cur[k++] = 1;
    if (k === n) return;
    cur[k]++;
  }
}

function* flips(n: number): Generator<boolean[]> {
  for (let m = 0; m < 1 << n; m++) yield Array.from({ length: n }, (_, k) => ((m >> k) & 1) === 1);
}

/** Children as (boy?, birth-trait index) for the older and the younger; traits are equally likely. */
function* families(traits: number): Generator<{ boy: boolean; t: number }[]> {
  for (const b1 of [true, false]) for (let t1 = 0; t1 < traits; t1++) for (const b2 of [true, false]) for (let t2 = 0; t2 < traits; t2++) yield [
    { boy: b1, t: t1 },
    { boy: b2, t: t2 },
  ];
}

function subsets<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const [first, ...rest] = items;
  return [...subsets(rest, k - 1).map((s) => [first, ...s]), ...subsets(rest, k)];
}

/** Weighted walk over prize, first pick, the host's doors and the door switched to (or staying put). */
function monty(doors: number, opened: number, host: 'knows' | 'random', stay = false): Frac {
  let possibleN = 0;
  let possibleD = 1;
  let winN = 0;
  let winD = 1;
  const addTo = (which: 'p' | 'w', n: number, d: number) => {
    // exact accumulation of n/d into the running sum
    if (which === 'p') {
      const f = frac(possibleN * d + n * possibleD, possibleD * d);
      possibleN = f.n;
      possibleD = f.d;
    } else {
      const f = frac(winN * d + n * winD, winD * d);
      winN = f.n;
      winD = f.d;
    }
  };
  const all = Array.from({ length: doors }, (_, i) => i);
  for (const prize of all)
    for (const pick of all) {
      // host's possible choices of doors to open, each equally likely
      const allowed = all.filter((d) => d !== pick && (host === 'random' || d !== prize));
      const choices = subsets(allowed, opened);
      for (const shown of choices) {
        if (shown.includes(prize)) continue; // the host revealed the prize: not what we observed
        const closed = stay ? [pick] : all.filter((d) => d !== pick && !shown.includes(d));
        for (const to of closed) {
          // weight: 1/doors · 1/doors · 1/choices · 1/closed
          const d = doors * doors * choices.length * closed.length;
          addTo('p', 1, d);
          if (to === prize) addTo('w', 1, d);
        }
      }
    }
  return frac(winN * possibleD, winD * possibleN);
}

/** P(pattern a shows up before pattern b) in fair coin flips, by following the mass flip by flip. */
function penney(a: string, b: string): Frac {
  const L = Math.max(a.length, b.length);
  let mass = new Map<string, number>([['', 1]]);
  let wonA = 0;
  let wonB = 0;
  for (let step = 0; step < 4000 && [...mass.values()].reduce((x, y) => x + y, 0) > 1e-12; step++) {
    const next = new Map<string, number>();
    for (const [tail, p] of mass)
      for (const f of ['H', 'T']) {
        const s = tail + f;
        if (s.endsWith(a)) wonA += p / 2;
        else if (s.endsWith(b)) wonB += p / 2;
        else {
          const keep = s.slice(-(L - 1));
          next.set(keep, (next.get(keep) ?? 0) + p / 2);
        }
      }
    mass = next;
  }
  const left = 1 - wonA - wonB;
  // the one fraction with a small denominator inside [wonA, wonA + left]
  for (let d = 1; d <= 1000; d++) {
    const n = Math.round(wonA * d);
    if (n / d >= wonA - 1e-9 && n / d <= wonA + left + 1e-9) return frac(n, d);
  }
  throw new Error('no simple fraction fits');
}

const TRAITS = { weekday: 7, month: 12, season: 4 } as const;

export function chanceTruth(s: Scenario): Frac {
  switch (s.mode) {
    case 'dice-sum':
      return count(rolls(2), () => true, (r) => r[0] + r[1] === s.target);
    case 'dice-atleast':
      return count(rolls(2), () => true, (r) => r[0] + r[1] >= s.target);
    case 'coins-k':
      return count(flips(s.n), () => true, (f) => f.filter(Boolean).length === s.k);
    case 'card-or':
      return count(deck(), () => true, (c) => c.suit === s.suit || c.rank === s.rank);
    case 'dice-extreme':
      return count(rolls(2), () => true, (r) => (s.which === 'max' ? Math.max(...r) : Math.min(...r)) === s.m);
    case 'second-card': {
      const cards = deck();
      const pairs = cards.flatMap((x, i) => cards.filter((_, j) => j !== i).map((y) => [x, y] as const));
      return count(pairs, ([x]) => hasProp(x, s.prop), ([, y]) => hasProp(y, s.prop));
    }
    case 'at-least-one-six': {
      const top = s.sides ?? 6;
      return count(rolls(s.rolls, top), () => true, (r) => r.includes(top));
    }
    case 'both-given-one': {
      if (s.item === 'cards') {
        const cards = deck();
        const pairs = cards.flatMap((x, i) => cards.filter((_, j) => j !== i).map((y) => [x, y] as const));
        const prop = s.prop;
        return count(pairs, ([x, y]) => hasProp(x, prop) || hasProp(y, prop), ([x, y]) => hasProp(x, prop) && hasProp(y, prop));
      }
      if (s.item === 'dice') {
        const f = new Set(s.faces);
        return count(rolls(2), (r) => r.some((x) => f.has(x)), (r) => r.every((x) => f.has(x)));
      }
      return count(flips(2), (c) => c.some(Boolean), (c) => c.every(Boolean));
    }
    case 'both-given-specific': {
      if (s.item === 'dice') {
        const f = new Set(s.faces ?? [6]);
        return count(rolls(2), (r) => f.has(r[0]), (r) => f.has(r[0]) && f.has(r[1]));
      }
      return count(families(1), (k) => k[0].boy, (k) => k[0].boy && k[1].boy);
    }
    case 'trait-boy': {
      const t = TRAITS[s.trait];
      return count(families(t), (k) => k.some((c) => c.boy && c.t === 0), (k) => k[0].boy && k[1].boy);
    }
    case 'monty':
      return monty(s.doors, s.opened, s.host, s.stay);
    case 'collision': {
      const { people, colours } = s;
      let all = 0;
      let shared = 0;
      const pick = new Array<number>(people).fill(0);
      for (;;) {
        all++;
        let seen = 0;
        let clash = false;
        for (const c of pick) {
          if (seen & (1 << c)) clash = true;
          seen |= 1 << c;
        }
        if (clash) shared++;
        let k = 0;
        while (k < people && pick[k] === colours - 1) pick[k++] = 0;
        if (k === people) break;
        pick[k]++;
      }
      return frac(shared, all);
    }
    case 'penney':
      return penney(s.a, s.b);
    case 'sum-given-one':
      return count(rolls(2), (r) => r.includes(s.face), (r) => r[0] + r[1] >= s.target);
    case 'dice-cycle': {
      // P(die 0 beats die 1): every pair of faces
      const [x, y] = s.dice;
      let wins = 0;
      for (const p of x) for (const q of y) if (p > q) wins++;
      return frac(wins, x.length * y.length);
    }
  }
}

export { DIE };
