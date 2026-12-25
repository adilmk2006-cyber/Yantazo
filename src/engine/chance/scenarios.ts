/**
 * W5 scenarios: the question with its exact assumptions, the closed-form
 * reasoning used in the explanation, the classic wrong answers (each with
 * the mistake it makes), hints and a scene picture. Answers here come from
 * formulas; the generator checks every one against the brute force in
 * `enumerate.ts`.
 */
import type { ChanceVisual, Skill } from '../types';
import type { Rng } from '../rng';
import type { Frac } from './frac';
import { frac, mul, show, sub } from './frac';
import type { CardProp, Rank, Scenario, Suit } from './enumerate';
import { RANKS, SUITS } from './enumerate';
import { nounPlural } from '../util';

export interface Wrong {
  f: Frac;
  reason: string;
}

export interface Built {
  scenario: Scenario;
  title: string[];
  setup: string[];
  question: string;
  /** Fraction answers (most modes) … */
  answer?: Frac;
  wrong?: Wrong[];
  /** … or statement answers (the dice cycle). */
  statements?: { text: string; correct: boolean; reason?: string }[];
  steps: string[];
  rule: string;
  hints: [string, string, string];
  visual: ChanceVisual;
  structure: string;
  skills: Skill[];
}

const C = (n: number, k: number): number => (k < 0 || k > n ? 0 : k === 0 ? 1 : (C(n - 1, k - 1) * n) / k);
const suitName: Record<Suit, string> = { spades: 'spade', hearts: 'heart', diamonds: 'diamond', clubs: 'club' };
const rankName = (r: Rank) => ({ A: 'ace', J: 'jack', Q: 'queen', K: 'king' } as Record<string, string>)[r] ?? r;
const article = (w: string) => (/^[aeiou8]/i.test(w) ? 'an' : 'a');
const PROB: Skill[] = ['numerical reasoning', 'hypothesis testing'];

/* ------------------------------- tier 1 ------------------------------- */

function diceSum(rng: Rng): Built {
  const t = rng.int(3, 11);
  const ways = 6 - Math.abs(t - 7);
  const pairs = Array.from({ length: 6 }, (_, a) => a + 1).flatMap((a) => (t - a >= 1 && t - a <= 6 ? [`${a} + ${t - a}`] : []));
  const unordered = pairs.filter((p) => Number(p.split(' + ')[0]) <= Number(p.split(' + ')[1])).length;
  return {
    scenario: { mode: 'dice-sum', target: t },
    title: ['Two dice', 'Dice total', 'Roll the pair'],
    setup: ['Two fair six-sided dice are rolled. Every face is equally likely and the dice do not affect each other.'],
    question: `What is the chance that the two dice add up to exactly ${t}?`,
    answer: frac(ways, 36),
    wrong: [
      { f: frac(1, 11), reason: 'treats the 11 possible totals (2 to 12) as equally likely, but middle totals can be made in more ways' },
      { f: frac(unordered, 21), reason: `counts ${pairs[0]} and its reverse as one roll — the 36 ordered rolls are what is equally likely, not the 21 unordered ones` },
      { f: frac(1, 6), reason: 'treats the total as if one die decided it' },
      { f: frac(1, 36), reason: 'counts only one way to make the total' },
      { f: frac(ways + 1, 36), reason: 'miscounts the ways: list them first die by first die' },
    ],
    steps: [
      'Keep the dice apart (call them first and second): there are 6 × 6 = 36 equally likely ordered rolls.',
      `The rolls that make ${t}: ${pairs.join(', ')}.`,
      `That is ${ways} of 36, so the chance is ${ways}/36${frac(ways, 36).d !== 36 ? ` = ${show(frac(ways, 36))}` : ''}.`,
    ],
    rule: 'Count equally likely outcomes — favourable ÷ possible — with the two dice kept apart: 3 then 4 is a different roll from 4 then 3.',
    hints: [
      'Draw the 36 ordered rolls as a 6 × 6 table: first die across, second die down.',
      `The rolls with the same total lie on one diagonal of that table — find the diagonal for ${t}.`,
      'The diagonal for 7 is the longest, with 6 cells; each step away from 7 is one cell shorter.',
    ],
    visual: { kind: 'chance', scene: 'dice', dice: [{ face: null, label: 'first' }, { face: null, label: 'second' }] },
    structure: `dice-sum|${Math.abs(t - 7) >= 3 ? 'far' : 'near'}`,
    skills: PROB,
  };
}

function diceAtLeast(rng: Rng): Built {
  const t = rng.int(8, 11);
  const ways = (s: number) => 6 - Math.abs(s - 7);
  const totals = Array.from({ length: 13 - t }, (_, k) => t + k);
  const fav = totals.reduce((a, s) => a + ways(s), 0);
  return {
    scenario: { mode: 'dice-atleast', target: t },
    title: ['High roll', 'At least a total', 'Beat the number'],
    setup: ['Two fair six-sided dice are rolled. Every face is equally likely and the dice do not affect each other.'],
    question: `What is the chance that the dice add up to ${t} or more?`,
    answer: frac(fav, 36),
    wrong: [
      { f: frac(ways(t), 36), reason: `counts only a total of exactly ${t}, not the higher totals too` },
      { f: frac(13 - t, 11), reason: 'treats the 11 possible totals as equally likely' },
      { f: frac(36 - fav + ways(t), 36), reason: `counts the totals of ${t} or less — the wrong side` },
      { f: frac(fav + 1, 36), reason: 'miscounts the rolls: list each total’s rolls separately' },
    ],
    steps: [
      'There are 36 equally likely ordered rolls.',
      ...totals.map((s) => `A total of ${s} can be rolled ${ways(s)} way${ways(s) === 1 ? '' : 's'}.`),
      `Together: ${totals.map((s) => ways(s)).join(' + ')} = ${fav} of 36, so ${show(frac(fav, 36))}.`,
    ],
    rule: 'For "at least", add the ways for every qualifying total, then divide by the 36 equally likely rolls.',
    hints: ['List the totals that count — not just the smallest one.', 'For each total, count its ordered rolls: (first die, second die).', 'Totals above 7 lose one way per step: 8 has 5, 9 has 4, and so on.'],
    visual: { kind: 'chance', scene: 'dice', dice: [{ face: null, label: 'first' }, { face: null, label: 'second' }] },
    structure: 'dice-atleast',
    skills: PROB,
  };
}

