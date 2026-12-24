/**
 * 10.6 — Lights Out (Curiosity Wing, Curios & Mechanisms).
 *
 * A press switches a cell and its neighbours; every light has to go off. The
 * board is made by pressing random cells on a dark board, so it can always be
 * solved, and it is kept only when those presses are the fewest possible.
 * Tier 1: 3 × 3 and 3 × 4, straight neighbours, a single solution. Tier 2: X-shaped presses and
 * 4 × 4 boards with several solutions. Tier 3: up to 5 × 5. Tier 4: up to
 * 6 × 6, edges that wrap around, and lights with three states.
 *
 * Questions: play it, find the fewest presses, or find the cell that every
 * shortest solution presses. Answers come from elimination (`curios/lights.ts`);
 * `verify()` counts again with a search that uses no equations.
 */
import type { ChoiceSpec, GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Difficulty, Explanation, LightsVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import type { LightsSolution, LightsSpec } from '../../curios/lights';
import { lightCells, pressAll, pressList, reachOf, solveLights, weigh } from '../../curios/lights';
import { searchLights } from '../../curios/lightsCheck';
import { gridCellName } from '../../grids/entry';
import { listJoin, plural, range, reject } from '../../util';
import { variant, wording } from '../../wording';

type Question = 'play' | 'fewest' | 'always';
interface Setting {
  board: LightsSpec;
  /** Fewest presses, from and to. */
  presses: [number, number];
}
const set = (rows: number, cols: number, shape: 'plus' | 'x', from: number, to: number, more: { wrap?: boolean; states?: 2 | 3 } = {}): Setting => ({
  board: { rows, cols, shape, wrap: more.wrap ?? false, states: more.states ?? 2 },
  presses: [from, to],
});

const PLAY: Record<Difficulty, Setting[]> = {
  1: [set(3, 3, 'plus', 2, 4), set(3, 4, 'plus', 2, 3)],
  2: [set(4, 4, 'plus', 3, 5), set(4, 4, 'x', 3, 5), set(3, 3, 'x', 3, 5)],
  3: [set(4, 5, 'plus', 5, 7), set(4, 5, 'x', 5, 7), set(5, 5, 'plus', 5, 8), set(5, 5, 'x', 5, 7)],
  4: [
    set(6, 6, 'plus', 7, 10),
    set(6, 6, 'x', 7, 10),
    set(5, 5, 'plus', 5, 7, { wrap: true }),
    set(4, 4, 'plus', 5, 8, { wrap: true }),
    set(4, 4, 'x', 5, 8, { wrap: true }),
    set(3, 3, 'plus', 5, 8, { states: 3 }),
    set(3, 4, 'x', 5, 8, { states: 3 }),
    set(4, 4, 'plus', 5, 8, { states: 3 }),
  ],
};
/** Smaller boards for the questions, because nothing can be tried out. */
const ASK: Record<Difficulty, Setting[]> = {
  1: [set(3, 3, 'plus', 2, 3), set(3, 4, 'plus', 2, 3)],
  2: [set(4, 4, 'plus', 3, 3), set(3, 3, 'x', 3, 4), set(4, 4, 'x', 3, 4)],
  3: [set(4, 4, 'plus', 4, 5), set(4, 4, 'x', 4, 5), set(5, 5, 'plus', 4, 5), set(5, 5, 'x', 4, 5)],
  4: [
    set(4, 4, 'plus', 4, 5, { wrap: true }),
    set(4, 4, 'x', 4, 5, { wrap: true }),
    set(5, 5, 'x', 4, 5, { wrap: true }),
    set(3, 3, 'plus', 4, 6, { states: 3 }),
    set(3, 3, 'x', 3, 5, { states: 3 }),
    set(3, 4, 'plus', 4, 5, { states: 3 }),
  ],
};

const THEMES = [
  { id: 'greenhouse', intro: 'The lamps in a greenhouse share their wiring, and it is time for the plants to sleep.' },
  { id: 'theatre', intro: 'The show is over, but the lighting desk of the old theatre has crossed wires.' },
  { id: 'tower', intro: 'The windows of the clock tower should be dark by midnight, but every switch works several of them.' },
  { id: 'station', intro: 'A space station has to go dark to save power, and its lamps are linked.' },
];

interface LightsHidden {
  question: Question;
  board: LightsSpec;
  lights: number[];
  fewest: number;
  [k: string]: unknown;
}

function draw(rng: Rng, s: Setting, question: Question): { lights: number[]; sol: LightsSolution } {
  const { board } = s;
  const cells = range(board.rows * board.cols);
  for (let t = 0; t < 200; t++) {
    const want = rng.int(s.presses[0], s.presses[1]);
    const presses: number[] = [];
    // with three states, some cells need two presses
    for (const c of rng.shuffle(cells)) {
      if (presses.length >= want) break;
      presses.push(c);
      if (board.states === 3 && presses.length < want && rng.chance(0.4)) presses.push(c);
    }
    // lights as they stand if these presses are what turns them off
    const back = board.states === 2 ? presses : presses.flatMap((c) => [c, c]);
    const lights = pressAll(board, new Array<number>(cells.length).fill(0), back);
    if (lights.filter(Boolean).length < 3) continue;
    const sol = solveLights(board, lights);
    if (!sol || sol.fewest !== want) continue;
    // two presses that do not overlap are plain to see
    const x = sol.shortest[0];
    const used = cells.filter((c) => x[c]);
    const overlap = used.some((a) => used.some((b) => a < b && reachOf(board, a).some((i) => reachOf(board, b).includes(i))));
    if (!overlap) continue;
    if (question === 'always') {
      const always = cells.filter((c) => sol.shortest.every((y) => y[c]));
      // where a board has several solutions, the interesting ones have several shortest solutions
      if (!always.length || (sol.quiet.length && sol.shortest.length < 2)) continue;
    }
    return { lights, sol };
  }
  return reject('no board of this kind turned up');
}

/** "R1C2, R2C3 (twice) and R3C1". */
function pressText(x: readonly number[], cols: number): string {
  return listJoin(x.flatMap((n, i) => (n ? [`${gridCellName(i, cols)}${n === 2 ? ' (twice)' : ''}`] : [])));
}
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const stateWord = (n: number, three: boolean) => (n === 0 ? 'off' : three ? (n === 1 ? 'dim' : 'bright') : 'on');

function shapeRules(b: LightsSpec): string[] {
  const near = b.shape === 'plus' ? 'the cells directly above, below, left and right of it' : 'the cells that touch its corners (diagonally)';
  const out = [
    b.states === 2
      ? `Pressing a cell switches that cell and ${near}: lights that are on go off, and lights that are off come on.`
      : `Pressing a cell moves that cell and ${near} one step on: off turns to dim, dim to bright, and bright to off.`,
  ];
  if (b.wrap) out.push('The edges are joined: the left column is next to the right column, and the top row is next to the bottom row.');
  else out.push('At an edge the missing neighbours are simply left out.');
  out.push(b.states === 2 ? 'You may press any cell, in any order, as often as you like.' : 'You may press any cell, in any order, as often as you like. Two presses of the same cell count as two.');
  return out;
}

function methodHint(b: LightsSpec): string {
  if (b.states === 3)
    return 'The order of presses never matters, and three presses of one cell cancel out. So each cell is pressed not at all, once or twice: a bright light needs one step in all, a dim one needs two.';
  if (b.wrap)
    return 'The order never matters, and pressing a cell twice cancels out. A light that is on needs an odd number of presses within its own shape, and a light that is off needs an even number.';
  if (b.shape === 'x')
    return 'The order never matters, and pressing a cell twice cancels out. An X-shaped press stays on one colour of a chessboard, so you can solve the two colours one after the other, starting in the corners.';
  return 'The order never matters, and pressing a cell twice cancels out. Decide the top row first: after that, a light still on in it can only be reached by the cell directly below, and so on down the board.';
}

/** Each press of a shortest solution with what is left on. */
function pressSteps(b: LightsSpec, lights: number[], x: readonly number[]): string[] {
  let now = lights;
  return pressList(x).map((c) => {
    now = pressAll(b, now, [c]);
    const left = now.flatMap((v, i) => (v ? [`${gridCellName(i, b.cols)}${b.states === 3 ? ` (${stateWord(v, true)})` : ''}`] : []));
    return `Press ${gridCellName(c, b.cols)}. ${left.length === 0 ? 'Every light is off.' : left.length <= 8 ? `Still on: ${listJoin(left)}.` : `${left.length} lights are still on.`}`;
  });
}

/** Why nothing shorter works: the complete list of solutions, by length. */
function whyFewest(b: LightsSpec, sol: LightsSolution): string {
  if (!sol.quiet.length)
    return `On a board of this kind every pattern of lights has exactly one solution (apart from presses that cancel out). So these ${plural(sol.fewest, 'press', 'presses')} are the only way, and also the fewest.`;
  const tally = new Map<number, number>();
  for (const x of sol.all) tally.set(weigh(x), (tally.get(weigh(x)) ?? 0) + 1);
  const rows = [...tally].map(([w, n]) => `${n} with ${w}`);
  const shown = rows.length > 5 ? [...rows.slice(0, 4), `${sol.all.length - [...tally.values()].slice(0, 4).reduce((a, n) => a + n, 0)} with more`] : rows;
  return `Some sets of presses change nothing at all, for example ${pressText(sol.quiet[0], b.cols)}. Adding them to a solution gives other solutions: ${sol.all.length} in all, namely ${listJoin(shown)} presses. So ${sol.fewest} is the fewest.`;
}

export const wingLights: GeneratorDef = {
  id: 'wing.lights',
  category: 'curios',
  version: 1,
  family: 'Lights Out',
  description: 'Each press switches a cell and its neighbours. Turn every light off, or work out the fewest presses.',
  weight: 1,
  candidates: 2,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const question: Question = rng.pick(['play', 'play', 'fewest', 'always']);
    const setting = rng.pick((question === 'play' ? PLAY : ASK)[difficulty]);
    const b = setting.board;
    const { lights, sol } = draw(rng, setting, question);
    const three = b.states === 3;
    const name = (i: number) => gridCellName(i, b.cols);
    const example = sol.shortest[0];
    const always = range(lights.length).filter((c) => sol.shortest.every((x) => x[c]));
    const n = lights.filter(Boolean).length;
    const board = (more: Partial<LightsVisual> = {}): LightsVisual => ({ kind: 'lights', rows: b.rows, cols: b.cols, cells: lightCells(b, lights), ...more });
    const title = variant(w, ['Lights out', 'Good night', 'Crossed switches', 'All dark']);
    const size = `${b.rows} × ${b.cols}`;
    const rules = { type: 'list' as const, title: 'Rules', items: shapeRules(b) };
    const skills = ['deduction', 'constraint satisfaction', 'spatial visualisation'] as Skill[];
    const where = 'R2C3 is row 2, column 3.';
    const solved = board({ presses: example.slice() });
    const steps = [`Rows are numbered from the top and columns from the left: ${where}`, ...pressSteps(b, lights, example), whyFewest(b, sol)];
    const fingerprint = {
      structure: `lights|${question}|${b.rows}x${b.cols}|${b.shape}${b.wrap ? '|wrap' : ''}${three ? '|three' : ''}|f${sol.fewest}`,
      features: [`size:${b.rows}x${b.cols}`, `shape:${b.shape}`, `theme:${theme.id}`, `question:${question}`],
      detail: `${b.wrap ? 'w' : ''}${b.states}|${lights.join('')}`,
    };
    const hidden: LightsHidden = { question, board: b, lights, fewest: sol.fewest };
    const common = { title, fingerprint, hidden, metrics: { rules: 1 + (b.wrap ? 1 : 0) + (three ? 1 : 0) + (b.shape === 'x' ? 1 : 0), steps: sol.fewest } };
    const several = sol.shortest.length > 1 ? ` There ${sol.shortest.length === 2 ? 'are two' : `are ${sol.shortest.length}`} shortest solutions; this is one of them.` : '';
    const rule = `Only how often each cell is pressed matters, never the order, and ${three ? 'three presses' : 'two presses'} of the same cell cancel out.`;
    const explain = (answer: string, alternatives: Explanation['alternatives'], more: string[] = []): Explanation => ({
      answer,
      rule,
      steps: [...steps, ...more],
      answerVisual: solved,
      alternatives,
      skills,
    });
    /** A press worth knowing about: one that every shortest solution makes, if there is one. */
    const sure = always.length ? rng.pick(always) : null;

    if (question === 'play') {
      const task = variant(w, [
        `Turn off all the lights on this ${size} board.`,
        `The ${size} board shows which lights are on. Press cells until every light is off.`,
        `Find presses that leave the whole ${size} board dark.`,
      ]);
      const some = sure ?? example.findIndex(Boolean);
      return {
        ...common,
        prompt: `${theme.intro} ${task} Any number of presses is right; the result also tells you the fewest possible.`,
        display: { blocks: [rules] },
        interaction: { type: 'grid-press', rows: b.rows, cols: b.cols, shape: b.shape, wrap: b.wrap, states: b.states, lights },
        answer: { type: 'grid-press', fewest: sol.fewest, example: pressList(example) },
        hints: [
          methodHint(b),
          `It can be done in ${plural(sol.fewest, 'press', 'presses')}.`,
          `${sure === null ? 'One of the shortest solutions' : sol.shortest.length > 1 ? 'Every shortest solution' : 'The shortest solution'} presses ${name(some)}${example[some] === 2 && sol.shortest.every((x) => x[some] === 2) ? ' twice' : ''}. (${where})`,
        ],
        explanation: explain(`${plural(sol.fewest, 'press is', 'presses are')} enough: ${pressText(example, b.cols)}.`, [], several ? [several.trim()] : []),
      };
    }

    if (question === 'fewest') {
      const m = sol.fewest;
      const longer = sol.all.map(weigh).find((x) => x > m && x <= m + 4);
      const options = new Map<number, string>();
      const lower = `${m === 2 ? 'No single press' : `No set of ${m - 1} presses`} works. Every set that turns all the lights off has at least ${m}.`;
      options.set(m - 1, lower);
      if (longer) options.set(longer, `There is a solution with ${longer} presses, but a shorter one exists.`);
      if (n !== m && !options.has(n)) options.set(n, `${n} is the number of lights that are ${three ? 'not off' : 'on'}. One press can turn off several lights, and it can also turn some on.`);
      for (const v of [m + 1, m + 2, m + 3]) if (options.size < 3 && !options.has(v)) options.set(v, `${v} is more than you need: ${pressText(example, b.cols)} already turn every light off.`);
      const built = buildChoices(
        { key: String(m), text: String(m) },
        [...options].slice(0, 3).map(([v, reason]) => ({ key: String(v), text: String(v), reason })),
        rng,
      );
      const task = variant(w, [
        `What is the fewest number of presses that turns off every light on this ${size} board?`,
        `Every light on this ${size} board has to go off. How many presses are needed at least?`,
        `How few presses can turn this whole ${size} board dark?`,
      ]);
      return {
        ...common,
        prompt: `${theme.intro} ${task}`,
        display: { blocks: [{ type: 'visual', visual: board(), size: 'lg' }, rules] },
        interaction: { type: 'number', placeholder: 'Fewest presses', fallback: built.choices },
        answer: { type: 'number', value: m, fallbackCorrect: built.correctId },
        hints: [
          methodHint(b),
          sol.quiet.length
            ? 'Several different sets of cells turn everything off, and they do not all need the same number of presses. Do not stop at the first one you find.'
            : 'Apart from presses that cancel out, only one set of cells turns everything off. Once you have found it, count its presses.',
          // in words, because a digit could be the answer
          `${sure === null ? 'One of the shortest solutions' : sol.shortest.length > 1 ? 'Every shortest solution' : 'The shortest solution'} presses the ${ORDINAL[(sure ?? example.findIndex(Boolean)) % b.cols]} cell of the ${ORDINAL[Math.floor((sure ?? example.findIndex(Boolean)) / b.cols)]} row.`,
        ],
        explanation: explain(`${plural(m, 'press', 'presses')}: ${pressText(example, b.cols)}.`, built.alternatives, several ? [several.trim()] : []),
      };
    }

    // always: one option that every shortest solution presses, three that at least one of them leaves alone
    if (sure === null) return reject('no cell is in every shortest solution');
    const partly = range(lights.length).filter((c) => !always.includes(c) && sol.shortest.some((x) => x[c]));
    const never = range(lights.length).filter((c) => !sol.shortest.some((x) => x[c]));
    const tempting = [...rng.shuffle(partly), ...rng.shuffle(never.filter((c) => lights[c])), ...rng.shuffle(never.filter((c) => !lights[c]))].slice(0, 3);
    if (tempting.length < 3) return reject('too few other cells');
    const option = (c: number) => ({ key: `c${c}`, text: `${name(c)} (row ${Math.floor(c / b.cols) + 1}, column ${(c % b.cols) + 1})` });
    const wrong = tempting.map((c): ChoiceSpec => {
      const without = sol.shortest.find((x) => !x[c])!;
      return {
        ...option(c),
        reason: partly.includes(c)
          ? `Some shortest solutions press it, but this one does not: ${pressText(without, b.cols)}.`
          : `${sol.shortest.length > 1 ? 'No shortest solution presses it' : 'The shortest solution does not press it'}: ${pressText(without, b.cols)} ${weigh(without) === 1 ? 'is' : 'are'} enough.`,
      };
    });
    const built = buildChoices(option(sure), wrong, rng);
    const cellOf = (text: string) => range(lights.length).find((c) => option(c).text === text)!;
    const tags = built.choices.map((c, i) => ({ cell: cellOf(c.text!), text: c.label ?? String.fromCharCode(65 + i) }));
    const task = variant(w, [
      `Turn off every light on this ${size} board with as few presses as possible. Which of the marked cells is pressed in every shortest solution?`,
      `Look for the shortest ways to make this ${size} board dark. Which of the marked cells do they all press?`,
      `One of the marked cells is needed in every solution of this ${size} board that uses the fewest presses. Which one?`,
    ]);
    return {
      ...common,
      prompt: `${theme.intro} ${task}`,
      display: { blocks: [{ type: 'visual', visual: board({ tags }), size: 'lg' }, rules] },
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        methodHint(b),
        `A shortest solution takes ${plural(sol.fewest, 'press', 'presses')}.`,
        `${sol.shortest.length > 1 ? `There are ${sol.shortest.length} shortest solutions, so find more than one` : 'There is only one shortest solution'}. ${partly.includes(tempting[0]) ? 'At least one of them' : sol.shortest.length > 1 ? 'None of them' : 'It'} ${partly.includes(tempting[0]) ? 'does not press' : sol.shortest.length > 1 ? 'presses' : 'does not press'} ${name(tempting[0])}. (${where})`,
      ],
      explanation: explain(`${built.correctLabel}: ${name(sure)}.`, built.alternatives, [
        sol.shortest.length > 1
          ? `The ${sol.shortest.length > 6 ? `${sol.shortest.length} shortest solutions include` : 'shortest solutions are'}: ${sol.shortest
              .slice(0, 6)
              .map((x) => pressText(x, b.cols))
              .join('; ')}. All ${sol.shortest.length} press ${name(sure)}.`
          : `There is only one shortest solution, and it presses ${name(sure)}.`,
      ]),
    };
  },
  verify(p: Puzzle) {
    const { question, board: b, lights, fewest } = p.hidden as LightsHidden;
    const problems: string[] = [];
    const c = searchLights(b.rows, b.cols, b.shape === 'x', b.wrap, b.states, lights);
    if (!c.solutions) return ['the board cannot be solved'];
    if (c.fewest !== fewest) problems.push(`the fewest is ${c.fewest}, not ${fewest}`);
    const v = p.explanation.answerVisual;
    if (v?.kind !== 'lights' || !v.presses || weigh(v.presses) !== fewest || pressAll(b, lights, pressList(v.presses)).some(Boolean)) problems.push('the drawn presses do not solve the board');
    const it = p.interaction;
    const a = p.answer;
    if (question === 'play') {
      if (it.type !== 'grid-press' || a.type !== 'grid-press') return ['wrong interaction'];
      if (a.fewest !== c.fewest || a.example.length !== c.fewest || pressAll(b, lights, a.example).some(Boolean)) problems.push('the example does not solve the board in the fewest presses');
    } else if (question === 'fewest') {
      if (a.type !== 'number' || a.value !== c.fewest) problems.push('wrong number');
    } else {
      if (it.type !== 'choice' || a.type !== 'choice') return ['wrong interaction'];
      const inAll = it.choices.filter((x) => {
        const [, r, k] = /^R(\d+)C(\d+)/.exec(x.text!)!;
        return c.used[(Number(r) - 1) * b.cols + Number(k) - 1] === c.shortest;
      });
      if (inAll.length !== 1 || inAll[0].id !== a.correct) problems.push('not exactly one option is in every shortest solution');
    }
    return problems;
  },
};
