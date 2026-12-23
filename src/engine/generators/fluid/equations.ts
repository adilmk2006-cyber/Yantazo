/**
 * Symbol equations (v2): hidden whole-number values for symbols, revealed by
 * a set of equations that can be solved one step at a time. A brute-force
 * solver confirms the solution is unique before the puzzle is shown.
 *
 * v2 adds lines that share two known symbols, a symbol worth a two-digit
 * number, more order-of-operations traps, and a balance variant where each
 * line is a balanced scale with symbols on both sides and one known weight.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle } from '../../types';
import type { Rng } from '../../rng';
import { capitalize, reject } from '../../util';
import { variant, wording } from '../../wording';
import { shapeInfo } from '../../visual/shapes';

const SYMS = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond'];

/** An equation is a list of signed products of symbols plus a constant right-hand side. */
interface Term {
  sign: 1 | -1;
  syms: number[];
}
interface Eq {
  terms: Term[];
  /** Balance lines: symbols on the right-hand side as well (the line says left − right = rhs). */
  right?: Term[];
  rhs: number;
  /** explanation of the step that solves it */
  solveText: string;
}

function evalTerms(terms: Term[], v: number[]): number {
  let s = 0;
  for (const t of terms) s += t.sign * t.syms.reduce((p, i) => p * v[i], 1);
  return s;
}
const holds = (e: { terms: Term[]; right?: Term[]; rhs: number }, v: number[]) => evalTerms(e.terms, v) - (e.right ? evalTerms(e.right, v) : 0) === e.rhs;

function eqTokens(terms: Term[], names: string[]): string[] {
  const out: string[] = [];
  terms.forEach((t, i) => {
    if (i > 0) out.push(t.sign > 0 ? '+' : '−');
    t.syms.forEach((s, j) => {
      if (j > 0) out.push('×');
      out.push(`sym:${names[s]}`);
    });
  });
  return out;
}

function eqText(terms: Term[], names: string[]): string {
  return eqTokens(terms, names)
    .map((t) => (t.startsWith('sym:') ? shapeInfo(t.slice(4) as never).name : t))
    .join(' ');
}

interface Query {
  tokens: (n: string[]) => string[];
  value(v: number[]): number;
  text(n: string[], v: number[]): string;
  leftToRight?(v: number[]): number;
  needs: number;
}

