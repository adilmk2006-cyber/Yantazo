/**
 * W15 — calendars (Curiosity Wing, Curios). Day riddles ("if the day after
 * tomorrow is Friday…"), the weekday of a date some days on, months with
 * five Fridays, leap-year traps and when a year's calendar comes round again.
 *
 * Tier 1: one-step day riddles. Tier 2: two-step riddles; a date later in
 * the same month. Tier 3: dates across months; which month has five of a
 * weekday; days across February in leap and century years. Tier 4: when a
 * calendar repeats; dates across years; leap years across a century.
 *
 * Every weekday the puzzles state or ask comes from two independent methods
 * (`curios/calendar.ts`: Zeller's congruence and a running day count from
 * 1 January 1600), and `verify()` works each answer out again by a
 * different path. No `Date` anywhere.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { CalendarVisual, Difficulty, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Ymd } from '../../curios/calendar';
import { MONTHS, WEEKDAYS, addDays, dateText, dayCount, daysBetween, daysOn, isLeap, monthLength, nextRepeat, weekday, weekdayByCount, zeller } from '../../curios/calendar';

/** Keeps the first option for each value (run after the other filters, so a dropped option never hides a good one). */
const firstOfEach = <T extends { v: unknown }>(x: T, i: number, arr: T[]) => arr.findIndex((y) => y.v === x.v) === i;

type Mode = 'riddle' | 'month' | 'span' | 'five' | 'february' | 'repeat' | 'leapcount';

const MODES: Record<Difficulty, Mode[]> = {
  1: ['riddle', 'month'],
  2: ['riddle', 'month'],
  3: ['span', 'five', 'february'],
  4: ['repeat', 'span', 'leapcount'],
};

const DAY_PHRASE: Record<number, string> = {
  [-3]: 'three days ago',
  [-2]: 'the day before yesterday',
  [-1]: 'yesterday',
  0: 'today',
  1: 'tomorrow',
  2: 'the day after tomorrow',
  3: 'three days from now',
};
const wd = (i: number) => WEEKDAYS[((i % 7) + 7) % 7];
const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
const dayList = (ds: number[]) =>
  ds
    .map(ordinal)
    .join(', ')
    .replace(/, ([^,]+)$/, ' and $1');

interface Built {
  mode: Mode;
  prompt: string;
  setup: string[];
  number?: number;
  text?: string;
  wrong: { v: string; why: string }[];
  steps: string[];
  hints: [string, string, string];
  answerVisual?: CalendarVisual;
  data: Record<string, number>;
  /** The reasoning shape, for the fingerprint. */
  shape: string;
}

function monthVisual(y: number, m: number, marks: { day: number; label: string }[]): CalendarVisual {
  return { kind: 'calendar', year: y, month: m, first: weekday({ y, m, d: 1 }), days: monthLength(y, m), marks };
}

function riddle(rng: Rng, tier: Difficulty): Built {
  const p = rng.pick([-3, -2, -1, 1, 2, 3]);
  const q = tier === 1 ? 0 : rng.pick([-2, -1, 1, 2, 0].filter((x) => x !== p));
  const named = rng.int(0, 6);
  const answer = named + (q - p);
  const gap = Math.abs(q - p);
  const dir = q > p ? 'after' : 'before';
  const P = DAY_PHRASE[p];
  const Q = DAY_PHRASE[q];
  const premise = `If ${P} ${p < 0 ? 'was' : 'is'} ${wd(named)}`;
  const ask = q < 0 ? `what day was ${Q}` : q === 0 ? 'what day is it today' : `what day will it be ${Q}`;
  const wrong = [
    { v: wd(named - (q - p)), why: `counts the ${days(gap)} the wrong way: ${Q} is ${days(gap)} ${dir} ${P}` },
    { v: wd(answer + 1), why: `is one day out: ${Q} is ${days(gap)} ${dir} ${P}, not ${days(gap + (q > p ? 1 : -1))}` },
    { v: wd(answer - 1), why: `is one day out: ${Q} is ${days(gap)} ${dir} ${P}, not ${days(gap + (q > p ? -1 : 1))}` },
    { v: wd(named), why: `is the day named for ${P}, not ${Q}` },
  ]
    .filter((x) => x.v !== wd(answer) && !/not 0 days/.test(x.why))
    .filter(firstOfEach);
  return {
    mode: 'riddle',
    prompt: `${premise}, ${ask}?`,
    setup: ['Count the days one at a time if it helps.'],
    text: wd(answer),
    wrong: wrong.slice(0, 3),
    steps: [
      `${P[0].toUpperCase()}${P.slice(1)} is ${days(Math.abs(p))} ${p < 0 ? 'before' : 'after'} today${q === 0 ? '' : `, and ${Q} is ${days(Math.abs(q))} ${q < 0 ? 'before' : 'after'} today`}.`,
      `So ${Q} is ${days(gap)} ${dir} ${P}: ${gap} day${gap === 1 ? '' : 's'} ${dir} ${wd(named)} is ${wd(answer)}.`,
    ],
    hints: [
      'Put both days on the same line: how many days is each from today?',
      `How many days separate ${P} and ${Q}, and in which direction?`,
      `Count that many days on from ${wd(named)} — forwards or backwards.`,
    ],
    data: { p, q, named },
    shape: `${q > p ? 'forward' : 'back'}|gap${gap}|${q === 0 ? 'today' : 'other'}`,
  };
}

