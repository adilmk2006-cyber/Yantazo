/**
 * W10 — Magic squares, triangles and stars (Curiosity Wing, Grid Classics).
 *
 * Tier 1: a 3×3 square of 1–9 with the total stated — fill it in.
 * Tier 2: the same with the total left for you to work out (1–9 or 0–8),
 *         or "what is the magic total?" for a square of unknown numbers,
 *         from two or three cells (every 3×3 magic square totals three
 *         times its centre).
 * Tier 3: a 4×4 square of 1–16 — which number goes in the starred cell?
 * Tier 4: a magic triangle (1–9, every side the same total) or a magic
 *         five-point star (1–12 without 7 and 11, every line 24) — which
 *         number goes in the starred circle?
 *
 * Uniqueness: every completion with the stated numbers is enumerated (one
 * must remain); for the unknown-number square, every square of different
 * numbers up to 40 that fits is enumerated and all must share the total.
 * `verify()` repeats both with the independent enumerations of
 * magicCheck.ts.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Difficulty, GridEntryInteraction, MagicVisual, NumGridVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { MagicFigure, MagicKind, MagicStep } from '../../grids/magic';
import { magicChain, magicCompletions, magicLetters, makeFigure, pareGivens, randomMagic, square3From, squares3Matching } from '../../grids/magic';
import { arrangementsThatWork, squares3ByRows } from '../../grids/magicCheck';
import { gridEntryVisual } from '../../grids/entry';

type Mode = 'fill3' | 'open3' | 'total3' | 'square4' | 'triangle' | 'star';

interface MagicHidden {
  mode: Mode;
  kind?: MagicKind;
  offset?: number;
  total: number;
  given: (number | null)[];
  solution?: number[];
  star?: number;
  [k: string]: unknown;
}

const cellName = (p: number, n: number) => `R${Math.floor(p / n) + 1}C${(p % n) + 1}`;
const listAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function lineName(fig: MagicFigure, line: number[]): string {
  if (fig.kind === 'square3' || fig.kind === 'square4') {
    const n = fig.kind === 'square3' ? 3 : 4;
    const rows = new Set(line.map((p) => Math.floor(p / n)));
    const cols = new Set(line.map((p) => p % n));
    if (rows.size === 1) return `row ${[...rows][0] + 1}`;
    if (cols.size === 1) return `column ${[...cols][0] + 1}`;
    return line[0] === 0 ? `the diagonal from ${cellName(0, n)}` : `the diagonal from ${cellName(n - 1, n)}`;
  }
  const L = magicLetters(fig.kind);
  return `line ${line.map((p) => L[p]).join('–')}`;
}

function posName(fig: MagicFigure, p: number): string {
  if (fig.kind === 'square3') return cellName(p, 3);
  if (fig.kind === 'square4') return cellName(p, 4);
  return magicLetters(fig.kind)[p];
}

function stepText(fig: MagicFigure, grid: (number | null)[], s: MagicStep): string {
  if (s.why === 'line') {
    const others = s.line!.filter((p) => p !== s.pos).map((p) => grid[p]!);
    return `${posName(fig, s.pos)} = ${s.value}: ${lineName(fig, s.line!)} already has ${listAnd(others.map(String))}, and ${fig.total} − ${others.reduce((a, b) => a + b, 0)} = ${s.value}.`;
  }
  const left = fig.values.filter((v) => !grid.includes(v));
  return `${posName(fig, s.pos)} = ${s.value}: of the numbers left (${left.join(', ')}), only ${s.value} still lets every line reach ${fig.total}.`;
}

const mentions = (text: string, n: number) => new RegExp(`(^|[^0-9.])${n}($|[^0-9])`).test(text);

/**
 * The chain as text, up to (and including) the step that fills `upTo` if
 * given. `hint` is the first step that does not mention `avoid` (hints
 * never state the answer), or a pointer to the first line to look at.
 */
function chainText(fig: MagicFigure, given: readonly (number | null)[], upTo?: number, avoid?: number): { lines: string[]; hint: string } {
  const { steps } = magicChain(fig, given);
  const grid = given.slice();
  const lines: string[] = [];
  for (const s of steps) {
    lines.push(stepText(fig, grid, s));
    grid[s.pos] = s.value;
    if (upTo !== undefined && s.pos === upTo) break;
  }
  const safe = avoid === undefined ? lines[0] : lines.find((l) => !mentions(l, avoid));
  const firstLine = steps.find((s) => s.line)?.line;
  const pointer = firstLine ? `Start with ${lineName(fig, firstLine)}: it has only one empty place.` : '';
  const hint = safe ? `Key step: ${safe}` : pointer && !(avoid !== undefined && mentions(pointer, avoid)) ? pointer : 'Start with a line that has only one empty place, then follow on from it.';
  return { lines, hint };
}

