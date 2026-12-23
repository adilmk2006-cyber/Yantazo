/**
 * G3 — the pirate game, by backward induction. Pirates are ranked by
 * seniority (0 = the captain, A). The most senior pirate still aboard
 * proposes how to split the coins; everyone aboard votes. If the vote
 * passes, that is the split; if not, the proposer goes overboard and the
 * next pirate proposes.
 *
 * Preferences, stated in every prompt: first, stay alive; second, get as
 * many coins as possible; third, when it makes no difference to their gold,
 * vote to throw the proposer overboard. A proposer always votes for their
 * own plan.
 *
 * Voting rules: 'half' — the plan passes with at least half the votes
 * (the proposer's vote breaks a tie); 'majority' — it needs more than half.
 *
 * `induce` works up from one pirate, buying the cheapest votes at each
 * stage; `bruteForce` (small games only) tries every possible split at every
 * stage. A stage is `ambiguous` when the proposer could buy different votes
 * at the same price — the generator never asks about such games.
 */
export type VoteRule = 'half' | 'majority';

export interface StageResult {
  /** Pirates aboard at this stage: indices from `first` to N − 1. */
  first: number;
  /** Coins each pirate ends with if play starts here (0 for pirates no longer aboard). */
  gold: number[];
  /** Who is still alive at the end, if play starts here. */
  alive: boolean[];
  /** Did the proposer at this stage survive (their plan passed)? */
  passes: boolean;
  /** The proposer's plan (indices `first`..), if it passes. */
  plan: number[] | null;
  /** Votes needed, including the proposer's own. */
  need: number;
  /** Pirates whose votes were bought (paid more than nothing or saved from going overboard). */
  bought: number[];
  ambiguous: boolean;
}

export const votesNeeded = (aboard: number, rule: VoteRule) => (rule === 'half' ? Math.ceil(aboard / 2) : Math.floor(aboard / 2) + 1);

/** Does voter v vote yes to giving them `offer`, against what happens if the proposer goes overboard? */
export function votesYes(offer: number, cont: StageResult, v: number): boolean {
  if (!cont.alive[v]) return true; // would go overboard later: survival comes first
  return offer > cont.gold[v]; // equal gold: prefers to throw the proposer overboard
}

/** Backward induction: results for every stage, index = number of pirates aboard (1..N). */
export function induce(N: number, coins: number, rule: VoteRule): StageResult[] {
  const out: StageResult[] = [];
  for (let n = 1; n <= N; n++) {
    const first = N - n;
    const need = votesNeeded(n, rule);
    if (n === 1) {
      const gold = Array(N).fill(0);
      gold[first] = coins;
      const alive = Array.from({ length: N }, (_, i) => i >= first);
      out[1] = { first, gold, alive, passes: true, plan: [coins], need, bought: [], ambiguous: false };
      continue;
    }
    const cont = out[n - 1];
    const voters = Array.from({ length: n - 1 }, (_, i) => first + 1 + i);
    // cheapest votes first; ties broken by seniority only for listing — ties at the margin make the stage ambiguous
    const cost = (v: number) => (cont.alive[v] ? cont.gold[v] + 1 : 0);
    const order = [...voters].sort((a, b) => cost(a) - cost(b) || a - b);
    const k = need - 1;
    const chosen = order.slice(0, k);
    const total = chosen.reduce((s, v) => s + cost(v), 0);
    const marginal = k > 0 ? cost(order[k - 1]) : 0;
    const ambiguous = cont.ambiguous || (k < order.length && k > 0 && marginal > 0 && cost(order[k]) === marginal);
    if (total <= coins) {
      const gold = Array(N).fill(0);
      chosen.forEach((v) => (gold[v] = cost(v)));
      gold[first] = coins - total;
      const alive = Array.from({ length: N }, (_, i) => i >= first);
      out[n] = { first, gold, alive, passes: true, plan: gold.slice(first), need, bought: chosen.filter((v) => cost(v) > 0 || !cont.alive[v]), ambiguous };
    } else {
      out[n] = { first, gold: cont.gold.slice(), alive: cont.alive.map((a, i) => (i === first ? false : a)), passes: false, plan: null, need, bought: [], ambiguous: cont.ambiguous };
    }
  }
  return out;
}

/** Every way to split `coins` among `n` pirates. */
function* splits(coins: number, n: number): Generator<number[]> {
  if (n === 1) {
    yield [coins];
    return;
  }
  for (let a = coins; a >= 0; a--) for (const rest of splits(coins - a, n - 1)) yield [a, ...rest];
}

/** Brute force for small games: at every stage try every split, count the votes, keep the proposer's best passing plan. */
export function bruteForce(N: number, coins: number, rule: VoteRule): StageResult[] {
  const out: StageResult[] = [];
  for (let n = 1; n <= N; n++) {
    const first = N - n;
    const need = votesNeeded(n, rule);
    const cont = out[n - 1];
    let best: number[] | null = null;
    let ties = 0;
    for (const plan of splits(coins, n)) {
      let yes = 1;
      for (let i = 1; i < n; i++) if (n === 1 || votesYes(plan[i], cont, first + i)) yes++;
      if (yes < need) continue;
      if (!best || plan[0] > best[0]) {
        best = plan;
        ties = 0;
      } else if (plan[0] === best[0]) ties++;
    }
    if (best) {
      const gold = Array(N).fill(0);
      best.forEach((g, i) => (gold[first + i] = g));
      out[n] = { first, gold, alive: Array.from({ length: N }, (_, i) => i >= first), passes: true, plan: best, need, bought: [], ambiguous: ties > 0 || (cont?.ambiguous ?? false) };
    } else out[n] = { first, gold: cont.gold.slice(), alive: cont.alive.map((a, i) => (i === first ? false : a)), passes: false, plan: null, need, bought: [], ambiguous: cont.ambiguous };
  }
  return out;
}

export const PIRATES = ['A', 'B', 'C', 'D', 'E', 'F'];
