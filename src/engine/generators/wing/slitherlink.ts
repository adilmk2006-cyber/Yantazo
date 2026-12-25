/**
 * 12.2 — Slitherlink (Curiosity Wing, Grid Classics).
 *
 * A random region without holes is grown cell by cell; its outline is the
 * loop. Then numbers are taken away for as long as the board can still be
 * worked out with the techniques of its tier: tier 1 (5 × 5) counting only;
 * tier 2 (6 × 6) one number with its corners, and no loop closed too soon;
 * tier 3 (7 × 7) two numbers together; tier 4 (7 × 7) short what-ifs. A
 * board is only used if its tier's technique is really needed. The solver
 * takes certain steps only, so a board it finishes has one solution;
 * `verify()` counts the solutions again by colouring cells.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, LoopVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import type { LoopLevel, LoopSolution, SlitherSpec } from '../../grids/slither';
import { judgeLoop, outline, settleLoop, shapeOf } from '../../grids/slither';
import { countLoops } from '../../grids/slitherCheck';
import { loopWords, tellLoop } from '../../grids/slitherText';
import { range, reject } from '../../util';
import { variant, wording } from '../../wording';

interface Setting {
  size: number;
  level: LoopLevel;
  /** Stop taking numbers away at this many, once the tier's technique is needed. */
  enough: number;
}
const SETTINGS: Record<Difficulty, Setting> = {
  1: { size: 5, level: 1, enough: 14 },
  2: { size: 6, level: 2, enough: 19 },
  3: { size: 7, level: 3, enough: 24 },
  4: { size: 7, level: 4, enough: 20 },
};
/** What-ifs are short (see `LONGEST_TRY`), and there may only be a few of them. */
const MOST_TRIES = 4;

const THEMES = [
  { id: 'fence', intro: 'A farmer puts one closed fence round a field.', titles: ['Fence them in', 'One closed fence', 'Round the field'] },
  { id: 'railway', intro: 'A model railway runs in one closed circuit.', titles: ['Back to the station', 'One closed circuit', 'Round the track'] },
  { id: 'wall', intro: 'A town is surrounded by one closed wall.', titles: ['The town wall', 'One closed wall', 'No way in'] },
  { id: 'rope', intro: 'A rope lies on the squares as one closed loop.', titles: ['The rope trick', 'One closed loop', 'No loose ends'] },
];

interface SlitherHidden {
  level: LoopLevel;
  theme: string;
  [k: string]: unknown;
}

/** Grows a region with no holes and no two parts that touch only at a corner. */
function grow(rng: Rng, size: number, share: number): Set<number> | null {
  const n = size * size;
  const ins = new Set([rng.int(0, n - 1)]);
  const at = (r: number, c: number) => r >= 0 && c >= 0 && r < size && c < size && ins.has(r * size + c);
  while (ins.size < share * n) {
    const can: number[] = [];
    for (let i = 0; i < n; i++) {
      if (ins.has(i)) continue;
      const [r, c] = [Math.floor(i / size), i % size];
      const ring = [at(r - 1, c), at(r - 1, c + 1), at(r, c + 1), at(r + 1, c + 1), at(r + 1, c), at(r + 1, c - 1), at(r, c - 1), at(r - 1, c - 1)];
      // the inside may touch this cell in one stretch only, and that stretch has to include a side
      if (range(8).filter((k) => ring[k] !== ring[(k + 1) % 8]).length !== 2) continue;
      const near = [0, 2, 4, 6].filter((k) => ring[k]).length;
      if (!near) continue;
      // cells with one neighbour make arms, and arms make a winding loop
      can.push(...new Array<number>(near === 1 ? 5 : 1).fill(i));
    }
    if (!can.length) return null;
    ins.add(rng.pick(can));
  }
  return ins;
}

const followable = (x: LoopSolution) => x.steps.filter((y) => y.trial).length <= MOST_TRIES;

function draw(rng: Rng, set: Setting): { spec: SlitherSpec; solution: LoopSolution } {
  const { size, level } = set;
  const solve = (s: SlitherSpec): LoopSolution | null => {
    const x = settleLoop(s, level);
    return x && followable(x) ? x : null;
  };
  for (let t = 0; t < 30; t++) {
    const inside = grow(rng, size, 0.48 + 0.14 * rng.next());
    if (!inside) continue;
    const spec: SlitherSpec = { rows: size, cols: size, clues: outline(size, size, inside).clues };
    if (!solve(spec)) continue;
    let left = size * size;
    let exact = level === 1;
    const order = rng.shuffle(range(size * size));
    // tier 4: first take away what the quicker techniques allow, then go on with what-ifs
    if (level === 4 && settleLoop(spec, 3))
      for (const i of order) {
        if (left <= set.enough + 2) break;
        const was = spec.clues[i];
        spec.clues[i] = null;
        if (settleLoop(spec, 3)) left--;
        else spec.clues[i] = was;
      }
    for (const i of order) {
      if (left <= set.enough && exact) break;
      const was = spec.clues[i];
      if (was === null) continue;
      spec.clues[i] = null;
      if (solve(spec)) {
        left--;
        if (!exact) exact = !settleLoop(spec, (level - 1) as LoopLevel);
      } else spec.clues[i] = was;
    }
    if (!exact) continue;
    const solution = solve(spec);
    if (solution) return { spec, solution };
  }
  return reject('no board of this kind turned up');
}