function coinsK(rng: Rng): Built {
  const n = rng.int(3, 5);
  const k = rng.int(1, n - 1);
  const ways = C(n, k);
  const example = [...Array(k).fill('H'), ...Array(n - k).fill('T')].join('');
  return {
    scenario: { mode: 'coins-k', n, k },
    title: ['Coin tosses', 'Heads count', 'A handful of coins'],
    setup: [`${n} fair coins are tossed. Each lands heads or tails with probability 1/2, independently.`],
    question: `What is the chance of exactly ${k} head${k === 1 ? '' : 's'}?`,
    answer: frac(ways, 2 ** n),
    wrong: [
      { f: frac(1, n + 1), reason: `treats each number of heads, 0 to ${n}, as equally likely — the middle counts can happen in more orders` },
      { f: frac(1, 2 ** n), reason: `counts only one order (${example}), not every arrangement of the heads` },
      { f: frac(k, n), reason: 'mixes up the share of coins showing heads with the chance of that share' },
      { f: frac(ways + 1, 2 ** n), reason: 'miscounts the arrangements' },
    ],
    steps: [
      `List the results in order (first coin, second coin, …): 2^${n} = ${2 ** n} equally likely sequences.`,
      `Exactly ${k} head${k === 1 ? '' : 's'}: choose which ${k} of the ${n} coins show${k === 1 ? 's' : ''} heads — ${ways} ways (${example} is one).`,
      `So ${ways}/${2 ** n}${frac(ways, 2 ** n).d !== 2 ** n ? ` = ${show(frac(ways, 2 ** n))}` : ''}.`,
    ],
    rule: 'Equally likely sequences: count the sequences with the right number of heads.',
    hints: ['Write the coins in a row and list whole sequences like HTH, not just "two heads".', `How many sequences are there for ${n} coins?`, `Count the positions the ${k} head${k === 1 ? '' : 's'} can take.`],
    visual: { kind: 'chance', scene: 'coins', rows: [{ label: 'coins', coins: Array(n).fill(null) }] },
    structure: `coins|${n}`,
    skills: PROB,
  };
}

function cardOr(rng: Rng): Built {
  const suit = rng.pick(SUITS);
  const rank = rng.pick(RANKS.filter((r) => r !== '10'));
  const s = suitName[suit];
  const r = rankName(rank);
  return {
    scenario: { mode: 'card-or', suit, rank },
    title: ['One card', 'Draw a card', 'Either or'],
    setup: ['One card is drawn from a well-shuffled standard 52-card deck (four suits of 13 ranks).'],
    question: `What is the chance it is ${article(s)} ${s} or ${article(r)} ${r} (or both)?`,
    answer: frac(16, 52),
    wrong: [
      { f: frac(17, 52), reason: `counts the ${r} of ${suit} twice — it is both ${article(s)} ${s} and ${article(r)} ${r}` },
      { f: frac(13, 52), reason: `counts only the ${s}s` },
      { f: frac(4, 52), reason: `counts only the ${r}s` },
      { f: frac(1, 52), reason: `counts only the ${r} of ${suit}, the card that is both` },
    ],
    steps: ['The deck has 52 equally likely cards.', `13 are ${s}s and 4 are ${r}s, but the ${r} of ${suit} is in both groups.`, '13 + 4 − 1 = 16 cards, so 16/52 = 4/13.'],
    rule: '"Or" means either group: add the two groups and take away the overlap once.',
    hints: ['Count each group separately.', 'Is any card in both groups?', 'Add the groups, then remove the card you counted twice.'],
    visual: { kind: 'chance', scene: 'cards', cards: [], hidden: 1 },
    structure: 'card-or',
    skills: PROB,
  };
}

/* ------------------------------- tier 2 ------------------------------- */

function diceExtreme(rng: Rng): Built {
  const which = rng.pick<'max' | 'min'>(['max', 'min']);
  const m = which === 'max' ? rng.int(2, 6) : rng.int(1, 5);
  const ways = which === 'max' ? 2 * m - 1 : 2 * (7 - m) - 1;
  const word = which === 'max' ? 'higher' : 'lower';
  const range = which === 'max' ? `at most ${m}` : `at least ${m}`;
  const both = which === 'max' ? m * m : (7 - m) ** 2;
  return {
    scenario: { mode: 'dice-extreme', which, m },
    title: [which === 'max' ? 'The higher die' : 'The lower die', 'Best of two', 'Two-dice extremes'],
    setup: ['Two fair six-sided dice are rolled. Every face is equally likely and the dice do not affect each other.'],
    question: `What is the chance that the ${word} of the two dice shows exactly ${m}? (If both show the same, that is the ${word} one.)`,
    answer: frac(ways, 36),
    wrong: [
      { f: frac(1, 6), reason: `treats the ${word} die as one ordinary die — taking the ${word} of two changes the chances` },
      ...(both !== ways ? [{ f: frac(both, 36), reason: `counts rolls where both dice are ${range}, not where the ${word} one is exactly ${m}` }] : []),
      { f: frac(ways + 1, 36), reason: `counts the double ${m}–${m} twice` },
      { f: frac(ways - 1, 36), reason: `leaves out the double ${m}–${m}` },
    ],
    steps: [
      'There are 36 equally likely ordered rolls.',
      `The ${word} die is ${m} when one die shows ${m} and the other is ${range}.`,
      `First die ${m}: ${which === 'max' ? m : 7 - m} rolls; second die ${m}: ${which === 'max' ? m : 7 - m} more — but ${m}–${m} was counted in both, so ${ways} rolls.`,
      `So ${ways}/36${frac(ways, 36).d !== 36 ? ` = ${show(frac(ways, 36))}` : ''}.`,
    ],
    rule: `Count the ordered rolls whose ${word} value is the target — and count the double only once.`,
    hints: ['Use the 6 × 6 table of ordered rolls.', `Mark the cells where the ${word} of the two numbers is ${m}: they form an L shape.`, 'Count the L, remembering its corner is a single cell.'],
    visual: { kind: 'chance', scene: 'dice', dice: [{ face: null, label: 'first' }, { face: null, label: 'second' }] },
    structure: `dice-${which}`,
    skills: PROB,
  };
}

