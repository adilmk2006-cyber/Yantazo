/**
 * W15 — clocks (Curiosity Wing, Curios). The angle between the hands, when
 * the hands next meet or form an angle (exact elevenths of a minute), clocks
 * in a mirror, clocks that gain, two drifting clocks, and time-zone hops.
 *
 * Tier 1: the angle on the hour or half hour; a mirror at a simple time.
 * Tier 2: the angle at any minute (halves of a degree); a gaining clock;
 * a flight across time zones. Tier 3: when the hands next overlap, point
 * opposite ways or make a right angle. Tier 4: other angles; when a gaining
 * clock is next right; when two drifting clocks next agree.
 *
 * Every answer is re-found by `verify()` with a tick-by-tick simulation
 * (`curios/clock.ts`), never the formula the explanation uses.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { ClockVisual, Difficulty, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { counted, reject } from '../../util';
import { variant, wording } from '../../wording';
import {
  clock24,
  dial,
  elevenths,
  handAngle,
  mirror,
  mixedElevenths,
  nextAngle,
  previousAngle,
  simulateAgree,
  simulateAngle,
  simulateFlight,
  simulateGain,
  simulateMirror,
  simulateNextAngle,
} from '../../curios/clock';

/** Keeps the first option for each value (run after the other filters, so a dropped option never hides a good one). */
const firstOfEach = <T extends { v: unknown }>(x: T, i: number, arr: T[]) => arr.findIndex((y) => y.v === x.v) === i;

type Mode = 'angle' | 'mirror' | 'gain' | 'zones' | 'meet' | 'right-again' | 'agree';

const MODES: Record<Difficulty, Mode[]> = {
  1: ['angle', 'angle', 'mirror'],
  2: ['angle', 'mirror', 'gain', 'zones'],
  3: ['meet', 'meet', 'zones', 'gain'],
  4: ['meet', 'right-again', 'agree'],
};

const PLACES = ['Port Aster', 'Valmere', 'Cedar Bay', 'Northwick', 'Lumen City', 'Saltmarsh', 'Kestrel Point', 'Highfold'];
const MEETS: Record<number, string> = { 0: 'next point in exactly the same direction', 180: 'next point in exactly opposite directions', 90: 'next make a right angle' };

interface Built {
  mode: Mode;
  prompt: string;
  setup: string[];
  visual?: ClockVisual;
  answerVisual?: ClockVisual;
  /** A number answer (with a fallback of four), or the right option's text. */
  number?: number;
  text?: string;
  wrong: { v: string; why: string }[];
  steps: string[];
  hints: [string, string, string];
  unit?: string;
  /** What `verify()` needs to simulate. */
  check: Record<string, number>;
  /** The reasoning shape, for the fingerprint. */
  shape: string;
}

