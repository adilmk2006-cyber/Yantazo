/**
 * 10.7 — Pipes (Curiosity Wing, Grid Classics).
 *
 * A random tree grows from the source over every free cell; its tiles are
 * then turned at random. The tier is the amount of thinking about the whole
 * network: tier 1 (4 × 4) needs only walls and neighbours; tier 2 (5 × 5)
 * needs at least one step about a group that would be shut off, tier 3
 * (6 × 6) two and tier 4 (7 × 7) three. Tiers 3 and 4 have locked tiles and
 * blocked cells. The solver only takes certain steps, so a board it finishes
 * has one solution; `verify()` counts the networks again without deductions.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, PipesVisual, Puzzle, PuzzleDraft, Skill } from '../../types';
import type { Rng } from '../../rng';
import type { PipesSpec, PipeStep } from '../../grids/pipes';
import { beside, DIRS, judgeTurns, kindOf, masksOf, openings, opposite, settled, settlePipes, specOf, turnsFor } from '../../grids/pipes';
import { countNetworks } from '../../grids/pipesCheck';
import { KIND_WORD, pointsText, tellPipes } from '../../grids/pipesText';
import { gridCellName } from '../../grids/entry';
import { plural, range, reject } from '../../util';
import { variant, wording } from '../../wording';

interface Setting {
  size: number;
  blocked: [number, number];
  locked: [number, number];
  /** Steps about the whole network, at least. */
  hard: number;
}
const SETTINGS: Record<Difficulty, Setting> = {
  1: { size: 4, blocked: [0, 0], locked: [0, 0], hard: 0 },
  2: { size: 5, blocked: [0, 0], locked: [0, 0], hard: 1 },
  3: { size: 6, blocked: [2, 3], locked: [2, 3], hard: 2 },
  4: { size: 7, blocked: [2, 4], locked: [2, 4], hard: 3 },
};
const MOST_TRIES = 2500;

const THEMES = [
  { id: 'water', source: 'pump', outlet: 'tap', outlets: 'taps', intro: 'A plumber has mixed up the pipes under an old house.' },
  { id: 'circuit', source: 'battery', outlet: 'lamp', outlets: 'lamps', intro: 'The wires on a circuit board have been put in the wrong way round.' },
  { id: 'garden', source: 'well', outlet: 'sprinkler', outlets: 'sprinklers', intro: 'The watering system of a walled garden has come apart.' },
  { id: 'starship', source: 'reactor', outlet: 'engine', outlets: 'engines', intro: 'The power lines of a starship were shaken loose.' },
];

interface PipesHidden {
  hard: number;
  theme: string;
  [k: string]: unknown;
}

/** A random tree over every free cell, as openings per cell; null when the blocked cells cut the board in two. */
function grow(rng: Rng, size: number, blocked: ReadonlySet<number>, source: number): number[] | null {
  const masks = new Array<number>(size * size).fill(0);
  const list = [source];
  const seen = new Set(list);
  const newest = rng.pick([0, 0.3]);
  while (list.length) {
    const at = rng.chance(newest) ? list.length - 1 : rng.int(0, list.length - 1);
    const i = list[at];
    const sides = DIRS.filter((d) => {
      const to = beside(size, size, i, d);
      return to >= 0 && !blocked.has(to) && !seen.has(to);
    });
    const used = DIRS.filter((d) => masks[i] & d).length;
    // crosses give nothing to think about, so they stay rare
    if (!sides.length || (used === 3 && !rng.chance(0.15))) {
      list.splice(at, 1);
      continue;
    }
    const d = rng.pick(sides);
    const to = beside(size, size, i, d);
    masks[i] |= d;
    masks[to] |= opposite(d);
    seen.add(to);
    list.push(to);
  }
  return seen.size === size * size - blocked.size ? masks : null;
}

const hardOf = (steps: readonly PipeStep[]) => steps.filter((x) => x.level > 1).length;