/** A date with its weekday, and the one asked about, n days on. */
function spanLike(rng: Rng, tier: Difficulty, sameMonth: boolean): Built {
  for (let k = 0; k < 40; k++) {
    const y = tier === 4 ? rng.pick([1899, 1999, 2027, 2028, 2031, 2099, 2100, 2199]) : rng.int(2024, 2035);
    const m = sameMonth ? rng.int(1, 12) : tier === 4 ? rng.int(9, 12) : rng.int(1, 9);
    const d = rng.int(1, sameMonth ? 10 : 28);
    const from: Ymd = { y, m, d };
    const n = sameMonth ? (tier === 1 ? rng.int(2, 13) : rng.int(5, monthLength(y, m) - d)) : tier === 4 ? rng.int(120, 400) : rng.int(30, 200);
    const to = addDays(from, n);
    if (sameMonth && to.m !== m) continue;
    const w1 = weekday(from);
    const w2 = weekday(to);
    // the classic slips
    const span30 = (to.y - from.y) * 360 + (to.m - from.m) * 30 + (to.d - from.d);
    const febs: number[] = [];
    for (let yy = from.y; yy <= to.y; yy++) if (dayCount({ y: yy, m: 2, d: 28 }) >= dayCount(from) && dayCount({ y: yy, m: 3, d: 1 }) <= dayCount(to)) febs.push(yy);
    const leapFeb = febs.find((yy) => isLeap(yy));
    const centuryFeb = febs.find((yy) => yy % 4 === 0 && !isLeap(yy));
    const wrong = [
      ...(leapFeb ? [{ v: wd(w1 + n - 1), why: `forgets 29 February ${leapFeb}: ${leapFeb} is a leap year` }] : []),
      ...(centuryFeb ? [{ v: wd(w1 + n + 1), why: `adds a 29 February ${centuryFeb}, which ${centuryFeb} does not have: a century year is a leap year only if it divides by 400` }] : []),
      ...(!sameMonth ? [{ v: wd(w1 + span30), why: 'treats every month as 30 days long' }] : []),
      { v: wd(w1 + n + 1), why: `counts both ${dateText(from)} and ${dateText(to)}: they are ${days(n)} apart, not ${n + 1}` },
      { v: wd(w1 - n), why: `counts the ${days(n)} backwards from ${dateText(from)}` },
      { v: wd(w1 + n - 1), why: `is one day short: ${dateText(to)} is ${days(n)} after ${dateText(from)}` },
    ]
      .filter((x) => x.v !== wd(w2))
      .filter(firstOfEach);
    if (wrong.length < 3) continue;
    const marks =
      to.m === from.m && to.y === from.y
        ? [
            { day: from.d, label: 'given' },
            { day: to.d, label: 'asked' },
          ]
        : [{ day: to.d, label: 'asked' }];
    return {
      mode: sameMonth ? 'month' : 'span',
      prompt: `${dateText(from)} is a ${WEEKDAYS[w1]}. What day of the week is ${dateText(to)}?`,
      setup: tier === 4 ? ['A year is a leap year if it divides by 4 — except century years, which must divide by 400.'] : ['Months have 31, 30 or 28 days (29 in a leap year).'],
      text: WEEKDAYS[w2],
      wrong: wrong.slice(0, 3),
      steps: [
        `From ${dateText(from)} to ${dateText(to)} is ${days(n)}${febs.length ? ` (taking in February ${febs.join(' and ')}${leapFeb ? `, with 29 February ${leapFeb}` : ''}${centuryFeb ? `; ${centuryFeb} is not a leap year` : ''})` : ''}.`,
        `${n} = ${Math.floor(n / 7)} weeks and ${n % 7} day${n % 7 === 1 ? '' : 's'}, so the weekday moves on ${n % 7}: ${WEEKDAYS[w1]} → ${WEEKDAYS[w2]}.`,
      ],
      hints: [
        'Count the days between the two dates month by month.',
        'Whole weeks do not change the weekday: only the remainder after dividing by 7 matters.',
        tier === 4 ? 'Check every February on the way: is that year a leap year?' : 'Move the weekday on by the remainder.',
      ],
      answerVisual: monthVisual(to.y, to.m, marks),
      data: { y: from.y, m: from.m, d: from.d, n },
      shape: `${leapFeb ? 'leap-feb' : centuryFeb ? 'century-feb' : 'no-feb'}|${to.y !== from.y ? 'new-year' : 'same-year'}|${n < 7 ? 'days' : n < 35 ? 'weeks' : 'months'}`,
    };
  }
  reject('no clean span');
}