function angleMode(rng: Rng, tier: Difficulty): Built {
  const h = rng.int(1, 11);
  const m = tier === 1 ? rng.pick([0, 15, 30, 45]) : rng.pick([rng.int(1, 59), 5 * rng.int(1, 11)]);
  const t = 60 * h + m;
  const angle = handAngle(t);
  if (angle === 0 || angle === 180) reject('a straight or closed angle is too easy');
  const noDrift = Math.min(Math.abs(30 * h - 6 * m) % 360, 360 - (Math.abs(30 * h - 6 * m) % 360));
  const wrong = [
    { v: noDrift, why: `leaves the hour hand exactly on the ${h} — but by ${dial(t)} it has moved ${m / 2}° on towards the ${h === 12 ? 1 : h + 1}` },
    { v: 360 - angle, why: 'is the larger angle, the long way round; the smaller one is asked for' },
    { v: (6 * m) % 360, why: 'is how far the minute hand has turned from the 12, not its angle to the hour hand' },
    { v: Math.abs(5 * h - (m / 60) * 30), why: 'counts 5° between hour marks — there are 30° (360° ÷ 12)' },
    ...(m === 0 ? [{ v: (6 * angle) / 30, why: 'counts 6° between hour marks, as if they were minutes; the hour marks are 30° apart' }] : []),
  ]
    .filter((x) => x.v !== angle && x.v > 0)
    .filter(firstOfEach);
  if (wrong.length < 3) reject('not enough distinct mistakes');
  const minuteAt = 6 * m;
  const hourAt = 30 * (h % 12) + m / 2;
  return {
    mode: 'angle',
    prompt: `What is the smaller angle between the hour hand and the minute hand at ${dial(t)}, in degrees?`,
    setup: ['The minute hand turns 360° in an hour; the hour hand turns 30° in an hour — it moves smoothly between the numbers.'],
    visual: { kind: 'clock', minutes: t },
    answerVisual: { kind: 'clock', minutes: t, showAngle: true },
    number: angle,
    unit: '°',
    wrong: wrong.slice(0, 3).map((x) => ({ v: String(x.v), why: x.why })),
    steps: [
      `The minute hand is ${counted(m, 'minute')} round: ${m} × 6° = ${minuteAt}° from the 12.`,
      `The hour hand is past the ${h === 0 ? 12 : h}: ${h % 12} × 30° + ${m} × ½° = ${hourAt}° from the 12.`,
      `They are ${Math.abs(minuteAt - hourAt)}° apart${Math.abs(minuteAt - hourAt) > 180 ? `, so the smaller angle is 360° − ${Math.abs(minuteAt - hourAt)}° = ${angle}°` : ''}.`,
    ],
    hints: [
      'Work out where each hand points, as an angle clockwise from the 12.',
      [6, 30].includes(angle)
        ? 'The minute hand turns a whole circle an hour; the hour hand a twelfth of a circle an hour, moving smoothly.'
        : 'The minute hand moves 6° a minute; the hour hand moves 30° an hour, which is ½° a minute.',
      'Subtract, and if the result is more than half a turn, take it from a whole turn.',
    ],
    check: { t },
    shape: `${m === 0 ? 'hour' : m === 30 ? 'half' : m === 15 || m === 45 ? 'quarter' : m % 5 === 0 ? 'five' : 'minute'}|${Math.abs(minuteAt - hourAt) > 180 ? 'reflex' : 'direct'}`,
  };
}

function mirrorMode(rng: Rng, tier: Difficulty): Built {
  const shown = tier === 1 ? 60 * rng.int(1, 11) + rng.pick([0, 15, 30, 45]) : 60 * rng.int(1, 11) + rng.int(1, 59);
  const real = mirror(shown);
  if (real === shown) reject('a time that is its own mirror image');
  const sh = Math.floor(shown / 60);
  const sm = shown % 60;
  const wrong = [
    { v: dial(shown), why: 'is just what the mirror shows; the real hands are reflected about the line from 12 to 6' },
    { v: dial(60 * ((12 - sh) % 12) + sm), why: 'mirrors the hour but keeps the minutes; the minute hand is reflected too' },
    { v: dial(60 * ((12 - sh) % 12) + ((60 - sm) % 60)), why: 'mirrors hours and minutes separately without borrowing: when the minutes are not on the hour, the real hour is one less' },
    { v: dial(real + 60), why: 'is an hour out: the real time is 12:00 minus what the mirror shows' },
    { v: dial(real - 60), why: 'is an hour out: the real time is 12:00 minus what the mirror shows' },
    { v: dial(shown + 360), why: 'turns the clock half a turn instead of reflecting it from left to right' },
  ]
    .filter((x) => x.v !== dial(real))
    .filter(firstOfEach);
  if (wrong.length < 3) reject('not enough distinct mistakes');
  return {
    mode: 'mirror',
    prompt: 'This is a clock seen in a mirror. What time is it really?',
    setup: ['A mirror reverses left and right: the numbers read backwards and each hand points to the mirror-image position.'],
    visual: { kind: 'clock', minutes: real, mirror: true },
    answerVisual: { kind: 'clock', minutes: real },
    text: dial(real),
    wrong: wrong.slice(0, 3),
    steps: [`In the mirror the hands seem to show ${dial(shown)}.`, 'Reflecting about the line from 12 to 6 turns a time into 12:00 minus that time.', `12:00 − ${dial(shown)} = ${dial(real)}.`],
    hints: [
      'Imagine the clock turned round so the numbers read properly again.',
      'A hand pointing at the 2 in the mirror really points at the 10: the two add up to 12.',
      'Take the shown time away from 12:00 — remember the minute hand is reflected too.',
    ],
    check: { shown },
    shape: `${sm === 0 ? 'hour' : sm === 30 ? 'half' : sm === 15 || sm === 45 ? 'quarter' : 'minute'}|${real < shown ? 'earlier' : 'later'}`,
  };
}

