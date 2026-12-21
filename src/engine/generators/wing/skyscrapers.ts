/**
 * W2 — Skyscrapers (Curiosity Wing, Grid Classics).
 *
 * A Latin square of heights 1..N (4×4 at tiers 1–2, 5×5 at tiers 3–4) with
 * edge clues counting the buildings visible from each side. Skins: towers,
 * forest, lighthouses, stacked crates.
 *
 * Generation: a random Latin square whose full clue set has exactly one
 * solution; clues are then removed one at a time while the solution stays
 * unique AND the tier's techniques can still solve it (tier 4 also places one
 * or two given heights, so more clues can go). Grading is by technique:
 * tier 1 needs only the 1-and-N edge rules and singles; tier 2 needs the
 * height-cap rule; tier 3 needs line reasoning (which orders of a clued line
 * still fit); tier 4 needs a what-if probe. Each tier must NOT be solvable
 * with the tier below. The verifier re-solves with an independent brute
 * force over Latin squares (`grids/skyscrapersCheck.ts`).
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, GridEntryInteraction, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { SkyClues, SkyLogicResult, SkyTech } from '../../grids/skyscrapers';
import { allClues, countSkySolutions, randomLatin, skyCellName, skyLogicSolve, SKY_TIER_TECHS } from '../../grids/skyscrapers';
import { skyBruteForce } from '../../grids/skyscrapersCheck';
import { gridEntryVisual } from '../../grids/entry';
import { listing, narrateSteps, placedCount } from '../../grids/narrate';
import type { NarratedStep } from '../../grids/narrate';

type Skin = 'towers' | 'forest' | 'lighthouses' | 'crates';

interface SkinText {
  noun: string;
  titles: string[];
  rules: (n: number) => string[];
  /** "towers of every height" — used in prompts. */
  what: (n: number) => string;
}

const SKINS: Record<Skin, SkinText> = {
  towers: {
    noun: 'tower',
    titles: ['Skyline', 'City of towers', 'Tower block'],
    what: (n) => `one tower of each height from 1 to ${n}`,
    rules: (n) => [
      `Every row and every column holds one tower of each height from 1 to ${n}.`,
      'A number outside the grid says how many towers you can see from there: a taller tower hides every shorter one behind it.',
    ],
  },
  forest: {
    noun: 'tree',
    titles: ['Forest walk', 'Tree heights', 'In the clearing'],
    what: (n) => `one tree of each height from 1 to ${n}`,
    rules: (n) => [
      `Every row and every column of the plantation holds one tree of each height from 1 to ${n}.`,
      'A number at the edge counts the trees a walker standing there can see: a taller tree hides every shorter one behind it.',
    ],
  },
  lighthouses: {
    noun: 'lighthouse',
    titles: ['Harbour lights', 'Lamps at sea', 'Lighthouse coast'],
    what: (n) => `one lighthouse of each height from 1 to ${n}`,
    rules: (n) => [
      `Every row and every column holds one lighthouse of each height from 1 to ${n}.`,
      'A number at the edge says how many lamps a ship there can see: a taller lighthouse blocks every lower lamp behind it.',
    ],
  },
  crates: {
    noun: 'stack',
    titles: ['Crate stacks', 'Warehouse view', 'Stacked crates'],
    what: (n) => `one stack of each height from 1 to ${n} crates`,
    rules: (n) => [
      `Every row and every column holds one stack of each height from 1 to ${n} crates.`,
      'A number at the edge says how many stacks you can see from there: a taller stack hides every shorter one behind it.',
    ],
  },
};

const PROMPTS: ((what: string, n: number) => string)[] = [
  (what, n) => `Fill the ${n}×${n} grid with heights so that every row and column has ${what}, and every edge number is right.`,
  (what) => `Each line holds ${what}. Use the edge numbers — how many you can see from that side — to place every height.`,
  (what, n) => `Work out the ${n * n} heights: ${what} in every row and column, matching the counts around the edge.`,
];

const RANK: Record<SkyTech, number> = { edge: 0, naked: 0, hidden: 1, range: 1, line: 2, probe: 3 };
const NAMES: Record<SkyTech, string> = { edge: 'edge rules', naked: 'naked singles', hidden: 'hidden singles', range: 'height caps', line: 'line orders', probe: 'what-if checks' };

/** Which technique made this grid its tier. */
function hardest(used: Set<SkyTech>): SkyTech | 'singles' {
  for (const t of ['probe', 'line', 'range'] as SkyTech[]) if (used.has(t)) return t;
  return 'singles';
}

/** The narrated solution: routine steps below the key technique are summarised. */
export function narrateSky(steps: NarratedStep[], top: SkyTech | 'singles'): string[] {
  const topRank = top === 'singles' ? 0 : RANK[top];
  return narrateSteps(steps, {
    top,
    rank: RANK,
    names: NAMES,
    isSingle: (t) => t === 'naked' || t === 'hidden',
    routine: (s) => RANK[s.tech as SkyTech] < Math.max(1, topRank),
    summarise: (run) => {
      const kinds = new Set(run.map((s) => s.tech));
      const what = [kinds.has('edge') && 'the edge rules', kinds.has('range') && 'height caps', (kinds.has('naked') || kinds.has('hidden')) && 'singles'].filter((x): x is string => !!x);
      const k = placedCount(run);
      return k ? `Then ${listing(what)} place ${k} more height${k === 1 ? '' : 's'}.` : `Then ${listing(what)} narrow down more cells.`;
    },
  });
}