export const wingSlitherlink: GeneratorDef = {
  id: 'wing.slitherlink',
  category: 'grids',
  version: 1,
  family: 'Slitherlink',
  description: 'Draw one closed loop along the grid lines; each number says how many of its sides the loop uses.',
  weight: 1,
  candidates: 1,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const { spec, solution } = draw(rng, SETTINGS[difficulty]);
    const { rows, cols, clues } = spec;
    const { steps, marks } = solution;
    const words = loopWords(spec);
    const loop = marks.map((m) => m === 'on');
    const lines = loop.filter(Boolean).length;
    const numbers = clues.filter((k) => k !== null).length;
    const g = shapeOf(rows, cols);
    const where = 'R2C3 is row 2, column 3.';
    const hard = steps.filter((x) => x.level > 1);
    const own = steps.filter((x) => x.level === difficulty);
    const first = steps.find((x) => x.kind === 'cell' && clues[x.at[0]]) ?? steps[0];
    const about = own[0];
    const spot =
      about.kind === 'two'
        ? `${words.name(about.at[0])} and ${words.name(about.at[1])}. Work out both numbers together`
        : about.kind === 'try'
          ? `${words.side(about.trial!.edge)}. Ask what would happen if it were ${about.trial!.as === 'on' ? 'part of the loop' : 'left out'}`
          : about.kind === 'around'
            ? `${words.name(about.at[0])}. Think about what may happen at its corners`
            : about.kind === 'early'
              ? `${words.side(about.off[0])}. Follow the lines on both ends of it`
              : `${words.name(first.at[0])}`;
    // a line to give away: one that turns up in the middle of the work
    const order = steps.flatMap((x) => x.on);
    const give = rng.pick(order.slice(Math.floor(order.length * 0.3), Math.max(1, Math.ceil(order.length * 0.7))));
    return {
      title: variant(w, theme.titles),
      prompt: `${theme.intro} ${variant(w, [
        'Draw it along the grid lines, so that every number has that many lines round it.',
        'Each number says how many of the four sides of its cell belong to the loop. Where does the loop run?',
        `Find the one loop that gives all ${numbers} numbers the right number of lines.`,
      ])}`,
      display: {
        blocks: [
          {
            type: 'list',
            title: 'Rules',
            items: [
              'Lines run along the sides of the cells, from dot to dot.',
              'A number says how many of the four sides of its cell are drawn. An empty cell can have any number of lines.',
              'All lines together make one closed loop. It never branches, crosses itself or stops.',
            ],
          },
        ],
      },
      interaction: { type: 'grid-edges', rows, cols, clues },
      answer: { type: 'grid-edges', edges: loop },
      hints: [
        [
          'Start at a 0: cross out all its sides, and see what that leaves for its neighbours. At every dot the loop passes either no lines or exactly two.',
          'Counting alone is not enough here. Look at a number together with its corners: no line may stop or branch there. And never close a small loop.',
          'Look at numbers that touch each other, along a side or at a corner. Two of them together often allow far less than each one alone.',
          'When nothing more is certain, pick a side next to the end of a line and ask “what if?”. Count on until something breaks.',
        ][difficulty - 1],
        `A good place to look is ${spot}. (${where})`,
        `There is a line ${words.place(give)}. (${where})`,
      ],
      explanation: {
        answer: `The loop has ${lines} lines and gives every number exactly its lines, as in the drawing.`,
        rule: `At every dot there are two lines or none, and each number counts the lines round it.${hard.length ? ' All lines belong to one loop, so a small loop may never be closed early.' : ''}`,
        steps: [`Rows are numbered from the top and columns from the left: ${where}`, ...tellLoop(spec, steps)],
        answerVisual: { kind: 'loop', rows, cols, clues, on: range(g.edges).filter((e) => loop[e]) } satisfies LoopVisual,
        alternatives: [],
        skills: ['spatial visualisation', 'constraint satisfaction', 'deduction'] as Skill[],
      },
      metrics: { rules: difficulty === 1 ? 2 : 3, steps: steps.length },
      fingerprint: {
        structure: `slither|${rows}x${cols}|n${Math.floor(numbers / 2) * 2}|z${Math.min(4, clues.filter((k) => k === 0).length)}|h${Math.min(5, own.length)}|${steps.some((x) => x.kind === 'early') ? 'early' : 'open'}`,
        features: [`size:${rows}x${cols}`, `theme:${theme.id}`, `level:${difficulty}`],
        detail: `${clues.map((k) => k ?? '.').join('')}`,
      },
      hidden: { level: SETTINGS[difficulty].level, theme: theme.id } satisfies SlitherHidden,
    };
  },
  verify(p: Puzzle) {
    const it = p.interaction;
    const a = p.answer;
    if (it.type !== 'grid-edges' || a.type !== 'grid-edges') return ['wrong interaction'];
    const problems: string[] = [];
    const spec: SlitherSpec = { rows: it.rows, cols: it.cols, clues: it.clues };
    if (
      !judgeLoop(
        spec,
        a.edges.map((x) => (x ? 'on' : 'off')),
      ).done
    )
      problems.push('the answer does not meet the rules');
    const n = countLoops(it.rows, it.cols, it.clues);
    if (n !== 1) problems.push(`the board has ${n} solutions`);
    const { level } = p.hidden as SlitherHidden;
    const x = settleLoop(spec, level);
    if (!x) problems.push('the steps do not finish the board');
    else {
      if (x.marks.some((m, e) => (m === 'on') !== a.edges[e])) problems.push('the steps end in another loop');
      if (!followable(x)) problems.push('too many what-ifs');
    }
    if (level !== p.difficulty) problems.push('wrong technique for the tier');
    if (level > 1 && settleLoop(spec, (level - 1) as LoopLevel)) problems.push('an easier technique is enough');
    const v = p.explanation.answerVisual;
    if (v?.kind !== 'loop' || a.edges.some((on, e) => on !== v.on.includes(e))) problems.push('the drawing shows another loop');
    return problems;
  },
};