function gainMode(rng: Rng): Built {
  const gain = rng.pick([2, 3, 4, 5, 6, 8, 10]);
  const start = rng.pick([6, 7, 8, 9, 10, 12]) * 60;
  const hours = rng.int(3, 9);
  const shown = start + hours * (60 + gain);
  const text = clock24(shown);
  const wrong = [
    { v: clock24(start + hours * 60 + gain), why: `adds only one hour’s gain; the clock gains ${gain} minutes in every one of the ${hours} hours` },
    { v: clock24(start + hours * (60 - gain)), why: 'takes the minutes away, as if the clock lost time' },
    { v: clock24(start + hours * 60 + (hours - 1) * gain), why: `counts ${hours - 1} hours of gain; from ${clock24(start)} to ${clock24(start + hours * 60)} is ${hours} hours` },
    { v: clock24(start + hours * 60 + (hours + 1) * gain), why: `counts ${hours + 1} hours of gain; from ${clock24(start)} to ${clock24(start + hours * 60)} is ${hours} hours` },
  ]
    .filter((x) => x.v !== text)
    .filter(firstOfEach);
  return {
    mode: 'gain',
    prompt: `A clock is set right at ${clock24(start)}. It gains ${gain} minutes every hour. What does it show when the right time is ${clock24(start + hours * 60)}?`,
    setup: ['Times use the 24-hour clock.'],
    text,
    wrong: wrong.slice(0, 3),
    steps: [
      `From ${clock24(start)} to ${clock24(start + hours * 60)} is ${hours} hours.`,
      `In that time the clock gains ${hours} × ${gain} = ${hours * gain} minutes.`,
      `So it shows ${clock24(start + hours * 60)} + ${hours * gain} minutes = ${text}.`,
    ],
    hints: [
      'How many hours pass between setting the clock and the moment asked about?',
      'The clock gains the same number of minutes in every one of those hours.',
      'Add the whole gain to the right time.',
    ],
    check: { start, gain, minutes: hours * 60 },
    shape: `${hours <= 5 ? 'short' : 'long'}|${gain >= 6 ? 'fast' : 'slow'}`,
  };
}

function zonesMode(rng: Rng, tier: Difficulty): Built {
  const [from, to] = rng.sample(PLACES, 2);
  const depart = rng.int(6 * 12, 23 * 12) * 5;
  const flight = rng.int(tier === 2 ? 2 * 12 : 5 * 12, 13 * 12) * 5;
  const zone = rng.pick([-8, -6, -5, -3, -2, 2, 3, 5, 7, 9]);
  const r = simulateFlight(depart, flight, zone);
  const dayWord = (days: number) => (days === 0 ? '' : days === 1 ? ' the next day' : days === -1 ? ' the day before' : ` ${days} days later`);
  const text = `${clock24(r.time)}${dayWord(r.days)}`;
  const plain = depart + flight;
  const wrongWay = plain - zone * 60;
  const wrong = [
    { v: `${clock24(plain)}${dayWord(Math.floor(plain / 1440))}`, why: `forgets the time difference: that is the time back in ${from}` },
    { v: `${clock24(wrongWay)}${dayWord(Math.floor(wrongWay / 1440))}`, why: `moves the clocks the wrong way: ${to} is ${Math.abs(zone)} hours ${zone > 0 ? 'ahead of' : 'behind'} ${from}` },
    ...(r.days ? [{ v: clock24(r.time), why: `is the right time of day but forgets that it is${dayWord(r.days)}` }] : []),
    {
      v: `${clock24(r.time + 60 * (zone > 0 ? -1 : 1))}${dayWord(Math.floor((depart + flight + zone * 60 + 60 * (zone > 0 ? -1 : 1)) / 1440))}`,
      why: `is an hour out: the difference is ${Math.abs(zone)} hours, not ${Math.abs(zone) - 1}`,
    },
  ]
    .filter((x) => x.v !== text)
    .filter(firstOfEach);
  const fh = Math.floor(flight / 60);
  const fm = flight % 60;
  return {
    mode: 'zones',
    prompt: `A plane leaves ${from} at ${clock24(depart)} local time and flies for ${fh} hours${fm ? ` ${fm} minutes` : ''}. Clocks in ${to} are ${Math.abs(zone)} hours ${zone > 0 ? 'ahead of' : 'behind'} ${from}. What is the local time in ${to} when it lands?`,
    setup: ['Times use the 24-hour clock.'],
    text,
    wrong: wrong.slice(0, 3),
    steps: [
      `In ${from} time it lands at ${clock24(depart)} + ${fh} h${fm ? ` ${fm} min` : ''} = ${clock24(plain)}${dayWord(Math.floor(plain / 1440))}.`,
      `${to} is ${Math.abs(zone)} hours ${zone > 0 ? 'ahead' : 'behind'}, so ${zone > 0 ? 'add' : 'take away'} ${Math.abs(zone)} hours: ${text}.`,
    ],
    hints: [
      `First work out when it lands by the clocks in ${from}.`,
      `Then change to ${to} time: ${zone > 0 ? 'ahead means later' : 'behind means earlier'}.`,
      'Watch for midnight: the date can change on the way.',
    ],
    check: { depart, flight, zone },
    shape: `${r.days === 0 ? 'same-day' : r.days > 0 ? 'next-day' : 'day-before'}|${zone > 0 ? 'east' : 'west'}`,
  };
}