function secondCard(rng: Rng): Built {
  const choice = rng.pick(['suit', 'rank', 'red', 'face'] as const);
  let prop: CardProp;
  let what: string;
  let shown: { rank: string; suit: Suit };
  let c: number;
  if (choice === 'suit') {
    const suit = rng.pick(SUITS);
    prop = { kind: 'suit', suit };
    what = suitName[suit];
    c = 13;
    shown = { rank: rng.pick(RANKS), suit };
  } else if (choice === 'rank') {
    const rank = rng.pick(RANKS);
    prop = { kind: 'rank', rank };
    what = rankName(rank);
    c = 4;
    shown = { rank, suit: rng.pick(SUITS) };
  } else if (choice === 'red') {
    prop = { kind: 'red' };
    what = 'red card';
    c = 26;
    shown = { rank: rng.pick(RANKS), suit: rng.pick<Suit>(['hearts', 'diamonds']) };
  } else {
    prop = { kind: 'face' };
    what = 'face card (jack, queen or king)';
    c = 12;
    shown = { rank: rng.pick(['J', 'Q', 'K']), suit: rng.pick(SUITS) };
  }
  const plural = choice === 'face' ? 'face cards' : `${what}s`;
  return {
    scenario: { mode: 'second-card', prop },
    title: ['Second card', 'Without replacement', 'From the same deck'],
    setup: ['Two cards are dealt from a well-shuffled standard 52-card deck, one after the other; the first is not put back.', `The first card turns out to be ${article(what)} ${what}.`],
    question: `What is the chance that the second card is also ${article(what)} ${what}?`,
    answer: frac(c - 1, 51),
    wrong: [
      { f: frac(c, 52), reason: 'forgets that the first card was not put back' },
      { f: frac(c * (c - 1), 52 * 51), reason: `gives the chance that both cards are ${plural} — but the first is already known to be one` },
      { f: frac(c, 51), reason: `takes a card out of the deck but forgets that it was one of the ${plural}` },
    ],
    steps: [`After the first card, 51 cards are left.`, `The deck had ${c} ${plural}; one is gone, so ${c - 1} remain.`, `So the chance is ${c - 1}/51${frac(c - 1, 51).d !== 51 ? ` = ${show(frac(c - 1, 51))}` : ''}.`],
    rule: 'Without replacement, the second draw is from what is left: update both the count you want and the total.',
    hints: ['What is left in the deck after the first card?', 'Two numbers change: the cards left in total, and the cards of the kind you want.', `Start from ${c} ${plural} in 52 cards.`],
    visual: { kind: 'chance', scene: 'cards', cards: [shown], hidden: 1 },
    structure: `second-card|${choice}`,
    skills: PROB,
  };
}

function atLeastOneSix(rng: Rng): Built {
  // a fair die with `d` sides (6 most often), rolled n times; "top" is its highest number
  const d = rng.pick([6, 6, 4, 8, 10, 12, 20]);
  const n = d <= 6 ? rng.pick([2, 3, 4, 6]) : rng.pick([2, 3, 4]);
  const top = d === 6 ? 'six' : String(d);
  const none = frac((d - 1) ** n, d ** n);
  const ans = sub(frac(1), none);
  return {
    scenario: { mode: 'at-least-one-six', rolls: n, sides: d },
    title: [d === 6 ? 'At least one six' : `At least one ${d}`, "The gambler's question", 'Top face, at last'],
    setup: [d === 6 ? `A fair six-sided die is rolled ${n} times; the rolls do not affect each other.` : `A fair ${d}-sided die, numbered 1 to ${d}, is rolled ${n} times; the rolls do not affect each other.`],
    question: `What is the chance of at least one ${top}?`,
    answer: ans,
    wrong: [
      { f: frac(n, d), reason: `adds 1/${d} for each roll, as if two ${nounPlural(top)} could never happen together${n === d ? ` — it would make ${article(top)} ${top} certain` : ''}` },
      { f: frac(1, d), reason: 'is the chance for a single roll' },
      { f: frac(1, d ** n), reason: `is the chance that every roll is ${article(top)} ${top}` },
      { f: sub(frac(1), frac(1, d ** n)), reason: `takes away the chance that every roll is ${article(top)} ${top} — but the opposite of "at least one" is "none", not "all"` },
    ],
    steps: [`Easier: the chance of no ${top} at all.`, `Each roll misses with ${d - 1}/${d}, independently, so none in ${n} rolls is (${d - 1}/${d})^${n} = ${show(none)}.`, `At least one ${top} is everything else: 1 − ${show(none)} = ${show(ans)}.`],
    rule: '"At least one" is the opposite of "none": 1 − P(none), and independent chances multiply.',
    hints: ['Think about the opposite event.', `What is the chance one roll is not ${article(top)} ${top}?`, `Multiply that ${n} times, then take it away from 1.`],
    visual: { kind: 'chance', scene: 'dice', dice: Array.from({ length: n }, (_, k) => ({ face: null, label: `roll ${k + 1}` })) },
    structure: `at-least-one|d${d === 6 ? 6 : 'other'}`,
    skills: PROB,
  };
}

/** "At least one of the two cards is a …": a conditional-probability trap without replacement. */
function bothCardsGivenOne(rng: Rng): Built {
  const choice = rng.pick(['suit', 'rank', 'red', 'face'] as const);
  const suit = rng.pick(SUITS);
  const rank = rng.pick(RANKS);
  const prop: CardProp = choice === 'suit' ? { kind: 'suit', suit } : choice === 'rank' ? { kind: 'rank', rank } : choice === 'red' ? { kind: 'red' } : { kind: 'face' };
  const c = choice === 'suit' ? 13 : choice === 'rank' ? 4 : choice === 'red' ? 26 : 12;
  const what = choice === 'suit' ? suitName[suit] : choice === 'rank' ? rankName(rank) : choice === 'red' ? 'red card' : 'face card';
  const plural = `${what}s`;
  const atLeast = 52 * 51 - (52 - c) * (51 - c);
  const both = c * (c - 1);
  const ans = frac(both, atLeast);
  return {
    scenario: { mode: 'both-given-one', item: 'cards', prop },
    title: ['A peek at two cards', 'At least one', 'Two cards, one hint'],
    setup: ['Two cards are dealt face down from a well-shuffled standard 52-card deck.', `A friend looks at both and tells you truthfully: "At least one of them is ${article(what)} ${what}."`],
    question: `What is the chance that both are ${plural}?`,
    answer: ans,
    wrong: [
      { f: frac(c - 1, 51), reason: `treats it as if you knew which card it was — like being told "the first card is ${article(what)} ${what}"` },
      { f: frac(both, 52 * 51), reason: 'ignores what the friend said: the chance of both before anything was known' },
      { f: sub(frac(1), ans), reason: `is the chance that only one of them is ${article(what)} ${what}` },
    ],
    steps: [
      `Count ordered deals (first card, second card): 52 × 51 = ${52 * 51}.`,
      `Deals with no ${what}: ${52 - c} × ${51 - c} = ${(52 - c) * (51 - c)}, so ${atLeast} deals fit "at least one".`,
      `Deals with two ${plural}: ${c} × ${c - 1} = ${both}.`,
      `So ${both}/${atLeast} = ${show(ans)} — less than ${show(frac(c - 1, 51))}, the chance if you knew which card it was.`,
    ],
    rule: 'Condition on exactly what you were told: "at least one" keeps more deals than "the first one", so the chance of both is smaller.',
    hints: ['Count ordered deals of two cards.', `Count the deals that fit "at least one ${what}" through the ones that do not.`, `Then count the deals where both are ${plural}.`],
    visual: { kind: 'chance', scene: 'cards', cards: [], hidden: 2 },
    structure: `both-given-one|cards`,
    skills: PROB,
  };
}

