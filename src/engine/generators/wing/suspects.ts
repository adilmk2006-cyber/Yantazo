/**
 * W11 — the suspect grid (Curiosity Wing, Grid Classics). An original
 * take on the "who is the criminal?" grid genre.
 *
 * Every person is a criminal or innocent; everyone who speaks tells the
 * truth. Clues are about neighbours (diagonals included), rows, columns,
 * jobs, pairs of people and the edge of the grid. One person's status is
 * known at the start. Tier 1: a 3×4 grid where every step follows from a
 * single clue; tier 2: 3×5 or 4×4, where two clues sometimes have to be
 * combined; tier 3: 4×4 or 4×5 that needs at least one such combination;
 * tier 4: 4×5 that needs a what-if step ("suppose Kit were a criminal…").
 *
 * Generation: a random assignment, a true clue from every person, then
 * clues are taken away while exactly one assignment still fits (a search
 * with early checks), and given back until the tier's step-by-step chain
 * settles everyone. `verify()` counts every one of the 2^n assignments.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, GridShadeInteraction, PersonsVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Board, ClueKind, SuspectClue, Technique } from '../../grids/suspects';
import { clueText, compile, deduce, listAnd, modelsOf, narrateStep, trueClue } from '../../grids/suspects';

const NAMES = [
  'Ada',
  'Ben',
  'Cleo',
  'Dev',
  'Edie',
  'Femi',
  'Gus',
  'Hana',
  'Ivo',
  'Jun',
  'Kai',
  'Lena',
  'Milo',
  'Nia',
  'Omar',
  'Pia',
  'Ravi',
  'Sana',
  'Theo',
  'Uma',
  'Vera',
  'Wes',
  'Yara',
  'Zane',
  'Alba',
  'Bruno',
  'Caro',
  'Dara',
  'Eli',
  'Fay',
  'Gil',
  'Hugo',
  'Ines',
  'Joss',
  'Kemi',
  'Lior',
  'Maya',
  'Noor',
  'Otto',
  'Priya',
];
/** Settings: a line for the rules and the jobs people there have (regular plurals only). */
const THEMES = [
  {
    id: 'show',
    setting: 'The prize-winning cake has vanished from the village show.',
    jobs: ['baker', 'farmer', 'teacher', 'nurse', 'potter', 'florist', 'builder', 'tailor', 'painter', 'beekeeper', 'miller', 'shepherd'],
  },
  {
    id: 'train',
    setting: 'A famous necklace has disappeared somewhere on the night train.',
    jobs: ['porter', 'driver', 'chef', 'guard', 'waiter', 'cleaner', 'pianist', 'doctor', 'banker', 'writer', 'singer', 'artist'],
  },
  {
    id: 'theatre',
    setting: 'The lead actor’s lucky hat was stolen on opening night.',
    jobs: ['actor', 'dancer', 'singer', 'usher', 'drummer', 'critic', 'writer', 'pianist', 'juggler', 'director', 'prompter', 'tailor'],
  },
];

const TIER: Record<
  Difficulty,
  {
    dims: [number, number][];
    kinds: ClueKind[];
    techniques: Technique[];
    keep: number;
    needs?: Technique;
  }
> = {
  1: {
    dims: [[3, 4]],
    kinds: ['neigh', 'neigh', 'row', 'col', 'job', 'pair'],
    techniques: ['single'],
    keep: 0.7,
  },
  2: {
    dims: [
      [3, 5],
      [4, 4],
    ],
    kinds: ['neigh', 'neigh', 'row', 'col', 'job', 'pair', 'rowjob'],
    techniques: ['single', 'pair'],
    keep: 0.6,
  },
  3: {
    dims: [
      [4, 4],
      [4, 5],
    ],
    kinds: ['neigh', 'neigh', 'row', 'col', 'job', 'pair', 'rowjob', 'edge'],
    techniques: ['single', 'pair'],
    keep: 0.55,
    needs: 'pair',
  },
  4: {
    dims: [[4, 5]],
    kinds: ['neigh', 'neigh', 'row', 'col', 'job', 'pair', 'rowjob', 'edge', 'more'],
    techniques: ['single', 'pair', 'probe'],
    keep: 0.45,
    needs: 'probe',
  },
};

interface Built {
  b: Board;
  solution: number;
  clues: (SuspectClue | null)[];
  start: number;
}