function meetMode(rng: Rng, tier: Difficulty): Built {
  const angle = tier === 3 ? rng.pick([0, 0, 180, 90]) : rng.pick([60, 120, 30, 150, 90]);
  const h = rng.int(1, 11);
  const t0 = 60 * h;
  const u = nextAngle(t0, angle);
  const text = elevenths(u);
  // the angle the minute hand has to gain on the hour hand, in degrees (it gains 5½° a minute)
  const gain = (u - 11 * t0) / 2;
  const prev = previousAngle(t0, angle);
  const wrong = [
    ...(gain % 6 === 0 ? [{ v: elevenths(11 * (t0 + gain / 6)), why: 'lets only the minute hand move; by then the hour hand has crept on, so the minute hand needs longer' }] : []),
    ...(gain % 5 === 0 ? [{ v: elevenths(11 * (t0 + gain / 5)), why: 'divides by 5° a minute; the minute hand gains 5½° a minute on the hour hand (6° − ½°)' }] : []),
    { v: elevenths(nextAngle(Math.ceil(u / 11), angle)), why: 'is the time after that; there is an earlier one' },
    { v: elevenths(prev), why: prev === 11 * t0 ? `is ${h} o’clock itself; the question asks for the next time after it` : `is before ${h} o’clock; the question asks for the next time after it` },
  ]
    .filter((x) => x.v !== text)
    .filter(firstOfEach);
  if (wrong.length < 3) reject('not enough distinct mistakes');
  const what = MEETS[angle] ?? `next make an angle of ${angle}°`;
  const gapNow = handAngle(t0);
  return {
    mode: 'meet',
    prompt: `After ${h} o’clock, when do the hands ${what}?`,
    setup: ['The hands move smoothly. Give the time exactly — fractions of a minute included.'],
    visual: { kind: 'clock', minutes: t0 },
    text,
    wrong: wrong.slice(0, 3),
    steps: [
      `At ${h} o’clock the hour hand is ${30 * h}° ahead of the minute hand (the angle between them is ${gapNow}°).`,
      'Each minute the minute hand turns 6° and the hour hand ½°, so the minute hand gains 5½° a minute.',
      `It must gain ${gain}° to ${angle === 0 ? 'catch the hour hand' : `be ${angle}° from it`}: ${gain} ÷ 5½ = ${mixedElevenths(u - 11 * t0)} minutes.`,
      `So the time is ${text}.`,
    ],
    hints: [
      `At ${h} o’clock, how far ahead of the minute hand is the hour hand?`,
      'The minute hand gains 5½° on the hour hand every minute.',
      'Divide the angle it has to gain by 5½ — the answer comes in elevenths of a minute.',
    ],
    check: { t0, angle },
    shape: `${angle}|${handAngle(t0) === angle ? 'starts-there' : 'from-gap'}`,
  };
}

