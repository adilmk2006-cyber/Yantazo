/**
 * A second opinion on auctions, used by `game.auction`'s verify(): it lists
 * every possible outcome (or every possible bid) and keeps those that fit the
 * printed rule, instead of working the result out.
 */

/** Every (winner, price) pair that fits a sealed-bid rule; `null` stands for "not sold". */
export function outcomes(bids: readonly number[], pays: 'first' | 'second', reserve = 0): ({ winner: number; price: number } | null)[] {
  const out: ({ winner: number; price: number } | null)[] = [];
  const top = Math.max(...bids, reserve);
  if (bids.every((b) => b < reserve)) out.push(null);
  bids.forEach((own, winner) => {
    const others = bids.filter((_, i) => i !== winner);
    if (own < reserve || others.some((b) => b > own)) return;
    for (let price = 0; price <= top; price++) {
      const enough = price >= reserve && others.every((b) => price >= b);
      const fits = pays === 'first' ? price === own : enough && (price === reserve || others.includes(price));
      if (fits) out.push({ winner, price });
    }
  });
  return out;
}

/** Every (winner, price) at which a rising sale can stop: the winner can pay it, nobody else can, and one call earlier somebody else still could. */
export function stops(values: readonly number[], start: number, step: number): { winner: number; price: number }[] {
  const out: { winner: number; price: number }[] = [];
  values.forEach((v, winner) => {
    const others = values.filter((_, i) => i !== winner);
    for (let price = start; price <= v; price += step) {
      if (others.some((o) => o >= price)) continue;
      if (price === start || others.some((o) => o >= price - step)) out.push({ winner, price });
    }
  });
  return out;
}

/** Whole-pound bids up to `limit` that do at least as well as every other bid, whatever the best other bid is. */
export function safeBids(value: number, limit: number): number[] {
  const profit = (bid: number, other: number) => (bid < other ? 0 : (value - other) * (bid === other ? 0.5 : 1));
  const all = Array.from({ length: limit + 1 }, (_, i) => i);
  const best = all.map((other) => Math.max(...all.map((bid) => profit(bid, other))));
  return all.filter((bid) => all.every((other) => profit(bid, other) === best[other]));
}

/** Calls up to `limit` that are best as your last hand-up in a rising sale, whatever the strongest other bidder can pay. */
export function safeStops(value: number, start: number, step: number, limit: number): number[] {
  const calls: number[] = [];
  for (let p = start; p <= limit; p += step) calls.push(p);
  // you win at the first call the other cannot follow, if your hand is still up there
  const profit = (last: number, other: number) => {
    const at = calls.find((p) => p > other);
    return at !== undefined && at <= last ? value - at : 0;
  };
  const others = Array.from({ length: limit - start }, (_, i) => start + i);
  return calls.filter((a) => others.every((o) => calls.every((b) => profit(a, o) >= profit(b, o))));
}

/** The average highest (rank 1) or second highest (rank 2) of `n` equally likely draws, from how many draws are at most x. */
export function averageOf(n: number, items: readonly number[], rank: 1 | 2): number {
  const k = items.length;
  // P(the rank-th highest is at most x), with m of the k values at most x
  const atMost = (m: number) => {
    const all = (m / k) ** n;
    return rank === 1 ? all : all + n * ((k - m) / k) * (m / k) ** (n - 1);
  };
  return [...items].sort((a, b) => a - b).reduce((s, x, i) => s + x * (atMost(i + 1) - atMost(i)), 0);
}