function attempt(rng: Rng, tier: Difficulty, jobNames: readonly string[]): Built | null {
  const T = TIER[tier];
  const [rows, cols] = rng.pick(T.dims);
  const n = rows * cols;
  const names = rng.sample(NAMES, n);
  // every job is shared by two to four people (which job is which is wording)
  const slots = Math.ceil(n / 3);
  const jobs = rng.shuffle(Array.from({ length: n }, (_, k) => jobNames[k % slots]));
  const b: Board = { rows, cols, names, jobs };
  let solution = 0;
  for (let p = 0; p < n; p++) if (rng.chance(0.4)) solution |= 1 << p;
  const crims = [...Array(n).keys()].filter((p) => (solution >> p) & 1).length;
  if (crims < 2 || n - crims < 2) return null;
  const clues: (SuspectClue | null)[] = Array.from({ length: n }, (_, p) => trueClue(b, solution, p, T.kinds, rng));
  const start = rng.int(0, n - 1);
  const known = new Map([[start, ((solution >> start) & 1) === 1]]);
  const techniques = new Set(T.techniques);
  // with every clue present, the simple steps should already settle everyone
  if (!deduce(b, clues, known, new Set<Technique>(['single', 'pair'])).complete) return null;
  // take clues away while the answer stays the only one …
  const removed: number[] = [];
  for (const p of rng.shuffle([...Array(n).keys()])) {
    if (clues.filter(Boolean).length <= Math.ceil(n * T.keep)) break;
    const c = clues[p];
    clues[p] = null;
    if (modelsOf(b, clues, known, 2).length === 1) removed.push(p);
    else clues[p] = c;
  }
  // … and give them back until the tier's chain settles everyone. A tier that needs its hardest
  // step first tries without it: if the easier steps already settle everyone, the grid is too easy.
  const full = clues.slice();
  const easier = T.needs ? new Set(T.techniques.filter((t) => t !== T.needs)) : null;
  for (;;) {
    if (easier && deduce(b, clues, known, easier).complete) return null;
    const d = deduce(b, clues, known, techniques);
    if (d.complete) {
      if (T.needs && !d.steps.some((s) => s.technique === T.needs)) return null;
      return { b, solution, clues, start };
    }
    const p = removed.pop();
    if (p === undefined) return null;
    clues[p] = full[p] ?? trueClue(b, solution, p, T.kinds, rng);
  }
}

interface SuspectHidden {
  rows: number;
  cols: number;
  names: string[];
  jobs: string[];
  clues: (SuspectClue | null)[];
  solution: number;
  start: number;
  [k: string]: unknown;
}

function personsVisual(h: { rows: number; cols: number; names: string[]; jobs: string[] }, state: (p: number) => 'criminal' | 'innocent' | null, wrong: number[] = []): PersonsVisual {
  return {
    kind: 'persons',
    rows: h.rows,
    cols: h.cols,
    people: h.names.map((name, p) => ({
      name,
      job: h.jobs[p],
      state: state(p),
      ...(wrong.includes(p) ? { wrong: true } : {}),
    })),
  };
}

