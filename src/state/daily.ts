/**
 * Daily challenge: five puzzles chosen deterministically from the date, so
 * every player gets the same set on the same day without any server.
 *
 * Stability. Today's set must never change during the day:
 * - The generators a day may use come from a frozen, dated pool
 *   (`DAILY_POOL_EPOCHS`). A new generator joins only through a new epoch
 *   dated tomorrow or later, so adding one never changes an existing day.
 * - Each slot picks its generator and walks its own seed list
 *   (`daily<date>s<slot>k<n>`), keeping the first seed that builds. One
 *   generator changing cannot shift another slot.
 * - When a day is first opened its five refs are stored in the DailyRecord
 *   and reused from then on (see Daily.tsx), so even a version bump during the
 *   day leaves the set alone; a stored ref that can no longer be rebuilt is
 *   shown as retired and does not count.
 * Only the seven Endless categories take part.
 */
import { GENERATORS } from '../engine/generators';
import type { GeneratorDef } from '../engine/generator';
import { buildPuzzle } from '../engine/registry';
import { createRng } from '../engine/rng';
import type { Category, Difficulty, PuzzleRef } from '../engine/types';
import { CATEGORIES } from '../engine/types';

export const DAILY_SIZE = 5;
const RAMP: Difficulty[] = [1, 2, 2, 3, 4];
/** The tier of each daily slot (read-only; shown as pips on Home and Daily). */
export const DAILY_RAMP: readonly Difficulty[] = RAMP;
const SEEDS_PER_SLOT = 200;

export interface PoolEpoch {
  /** First day (YYYY-MM-DD, local time) this pool applies to. */
  from: string;
  generators: readonly string[];
}

/**
 * Frozen generator pools. Append a new epoch dated tomorrow or later to add
 * generators; never edit or remove an epoch whose date has started.
 */
export const DAILY_POOL_EPOCHS: readonly PoolEpoch[] = [
  {
    from: '2000-01-01',
    generators: [
      'visual.matrix',
      'visual.analogy',
      'visual.sequence',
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
      'spatial.rotation',
      'spatial.folding',
      'spatial.cube',
      'spatial.path',
      'spatial.assembly',
      'observation.recall',
      'observation.location',
      'observation.difference',
      'observation.change',
      'observation.properties',
      'observation.records',
      'riddle.sequence',
      'riddle.numeric',
      'riddle.matchsticks',
      'riddle.squares',
      'riddle.whatami',
      'riddle.letters',
      'riddle.anagram',
      'riddle.classic',
      'lateral.scenario',
    ],
  },
  {
    // Phase 4: the six new Endless families join the daily pool from this date (earlier days are unchanged).
    from: '2027-01-04',
    generators: [
      'visual.matrix',
      'visual.analogy',
      'visual.sequence',
      'visual.oddone',
      'visual.embedded',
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
      'spatial.path',
      'spatial.assembly',
      'spatial.cubeplus',
      'spatial.blocks',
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
    ],
  },
];

/** The pool that applies on `date`: the epoch with the latest start on or before it. */
export function dailyPool(date: string, epochs: readonly PoolEpoch[] = DAILY_POOL_EPOCHS): readonly string[] {
  let best: PoolEpoch | null = null;
  for (const e of epochs) if (e.from <= date && (!best || e.from > best.from)) best = e;
  return best?.generators ?? [];
}

export interface DailyOptions {
  /** Generators available in this build (tests inject variants). */
  generators?: readonly GeneratorDef[];
  epochs?: readonly PoolEpoch[];
}

/** First seed in the slot's list that builds a valid puzzle, or null. */
function firstValid(def: GeneratorDef, date: string, slot: number, difficulty: Difficulty): PuzzleRef | null {
  const day = date.replace(/-/g, '');
  for (let k = 0; k < SEEDS_PER_SLOT; k++) {
    const seed = `daily${day}s${slot}k${k}`;
    try {
      buildPuzzle(def, seed, difficulty);
      return { generator: def.id, version: def.version, difficulty, seed };
    } catch {
      /* rejected (or broken) candidate: try the next seed */
    }
  }
  return null;
}

const cache = new Map<string, PuzzleRef[]>();

/** The five puzzle references for a date. Throws only if no generator in the pool can build anything. */
export function dailyRefs(date: string, opts: DailyOptions = {}): PuzzleRef[] {
  const useCache = !opts.generators && !opts.epochs;
  const hit = useCache ? cache.get(date) : undefined;
  if (hit) return hit;
  const available = new Map((opts.generators ?? GENERATORS).map((g) => [g.id, g]));
  // keep the pool's own order so the choice does not depend on registry order
  const pool = dailyPool(date, opts.epochs)
    .map((id) => available.get(id))
    .filter((g): g is GeneratorDef => !!g && CATEGORIES.includes(g.category));
  const categories: Category[] = CATEGORIES.filter((c) => pool.some((g) => g.category === c));
  const picked = createRng(`daily|${date}`).sample(categories, DAILY_SIZE);
  const refs = picked.map((category, slot) => {
    const difficulty = RAMP[slot];
    const eligible = pool.filter((g) => g.category === category && (g.minDifficulty ?? 1) <= difficulty);
    if (!eligible.length) throw new Error(`no daily generator for ${category}`);
    const start = createRng(`daily|${date}|slot${slot}`).int(0, eligible.length - 1);
    for (let t = 0; t < eligible.length; t++) {
      const ref = firstValid(eligible[(start + t) % eligible.length], date, slot, difficulty);
      if (ref) return ref;
    }
    throw new Error(`could not build a daily puzzle for ${category}`);
  });
  if (useCache) {
    cache.clear();
    cache.set(date, refs);
  }
  return refs;
}