function five(rng: Rng): Built {
  for (let k = 0; k < 30; k++) {
    const y = rng.int(2024, 2040);
    const target = rng.pick([4, 4, 5, 6, 0]);
    const withFive = MONTHS.map((_, i) => i + 1).filter((m) => daysOn(y, m, target).length === 5);
    const withFour = MONTHS.map((_, i) => i + 1).filter((m) => daysOn(y, m, target).length === 4);
    if (!withFive.length || withFour.length < 3) continue;
    const right = rng.pick(withFive);
    const others = rng.sample(withFour, 3);
    const name = `${WEEKDAYS[target]}s`;
    return {
      mode: 'five',
      prompt: `Which of these months of ${y} has five ${name}?`,
      setup: ['A month has five of a weekday only if it has more than 28 days and that weekday falls early enough.'],
      text: `${MONTHS[right - 1]} ${y}`,
      wrong: others.map((m) => ({
        v: `${MONTHS[m - 1]} ${y}`,
        why: `starts on a ${WEEKDAYS[weekday({ y, m, d: 1 })]}, so its ${name} are the ${dayList(daysOn(y, m, target))} — only four`,
      })),
      steps: [
        `${MONTHS[right - 1]} ${y} has ${monthLength(y, right)} days and starts on a ${WEEKDAYS[weekday({ y, m: right, d: 1 })]}.`,
        `Its ${name} fall on the ${dayList(daysOn(y, right, target))}: five of them.`,
      ],
      hints: [
        'Four weeks are 28 days, so every month has at least four of each weekday.',
        'The extra days at the end of a month (29th, 30th, 31st) decide which weekdays come five times.',
        'Find the weekday of each month’s 1st.',
      ],
      answerVisual: monthVisual(
        y,
        right,
        daysOn(y, right, target).map((d) => ({ day: d, label: WEEKDAYS[target] })),
      ),
      data: { y, target, right },
      shape: `${WEEKDAYS[target]}|${monthLength(y, right)}`,
    };
  }
  reject('no year with one five-weekday month among four');
}

