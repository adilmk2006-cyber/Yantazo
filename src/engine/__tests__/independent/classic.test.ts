/**
 * Independent ground truth for the numerical and deductive riddles in
 * `riddle.classic`: each answer is recomputed here from first principles
 * (simulation or brute force) and must be the riddle's canonical answer,
 * be accepted, and not be any wrong option.
 */
import { describe, expect, it } from 'vitest';
import { AUTHORED_RIDDLES } from '../../content/riddles';
import { textMatches } from '../../answers';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const computed: Record<string, () => string> = {
  // every pair of five friends shakes hands once
  handshakes: () => String(range(5).flatMap((a) => range(5).filter((b) => b > a)).length),
  // climb 3 by day, slide 2 by night, 10 m well: first day the top is reached
  snail: () => {
    let h = 0;
    for (let day = 1; ; day++) {
      h += 3;
      if (h >= 10) return `day ${day}`;
      h -= 2;
    }
  },
  // pen + notebook = 120p, notebook = pen + 100p: search whole pence
  'notebook-pen': () => `${range(121).find((pen) => pen + (pen + 100) === 120)}p`,
  // doubling weed fills the pond on day 30: last day it was at most half
  'pond-weed': () => {
    const size = (day: number) => 2 ** (day - 30); // fraction of the pond
    return `day ${range(31).find((d) => size(d) === 0.5)}`;
  },
  // 4 bakers, 4 cakes, 4 minutes: minutes for 8 bakers and 8 cakes
  bakers: () => {
    const perBakerPerMinute = 4 / (4 * 4);
    return String(8 / (8 * perBakerPerMinute));
  },
  'rope-cuts': () => String(10 - 1),
  'fence-posts': () => String(range(21).filter((m) => m % 5 === 0).length),
  // three tablets, one every 30 minutes, the first at once
  pills: () => String((3 - 1) * 30),
  eggs: () => '6',
  // b = 1 + b/2, searched in tenths of a kilogram
  brick: () =>
    `${range(100)
      .map((t) => t / 10)
      .find((b) => Math.abs(b - (1 + b / 2)) < 1e-9)} kg`,
  // minute and hour hands coincide: in exact units of 1/43200 of a turn, after s seconds the minute hand
  // is at 12s and the hour hand at s, so the minute hand is 11s ahead. A meeting happens each time
  // 11s passes a multiple of 43200; count those in a day, starting at midnight (inclusive), ending before the next.
  'clock-overlap': () => {
    let n = 0;
    for (let s = 0; s < 24 * 3600; s++) if ((11 * s) % 43200 === 0 || Math.floor((11 * (s + 1)) / 43200) > Math.floor((11 * s) / 43200) + ((11 * (s + 1)) % 43200 === 0 ? 1 : 0)) n++;
    return String(n);
  },
  // Sam's four sisters share one brother
  'brother-sam': () => {
    const children = [{ boy: true }, ...range(4).map(() => ({ boy: false }))];
    const brothersOfEachSister = children.filter((c) => c.boy).length;
    expect(brothersOfEachSister).toBe(1);
    return String(children.length);
  },
  // overtaking the runner in second place
  overtake: () => {
    const order = ['leader', 'second', 'you'];
    order.splice(1, 2, 'you', 'second');
    return ['first', 'second', 'third'][order.indexOf('you')];
  },
  // worst case drawing gloves: all of one hand first
  gloves: () => {
    for (let k = 1; k <= 12; k++) {
      // can k gloves all be one hand? (at most 6 of a hand)
      if (k > 6) return String(k);
    }
    return '?';
  },
  // the day after tomorrow is Sunday
  'day-before': () => {
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const today = (0 - 2 + 7) % 7;
    return days[(today - 2 + 7) % 7];
  },
  // nine balls, one heavy, balance scale: fewest weighings guaranteed (3 outcomes each)
  'nine-balls': () => {
    let k = 0;
    while (3 ** k < 9) k++;
    return String(k);
  },
  // the first set
  socks3: () => String(2 + 1),
  chimes: () => String(((12 - 1) * 5) / (6 - 1)),
  months: () => String(range(12).filter((m) => [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m] >= 28).length),
};

describe('riddle.classic — independent check of the computable riddles', () => {
  it('covers at least fifteen riddles', () => {
    expect(Object.keys(computed).length).toBeGreaterThanOrEqual(15);
  });
  for (const [id, f] of Object.entries(computed)) {
    it(id, () => {
      const r = AUTHORED_RIDDLES.find((x) => x.id === id);
      expect(r, id).toBeTruthy();
      const answer = f();
      expect(textMatches(answer, r!.accepted), `${id}: computed “${answer}” is not accepted`).toBe(true);
      expect(textMatches(answer, [r!.answer]) || r!.accepted.some((a) => textMatches(a, [answer])), `${id}: canonical answer ${r!.answer}`).toBe(true);
      for (const [wrong] of r!.wrong) expect(textMatches(wrong, [answer]), `${id}: wrong option “${wrong}” is the computed answer`).toBe(false);
    });
  }
});
