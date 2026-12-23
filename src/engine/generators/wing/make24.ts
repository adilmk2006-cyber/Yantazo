/**
 * W16 — make-24 (Curiosity Wing, Curios). Use every number once, with
 * + − × ÷ and brackets, to make the target. Any correct calculation counts.
 *
 * Tier 1: four numbers 1–9 with many ways to 24. Tier 2: four numbers 1–13
 * with only a few ways, or "which of these sets cannot make 24?". Tier 3:
 * another target (10–36) or five numbers. Tier 4: "hard 24" — exactly one
 * way, counting rearrangements of + and × once: either a step must be a
 * fraction (like 8 ÷ (3 − 8 ÷ 3)), or one sign is not allowed.
 *
 * The solutions come from an exhaustive search in exact fractions
 * (`curios/make24.ts`); `verify()` searches again a different way
 * (`curios/make24Check.ts`, every reverse-Polish sequence).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Expr, Op } from '../../curios/make24';
import { OPS, distinctSolutions, judge, solve, stepsOf } from '../../curios/make24';
import { rpnCanonicalSolutions } from '../../curios/make24Check';
import { add, div, eq, frac, mul, sub } from '../../chance/frac';
import type { Frac } from '../../chance/frac';

type Mode = 'make' | 'cannot';
type Kind = 'many' | 'few' | 'target' | 'five' | 'fraction' | 'forbidden';

interface Built {
  mode: Mode;
  kind: Kind;
  numbers: number[];
  target: number;
  ops: Op[];
  example: Expr;
  /** Distinct solutions (null when not counted: five numbers). */
  count: number | null;
  /** For "cannot": the four sets and the one that cannot. */
  sets?: number[][];
  impossible?: number;
}

/** One of the shortest whole-number solutions (all of them if every one needs a fraction), picked by the rng. */
function pickExample(rng: Rng, sols: Expr[]): Expr {
  const whole = sols.filter((e) => !e.fraction);
  const pool = (whole.length ? whole : sols).slice().sort((a, b) => a.s.length - b.s.length);
  return rng.pick(pool.slice(0, Math.min(pool.length, 6)));
}

const draw = (rng: Rng, n: number, hi: number) => Array.from({ length: n }, () => rng.int(1, hi)).sort((a, b) => a - b);

function many(rng: Rng): Built | null {
  const numbers = draw(rng, 4, 9);
  const sols = distinctSolutions(numbers, 24);
  if (sols.length < 6) return null;
  return { mode: 'make', kind: 'many', numbers, target: 24, ops: OPS, example: pickExample(rng, sols), count: sols.length };
}

function few(rng: Rng): Built | null {
  const numbers = draw(rng, 4, 13);
  const sols = distinctSolutions(numbers, 24);
  if (sols.length < 2 || sols.length > 5) return null;
  return { mode: 'make', kind: 'few', numbers, target: 24, ops: OPS, example: pickExample(rng, sols), count: sols.length };
}

function cannot(rng: Rng): Built | null {
  const sets: number[][] = [];
  let impossible = -1;
  for (let k = 0; k < 60 && sets.length < 4; k++) {
    const s = draw(rng, 4, 9);
    if (sets.some((x) => x.join() === s.join())) continue;
    const has = solve(s, 24, OPS, 1).length > 0;
    if (!has && impossible < 0) {
      impossible = sets.length;
      sets.push(s);
    } else if (has && sets.length - (impossible >= 0 ? 1 : 0) < 3) sets.push(s);
  }
  if (sets.length < 4 || impossible < 0) return null;
  const example = distinctSolutions(sets[(impossible + 1) % 4], 24)[0];
  return { mode: 'cannot', kind: 'many', numbers: sets[impossible], target: 24, ops: OPS, example, count: 0, sets, impossible };
}

function otherTarget(rng: Rng): Built | null {
  const target = rng.int(10, 36);
  if (target === 24) return null;
  const numbers = draw(rng, 4, 9);
  const sols = distinctSolutions(numbers, target);
  if (sols.length < 1 || sols.length > 12) return null;
  return { mode: 'make', kind: 'target', numbers, target, ops: OPS, example: pickExample(rng, sols), count: sols.length };
}

function five(rng: Rng): Built | null {
  const numbers = draw(rng, 5, 9);
  const sols = solve(numbers, 24, OPS, 40);
  if (!sols.length) return null;
  const best = sols.reduce((a, b) => (b.s.length < a.s.length && !b.fraction ? b : a));
  return { mode: 'make', kind: 'five', numbers, target: 24, ops: OPS, example: best, count: null };
}