function bothGivenOne(rng: Rng): Built {
  const item = rng.pick(['dice', 'dice', 'coins', 'children'] as const);
  if (item === 'dice') {
    const faces = rng.pick([[6], [5, 6], [2, 4, 6]]);
    const f = faces.length;
    const what = f === 1 ? 'a six' : f === 2 ? 'a five or a six' : 'an even number';
    const ans = frac(f, 12 - f);
    const atLeast = 36 - (6 - f) ** 2;
    return {
      scenario: { mode: 'both-given-one', item: 'dice', faces },
      title: ['A peek at the dice', 'At least one', 'Told something'],
      setup: ['Two fair dice are rolled out of sight.', `A friend looks and tells you truthfully: "At least one of them shows ${what}."`],
      question: `What is the chance that both dice show ${what.replace(/^an? /, f === 3 ? 'an ' : 'a ')}?`,
      answer: ans,
      wrong: [
        { f: frac(f, 6), reason: 'treats the other die as unaffected — but "at least one" does not say which die' },
        { f: frac(f * f, 36), reason: 'ignores what the friend said: the chance of both before any information' },
        { f: sub(frac(1), ans), reason: 'gives the chance that only one of them does' },
      ],
      steps: [`Of the 36 rolls, those with at least one ${what.replace(/^an? /, '')}: 36 − ${(6 - f) ** 2} (rolls with none) = ${atLeast}.`, `Rolls with both: ${f} × ${f} = ${f * f}.`, `So ${f * f}/${atLeast} = ${show(ans)}.`],
      rule: 'Condition on exactly what you were told: keep the outcomes that fit it, then count.',
      hints: ['Which of the 36 rolls fit what the friend said?', 'Count the rolls with none of them first — the rest fit.', 'Now count the rolls where both dice qualify.'],
      visual: { kind: 'chance', scene: 'dice', dice: [{ face: null }, { face: null }] },
      structure: 'both-given-one|dice',
      skills: PROB,
    };
  }
  const coins = item === 'coins';
  return {
    scenario: { mode: 'both-given-one', item },
    title: coins ? ['Two coins', 'At least one head', 'Told something'] : ['Two children', 'At least one boy', 'The family next door'],
    setup: coins
      ? ['Two fair coins are tossed out of sight.', 'A friend tells you truthfully: "At least one of them is heads."']
      : ['A family with two children is chosen at random from all two-child families with at least one boy.', 'Each child is a boy or a girl with probability 1/2, independently of the other.'],
    question: coins ? 'What is the chance that both are heads?' : 'What is the chance that both children are boys?',
    answer: frac(1, 3),
    wrong: [
      { f: frac(1, 2), reason: `treats the other ${coins ? 'coin' : 'child'} as unaffected — but "at least one" does not say which` },
      { f: frac(1, 4), reason: 'ignores the information: the chance of two before anything was known' },
      { f: frac(2, 3), reason: `is the chance of one ${coins ? 'head and one tail' : 'boy and one girl'}` },
    ],
    steps: coins
      ? ['The equally likely outcomes are HH, HT, TH and TT.', '"At least one heads" rules out TT and leaves HH, HT, TH.', 'Only HH has two heads: 1 of 3.']
      : ['List the children oldest first: boy–boy, boy–girl, girl–boy, girl–girl, all equally likely.', '"At least one boy" rules out girl–girl, leaving three equally likely families.', 'Only boy–boy has two boys: 1/3.'],
    rule: 'Condition on exactly what you know: "at least one" keeps three of the four equally likely cases.',
    hints: ['List the four equally likely cases in order.', 'Which case does the information rule out?', 'Count how many of the cases left have two.'],
    visual: coins ? { kind: 'chance', scene: 'coins', rows: [{ label: 'coins', coins: [null, null] }] } : { kind: 'chance', scene: 'children', kids: [{ label: 'older', known: null }, { label: 'younger', known: null }] },
    structure: `both-given-one|${item}`,
    skills: PROB,
  };
}

/* --------------------------------- doors --------------------------------- */