/** Wrong numbers for the starred position, each with why it fails. */
function starDistractors(fig: MagicFigure, given: readonly (number | null)[], star: number, answer: number, rng: Rng) {
  const left = fig.values.filter((v) => !given.includes(v) && v !== answer);
  return rng
    .shuffle(left)
    .slice(0, 3)
    .map((v) => {
      const rest = left.filter((x) => x !== v);
      return { key: String(v), text: String(v), reason: `With ${v} in ${posName(fig, star)}, no way of placing the other numbers left (${[...rest, answer].sort((a, b) => a - b).join(', ')}) keeps every ${fig.kind.startsWith('square') ? 'row, column and diagonal' : 'line'} at ${fig.total}.` };
    });
}

// ---------- modes ----------

function fillSquare(rng: Rng, tier: Difficulty) {
  const open = tier >= 2;
  const offset = open && rng.chance(0.5) ? -1 : 0;
  const fig = makeFigure('square3', { offset });
  const full = randomMagic(fig, rng)!;
  // tier 1 keeps one or two extra numbers beyond the fewest that still pin the square down
  let given = pareGivens(fig, full, rng, 0);
  const extra = open ? rng.int(0, 1) : rng.int(1, 2);
  for (const p of rng.shuffle(given.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0)).slice(0, extra)) given[p] = full[p];
  given = given.slice();
  const chain = magicChain(fig, given);
  if (!chain.complete) reject('the square does not follow step by step');
  const symbols = fig.values.map(String);
  const interaction: GridEntryInteraction = {
    type: 'grid-entry',
    rows: 3,
    cols: 3,
    symbols,
    keys: symbols,
    symbolNames: symbols,
    givens: given.map((v) => (v === null ? null : String(v))),
    unique: [Array.from({ length: 9 }, (_, i) => i)],
    lines: { cells: fig.lines, ...(open ? {} : { total: fig.total }) },
  };
  const set = `${fig.values[0]} to ${fig.values[8]}`;
  const sum = fig.values.reduce((a, b) => a + b, 0);
  const text = chainText(fig, given);
  const centreGiven = given[4] !== null;
  return {
    mode: (open ? 'open3' : 'fill3') as Mode,
    fig,
    rules: [
      `Place the numbers ${set} in the grid, each exactly once.`,
      open ? 'Every row, every column and both diagonals must add up to the same total — work out what it is.' : `Every row, every column and both diagonals must add up to ${fig.total}.`,
    ],
    interaction,
    answer: { type: 'grid-entry' as const, solution: full.map(String) },
    answerVisual: gridEntryVisual(interaction, full.map(String)),
    steps: [
      ...(open ? [`The nine numbers add up to ${sum}, shared equally by the three rows, so every line makes ${sum} ÷ 3 = ${fig.total}.`] : []),
      'Cells are named R(row)C(column).',
      ...text.lines,
    ],
    hints: [
      open ? `First the total: the three rows between them use every number once, and the numbers ${set} add up to ${sum}.` : `Look for a line with two numbers already in it: the third is ${fig.total} minus their sum.`,
      `In a 3×3 square of ${set} the centre is the middle number, ${fig.values[4]} — it sits on four lines.`,
      text.hint,
    ],
    structure: `square3|${open ? 'open' : 'stated'}|set-${fig.values[0]}|centre-${centreGiven ? 'shown' : 'hidden'}|givens-${given.filter((v) => v !== null).length}|${chainShape(magicChain(fig, given).steps)}`,
    hidden: { mode: (open ? 'open3' : 'fill3') as Mode, kind: 'square3' as MagicKind, offset, total: fig.total, given, solution: full },
    skills: ['deduction', 'numerical reasoning'] as Skill[],
  };
}

function chainShape(steps: MagicStep[]): string {
  return steps.some((s) => s.why === 'only') ? 'needs-elimination' : 'lines-only';
}