const QUERIES: Record<number, Query[]> = {
  1: [
    { needs: 2, tokens: ([a, b]) => [`sym:${a}`, '+', `sym:${b}`], value: ([a, b]) => a + b, text: (_n, v) => `${v[0]} + ${v[1]} = ${v[0] + v[1]}` },
    { needs: 2, tokens: ([a, b]) => [`sym:${a}`, '−', `sym:${b}`], value: ([a, b]) => a - b, text: (_n, v) => `${v[0]} − ${v[1]} = ${v[0] - v[1]}` },
    { needs: 2, tokens: ([a, b]) => [`sym:${a}`, '+', `sym:${a}`, '+', `sym:${b}`], value: ([a, b]) => 2 * a + b, text: (_n, v) => `${v[0]} + ${v[0]} + ${v[1]} = ${2 * v[0] + v[1]}` },
  ],
  2: [
    { needs: 3, tokens: ([a, b, c]) => [`sym:${a}`, '×', `sym:${b}`, '+', `sym:${c}`], value: ([a, b, c]) => a * b + c, text: (_n, v) => `${v[0]} × ${v[1]} + ${v[2]} = ${v[0] * v[1] + v[2]}` },
    {
      needs: 3,
      tokens: ([a, b, c]) => [`sym:${a}`, '+', `sym:${b}`, '×', `sym:${c}`],
      value: ([a, b, c]) => a + b * c,
      leftToRight: ([a, b, c]) => (a + b) * c,
      text: (_n, v) => `${v[0]} + ${v[1]} × ${v[2]} = ${v[0] + v[1] * v[2]} (multiplication first)`,
    },
  ],
  3: [
    {
      needs: 3,
      tokens: ([a, b, c]) => ['(', `sym:${a}`, '+', `sym:${b}`, ')', '×', `sym:${c}`],
      value: ([a, b, c]) => (a + b) * c,
      text: (_n, v) => `(${v[0]} + ${v[1]}) × ${v[2]} = ${(v[0] + v[1]) * v[2]}`,
    },
    {
      needs: 3,
      tokens: ([a, b, c]) => [`sym:${a}`, '−', `sym:${b}`, '×', `sym:${c}`],
      value: ([a, b, c]) => a - b * c,
      leftToRight: ([a, b, c]) => (a - b) * c,
      text: (_n, v) => `${v[0]} − ${v[1]} × ${v[2]} = ${v[0] - v[1] * v[2]} (multiplication first)`,
    },
    { needs: 3, tokens: ([a, b, c]) => [`sym:${a}`, '×', `sym:${b}`, '−', `sym:${c}`], value: ([a, b, c]) => a * b - c, text: (_n, v) => `${v[0]} × ${v[1]} − ${v[2]} = ${v[0] * v[1] - v[2]}` },
    {
      needs: 3,
      tokens: ([a, b, c]) => [`sym:${a}`, '+', `sym:${b}`, '×', `sym:${c}`, '−', `sym:${a}`],
      value: ([, b, c]) => b * c,
      leftToRight: ([a, b, c]) => (a + b) * c - a,
      text: (n, v) => `${v[0]} + ${v[1]} × ${v[2]} − ${v[0]} = ${v[1] * v[2]} (multiplication first; the ${shapeInfo(n[0] as never).name}s cancel)`,
    },
  ],
  4: [
    {
      needs: 4,
      tokens: ([a, b, c, d]) => [`sym:${a}`, '×', `sym:${b}`, '+', `sym:${c}`, '×', `sym:${d}`],
      value: ([a, b, c, d]) => a * b + c * d,
      leftToRight: ([a, b, c, d]) => (a * b + c) * d,
      text: (_n, v) => `${v[0]} × ${v[1]} + ${v[2]} × ${v[3]} = ${v[0] * v[1] + v[2] * v[3]}`,
    },
    {
      needs: 4,
      tokens: ([a, b, c, d]) => [`sym:${a}`, '×', `sym:${b}`, '−', `sym:${c}`, '×', `sym:${d}`],
      value: ([a, b, c, d]) => a * b - c * d,
      leftToRight: ([a, b, c, d]) => (a * b - c) * d,
      text: (_n, v) => `${v[0]} × ${v[1]} − ${v[2]} × ${v[3]} = ${v[0] * v[1] - v[2] * v[3]} (both products first)`,
    },
    {
      needs: 4,
      tokens: ([a, b, c, d]) => ['(', `sym:${a}`, '−', `sym:${b}`, ')', '×', `sym:${c}`, '+', `sym:${d}`],
      value: ([a, b, c, d]) => (a - b) * c + d,
      text: (_n, v) => `(${v[0]} − ${v[1]}) × ${v[2]} + ${v[3]} = ${(v[0] - v[1]) * v[2] + v[3]}`,
    },
  ],
};

function nm(names: string[], i: number): string {
  return shapeInfo(names[i] as never).name;
}