function monty(rng: Rng, tier: number): Built {
  const host: 'knows' | 'random' = tier === 2 ? 'knows' : tier === 3 ? rng.pick(['knows', 'knows', 'random']) : 'random';
  const n = tier === 2 ? 3 : tier === 3 ? (host === 'random' ? rng.int(3, 4) : rng.int(4, 6)) : rng.int(4, 6);
  const opened = tier === 2 ? 1 : rng.int(1, n - 2);
  const others = Array.from({ length: n - 1 }, (_, k) => k + 1);
  const open = rng.sample(others, opened).sort((a, b) => a - b);
  const closed = others.filter((d) => !open.includes(d));
  const doorList = (ds: number[]) => ds.map((d) => d + 1).join(', ').replace(/, (\d+)$/, ' and $1');
  const knowsAns = frac(n - 1, n * (n - 1 - opened));
  const randomAns = frac(1, n - opened);
  // from tier 3, some questions ask about staying instead — when at least two other doors stay
  // closed (with one, the classic mistakes coincide with each other or with the answer)
  const stay = tier >= 3 && n - 1 - opened >= 2 && rng.chance(0.3);
  const answer = stay ? (host === 'knows' ? frac(1, n) : randomAns) : host === 'knows' ? knowsAns : randomAns;
  const single = closed.length === 1;
  const switchText = single ? `switch to door ${closed[0] + 1}` : `switch to one of the other closed doors (${doorList(closed)}), picked at random`;
  const wrong: Wrong[] = stay
    ? host === 'knows'
      ? [
          { f: frac(1, n - opened), reason: 'assumes the opened doors pass some of their chance on to your door too — but the host would have opened empty doors whatever was behind yours' },
          { f: knowsAns, reason: 'is the chance of winning by switching, not by staying' },
          { f: frac(1, 2), reason: 'treats winning and losing as equally likely just because there are two outcomes' },
          { f: frac(n - 1, n), reason: 'is the chance that the prize is somewhere other than your door' },
        ]
      : [
          { f: frac(1, n), reason: 'keeps your door’s chance from before anything opened, as if the empty doors told you nothing' },
          { f: frac(1, 2), reason: 'treats winning and losing as equally likely just because there are two outcomes' },
          { f: frac(n - 1, n), reason: 'is the chance that the prize was not behind your door before anything opened' },
          { f: knowsAns, reason: 'is the switching chance with a host who knows — and it is about switching, not staying' },
        ]
    : host === 'knows'
      ? [
          { f: frac(1, n - opened), reason: "assumes every closed door is now equally likely — but the host's choice was not random: he had to avoid the prize" },
          { f: frac(1, n), reason: 'is the chance your first pick was right — that is what staying wins' },
          single ? { f: frac(1), reason: 'assumes switching always wins — it loses whenever your first pick was right' } : { f: frac(n - 1, n), reason: 'puts all the other doors’ chance on the one door you switch to — it is shared by every closed door besides yours' },
        ]
      : [
          { f: knowsAns, reason: 'assumes the host knew where the prize was and avoided it — this host opened at random and could have shown it' },
          { f: frac(1, n), reason: 'keeps the chance from before any door was opened, as if the empty doors told you nothing' },
          ...(eqf(frac(n - 1, n), randomAns) || eqf(frac(n - 1, n), knowsAns) ? [{ f: frac(1), reason: 'assumes switching always wins' }] : [{ f: frac(n - 1, n), reason: 'gives the switch door every other door’s share' }]),
        ];
  const steps = stay
    ? host === 'knows'
      ? [
          'The host always opens empty doors, whatever is behind yours — so what he opens tells you nothing new about your door.',
          `Your door keeps the chance it started with: 1/${n}.`,
          `The other ${n - 1}/${n} is shared by the closed doors you did not pick — which is why switching is better.`,
        ]
      : [
          'This host could have revealed the prize; he did not, and each empty door he shows rules out one place it could be.',
          `That leaves ${n - opened} closed doors, yours included, all equally likely.`,
          `So staying wins with 1/${n - opened} — the same as switching.`,
        ]
    : host === 'knows'
      ? [
          `Your first pick is right with chance 1/${n} and wrong with chance ${n - 1}/${n}.`,
          `The host always opens empty doors, so his choice never moves the prize: if your pick was wrong, the prize is behind ${single ? 'the other closed door' : `one of the ${closed.length} other closed doors`}.`,
          single
            ? `So switching wins exactly when your first pick was wrong: ${n - 1}/${n}.`
            : `Switching at random to one of them wins with ${n - 1}/${n} × 1/${closed.length} = ${show(knowsAns)} — still better than staying (1/${n}).`,
        ]
      : [
          'This host could have opened the prize door — he did not, and that is real information.',
          `Before anything opened, each of the ${n} doors was equally likely to hide the prize. Seeing door${opened === 1 ? '' : 's'} ${doorList(open)} empty rules those out and leaves the ${n - opened} closed doors (yours included) equally likely.`,
          `So the door you switch to wins with 1/${n - opened}${single ? '' : ` (each closed door has 1/${n - opened})`} — exactly the same as staying.`,
        ];
  const themes = [
    { title: ['Three doors', 'Switch or stay?', 'The game show'], thing: 'door', prize: 'a prize' },
    { title: ['Doors and a prize', 'The host opens a door', "Let's make a choice"], thing: 'door', prize: 'a prize' },
  ];
  const theme = rng.pick(themes);
  return {
    scenario: { mode: 'monty', doors: n, opened, host, ...(stay ? { stay: true } : {}) },
    title: n === 3 ? theme.title : [`${n} doors`, 'More doors', 'Switch or stay?'],
    setup: [
      `There are ${n} closed doors. ${theme.prize.replace(/^a/, 'A')} is behind one of them, put there at random; the others hide nothing.`,
      'You pick door 1.',
      host === 'knows'
        ? `The host knows where the prize is. He always opens ${opened === 1 ? 'one' : opened} of the other doors that do${opened === 1 ? 'es' : ''} not hide it (choosing at random when he can) and then lets you switch.`
        : `The host does not know where the prize is. He opens ${opened === 1 ? 'one' : opened} of the other doors at random${opened === 1 ? '' : ', all at once'} — and this time ${opened === 1 ? 'it happens' : 'they happen'} to be empty.`,
      `He opens door${opened === 1 ? '' : 's'} ${doorList(open)}: nothing there.`,
    ],
    question: stay ? 'If you stay with door 1, what is your chance of winning?' : `If you ${switchText}, what is your chance of winning?`,
    answer,
    wrong,
    steps,
    rule: host === 'knows' ? "A host who must avoid the prize gives you information through the door he leaves shut; your first pick keeps its original chance." : 'A host who opens at random and happens to show nothing does not favour any closed door: the remaining doors stay equally likely.',
    hints:
      host === 'knows'
        ? ['Start from your first pick: how often is it right?', 'The host never opens the prize door — when your first pick is wrong, where must the prize be?', single ? 'Switching wins exactly when the first pick was wrong.' : 'Switching wins when the first pick was wrong and you choose the right one of the other closed doors.']
        : ['Ask what the host knew. Could he have opened the prize door?', 'Seeing empty doors when the prize could have been there is evidence — but evidence for which door?', 'List every place the prize could be, and keep only the cases where his doors were empty.'],
    visual: { kind: 'chance', scene: 'doors', n, picked: 0, open },
    structure: `monty|${host}|${n === 3 ? 'three' : 'many'}|${stay ? 'stay' : 'switch'}`,
    skills: ['hypothesis testing', 'numerical reasoning', 'deduction'],
  };
}

const eqf = (a: Frac, b: Frac) => a.n === b.n && a.d === b.d;

/* ------------------------------- tier 3 ------------------------------- */