interface Built {
  n: 4 | 5;
  clues: SkyClues;
  givens: number[];
  solution: number[];
}

const SIDES = ['top', 'bottom', 'left', 'right'] as const;
const ATTEMPTS: Record<Difficulty, number> = { 1: 80, 2: 40, 3: 20, 4: 40 };

/** One attempt at a grid whose difficulty matches the tier exactly, or null. */
export function attemptSky(rng: Rng, tier: Difficulty, givenCount: number): Built | null {
  const n: 4 | 5 = tier <= 2 ? 4 : 5;
  const solution = randomLatin(n, rng);
  const clues = allClues(solution, n);
  const givens = new Array<number>(n * n).fill(0);
  for (const i of rng.sample(Array.from({ length: n * n }, (_, k) => k), givenCount)) givens[i] = solution[i];
  if (countSkySolutions(n, clues, givens) !== 1) return null; // some squares are ambiguous even with every clue
  const allowed = new Set<SkyTech>(SKY_TIER_TECHS[tier]);
  if (!skyLogicSolve(n, clues, givens, allowed).solved) return null;
  for (const [side, j] of rng.shuffle(SIDES.flatMap((s) => Array.from({ length: n }, (_, k) => [s, k] as const)))) {
    const keep = clues[side][j];
    clues[side][j] = 0;
    if (countSkySolutions(n, clues, givens) !== 1 || !skyLogicSolve(n, clues, givens, allowed).solved) clues[side][j] = keep;
  }
  // the tier must need its top technique: the tier below cannot finish it
  if (tier >= 2 && skyLogicSolve(n, clues, givens, new Set(SKY_TIER_TECHS[(tier - 1) as Difficulty])).solved) return null;
  const check = skyLogicSolve(n, clues, givens, allowed);
  if (!check.solved || check.grid.some((v, i) => v !== solution[i])) return null;
  return { n, clues, givens, solution };
}

interface SkyHidden {
  n: number;
  skin: Skin;
  clues: SkyClues;
  givens: number[];
  solution: number[];
  [k: string]: unknown;
}

const TIER_SKILLS: Skill[] = ['deduction', 'constraint satisfaction', 'spatial visualisation'];

