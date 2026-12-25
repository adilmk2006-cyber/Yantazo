/**
 * Auctions with stated private values (12.1), in whole pounds: who wins, what
 * they pay, what a bid is worth, and how far the highest of several honest
 * estimates is off on average.
 */
import { range } from '../util';

export interface Sale {
  winner: number;
  price: number;
}

/** Bidders from the highest amount to the lowest. */
export const ranked = (amounts: readonly number[]): number[] => range(amounts.length).sort((a, b) => amounts[b] - amounts[a] || a - b);

/**
 * Sealed bids, all different. The highest wins and pays their own bid
 * ('first') or the next bid ('second'), but never less than the reserve.
 * Null when every bid is below the reserve.
 */
export function sealed(bids: readonly number[], pays: 'first' | 'second', reserve = 0): Sale | null {
  const [a, b] = ranked(bids);
  if (bids[a] === bids[b]) throw new Error('two highest bids');
  if (bids[a] < reserve) return null;
  return { winner: a, price: pays === 'first' ? bids[a] : Math.max(bids[b], reserve) };
}

export interface Call {
  price: number;
  /** Who still has a hand up at this price. */
  up: number[];
}

/**
 * A rising price: called out from `start` in steps, and everyone keeps a hand
 * up while the price is no more than their value. Sold as soon as one hand is
 * left. Null when the last hands go down together.
 */
export function rising(values: readonly number[], start: number, step: number): { calls: Call[]; sale: Sale | null } {
  const calls: Call[] = [];
  for (let price = start; ; price += step) {
    const up = range(values.length).filter((i) => values[i] >= price);
    calls.push({ price, up });
    if (up.length < 2) return { calls, sale: up.length ? { winner: up[0], price } : null };
  }
}

/** Identical items, one each to the highest bidders; every winner pays the highest losing bid. */
export function sameItems(bids: readonly number[], items: number): { winners: number[]; price: number } {
  const order = ranked(bids);
  return { winners: order.slice(0, items), price: bids[order[items]] };
}

/** Twice your profit in a second-price sale (a tie is settled by a coin, so halves can occur). */
export function twiceProfit(value: number, bid: number, bestOther: number): number {
  if (bid > bestOther) return 2 * (value - bestOther);
  return bid === bestOther ? value - bid : 0;
}

export interface Tally {
  /** Every value that can be the wanted one, from high to low, with the number of ways. */
  rows: { value: number; ways: number }[];
  ways: number;
  sum: number;
}

/** `n` people each draw one of `items`, all combinations equally likely: how often each value is the highest, or the second highest. */
export function tally(n: number, items: readonly number[], which: 'highest' | 'second'): Tally {
  const count = new Map<number, number>();
  const go = (left: number, drawn: number[]) => {
    if (left === 0) {
      const v = [...drawn].sort((a, b) => b - a)[which === 'highest' ? 0 : 1];
      count.set(v, (count.get(v) ?? 0) + 1);
      return;
    }
    for (const x of items) go(left - 1, [...drawn, x]);
  };
  go(n, []);
  const rows = [...count].map(([value, ways]) => ({ value, ways })).sort((a, b) => b.value - a.value);
  return { rows, ways: items.length ** n, sum: rows.reduce((s, r) => s + r.value * r.ways, 0) };
}
