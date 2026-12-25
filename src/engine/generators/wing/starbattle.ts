/**
 * 12.2 — Star Battle (Curiosity Wing, Grid Classics).
 *
 * Stars are put on the board first, one per row and column and none touching;
 * regions grow from them at random. Then the borders are improved in small
 * changes, one cell given to the region next door, keeping a change when it
 * brings the board no further away from what the tier wants. A board is used
 * when the certain steps of its tier settle it and an easier technique does not:
 * tier 1 (5 × 5) one place left; tier 2 (6 × 6) what all places of a region,
 * row or column have in common; tier 3 (7 × 7) two regions in two rows or
 * columns; tier 4 (8 × 8) three in three, or short what-ifs. The solver takes certain
 * steps only, so a board it finishes has one solution; `verify()` counts the
 * solutions again by trying every placement.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, MarkedVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import type { StarLevel, StarMark, StarSolution, StarSpec } from '../../grids/stars';
import { followStars, judgeStars, settleStars } from '../../grids/stars';
import { countStars } from '../../grids/starsCheck';
import { areaLetter, ruleOut, starWords, tellStars } from '../../grids/starsText';
import { capitalize, range, reject, unique } from '../../util';
import { variant, wording } from '../../wording';

const SIZE: Record<Difficulty, number> = { 1: 5, 2: 6, 3: 7, 4: 8 };
/** What-ifs are short (see `LONGEST_RUN`), and there may only be a few of them. */
const MOST_TRIES = 4;

const THEMES = [
  { id: 'sky', star: 'star', area: 'sector', areas: 'sectors', intro: 'An old star map is divided into sectors.', titles: ['Star map', 'Room for every star', 'A star for every sector'] },
  {
    id: 'lights',
    star: 'lantern',
    area: 'district',
    areas: 'districts',
    intro: 'For the winter festival, a town of small squares hangs up lanterns.',
    titles: ['Festival lanterns', 'A lantern for every district', 'Lights over the town'],
  },
  {
    id: 'quilt',
    star: 'star',
    area: 'patch',
    areas: 'patches',
    intro: 'A quilt is sewn together from patches and gets embroidered stars.',
    titles: ['The star quilt', 'Stars and patches', 'One star per patch'],
  },
];

interface StarHidden {
  level: StarLevel;
  theme: string;
  [k: string]: unknown;
}

const nextTo = (n: number, i: number) => [i >= n ? i - n : -1, i % n < n - 1 ? i + 1 : -1, i < n * (n - 1) ? i + n : -1, i % n > 0 ? i - 1 : -1].filter((k) => k >= 0);

/** Columns of the stars, row by row. */
function scatter(rng: Rng, n: number): number[] {
  const cols: number[] = [];
  const go = (): boolean => {
    if (cols.length === n) return true;
    for (const c of rng.shuffle(range(n))) {
      if (cols.includes(c) || (cols.length && Math.abs(cols[cols.length - 1] - c) < 2)) continue;
      cols.push(c);
      if (go()) return true;
      cols.pop();
    }
    return false;
  };
  go();
  return cols;
}

/** Regions around the stars; some grow faster than others. */
function grow(rng: Rng, n: number, stars: readonly number[]): number[] {
  const of = new Array<number>(n * n).fill(-1);
  stars.forEach((i, k) => (of[i] = k));
  const pace = stars.map(() => rng.pick([1, 2, 4, 8]));
  for (let left = n * n - n; left > 0; ) {
    const edge = range(n * n).flatMap((i) => (of[i] < 0 ? nextTo(n, i).flatMap((k) => (of[k] < 0 ? [] : new Array<[number, number]>(pace[of[k]]).fill([i, of[k]]))) : []));
    const [i, k] = rng.pick(edge);
    of[i] = k;
    left--;
  }
  return of;
}

function whole(n: number, of: readonly number[], region: number): boolean {
  const mine = range(n * n).filter((i) => of[i] === region);
  const seen = new Set([mine[0]]);
  for (const i of seen) for (const k of nextTo(n, i)) if (of[k] === region) seen.add(k);
  return seen.size === mine.length;
}

/** Regions numbered in the order they appear. */
function named(of: readonly number[]): number[] {
  const order = unique(of);
  return of.map((k) => order.indexOf(k));
}

const followable = (x: StarSolution) => x.steps.filter((y) => y.trial).length <= MOST_TRIES;

