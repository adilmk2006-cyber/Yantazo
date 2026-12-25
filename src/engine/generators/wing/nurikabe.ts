/**
 * 12.2 — Nurikabe (Curiosity Wing, Grid Classics).
 *
 * A board is drawn at random (islands in connected water without 2 × 2
 * pools, one number per island) and then improved in small changes, a number
 * moved within its island or one cell added or taken away, keeping a change
 * when the certain steps of the tier get at least as far as before. Tier 1
 * (5 × 5) needs one place at a time; tier 2 (6 × 6) the whole board: cells no
 * number can reach, and cells that hold the water together; tier 3 (6 × 6)
 * all ways to finish one island; tier 4 (7 × 6) short what-ifs. The solver
 * takes certain steps only, so a board it finishes has one solution;
 * `verify()` counts the solutions again by placing whole islands.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, MarkedVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import type { IslandLevel, IslandSolution, IslandSpec } from '../../grids/islands';
import { groups, judgeIslands, neighbours, openAfter, settleIslands, squares } from '../../grids/islands';
import { countIslands } from '../../grids/islandsCheck';
import { islandWords, tellIslands } from '../../grids/islandsText';
import { range, reject } from '../../util';
import { variant, wording } from '../../wording';

interface Setting {
  rows: number;
  cols: number;
  level: IslandLevel;
  /** Largest island. */
  max: number;
  /** At most this many islands of one cell, which settle themselves. */
  ones: number;
}
const SETTINGS: Record<Difficulty, Setting> = {
  1: { rows: 5, cols: 5, level: 1, max: 5, ones: 2 },
  2: { rows: 6, cols: 6, level: 2, max: 5, ones: 2 },
  3: { rows: 6, cols: 6, level: 3, max: 6, ones: 2 },
  4: { rows: 7, cols: 6, level: 4, max: 6, ones: 2 },
};
/** What-ifs are short (see `LONGEST_GUESS`), and there may only be a few of them. */
const MOST_TRIES = 4;

const THEMES = [
  {
    id: 'lake',
    shade: 'water',
    isle: 'island',
    intro: 'A lake is full of small islands, and a boat can reach every bit of water.',
    titles: ['Islands in the lake', 'One lake, many islands', 'Map of the lake'],
  },
  {
    id: 'garden',
    shade: 'path',
    isle: 'bed',
    intro: 'A garden is laid out in flower beds, with one winding path between them.',
    titles: ['The garden path', 'Beds and borders', 'Plan of the garden'],
  },
  {
    id: 'town',
    shade: 'street',
    isle: 'block',
    intro: 'An old town is made of blocks of houses, with one maze of narrow streets between them.',
    titles: ['Narrow streets', 'Blocks of houses', 'Plan of the old town'],
  },
];

interface NurikabeHidden {
  level: IslandLevel;
  theme: string;
  [k: string]: unknown;
}

interface Drawing {
  land: Set<number>;
  isles: number[][];
  clues: (number | null)[];
}

/** The islands of a set of cells, or null when the rest is not one connected part without pools. */
function islesOf(land: ReadonlySet<number>, set: Setting): number[][] | null {
  const near = neighbours(set.rows, set.cols);
  if (squares(set.rows, set.cols).some((q) => q.every((i) => !land.has(i)))) return null;
  if (groups(near, (i) => !land.has(i)).list.length !== 1) return null;
  const isles = groups(near, (i) => land.has(i)).list;
  return isles.length > 1 && isles.every((g) => g.length <= set.max) ? isles : null;
}

/** Takes cells out of the pools until none is left. */
function drain(rng: Rng, set: Setting): Set<number> | null {
  const { rows, cols, max } = set;
  const near = neighbours(rows, cols);
  const land = new Set<number>();
  for (let t = 0; t < 400; t++) {
    const pools = squares(rows, cols).filter((q) => q.every((i) => !land.has(i)));
    if (!pools.length) return land;
    const x = rng.pick(rng.pick(pools));
    land.add(x);
    const isles = groups(near, (i) => land.has(i));
    if (groups(near, (i) => !land.has(i)).list.length !== 1 || isles.list[isles.of[x]].length > max) land.delete(x);
  }
  return null;
}

const followable = (x: IslandSolution) => x.steps.filter((y) => y.trial).length <= MOST_TRIES;