/** Equation that determines symbol x given the already-known symbols. */
function introduce(rng: Rng, x: number, known: number[], v: number[], names: string[], difficulty: number): Eq | null {
  const X = nm(names, x);
  if (known.length === 0) {
    const forms = difficulty >= 2 ? ['xx', 'xxx', 'x*x'] : ['xx', 'xxx'];
    const f = rng.pick(forms);
    if (f === 'xx')
      return {
        terms: [
          { sign: 1, syms: [x] },
          { sign: 1, syms: [x] },
        ],
        rhs: 2 * v[x],
        solveText: `two ${X}s make ${2 * v[x]}, so ${X} = ${v[x]}`,
      };
    if (f === 'xxx')
      return {
        terms: [
          { sign: 1, syms: [x] },
          { sign: 1, syms: [x] },
          { sign: 1, syms: [x] },
        ],
        rhs: 3 * v[x],
        solveText: `three ${X}s make ${3 * v[x]}, so ${X} = ${v[x]}`,
      };
    return { terms: [{ sign: 1, syms: [x, x] }], rhs: v[x] * v[x], solveText: `${X} × ${X} = ${v[x] * v[x]}, and only ${v[x]} × ${v[x]} gives that, so ${X} = ${v[x]}` };
  }
  const y = rng.pick(known);
  const Y = nm(names, y);
  const forms = ['x+y', 'x+x+y'];
  if (v[x] > v[y]) forms.push('x-y');
  if (difficulty >= 2) forms.push('x*y');
  if (difficulty >= 3 && v[x] > 1) forms.push('x*y-y');
  const z = known.length >= 2 ? rng.pick(known.filter((k) => k !== y)) : -1;
  if (difficulty >= 3 && z >= 0) forms.push('x+y+z', 'x+y+z');
  if (difficulty >= 4 && z >= 0) forms.push('x*y+z');
  const Z = z >= 0 ? nm(names, z) : '';
  const f = rng.pick(forms);
  switch (f) {
    case 'x+y':
      return {
        terms: [
          { sign: 1, syms: [x] },
          { sign: 1, syms: [y] },
        ],
        rhs: v[x] + v[y],
        solveText: `${X} + ${Y} = ${v[x] + v[y]} and ${Y} = ${v[y]}, so ${X} = ${v[x]}`,
      };
    case 'x+x+y':
      return {
        terms: [
          { sign: 1, syms: [x] },
          { sign: 1, syms: [x] },
          { sign: 1, syms: [y] },
        ],
        rhs: 2 * v[x] + v[y],
        solveText: `${X} + ${X} + ${Y} = ${2 * v[x] + v[y]} and ${Y} = ${v[y]}, so two ${X}s make ${2 * v[x]} and ${X} = ${v[x]}`,
      };
    case 'x-y':
      return {
        terms: [
          { sign: 1, syms: [x] },
          { sign: -1, syms: [y] },
        ],
        rhs: v[x] - v[y],
        solveText: `${X} − ${Y} = ${v[x] - v[y]} and ${Y} = ${v[y]}, so ${X} = ${v[x]}`,
      };
    case 'x*y':
      return { terms: [{ sign: 1, syms: [x, y] }], rhs: v[x] * v[y], solveText: `${X} × ${Y} = ${v[x] * v[y]} and ${Y} = ${v[y]}, so ${X} = ${v[x] * v[y]} ÷ ${v[y]} = ${v[x]}` };
    case 'x+y+z':
      return {
        terms: [
          { sign: 1, syms: [x] },
          { sign: 1, syms: [y] },
          { sign: 1, syms: [z] },
        ],
        rhs: v[x] + v[y] + v[z],
        solveText: `${X} + ${Y} + ${Z} = ${v[x] + v[y] + v[z]}; with ${Y} = ${v[y]} and ${Z} = ${v[z]}, ${X} = ${v[x]}`,
      };
    case 'x*y+z':
      return {
        terms: [
          { sign: 1, syms: [x, y] },
          { sign: 1, syms: [z] },
        ],
        rhs: v[x] * v[y] + v[z],
        solveText: `${X} × ${Y} + ${Z} = ${v[x] * v[y] + v[z]}; take away ${Z} = ${v[z]} to get ${X} × ${v[y]} = ${v[x] * v[y]}, so ${X} = ${v[x]}`,
      };
    case 'x*y-y':
      return {
        terms: [
          { sign: 1, syms: [x, y] },
          { sign: -1, syms: [y] },
        ],
        rhs: v[x] * v[y] - v[y],
        solveText: `${X} × ${Y} − ${Y} = ${v[x] * v[y] - v[y]} with ${Y} = ${v[y]}: ${X} × ${v[y]} = ${v[x] * v[y]}, so ${X} = ${v[x]}`,
      };
  }
  return null;
}

function countSolutions(eqs: { terms: Term[]; right?: Term[]; rhs: number }[], k: number, limit = 2, maxv = 15): number[][] {
  const sols: number[][] = [];
  const v = new Array(k).fill(1);
  const rec = (i: number) => {
    if (sols.length >= limit) return;
    if (i === k) {
      if (eqs.every((e) => holds(e, v))) sols.push(v.slice());
      return;
    }
    for (let x = 1; x <= maxv; x++) {
      v[i] = x;
      rec(i + 1);
    }
  };
  rec(0);
  return sols;
}

interface EqHidden {
  names: string[];
  values: number[];
  eqs: { terms: Term[]; right?: Term[]; rhs: number }[];
  queryTokens: string[];
  /** The brute-force range used (1 to maxv). */
  maxv?: number;
  [k: string]: unknown;
}