function rightAgainMode(rng: Rng): Built {
  const gain = rng.pick([1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15]);
  const hours = 720 / gain;
  const wrong = [
    { v: String(1440 / gain), why: 'waits for a gain of 24 hours; a 12-hour dial looks right again once it has gained 12 hours' },
    { v: String(60 / gain), why: 'stops when it has gained one hour; then it is an hour fast, not right' },
    { v: String(720 / gain / 24), why: 'gives the answer in days, not hours' },
  ]
    .filter((x) => Number(x.v) !== hours && Number.isInteger(Number(x.v)))
    .filter(firstOfEach);
  if (wrong.length < 3) wrong.push({ v: String(hours + 12), why: 'adds the 12 hours of the dial on top' });
  return {
    mode: 'right-again',
    prompt: `A clock with a 12-hour dial gains ${gain} minute${gain === 1 ? '' : 's'} every hour. It is set right at noon. After how many hours will it next show exactly the right time?`,
    setup: ['The clock keeps running; nobody resets it.'],
    number: hours,
    unit: 'hours',
    wrong: wrong.slice(0, 3),
    steps: [`It looks right again when it is a whole 12 hours fast: 12 × 60 = 720 minutes.`, `At ${gain} minute${gain === 1 ? '' : 's'} an hour that takes 720 ÷ ${gain} = ${hours} hours.`],
    hints: ['A clock that is exactly 12 hours fast looks right on a 12-hour dial.', 'How many minutes are 12 hours?', 'Divide by the minutes it gains each hour.'],
    check: { a: gain, b: 0 },
    shape: gain <= 5 ? 'small' : 'large',
  };
}

function agreeMode(rng: Rng): Built {
  for (let k = 0; k < 40; k++) {
    const a = rng.pick([1, 2, 3, 4, 5, 6]);
    const b = rng.pick([1, 2, 3, 4, 6]);
    if (720 % (a + b) !== 0) continue;
    const hours = 720 / (a + b);
    const wrong = [
      { v: a === b ? '' : String(720 / Math.abs(a - b)), why: `subtracts the drifts; one gains and one loses, so they pull apart by ${a} + ${b} = ${a + b} minutes an hour` },
      { v: String(1440 / (a + b)), why: 'waits for a 24-hour gap; a 12-hour dial shows the same time once they are 12 hours apart' },
      { v: String(720 / a), why: `uses only the first clock’s drift; the second clock drifts the other way at the same time` },
      { v: String(60 / (a + b)), why: 'stops when they are one hour apart; they show the same time only when they are 12 hours apart' },
    ]
      .filter((x) => x.v !== '' && Number.isInteger(Number(x.v)) && Number(x.v) !== hours)
      .filter(firstOfEach);
    if (wrong.length < 3) continue;
    return {
      mode: 'agree',
      prompt: `Two clocks with 12-hour dials are set right at noon. One gains ${a} minute${a === 1 ? '' : 's'} an hour; the other loses ${b} minute${b === 1 ? '' : 's'} an hour. After how many hours will they next show the same time?`,
      setup: ['Both keep running; nobody resets them.'],
      number: hours,
      unit: 'hours',
      wrong: wrong.slice(0, 3),
      steps: [
        `Every hour they move ${a} + ${b} = ${a + b} minutes further apart.`,
        'They show the same time again when one is a whole 12 hours (720 minutes) ahead of the other.',
        `720 ÷ ${a + b} = ${hours} hours.`,
      ],
      hints: ['How far apart do the two clocks move each hour?', 'When does a 12-hour dial show the same as another that is far ahead?', 'Divide 720 minutes by the minutes they separate each hour.'],
      check: { a, b: -b },
      shape: a === b ? 'equal' : 'unequal',
    };
  }
  reject('no clean pair of drifts');
}

interface ClockHidden {
  mode: Mode;
  check: Record<string, number>;
  [k: string]: unknown;
}