function bothGivenSpecific(rng: Rng): Built {
  if (rng.chance(0.5)) {
    return {
      scenario: { mode: 'both-given-specific', item: 'children' },
      title: ['The older child', 'Which one is the boy?', 'Family facts'],
      setup: ['A family with two children is chosen at random from all two-child families whose older child is a boy.', 'Each child is a boy or a girl with probability 1/2, independently of the other.'],
      question: 'What is the chance that both children are boys?',
      answer: frac(1, 2),
      wrong: [
        { f: frac(1, 3), reason: 'treats "the older child is a boy" like "at least one is a boy" — but here we know which child it is' },
        { f: frac(1, 4), reason: 'ignores the information: the chance of two boys in any family' },
        { f: frac(3, 4), reason: 'is the chance that at least one child is a boy' },
      ],
      steps: ['List the children oldest first: boy–boy, boy–girl, girl–boy, girl–girl.', '"The older child is a boy" keeps boy–boy and boy–girl — two equally likely families.', 'One of the two has two boys: 1/2. (Knowing which child is the boy leaves the other untouched.)'],
      rule: 'Information about a particular child pins that child down and says nothing about the other; "at least one" is a weaker statement.',
      hints: ['List the four equally likely families, oldest child first.', 'Which of them fit "the older child is a boy"?', 'Compare with "at least one is a boy": why are the answers different?'],
      visual: { kind: 'chance', scene: 'children', kids: [{ label: 'older', known: 'boy' }, { label: 'younger', known: null }] },
      structure: 'both-given-specific|children',
      skills: PROB,
    };
  }
  const faces = rng.pick([[6], [5, 6], [2, 4, 6]]);
  const f = faces.length;
  const what = f === 1 ? 'a six' : f === 2 ? 'a five or a six' : 'an even number';
  const short = f === 1 ? 'sixes' : f === 2 ? 'fives or sixes' : 'even';
  return {
    scenario: { mode: 'both-given-specific', item: 'dice', faces },
    title: ['The red die', 'Which die?', 'A peek at one die'],
    setup: ['A red die and a blue die, both fair, are rolled out of sight.', `A friend looks only at the red die and tells you truthfully: "The red die shows ${what}."`],
    question: `What is the chance that both dice show ${f === 3 ? 'even numbers' : short}?`,
    answer: frac(f, 6),
    wrong: [
      { f: frac(f, 12 - f), reason: 'treats "the red die" like "at least one die" — but here we know which die it is' },
      { f: frac(f * f, 36), reason: 'ignores the information: the chance of both before anything was known' },
      { f: frac(36 - (6 - f) ** 2, 36), reason: 'is the chance that at least one die qualifies' },
    ],
    steps: ['The red die is settled; the blue die is untouched by what the friend saw.', `So the question is only about the blue die: ${f} of its 6 faces ${f === 1 ? 'qualifies' : 'qualify'}.`, `Chance ${f}/6${frac(f, 6).d !== 6 ? ` = ${show(frac(f, 6))}` : ''}.`],
    rule: 'Information about a particular die pins that die down and says nothing about the other.',
    hints: ['Which die did the friend look at?', 'Does the red die tell you anything about the blue one?', 'Compare with "at least one die shows it": why is that different?'],
    visual: { kind: 'chance', scene: 'dice', dice: [{ face: f === 1 ? 6 : null, label: 'red' }, { face: null, label: 'blue' }] },
    structure: 'both-given-specific|dice',
    skills: PROB,
  };
}

function collision(rng: Rng, tier: number): Built {
  const [people, colours] = tier === 3 ? rng.pick([[4, 6], [4, 8], [5, 8], [4, 10], [5, 10], [3, 5], [5, 7], [4, 7], [3, 6], [4, 5], [3, 8], [4, 9], [5, 9], [3, 10], [5, 6], [4, 12]]) : rng.pick([[6, 10], [6, 8], [5, 12], [6, 7], [6, 9]]);
  let fall = 1;
  for (let k = 0; k < people; k++) fall *= colours - k;
  const allDiff = frac(fall, colours ** people);
  const ans = sub(frac(1), allDiff);
  const factors = Array.from({ length: people }, (_, k) => `${colours - k}`).join(' × ');
  const candidates: Wrong[] = [
    { f: frac(people, colours), reason: "adds one person's chance after another as if the clashes could not overlap" },
    { f: frac((people * (people - 1)) / 2, colours), reason: 'counts the pairs and gives each 1/' + colours + ', but the pairs overlap, so the chances cannot simply be added' },
    { f: sub(frac(1), frac((colours - 1) ** (people - 1), colours ** (people - 1))), reason: 'only checks everyone against the first person, not against each other' },
    { f: allDiff, reason: 'is the chance that everyone picks a different colour — the opposite event' },
  ];
  return {
    scenario: { mode: 'collision', people, colours },
    title: ['Shared colours', 'A birthday-style clash', 'Pick a colour'],
    setup: [`${people} people each pick one of ${colours} colours, at random and independently; every colour is equally likely.`],
    question: 'What is the chance that at least two of them pick the same colour?',
    answer: ans,
    wrong: candidates.filter((w) => w.f.n <= w.f.d),
    steps: [
      'Easier: the chance that all the colours are different.',
      `The first person can pick anything; the second must avoid 1 colour (${colours - 1}/${colours}), the third 2 (${colours - 2}/${colours}), and so on.`,
      `All different: ${factors} / ${colours}^${people} = ${show(allDiff)}.`,
      `At least two the same: 1 − ${show(allDiff)} = ${show(ans)}.`,
    ],
    rule: 'Count the opposite event — everyone different — by multiplying the shrinking choices, then subtract from 1.',
    hints: ['What is the opposite of "at least two the same"?', 'For everyone to differ, each new person must avoid the colours already taken.', 'Multiply those chances together, then subtract from 1.'],
    visual: { kind: 'chance', scene: 'colours', people, colours },
    structure: `collision|${tier}`,
    skills: PROB,
  };
}

/** P(a before b) by solving the "tail of recent tosses" equations exactly (Gaussian elimination on fractions). */
export function penneyExact(a: string, b: string): { answer: Frac; states: { tail: string; p: Frac }[] } {
  const states = [...new Set(['', ...[a, b].flatMap((w) => Array.from({ length: w.length }, (_, k) => w.slice(0, k)))])];
  const next = (tail: string, f: string): string => {
    const s = tail + f;
    if (s.endsWith(a)) return 'A';
    if (s.endsWith(b)) return 'B';
    // longest suffix that is a state
    for (let k = 0; k <= s.length; k++) if (states.includes(s.slice(k))) return s.slice(k);
    return '';
  };
  const N = states.length;
  // p(s) − ½ p(next H) − ½ p(next T) = ½[next H = A] + ½[next T = A]
  const M: Frac[][] = states.map((s, i) => {
    const row = Array.from({ length: N + 1 }, () => frac(0));
    row[i] = frac(1);
    for (const f of ['H', 'T']) {
      const t = next(s, f);
      if (t === 'A') row[N] = { ...frac(row[N].n * 2 + row[N].d, row[N].d * 2) };
      else if (t !== 'B') {
        const j = states.indexOf(t);
        row[j] = sub(row[j], frac(1, 2));
      }
    }
    return row;
  });
  for (let c = 0; c < N; c++) {
    const pr = M.findIndex((r, i) => i >= c && r[c].n !== 0);
    [M[c], M[pr]] = [M[pr], M[c]];
    const lead = M[c][c];
    M[c] = M[c].map((x) => frac(x.n * lead.d, x.d * lead.n));
    for (let r = 0; r < N; r++) {
      if (r === c || M[r][c].n === 0) continue;
      const k = M[r][c];
      M[r] = M[r].map((x, j) => sub(x, mul(k, M[c][j])));
    }
  }
  const p = M.map((r) => r[N]);
  return { answer: p[states.indexOf('')], states: states.map((tail, i) => ({ tail, p: p[i] })) };
}