/** Tiny recursive-descent evaluator for displayed token lines (+, −, ×, parentheses). */
export function evalTokens(tokens: string[], valueOf: (name: string) => number): number {
  let i = 0;
  const atom = (): number => {
    const t = tokens[i++];
    if (t === '(') {
      const v = expr();
      i++; // ')'
      return v;
    }
    if (t.startsWith('sym:')) return valueOf(t.slice(4));
    return Number(t);
  };
  const term = (): number => {
    let v = atom();
    while (tokens[i] === '×') {
      i++;
      v *= atom();
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    while (tokens[i] === '+' || tokens[i] === '−') {
      const op = tokens[i++];
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  return expr();
}

/**
 * Balance scales: every line is balanced — the shapes on the left weigh as much as those on the right —
 * and one shape's weight is given. Each line brings in one new shape whose weight follows from shapes
 * already known.
 */
function balance(rng: Rng, w: Rng, difficulty: number): ReturnType<GeneratorDef['generate']> {
  const k = difficulty === 1 ? 2 : difficulty === 2 ? 3 : 4;
  const names = rng.sample(SYMS, k);
  const values = new Array<number>(k).fill(0);
  values[0] = rng.int(2, 6);
  const eqs: Eq[] = [{ terms: [{ sign: 1, syms: [0] }], rhs: values[0], solveText: `a ${nm(names, 0)} weighs ${values[0]}` }];
  const forms: string[] = [];
  for (let x = 1; x < k; x++) {
    const known = Array.from({ length: x }, (_, i) => i);
    const X = nm(names, x);
    const pick = () => rng.pick(known);
    let made: Eq | null = null;
    for (let t = 0; t < 30 && !made; t++) {
      const form = rng.pick(difficulty === 1 ? ['x=y+y', 'x=y+y+y'] : difficulty === 2 ? ['x=y+y', 'x+y=z+z', 'xx=y+z'] : ['x=y+y', 'x+y=z+z', 'xx=y+z', 'x+y=z+z+z', 'xx+y=z+z+z']);
      const [y, z] = [pick(), pick()];
      const [Y, Z] = [nm(names, y), nm(names, z)];
      let v = 0;
      let eq: Eq | null = null;
      if (form === 'x=y+y+y')
        ((v = 3 * values[y]),
          (eq = {
            terms: [{ sign: 1, syms: [x] }],
            right: [
              { sign: 1, syms: [y] },
              { sign: 1, syms: [y] },
              { sign: 1, syms: [y] },
            ],
            rhs: 0,
            solveText: `one ${X} balances three ${Y}s, so it weighs 3 × ${values[y]} = ${3 * values[y]}`,
          }));
      else if (form === 'x=y+y')
        ((v = 2 * values[y]),
          (eq = {
            terms: [{ sign: 1, syms: [x] }],
            right: [
              { sign: 1, syms: [y] },
              { sign: 1, syms: [y] },
            ],
            rhs: 0,
            solveText: `one ${X} balances two ${Y}s, so it weighs 2 × ${values[y]} = ${2 * values[y]}`,
          }));
      else if (form === 'x+y=z+z')
        ((v = 2 * values[z] - values[y]),
          (eq = {
            terms: [
              { sign: 1, syms: [x] },
              { sign: 1, syms: [y] },
            ],
            right: [
              { sign: 1, syms: [z] },
              { sign: 1, syms: [z] },
            ],
            rhs: 0,
            solveText: `a ${X} and a ${Y} balance two ${Z}s: ${X} = 2 × ${values[z]} − ${values[y]} = ${2 * values[z] - values[y]}`,
          }));
      else if (form === 'xx=y+z')
        ((v = (values[y] + values[z]) / 2),
          (eq = {
            terms: [
              { sign: 1, syms: [x] },
              { sign: 1, syms: [x] },
            ],
            right: [
              { sign: 1, syms: [y] },
              { sign: 1, syms: [z] },
            ],
            rhs: 0,
            solveText: `two ${X}s balance a ${Y} and a ${Z} (${values[y] + values[z]} together), so one ${X} weighs ${(values[y] + values[z]) / 2}`,
          }));
      else if (form === 'x+y=z+z+z')
        ((v = 3 * values[z] - values[y]),
          (eq = {
            terms: [
              { sign: 1, syms: [x] },
              { sign: 1, syms: [y] },
            ],
            right: [
              { sign: 1, syms: [z] },
              { sign: 1, syms: [z] },
              { sign: 1, syms: [z] },
            ],
            rhs: 0,
            solveText: `a ${X} and a ${Y} balance three ${Z}s: ${X} = 3 × ${values[z]} − ${values[y]} = ${3 * values[z] - values[y]}`,
          }));
      else
        ((v = (3 * values[z] - values[y]) / 2),
          (eq = {
            terms: [
              { sign: 1, syms: [x] },
              { sign: 1, syms: [x] },
              { sign: 1, syms: [y] },
            ],
            right: [
              { sign: 1, syms: [z] },
              { sign: 1, syms: [z] },
              { sign: 1, syms: [z] },
            ],
            rhs: 0,
            solveText: `two ${X}s and a ${Y} balance three ${Z}s (${3 * values[z]}): two ${X}s weigh ${3 * values[z] - values[y]}, so one weighs ${(3 * values[z] - values[y]) / 2}`,
          }));
      if (Number.isInteger(v) && v >= 1 && v <= 15 && !values.slice(0, x).includes(v)) {
        values[x] = v;
        made = eq;
        forms.push(form);
      }
    }
    if (!made) reject('no balance for the next shape');
    eqs.push(made);
  }
  if (countSolutions(eqs, k, 2, 15).length !== 1) reject('balances not uniquely solvable');
  const target = k - 1;
  const answer = values[target];
  const T = nm(names, target);
  const distractors = [
    { v: answer + 1, why: `One too many: ${eqs[target].solveText}.` },
    { v: answer - 1, why: `One too few: ${eqs[target].solveText}.` },
    { v: answer * 2, why: `That doubles the ${T}'s weight — check how many ${T}s are on its side of the scale.` },
    { v: values[target - 1], why: `That is the weight of the ${nm(names, target - 1)}, not the ${T}.` },
  ].filter((d, i, all) => d.v !== answer && d.v > 0 && all.findIndex((e) => e.v === d.v) === i);
  if (distractors.length < 3) reject('not enough wrong weights');
  const built = buildChoices(
    { key: String(answer), text: String(answer) },
    distractors.slice(0, 3).map((d) => ({ key: String(d.v), text: String(d.v), reason: `${d.v}: ${d.why}` })),
    rng,
  );
  const shown = [0, ...rng.shuffle(eqs.slice(1).map((_, i) => i + 1))];
  const line = (e: Eq) => (e.right ? [...eqTokens(e.terms, names), '=', ...eqTokens(e.right, names)] : [...eqTokens(e.terms, names), '=', String(e.rhs)]);
  return {
    title: variant(w, ['Balancing shapes', 'Weigh it up', 'On the scales']),
    prompt: `${variant(w, ['Each line is a balanced scale: the shapes on the left weigh exactly as much as the shapes on the right.', 'Every line shows a pair of scales in balance — left side and right side weigh the same.', 'Read each line as a balanced scale.'])} Shapes of the same kind weigh the same, and each weighs a whole number. What does a ${T} weigh?`,
    display: { blocks: [{ type: 'equations', lines: shown.map((i) => line(eqs[i])) }] },
    interaction: { type: 'number', placeholder: `Weight of a ${T}`, fallback: built.choices },
    answer: { type: 'number', value: answer, fallbackCorrect: built.correctId },
    hints: [
      'Start from the line that gives a weight outright.',
      'Each other line has only one shape you do not know yet — find the order that lets you solve them one at a time.',
      'Swap every known shape for its weight, then share what is left among the unknown shapes.',
    ],
    explanation: {
      answer: `${answer}`,
      rule: `Weights: ${names.map((n, i) => `${shapeInfo(n as never).name} = ${values[i]}`).join(', ')}.`,
      steps: [...eqs.map((e) => `${capitalize(e.solveText)}.`), `A brute-force check over every weight from 1 to 15 confirms these are the only weights that balance every line.`],
      alternatives: built.alternatives,
      skills: ['fluid reasoning', 'numerical reasoning', 'deduction'],
    },
    metrics: { rules: eqs.length, steps: eqs.length, choices: built.choices.length },
    fingerprint: { structure: `eq|balance|k${k}|${[...new Set(forms)].sort().join('+')}`, features: [`symbols:${k}`, 'form:balance'], detail: `${values.join(',')}|${forms.join(',')}` },
    hidden: { names, values, eqs: eqs.map((e) => ({ terms: e.terms, right: e.right, rhs: e.rhs })), queryTokens: [`sym:${names[target]}`], maxv: 15 } satisfies EqHidden,
  };
}

export const fluidEquations: GeneratorDef = {
  id: 'fluid.equations',
  category: 'fluid',
  // v2: shared-symbol lines, a two-digit symbol, more order-of-operations traps, balance scales, varied wording.
  version: 2,
  family: 'Symbol equations',
  description: 'Deduce hidden symbol values from interlocking equations.',
  weight: 0.9,
  candidates: 5,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    if (rng.chance(difficulty === 1 ? 0.25 : 0.3)) return balance(rng, w, difficulty);
    const k = difficulty === 1 ? 2 : difficulty === 4 ? 4 : 3;
    const names = rng.sample(SYMS, k);
    const values = rng.sample([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], k);
    // a symbol worth a two-digit number at tiers 3–4
    const big = difficulty >= 3 && rng.chance(0.4);
    if (big) values[rng.int(0, k - 1)] = rng.int(13, 24);
    if (new Set(values).size !== k) reject('two symbols share a value');
    const maxv = big ? 30 : 15;
    const order = rng.shuffle([...Array(k).keys()]);
    const eqs: Eq[] = [];
    const known: number[] = [];
    let start = 0;
    if (difficulty === 4 && values[order[0]] !== values[order[1]]) {
      // simultaneous pair: sum and difference
      const [a, b] = values[order[0]] > values[order[1]] ? [order[0], order[1]] : [order[1], order[0]];
      const A = nm(names, a);
      const B = nm(names, b);
      eqs.push({
        terms: [
          { sign: 1, syms: [a] },
          { sign: 1, syms: [b] },
        ],
        rhs: values[a] + values[b],
        solveText: '',
      });
      eqs.push({
        terms: [
          { sign: 1, syms: [a] },
          { sign: -1, syms: [b] },
        ],
        rhs: values[a] - values[b],
        solveText: `Adding "${A} + ${B} = ${values[a] + values[b]}" and "${A} − ${B} = ${values[a] - values[b]}" cancels the ${B}: two ${A}s make ${2 * values[a]}, so ${A} = ${values[a]} and ${B} = ${values[a] + values[b]} − ${values[a]} = ${values[b]}`,
      });
      known.push(a, b);
      start = 2;
    }
    for (let i = start; i < k; i++) {
      const eq = introduce(rng, order[i], known, values, names, difficulty);
      if (!eq) reject('no equation form');
      eqs.push(eq);
      known.push(order[i]);
    }
    const solutions = countSolutions(eqs, k, 2, maxv);
    if (solutions.length !== 1) reject('equations not uniquely solvable');
    if (solutions[0].some((x, i) => x !== values[i])) reject('solver disagrees');

    const q = rng.pick(QUERIES[difficulty].filter((x) => x.needs <= k));
    let qOrder: number[] = [];
    for (let t = 0; t < 8; t++) {
      qOrder = rng.shuffle([...Array(k).keys()]).slice(0, q.needs);
      const val = q.value(qOrder.map((i) => values[i]));
      if (val >= 0 && val <= 400) break;
    }
    const qNames = qOrder.map((i) => names[i]);
    const qVals = qOrder.map((i) => values[i]);
    const answer = q.value(qVals);
    if (answer < 0 || answer > 400) reject('query out of range');

    const shownOrder = difficulty >= 3 ? rng.shuffle([...eqs.keys()]) : [...eqs.keys()];
    const distractors: { v: number; why: string }[] = [];
    const seen = new Set([answer]);
    const add = (v: number, why: string) => {
      if (!seen.has(v) && v >= 0 && distractors.length < 3) {
        seen.add(v);
        distractors.push({ v, why });
      }
    };
    if (q.leftToRight) add(q.leftToRight(qVals), 'This works the expression strictly left to right; multiplication must be done before addition or subtraction.');
    if (qVals.length >= 2 && qVals[0] !== qVals[1]) {
      const swapped = qVals.slice();
      [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
      add(q.value(swapped), `This swaps the values of the ${shapeInfo(qNames[0] as never).name} and the ${shapeInfo(qNames[1] as never).name}.`);
    }
    for (const d of [answer + 1, answer - 1, answer + 2, answer + values[order[0]]]) add(d, `An arithmetic slip — the correct working is ${q.text(qNames, qVals)}.`);
    const built = buildChoices(
      { key: String(answer), text: String(answer) },
      distractors.map((d) => ({ key: String(d.v), text: String(d.v), reason: `${d.v}: ${d.why}` })),
      rng,
    );
    const solveSteps = eqs.filter((e) => e.solveText).map((e) => `Equation ${shownOrder.indexOf(eqs.indexOf(e)) + 1}: ${capitalize(e.solveText)}.`);
    const firstEq = eqs[0];

    return {
      title: variant(w, ['Symbol equations', 'Shape sums', 'What is it worth?']),
      prompt: `${variant(w, ['Each symbol stands for a different whole number.', 'Every shape hides a different whole number.', 'Each kind of shape is worth a different whole number.'])}${big ? ' One of them is worth more than 12.' : ''} Work out the values, then evaluate the final expression. Multiplication is done before addition and subtraction.`,
      display: {
        blocks: [{ type: 'equations', lines: [...shownOrder.map((i) => [...eqTokens(eqs[i].terms, names), '=', String(eqs[i].rhs)]), [...q.tokens(qNames), '=', '?']] }],
      },
      interaction: { type: 'number', placeholder: 'Value of the last line', fallback: built.choices },
      answer: { type: 'number', value: answer, fallbackCorrect: built.correctId },
      hints: [
        difficulty === 4 ? 'Two of the equations share the same two symbols — combine them.' : 'Find an equation that contains only one kind of symbol and solve that first.',
        `Start with: ${eqText(firstEq.terms, names)} = ${firstEq.rhs}. Each solved symbol unlocks another equation.`,
        `Once you know every symbol, remember that × is evaluated before + and −.`,
      ],
      explanation: {
        answer: `${answer}`,
        rule: `Values: ${names.map((n, i) => `${shapeInfo(n as never).name} = ${values[i]}`).join(', ')}.`,
        steps: [
          ...solveSteps,
          `Final line: ${q.text(qNames, qVals)}.`,
          `A brute-force check over every whole number from 1 to ${maxv} confirms these are the only values that satisfy all the equations.`,
        ],
        alternatives: built.alternatives,
        skills: ['fluid reasoning', 'numerical reasoning', 'deduction'],
      },
      metrics: { rules: eqs.length, steps: eqs.length + 1, choices: built.choices.length },
      fingerprint: {
        structure: `eq|${k}|${difficulty === 4 && start === 2 ? 'simul' : 'chain'}|q${QUERIES[difficulty].indexOf(q)}|${eqs.some((e) => e.terms.length === 3 && new Set(e.terms.flatMap((t) => t.syms)).size === 3) ? 'shared' : 'single'}${big ? '|big' : ''}`,
        features: [`symbols:${k}`, start === 2 ? 'form:simultaneous' : 'form:chain', q.leftToRight ? 'query:precedence' : 'query:plain'],
        detail: `${values.join(',')}|${eqs.map((e) => e.rhs).join(',')}`,
      },
      hidden: { names, values, eqs: eqs.map((e) => ({ terms: e.terms, rhs: e.rhs })), queryTokens: q.tokens(qNames), maxv } satisfies EqHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as EqHidden;
    const sols = countSolutions(h.eqs, h.names.length, 2, h.maxv ?? 15);
    if (sols.length !== 1) return ['not uniquely solvable'];
    const value = evalTokens(h.queryTokens, (n) => sols[0][h.names.indexOf(n)]);
    if (p.answer.type !== 'number' || p.answer.value !== value) return ['answer mismatch'];
    const block = p.display.blocks[0];
    if (block.type !== 'equations') return ['missing equations'];
    for (const line of block.lines.slice(0, -1)) {
      const eq = line.indexOf('=');
      const val = (toks: string[]) => evalTokens(toks, (n) => sols[0][h.names.indexOf(n)]);
      if (val(line.slice(0, eq)) !== val(line.slice(eq + 1))) return ['displayed equation is false'];
    }
    return [];
  },
};