export const wingClock: GeneratorDef = {
  id: 'wing.clock',
  category: 'curios',
  // v2: "1 minute round" was "1 minutes round".
  version: 2,
  family: 'Clocks',
  description: 'Hands that meet, mirrors, clocks that gain and flights across time zones — exact to the eleventh of a minute.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const mode = rng.pick(MODES[difficulty]);
    const b =
      mode === 'angle'
        ? angleMode(rng, difficulty)
        : mode === 'mirror'
          ? mirrorMode(rng, difficulty)
          : mode === 'gain'
            ? gainMode(rng)
            : mode === 'zones'
              ? zonesMode(rng, difficulty)
              : mode === 'meet'
                ? meetMode(rng, difficulty)
                : mode === 'right-again'
                  ? rightAgainMode(rng)
                  : agreeMode(rng);
    if (b.wrong.length < 3) reject('not enough distinct mistakes');
    const right = b.number !== undefined ? String(b.number) : b.text!;
    const built = buildChoices(
      { key: right, text: right },
      b.wrong.slice(0, 3).map((x) => ({ key: x.v, text: x.v, reason: `${x.v} ${x.why}.` })),
      rng,
    );
    const title = variant(w, ['Clockwork', 'Hands on the clock', 'Tick, tock']);
    return {
      title,
      prompt: b.prompt,
      display: { blocks: [{ type: 'list', title: 'Good to know', items: b.setup }, ...(b.visual ? [{ type: 'visual' as const, visual: b.visual, size: 'md' as const }] : [])] },
      interaction:
        b.number !== undefined
          ? { type: 'number', placeholder: b.unit === '°' ? 'Degrees' : b.unit === 'hours' ? 'Hours' : 'Your answer', fallback: built.choices }
          : { type: 'choice', choices: built.choices, columns: 2 },
      answer: b.number !== undefined ? { type: 'number', value: b.number, fallbackCorrect: built.correctId } : { type: 'choice', correct: built.correctId },
      hints: b.hints,
      explanation: {
        answer: `${right}${b.unit === 'hours' ? ' hours' : b.unit === '°' ? '°' : ''}.`,
        ...(b.answerVisual ? { answerVisual: b.answerVisual } : {}),
        rule: 'The minute hand turns 6° a minute, the hour hand ½° a minute: the minute hand gains 5½° a minute.',
        steps: b.steps,
        alternatives: built.alternatives,
        skills: ['numerical reasoning', 'spatial visualisation', 'deduction'] as Skill[],
      },
      metrics: { rules: 1, steps: b.steps.length, choices: 4 },
      fingerprint: {
        structure: `clock|${b.mode}|${b.shape}`,
        features: [`mode:${b.mode}`],
        detail: JSON.stringify({ mode: b.mode, check: b.check, prompt: b.prompt }),
      },
      hidden: { mode: b.mode, check: b.check } satisfies ClockHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as ClockHidden;
    const c = h.check;
    // the right answer, found again by stepping the clock
    let want: string;
    if (h.mode === 'angle') want = String(simulateAngle(c.t));
    else if (h.mode === 'mirror') want = dial(simulateMirror(c.shown));
    else if (h.mode === 'gain') want = clock24(simulateGain(c.start, c.gain, c.minutes));
    else if (h.mode === 'zones') {
      const r = simulateFlight(c.depart, c.flight, c.zone);
      want = `${clock24(r.time)}${r.days === 0 ? '' : r.days === 1 ? ' the next day' : r.days === -1 ? ' the day before' : ` ${r.days} days later`}`;
    } else if (h.mode === 'meet') want = elevenths(simulateNextAngle(c.t0, c.angle));
    else want = String(simulateAgree(c.a, c.b));
    const choices = p.interaction.type === 'choice' ? p.interaction.choices : p.interaction.type === 'number' ? (p.interaction.fallback ?? []) : [];
    const correctId = p.answer.type === 'choice' ? p.answer.correct : p.answer.type === 'number' ? p.answer.fallbackCorrect : '';
    const right = choices.find((x) => x.id === correctId);
    if (!right || right.text !== want) return [`the simulation gives ${want}, but ${right?.text ?? 'nothing'} is marked`];
    if (p.answer.type === 'number' && String(p.answer.value) !== want) return ['the typed answer differs'];
    if (choices.filter((x) => x.text === want).length !== 1) return ['the right answer appears twice'];
    return [];
  },
};
