/**
 * Phase 5B — Vault Heist, a weekly puzzle hunt. Pure and deterministic: no
 * clock reads here; the UI passes the week id (ISO week in local time, weeks
 * start on Monday, e.g. "2027-W03"). Same week + same app version = the same
 * heist for everyone.
 *
 *  - The generator pool is frozen per epoch (`HEIST_POOL_EPOCHS`, the same
 *    pattern as the daily), so a heist never changes during its week.
 *  - Themes and lock types run in shuffled blocks with a one-step look-back,
 *    so consecutive weeks never share either.
 *  - Stages: 5–7, categories all different (so never twice in a row), at
 *    least two from the Curiosity Wing and at least three from Endless, a
 *    rising difficulty ramp, never the same generator twice in a week. Each
 *    stage has two backup puzzles (same category and tier) for when its alarm
 *    trips.
 *  - Every stage puzzle has a code-checked answer: free-text explanations
 *    and self-assessed answers are skipped.
 */
import { GENERATORS } from '../engine/generators';
import type { GeneratorDef } from '../engine/generator';
import { buildPuzzle } from '../engine/registry';
import { createRng } from '../engine/rng';
import type { Category, Difficulty, Puzzle, PuzzleRef } from '../engine/types';
import { CATEGORIES, WING_CATEGORIES } from '../engine/types';
import type { HeistTheme } from '../engine/content/heistThemes';
import { HEIST_THEMES } from '../engine/content/heistThemes';
import type { MetaDef, MetaType } from '../engine/heist/meta';
import { buildMeta, fragmentTexts } from '../engine/heist/meta';

/* ---------------- weeks ---------------- */

const DAY = 86_400_000;
const utcDay = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / DAY);