/** Average number of tosses until a pattern first appears: the sum of 2^k over every k where its first k letters equal its last k. */
const wait = (w: string) => Array.from({ length: w.length }, (_, k) => k + 1).reduce((t, k) => (w.slice(0, k) === w.slice(-k) ? t + 2 ** k : t), 0);

function penneyGame(rng: Rng, len: number): Built {
  const all = len === 2 ? ['HH', 'HT', 'TH', 'TT'] : ['HHH', 'HHT', 'HTH', 'HTT', 'THH', 'THT', 'TTH', 'TTT'];
  let a = '';
  let b = '';
  let ex = penneyExact('HH', 'TT');
  for (let t = 0; t < 30; t++) {
    [a, b] = rng.sample(all, 2);
    ex = penneyExact(a, b);
    if (!(ex.answer.n * 2 === ex.answer.d)) break; // prefer pairs that are not 1/2
  }
  const ans = ex.answer;
  const fmt = (s: string) => s.split('').join(' ');
  const table = ex.states
    .filter((s) => s.tail !== '')
    .map((s) => `after ${fmt(s.tail)}: ${show(s.p)}`)
    .join('; ');
  return {
    scenario: { mode: 'penney', a, b },
    title: ["Penney's game", 'Which pattern first?', 'Race of the coin patterns'],
    setup: [`A fair coin is tossed again and again. Player A wins as soon as ${fmt(a)} appears in a row; player B wins as soon as ${fmt(b)} appears in a row.`],
    question: 'What is the chance that player A wins?',
    answer: ans,
    wrong: [
      { f: frac(1, 2), reason: 'reasons that both patterns are equally likely in any given tosses — but one pattern can grow out of the other’s start, so who comes first is not even' },
      { f: sub(frac(1), ans), reason: 'swaps the players: it is the chance that B wins' },
      { f: frac(1, 2 ** len), reason: `is the chance of ${fmt(a)} in one particular set of ${len} tosses, not of winning the race` },
      { f: frac(wait(b), wait(a) + wait(b)), reason: `compares the average waits (${wait(a)} tosses for ${fmt(a)}, ${wait(b)} for ${fmt(b)}) as if they set the odds — they do not decide who comes first` },
    ],
    steps: [
      'Only the last few tosses matter. Write p(tail) for A’s chance of winning after the tosses so far end in that tail.',
      `Each p is the average of the two ways the next toss can go, with p = 1 once ${fmt(a)} appears and p = 0 once ${fmt(b)} does.`,
      `Solving these equations: ${table}.`,
      `From the start (nothing tossed yet): p = ${show(ans)}.`,
    ],
    rule: 'Follow the last tosses as states: each state’s winning chance is the average of the two next states, with the patterns as winning and losing ends.',
    hints: ['Does one pattern begin the way the other ends?', 'Track only the last few tosses: which tails can lead to each pattern?', 'Write each tail’s chance of A winning as the average of where the next toss takes it.'],
    visual: { kind: 'chance', scene: 'coins', rows: [{ label: 'A', coins: a.split('') as ('H' | 'T')[] }, { label: 'B', coins: b.split('') as ('H' | 'T')[] }] },
    structure: `penney|${len}`,
    skills: ['numerical reasoning', 'hypothesis testing', 'deduction'],
  };
}

/** "At least one die shows f": the chance of a high total — conditioning on a fact about either die. */
function sumGivenOne(rng: Rng): Built {
  const face = rng.pick([4, 5, 6]);
  const target = rng.int(face + 3, Math.min(12, face + 5));
  const fit: string[] = [];
  let pass = 0;
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++) {
      if (a !== face && b !== face) continue;
      fit.push(`${a}+${b}`);
      if (a + b >= target) pass++;
    }
  const ans = frac(pass, fit.length);
  const totals = (t: number) => Array.from({ length: 13 - t }, (_, k) => 6 - Math.abs(t + k - 7)).reduce((x, y) => x + y, 0);
  const known = frac(Math.max(0, Math.min(6, 7 - (target - face))), 6);
  const word = face === 6 ? 'six' : face === 5 ? 'five' : 'four';
  return {
    scenario: { mode: 'sum-given-one', face, target },
    title: ['A hint about the dice', 'At least one ' + word, 'High total?'],
    setup: ['Two fair dice are rolled out of sight.', `A friend looks and tells you truthfully: "At least one of them shows a ${word}."`],
    question: `What is the chance that the dice add up to ${target} or more?`,
    answer: ans,
    wrong: [
      { f: frac(totals(target), 36), reason: 'ignores what the friend said: the chance before any information' },
      { f: known, reason: `treats it as if you knew which die shows the ${word} — "at least one" does not say which` },
      { f: sub(frac(1), ans), reason: `is the chance of a total below ${target}` },
    ],
    steps: [
      `Rolls with at least one ${word}: ${fit.length} of the 36 (the ${word} on the first die, on the second, or both — ${face}+${face} counted once).`,
      `Of these, the ones adding up to ${target} or more: ${pass}.`,
      `So ${pass}/${fit.length}${frac(pass, fit.length).d !== fit.length ? ` = ${show(ans)}` : ''}.`,
    ],
    rule: 'Condition on exactly what you were told: keep the rolls that fit it, then count the ones you want among them.',
    hints: [`List the rolls with at least one ${word} — how many are there?`, `Remember ${face}+${face} is a single roll.`, `Among those rolls, count the totals of ${target} or more.`],
    visual: { kind: 'chance', scene: 'dice', dice: [{ face: null }, { face: null }] },
    structure: 'sum-given-one',
    skills: PROB,
  };
}

/* ------------------------------- tier 4 ------------------------------- */

