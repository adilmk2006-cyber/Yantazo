/**
 * W12 — cryptarithms (Curiosity Wing, Codes): sums written in words, each
 * letter a different digit and no number starting with 0. Additions of two
 * or three words, subtractions, and a word times one letter (AB × C = DEF
 * style), all built from dictionary words.
 *
 * Tier 1: a short sum where single columns settle every letter; tier 2:
 * one that needs two neighbouring columns at once (the carry between them
 * links them); both ask "what number is MONEY?" (typed, or picked from four).
 * Tier 3: a longer sum that needs one what-if ("suppose S were 8…"); tier 4:
 * two or more what-ifs, with three-word sums and multiplications in the mix;
 * both ask for every letter's digit. Short sums rarely have one answer, so
 * some letters may be given: the answer is chosen among all the sum's
 * solutions and letters are given until it is the only one left, then any
 * given that isn't needed is taken away again.
 *
 * Uniqueness: the column search with carries (`codes/cryptarithm.ts`).
 * `verify()` re-solves with an independent permutation search
 * (`codes/cryptarithmCheck.ts`, every assignment of different digits,
 * cut by the last k digits of the equation).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Difficulty, Puzzle, Skill, SumVisual } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import { displayWords } from '../../content/dictionary';
import type { Op, Sum, SumStep, SumTechnique } from '../../codes/cryptarithm';
import { additionForm, firstBrokenColumn, leadingOf, lettersOf, narrateSumStep, placeName, solveByLogic, solveSum, valueOf } from '../../codes/cryptarithm';
import { permutationSolutions } from '../../codes/cryptarithmCheck';

interface Shape {
  op: Op;
  lens: number[];
  result: number;
  w: number;
}
type Grade = 'column' | 'pair' | 'whatif' | 'whatif2';

const sh = (op: Op, lens: number[], result: number, w: number): Shape => ({ op, lens, result, w });

const TIER: Record<Difficulty, { shapes: Shape[]; grade: Grade; maxGivens: number; question: 'number' | 'mapping' }> = {
  1: {
    shapes: [sh('+', [3, 3], 4, 3), sh('+', [3, 4], 4, 2), sh('+', [4, 4], 4, 1), sh('+', [4, 4], 5, 2), sh('−', [4, 3], 3, 1), sh('×', [2, 1], 3, 1)],
    grade: 'column',
    maxGivens: 3,
    question: 'number',
  },
  2: {
    shapes: [sh('+', [4, 4], 5, 3), sh('+', [4, 4], 4, 2), sh('+', [4, 5], 5, 1), sh('−', [4, 3], 3, 1), sh('−', [5, 4], 4, 2), sh('×', [3, 1], 3, 1), sh('×', [3, 1], 4, 2)],
    grade: 'pair',
    maxGivens: 2,
    question: 'number',
  },
  3: {
    shapes: [sh('+', [5, 5], 6, 3), sh('+', [4, 4], 5, 2), sh('+', [4, 5], 5, 1), sh('−', [5, 4], 4, 2), sh('−', [6, 5], 5, 2), sh('×', [3, 1], 4, 1)],
    grade: 'whatif',
    maxGivens: 1,
    question: 'mapping',
  },
  4: {
    shapes: [sh('+', [5, 5], 6, 2), sh('+', [3, 4, 4], 5, 2), sh('+', [4, 4, 4], 5, 1), sh('+', [4, 5], 5, 1), sh('−', [6, 5], 5, 2), sh('×', [3, 1], 4, 1), sh('×', [4, 1], 5, 1)],
    grade: 'whatif2',
    maxGivens: 1,
    question: 'mapping',
  },
};

const THEMES = [
  { id: 'notebook', line: 'From an old puzzle notebook: a calculation written in letters.' },
  { id: 'board', line: 'Chalked on a classroom board: a calculation in code.' },
  { id: 'ledger', line: 'A line from a shopkeeper’s ledger, kept in code.' },
];

let pool: Map<number, string[]> | null = null;
function words(len: number): string[] {
  if (!pool) {
    pool = new Map();
    for (const w of displayWords()) if (/^[a-z]+$/.test(w) && w.length >= 2) (pool.get(w.length) ?? pool.set(w.length, []).get(w.length)!).push(w.toUpperCase());
  }
  return pool.get(len) ?? [];
}

const T = (...t: SumTechnique[]) => new Set<SumTechnique>(t);
const whatIfs = (steps: SumStep[]) => steps.filter((x) => x.technique === 'whatif').length;

interface Built {
  sum: Sum;
  shape: Shape;
  answer: Record<string, number>;
  given: Record<string, number>;
  /** Every solution of the sum without the givens (all of them: fewer than the search limit). */
  all: Record<string, number>[];
  steps: SumStep[];
  grade: Grade;
}

