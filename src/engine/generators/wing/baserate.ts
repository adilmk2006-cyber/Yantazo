/**
 * W13 — the base-rate trap (Curiosity Wing, Chance & Paradox): a spam
 * filter, an airport scanner, a factory's defect detector, a smoke alarm or
 * a bank's fraud check goes off — what is the chance it is real?
 *
 * Tier 1: counts out of 100 with the icon array shown. Tier 2: counts out of
 * 500 or 1,000, sometimes asking about a quiet result instead ("it stays
 * silent — what is the chance it missed one?"). Tier 3: the numbers come as
 * rates ("1 in every 50 emails is spam") to be turned into counts. Tier 4:
 * two independent checks in a row. The wrong options are the classic
 * mistakes, each named: the hit rate, one minus the false-alarm rate, the
 * base rate (and, for two checks, the chance after the first alone).
 *
 * The answer comes from counting a population of individuals, and
 * `verify()` counts the icons of the picture, never Bayes' formula.
 */
import type { GeneratorDef } from '../../generator';
import type { Choice, Difficulty, IconArrayVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { choiceLabel, reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Individual, Mode, Rate, Setup, Theme } from '../../chance/baserate';
import { THEMES, chanceByCounting, countsOf, num, percent, population } from '../../chance/baserate';

const BASES: Rate[] = [
  { a: 1, b: 10 },
  { a: 1, b: 20 },
  { a: 1, b: 25 },
  { a: 1, b: 40 },
  { a: 1, b: 50 },
  { a: 1, b: 100 },
  { a: 2, b: 25 },
  { a: 3, b: 100 },
  { a: 1, b: 200 },
];
const HITS: Rate[] = [
  { a: 9, b: 10 },
  { a: 4, b: 5 },
  { a: 19, b: 20 },
  { a: 3, b: 4 },
  { a: 7, b: 8 },
  { a: 49, b: 50 },
  { a: 99, b: 100 },
  { a: 2, b: 3 },
];
const FALSES: Rate[] = [
  { a: 1, b: 10 },
  { a: 1, b: 20 },
  { a: 1, b: 25 },
  { a: 1, b: 50 },
  { a: 1, b: 100 },
  { a: 3, b: 100 },
  { a: 2, b: 25 },
  { a: 1, b: 5 },
];
const POPULATIONS = [100, 200, 250, 400, 500, 800, 1000];
/** Two checks in a row need bigger groups for whole counts; the picture then shows only what the first check flagged. */
const POPULATIONS_TWICE = [...POPULATIONS, 2000, 2500, 4000, 5000, 8000, 10000];
const FALSES_SECOND: Rate[] = [...FALSES, { a: 1, b: 4 }, { a: 1, b: 2 }, { a: 1, b: 3 }];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The smallest population where every count is whole (and what the picture shows fits in 1,000 icons). */
function withPopulation(s: Omit<Setup, 'N'>): Setup | null {
  for (const N of s.hit2 ? POPULATIONS_TWICE : POPULATIONS) {
    const setup = { ...s, N };
    const c = countsOf(setup);
    if (!c || c.real < 2 || c.hits < 1 || c.falseAlarms < 1) continue;
    if (s.hit2 && (c.hits2 < 1 || c.falseAlarms2 < 1 || c.hits + c.falseAlarms > 1000)) continue;
    return setup;
  }
  return null;
}

function pickSetup(rng: Rng, tier: Difficulty): Setup | null {
  if (tier <= 2) {
    // counts, as natural frequencies
    const N = tier === 1 ? 100 : rng.pick([500, 1000]);
    const mode: Mode = tier === 2 && rng.chance(0.25) ? 'silent' : 'alarm';
    const real = tier === 1 ? rng.int(5, 20) : rng.int(Math.round(N * 0.005), Math.round(N * 0.06));
    if (real < 3) return null;
    const lo = Math.max(2, Math.ceil(real * 0.6));
    const hi = mode === 'silent' ? real - 2 : real;
    if (lo > hi) return null;
    const hits = rng.int(lo, hi);
    const clean = N - real;
    const falseAlarms = tier === 1 ? rng.int(2, Math.min(30, clean - 1)) : rng.int(Math.round(clean * 0.02), Math.round(clean * 0.12));
    if (falseAlarms < 2) return null;
    return { mode, N, base: { a: real, b: N }, hit: { a: hits, b: real }, falseAlarm: { a: falseAlarms, b: clean } };
  }
  const base = rng.pick(BASES);
  const hit = rng.pick(HITS);
  const falseAlarm = rng.pick(FALSES);
  if (tier === 3) return withPopulation({ mode: rng.chance(0.35) ? 'silent' : 'alarm', base, hit, falseAlarm });
  return withPopulation({ mode: 'twice', base, hit, falseAlarm, hit2: rng.pick(HITS), falseAlarm2: rng.pick(FALSES_SECOND) });
}

const rateText = (r: Rate) => `${r.a} in every ${num(r.b)}`;
const band = (pct: number) => (pct < 10 ? 'under10' : pct < 25 ? 'under25' : pct < 50 ? 'under50' : pct < 75 ? 'under75' : 'over75');

/** What the player reads. */
function situation(t: Theme, s: Setup, tier: Difficulty): string[] {
  const c = countsOf(s)!;
  if (tier <= 2)
    return [
      `Out of ${num(s.N)} ${t.items}, ${c.real} ${t.realPred[1]}.`,
      `${cap(t.detector)} ${t.flags} ${c.hits} of those ${c.real} ${t.realItems}.`,
      `It also ${t.flags} ${c.falseAlarms} of the ${num(s.N - c.real)} ${t.cleanItems}.`,
    ];
  const lines = [
    `${rateText(s.base)} ${t.items} ${s.base.a === 1 ? t.realPred[0] : t.realPred[1]}.`,
    `${cap(t.detector)} ${t.flags} ${rateText(s.hit)} ${t.realItems}.`,
    `It also ${t.flags} ${rateText(s.falseAlarm)} ${t.cleanItems}.`,
  ];
  if (s.mode === 'twice') lines.push(`${t.flaggedOnes} is checked again by ${t.second}, which ${t.flags} ${rateText(s.hit2!)} ${t.realItems} and ${rateText(s.falseAlarm2!)} ${t.cleanItems}.`);
  return lines;
}

function iconArray(t: Theme, pop: Individual[], caption?: string): IconArrayVisual {
  const code = (x: Individual, second: boolean) => {
    const alarm = second ? x.alarm2 : x.alarm;
    return x.real ? (alarm ? 'H' : 'M') : alarm ? 'F' : 'Q';
  };
  const second = !!caption;
  const shown = second ? pop.filter((x) => x.alarm) : pop;
  // drawing order: true alarms, misses, false alarms, the quiet rest
  const order = 'HMFQ';
  const icons = shown
    .map((x) => code(x, second))
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .join('');
  const n = icons.length;
  return { kind: 'icon-array', icons, cols: n <= 100 ? 10 : n <= 200 ? 20 : n <= 500 ? 25 : 40, noun: t.items, labels: t.legend, ...(caption ? { caption } : {}) };
}

interface Option {
  key: string;
  real: number;
  of: number;
  why: string;
}

const optionText = (o: { real: number; of: number }) => `${percent(o.real, o.of)} (${num(o.real)} in ${num(o.of)})`;

export const wingBaserate: GeneratorDef = {
  id: 'wing.baserate',
  category: 'chance',
  // v2: "the 1 bag with a forbidden item it missed" was "the 1 bags …".
  version: 2,
  family: 'Base-rate trap',
  description: 'An alarm goes off — how likely is it to be real? Natural frequencies and a picture of everyone, to see through the false alarms.',
  weight: 1,
  candidates: 4,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const t = variant(w, THEMES);
    let s: Setup | null = null;
    let opts: Option[] = [];
    let answer = { real: 0, of: 0 };
    for (let k = 0; k < 60; k++) {
      s = pickSetup(rng, difficulty);
      if (!s) continue;
      const c = countsOf(s)!;
      const pop = population(s);
      answer = chanceByCounting(s, pop);
      const clean = s.N - c.real;
      const misses = c.real - c.hits;
      const quiet = clean - c.falseAlarms;
      const wrong: Option[] =
        s.mode === 'alarm'
          ? [
              { key: 'hit', real: c.hits, of: c.real, why: `is the hit rate — how often ${t.realItems} set it off — not how often an alarm is real` },
              { key: 'pass', real: quiet, of: clean, why: `is how often ${t.cleanItems} pass quietly (one minus the false-alarm rate) — it says nothing about the alarms` },
              { key: 'base', real: c.real, of: s.N, why: `is the base rate — how common ${t.realItems} are before ${t.detector} says anything` },
            ]
          : s.mode === 'silent'
            ? [
                { key: 'miss', real: misses, of: c.real, why: `is the miss rate — how often ${t.realItems} slip through — not how often a quiet result hides one` },
                { key: 'clean', real: quiet, of: misses + quiet, why: `is the chance a quiet result is one of the ${t.cleanItems} — the opposite of what was asked` },
                { key: 'base', real: c.real, of: s.N, why: `is the base rate — how common ${t.realItems} are before ${t.detector} says anything` },
              ]
            : [
                { key: 'once', real: c.hits, of: c.hits + c.falseAlarms, why: `is the chance after the first check alone; the second check changes it` },
                { key: 'hit2', real: c.hits2, of: c.hits, why: `is the second check’s hit rate — how often it flags ${t.realItems} the first one flagged` },
                {
                  key: 'pass2',
                  real: c.falseAlarms - c.falseAlarms2,
                  of: c.falseAlarms,
                  why: `is how often the second check clears ${t.cleanItems} the first one flagged (one minus its false-alarm rate)`,
                },
                { key: 'base', real: c.real, of: s.N, why: `is the base rate — how common ${t.realItems} are before any check` },
              ];
      // every option a different percentage, at least 3 points from the answer; the answer a real surprise for alarms
      const all = [{ ...answer }, ...wrong];
      const pcts = all.map((o) => (100 * o.real) / o.of);
      if (new Set(all.map((o) => percent(o.real, o.of))).size !== all.length) continue;
      if (pcts.slice(1).some((p) => Math.abs(p - pcts[0]) < 3)) continue;
      if (s.mode === 'alarm' && pcts[0] > Math.min(85, pcts[1] - 10)) continue;
      opts = wrong;
      break;
    }
    if (!s || !opts.length) reject('no base-rate scenario with clearly different options');
    const c = countsOf(s)!;
    const pop = population(s);
    const clean = s.N - c.real;
    const misses = c.real - c.hits;
    const quiet = clean - c.falseAlarms;

    const built = rng.shuffle([{ key: 'right', real: answer.real, of: answer.of, why: '' }, ...opts]);
    const choices: Choice[] = built.map((o, k) => ({ id: `o${k}`, label: choiceLabel(k), text: optionText(o) }));
    const correct = choices[built.findIndex((o) => o.key === 'right')].id;
    const alternatives = built
      .map((o, k) => ({ o, k }))
      .filter(({ o }) => o.key !== 'right')
      .map(({ o, k }) => ({ choiceId: choices[k].id, label: `${choices[k].label} (${choices[k].text})`, reason: `This ${o.why}.` }));

    const question = t.questions[s.mode];
    const flaggedAll = c.hits + c.falseAlarms;
    const steps = [
      ...(difficulty >= 3 ? [`Turn the rates into counts: picture ${num(s.N)} ${t.items}.`] : []),
      `Of the ${num(s.N)} ${t.items}, ${c.real} are ${t.realItems} and ${num(clean)} are ${t.cleanItems}.`,
      `${cap(t.detector)} ${t.flags} ${c.hits} of the ${c.real} ${t.realItems}${misses ? ` and misses ${misses}` : ''}.`,
      `It also ${t.flags} ${c.falseAlarms} of the ${num(clean)} ${t.cleanItems} by mistake.`,
      ...(s.mode === 'alarm'
        ? [
            `So it ${t.flags} ${flaggedAll} ${t.items} in all, and only ${c.hits} of those are ${t.realItems}: ${c.hits} in ${flaggedAll}, ${percent(c.hits, flaggedAll)}.`,
            c.falseAlarms > c.hits
              ? `The false alarms outnumber the true ones, because there are so many more ${t.cleanItems} for ${t.detector} to get wrong.`
              : `Even so, ${c.falseAlarms} of the ${flaggedAll} alarms are false — far more than the hit rate suggests.`,
          ]
        : s.mode === 'silent'
          ? [
              `It stays quiet for ${num(misses + quiet)} ${t.items}: the ${misses} ${misses === 1 ? t.realItem : t.realItems} it missed and ${num(quiet)} ${t.cleanItems}. So the chance is ${misses} in ${num(misses + quiet)}, ${percent(misses, misses + quiet)}.`,
            ]
          : [
              `After the first check, ${c.hits} of the ${flaggedAll} flagged ${t.items} are ${t.realItems} (${percent(c.hits, flaggedAll)}).`,
              `${cap(t.second)} checks those ${flaggedAll}: it ${t.flags} ${c.hits2} of the ${c.hits} ${t.realItems} and ${c.falseAlarms2} of the ${c.falseAlarms} ${t.cleanItems}.`,
              `So ${c.hits2 + c.falseAlarms2} are flagged twice, and ${c.hits2} of them are ${t.realItems}: ${c.hits2} in ${c.hits2 + c.falseAlarms2}, ${percent(c.hits2, c.hits2 + c.falseAlarms2)}.`,
            ]),
    ];
    const hints: [string, string, string] =
      difficulty === 1
        ? [
            `The picture shows all ${num(s.N)} ${t.items}, one icon each: the triangles are the ones ${t.detector} ${t.flags}.`,
            `An alarm means one of the triangles: filled ones are ${t.realItems}, hollow ones are not.`,
            'Count the filled triangles, then all the triangles, and compare the two.',
          ]
        : s.mode === 'twice'
          ? [
              `Turn the rates into counts: imagine ${num(s.N)} ${t.items} and follow them through the first check.`,
              `Only what the first check flags goes on to the second: split those again into ${t.realItems} and ${t.cleanItems}.`,
              'The chance is the real ones flagged twice, out of everything flagged twice.',
            ]
          : [
              difficulty >= 3 ? `Turn the rates into counts: imagine ${num(s.N)} ${t.items}.` : `Start with all ${num(s.N)} ${t.items} and split them into ${t.realItems} and ${t.cleanItems}.`,
              s.mode === 'alarm'
                ? `Count the alarms from both groups: the ${t.realItems} it ${t.flags}, and the ${t.cleanItems} it ${t.flags} by mistake.`
                : `Count the quiet results from both groups: the ${t.realItems} it misses, and the ${t.cleanItems} it lets through.`,
              s.mode === 'alarm' ? 'The chance is the true alarms out of all the alarms.' : `The chance is the missed ${t.realItems} out of all the quiet results.`,
            ];
    const picture = iconArray(t, pop);
    const answerVisual = s.mode === 'twice' ? iconArray(t, pop, `the ${flaggedAll} ${t.items} the first check flagged, after the second check`) : picture;
    const pct = (100 * answer.real) / answer.of;
    const falseShare = s.mode === 'silent' ? quiet / Math.max(1, misses) : c.falseAlarms / Math.max(1, c.hits);
    const right = choices.find((x) => x.id === correct)!;
    return {
      title: variant(w, ['False alarm?', 'The base-rate trap', 'Real or not?']),
      prompt: variant(w, [question, `${question} Count it out before you answer.`, `This one fools most people. ${question}`]),
      display: {
        blocks: [{ type: 'list', title: 'The situation', items: situation(t, s, difficulty) }, ...(difficulty === 1 ? [{ type: 'visual' as const, visual: picture, size: 'lg' as const }] : [])],
      },
      interaction: { type: 'choice', choices, columns: 2 },
      answer: { type: 'choice', correct },
      hints,
      explanation: {
        answer: `${right.label}: ${right.text}.`,
        answerVisual,
        rule: `Count instead of guessing: of everything that ${s.mode === 'silent' ? 'stays quiet' : 'sets it off'}, how many are really ${t.realItems}? The other group is far bigger, so its mistakes add up.`,
        steps,
        alternatives,
        skills: ['numerical reasoning', 'hypothesis testing', 'deduction'] as Skill[],
      },
      metrics: { rules: s.mode === 'twice' ? 4 : 3, steps: steps.length, choices: choices.length },
      fingerprint: {
        structure: `baserate|${s.mode}|${difficulty <= 2 ? 'counts' : 'rates'}|${band(pct)}|${s.mode === 'twice' ? `once-${band((100 * c.hits) / flaggedAll)}` : falseShare >= 3 ? 'swamped' : falseShare >= 1 ? 'outnumbered' : 'fewer-false'}`,
        features: [`theme:${t.id}`, `N:${s.N}`, `mode:${s.mode}`],
        detail: JSON.stringify({ theme: t.id, s }),
      },
      hidden: { setup: s, theme: t.id } satisfies BaserateHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as BaserateHidden;
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const v = p.explanation.answerVisual as IconArrayVisual | undefined;
    if (!v || v.kind !== 'icon-array') return ['no icon array'];
    // count the icons of the picture
    const n = (ch: string) => [...v.icons].filter((x) => x === ch).length;
    const [H, M, F, Q] = ['H', 'M', 'F', 'Q'].map(n);
    const counted = h.setup.mode === 'silent' ? { real: M, of: M + Q } : { real: H, of: H + F };
    if (H + M + F + Q !== v.icons.length) return ['the picture has icons of an unknown kind'];
    const expectedSize = h.setup.mode === 'twice' ? population(h.setup).filter((x) => x.alarm).length : h.setup.N;
    if (v.icons.length !== expectedSize) return [`the picture shows ${v.icons.length} icons, not ${expectedSize}`];
    const right = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!;
    if (right.text !== optionText(counted)) return [`the marked answer ${right.text} is not the count ${optionText(counted)}`];
    if (p.interaction.choices.filter((c) => c.text === right.text).length !== 1) return ['two options read the same'];
    return [];
  },
};

interface BaserateHidden {
  setup: Setup;
  theme: string;
  [k: string]: unknown;
}