function traitBoy(rng: Rng): Built {
  const trait = rng.pick(['weekday', 'month', 'season'] as const);
  const T = { weekday: 7, month: 12, season: 4 }[trait];
  const label = { weekday: 'born on a Tuesday', month: 'born in January', season: 'born in spring' }[trait];
  const each = { weekday: 'born on any day of the week with probability 1/7', month: 'born in any month with probability 1/12', season: 'born in any season with probability 1/4' }[trait];
  const ans = frac(2 * T - 1, 4 * T - 1);
  return {
    scenario: { mode: 'trait-boy', trait },
    title: ['The Tuesday boy', 'A boy with a detail', 'Family facts, again'],
    setup: [
      `A family with two children is chosen at random from all two-child families with at least one boy ${label}.`,
      `Each child is a boy or a girl with probability 1/2 and ${each}, all independently.`,
    ],
    question: 'What is the chance that both children are boys?',
    answer: ans,
    wrong: [
      { f: frac(1, 3), reason: 'ignores the detail — but a second boy gives a family a second chance to have the detail, so the detail changes which families count' },
      { f: frac(1, 2), reason: `treats the boy ${label} as one particular child, like "the older child"` },
      { f: sub(frac(1), ans), reason: 'is the chance that the other child is a girl' },
    ],
    steps: [
      `Give each child a type: boy or girl, with one of ${T} equally likely ${trait === 'weekday' ? 'days' : trait === 'month' ? 'months' : 'seasons'} — ${2 * T} equally likely types, so ${2 * T} × ${2 * T} = ${4 * T * T} equally likely families.`,
      `Families with no boy ${label}: ${2 * T - 1} × ${2 * T - 1} = ${(2 * T - 1) ** 2}. So ${4 * T * T - (2 * T - 1) ** 2} families fit.`,
      `Two-boy families that fit: ${T} × ${T} boy–boy families minus the ${(T - 1) ** 2} with neither boy ${label} = ${T * T - (T - 1) ** 2}.`,
      `So ${2 * T - 1}/${4 * T - 1}: between "at least one boy" (1/3) and "the older is a boy" (1/2).`,
    ],
    rule: 'Count families, not children: a detail that a second boy could also have makes two-boy families more likely to qualify.',
    hints: ['Give each child a full type, sex and ' + (trait === 'weekday' ? 'day' : trait === 'month' ? 'month' : 'season') + ', all equally likely.', 'Count the families with at least one such boy by counting those with none.', 'Then count how many of those families have two boys.'],
    visual: { kind: 'chance', scene: 'children', kids: [{ label: 'older', known: null }, { label: 'younger', known: null }] },
    structure: `trait-boy|${trait}`,
    skills: ['numerical reasoning', 'hypothesis testing', 'deduction'],
  };
}

/** Three dice where each beats the next with the same chance (searched, then checked by enumeration). */
function diceCycle(rng: Rng): Built {
  // each set is a cycle (checked by enumeration in the tests); the order is normalised below
  const LIB = [
    [[2, 2, 4, 4, 9, 9], [1, 1, 6, 6, 8, 8], [3, 3, 5, 5, 7, 7]],
    [[0, 0, 4, 4, 4, 4], [3, 3, 3, 3, 3, 3], [2, 2, 2, 2, 6, 6]],
    [[3, 3, 3, 3, 3, 6], [2, 2, 2, 5, 5, 5], [1, 4, 4, 4, 4, 4]],
  ];
  const set = rng.pick(LIB);
  const rot = rng.int(0, 2);
  let dice = [0, 1, 2].map((k) => set[(k + rot) % 3]);
  const wins = (x: number[], y: number[]) => x.reduce((s, p) => s + y.filter((q) => p > q).length, 0);
  if (wins(dice[0], dice[1]) * 2 < 36) dice = [dice[0], dice[2], dice[1]]; // make die 0 beat die 1
  const names = rng.pick([['Red', 'Blue', 'Green'], ['Amber', 'Teal', 'Violet'], ['Oak', 'Ash', 'Elm']]);
  const beats = (x: number[], y: number[]) => frac(x.reduce((s, p) => s + y.filter((q) => p > q).length, 0), 36);
  const p01 = beats(dice[0], dice[1]);
  const p12 = beats(dice[1], dice[2]);
  const p20 = beats(dice[2], dice[0]);
  const [A, B, Cc] = names;
  const sums = dice.map((d) => d.reduce((x, y) => x + y, 0));
  const sameSums = sums.every((s) => s === sums[0]);
  return {
    scenario: { mode: 'dice-cycle', dice },
    title: ['Strange dice', 'Who beats whom?', 'Dice duels'],
    setup: [`Three fair dice have unusual faces: ${names.map((n, k) => `${n}: ${dice[k].join(', ')}`).join(' · ')}.`, 'Two of them are rolled against each other; the higher number wins (these dice never tie).'],
    question: 'Which statement is true?',
    statements: [
      { text: `${A} usually beats ${B}, ${B} usually beats ${Cc}, and ${Cc} usually beats ${A}.`, correct: true },
      { text: `${A} usually beats ${B} and ${B} usually beats ${Cc}, so ${A} usually beats ${Cc}.`, correct: false, reason: `treats "usually beats" like "is taller than": it does not pass along — ${Cc} beats ${A} with chance ${show(p20)}` },
      {
        text: sameSums ? `They are evenly matched: each die's faces add up to ${sums[0]}.` : 'They are evenly matched: each wins half its duels.',
        correct: false,
        reason: sameSums ? 'assumes equal totals make the dice even — but head-to-head chances depend on how the faces pair up' : 'says the dice are even, but every duel here has a clear favourite',
      },
      { text: `${B} usually beats ${A}, ${Cc} usually beats ${B}, and ${A} usually beats ${Cc}.`, correct: false, reason: `reverses every duel: for example ${A} beats ${B} with chance ${show(p01)}` },
    ],
    steps: [
      `Compare every face of one die with every face of the other: 6 × 6 = 36 equally likely pairs per duel.`,
      `${A} against ${B}: ${A} is higher in ${p01.n * (36 / p01.d)} of 36 pairs — ${show(p01)}.`,
      `${B} against ${Cc}: ${show(p12)}. ${Cc} against ${A}: ${show(p20)}.`,
      'Each die beats the next and loses to the one before — a cycle, like rock, paper, scissors.',
    ],
    rule: '"Beats more often than not" need not be transitive: count each duel over all face pairs.',
    hints: ['Take one pair of dice at a time and compare all 36 face pairs.', 'Count how often the first die shows the higher number.', 'Do the same for the other two pairs — and check whether the results chain.'],
    visual: { kind: 'chance', scene: 'special-dice', dice: names.map((name, k) => ({ name, faces: dice[k] })) },
    structure: 'dice-cycle',
    skills: ['numerical reasoning', 'deduction', 'hypothesis testing'],
  };
}

/** Builds one scenario for the tier. */
export function buildScenario(rng: Rng, tier: 1 | 2 | 3 | 4): Built {
  const modes: Record<number, (() => Built)[]> = {
    1: [() => diceSum(rng), () => diceAtLeast(rng), () => coinsK(rng), () => cardOr(rng)],
    2: [() => monty(rng, 2), () => secondCard(rng), () => atLeastOneSix(rng), () => bothGivenOne(rng), () => diceExtreme(rng), () => bothCardsGivenOne(rng)],
    3: [() => monty(rng, 3), () => bothGivenSpecific(rng), () => collision(rng, 3), () => penneyGame(rng, 2), () => sumGivenOne(rng)],
    4: [() => traitBoy(rng), () => penneyGame(rng, 3), () => diceCycle(rng), () => monty(rng, 4), () => collision(rng, 4)],
  };
  return rng.pick(modes[tier])();
}
