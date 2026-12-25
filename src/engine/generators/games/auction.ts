/**
 * 12.1 — Auctions (Curiosity Wing, Games & Strategy). Every bidder knows what
 * the item is worth to them, in whole pounds, and every rule that matters is
 * printed.
 *
 * Tier 1: given sealed bids, who wins and what do they pay (their own bid, or
 * the second-highest)? Tier 2: what to bid when the second-highest bid is the
 * price, how long to keep a hand up in a rising sale, where a rising sale
 * stops, and the winner's gain. Tier 3: what a bid other than your value did
 * to you, a reserve price, several identical items, and the same bidders in
 * two kinds of sale. Tier 4: averages over every equally likely case — the
 * winner's curse, the cut that cancels it, and what a seller can expect.
 *
 * Where the winner pays their own bid, the bids are always given: how much to
 * shade a bid depends on beliefs about the others, so it is never asked.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { ChoiceSpec } from '../../generator';
import type { BidsVisual, Block, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Tally } from '../../games/auction';
import { ranked, rising, sameItems, sealed, tally, twiceProfit } from '../../games/auction';
import { averageOf, outcomes, safeBids, safeStops, stops } from '../../games/auctionCheck';
import type { Rng } from '../../rng';
import { capitalize, listJoin, numberWord, range, reject, sum, unique } from '../../util';
import { variant, wording } from '../../wording';

interface Theme {
  id: string;
  /** Sold once, worth a different amount to each bidder. */
  intro: string;
  item: string;
  /** Several identical ones. */
  many: string;
  /** Worth the same to everyone, but nobody knows how much. */
  mystery: string;
  names: string[];
}
/** Names within a theme start with different letters. */
const THEMES: Theme[] = [
  {
    id: 'gallery',
    intro: 'A small gallery is selling a painting.',
    item: 'the painting',
    many: 'identical prints',
    mystery: 'A gallery is selling a crate of unsorted old coins.',
    names: ['Ada', 'Bram', 'Chidi', 'Dana', 'Esme', 'Farid'],
  },
  {
    id: 'harbour',
    intro: 'A harbour town is selling an old rowing boat.',
    item: 'the boat',
    many: 'identical moorings',
    mystery: 'A harbour town is selling the cargo of a sunken barge, still under water.',
    names: ['Goran', 'Hana', 'Ivo', 'Jun', 'Kit', 'Lena'],
  },
  {
    id: 'market',
    intro: 'A flea market is selling an antique clock.',
    item: 'the clock',
    many: 'identical stalls',
    mystery: 'A flea market is selling a locked trunk that nobody has opened.',
    names: ['Milo', 'Nia', 'Otis', 'Priya', 'Quinn', 'Rosa'],
  },
  {
    id: 'orchard',
    intro: 'A farm is selling a prize pumpkin for charity.',
    item: 'the pumpkin',
    many: 'identical beehives',
    mystery: 'A farm is selling this autumn’s whole apple crop while it is still on the trees.',
    names: ['Sana', 'Tomas', 'Uma', 'Viktor', 'Wren', 'Yusuf'],
  },
];

type Question = 'who' | 'price' | 'bid' | 'stop' | 'rising' | 'gain' | 'change' | 'reserve' | 'items' | 'versus' | 'curse' | 'cut' | 'income';

interface AuctionHidden {
  q: Question;
  pays: 'first' | 'second';
  /** Bids or values, in the printed order. */
  amounts: number[];
  start?: number;
  step?: number;
  reserve?: number;
  items?: number;
  value?: number;
  /** Tier 4: how many bidders, and what each can draw. */
  n?: number;
  draws?: number[];
  [k: string]: unknown;
}

const POUNDS = (n: number) => `£${n}`;
const RULE = {
  first: 'The highest bid wins, and the winner pays their own bid.',
  second: 'The highest bid wins, but the winner pays only the second-highest bid.',
};
const SKILLS: Skill[] = ['numerical reasoning', 'hypothesis testing', 'abstract reasoning'];

/** `n` different amounts whose two highest are at least `gap` apart. */
function amountsFor(rng: Rng, n: number, lo: number, hi: number, gap = 2): number[] {
  for (let k = 0; k < 60; k++) {
    const xs = rng.sample(range(hi - lo + 1, lo), n);
    const [a, b] = ranked(xs);
    if (xs[a] - xs[b] >= gap) return xs;
  }
  reject('no such amounts');
}

const wins = (name: string, price: number) => `${name} wins and pays £${price}`;
const NOT_SOLD = 'Nobody wins, and it is not sold';