function draw(rng: Rng, set: Setting): { spec: IslandSpec; solution: IslandSolution } {
  const { rows, cols, level } = set;
  const spec = (d: Drawing): IslandSpec => ({ rows, cols, clues: d.clues });
  /** Puts a number on every island, where it was before if there was one. */
  const number = (land: Set<number>, old: ReadonlySet<number>): Drawing | null => {
    const isles = islesOf(land, set);
    if (!isles) return null;
    const clues = new Array<number | null>(rows * cols).fill(null);
    for (const g of isles) {
      const keep = g.filter((i) => old.has(i));
      clues[rng.pick(keep.length ? keep : g)] = g.length;
    }
    return { land, isles, clues };
  };
  // How far a board is from being usable: cells left open (with what-ifs, a few have to be), too little use for the
  // technique of the tier, and islands of one cell beyond the limit.
  const near = level === 4 ? 10 : 0;
  const distance = (d: Drawing) => {
    const { open, needed } = openAfter(spec(d), Math.min(3, level) as 1 | 2 | 3);
    const easy = level === 4 ? !open : level > 1 && !needed;
    return (easy ? near + 4 : open) + 3 * Math.max(0, d.isles.filter((g) => g.length === 1).length - set.ones);
  };
  for (let t = 0; t < 24; t++) {
    const land = drain(rng, set);
    let now = land && number(land, new Set());
    if (!now) continue;
    let far = distance(now);
    let tried: Drawing | null = null;
    for (let k = 0; k < (level === 4 ? 80 : 160); k++) {
      if (far <= near && now !== tried) {
        tried = now;
        const solution = settleIslands(spec(now), level);
        if (solution && followable(solution) && solution.steps.some((x) => x.level === level)) return { spec: spec(now), solution };
      }
      const old = new Set(now.clues.flatMap((c, i) => (c === null ? [] : [i])));
      const next = new Set(now.land);
      if (rng.chance(0.5)) rng.pick(now.isles).forEach((i) => old.delete(i));
      else {
        const x = rng.int(0, rows * cols - 1);
        if (!next.delete(x)) next.add(x);
      }
      const other = number(next, old);
      if (!other) continue;
      const d = distance(other);
      if (d <= far) [now, far] = [other, d];
    }
  }
  return reject('no board of this kind turned up');
}