function totalSquare(rng: Rng) {
  // a square of different numbers 1–40 around centre c
  for (let tries = 0; tries < 50; tries++) {
    const c = rng.int(6, 13);
    const a = rng.int(-6, 6);
    const b = rng.int(-6, 6);
    const sq = square3From(c, a, b);
    if (sq.some((v) => v < 1 || v > 40) || new Set(sq).size !== 9) continue;
    const shape = rng.pick(['centre', 'pair', 'pair-plus'] as const);
    const pairs = [
      [0, 8],
      [2, 6],
      [1, 7],
      [3, 5],
    ];
    const pair = rng.pick(pairs);
    const show = new Set<number>();
    if (shape === 'centre') {
      show.add(4);
      show.add(rng.pick([0, 1, 2, 3, 5, 6, 7, 8]));
    } else {
      pair.forEach((p) => show.add(p));
      if (shape === 'pair-plus') show.add(rng.pick([0, 1, 2, 3, 5, 6, 7, 8].filter((p) => !pair.includes(p))));
    }
    const given = sq.map((v, i) => (show.has(i) ? v : null));
    // every square of different numbers up to 40 that fits must have the same total
    const all = squares3Matching(given, 40);
    const totals = new Set(all.map((s) => s[0] + s[1] + s[2]));
    if (totals.size !== 1 || !totals.has(3 * c)) continue;
    const total = 3 * c;
    const shown = [...show].map((p) => sq[p]);
    const centreText = shape === 'centre' ? `The centre is ${c}` : `${cellName(pair[0], 3)} and ${cellName(pair[1], 3)} lie on a line through the centre, on opposite sides of it, so the centre is their average: (${sq[pair[0]]} + ${sq[pair[1]]}) ÷ 2 = ${c}`;
    const wrongs = [
      { v: shown.reduce((x, y) => x + y, 0), why: 'adds up the shown cells, but they are not a line' },
      { v: 2 * c, why: 'counts the centre twice, but the total is three times the centre' },
      { v: c, why: 'is the centre itself — a third of the total' },
      { v: 4 * c, why: 'adds the four lines through the centre as if they made one total' },
      { v: total + 3, why: 'is not three times the centre' },
    ].filter((x, k, arr) => x.v !== total && x.v > 0 && arr.findIndex((y) => y.v === x.v) === k);
    if (wrongs.length < 3) continue;
    const built = buildChoices(
      { key: String(total), text: String(total) },
      wrongs.slice(0, 3).map((x) => ({ key: String(x.v), text: String(x.v), reason: `${x.v} ${x.why}.` })),
      rng,
    );
    const visual: NumGridVisual = { kind: 'numgrid', rows: 3, cols: 3, values: given.map((v) => (v === null ? null : String(v))), given: given.map((v) => v !== null) };
    return {
      mode: 'total3' as Mode,
      rules: ['This is a magic square of nine different whole numbers — not 1 to 9: every row, every column and both diagonals add up to the same total.', `Only ${show.size} of its numbers are shown.`],
      visual,
      interaction: { type: 'number' as const, placeholder: 'The magic total', fallback: built.choices },
      answer: { type: 'number' as const, value: total, fallbackCorrect: built.correctId },
      alternatives: built.alternatives,
      steps: [
        'The middle row, the middle column and both diagonals all pass through the centre. Together they make four totals, and they use the centre four times and every other cell once.',
        'All nine cells make three totals (the three rows). So four totals = three totals + three times the centre: one total is three times the centre.',
        `${centreText}, so the total is 3 × ${c} = ${total}.`,
      ],
      hints: [
        'Think about the four lines that pass through the centre cell. How many times do they use the centre, and how many times every other cell?',
        'Compare those four lines with the three rows, which use every cell exactly once.',
        shape === 'centre' ? 'The total is a fixed multiple of the centre.' : 'Two cells on opposite sides of the centre, on one line, average to the centre.',
      ],
      structure: `total3|${shape}`,
      hidden: { mode: 'total3' as Mode, total, given },
      answerText: `The magic total is ${total}: three times the centre, ${c}.`,
      skills: ['deduction', 'numerical reasoning', 'abstract reasoning'] as Skill[],
    };
  }
  return null;
}