function draw(rng: Rng, set: Setting): { spec: PipesSpec; masks: number[]; steps: PipeStep[] } {
  const cells = range(set.size * set.size);
  for (let t = 0; t < MOST_TRIES; t++) {
    const blocked = new Set(rng.sample(cells, rng.int(...set.blocked)));
    const free = cells.filter((i) => !blocked.has(i));
    const source = rng.pick(free);
    const masks = grow(rng, set.size, blocked, source);
    if (!masks) continue;
    const kinds = masks.map(kindOf);
    const pool = free.filter((i) => i !== source && kinds[i] !== 'cross');
    const locked = Object.fromEntries(rng.sample(pool, rng.int(...set.locked)).map((i) => [i, masks[i]]));
    const spec: PipesSpec = { rows: set.size, cols: set.size, kinds, source, locked };
    const steps = settlePipes(spec);
    if (!steps) continue;
    const hard = hardOf(steps);
    if (set.hard === 0 ? hard > 0 : hard < set.hard) continue;
    return { spec, masks, steps };
  }
  return reject('no board of this kind turned up');
}

const drawing = (s: PipesSpec, masks: readonly number[]): PipesVisual => {
  const locked = Object.keys(s.locked).map(Number);
  return { kind: 'pipes', rows: s.rows, cols: s.cols, tiles: masks.map((m) => (m ? m.toString(16) : '.')).join(''), source: s.source, ...(locked.length ? { locked } : {}) };
};