function february(rng: Rng): Built {
  const y = rng.pick([1900, 2000, 2100, 2200, 2400, 2024, 2028, 2027, 2030]);
  const d1 = rng.int(5, 25);
  const d2 = rng.int(1, 20);
  const from: Ymd = { y, m: 2, d: d1 };
  const to: Ymd = { y, m: 3, d: d2 };
  const n = daysBetween(from, to);
  const flip = isLeap(y) ? n - 1 : n + 1;
  const wrong = [
    {
      v: String(flip),
      why: isLeap(y)
        ? `forgets 29 February: ${y} is a leap year`
        : y % 4 === 0
          ? `treats ${y} as a leap year; it divides by 4, but a century year must also divide by 400`
          : `adds a 29 February; ${y} does not divide by 4, so it is not a leap year`,
    },
    { v: String(n + 30 - monthLength(y, 2)), why: `treats February as 30 days long` },
    { v: String(n + 1 === flip ? n - 1 : n + 1), why: n + 1 === flip ? 'is one day short: count from the first date up to the second' : `counts both ${dateText(from)} and ${dateText(to)}` },
  ]
    .filter((x) => Number(x.v) !== n)
    .filter(firstOfEach);
  if (wrong.length < 3) wrong.push({ v: String(n + 3), why: 'treats February as 31 days long' });
  return {
    mode: 'february',
    prompt: `How many days are there from ${dateText(from)} to ${dateText(to)}?`,
    setup: ['A year is a leap year if it divides by 4 — except century years, which must divide by 400.'],
    number: n,
    wrong: wrong.slice(0, 3),
    steps: [
      `${y} ${isLeap(y) ? 'is' : 'is not'} a leap year${y % 100 === 0 ? ` (a century year: ${y % 400 === 0 ? 'it divides by 400' : 'it does not divide by 400'})` : ''}, so February ${y} has ${monthLength(y, 2)} days.`,
      `From ${dateText(from)} to the end of February is ${monthLength(y, 2) - d1} days; then ${d2} more to ${dateText(to)}: ${monthLength(y, 2) - d1} + ${d2} = ${n}.`,
    ],
    hints: [`Is ${y} a leap year? Check the century rule.`, 'Count to the end of February first, then on into March.', 'Count the days between, not the dates: do not count both ends.'],
    answerVisual: monthVisual(y, 2, [{ day: d1, label: 'start' }]),
    data: { y, d1, d2 },
    shape: `${isLeap(y) ? 'leap' : 'common'}|${y % 100 === 0 ? 'century' : 'ordinary'}`,
  };
}

function repeat(rng: Rng): Built {
  for (let k = 0; k < 20; k++) {
    const y = rng.int(2025, 2090);
    const r = nextRepeat(y);
    const jan = weekday({ y, m: 1, d: 1 });
    const sameDayOtherLeap: number[] = [];
    for (let z = y + 1; z < r; z++) if (weekday({ y: z, m: 1, d: 1 }) === jan) sameDayOtherLeap.push(z);
    const wrong = [
      ...sameDayOtherLeap.map((z) => ({
        v: String(z),
        why: `starts on a ${WEEKDAYS[jan]} too, but ${z} ${isLeap(z) ? 'is' : 'is not'} a leap year and ${y} ${isLeap(y) ? 'is' : 'is not'}, so from March on the weekdays differ`,
      })),
      ...(y + 7 !== r
        ? [{ v: String(y + 7), why: `assumes the weekdays move on one a year; a leap year moves them two, so ${y + 7} starts on a ${WEEKDAYS[weekday({ y: y + 7, m: 1, d: 1 })]}` }]
        : []),
      ...(y + 28 > r ? [{ v: String(y + 28), why: `is the full 28-year cycle, but ${r} comes sooner` }] : []),
      ...(weekday({ y: y + 4, m: 1, d: 1 }) !== jan ? [{ v: String(y + 4), why: `assumes four years bring it back; ${y + 4} starts on a ${WEEKDAYS[weekday({ y: y + 4, m: 1, d: 1 })]}` }] : []),
    ]
      .filter((x) => Number(x.v) !== r)
      .filter(firstOfEach);
    if (wrong.length < 3) continue;
    return {
      mode: 'repeat',
      prompt: `In which year will a calendar for ${y} next be exactly right again — every date on the same day of the week?`,
      setup: ['A year is a leap year if it divides by 4 — except century years, which must divide by 400.'],
      number: r,
      wrong: wrong.slice(0, 3),
      steps: [
        `${y} starts on a ${WEEKDAYS[jan]} and ${isLeap(y) ? 'is' : 'is not'} a leap year.`,
        'Each ordinary year moves 1 January on one weekday, each leap year two.',
        `The first later year that starts on a ${WEEKDAYS[jan]} and ${isLeap(y) ? 'is' : 'is not'} a leap year is ${r}.`,
      ],
      hints: [
        'A calendar fits again when the year starts on the same weekday and has the same number of days.',
        'Ordinary years move the weekday of 1 January on by one; leap years by two.',
        'Step on year by year, keeping track of the weekday and whether the year is a leap year.',
      ],
      data: { y },
      shape: `${r - y}|${isLeap(y) ? 'leap' : 'common'}`,
    };
  }
  reject('no repeat with three distinct slips');
}