function starQuestion(rng: Rng, kind: 'square4' | 'triangle' | 'star') {
  const total = kind === 'triangle' ? rng.pick([17, 19, 20, 21, 23]) : undefined;
  const fig = makeFigure(kind, total ? { total } : {});
  const full = randomMagic(fig, rng);
  if (!full) return null;
  // a 4×4 keeps at least 9 numbers, so the independent check stays quick
  const given = pareGivens(fig, full, rng, kind === 'square4' ? 9 : 0);
  const chain = magicChain(fig, given);
  if (!chain.complete) return null;
  // ask about a position filled late in the chain, so the question needs a few steps
  const order = chain.steps.map((s) => s.pos);
  const star = order[Math.max(1, Math.floor(order.length * rng.next() * 0.6) + Math.floor(order.length * 0.4)) % order.length];
  const answer = full[star];
  const built = buildChoices({ key: String(answer), text: String(answer) }, starDistractors(fig, given, star, answer, rng), rng);
  const text = chainText(fig, given, star, answer);
  const unit = kind === 'square4' ? 'row, column and diagonal' : 'line';
  const visual: NumGridVisual | MagicVisual =
    kind === 'square4'
      ? { kind: 'numgrid', rows: 4, cols: 4, values: given.map((v) => (v === null ? null : String(v))), given: given.map((v) => v !== null), star }
      : { kind: 'magic', shape: kind, values: given, star };
  const answerVisual: NumGridVisual | MagicVisual = kind === 'square4' ? { kind: 'numgrid', rows: 4, cols: 4, values: full.map(String), given: given.map((v) => v !== null) } : { kind: 'magic', shape: kind, values: full };
  const set = kind === 'star' ? '1 to 12 except 7 and 11' : `1 to ${fig.values.length}`;
  const where = posName(fig, star);
  const corners = kind === 'triangle' ? 3 * fig.total - 45 : 0;
  return {
    mode: kind as Mode,
    rules:
      kind === 'square4'
        ? ['The numbers 1 to 16 fill the grid, each once.', 'Every row, every column and both diagonals add up to 34.']
        : kind === 'triangle'
          ? ['The numbers 1 to 9 go in the nine circles, each once.', `Each side of the triangle — four circles, corners included — adds up to ${fig.total}.`]
          : ['The numbers 1 to 12, except 7 and 11, go in the ten circles, each once.', 'Each of the five straight lines — four circles each — adds up to 24.'],
    visual,
    interaction: { type: 'number' as const, placeholder: `The number in ${kind === 'square4' ? 'the starred cell' : `circle ${where}`}`, fallback: built.choices },
    answer: { type: 'number' as const, value: answer, fallbackCorrect: built.correctId },
    alternatives: built.alternatives,
    steps: [
      ...(kind === 'square4' ? ['Cells are named R(row)C(column).'] : []),
      ...(kind === 'triangle' ? [`The three sides make 3 × ${fig.total} = ${3 * fig.total}, which counts all nine numbers (45) once and the corners a second time: the corners add up to ${3 * fig.total} − 45 = ${corners}.`] : []),
      ...text.lines,
      ...(text.lines.length < chain.steps.length ? [`So ${where} = ${answer}; the rest follows the same way.`] : []),
    ],
    hints: [
      kind === 'triangle' ? 'The three sides together count every number once and the corners twice: so the corners add up to three side totals minus the sum of all nine numbers.' : `Look for a ${unit === 'line' ? 'line' : 'row, column or diagonal'} with only one empty place: it is the total minus the rest.`,
      `When no ${unit === 'line' ? 'line' : 'line'} has a single gap, try the numbers left in one place and see which one still lets everything reach the total.`,
      text.hint,
    ],
    structure: `${kind}|${kind === 'triangle' ? `side-${fig.total}|` : ''}givens-${given.filter((v) => v !== null).length}|star-${starKind(kind, star)}|${chainShape(chain.steps)}`,
    hidden: { mode: kind as Mode, kind: kind as MagicKind, total: fig.total, given, solution: full, star },
    answerVisual,
    answerText: `${answer} goes in ${kind === 'square4' ? `the starred cell, ${where}` : `circle ${where}`}.`,
    set,
    skills: ['deduction', 'numerical reasoning', 'constraint satisfaction'] as Skill[],
  };
}

function starKind(kind: 'square4' | 'triangle' | 'star', p: number): string {
  if (kind === 'square4') return [0, 3, 12, 15].includes(p) ? 'corner' : [5, 6, 9, 10].includes(p) ? 'inner' : 'edge';
  if (kind === 'triangle') return p < 3 ? 'corner' : 'side';
  return p < 5 ? 'tip' : 'crossing';
}