/** Hard 24 with a fraction step: built from fraction-shaped templates, then checked to have exactly one way. */
function fraction(rng: Rng): Built | null {
  const shapes: ((x: Frac, y: Frac, z: Frac, w: Frac) => Frac | null)[] = [
    (x, y, z, w) => (eq(sub(y, div(z, w)), frac(0)) ? null : div(x, sub(y, div(z, w)))),
    (x, y, z, w) => (eq(sub(div(z, w), y), frac(0)) ? null : div(x, sub(div(z, w), y))),
    (x, y, z, w) => mul(sub(x, div(y, z)), w),
    (x, y, z, w) => mul(add(x, div(y, z)), w),
    (x, y, z, w) => mul(sub(div(y, z), x), w),
  ];
  for (let k = 0; k < 4000; k++) {
    const ns = [rng.int(1, 13), rng.int(1, 13), rng.int(1, 13), rng.int(1, 13)];
    const v = rng.pick(shapes)(...(ns.map((n) => frac(n)) as [Frac, Frac, Frac, Frac]));
    if (!v || !eq(v, frac(24))) continue;
    const numbers = [...ns].sort((a, b) => a - b);
    const sols = distinctSolutions(numbers, 24);
    if (sols.length === 1 && sols[0].fraction) return { mode: 'make', kind: 'fraction', numbers, target: 24, ops: OPS, example: sols[0], count: 1 };
  }
  return null;
}

function forbidden(rng: Rng): Built | null {
  const numbers = draw(rng, 4, 13);
  const banned = rng.pick(OPS);
  const ops = OPS.filter((o) => o !== banned);
  const sols = distinctSolutions(numbers, 24, ops);
  if (sols.length !== 1) return null;
  if (distinctSolutions(numbers, 24).length < 2) return null; // the ban is what makes it hard
  return { mode: 'make', kind: 'forbidden', numbers, target: 24, ops, example: sols[0], count: 1 };
}

const FACTORS: Record<number, string> = {};
function factorPairs(n: number): string {
  if (FACTORS[n]) return FACTORS[n];
  const pairs: string[] = [];
  for (let a = 2; a * a <= n; a++) if (n % a === 0) pairs.push(`${a} × ${n / a}`);
  return (FACTORS[n] = pairs.join(' = '));
}

interface M24Hidden {
  mode: Mode;
  numbers: number[];
  target: number;
  ops: Op[];
  count: number | null;
  sets?: number[][];
  impossible?: number;
  [k: string]: unknown;
}