export const wingNurikabe: GeneratorDef = {
  id: 'wing.nurikabe',
  category: 'grids',
  version: 1,
  family: 'Nurikabe',
  description: 'Shade the cells between the numbered islands so that the shaded part hangs together and never fills a 2 × 2 square.',
  weight: 1,
  candidates: 1,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const T = variant(w, THEMES);
    const { spec, solution } = draw(rng, SETTINGS[difficulty]);
    const { rows, cols, clues } = spec;
    const { steps, sea } = solution;
    const words = islandWords(spec, T);
    const shaded = sea.filter(Boolean).length;
    const numbers = clues.filter((k) => k !== null).length;
    const ones = clues.filter((k) => k === 1).length;
    const an = /^[aeiou]/.test(T.isle) ? 'an' : 'a';
    const where = 'R2C3 is row 2, column 3.';
    const own = steps.filter((x) => x.level === difficulty);
    const about = own.find((x) => x.kind !== 'rest') ?? own[0];
    const c = about.at[0];
    const spot = {
      full: () => `${words.number(c)}. Is anything missing there`,
      between: () => `the cells between ${words.number(c)} and ${words.number(about.at[1])}. What would happen if one of them belonged to ${an} ${T.isle}`,
      square: () => `the cells round ${words.name(c)}. Is there a 2 × 2 square that is nearly full`,
      grow: () => `${clues[c] === null ? words.name(c) : words.number(c)}. Which ways can it still grow`,
      exit: () => `${words.name(c)}. How does the ${T.shade} there join the rest`,
      far: () => `the part of the board around ${words.name(about.sea[0])}. Which numbers can get there`,
      split: () => `the ${T.shade} around ${words.name(about.sea[0])}. What holds it together`,
      shapes: () => `${words.number(c)}. In which ways can its ${T.isle} still be completed`,
      try: () => `${words.name(about.trial!.cell)}. What would happen if it ${about.trial!.as === 'sea' ? `were part of the ${T.shade}` : `belonged to ${an} ${T.isle}`}`,
      rest: () => `${words.name([...about.sea, ...about.land][0])}. What is left to find`,
    }[about.kind]();
    // a cell to give away: one that turns up in the middle of the work
    const order = steps.flatMap((x) => [...x.sea.map((i) => [i, 1]), ...x.land.map((i) => [i, 0])]);
    const [give, wet] = rng.pick(order.slice(Math.floor(order.length * 0.3), Math.ceil(order.length * 0.7)));
    return {
      title: variant(w, T.titles),
      prompt: `${T.intro} ${variant(w, [
        `Each number stands on ${an === 'an' ? 'an' : 'a'} ${T.isle} of that many cells. Shade the ${T.shade}.`,
        `The numbers say how many cells each ${T.isle} has. Which cells are ${T.shade}?`,
        `Shade every cell of the ${T.shade}, so that all ${numbers} numbers get ${T.isle}s of the right size.`,
      ])}`,
      display: {
        blocks: [
          {
            type: 'list',
            title: 'Rules',
            items: [
              `Every number belongs to its own ${T.isle}, which has exactly that many cells, joined by their sides. Every ${T.isle} has one number.`,
              `Two ${T.isle}s never share a side. They may touch at a corner.`,
              `All cells of the ${T.shade} are joined by their sides into one part.`,
              `No 2 × 2 square is all ${T.shade}.`,
            ],
          },
        ],
      },
      interaction: { type: 'grid-shade', rows, cols, rowClues: [], colClues: [], cellNoun: T.shade, board: { kind: 'islands', clues, isle: T.isle } },
      answer: { type: 'grid-shade', solution: sea },
      hints: [
        [
          `Start with the cells between two numbers and round finished ${T.isle}s: they are ${T.shade}. Then look for 2 × 2 squares that are nearly full, and for parts with only one way on.`,
          `Look at the whole board: some cells are too far from every number, and some cells are needed to keep the ${T.shade} in one part.`,
          `Take one number and go through every way to complete its ${T.isle}. What do all of them have in common?`,
          `When nothing more is certain, pick a cell next to what you know and ask “what if?”. Go on until a rule breaks.`,
        ][difficulty - 1],
        `A good place to look is ${spot}? (${where})`,
        `${wet ? words.isSea([give]) : words.isLand([give])}. (${where})`,
      ],
      explanation: {
        answer: `${shaded} cells are ${T.shade}, as in the drawing, and leave the ${numbers} ${T.isle}s exactly the right size.`,
        rule: `The numbers fix the size of every ${T.isle}, the ${T.shade} stays in one part, and no 2 × 2 square is all ${T.shade}.`,
        steps: [
          `Rows are numbered from the top and columns from the left: ${where} The numbers add up to ${rows * cols - shaded}, so ${shaded} of the ${rows * cols} cells are ${T.shade}.`,
          ...tellIslands(spec, steps, T),
        ],
        answerVisual: { kind: 'marked', rows, cols, mark: 'shade', clues, on: range(rows * cols).filter((i) => sea[i]) } satisfies MarkedVisual,
        alternatives: [],
        skills: ['spatial visualisation', 'constraint satisfaction', 'deduction'] as Skill[],
      },
      metrics: { rules: 4, steps: steps.length },
      fingerprint: {
        structure: `nuri|${rows}x${cols}|n${numbers}|one${ones}|h${Math.min(4, own.length)}`,
        features: [`size:${rows}x${cols}`, `theme:${T.id}`, `level:${difficulty}`],
        detail: clues.map((k) => k ?? '.').join(''),
      },
      hidden: { level: SETTINGS[difficulty].level, theme: T.id } satisfies NurikabeHidden,
    };
  },
  verify(p: Puzzle) {
    const it = p.interaction;
    const a = p.answer;
    if (it.type !== 'grid-shade' || it.board?.kind !== 'islands' || a.type !== 'grid-shade') return ['wrong interaction'];
    const problems: string[] = [];
    const spec: IslandSpec = { rows: it.rows, cols: it.cols, clues: it.board.clues };
    if (
      !judgeIslands(
        spec,
        a.solution.map((x) => (x ? 'on' : 'off')),
      ).done
    )
      problems.push('the answer does not meet the rules');
    const n = countIslands(it.rows, it.cols, spec.clues);
    if (n !== 1) problems.push(`the board has ${n} solutions`);
    const { level } = p.hidden as NurikabeHidden;
    const x = settleIslands(spec, level);
    if (!x) problems.push('the steps do not finish the board');
    else {
      if (x.sea.some((m, i) => m !== a.solution[i])) problems.push('the steps end in another board');
      if (!followable(x)) problems.push('too many what-ifs');
    }
    if (level !== p.difficulty) problems.push('wrong technique for the tier');
    if (level > 1 && settleIslands(spec, (level - 1) as IslandLevel)) problems.push('an easier technique is enough');
    const v = p.explanation.answerVisual;
    if (v?.kind !== 'marked' || a.solution.some((on, i) => on !== v.on.includes(i))) problems.push('the drawing shows another board');
    return problems;
  },
};