function leapCount(rng: Rng): Built {
  // both ends leap years, across a century year that is not one: three different slips every time
  const century = rng.pick([1900, 2100, 2200, 2300]);
  const y1 = century - 4 * rng.int(1, 7);
  const y2 = century + 4 * rng.int(1, 7);
  const leaps: number[] = [];
  for (let y = y1; y <= y2; y++) if (isLeap(y)) leaps.push(y);
  const n = leaps.length;
  const wrong = [
    { v: String(n + 1), why: `counts ${century} as a leap year; a century year must divide by 400` },
    { v: String(n - 1), why: `leaves out ${y1} at the start; both ends count, and ${y1} is a leap year` },
    { v: String(n - 2), why: `leaves out both ends; ${y1} and ${y2} are leap years and both count` },
  ];
  return {
    mode: 'leapcount',
    prompt: `How many leap years are there from ${y1} to ${y2}, counting both?`,
    setup: ['A year is a leap year if it divides by 4 — except century years, which must divide by 400.'],
    number: n,
    wrong,
    steps: [
      `The years from ${y1} to ${y2} that divide by 4 are ${n + 1} in all, from ${y1} to ${y2} in steps of 4.`,
      `${century} is a century year that does not divide by 400, so it is not a leap year: ${n + 1} − 1 = ${n}.`,
    ],
    hints: [
      'List the years that are multiples of four, from the first to the last.',
      `Check ${century}: a century year needs to be a multiple of four hundred.`,
      'Count both ends if they are leap years.',
    ],
    data: { y1, y2 },
    shape: `${century}|${y2 - y1 > 30 ? 'long' : 'short'}`,
  };
}

interface CalendarHidden {
  mode: Mode;
  data: Record<string, number>;
  [k: string]: unknown;
}

/** The answer worked out again, by different paths from the generator's (verify). */
export function recompute(mode: Mode, d: Record<string, number>): string {
  if (mode === 'riddle') {
    // walk day by day from the named day to the asked one
    let i = d.named;
    const step = d.q > d.p ? 1 : -1;
    for (let k = d.p; k !== d.q; k += step) i += step;
    return wd(i);
  }
  if (mode === 'month' || mode === 'span') {
    const from = { y: d.y, m: d.m, d: d.d };
    // the target found by its running count, its weekday by Zeller and by the count, and both checked
    let target = from;
    let left = d.n;
    while (left > 0) {
      const rest = monthLength(target.y, target.m) - target.d;
      if (left <= rest) {
        target = { ...target, d: target.d + left };
        left = 0;
      } else {
        left -= rest + 1;
        target = target.m === 12 ? { y: target.y + 1, m: 1, d: 1 } : { y: target.y, m: target.m + 1, d: 1 };
      }
    }
    const a = zeller(target);
    const b = (weekdayByCount(from) + d.n) % 7;
    if (a !== b) throw new Error('the two methods disagree');
    return WEEKDAYS[a];
  }
  if (mode === 'five') {
    let count = 0;
    for (let day = 1; day <= monthLength(d.y, d.right); day++) if (zeller({ y: d.y, m: d.right, d: day }) === d.target) count++;
    if (count !== 5) throw new Error('the marked month does not have five');
    return `${MONTHS[d.right - 1]} ${d.y}`;
  }
  if (mode === 'february') {
    // step a day at a time, and compare with the running count
    let n = 0;
    let cur: Ymd = { y: d.y, m: 2, d: d.d1 };
    while (!(cur.m === 3 && cur.d === d.d2)) {
      cur = addDays(cur, 1);
      n++;
    }
    if (n !== dayCount({ y: d.y, m: 3, d: d.d2 }) - dayCount({ y: d.y, m: 2, d: d.d1 })) throw new Error('the two counts disagree');
    return String(n);
  }
  if (mode === 'repeat') {
    // same weekday of 1 January by Zeller and by the count, and the same leap status
    for (let z = d.y + 1; z < d.y + 60; z++) {
      const gap = dayCount({ y: z, m: 1, d: 1 }) - dayCount({ y: d.y, m: 1, d: 1 });
      if (gap % 7 === 0 && zeller({ y: z, m: 1, d: 1 }) === zeller({ y: d.y, m: 1, d: 1 }) && isLeap(z) === isLeap(d.y)) return String(z);
    }
    throw new Error('no repeat');
  }
  // leap years by the closed formula, checked against a loop
  const upTo = (y: number) => Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
  const formula = upTo(d.y2) - upTo(d.y1 - 1);
  let loop = 0;
  for (let y = d.y1; y <= d.y2; y++) if (isLeap(y)) loop++;
  if (formula !== loop) throw new Error('the two counts disagree');
  return String(formula);
}