export const wingPipes: GeneratorDef = {
  id: 'wing.pipes',
  category: 'grids',
  version: 1,
  family: 'Pipes',
  description: 'Turn the tiles until every pipe is joined to the source and nothing leaks.',
  weight: 1,
  candidates: 2,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const { spec, masks, steps } = draw(rng, SETTINGS[difficulty]);
    const { rows, cols, kinds, source, locked } = spec;
    const name = (i: number) => gridCellName(i, cols);
    const turnable = range(masks.length).filter((i) => kinds[i] !== 'blocked' && !(i in locked));
    // turn the tiles; most of them must end up lying wrong
    let start = masks.map(turnsFor);
    for (let t = 0; ; t++) {
      if (t > 50) return reject('the tiles did not mix well');
      start = masks.map((m, i) => (turnable.includes(i) ? rng.int(0, 3) : turnsFor(m)));
      const wrong = turnable.filter((i) => openings(kinds[i], start[i]) !== masks[i]).length;
      if (wrong >= turnable.length * 0.6) break;
    }
    const ends = range(masks.length).filter((i) => kinds[i] === 'end' && i !== source).length;
    if (ends < 3) return reject('too few outlets');
    const tiles = masks.filter(Boolean).length;
    const nLocked = Object.keys(locked).length;
    const nBlocked = masks.length - tiles;
    const hard = steps.filter((x) => x.level > 1);
    const where = 'R2C3 is row 2, column 3.';
    const task = variant(w, [
      `Turn the tiles until every ${theme.outlet} is joined to the ${theme.source} and nothing leaks.`,
      `Join the ${theme.source} to all ${ends} ${theme.outlets}. Every tile has to be used, and no pipe may stay open.`,
      `Which way should each tile lie? All ${tiles} tiles belong to one network that starts at the ${theme.source}, without a single open end.`,
    ]);
    const easy = steps.find((x) => x.level === 1 && x.left.length === 1 && turnable.includes(x.cell))!;
    const settledWrong = steps.filter((x) => x.left.length === 1 && x.cell !== easy.cell && turnable.includes(x.cell) && openings(kinds[x.cell], start[x.cell]) !== masks[x.cell]);
    const give = settledWrong.length ? rng.pick(settledWrong.slice(0, Math.max(3, Math.ceil(settledWrong.length / 2)))) : easy;
    return {
      title: variant(w, ['No leaks', 'Join them up', 'Turn the tiles', 'One network']),
      prompt: `${theme.intro} ${task}`,
      display: {
        blocks: [
          {
            type: 'list',
            title: 'Rules',
            items: [
              'Pressing a tile turns it a quarter turn clockwise.',
              `The square is the ${theme.source}. Round ends are ${theme.outlets}.`,
              'A pipe may not end at a wall, at a blocked cell or at the closed side of another tile. All tiles are joined, so there is never a ring.',
              ...(nLocked ? [`Tiles with bolts in the corners (${nLocked}) are locked: they already lie right.`] : []),
              ...(nBlocked ? [`Nothing can pass through the hatched cells (${nBlocked}).`] : []),
            ],
          },
        ],
      },
      interaction: { type: 'grid-rotate', rows, cols, tiles: kinds.map((kind, i) => ({ kind, rot: start[i] as 0 | 1 | 2 | 3, ...(turnable.includes(i) ? {} : { fixed: true }) })), source },
      answer: { type: 'grid-rotate', rotations: masks.map(turnsFor) },
      hints: [
        hard.length
          ? 'Start at the edges, because a pipe cannot point at a wall, and use every settled tile for its neighbours. Where that is not enough, ask which way of turning a tile would shut a small group off from the rest.'
          : 'Start at the edges: a pipe cannot point at a wall. Every tile that is settled tells its neighbours whether a pipe comes in on that side.',
        hard.length
          ? `The first tile that needs more than its neighbours is the ${KIND_WORD[kinds[hard[0].cell]]} at ${name(hard[0].cell)}. One way of turning it would shut off a group. (${where})`
          : `Look first at the ${KIND_WORD[kinds[easy.cell]]} at ${name(easy.cell)}: it can lie only one way. (${where})`,
        `The ${KIND_WORD[kinds[give.cell]]} at ${name(give.cell)} points ${pointsText(masks[give.cell])}. (${where})`,
      ],
      explanation: {
        answer: `All ${tiles} tiles form one network without a leak, as in the drawing.`,
        rule: `A side of a tile is open exactly when the tile next to it is open there too, so each settled tile helps to settle the next.${hard.length ? ' No group may be shut off, because everything is joined to the same source.' : ''}`,
        steps: [
          `Rows are numbered from the top and columns from the left: ${where}`,
          ...tellPipes(spec, steps),
          `Now all ${tiles} tiles are joined to the ${theme.source}, and ${plural(ends, `${theme.outlet} is`, `${theme.outlets} are`)} connected. No other way of turning them works.`,
        ],
        answerVisual: drawing(spec, masks),
        alternatives: [],
        skills: ['spatial visualisation', 'constraint satisfaction', 'deduction'] as Skill[],
      },
      metrics: { rules: 1 + (hard.length ? 1 : 0) + (nLocked || nBlocked ? 1 : 0), steps: steps.length },
      fingerprint: {
        structure: `pipes|${rows}x${cols}|b${nBlocked}|l${nLocked}|e${difficulty === 1 ? ends : Math.floor(ends / 2)}${kinds[source] === 'end' ? 's' : ''}|h${Math.min(5, hard.length)}`,
        features: [`size:${rows}x${cols}`, `theme:${theme.id}`, `source:${kinds[source]}`],
        detail: `${masks.join()}|${source}|${start.join('')}`,
      },
      hidden: { hard: hard.length, theme: theme.id } satisfies PipesHidden,
    };
  },
  verify(p: Puzzle) {
    const it = p.interaction;
    const a = p.answer;
    if (it.type !== 'grid-rotate' || a.type !== 'grid-rotate') return ['wrong interaction'];
    const problems: string[] = [];
    if (!judgeTurns(it, a.rotations).done) problems.push('the answer does not meet the rules');
    const spec = specOf(it);
    const masks = masksOf(it, a.rotations);
    const c = countNetworks(it.rows, it.cols, masks, Object.keys(spec.locked).map(Number));
    if (c.count !== 1) problems.push(c.count ? 'the board has several solutions' : 'the board has no solution');
    else if (c.first!.some((m, i) => m !== masks[i])) problems.push('the one solution is another one');
    const steps = settlePipes(spec);
    if (!steps) problems.push('the steps do not finish the board');
    else {
      if (settled(spec, steps).some((m, i) => m !== masks[i])) problems.push('the steps end in another board');
      if (hardOf(steps) !== (p.hidden as PipesHidden).hard) problems.push('wrong number of hard steps');
      if (p.difficulty > 1 && settlePipes(spec, 1)) problems.push('walls and neighbours are enough');
    }
    const v = p.explanation.answerVisual;
    if (v?.kind !== 'pipes' || [...v.tiles].some((x, i) => (x === '.' ? 0 : parseInt(x, 16)) !== masks[i])) problems.push('the drawing shows another board');
    return problems;
  },
};