export const wingSkyscrapers: GeneratorDef = {
  id: 'wing.skyscrapers',
  category: 'grids',
  version: 1,
  family: 'Skyscrapers',
  description: 'Place heights in a Latin square so the edge numbers count the buildings you can see — graded by the reasoning each grid needs.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    let built: Built | null = null;
    // attempts are cheap (≈0.3 ms at 4×4, ≈3.5 ms at 5×5); budgets follow the measured success rates
    // tier 4 always places one or two heights so the clues can be sparse; tier 1 sometimes does, for other
    // openings. Chosen once per puzzle, so the shares do not drift towards whichever succeeds more often.
    const givenCount = difficulty === 4 ? rng.int(1, 2) : difficulty === 1 ? rng.pick([0, 0, 1, 2]) : 0;
    for (let t = 0; t < ATTEMPTS[difficulty] && !built; t++) built = attemptSky(rng, difficulty, givenCount);
    if (!built) reject('no grid of exactly this difficulty');
    const { n, clues, givens, solution } = built;
    const w = wording(rng);
    const skin = variant(w, ['towers', 'forest', 'lighthouses', 'crates'] as Skin[]);
    const S = SKINS[skin];
    const told: SkyLogicResult = skyLogicSolve(n, clues, givens, new Set(SKY_TIER_TECHS[difficulty]), S.noun);
    const top = hardest(told.used);
    const symbols = Array.from({ length: n }, (_, k) => String(k + 1));
    const clueText = (list: number[]) => list.map((c) => (c ? String(c) : null));
    const interaction: GridEntryInteraction = {
      type: 'grid-entry',
      rows: n,
      cols: n,
      symbols,
      keys: symbols,
      symbolNames: symbols,
      givens: givens.map((v) => (v ? String(v) : null)),
      edges: { top: clueText(clues.top), bottom: clueText(clues.bottom), left: clueText(clues.left), right: clueText(clues.right) },
      // for the optional conflict highlighter only
      unique: [...Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => r * n + c)), ...Array.from({ length: n }, (_, c) => Array.from({ length: n }, (_, r) => r * n + c))],
      edgeRule: 'visible',
    };
    const rules = S.rules(n);
    const keyUses = told.steps.filter((s) => s.tech === top).length;
    const clueCount = SIDES.reduce((k, s) => k + clues[s].filter(Boolean).length, 0);
    // Reasoning shape: which edge rules open it, whether hidden singles are needed, and how
    // often the key technique is used (tier 3: on lines with one clue or two; tier 4: with how many givens).
    const edgeKinds = new Set(told.steps.filter((s) => s.tech === 'edge').map((s) => s.detail));
    const opening = edgeKinds.has('clue-n') ? (edgeKinds.has('clue-1') ? 'ones+full' : 'full') : edgeKinds.has('clue-1') ? 'ones' : 'no-edge';
    const uses = keyUses <= 1 ? 'once' : keyUses <= 3 ? 'few' : 'many';
    const lineKinds = new Set(told.steps.filter((s) => s.tech === 'line').map((s) => s.detail));
    const shape =
      difficulty === 1
        ? `full-${Math.min(2, told.steps.filter((s) => s.detail === 'clue-n').length)}|ones-${Math.min(3, told.steps.filter((s) => s.detail === 'clue-1').length)}|givens-${givens.filter(Boolean).length}`
        : difficulty === 2
          ? `${opening}|${uses}`
          : difficulty === 3
            ? `${uses}|${lineKinds.has('one-clue') ? (lineKinds.has('two-clue') ? 'mixed-lines' : 'one-clue-lines') : 'two-clue-lines'}`
            : `${uses}|givens-${givens.filter(Boolean).length}`;
    const keyStep = (top !== 'singles' && told.steps.find((s) => s.tech === top)) || told.steps.find((s) => s.tech !== 'naked') || told.steps[0];
    const firstPlaced = told.steps.find((s) => s.placed.length);
    const techHint: Record<SkyTech | 'singles', string> = {
      singles: `Start at the edges: a 1 means the tallest ${S.noun} stands right there, and a ${n} means the line climbs 1 to ${n}.`,
      edge: `Start at the edges: a 1 means the tallest ${S.noun} stands right there.`,
      naked: '',
      hidden: '',
      range: `A clue of c means at least c − 1 taller ones must be visible behind the first ${S.noun}, so the first can be at most ${n} − c + 1, the next one more, and so on.`,
      line: 'Take a line with clues on it and list the orders of the remaining heights that would still match both clues.',
      probe: 'When nothing else moves, try a height in a tight cell and follow it: if a line can no longer match its clue, that height is wrong there.',
    };
    const tierNeed: Record<SkyTech | 'singles', string> = {
      singles: 'only the edge rules and singles',
      edge: 'only the edge rules and singles',
      naked: 'only singles',
      hidden: 'only singles',
      range: 'the height-cap rule',
      line: 'line reasoning — checking which orders of a line still fit its clues',
      probe: 'a what-if check that ends in a contradiction',
    };
    return {
      title: variant(w, S.titles),
      prompt: variant(w, PROMPTS)(S.what(n), n),
      display: { blocks: [{ type: 'list', title: 'Rules', items: rules }] },
      interaction,
      answer: { type: 'grid-entry', solution: solution.map(String) },
      hints: [
        techHint[top],
        firstPlaced ? `A good first cell is ${skyCellName(firstPlaced.placed[0], n)} (row ${Math.floor(firstPlaced.placed[0] / n) + 1}, column ${(firstPlaced.placed[0] % n) + 1}).` : 'Start with the clues of 1 and the largest clue on the board.',
        `Key step: ${keyStep.text}`,
      ],
      explanation: {
        answer: 'The completed grid is shown below.',
        answerVisual: gridEntryVisual(interaction, solution.map(String)),
        rule: `${rules.join(' ')} This grid needs ${tierNeed[top]}.`,
        steps: ['Cells are named R(row)C(column): R2C3 is row 2, column 3.', ...narrateSky(told.steps, top)],
        alternatives: [],
        skills: TIER_SKILLS,
      },
      metrics: { rules: told.used.size + 1, steps: told.steps.length },
      fingerprint: {
        structure: `skyscrapers|${n}|${top}|${shape}`,
        features: [`size:${n}`, `clues:${clueCount}`, ...(givens.some(Boolean) ? ['givens'] : []), ...[...told.used].map((t) => `tech:${t}`)],
        detail: `${SIDES.map((s) => clues[s].join('')).join('/')}|${givens.join('')}`,
      },
      hidden: { n, skin, clues, givens, solution } satisfies SkyHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as SkyHidden;
    const sols = skyBruteForce(h.n, h.clues, h.givens, 2);
    if (sols.length !== 1) return [`independent solver found ${sols.length} solutions`];
    if (sols[0].some((v, i) => v !== h.solution[i])) return ['independent solution differs'];
    if (p.interaction.type !== 'grid-entry' || p.answer.type !== 'grid-entry') return ['wrong interaction'];
    const it = p.interaction;
    if (p.answer.solution.some((s, i) => s !== String(h.solution[i]))) return ['answer does not match the solution'];
    const edges = it.edges!;
    for (const side of SIDES) if (edges[side].some((c, k) => (c === null ? 0 : Number(c)) !== h.clues[side][k])) return [`${side} clues shown differ from the puzzle`];
    if (it.givens.some((g, i) => (g === null ? 0 : Number(g)) !== h.givens[i])) return ['givens do not match'];
    return [];
  },
};