export const wingCalendar: GeneratorDef = {
  id: 'wing.calendar',
  category: 'curios',
  version: 1,
  family: 'Calendars',
  description: 'Day riddles, weekdays of far-off dates, five-Friday months, leap-year traps and calendars that come round again.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const mode = rng.pick(MODES[difficulty]);
    const b =
      mode === 'riddle'
        ? riddle(rng, difficulty)
        : mode === 'month'
          ? spanLike(rng, difficulty, true)
          : mode === 'span'
            ? spanLike(rng, difficulty, false)
            : mode === 'five'
              ? five(rng)
              : mode === 'february'
                ? february(rng)
                : mode === 'repeat'
                  ? repeat(rng)
                  : leapCount(rng);
    if (b.wrong.length < 3) reject('not enough distinct slips');
    const right = b.number !== undefined ? String(b.number) : b.text!;
    const built = buildChoices(
      { key: right, text: right },
      b.wrong.slice(0, 3).map((x) => ({ key: x.v, text: x.v, reason: `${x.v} ${x.why}.` })),
      rng,
    );
    return {
      title: variant(w, ['Calendar puzzle', 'What day is it?', 'Days and dates']),
      prompt: b.prompt,
      display: { blocks: [{ type: 'list', title: 'Good to know', items: b.setup }] },
      interaction:
        b.number !== undefined
          ? { type: 'number', placeholder: b.mode === 'repeat' ? 'A year' : 'A number', fallback: built.choices }
          : { type: 'choice', choices: built.choices, columns: b.mode === 'five' ? 2 : 4 },
      answer: b.number !== undefined ? { type: 'number', value: b.number, fallbackCorrect: built.correctId } : { type: 'choice', correct: built.correctId },
      hints: b.hints,
      explanation: {
        answer: `${right}.`,
        ...(b.answerVisual ? { answerVisual: b.answerVisual } : {}),
        rule: 'Seven days make a week, so only the remainder after dividing by 7 moves the weekday; leap years add 29 February.',
        steps: b.steps,
        alternatives: built.alternatives,
        skills: ['numerical reasoning', 'deduction', 'working memory'] as Skill[],
      },
      metrics: { rules: 1, steps: b.steps.length, choices: 4 },
      fingerprint: {
        structure: `calendar|${b.mode}|${b.shape}`,
        features: [`mode:${b.mode}`],
        detail: JSON.stringify({ mode: b.mode, data: b.data }),
      },
      hidden: { mode: b.mode, data: b.data } satisfies CalendarHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as CalendarHidden;
    let want: string;
    try {
      want = recompute(h.mode, h.data);
    } catch (e) {
      return [(e as Error).message];
    }
    // a stated weekday must be right by both methods
    const stated = /^(\d+) (\w+) (\d+) is a (\w+)\./.exec(p.prompt);
    if (stated) {
      const date = { y: Number(stated[3]), m: MONTHS.indexOf(stated[2]) + 1, d: Number(stated[1]) };
      if (WEEKDAYS[zeller(date)] !== stated[4] || WEEKDAYS[weekdayByCount(date)] !== stated[4]) return ['the stated weekday is wrong'];
    }
    const choices = p.interaction.type === 'choice' ? p.interaction.choices : p.interaction.type === 'number' ? (p.interaction.fallback ?? []) : [];
    const correctId = p.answer.type === 'choice' ? p.answer.correct : p.answer.type === 'number' ? p.answer.fallbackCorrect : '';
    const right = choices.find((x) => x.id === correctId);
    if (!right || right.text !== want) return [`working it out again gives ${want}, but ${right?.text ?? 'nothing'} is marked`];
    if (p.answer.type === 'number' && String(p.answer.value) !== want) return ['the typed answer differs'];
    if (choices.filter((x) => x.text === want).length !== 1) return ['the right answer appears twice'];
    return [];
  },
};