function pickSum(rng: Rng, shape: Shape): Sum | null {
  if (shape.op === '×') {
    const x = rng.pick(words(shape.lens[0]));
    const r = rng.pick(words(shape.result));
    // the multiplier is one letter, usually one already in the words
    const letter = rng.chance(0.8) ? rng.pick([...new Set([...x, ...r])]) : rng.pick([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']);
    return { operands: [x, letter], op: '×', result: r };
  }
  const ops = shape.lens.map((l) => rng.pick(words(l)));
  const result = rng.pick(words(shape.result));
  if (new Set([...ops, result]).size !== ops.length + 1) return null;
  return { operands: ops, op: shape.op, result };
}

/**
 * The easiest technique set that solves the sum, worked out only as far as the tier asked for
 * needs: 'harder' means beyond `target`. The what-if run's steps are kept for the narration.
 */
function gradeOf(sum: Sum, given: Record<string, number>, target: Grade): { grade: Grade | 'harder' | 'stuck'; steps?: SumStep[] } {
  if (solveByLogic(sum, T('column'), given, true).solved) return { grade: 'column' };
  if (target === 'column') return { grade: 'harder' };
  if (solveByLogic(sum, T('column', 'pair'), given, true).solved) return { grade: 'pair' };
  if (target === 'pair') return { grade: 'harder' };
  const w = solveByLogic(sum, T('column', 'pair', 'whatif'), given);
  if (w.solved) return { grade: whatIfs(w.steps) >= 2 ? 'whatif2' : 'whatif', steps: w.steps };
  return { grade: 'stuck' };
}

const TECHNIQUES: Record<Grade, Set<SumTechnique>> = { column: T('column'), pair: T('column', 'pair'), whatif: T('column', 'pair', 'whatif'), whatif2: T('column', 'pair', 'whatif') };

function attempt(rng: Rng, tier: Difficulty): Built | null {
  const cfg = TIER[tier];
  const shape = rng.weighted(
    cfg.shapes,
    cfg.shapes.map((x) => x.w),
  );
  const sum = pickSum(rng, shape);
  if (!sum) return null;
  const letters = lettersOf(sum);
  if (letters.length > 10 || letters.length < 5) return null;
  const all = solveSum(sum, 300);
  if (!all.length || all.length >= 300) return null;
  const answer = rng.pick(all);
  // give letters (the one that leaves fewest solutions each time) until the answer is the only one …
  const given: Record<string, number> = {};
  let left = all;
  while (left.length > 1) {
    let best = '';
    let bestLeft = left;
    for (const L of letters) {
      if (L in given) continue;
      const k = left.filter((x) => x[L] === answer[L]);
      if (k.length < bestLeft.length || !best) {
        best = L;
        bestLeft = k;
      }
    }
    given[best] = answer[best];
    left = bestLeft;
  }
  // … then take away any that isn't needed
  const fits = (g: Record<string, number>) => all.filter((x) => Object.entries(g).every(([L, d]) => x[L] === d)).length;
  for (const L of rng.shuffle(Object.keys(given))) {
    const d = given[L];
    delete given[L];
    if (fits(given) !== 1) given[L] = d;
  }
  if (Object.keys(given).length > cfg.maxGivens) return null;
  // at least three letters left to work out
  if (letters.length - Object.keys(given).length < 3) return null;
  const graded = gradeOf(sum, given, cfg.grade);
  let g = graded.grade;
  if (cfg.grade === 'column' && g !== 'column' && Object.keys(given).length < cfg.maxGivens) {
    // an easy sum: give one more letter if that lets single columns settle everything
    for (const L of rng.shuffle(letters.filter((x) => !(x in given)))) {
      if (letters.length - Object.keys(given).length - 1 < 3) break;
      if (!solveByLogic(sum, T('column'), { ...given, [L]: answer[L] }, true).solved) continue;
      given[L] = answer[L];
      g = 'column';
      break;
    }
  }
  if (g !== cfg.grade) return null;
  const steps = graded.steps && g === graded.grade ? graded.steps : solveByLogic(sum, TECHNIQUES[g], given).steps;
  return { sum, shape, answer, given, all, steps, grade: g };
}

const listAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const listOr = (xs: number[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

/**
 * The worked steps in words. Steps that fix a letter or a carry, and what-ifs, are told one by
 * one; a run of steps that only rule out digits is told as one line saying what is left.
 */
export function explainSteps(sum: Sum, steps: readonly SumStep[]): string[] {
  const out: string[] = [];
  let run: SumStep[] = [];
  const flush = () => {
    if (run.length === 1) out.push(narrateSumStep(sum, run[0]));
    else if (run.length > 1) {
      const left = new Map<string, number[]>();
      for (const st of run) for (const f of st.narrowed) left.set(f.letter, f.digits);
      const few = [...left].filter(([, d]) => d.length <= 3).map(([L, d]) => `${L} is ${listOr(d)}`);
      const going = out.length ? 'Going over the columns again' : 'Going over the columns';
      out.push(few.length ? `${going} narrows things down: ${listAnd(few)}.` : `${going} rules out a few digits.`);
    }
    run = [];
  };
  for (const st of steps) {
    if (st.technique === 'whatif' || st.fixed.length || st.carries.length) {
      flush();
      out.push(narrateSumStep(sum, st));
    } else run.push(st);
  }
  flush();
  return out;
}

/** "SEND + MORE = MONEY" */
export const sumText = (s: Sum) => `${s.operands.join(` ${s.op} `)} = ${s.result}`;
/** "9567 + 1085 = 10652" */
const numbersText = (s: Sum, map: Record<string, number>) => `${s.operands.map((w) => valueOf(w, map)).join(` ${s.op} `)} = ${valueOf(s.result, map)}`;

function sumVisual(s: Sum, opts: { digits?: Record<string, number>; given?: string[] } = {}): SumVisual {
  return {
    kind: 'sum',
    operands: s.operands,
    op: s.op,
    result: s.result,
    ...(opts.digits ? { digits: Object.fromEntries(Object.entries(opts.digits).map(([L, d]) => [L, String(d)])) } : {}),
    ...(opts.given?.length ? { given: opts.given } : {}),
  };
}

/** Wrong values for "what number is WORD?", each with the rule it breaks. */
function numberDistractors(b: Built, asked: string, rng: Rng): { key: string; text: string; reason: string }[] {
  const { sum, answer, given } = b;
  const right = valueOf(asked, answer);
  const digitsOf = (v: number) => String(v).length;
  const out: { key: string; text: string; reason: string }[] = [];
  const add = (v: number, reason: string) => {
    if (v === right || digitsOf(v) !== digitsOf(right) || out.some((o) => o.key === String(v))) return;
    out.push({ key: String(v), text: String(v), reason });
  };
  const givenText = (L: string) => `${L} = ${given[L]}`;
  // 1. a solution that ignores one of the given letters
  for (const x of rng.shuffle(b.all)) {
    const broken = Object.keys(given).filter((L) => x[L] !== given[L]);
    if (broken.length !== 1) continue;
    add(valueOf(asked, x), `${valueOf(asked, x)} would need ${broken[0]} = ${x[broken[0]]}, but you are told ${givenText(broken[0])}.`);
    break;
  }
  // 2. a solution where a number starts with 0
  const lead = leadingOf(sum);
  for (const x of rng.shuffle(solveSum(sum, 60, { given, leadingZero: true }))) {
    const zero = [...lead].find((L) => x[L] === 0);
    if (!zero || x[asked[0]] === 0) continue;
    const word = [...sum.operands, sum.result].find((w) => w[0] === zero)!;
    add(valueOf(asked, x), `${valueOf(asked, x)} only works with ${zero} = 0, and then ${word} would start with 0.`);
    break;
  }
  // 3. the value of another word in the calculation
  for (const w of rng.shuffle([...sum.operands, sum.result].filter((w) => w !== asked && w.length > 1))) add(valueOf(w, answer), `${valueOf(w, answer)} is ${w}, not ${asked}.`);
  // 4. two letters' digits swapped: the calculation breaks in a named column
  const open = lettersOf(sum).filter((L) => !(L in given));
  const swaps: [string, string][] = [];
  for (const X of open) for (const Y of open) if (X < Y && (asked.includes(X) || asked.includes(Y))) swaps.push([X, Y]);
  for (const [X, Y] of rng.shuffle(swaps)) {
    if (out.length >= 6) break;
    const map = { ...answer, [X]: answer[Y], [Y]: answer[X] };
    const at = firstBrokenColumn(sum, map);
    if (!at) continue;
    const where = at.letter
      ? `the ${placeName(at.j)} column would end in ${at.got}, but ${at.letter} ${at.letter === X || at.letter === Y ? 'would be' : 'is'} ${map[at.letter]}`
      : `the calculation would carry ${at.got} past its last column`;
    add(valueOf(asked, map), `${valueOf(asked, map)} swaps ${X} and ${Y} (${X} = ${map[X]}, ${Y} = ${map[Y]}): then ${where}${sum.op === '−' ? ' (checking by adding back)' : ''}.`);
  }
  return out;
}

interface CryptHidden {
  sum: Sum;
  given: Record<string, number>;
  solution: Record<string, number>;
  asked: string | null;
  [k: string]: unknown;
}

export const wingCryptarithm: GeneratorDef = {
  id: 'wing.cryptarithm',
  category: 'codes',
  version: 1,
  family: 'Cryptarithm',
  description: 'Sums in letters: every letter is a different digit. Crack the code column by column.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const cfg = TIER[difficulty];
    let b: Built | null = null;
    for (let k = 0; k < 80 && !b; k++) b = attempt(rng, difficulty);
    if (!b) reject('no letter sum of exactly this difficulty');
    const { sum, answer, given } = b;
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const letters = lettersOf(sum);
    const givenList = Object.keys(given).sort((x, y) => letters.indexOf(x) - letters.indexOf(y));
    const rules = [
      theme.line,
      'Each letter stands for a different digit, the same letter always for the same digit, and no number starts with 0.',
      ...(givenList.length ? [`You are told that ${listAnd(givenList.map((L) => `${L} = ${given[L]}`))}.`] : []),
      ...(sum.op === '×' ? [`${sum.operands[1]} is a single digit.`] : []),
    ];
    const { addends, total } = additionForm(sum);
    const longer = total.length > Math.max(...addends.map((x) => x.length));
    const steps = [
      ...(sum.op === '−' ? [`A subtraction can be checked by adding: ${sumText(sum)} is the same as ${addends.join(' + ')} = ${total}, and the columns below are read that way.`] : []),
      ...(givenList.length ? [`You are told ${listAnd(givenList.map((L) => `${L} = ${given[L]}`))}.`] : []),
      ...explainSteps(sum, b.steps),
      `Check: ${numbersText(sum, answer)}.`,
    ];
    const start =
      sum.op === '×'
        ? `Start with the units column: ${sum.operands[0][sum.operands[0].length - 1]} × ${sum.operands[1]} must end in ${sum.result[sum.result.length - 1]}.`
        : longer
          ? `${total} is longer than ${sum.op === '−' ? 'the two numbers that add up to it' : 'every number being added'}, so its first letter can only be a carry. What can that carry be?`
          : 'Start with the units column, and keep track of what is carried into the next one.';
    const technique =
      b.grade === 'column'
        ? 'Each time a letter is fixed, cross its digit off for every other letter: no two letters share a digit.'
        : b.grade === 'pair'
          ? 'When a column settles nothing on its own, look at it together with its neighbour: the carry between them links the two.'
          : 'When nothing more follows, try a digit for a letter with only two or three left and follow the columns: if one of them breaks, that digit is wrong.';
    const first = b.steps[0];
    const title = variant(w, ['Letter sums', 'Cryptarithm', 'Coded arithmetic']);
    const fingerprint = {
      structure: `crypt|${sum.op}|${b.shape.lens.join(sum.op)}=${b.shape.result}|${b.grade}|g${givenList.length}`,
      features: [`op:${sum.op}`, `letters:${letters.length}`, `givens:${givenList.length}`, `grade:${b.grade}`, `theme:${theme.id}`],
      detail: JSON.stringify({ sum, given }),
    };
    const answerVisual = sumVisual(sum, { digits: answer, given: givenList });

    if (cfg.question === 'number') {
      // ask for a word with at least two letters still to find; usually the result
      const askable = [...sum.operands, sum.result].filter((x) => x.length >= 3 && [...new Set(x)].filter((L) => !(L in given)).length >= 2);
      if (!askable.length) reject('nothing to ask');
      const asked = askable.includes(sum.result) && rng.chance(0.7) ? sum.result : rng.pick(askable);
      const value = valueOf(asked, answer);
      const wrongs = numberDistractors(b, asked, rng);
      if (wrongs.length < 3) reject('too few wrong answers with a reason');
      const built = buildChoices({ key: String(value), text: String(value) }, wrongs.slice(0, 3), rng);
      // the third hint names the first step, unless that step would give the whole number away
      const knownAfterFirst = new Set([...givenList, ...(first?.fixed.map((f) => f.letter) ?? [])]);
      const giveaway = [...asked].every((L) => knownAfterFirst.has(L));
      return {
        title,
        prompt: variant(w, [`What number is ${asked}?`, `What number does ${asked} stand for?`, `Crack the code: what is ${asked} as a number?`]),
        display: {
          blocks: [
            { type: 'list', title: 'Rules', items: rules },
            { type: 'visual', visual: sumVisual(sum, { given: givenList }), size: 'lg' },
          ],
        },
        interaction: { type: 'number', placeholder: `${asked} as a number`, fallback: built.choices },
        answer: { type: 'number', value, fallbackCorrect: built.correctId },
        hints: [start, technique, first && !giveaway ? `A good start: ${narrateSumStep(sum, first)}` : `Begin with the ${placeName(first?.columns[0] ?? 0)} column.`],
        explanation: {
          answer: `${asked} = ${value}.`,
          answerVisual,
          rule: rules[1],
          steps,
          alternatives: built.alternatives,
          skills: ['deduction', 'numerical reasoning', 'constraint satisfaction'] as Skill[],
        },
        metrics: { rules: 2 + givenList.length, steps: b.steps.length },
        fingerprint: { ...fingerprint, structure: `${fingerprint.structure}|ask-${asked === sum.result ? 'result' : 'operand'}` },
        hidden: { sum, given, solution: answer, asked } satisfies CryptHidden,
      };
    }

    return {
      title,
      prompt: variant(w, ['Find the digit for every letter.', 'Crack the code: which digit is each letter?', 'Give every letter its digit so that the calculation works.']),
      display: { blocks: [{ type: 'list', title: 'Rules', items: rules }] },
      interaction: {
        type: 'mapping',
        from: letters,
        to: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
        ...(givenList.length ? { given: Object.fromEntries(givenList.map((L) => [L, String(given[L])])) } : {}),
        distinct: true,
        sum: { operands: sum.operands, op: sum.op, result: sum.result },
      },
      answer: { type: 'mapping', solution: Object.fromEntries(letters.map((L) => [L, String(answer[L])])) },
      hints: [start, technique, first ? `A good start: ${narrateSumStep(sum, first)}` : 'Begin with the units column.'],
      explanation: {
        answer: `${listAnd(letters.map((L) => `${L} = ${answer[L]}`))}: ${numbersText(sum, answer)}.`,
        answerVisual,
        rule: rules[1],
        steps,
        alternatives: [],
        skills: ['deduction', 'numerical reasoning', 'constraint satisfaction'] as Skill[],
      },
      metrics: { rules: 2 + givenList.length, steps: b.steps.length },
      fingerprint: { ...fingerprint, structure: `${fingerprint.structure}|ask-all` },
      hidden: { sum, given, solution: answer, asked: null } satisfies CryptHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as CryptHidden;
    const sols = permutationSolutions(h.sum, h.given, 2);
    if (sols.length !== 1) return [`${sols.length} assignments make the calculation work`];
    const sol = sols[0];
    if (lettersOf(h.sum).some((L) => sol[L] !== h.solution[L])) return ['the only assignment is not the stored answer'];
    const problems: string[] = [];
    if (p.interaction.type === 'number' && p.answer.type === 'number') {
      if (!h.asked || p.answer.value !== valueOf(h.asked, sol)) problems.push('the number asked for is not the answer’s');
      const shown = p.display.blocks.find((x) => x.type === 'visual');
      const v = shown?.type === 'visual' ? shown.visual : null;
      if (!v || v.kind !== 'sum' || sumText(v as unknown as Sum) !== sumText(h.sum)) problems.push('the calculation shown is not the one checked');
    } else if (p.interaction.type === 'mapping' && p.answer.type === 'mapping') {
      const it = p.interaction;
      if (!it.sum || sumText(it.sum) !== sumText(h.sum)) problems.push('the calculation shown is not the one checked');
      if (Object.entries(p.answer.solution).some(([L, d]) => Number(d) !== sol[L])) problems.push('the stored table differs');
      if (Object.entries(it.given ?? {}).some(([L, d]) => h.given[L] !== Number(d))) problems.push('a given letter differs');
    } else problems.push('wrong interaction');
    return problems;
  },
};