export const wingMake24: GeneratorDef = {
  id: 'wing.make24',
  category: 'curios',
  version: 1,
  family: 'Make 24',
  description: 'Use every number once with + − × ÷ to hit the target — any correct calculation counts.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const makers: ((r: Rng) => Built | null)[] = difficulty === 1 ? [many] : difficulty === 2 ? [few, few, cannot] : difficulty === 3 ? [otherTarget, otherTarget, five] : [fraction, forbidden];
    const maker = rng.pick(makers);
    let b: Built | null = null;
    for (let k = 0; k < 120 && !b; k++) b = maker(rng);
    if (!b) reject('no set of numbers of the wanted kind');
    const title = variant(w, ['Make 24', 'Number target', 'Four numbers, one total']);
    const steps = stepsOf(b.example);
    const opsNote = b.ops.length < 4 ? ` without ${OPS.find((o) => !b!.ops.includes(o))}` : '';

    if (b.mode === 'cannot') {
      const sets = b.sets!;
      const text = (s: number[]) => s.join(', ');
      const built = buildChoices(
        { key: text(b.numbers), text: text(b.numbers) },
        sets
          .filter((_, i) => i !== b!.impossible)
          .map((s) => {
            const e = distinctSolutions(s, 24)[0];
            return { key: text(s), text: text(s), reason: `${text(s)} can: ${e.s} = 24.` };
          }),
        rng,
      );
      return {
        title,
        prompt: variant(w, ['Which of these sets of numbers cannot make 24?', 'Three of these sets can make 24. Which one cannot?', 'Which set has no way at all to make 24?']),
        display: { blocks: [{ type: 'list', title: 'The rules', items: ['Use all four numbers, each exactly once.', 'Use + − × ÷ and brackets as you like; steps may be fractions.'] }] },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Try to make 24 from each set in turn — the one that resists every attempt is the answer.',
          '24 = 2 × 12 = 3 × 8 = 4 × 6: look for a pair that makes one factor and the rest that makes the other.',
          'Small numbers with no way to grow (like several 1s) are suspicious.',
        ],
        explanation: {
          answer: `${text(b.numbers)}.`,
          rule: 'A set can make 24 only if some way of combining its numbers reaches it; trying every way settles it.',
          steps: [
            `Every way of combining ${text(b.numbers)} — every order, every sign, every bracketing — was tried, and none makes 24.`,
            ...sets.filter((_, i) => i !== b!.impossible).map((s) => `${text(s)}: ${distinctSolutions(s, 24)[0].s} = 24.`),
          ],
          alternatives: built.alternatives,
          skills: ['numerical reasoning', 'hypothesis testing', 'deduction'] as Skill[],
        },
        metrics: { rules: 2, steps: 4, choices: 4 },
        fingerprint: { structure: `make24|cannot|${b.numbers.filter((n) => n === 1).length > 1 ? 'ones' : 'plain'}`, features: [`set:${text(b.numbers)}`], detail: JSON.stringify(sets) },
        hidden: { mode: 'cannot', numbers: b.numbers, target: 24, ops: b.ops, count: 0, sets, impossible: b.impossible } satisfies M24Hidden,
      };
    }

    const first = steps[0]?.split(' = ')[0];
    return {
      title,
      prompt: variant(w, [
        `Make ${b.target} from ${b.numbers.join(', ')}${opsNote}.`,
        `Use ${b.numbers.join(', ')} — each once — to make ${b.target}${opsNote}.`,
        `Can you reach ${b.target} with ${b.numbers.join(', ')}${opsNote}?`,
      ]),
      display: {
        blocks: [
          {
            type: 'list',
            title: 'The rules',
            items: [
              `Use all ${b.numbers.length} numbers, each exactly once; you may not join digits together.`,
              `Use ${b.ops.join(' ')} and brackets as you like${b.ops.length < 4 ? ` — but no ${OPS.find((o) => !b!.ops.includes(o))}` : ''}; steps may be fractions.`,
              'Any calculation that works is right.',
            ],
          },
        ],
      },
      interaction: { type: 'expression', numbers: b.numbers, operators: b.ops, target: b.target },
      answer: { type: 'expression', example: b.example.s },
      hints: [
        `${b.target} = ${factorPairs(b.target) || `${b.target - 1} + 1`}: try to make one of those pairs.`,
        b.kind === 'fraction'
          ? 'Not every step has to be a whole number: dividing by a fraction can make something bigger.'
          : b.kind === 'forbidden'
            ? `Without ${OPS.find((o) => !b!.ops.includes(o))}, think about which pairs can still grow or shrink the total.`
            : 'Combine two numbers at a time, then carry on with the result.',
        first ? `One way starts with ${first}.` : 'Start with the two largest numbers.',
      ],
      explanation: {
        answer: `One way: ${b.example.s} = ${b.target}.`,
        rule: 'Use every number once; combine two at a time; exact fractions are allowed along the way.',
        steps: [
          ...steps.map((st, i) => `${i === 0 ? 'First' : i === steps.length - 1 ? 'Finally' : 'Then'}: ${st}.`),
          b.count === null
            ? 'There are other ways too.'
            : b.count === 1
              ? 'This is the only way (rearranging the order of + and × does not count as a new way).'
              : `There are ${b.count} different ways in all (rearranging the order of + and × does not count as a new way).`,
        ],
        alternatives: [],
        skills: ['numerical reasoning', 'hypothesis testing', 'working memory'] as Skill[],
      },
      metrics: { rules: 3, steps: steps.length + 1, choices: 0 },
      fingerprint: {
        structure: `make24|${b.kind}|${b.numbers.length}|${b.count === null ? 'uncounted' : b.count === 1 ? 'one' : b.count <= 5 ? 'few' : b.count <= 12 ? 'several' : 'many'}|${b.example.fraction ? 'fraction' : 'whole'}|last-${b.example.op}`,
        features: [`set:${b.numbers.join(',')}`, `target:${b.target}`],
        detail: JSON.stringify({ n: b.numbers, t: b.target, ops: b.ops }),
      },
      hidden: { mode: 'make', numbers: b.numbers, target: b.target, ops: b.ops, count: b.count } satisfies M24Hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as M24Hidden;
    if (h.mode === 'cannot') {
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
      const correct = p.answer.correct;
      for (const c of p.interaction.choices) {
        const nums = c.text!.split(', ').map(Number);
        const can = rpnCanonicalSolutions(nums, 24, OPS).size > 0;
        if ((c.id === correct) === can) return [`${c.text} ${can ? 'can' : 'cannot'} make 24`];
      }
      return [];
    }
    if (p.interaction.type !== 'expression' || p.answer.type !== 'expression') return ['wrong interaction'];
    const j = judge(p.answer.example, h.numbers, h.target, h.ops);
    if (!j.ok) return [`the example fails: ${j.reason}`];
    if (h.count !== null) {
      const n = rpnCanonicalSolutions(h.numbers, h.target, h.ops).size;
      if (n !== h.count) return [`the second search finds ${n} ways, not ${h.count}`];
    }
    return [];
  },
};