export const wingMagic: GeneratorDef = {
  id: 'wing.magic',
  category: 'grids',
  version: 1,
  family: 'Magic squares',
  description: 'Squares, triangles and stars whose lines share one total — fill a 3×3, find the total from two cells, a 4×4, triangles and five-point stars.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    if (difficulty === 1 || (difficulty === 2 && rng.chance(0.55))) {
      const m = fillSquare(rng, difficulty);
      return {
        title: variant(w, ['Magic square', 'Lo Shu', 'Every line the same']),
        prompt: variant(w, ['Complete the magic square.', 'Fill in the missing numbers.', 'Finish the square so that every line has the same total.']),
        display: { blocks: [{ type: 'list', title: 'Rules', items: m.rules }] },
        interaction: m.interaction,
        answer: m.answer,
        hints: m.hints as [string, string, string],
        explanation: {
          answer: 'The completed square is shown below.',
          answerVisual: m.answerVisual,
          rule: m.rules.join(' '),
          steps: m.steps,
          alternatives: [],
          skills: m.skills,
        },
        metrics: { rules: 2, steps: m.steps.length },
        fingerprint: { structure: `magic|${m.structure}`, features: [`mode:${m.mode}`], detail: JSON.stringify(m.hidden.given) },
        hidden: m.hidden satisfies MagicHidden,
      };
    }
    const m = difficulty === 2 ? totalSquare(rng) : starQuestion(rng, difficulty === 3 ? 'square4' : rng.pick(['triangle', 'star'] as const));
    if (!m) reject('no figure with a single answer');
    const starAt = (m.hidden as MagicHidden).star;
    const question = m.mode === 'total3' ? 'What is the magic total?' : m.mode === 'square4' ? 'Which number goes in the starred cell?' : `Which number goes in circle ${posName(makeFigure(m.mode as MagicKind), starAt!)} (marked with a star)?`;
    return {
      title: variant(
        w,
        m.mode === 'triangle'
          ? ['Magic triangle', 'Three equal sides', 'Triangle of totals']
          : m.mode === 'star'
            ? ['Magic star', 'Five lines of 24', 'Star of totals']
            : m.mode === 'square4'
              ? ['Four by four', 'Every line 34', 'Magic square of 16']
              : ['The hidden total', 'Magic total', 'Find the total'],
      ),
      prompt: variant(w, [question, `${question} Every line has the same total.`, `${m.rules[1]} ${question}`]),
      display: { blocks: [{ type: 'list', title: 'Rules', items: m.rules }, { type: 'visual', visual: m.visual, size: 'lg' }] },
      interaction: m.interaction,
      answer: m.answer,
      hints: m.hints as [string, string, string],
      explanation: {
        answer: m.answerText,
        answerVisual: 'answerVisual' in m ? m.answerVisual : undefined,
        rule: m.rules.join(' '),
        steps: m.steps,
        alternatives: m.alternatives,
        skills: m.skills,
      },
      metrics: { rules: 2, steps: m.steps.length, choices: 4 },
      fingerprint: { structure: `magic|${m.structure}`, features: [`mode:${m.mode}`], detail: JSON.stringify(m.hidden) },
      hidden: m.hidden satisfies MagicHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as MagicHidden;
    if (h.mode === 'total3') {
      const all = squares3ByRows(h.given, 40);
      const totals = new Set(all.map((s) => s[0] + s[1] + s[2]));
      if (!all.length) return ['no square fits the shown cells'];
      if (totals.size !== 1) return [`the shown cells allow ${totals.size} totals`];
      if (p.answer.type !== 'number' || p.answer.value !== [...totals][0]) return ['the answer is not the total'];
      return [];
    }
    const fig = makeFigure(h.kind!, { offset: h.offset, total: h.total });
    const sols = arrangementsThatWork(fig.lines, fig.total, fig.values, h.given, 2);
    if (sols.length !== 1) return [`independent enumeration found ${sols.length} completions`];
    if (sols[0].some((v, i) => v !== h.solution![i])) return ['the independent completion differs'];
    if (p.answer.type === 'grid-entry' && p.answer.solution.some((s, i) => s !== String(sols[0][i]))) return ['the grid answer differs'];
    if (p.answer.type === 'number' && p.answer.value !== sols[0][h.star!]) return ['the number answer differs'];
    if (magicCompletions(fig, h.given, 2).length !== 1) return ['the engine sees more than one completion'];
    return [];
  },
};