export const gameAuction: GeneratorDef = {
  id: 'game.auction',
  category: 'games',
  version: 1,
  family: 'Auctions',
  description: 'Sealed bids and rising prices: who wins, what they pay, when to bid exactly what it is worth to you, and why the highest estimate is usually too high.',
  weight: 1,
  candidates: 4,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const names = variant(w, [theme.names, [...theme.names].reverse()]);
    const q: Question =
      difficulty === 1
        ? rng.pick(['who', 'who', 'price'] as const)
        : difficulty === 2
          ? rng.pick(['bid', 'stop', 'rising', 'rising', 'gain'] as const)
          : difficulty === 3
            ? rng.pick(['change', 'change', 'reserve', 'items', 'versus'] as const)
            : rng.pick(['curse', 'curse', 'cut', 'income'] as const);

    let hidden: AuctionHidden;
    let facts: string[] = [];
    let prompt = '';
    let titles: string[];
    let right: ChoiceSpec | null = null;
    let wrong: ChoiceSpec[] = [];
    let value: number | null = null;
    let answerText = '';
    let ruleText = '';
    let steps: string[] = [];
    let hints: [string, string, string];
    let structure = '';
    let question: BidsVisual | null = null;
    let table: Block | null = null;
    let answerVisual: BidsVisual;
    const option = (text: string, reason?: string): ChoiceSpec => ({ key: text, text, reason });
    const bars = (title: string, amounts: readonly (number | null)[], more: Partial<BidsVisual> = {}, who: readonly string[] = names): BidsVisual => ({
      kind: 'bids',
      title,
      unit: 'pounds',
      rows: amounts.map((amount, i) => ({ name: who[i], amount })),
      ...more,
    });
    const sealedFact = 'The bids are sealed: everyone writes down one bid, and nobody sees the others.';

    if (q === 'who' || q === 'price') {
      const pays = rng.pick(['first', 'second', 'second'] as const);
      const n = rng.int(3, 5);
      const bids = amountsFor(rng, n, 18, 95, 3);
      const [a, b, c] = ranked(bids);
      const sale = sealed(bids, pays)!;
      hidden = { q, pays, amounts: bids };
      facts = [theme.intro, sealedFact, RULE[pays]];
      titles = ['Sealed envelopes', 'Going, going…', 'Open the bids', 'Who pays what?'];
      question = bars('The bids', bids);
      answerVisual = bars('The bids', bids, { winners: [a], marks: [{ at: sale.price, label: 'Price paid' }] });
      steps = [`The highest bid is ${names[a]}’s £${bids[a]}, so ${names[a]} wins.`];
      if (pays === 'second') steps.push(`The second-highest bid is ${names[b]}’s £${bids[b]}. That is the price, so ${names[a]} pays £${sale.price}.`);
      else steps.push(`In this sale the winner pays their own bid, so ${names[a]} pays £${sale.price}.`);
      ruleText = pays === 'second' ? 'The highest bid decides who wins; the next one down decides the price.' : 'The highest bid decides both who wins and the price.';
      hints = [
        'Two separate questions are hidden here: who gets the item, and which number is the price.',
        'Read the rule about paying once more. Not every sale charges the winner what they wrote down.',
        'Put the bids in order from high to low first. The order they are listed in means nothing.',
      ];
      if (q === 'who') {
        prompt = variant(w, ['Who wins, and what do they pay?', `Who takes ${theme.item} home, and for how much?`, 'The envelopes are opened. Who wins, and at what price?']);
        right = option(wins(names[a], sale.price));
        wrong =
          pays === 'second'
            ? [
                option(wins(names[a], bids[a]), `£${bids[a]} is ${names[a]}’s own bid. In this sale the winner pays the second-highest bid, £${bids[b]}.`),
                option(wins(names[b], bids[b]), `£${bids[b]} is the right price, but ${names[b]} did not win: ${names[a]} bid £${bids[a]}.`),
                option(wins(names[b], bids[c]), `${names[b]} has only the second-highest bid. It sets the price and does not win.`),
              ]
            : [
                option(wins(names[a], bids[b]), `Paying the second-highest bid is the rule of a different kind of sale. Here the winner pays their own bid, £${bids[a]}.`),
                option(wins(names[b], bids[b]), `${names[a]} bid more: £${bids[a]} against £${bids[b]}.`),
                option(wins(names[b], bids[a]), `£${bids[a]} is ${names[a]}’s bid, so ${names[a]} wins and pays it.`),
              ];
      } else {
        prompt = variant(w, ['How much does the winner pay, in pounds?', `What price is ${theme.item} sold for, in pounds?`, 'How many pounds does the winner hand over?']);
        value = sale.price;
        answerText = `£${sale.price}, paid by ${names[a]}`;
      }
      structure = `${q}|${pays}|n${n}`;
    } else if (q === 'bid') {
      const v = rng.int(8, 19) * 5;
      const [low, high] = [v - 5 * rng.int(2, 4), v + 5 * rng.int(2, 4)];
      const rumour = rng.chance(0.5);
      const far = rumour ? v - 5 * rng.int(5, 7) : rng.chance(0.5) ? high + 5 * rng.int(2, 4) : v - 5 * rng.int(5, 7);
      const n = rng.int(3, 5);
      const who = ['You', ...names.slice(0, n - 1)];
      hidden = { q, pays: 'second', amounts: [], value: v, options: [low, high, far] };
      facts = [
        theme.intro,
        sealedFact,
        `${RULE.second} If two bids tie for highest, a coin decides who wins.`,
        `${capitalize(theme.item)} is worth exactly £${v} to you. If you win, your gain is £${v} minus the price; if you do not, it is nothing.`,
        'You do not know what the others will bid, and you want the bid that is best for your gain.',
        ...(rumour ? [`A friend thinks that nobody else will bid more than £${far - 1}, but cannot be sure.`] : []),
      ];
      titles = ['What should you bid?', 'Your sealed bid', 'One envelope, one number', 'The honest bid?'];
      prompt = variant(w, [
        'Which bid does at least as well as every other bid, whatever the others write down?',
        'One of these bids never turns out worse than any of the others would have. Which one?',
        'Which bid is the best choice no matter what the others do?',
      ]);
      question = {
        kind: 'bids',
        title: 'What is known',
        unit: 'pounds',
        rows: [{ name: 'You', amount: v, note: 'worth to you' }, ...names.slice(0, n - 1).map((name) => ({ name, amount: null, note: 'sealed' }))],
      };
      const mid = (x: number, y: number) => Math.round((x + y) / 2);
      const under = (x: number, extra = '') => {
        const r = mid(x, v);
        return `${extra}Suppose the best other bid is £${r}. With £${x} you lose the sale; with £${v} you would pay £${r} and gain £${v - r}. A lower bid never makes a win cheaper, because you do not pay your own bid.`;
      };
      const over = (x: number) => {
        const r = mid(v, x);
        return `Suppose the best other bid is £${r}. With £${x} you win and pay £${r} for something worth £${v} to you, a loss of £${r - v}. In every other case £${v} does just as well.`;
      };
      right = option(POUNDS(v));
      wrong = [
        option(POUNDS(low), under(low)),
        option(POUNDS(high), over(high)),
        option(POUNDS(far), far > v ? over(far) : under(far, rumour ? 'If your friend is right, this wins at the same price as your full value would. If not, it can cost you the sale. ' : '')),
      ];
      ruleText = 'When the winner pays the second-highest bid, your own bid decides only whether you win, not what you pay. So bid exactly what it is worth to you.';
      steps = [
        `Your bid never appears in the price. It only decides between winning at the best other bid, and not winning.`,
        `If the best other bid is below £${v}, you want to win. Bidding less than £${v} risks missing that: against £${mid(low, v)}, a bid of £${low} gives up a gain of £${v - mid(low, v)}.`,
        `If the best other bid is above £${v}, you want to lose. Bidding more than £${v} risks winning: against £${mid(v, high)}, a bid of £${high} costs you £${mid(v, high) - v}.`,
        `£${v} wins in exactly the cases where winning is worth it.`,
      ];
      answerVisual = {
        kind: 'bids',
        title: 'Two cases that decide it',
        unit: 'pounds',
        rows: [
          { name: 'You', amount: v, note: 'your value and your bid' },
          { name: 'Best other bid', amount: mid(low, v), note: `you win and gain £${v - mid(low, v)}` },
          { name: 'Best other bid', amount: mid(v, high), note: 'you are glad to lose' },
        ],
        marks: [{ at: v, label: 'Worth to you' }],
      };
      hints = [
        'Which number do you pay if you win? Is it one that you wrote down?',
        'Test a bid below your value: is there a case where you would be sorry? Then test one above it.',
        'You are not guessing what the others will do. You want a bid that is right in every case.',
      ];
      structure = `bid|${rumour ? 'rumour' : far > v ? 'high' : 'low'}|n${who.length}`;
    } else if (q === 'stop') {
      const step = rng.pick([5, 10]);
      const start = step * rng.int(2, 4);
      const last = start + step * rng.int(3, 6);
      const v = last + rng.int(1, step - 1);
      hidden = { q, pays: 'second', amounts: [], value: v, start, step, options: [last + step, last - step, last - 2 * step] };
      facts = [
        theme.intro,
        `The price starts at £${start} and goes up £${step} at a time. At each price, everyone who is still in the sale keeps a hand up. A hand that goes down stays down.`,
        'As soon as only one hand is up, that bidder wins and pays the price just called. If the last hands go down together, nobody wins.',
        `${capitalize(theme.item)} is worth exactly £${v} to you. If you win, your gain is £${v} minus the price; if you do not, it is nothing.`,
        'You do not know how far the others will go.',
      ];
      titles = ['Hand up, hand down', 'When to stop', 'The price is rising', 'One more call?'];
      prompt = variant(w, [
        'What is the last price at which your hand should still be up, whatever the others do?',
        'Up to which called price should you stay in?',
        'If the others keep bidding, at which price is your hand up for the last time?',
      ]);
      question = {
        kind: 'bids',
        title: 'Before the sale',
        unit: 'pounds',
        rows: [
          { name: 'First price', amount: start },
          { name: 'Worth to you', amount: v },
        ],
      };
      right = option(POUNDS(last));
      wrong = [
        option(POUNDS(last + step), `If the last other hand goes down at £${last + step}, you win at that price and lose £${last + step - v}: it is worth only £${v} to you.`),
        option(POUNDS(last - step), `Too early. If everyone else drops out at £${last}, staying in wins ${theme.item} for £${last}, a gain of £${v - last}.`),
        option(POUNDS(last - 2 * step), `Far too early. If everyone else drops out at £${last - step}, staying in would gain you £${v - last + step}.`),
      ];
      ruleText = 'Stay in while the price is below what it is worth to you, and go no further.';
      steps = [
        `The prices called are £${start}, £${start + step}, £${start + 2 * step} and so on.`,
        `At £${last}, winning still gains you £${v - last}, so your hand stays up.`,
        `The next call is £${last + step}. Winning there would cost you £${last + step - v} more than it is worth to you, so your hand goes down.`,
        'What the others do changes when the sale ends, but not when you should stop.',
      ];
      answerVisual = {
        kind: 'bids',
        title: 'The calls around your value',
        unit: 'pounds',
        rows: [
          { name: 'Hand up', amount: last, note: `gain £${v - last} if you win here` },
          { name: 'Hand down', amount: last + step, note: `loss £${last + step - v} if you win here` },
        ],
        winners: [],
        marks: [{ at: v, label: 'Worth to you' }],
      };
      hints = [
        'Imagine that you win at some call. Are you happy with that price?',
        'Write down the prices that will be called, and compare each with what it is worth to you.',
        'Money already “spent” by staying in does not exist here. Only the price at the end counts.',
      ];
      structure = `stop|s${step}|k${(last - start) / step}|${(v - last) * 2 < step ? 'near' : 'far'}`;
    } else if (q === 'rising' || q === 'versus') {
      const step = rng.pick(q === 'versus' ? [5, 10] : [5, 10, 10]);
      const n = rng.int(3, 5);
      let values: number[] = [];
      let start = 0;
      let run: ReturnType<typeof rising> | null = null;
      for (let k = 0; k < 80 && !run?.sale; k++) {
        values = amountsFor(rng, n, 24, 98, 3);
        start = step * rng.int(2, 3);
        run = rising(values, start, step);
        if (run.calls.length < 4 || run.calls[0].up.length < 3 || (q === 'rising' && (run.sale?.price === values[ranked(values)[1]] + 1 || run.sale?.price === values[ranked(values)[0]]))) run = null;
      }
      if (!run?.sale) reject('no clean rising sale');
      const { price } = run.sale;
      const [a, b] = ranked(values);
      const before = run.calls[run.calls.length - 2];
      hidden = { q, pays: 'second', amounts: values, start, step };
      const risingFact = `The price starts at £${start} and goes up £${step} at a time. Everyone keeps a hand up while the price is no more than ${theme.item} is worth to them.`;
      const stopFact = 'As soon as only one hand is up, that bidder wins and pays the price just called.';
      const callSteps = run.calls.map((c, i) =>
        i === run.calls.length - 1
          ? `£${c.price}: only ${names[c.up[0]]}’s hand is up. Sold to ${names[c.up[0]]} for £${c.price}.`
          : `£${c.price}: ${listJoin(c.up.map((x) => names[x]))} ${c.up.length === 1 ? 'has a hand' : 'have their hands'} up.`,
      );
      if (q === 'rising') {
        facts = [theme.intro, 'The bars show what it is worth to each bidder. They all know only their own number.', risingFact, stopFact];
        titles = ['Hands up', 'The rising price', 'Last hand standing', 'Going, going…'];
        prompt = variant(w, ['Who wins, and what do they pay?', `Who gets ${theme.item}, and at what price does the sale stop?`, 'The auctioneer starts calling prices. How does it end?']);
        question = bars('Worth to each bidder', values);
        right = option(wins(names[a], price));
        wrong = [
          option(wins(names[a], values[a]), `${names[a]} would go as high as £${values[a]}, but never has to: the last rival drops out at £${price}.`),
          // when the value is itself a call, the next option says the same with the true reason
          ...((values[b] - start) % step === 0
            ? []
            : [option(wins(names[a], values[b]), `The price moves in steps of £${step}, and £${values[b]} is never called. The first call that ${names[b]} cannot follow is £${price}.`)]),
          option(
            wins(names[a], before.price),
            `At £${before.price}, ${listJoin(before.up.filter((x) => x !== a).map((x) => names[x]))} still ${before.up.length === 2 ? 'has a hand' : 'have their hands'} up, so the sale goes on.`,
          ),
          option(wins(names[b], before.price), `${names[a]} values it more and still has a hand up when ${names[b]} drops out.`),
        ].filter((o) => o.text !== right!.text);
        wrong = unique(wrong, (o) => o.key).slice(0, 4);
        if (wrong.length < 3) reject('options coincide');
        ruleText = 'In a rising sale the runner-up sets the price: it stops at the first call that the second-highest value cannot follow.';
        steps = callSteps.length > 6 ? ['The low values drop out one after another.', ...callSteps.slice(-4)] : callSteps;
        answerVisual = bars('Worth to each bidder', values, { winners: [a], marks: [{ at: price, label: 'Price paid' }] });
        hints = [
          'Go through the calls one by one, and see whose hand goes down at each.',
          'The winner does not pay what it is worth to them. The sale is over before that.',
          'Everything depends on the moment when the second-to-last hand goes down.',
        ];
        structure = `rising|n${n}|s${step}|c${Math.min(7, run.calls.length)}`;
      } else {
        value = price - values[b];
        if (value < 1) reject('no difference');
        facts = [
          theme.intro,
          'The bars show what it is worth to each bidder. The seller tries out two kinds of sale with the same bidders.',
          `Sale 1, rising price: ${risingFact} ${stopFact}`,
          `Sale 2, sealed bids: ${RULE.second} Everyone bids exactly what it is worth to them.`,
        ];
        titles = ['Two ways to sell', 'Same bidders, two sales', 'Which sale pays more?', 'The seller compares'];
        prompt = variant(w, [
          'How many pounds more does the seller get from the rising sale than from the sealed one?',
          'By how many pounds does sale 1 beat sale 2 for the seller?',
          'Work out the price in both sales. How much higher is the first, in pounds?',
        ]);
        question = bars('Worth to each bidder', values);
        ruleText = 'In both sales the second-highest value sets the price. The rising sale only rounds it up to the next call.';
        steps = [
          ...callSteps.slice(-2),
          `Sealed bids: the highest is ${names[a]}’s £${values[a]}, and the price is the second-highest, £${values[b]}.`,
          `£${price} − £${values[b]} = £${value}. The same person wins both times, and the runner-up decides both prices.`,
        ];
        answerText = `£${value} more`;
        answerVisual = bars('Worth to each bidder', values, {
          winners: [a],
          marks: [
            { at: values[b], label: 'Sealed price' },
            { at: price, label: 'Rising price' },
          ],
        });
        hints = [
          'Work out the two prices separately before you compare them.',
          'In the rising sale, find the first call that all but one of the bidders refuse.',
          'The same bidder settles the price in both sales, and it is not the winner.',
        ];
        structure = `versus|n${n}|s${step}|d${value * 2 <= step ? 'low' : 'high'}`;
      }
    } else if (q === 'gain') {
      const n = rng.int(3, 5);
      const values = amountsFor(rng, n, 24, 98, 4);
      const [a, b] = ranked(values);
      value = values[a] - values[b];
      if (values.includes(value)) reject('the gain is also one of the values');
      hidden = { q, pays: 'second', amounts: values };
      facts = [
        theme.intro,
        'The bars show what it is worth to each bidder.',
        sealedFact,
        RULE.second,
        'Everyone bids exactly what it is worth to them. The winner’s gain is what it is worth to them minus the price.',
      ];
      titles = ['The winner’s gain', 'A good deal?', 'What winning is worth', 'Paid less than it is worth'];
      prompt = variant(w, ['How large is the winner’s gain, in pounds?', `By how many pounds is ${theme.item} worth more to the winner than they pay?`, 'How many pounds better off is the winner?']);
      question = bars('Worth to each bidder', values);
      answerText = `£${value}, for ${names[a]}`;
      ruleText = 'The winner gains the distance between the two highest values.';
      steps = [
        `${names[a]} bids £${values[a]} and wins.`,
        `The price is the second-highest bid, ${names[b]}’s £${values[b]}.`,
        `It is worth £${values[a]} to ${names[a]}, who pays £${values[b]}: a gain of £${values[a]} − £${values[b]} = £${value}.`,
      ];
      answerVisual = bars('Worth to each bidder', values, { winners: [a], marks: [{ at: values[b], label: 'Price paid' }] });
      hints = [
        'Find the winner first, and then the price. They come from two different bidders.',
        'If the winner paid their own bid, there would be no gain at all.',
        'Only two of the bars matter. The rest could be anything lower.',
      ];
      structure = `gain|n${n}|${value > 20 ? 'wide' : value > 8 ? 'middle' : 'narrow'}`;
    } else if (q === 'change') {
      const v = rng.int(40, 80);
      const low = rng.chance(0.5);
      const gap = rng.int(9, 20);
      const bid = low ? v - gap : v + gap;
      const kind = rng.pick(['between', 'between', 'below', 'above'] as const);
      const [lo, hi] = [Math.min(bid, v), Math.max(bid, v)];
      const top = kind === 'between' ? rng.int(lo + 3, hi - 3) : kind === 'below' ? lo - rng.int(3, 12) : hi + rng.int(3, 12);
      const n = rng.int(2, 4);
      const others = rng.shuffle([top, ...rng.sample(range(Math.max(4, top - 24)), n - 1).map((x) => x + 10)]);
      if (others.filter((x) => x >= top).length > 1) reject('two best rivals');
      const diff = (twiceProfit(v, bid, top) - twiceProfit(v, v, top)) / 2;
      const who = ['You', ...names.slice(0, n)];
      hidden = { q, pays: 'second', amounts: [bid, ...others], value: v };
      facts = [
        theme.intro,
        sealedFact,
        RULE.second,
        `${capitalize(theme.item)} is worth £${v} to you, but you bid £${bid} instead. Your gain is £${v} minus the price if you win, and nothing if you do not.`,
        'The bars show all the bids after the envelopes were opened.',
      ];
      titles = ['Did it matter?', 'A bid you might regret', 'What did that cost you?', 'After the envelopes'];
      prompt = variant(w, [
        `How did you do, compared with bidding £${v}?`,
        `Suppose you had bid your true value, £${v}. What difference would it have made to you?`,
        `Was bidding £${bid} better or worse for you than bidding £${v}, and by how much?`,
      ]);
      question = bars('The bids', [bid, ...others], {}, who);
      const phrase = (d: number) => (d === 0 ? 'It made no difference' : d > 0 ? `£${d} better off` : `£${-d} worse off`);
      const best = names[others.indexOf(top)];
      const outcome = (b: number) => (b > top ? `you win, pay £${top} and ${v === top ? 'gain nothing' : v > top ? `gain £${v - top}` : `lose £${top - v}`}` : `${best} wins, and you gain nothing`);
      right = option(phrase(diff));
      const story = `With £${bid}, ${outcome(bid)}. With £${v}, ${outcome(v)}.`;
      const pool: [number, string][] = [
        [0, `Your bid changed who won. ${story}`],
        [low ? gap : -gap, `£${gap} is only the distance between your bid and your value. You never pay your own bid, so it is not a gain or a loss.`],
        [low ? -gap : gap, `£${gap} is the distance between £${bid} and £${v}, not a difference in what you gained. ${story}`],
        [low ? Math.abs(v - top) : -Math.abs(bid - top), `That mixes up the numbers. ${story}`],
        [low ? -Math.abs(bid - top) : Math.abs(v - top), `That compares your bid with ${best}’s, and not the two results. ${story}`],
      ];
      wrong = unique(
        pool.filter(([d]) => d !== diff && (d === 0 || Math.abs(d) >= 1)),
        ([d]) => String(d),
      )
        .slice(0, 3)
        .map(([d, why]) => option(phrase(d), why));
      if (wrong.length < 3) reject('too few different results');
      ruleText = 'A bid that is not your true value changes something only when the best other bid lies between the two, and then it always costs you.';
      steps = [
        `The best other bid is ${best}’s £${top}. It is the price if you win.`,
        `With your bid of £${bid}, ${outcome(bid)}.`,
        `With £${v} instead, ${outcome(v)}.`,
        diff === 0
          ? `£${top} is ${top < lo ? 'below' : 'above'} both of your numbers, so both bids give the same result.`
          : `£${top} lies between £${lo} and £${hi}, so the bid changed the result: you are £${-diff} worse off.`,
      ];
      answerVisual = bars('The bids', [bid, ...others], { winners: [bid > top ? 0 : 1 + others.indexOf(top)], marks: [{ at: v, label: 'Worth to you' }] }, who);
      hints = [
        'Play the sale twice: once with the bid you made, once with your true value.',
        'Among the other bids, only the highest one matters.',
        'Ask first whether the two bids lead to a different winner. If not, compare the two prices.',
      ];
      structure = `change|${low ? 'low' : 'high'}|${kind}|n${n}`;
    } else if (q === 'reserve') {
      const n = rng.int(3, 5);
      const bids = amountsFor(rng, n, 22, 90, 9);
      const [a, b] = ranked(bids);
      const kind = rng.pick(['between', 'between', 'below', 'above'] as const);
      const reserve = kind === 'between' ? rng.int(bids[b] + 3, bids[a] - 3) : kind === 'below' ? bids[b] - rng.int(4, 10) : bids[a] + rng.int(3, 9);
      const sale = sealed(bids, 'second', reserve);
      hidden = { q, pays: 'second', amounts: bids, reserve };
      facts = [
        theme.intro,
        sealedFact,
        `The seller has announced a reserve price of £${reserve}. If every bid is lower, nothing is sold.`,
        'Otherwise the highest bid wins, and the winner pays the second-highest bid or the reserve price, whichever is more.',
      ];
      titles = ['The reserve price', 'Not for less than that', 'Will it sell?', 'The seller’s limit'];
      prompt = variant(w, ['How does the sale end?', 'Who wins, and what do they pay?', `Is ${theme.item} sold, and if so, to whom and for how much?`]);
      question = bars('The bids', bids, { marks: [{ at: reserve, label: 'Reserve' }] });
      const all = [
        option(
          wins(names[a], reserve),
          kind === 'below' ? `The second-highest bid, £${bids[b]}, is above the reserve, so it is the price.` : `${names[a]}’s bid of £${bids[a]} is below the reserve of £${reserve}.`,
        ),
        option(
          wins(names[a], bids[b]),
          kind === 'between' ? `£${bids[b]} is less than the reserve, and the seller will not take less than £${reserve}.` : `Every bid is below £${reserve}, so there is no sale at any price.`,
        ),
        option(wins(names[a], bids[a]), kind === 'above' ? `£${bids[a]} is below the reserve of £${reserve}.` : `£${bids[a]} is ${names[a]}’s own bid, which the winner never pays here.`),
        option(NOT_SOLD, `${names[a]}’s £${bids[a]} is at least £${reserve}, so it is sold. Only the highest bid has to reach the reserve.`),
      ];
      right = kind === 'above' ? all[3] : kind === 'between' ? all[0] : all[1];
      wrong = all.filter((o) => o !== right);
      ruleText = 'The reserve works like one more bid from the seller: it can stop the sale, or push the price up, or change nothing.';
      steps = [
        `The highest bid is ${names[a]}’s £${bids[a]}, and the reserve is £${reserve}.`,
        ...(sale
          ? [`£${bids[a]} reaches the reserve, so ${names[a]} wins.`, `The second-highest bid is £${bids[b]}. The larger of £${bids[b]} and £${reserve} is £${sale.price}, and that is the price.`]
          : [`Even the highest bid does not reach £${reserve}, so nothing is sold. The second-highest bid does not matter.`]),
      ];
      answerVisual = bars('The bids', bids, {
        winners: sale ? [a] : [],
        marks: [{ at: reserve, label: 'Reserve' }, ...(sale && sale.price !== reserve ? [{ at: sale.price, label: 'Price paid' }] : [])],
      });
      hints = [
        'Compare the reserve with the highest bid first. That settles whether there is a sale at all.',
        'Then compare it with the second-highest bid. That settles the price.',
        'You can treat the reserve as a bid by the seller, who keeps the item if it is the highest.',
      ];
      structure = `reserve|${kind}|n${n}`;
    } else if (q === 'items') {
      const items = rng.pick([2, 2, 3]);
      const n = rng.int(items + 2, 6);
      const values = amountsFor(rng, n, 20, 95, 1);
      const order = ranked(values);
      const { winners, price } = sameItems(values, items);
      const ask = rng.pick(['total', 'gain', 'all'] as const);
      const one = rng.pick(winners);
      value = ask === 'total' ? items * price : ask === 'gain' ? values[one] - price : sum(winners.map((i) => values[i] - price));
      if (value < 2 || values.includes(value)) reject('the answer is also one of the values');
      hidden = { q, pays: 'second', amounts: values, items, ask, one };
      facts = [
        `${capitalize(numberWord(items))} ${theme.many} are for sale, and everyone wants just one.`,
        'The bars show what one is worth to each bidder.',
        `Each bidder hands in one sealed bid, exactly what it is worth to them. The ${numberWord(items)} highest bids win one each.`,
        'All the winners pay the same price: the highest bid that did not win.',
      ];
      titles = [`${capitalize(numberWord(items))} at a time`, 'One price for all', 'The best losing bid', 'Several winners'];
      prompt =
        ask === 'total'
          ? variant(w, ['How many pounds does the seller receive altogether?', 'What do the winners pay in total, in pounds?', 'How much money does the seller take in, in pounds?'])
          : ask === 'gain'
            ? variant(w, [
                `One of the winners is ${names[one]}. How large is ${names[one]}’s gain (what it is worth to them minus the price), in pounds?`,
                `By how many pounds is it worth more to ${names[one]}, one of the winners, than the price?`,
                `How many pounds better off is ${names[one]}, who wins one, counting what it is worth to them minus the price?`,
              ])
            : variant(w, [
                'A winner’s gain is what it is worth to them minus the price. How large are the gains of all the winners together, in pounds?',
                'Add up, for every winner, what it is worth to them minus the price. What is the total in pounds?',
                'How many pounds do the winners gain altogether, counting what it is worth to each of them minus the price?',
              ]);
      question = bars('What one is worth to each bidder', values);
      const losing = order[items];
      ruleText = 'With several identical items, the first bid that misses out sets the price for everybody.';
      steps = [
        `In order: ${order.map((i) => `${names[i]} £${values[i]}`).join(', ')}.`,
        `The first ${numberWord(items)} win: ${listJoin(winners.map((i) => names[i]))}. The best losing bid is ${names[losing]}’s £${price}, so each winner pays £${price}.`,
        ask === 'total'
          ? `${items} × £${price} = £${value}.`
          : ask === 'gain'
            ? `${names[one]}: £${values[one]} − £${price} = £${value}.`
            : `Gains: ${winners.map((i) => `${names[i]} £${values[i] - price}`).join(', ')}. Together £${value}.`,
      ];
      answerText = `£${value}`;
      answerVisual = bars('What one is worth to each bidder', values, { winners, marks: [{ at: price, label: 'Price for each' }] });
      hints = [
        'Put the bids in order, and draw a line under the last one that wins.',
        'The price comes from just below that line, and it is the same for every winner.',
        'Read the question once more: is it about one winner or all of them, and about the price or the gain?',
      ];
      structure = `items|k${items}|n${n}|${ask}`;
    } else if (q === 'curse' || q === 'cut') {
      const three = rng.chance(0.5);
      const n = three ? rng.int(2, 3) : rng.int(2, 4);
      const pays = q === 'cut' ? 'first' : rng.pick(['first', 'first', 'second'] as const);
      // the smallest error for which every average here is a whole number of pounds
      const unit = three ? (n === 2 ? 9 : 3) : n === 2 ? 2 : n === 3 ? 4 : 8;
      const e = unit * (unit >= 8 ? rng.int(1, 5) : unit >= 3 ? rng.int(2, 9) : rng.int(3, 16));
      const draws = three ? [-e, 0, e] : [-e, e];
      const t: Tally = tally(n, draws, pays === 'first' ? 'highest' : 'second');
      if (t.sum % t.ways) reject('the average is not a whole number');
      const mean = t.sum / t.ways;
      hidden = { q, pays, amounts: [], n, draws };
      const off = (x: number) => (x === 0 ? 'exactly right' : `£${Math.abs(x)} too ${x > 0 ? 'high' : 'low'}`);
      const chances = listJoin([...draws].map(off), 'or');
      const which = pays === 'first' ? 'highest' : 'second-highest';
      facts = [
        `${theme.mystery} It is worth the same to everyone, but nobody knows how much.`,
        `${capitalize(numberWord(n))} bidders each make their own estimate. Each estimate is equally likely to be ${chances}, whatever the other estimates are.`,
        `The bids are sealed. ${q === 'cut' ? 'The highest bid wins (a tie is settled by lot), and the winner pays their own bid.' : `Everyone bids exactly their own estimate. ${RULE[pays]} A tie for highest is settled by lot${pays === 'second' ? ', and the price is then that same amount' : ''}.`}`,
        'The winner’s result is what it is really worth minus the price.',
      ];
      const most = t.rows[0];
      const list = t.rows.map((r) => `${off(r.value)} in ${r.ways}`);
      steps = [
        `Each of the ${n} estimates can fall in ${draws.length} ways, so there are ${range(n)
          .map(() => draws.length)
          .join(' × ')} = ${t.ways} equally likely cases.`,
        `The ${which} estimate is ${listJoin(list)} of them.`,
        `On average the ${which} estimate is (${t.rows.map((r) => `${r.ways} × ${r.value < 0 ? `(−${-r.value})` : r.value}`).join(' + ')}) ÷ ${t.ways} = ${mean < 0 ? `−${-mean}` : mean} pounds off.`,
      ];
      answerVisual = {
        kind: 'bids',
        title: `The ${which} of the ${n} estimates, in ${t.ways} cases`,
        unit: 'ways',
        rows: t.rows.map((r) => ({ name: capitalize(off(r.value)), amount: r.ways })),
      };
      table = {
        type: 'table',
        headers: ['One estimate', 'How likely'],
        rows: [...draws].reverse().map((x) => [capitalize(off(x)), three ? '1 in 3' : '1 in 2']),
        caption: `The same for each of the ${numberWord(n)} bidders`,
      };
      hints = [
        'Write out every combination of estimates. They are all equally likely.',
        `In each combination, look only at the ${which} estimate: that is the one that ends up as the price${q === 'cut' ? ' if nobody makes a cut' : ''}.`,
        'Each estimate on its own is right on average. The one that wins was not picked at random.',
      ];
      if (q === 'cut') {
        value = mean;
        titles = ['Cancel the curse', 'Bid a little less', 'How much to hold back', 'The winner’s curse'];
        prompt = variant(w, [
          'Everyone will bid the same number of pounds below their own estimate. What must that number be for the winner to break even on average?',
          'All bidders agree to take the same amount off their own estimate. How many pounds must it be, so that winning costs nothing on average?',
          'By how many pounds must every bidder lower their own estimate, all by the same amount, so that the winner neither gains nor loses on average?',
        ]);
        answerText = `£${mean}`;
        ruleText = 'If everyone holds back the same amount, the same person still wins. The amount must match how far the highest estimate is too high on average.';
        steps.push(`Taking £${mean} off every bid leaves the same winner, and makes the average price equal to the true worth.`);
      } else {
        titles = ['The winner’s curse', 'The price of winning', 'Lucky to win?', 'The highest guess'];
        prompt = variant(w, ['Over many such sales, how does the winner do on average?', 'What result should the winner expect on average?', 'On average, does winning this sale pay?']);
        const phrase = (d: number) => (d === 0 ? 'The winner breaks even on average' : d > 0 ? `The winner gains £${d} on average` : `The winner loses £${-d} on average`);
        right = option(phrase(-mean));
        const topWays = most.ways;
        const pool: [number, string][] = [
          [0, `Every single estimate is right on average, but the price is the ${which} of ${n}. That one is ${off(most.value)} in ${topWays} of ${t.ways} cases.`],
          [mean, `The amount is right, but the wrong way round: on average the price is £${Math.abs(mean)} ${mean > 0 ? 'more' : 'less'} than it is worth.`],
          [-e, `That is the result when the price is £${e} too high. It happens in ${t.rows.find((r) => r.value === e)?.ways ?? 0} of ${t.ways} cases, not always.`],
          [e, `That is the result when the price is £${e} too low, which happens in only ${t.rows.find((r) => r.value === -e)?.ways ?? 0} of ${t.ways} cases.`],
          [-e / 2, `Count the cases: the ${which} estimate is ${listJoin(list)} of ${t.ways}. The average of those is not £${e / 2}.`],
        ];
        wrong = unique(
          pool.filter(([d]) => d !== -mean && Number.isInteger(d)),
          ([d]) => String(d),
        )
          .slice(0, 3)
          .map(([d, why]) => option(phrase(d), why));
        if (wrong.length < 3) reject('too few different results');
        ruleText =
          pays === 'first'
            ? 'The winner is whoever estimated highest, so winning is a sign that your estimate was too high. That is called the winner’s curse.'
            : 'What matters is the second-highest estimate. With two bidders it is too low on average, with three it balances out, and with more the winner’s curse comes back.';
        steps.push(
          mean === 0
            ? 'The high and the low cases balance exactly, so the winner breaks even on average.'
            : `So the winner pays £${Math.abs(mean)} ${mean > 0 ? 'more' : 'less'} than it is worth on average, and ${mean > 0 ? `loses £${mean}` : `gains £${-mean}`}.`,
        );
      }
      structure = `${q}|${pays}|n${n}|${three ? 'three' : 'two'}`;
    } else {
      // income: what a second-price sale brings in on average
      const n = rng.int(2, 3);
      const k = rng.pick([2, 3]);
      let draws: number[] = [];
      let t: Tally | null = null;
      for (let i = 0; i < 200 && !t; i++) {
        draws = rng.sample(range(16, 2), k).map((x) => x * 5);
        draws.sort((a, b) => a - b);
        const c = tally(n, draws, 'second');
        // a whole number that is not one of the possible values
        if (c.sum % c.ways === 0 && !draws.includes(c.sum / c.ways) && draws[k - 1] - draws[0] >= 15) t = c;
      }
      if (!t) reject('no whole average');
      const ways = t.ways;
      value = t.sum / ways;
      hidden = { q, pays: 'second', amounts: [], n, draws };
      facts = [
        theme.intro,
        `There are ${numberWord(n)} bidders. For each of them, ${theme.item} is equally likely to be worth ${listJoin(draws.map(POUNDS), 'or')}, whatever it is worth to the ${n === 2 ? 'other' : 'others'}.`,
        `The bids are sealed, and everyone bids exactly what it is worth to them.`,
        `${RULE.second} If the highest bids are equal, that amount is the price.`,
      ];
      titles = ['What can the seller expect?', 'The average price', 'Before the bidders arrive', 'A seller’s forecast'];
      prompt = variant(w, [
        'What price does the seller get on average, in pounds?',
        'Over many such sales, what is the average price in pounds?',
        'How many pounds should the seller expect on average?',
      ]);
      table = {
        type: 'table',
        headers: ['Worth to one bidder', 'How likely'],
        rows: draws.map((x) => [`£${x}`, `1 in ${k}`]),
        caption: n === 2 ? 'The same for both bidders' : 'The same for all three bidders',
      };
      ruleText = 'The price is the second-highest value, so its average comes from listing every combination of values.';
      steps = [
        `${range(n)
          .map(() => k)
          .join(' × ')} = ${ways} combinations are equally likely.`,
        `The second-highest value is ${listJoin(t.rows.map((r) => `£${r.value} in ${r.ways}`))} of them.`,
        `(${t.rows.map((r) => `${r.ways} × ${r.value}`).join(' + ')}) ÷ ${ways} = £${value}.`,
      ];
      answerText = `£${value}`;
      answerVisual = { kind: 'bids', title: `The price, in ${ways} equally likely cases`, unit: 'ways', rows: t.rows.map((r) => ({ name: `£${r.value}`, amount: r.ways })) };
      hints = [
        'List every combination of values, one for each bidder. They are all equally likely.',
        n === 2 ? 'With two bidders, the price is always the lower of the two values.' : 'With three bidders, the price is always the one in the middle.',
        'The answer is an average, so it need not be a price that can really occur.',
      ];
      structure = `income|n${n}|k${k}`;
    }

    const blocks: Block[] = [{ type: 'list', title: 'The sale', items: facts }];
    if (question) blocks.push({ type: 'visual', visual: question });
    if (table) blocks.push(table);
    const title = variant(w, titles);
    const fingerprint = {
      structure: `auction|${structure}`,
      features: [`q:${q}`, `pays:${hidden.pays}`, `theme:${theme.id}`],
      detail: JSON.stringify([hidden.amounts, hidden.value, hidden.start, hidden.step, hidden.reserve, hidden.items, hidden.n, hidden.draws, hidden.options, theme.id]),
    };
    const metrics = { rules: facts.length, steps: steps.length, choices: right ? wrong.length + 1 : 0 };
    if (right) {
      const built = buildChoices(right, wrong, rng);
      return {
        title,
        prompt,
        display: { blocks },
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints,
        explanation: { answer: `Option ${built.correctLabel}: ${right.text}.`, rule: ruleText, steps, alternatives: built.alternatives, skills: SKILLS, answerVisual },
        metrics,
        fingerprint,
        hidden,
      };
    }
    return {
      title,
      prompt,
      display: { blocks },
      interaction: { type: 'number', placeholder: 'Pounds' },
      answer: { type: 'number', value: value! },
      hints,
      explanation: { answer: `${answerText}.`, rule: ruleText, steps, alternatives: [], skills: SKILLS, answerVisual },
      metrics,
      fingerprint,
      hidden,
    };
  },

  verify(p: Puzzle) {
    const h = p.hidden as unknown as AuctionHidden & { options?: number[]; ask?: string; one?: number };
    const bad: string[] = [];
    const text = p.interaction.type === 'choice' && p.answer.type === 'choice' ? (p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)?.text ?? '') : '';
    const number = p.answer.type === 'number' ? p.answer.value : NaN;
    const table = p.display.blocks.find((b) => b.type === 'visual');
    const names = table?.type === 'visual' && table.visual.kind === 'bids' ? table.visual.rows.map((r) => r.name) : [];
    const only = <T>(xs: T[], what: string): T | undefined => {
      if (xs.length !== 1) bad.push(`${xs.length} ${what}`);
      return xs[0];
    };
    const sale = () => only(outcomes(h.amounts, h.pays, h.reserve), 'possible outcomes');
    const stop = () => only(stops(h.amounts, h.start!, h.step!), 'places to stop');
    const says = (want: string) => text !== want && bad.push(`the list of outcomes gives “${want}”`);
    const is = (want: number) => Math.abs(number - want) > 1e-9 && bad.push(`the list of outcomes gives ${want}`);
    switch (h.q) {
      case 'who':
      case 'reserve': {
        const s = sale();
        if (s !== undefined) says(s ? wins(names[s.winner], s.price) : NOT_SOLD);
        break;
      }
      case 'price': {
        const s = sale();
        if (s) is(s.price);
        break;
      }
      case 'gain': {
        const s = sale();
        if (s) is(h.amounts[s.winner] - s.price);
        break;
      }
      case 'bid': {
        const best = only(safeBids(h.value!, h.value! * 2), 'bids that are never worse');
        if (best !== undefined) says(POUNDS(best));
        break;
      }
      case 'stop': {
        const best = only(safeStops(h.value!, h.start!, h.step!, h.value! * 2), 'prices to stop at');
        if (best !== undefined) says(POUNDS(best));
        break;
      }
      case 'rising': {
        const s = stop();
        if (s) says(wins(names[s.winner], s.price));
        break;
      }
      case 'versus': {
        const s = stop();
        const t = sale();
        if (s && t) is(s.price - t.price);
        if (s && t && s.winner !== t.winner) bad.push('different winners');
        break;
      }
      case 'change': {
        const result = (mine: number) => {
          const s = only(outcomes([mine, ...h.amounts.slice(1)], 'second'), 'possible outcomes');
          return s && s.winner === 0 ? h.value! - s.price : 0;
        };
        const d = result(h.amounts[0]) - result(h.value!);
        says(d === 0 ? 'It made no difference' : d > 0 ? `£${d} better off` : `£${-d} worse off`);
        if (d > 0) bad.push('a bid that is not the true value was better');
        break;
      }
      case 'items': {
        // everyone who outbids all but (items − 1) of the others wins, and the best of the rest is the price
        const won = h.amounts.map((x) => h.amounts.filter((y) => y > x).length < h.items!);
        const price = Math.max(...h.amounts.filter((_, i) => !won[i]));
        const gains = h.amounts.map((x, i) => (won[i] ? x - price : 0));
        if (won.filter(Boolean).length !== h.items) bad.push('the wrong number of winners');
        is(h.ask === 'total' ? h.items! * price : h.ask === 'gain' ? gains[h.one!] : sum(gains));
        break;
      }
      case 'curse': {
        const d = -averageOf(h.n!, h.draws!, h.pays === 'first' ? 1 : 2);
        const m = Math.round(d);
        if (Math.abs(d - m) > 1e-9) bad.push('the average is not a whole number');
        says(m === 0 ? 'The winner breaks even on average' : m > 0 ? `The winner gains £${m} on average` : `The winner loses £${-m} on average`);
        break;
      }
      case 'cut':
        is(averageOf(h.n!, h.draws!, 1));
        break;
      case 'income':
        is(averageOf(h.n!, h.draws!, 2));
        break;
    }
    return bad;
  },
};
