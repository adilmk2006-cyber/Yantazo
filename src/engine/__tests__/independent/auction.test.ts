/**
 * Independent ground truth for 12.1 auctions (`game.auction`).
 *
 * Reads only what the player sees: the printed facts, the bars, the table, the
 * prompt and the options. Every sale is played out here by a small auctioneer
 * that knows nothing about the engine: it opens envelopes, or calls prices one
 * by one. Then:
 *  - exactly one option is true, and it is the marked one;
 *  - for "what should you bid", all four options are played against every
 *    possible best other bid, and only the marked one is never beaten;
 *  - tier-4 averages come from walking through every case and paying out;
 *  - no wrong option's explanation contradicts the sale;
 *  - over the sample each kind of question and each kind of result occurs.
 */
import { describe, expect, it } from 'vitest';
import type { BidsVisual, Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

const PER_TIER = Math.max(20, Number(process.env.MV_SEEDS ?? 40));

const money = (s: string) => Number(/£(\d+)/.exec(s)![1]);
const facts = (p: Puzzle) => listItems(p).join(' ');
function bars(p: Puzzle): BidsVisual {
  for (const b of p.display.blocks) if (b.type === 'visual' && b.visual.kind === 'bids') return b.visual;
  throw new Error('no bars');
}
const bidders = (p: Puzzle) => bars(p).rows.map((r) => ({ name: r.name, amount: r.amount! }));
type Bidder = { name: string; amount: number };

/** Open the envelopes from the highest amount downwards. */
function envelopes(all: Bidder[], ownBid: boolean, reserve = 0): { name: string; price: number } | null {
  const pile = [...all];
  const take = () => {
    let at = 0;
    pile.forEach((b, i) => {
      if (b.amount > pile[at].amount) at = i;
    });
    return pile.splice(at, 1)[0];
  };
  const first = take();
  const second = take();
  if (first.amount === second.amount) throw new Error('tie');
  if (first.amount < reserve) return null;
  return { name: first.name, price: ownBid ? first.amount : second.amount > reserve ? second.amount : reserve };
}
/** Call prices until one hand is left. */
function hands(all: Bidder[], start: number, step: number): { name: string; price: number } {
  let up = all;
  let price = start;
  while ((up = up.filter((b) => b.amount >= price)).length > 1) price += step;
  if (up.length === 0) throw new Error('no winner');
  return { name: up[0].name, price };
}
const calls = (text: string) => {
  const m = /starts at £(\d+) and goes up £(\d+) at a time/.exec(text)!;
  return { start: Number(m[1]), step: Number(m[2]) };
};
const ownBid = (text: string) => {
  const own = text.includes('the winner pays their own bid');
  const next = text.includes('the winner pays only the second-highest bid') || text.includes('the winner pays the second-highest bid or the reserve price');
  if (own === next) throw new Error('the paying rule is unclear');
  return own;
};
const said = (s: { name: string; price: number } | null) => (s ? `${s.name} wins and pays £${s.price}` : 'Nobody wins, and it is not sold');

/** Every way `n` people can each draw one of `items`. */
function* cases(n: number, items: number[]): Generator<number[]> {
  for (let k = 0; k < items.length ** n; k++) {
    let x = k;
    yield Array.from({ length: n }, () => {
      const v = items[x % items.length];
      x = Math.floor(x / items.length);
      return v;
    });
  }
}
const COUNT: Record<string, number> = { two: 2, three: 3, four: 4 };

/** The answer worked out from the page: a text for choices, a number otherwise. */
function solve(p: Puzzle): { kind: string; answer: string | number } {
  const t = facts(p);
  const q = p.prompt;
  if (/seller has announced a reserve/.test(t)) return { kind: 'reserve', answer: said(envelopes(bidders(p), ownBid(t), money(/reserve price of £\d+/.exec(t)![0]))) };
  if (/but you bid £/.test(t)) {
    const m = /is worth £(\d+) to you, but you bid £(\d+) instead/.exec(t)!;
    const [value, bid] = [Number(m[1]), Number(m[2])];
    const others = bidders(p).filter((b) => b.name !== 'You');
    expect(bidders(p).find((b) => b.name === 'You')!.amount).toBe(bid);
    const gain = (mine: number) => {
      const s = envelopes([...others, { name: 'You', amount: mine }], ownBid(t))!;
      return s.name === 'You' ? value - s.price : 0;
    };
    const d = gain(bid) - gain(value);
    expect(d).toBeLessThanOrEqual(0);
    return { kind: d === 0 ? 'change: same' : 'change: worse', answer: d === 0 ? 'It made no difference' : `£${-d} worse off` };
  }
  if (/two kinds of sale/.test(t)) {
    const { start, step } = calls(t);
    const [a, b] = [hands(bidders(p), start, step), envelopes(bidders(p), ownBid(t))!];
    expect(a.name).toBe(b.name);
    return { kind: 'versus', answer: a.price - b.price };
  }
  if (/what one is worth to each bidder/.test(t)) {
    const n = COUNT[/The (two|three) highest bids win one each/.exec(t)![1]];
    const pile = bidders(p).sort((x, y) => y.amount - x.amount);
    const [won, lost] = [pile.slice(0, n), pile.slice(n)];
    const price = lost[0].amount;
    if (/gains? of all the winners|every winner|winners gain altogether/.test(q)) return { kind: 'items: all gains', answer: won.reduce((s, b) => s + b.amount - price, 0) };
    if (/seller|in total/.test(q)) return { kind: 'items: money', answer: won.length * price };
    const one = won.filter((b) => q.includes(b.name));
    expect(one).toHaveLength(1);
    return { kind: 'items: one gain', answer: one[0].amount - price };
  }
  if (/each make their own estimate/.test(t)) {
    const n = COUNT[/(Two|Three|Four) bidders/.exec(t)![1].toLowerCase()];
    const e = money(/£\d+ too high/.exec(t)![0]);
    const errors = t.includes('exactly right') ? [-e, 0, e] : [-e, e];
    const cut = /below their own estimate|off their own estimate|lower their own estimate/.test(q);
    // pay out every case for an item really worth 1000
    let sum = 0;
    let all = 0;
    for (const c of cases(n, errors)) {
      const bids = c.map((x) => 1000 + x).sort((x, y) => x - y);
      sum += 1000 - (cut || ownBid(t) ? bids[n - 1] : bids[n - 2]);
      all++;
    }
    const mean = sum / all;
    expect(Number.isInteger(mean)).toBe(true);
    if (cut) return { kind: 'cut', answer: -mean };
    return {
      kind: mean < 0 ? 'curse: loses' : mean > 0 ? 'curse: gains' : 'curse: even',
      answer: mean < 0 ? `The winner loses £${-mean} on average` : mean > 0 ? `The winner gains £${mean} on average` : 'The winner breaks even on average',
    };
  }
  if (/equally likely to be worth/.test(t)) {
    const n = COUNT[/There are (two|three) bidders/.exec(t)![1]];
    const values = [.../equally likely to be worth (.*?), whatever/.exec(t)![1].matchAll(/£(\d+)/g)].map((m) => Number(m[1]));
    const prices = [...cases(n, values)].map((c) => c.sort((x, y) => x - y)[n - 2]);
    return { kind: 'income', answer: prices.reduce((s, x) => s + x, 0) / prices.length };
  }
  if (/hand that goes down stays down/.test(t)) {
    const { start, step } = calls(t);
    const value = Number(/is worth exactly £(\d+) to you/.exec(t)![1]);
    let last = start;
    while (last + step < value) last += step;
    return { kind: 'stop', answer: `£${last}` };
  }
  if (/is worth exactly £/.test(t)) {
    expect(ownBid(t)).toBe(false);
    const value = Number(/is worth exactly £(\d+) to you/.exec(t)![1]);
    const options = p.interaction.type === 'choice' ? p.interaction.choices.map((c) => money(c.text!)) : [];
    const gain = (bid: number, other: number) => (bid > other ? value - other : bid === other ? (value - other) / 2 : 0);
    const safe = options.filter((b) => Array.from({ length: 200 }, (_, i) => i).every((o) => options.every((c) => gain(b, o) >= gain(c, o))));
    expect(safe).toHaveLength(1);
    return { kind: 'bid', answer: `£${safe[0]}` };
  }
  if (/starts at £/.test(t)) {
    const { start, step } = calls(t);
    return { kind: 'rising', answer: said(hands(bidders(p), start, step)) };
  }
  const s = envelopes(bidders(p), ownBid(t))!;
  if (/winner’s gain is/.test(t)) return { kind: 'gain', answer: bidders(p).find((b) => b.name === s.name)!.amount - s.price };
  return p.interaction.type === 'choice' ? { kind: ownBid(t) ? 'who: own bid' : 'who: second bid', answer: said(s) } : { kind: 'price', answer: s.price };
}

const puzzles = samplePuzzles('game.auction', PER_TIER);

describe('game.auction, solved from the page', () => {
  it('has puzzles at every tier', () => {
    for (const d of [1, 2, 3, 4]) expect(puzzles.filter((p) => p.difficulty === d).length).toBeGreaterThan(PER_TIER * 0.6);
  });
  it('the marked answer is the only true one', () => {
    for (const p of puzzles) {
      const { answer } = solve(p);
      if (p.interaction.type === 'choice') {
        const id = (p.answer as { correct: string }).correct;
        expect(
          p.interaction.choices.filter((c) => c.text === answer).map((c) => c.id),
          `${p.seed} ${answer}`,
        ).toEqual([id]);
      } else expect((p.answer as { value: number }).value, p.seed).toBe(answer);
    }
  });
  it('“is never called” is only said of prices that are not called', () => {
    for (const p of puzzles)
      for (const a of p.explanation.alternatives) {
        const m = /£(\d+) is never called/.exec(a.reason);
        if (!m) continue;
        const { start, step } = calls(facts(p));
        expect((Number(m[1]) - start) % step, p.seed).not.toBe(0);
      }
  });
  it('the explanation marks the true winner', () => {
    for (const p of puzzles) {
      const v = p.explanation.answerVisual;
      if (v?.kind !== 'bids' || !v.winners?.length || v.winners.length > 1) continue;
      const { answer } = solve(p);
      if (typeof answer === 'string' && answer.includes(' wins and pays ')) expect(answer.startsWith(v.rows[v.winners[0]].name), p.seed).toBe(true);
    }
  });
  it('every kind of question and result occurs', () => {
    const seen = new Set(puzzles.map((p) => solve(p).kind));
    const want = ['who: own bid', 'who: second bid', 'price', 'bid', 'stop', 'rising', 'gain', 'change: same', 'change: worse', 'reserve', 'versus', 'curse: loses', 'cut', 'income'];
    expect(want.filter((k) => !seen.has(k))).toEqual([]);
    expect([...seen].some((k) => k.startsWith('items'))).toBe(true);
  });
});