/**
 * How far a board is from what the tier wants: 100 and more while something is
 * undecided, 10 to 90 when easier techniques settle it, 0 when it is right.
 * The hardest steps are only tried on boards that have one solution at all.
 */
function distance(spec: StarSpec, level: StarLevel): number {
  const solved = (x: ReturnType<typeof followStars>) => x.stars.length === spec.size;
  const easier = level > 1 ? followStars(spec, (level - 1) as StarLevel) : null;
  if (easier && solved(easier)) {
    // the more it needs of the next easier techniques, the closer it is
    const count = (k: number) => easier.steps.filter((x) => x.level === k).length;
    return 90 - Math.min(80, 3 * count(level - 1) + (level > 2 ? count(level - 2) : 0));
  }
  if (easier && countStars(spec) !== 1) return 101 + easier.open;
  const x = followStars(spec, level);
  if (!solved(x)) return 100 + x.open;
  return followable(x) ? 0 : 5;
}

function draw(rng: Rng, n: number, level: StarLevel): { spec: StarSpec; solution: StarSolution } {
  for (let start = 0; start < 16; start++) {
    const stars = scatter(rng, n).map((c, r) => r * n + c);
    let of = grow(rng, n, stars);
    let now = distance({ size: n, regions: of }, level);
    for (let t = 0; t < 1000 && now; t++) {
      const i = rng.int(0, n * n - 1);
      if (stars.includes(i)) continue;
      const to = rng.pick(nextTo(n, i));
      if (of[to] === of[i]) continue;
      const next = of.slice();
      next[i] = of[to];
      if (!whole(n, next, of[i])) continue;
      const then = distance({ size: n, regions: next }, level);
      if (then <= now) [of, now] = [next, then];
    }
    const spec = { size: n, regions: named(of) };
    // the order of the letters decides which step comes first, so look once more
    if (now || distance(spec, level)) continue;
    return { spec, solution: settleStars(spec, level)! };
  }
  return reject('no board of this kind turned up');
}