/** ISO week of a moment's local calendar date, e.g. "2027-W03". */
export function isoWeekId(now: Date): string {
  const day = utcDay(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (new Date(day * DAY).getUTCDay() + 6) % 7; // Monday = 0
  const thursday = day - dow + 3;
  const year = new Date(thursday * DAY).getUTCFullYear();
  const jan4 = utcDay(year, 0, 4);
  const week1Monday = jan4 - ((new Date(jan4 * DAY).getUTCDay() + 6) % 7);
  const week = Math.floor((thursday - 3 - week1Monday) / 7) + 1;
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export const isWeekId = (id: string) => /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(id);

/** Day number (days since 1970-01-01) of the week's Monday. */
export function weekMonday(id: string): number {
  const [y, w] = id.split('-W').map(Number);
  const jan4 = utcDay(y, 0, 4);
  return jan4 - ((new Date(jan4 * DAY).getUTCDay() + 6) % 7) + 7 * (w - 1);
}
const MONDAY_2000 = utcDay(2000, 0, 3);
/** Weeks since the week of Monday 2000-01-03. */
export const weekIndex = (id: string) => Math.round((weekMonday(id) - MONDAY_2000) / 7);
const weekFromMonday = (monday: number) => {
  const d = new Date(monday * DAY);
  return isoWeekId(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
export const nextWeekId = (id: string) => weekFromMonday(weekMonday(id) + 7);
export const prevWeekId = (id: string) => weekFromMonday(weekMonday(id) - 7);

/** Milliseconds left in the local week that contains `now` (until Monday 00:00). */
export function timeLeftInWeek(now: Date): number {
  const dow = (now.getDay() + 6) % 7;
  const nextMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7 - dow);
  return nextMonday.getTime() - now.getTime();
}

/* ---------------- frozen generator pools ---------------- */

export interface HeistPoolEpoch {
  /** First week (ISO week id) this pool applies to. */
  from: string;
  generators: readonly string[];
}

/**
 * Frozen generator pools. Append a new epoch dated next week or later to add
 * generators; never edit or remove an epoch whose week has started.
 */
export const HEIST_POOL_EPOCHS: readonly HeistPoolEpoch[] = [
  {
    from: '2000-W01',
    generators: [
      'visual.matrix',
      'visual.analogy',
      'visual.sequence',
      'visual.embedded',
      'visual.oddone',
      'fluid.transform',
      'fluid.function',
      'fluid.classify',
      'fluid.equations',
      'logic.order',
      'logic.seating',
      'logic.schedule',
      'logic.grid',
      'logic.truth',
      'logic.implication',
      'logic.syllogism',
      'logic.twist',
      'spatial.rotation',
      'spatial.folding',
      'spatial.cube',
      'spatial.cubeplus',
      'spatial.blocks',
      'spatial.path',
      'spatial.assembly',
      'observation.recall',
      'observation.location',
      'observation.difference',
      'observation.change',
      'observation.properties',
      'observation.records',
      'observation.scene',
      'riddle.sequence',
      'riddle.numeric',
      'riddle.matchsticks',
      'riddle.squares',
      'riddle.whatami',
      'riddle.letters',
      'riddle.anagram',
      'riddle.classic',
      'lateral.scenario',
      'wing.sudoku',
      'wing.skyscrapers',
      'wing.kenken',
      'wing.nonogram',
      'wing.kakuro',
      'wing.magic',
      'wing.suspects',
      'wing.probability',
      'wing.wason',
      'wing.baserate',
      'wing.simpson',
      'wing.cipher',
      'wing.cryptarithm',
      'wing.ladder',
      'wing.words',
      'wing.onestroke',
      'wing.clock',
      'wing.calendar',
      'wing.make24',
      'wing.coins',
      'wing.river',
      'wing.gears',
      'wing.dominoes',
      'wing.illusion',
      'wing.venn',
      'game.nim',
      'game.matrix',
      'game.pirates',
      'game.truel',
      'game.knowledge',
      'game.hats',
      'game.play',
    ],
  },
];

/** The pool for a week: the epoch with the latest start on or before it (week ids sort as text). */
export function heistPool(weekId: string, epochs: readonly HeistPoolEpoch[] = HEIST_POOL_EPOCHS): readonly string[] {
  let best: HeistPoolEpoch | null = null;
  for (const e of epochs) if (e.from <= weekId && (!best || e.from > best.from)) best = e;
  return best?.generators ?? [];
}

/** A stage must have an answer the code checks: no free-text explanation, no self-assessment. */
export const codeChecked = (p: Puzzle) => p.interaction.type !== 'open' && p.answer.type !== 'self';

/* ---------------- the plan ---------------- */

export const RAMPS: Record<number, Difficulty[]> = { 5: [1, 2, 3, 3, 4], 6: [1, 2, 2, 3, 4, 4], 7: [1, 2, 2, 3, 3, 4, 4] };
const META_TYPES: MetaType[] = ['combo', 'route', 'word'];

export interface HeistStage {
  category: Category;
  difficulty: Difficulty;
  door: string;
  ref: PuzzleRef;
  /** Up to two backup puzzles (same category and tier) for when the alarm trips. */
  backups: PuzzleRef[];
}

export interface HeistPlan {
  id: string;
  practice: boolean;
  theme: HeistTheme['id'];
  stages: HeistStage[];
  meta: MetaDef;
  fragments: string[];
}

/** A block-shuffled sequence with no item twice in a row: item for position `i`. */
function blockSequence<T>(items: readonly T[], i: number, label: string): T {
  const k = items.length;
  const order = (b: number) => {
    const o = createRng(`${label}|block${b}`).shuffle(items.slice());
    if (b > 0) {
      const prev = createRng(`${label}|block${b - 1}`).shuffle(items.slice());
      // only the previous block's own shuffle matters for its last item, since swaps touch positions 0 and 1
      if (o[0] === prev[k - 1]) [o[0], o[1]] = [o[1], o[0]];
    }
    return o;
  };
  const b = Math.floor(i / k);
  return order(b)[i % k];
}

export const weekTheme = (weekId: string) => blockSequence(HEIST_THEMES, weekIndex(weekId), 'heist-theme');
export const weekMetaType = (weekId: string) => blockSequence(META_TYPES, weekIndex(weekId), 'heist-meta');

export interface PlanOptions {
  generators?: readonly GeneratorDef[];
  epochs?: readonly HeistPoolEpoch[];
}

/** First seed in a stage's list that builds a code-checked puzzle. */
function firstGood(def: GeneratorDef, stem: string, difficulty: Difficulty, tries = 60): PuzzleRef | null {
  for (let k = 0; k < tries; k++) {
    const seed = `${stem}k${k}`;
    try {
      const p = buildPuzzle(def, seed, difficulty);
      if (codeChecked(p)) return { generator: def.id, version: def.version, difficulty, seed };
    } catch {
      /* rejected candidate: next seed */
    }
  }
  return null;
}

/** The skeleton of a heist (theme, stage categories and tiers, lock) — cheap, no stage puzzles built. */
export function heistSkeleton(id: string) {
  const practice = !isWeekId(id);
  const rng = createRng(`heist|${id}`);
  const theme = practice ? rng.pick(HEIST_THEMES) : weekTheme(id);
  const metaType: MetaType = practice ? rng.pick(META_TYPES) : weekMetaType(id);
  const n = rng.int(5, 7);
  const wing = rng.int(2, Math.min(3, n - 3));
  const cats = rng.shuffle([...rng.sample(WING_CATEGORIES, wing), ...rng.sample(CATEGORIES, n - wing)]);
  return { practice, theme, metaType, n, categories: cats as Category[], ramp: RAMPS[n] };
}

/** The meta lock and its fragments for a heist (deterministic; retried with fresh streams if a build fails). */
export function heistMeta(id: string): { meta: MetaDef; fragments: string[] } {
  const sk = heistSkeleton(id);
  for (let t = 0; t < 10; t++) {
    const meta = buildMeta(sk.metaType, createRng(`heist|${id}|meta${t}`), sk.n, sk.theme);
    if (meta) return { meta, fragments: fragmentTexts(meta) };
  }
  throw new Error(`could not build the final lock for ${id}`);
}

const planCache = new Map<string, HeistPlan>();

/** The whole heist for a week id (or any other id for a practice heist). */
export function heistPlan(id: string, opts: PlanOptions = {}): HeistPlan {
  const useCache = !opts.generators && !opts.epochs;
  const hit = useCache ? planCache.get(id) : undefined;
  if (hit) return hit;
  const sk = heistSkeleton(id);
  const available = new Map((opts.generators ?? GENERATORS).map((g) => [g.id, g]));
  const pool = heistPool(isWeekId(id) ? id : '9999-W52', opts.epochs)
    .map((gid) => available.get(gid))
    .filter((g): g is GeneratorDef => !!g);
  // stage puzzles first (never the same generator twice), then backups from generators no stage uses
  const used = new Set<string>();
  const mains = sk.categories.map((category, i) => {
    const difficulty = sk.ramp[i];
    const eligible = pool.filter((g) => g.category === category && (g.minDifficulty ?? 1) <= difficulty);
    if (!eligible.length) throw new Error(`no heist generator for ${category}`);
    const start = createRng(`heist|${id}|stage${i}`).int(0, eligible.length - 1);
    for (let t = 0; t < eligible.length; t++) {
      const def = eligible[(start + t) % eligible.length];
      if (used.has(def.id)) continue;
      const ref = firstGood(def, `heist|${id}|s${i}`, difficulty);
      if (ref) {
        used.add(def.id);
        return { category, difficulty, eligible, ref };
      }
    }
    throw new Error(`could not build heist stage ${i + 1} (${category})`);
  });
  const stages: HeistStage[] = mains.map(({ category, difficulty, eligible, ref }, i) => {
    const others = createRng(`heist|${id}|backup${i}`).shuffle(eligible.filter((g) => !used.has(g.id)));
    const backups: PuzzleRef[] = [];
    for (const def of others) {
      if (backups.length >= 2) break;
      const b = firstGood(def, `heist|${id}|s${i}b${backups.length}`, difficulty, 40);
      if (b) backups.push(b);
    }
    // a category with no spare generator falls back to the stage's own generator with fresh seeds
    const own = available.get(ref.generator)!;
    for (let k = 0; backups.length < 2 && k < 2; k++) {
      const b = firstGood(own, `heist|${id}|s${i}own${k}`, difficulty, 40);
      if (b && b.seed !== ref.seed) backups.push(b);
    }
    return { category, difficulty, door: sk.theme.doors[i], ref, backups };
  });
  const { meta, fragments } = heistMeta(id);
  const plan: HeistPlan = { id, practice: sk.practice, theme: sk.theme.id, stages, meta, fragments };
  if (useCache) {
    if (planCache.size > 4) planCache.clear();
    planCache.set(id, plan);
  }
  return plan;
}