export const wingSuspects: GeneratorDef = {
  id: 'wing.suspects',
  category: 'grids',
  version: 1,
  family: 'Suspect grid',
  description: 'Criminal or innocent? Truthful clues about neighbours, rows, columns and jobs — mark everyone in the grid.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const jobNames = w.shuffle(theme.jobs);
    let built: Built | null = null;
    for (let k = 0; k < 40 && !built; k++) built = attempt(rng, difficulty, jobNames);
    if (!built) reject('no grid of exactly this difficulty');
    const { b, solution, clues, start } = built;
    const n = b.rows * b.cols;
    const isC = (p: number) => ((solution >> p) & 1) === 1;
    const told = deduce(b, clues, new Map([[start, isC(start)]]), new Set(TIER[difficulty].techniques));
    const interaction: GridShadeInteraction = {
      type: 'grid-shade',
      rows: b.rows,
      cols: b.cols,
      rowClues: Array.from({ length: b.rows }, () => []),
      colClues: Array.from({ length: b.cols }, () => []),
      cellNoun: 'person',
      people: b.names.map((name, p) => ({
        name,
        job: b.jobs[p],
        clue: clues[p] ? clueText(b, clues[p]!, p) : null,
      })),
      fixed: Array.from({ length: n }, (_, p) => (p === start ? (isC(p) ? 'on' : 'off') : null)),
    };
    const rules = [
      `${theme.setting} Everyone here is either a criminal or innocent, and everyone who speaks tells the truth.`,
      'A person’s neighbours are the people right next to them — left, right, above, below and diagonally (up to eight).',
      'Rows are numbered from the top, columns from the left. Some people have nothing to say.',
      'A count about a row, a column or a job includes the speaker when they belong to it.',
      ...(clues.some((c) => c?.kind === 'edge') ? ['The edge of the grid is everyone in the top or bottom row or the first or last column.'] : []),
      `${b.names[start]} is known to be ${isC(start) ? 'a criminal' : 'innocent'}.`,
    ];
    const criminals = b.names.filter((_, p) => isC(p));
    const steps = told.steps.map((s) => narrateStep(b, clues, s));
    const top: Technique = told.steps.some((s) => s.technique === 'probe') ? 'probe' : told.steps.some((s) => s.technique === 'pair') ? 'pair' : 'single';
    const firstSingle = told.steps.find((s) => s.technique === 'single');
    const kinds = [...new Set(clues.filter(Boolean).map((c) => c!.kind))].sort();
    const first = told.steps[0];
    const firstKind = first.technique === 'probe' ? 'probe' : clues[first.speakers[0]]!.kind;
    const open = firstKind === 'row' || firstKind === 'col' ? 'line' : firstKind;
    const length = steps.length <= 4 ? 'short' : steps.length <= 7 ? 'medium' : 'long';
    return {
      title: variant(w, ['Who did it?', 'Criminal or innocent', 'The line-up']),
      prompt: variant(w, ['Mark every person as a criminal or innocent.', 'Work out who the criminals are — and who is innocent.', 'Use the clues to sort everyone into criminals and innocents.']),
      display: { blocks: [{ type: 'list', title: 'Rules', items: rules }] },
      interaction,
      answer: { type: 'grid-shade', solution: [...Array(n).keys()].map(isC) },
      hints: [
        'Start with a clue that settles people on its own: “none of my neighbours are criminals”, or a count that matches how many people it covers.',
        top === 'probe'
          ? 'When no clue settles anyone, suppose one person is a criminal and follow the clues: if one of them can no longer be true, that person is innocent (and the other way round).'
          : top === 'pair'
            ? 'If a clue settles nobody on its own, put it together with another clue about some of the same people.'
            : 'Each time you settle someone, look again at every clue that mentions them or their neighbours.',
        firstSingle ? `A good start: ${narrateStep(b, clues, firstSingle)}` : 'Begin with the person you already know about and the clues around them.',
      ],
      explanation: {
        answer: `The criminals are ${listAnd(criminals)}; everyone else is innocent.`,
        answerVisual: personsVisual(b, (p) => (isC(p) ? 'criminal' : 'innocent')),
        rule: rules.slice(0, 2).join(' '),
        steps,
        alternatives: [],
        skills: ['deduction', 'constraint satisfaction', 'verbal reasoning'] as Skill[],
      },
      metrics: { rules: kinds.length + 1, steps: steps.length },
      fingerprint: {
        structure: `suspects|${b.rows}x${b.cols}|${top}|open-${open}|${length}`,
        features: [`size:${b.rows}x${b.cols}`, `theme:${theme.id}`, ...kinds.map((k) => `clue:${k}`), `criminals:${criminals.length}`],
        detail: JSON.stringify({ names: b.names, jobs: b.jobs, clues, start }),
      },
      hidden: {
        rows: b.rows,
        cols: b.cols,
        names: b.names,
        jobs: b.jobs,
        clues,
        solution,
        start,
      } satisfies SuspectHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as SuspectHidden;
    const b: Board = {
      rows: h.rows,
      cols: h.cols,
      names: h.names,
      jobs: h.jobs,
    };
    const n = h.rows * h.cols;
    if (n > 20) return ['more than 20 people: too many to count'];
    if (p.interaction.type !== 'grid-shade' || !p.interaction.people || p.answer.type !== 'grid-shade') return ['wrong interaction'];
    const it = p.interaction;
    // the clues shown are the clues counted
    for (let q = 0; q < n; q++) if ((it.people![q].clue ?? null) !== (h.clues[q] ? clueText(b, h.clues[q]!, q) : null)) return [`${h.names[q]}'s clue differs from the one checked`];
    const tests = h.clues.filter(Boolean).map((c) => compile(b, c!));
    const fixedBit = 1 << h.start;
    const fixedOn = it.fixed?.[h.start] === 'on';
    // every one of the 2^n assignments
    let count = 0;
    let found = -1;
    for (let x = 0; x < 1 << n; x++) {
      if (((x & fixedBit) !== 0) !== fixedOn) continue;
      let ok = true;
      for (const t of tests)
        if (!t(x)) {
          ok = false;
          break;
        }
      if (!ok) continue;
      count++;
      found = x;
      if (count > 1) break;
    }
    if (count !== 1) return [`${count} assignments fit the clues`];
    if (found !== h.solution) return ['the only assignment is not the answer'];
    if (p.answer.solution.some((v, q) => v !== (((found >> q) & 1) === 1))) return ['the stored answer differs'];
    return [];
  },
};