export const wingStarBattle: GeneratorDef = {
  id: 'wing.starbattle',
  category: 'grids',
  version: 1,
  family: 'Star Battle',
  description: 'Put one star into every row, column and region, with no two stars touching.',
  weight: 1,
  candidates: 1,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const T = variant(w, THEMES);
    const n = SIZE[difficulty];
    const { spec, solution } = draw(rng, n, difficulty);
    const { steps, stars } = solution;
    const words = starWords(spec, T);
    const where = 'R2C3 is row 2, column 3.';
    const own = steps.filter((x) => x.level === difficulty);
    const about = own[0];
    const spot = {
      star: () => `${words.unit(about.of[0])}. How many places are there for its ${T.star}`,
      within: () => `${words.unit(about.of[0])}, once the first ${T.star}s are in. What do all its places have in common`,
      common: () => `${words.unit(about.of[0])}, once the first ${T.star}s are in. Which cell outside gets in the way of every place left there`,
      sets: () => `${words.units(about.of)} together. Which ${words.nouns(about.take![0])} do they take up`,
      try: () => `${words.spot(about.trial!.cell)}. What would happen if there were a ${T.star}`,
    }[about.kind]();
    // the row or column of one star, for a region that has more than one cell there
    const sizes = range(n).map((k) => spec.regions.filter((r) => r === k).length);
    const lines = stars.flatMap((i) => {
      const area = spec.regions[i];
      const of = range(n * n).filter((k) => spec.regions[k] === area);
      return [
        { area, line: `row ${Math.floor(i / n) + 1}`, room: of.filter((k) => Math.floor(k / n) === Math.floor(i / n)).length },
        { area, line: `column ${(i % n) + 1}`, room: of.filter((k) => k % n === i % n).length },
      ].filter((x) => x.room > 1 && x.room < sizes[area]);
    });
    if (!lines.length) reject('no star to give a line away for');
    const give = rng.pick(lines);
    const { areas } = T;
    const letters = range(n).map(areaLetter);
    return {
      title: variant(w, T.titles),
      prompt: `${T.intro} ${variant(w, [
        `Every row, every column and every ${T.area} gets exactly one ${T.star}. Where do they go?`,
        `Place ${n} ${T.star}s: one in each row, one in each column and one in each ${T.area}.`,
        `Find the places for ${n} ${T.star}s, so that each row, each column and each ${T.area} has one.`,
      ])}`,
      display: {
        blocks: [
          {
            type: 'list',
            title: 'Rules',
            items: [
              `The thick lines divide the board into ${n} ${areas}, ${letters[0]} to ${letters[n - 1]}; the letter is in the first cell of each.`,
              `Every row, every column and every ${T.area} has exactly one ${T.star}.`,
              `Two ${T.star}s never touch, not even at a corner.`,
            ],
          },
        ],
      },
      interaction: { type: 'grid-shade', rows: n, cols: n, rowClues: [], colClues: [], cellNoun: T.star, board: { kind: 'stars', regions: spec.regions, area: T.area } },
      answer: { type: 'grid-shade', solution: range(n * n).map((i) => stars.includes(i)) },
      hints: [
        [
          `Start with the smallest ${T.area}. Each ${T.star} rules out its row, its column, its ${T.area} and all cells around it; look again after each one.`,
          `Look for a ${T.area} whose places are all in one row or column: the rest of that line is ruled out. A cell that touches every place left in a small ${T.area} is ruled out as well.`,
          `Two ${areas} that only have places in the same two rows take both rows for themselves. The same goes for columns.`,
          `Three ${areas} that only have places in the same three rows or columns take them all. If that does not help, imagine a ${T.star} somewhere and see whether some ${T.area}, row or column is left without a place.`,
        ][difficulty - 1],
        `A good place to look is ${spot}? (${where})`,
        `The ${T.star} of ${T.area} ${areaLetter(give.area)} is in ${give.line}.`,
      ],
      explanation: {
        answer: `The ${n} ${T.star}s are in ${words.spots(stars)}.`,
        rule: `Every row, every column and every ${T.area} has one ${T.star}, and none of them touch.`,
        steps: [`Rows are numbered from the top and columns from the left: ${where} The ${areas} have the letters ${letters[0]} to ${letters[n - 1]}. ${ruleOut(T)}`, ...tellStars(spec, steps, T)],
        answerVisual: { kind: 'marked', rows: n, cols: n, mark: 'star', regions: spec.regions, on: stars } satisfies MarkedVisual,
        alternatives: [],
        skills: ['constraint satisfaction', 'deduction', 'spatial visualisation'] as Skill[],
      },
      metrics: { rules: 3, steps: steps.length },
      fingerprint: {
        structure: `starbattle|${n}|small${sizes.filter((k) => k <= 2).length}|large${Math.min(4, Math.floor(Math.max(...sizes) / 4))}|${unique(own.map((x) => x.kind))
          .sort()
          .join('+')}${Math.min(3, own.length)}`,
        features: [`size:${n}`, `theme:${T.id}`, `level:${difficulty}`],
        detail: spec.regions.map(areaLetter).join(''),
      },
      hidden: { level: difficulty, theme: T.id } satisfies StarHidden,
    };
  },
  verify(p: Puzzle) {
    const it = p.interaction;
    const a = p.answer;
    if (it.type !== 'grid-shade' || a.type !== 'grid-shade' || it.board?.kind !== 'stars') return ['wrong interaction'];
    const problems: string[] = [];
    const spec: StarSpec = { size: it.rows, regions: it.board.regions };
    const marks: StarMark[] = a.solution.map((x) => (x ? 'on' : null));
    const stars = a.solution.flatMap((x, i) => (x ? [i] : []));
    if (!judgeStars(spec, marks).done) problems.push('the answer does not meet the rules');
    if (range(spec.size).some((k) => !spec.regions.includes(k) || !whole(spec.size, spec.regions, k))) problems.push('a region is missing or in pieces');
    const n = countStars(spec);
    if (n !== 1) problems.push(`the board has ${n} solutions`);
    const { level } = p.hidden as StarHidden;
    const x = settleStars(spec, level);
    if (!x) problems.push('the steps do not finish the board');
    else {
      if (x.stars.join() !== stars.join()) problems.push('the steps end in another board');
      if (!followable(x)) problems.push('too many what-ifs');
    }
    if (level !== p.difficulty) problems.push('wrong technique for the tier');
    if (level > 1 && settleStars(spec, (level - 1) as StarLevel)) problems.push('an easier technique is enough');
    const v = p.explanation.answerVisual;
    if (v?.kind !== 'marked' || v.on.join() !== stars.join() || v.regions?.join() !== spec.regions.join()) problems.push('the drawing shows another board');
    if (!p.explanation.answer.startsWith(capitalize(`the ${spec.size} `))) problems.push('the answer names another number of stars');
    return problems;
  },
};
