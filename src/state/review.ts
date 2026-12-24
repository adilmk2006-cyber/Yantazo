/**
 * Mistake review deck (Phase 9.6). A puzzle missed on the first attempt comes
 * back after 1, 3, 7 and 14 days as a NEW puzzle of the same kind, so the
 * skill is practised and not the remembered answer. Solving moves it one
 * step on, missing it goes back to step 1, and passing the 14-day step marks
 * it mastered and removes it.
 */
import { buildPuzzle, getGenerator } from '../engine/registry';
import type { Rng } from '../engine/rng';
import type { Category, Difficulty, Puzzle } from '../engine/types';
import { ALL_CATEGORIES } from '../engine/types';
import { int, isObj, str } from './clean';
import type { AttemptRecord, Outcome } from './progress';

/** Days until the next review at steps 1 to 4. */
export const REVIEW_DAYS = [1, 3, 7, 14] as const;
export const MAX_REVIEWS = 60;
/** Valid candidates compared while looking for the same structure. */
export const REVIEW_CANDIDATES = 40;

export type ReviewStep = 1 | 2 | 3 | 4;
export interface ReviewItem {
  generator: string;
  /** Fingerprint structure of the puzzle that was missed. */
  structure: string;
  category: Category;
  difficulty: Difficulty;
  /** Day number (see dates.ts) from which it is due. */
  due: number;
  step: ReviewStep;
  /** Fingerprint key of the last puzzle shown for this item, so the same one never comes back. */
  seen: string;
}
export interface ReviewDeck {
  items: ReviewItem[];
  mastered: number;
}

export const emptyReview = (): ReviewDeck => ({ items: [], mastered: 0 });

/** One item per kind of puzzle: the same generator, structure and tier. */
export const reviewKey = (i: Pick<ReviewItem, 'generator' | 'structure' | 'difficulty'>) => `${i.generator}|${i.difficulty}|${i.structure}`;

/** Due now. A date further away than any step can set (a clock that was wrong) also counts as due. */
export const isDue = (i: ReviewItem, today: number) => i.due <= today || i.due > today + REVIEW_DAYS[3];
export const dueItems = (d: ReviewDeck, today: number) => d.items.filter((i) => isDue(i, today)).sort((a, b) => a.due - b.due);
export const nextDue = (d: ReviewDeck, today: number) => d.items.filter((i) => !isDue(i, today)).reduce<number | null>((m, i) => (m === null || i.due < m ? i.due : m), null);

/** Whether an attempt puts its puzzle in the deck: a wrong or revealed first attempt, outside practice mode and the reviews themselves. */
export const isMistake = (r: AttemptRecord) => (r.outcome === 'incorrect' || r.outcome === 'revealed') && !r.replay && !r.practice && r.mode !== 'review';

/** Adds a missed puzzle. The same kind missed again starts over; a full deck drops the item that has been due longest. */
export function addMistake(d: ReviewDeck, p: Puzzle, today: number): ReviewDeck {
  const item: ReviewItem = {
    generator: p.generator,
    structure: p.fingerprint.structure,
    category: p.category,
    difficulty: p.difficulty,
    due: today + REVIEW_DAYS[0],
    step: 1,
    seen: p.fingerprint.key,
  };
  let items = d.items.filter((i) => reviewKey(i) !== reviewKey(item));
  while (items.length >= MAX_REVIEWS) {
    const oldest = items.reduce((a, b) => (b.due < a.due ? b : a));
    items = items.filter((i) => i !== oldest);
  }
  return { ...d, items: [...items, item] };
}

export interface ReviewResult {
  deck: ReviewDeck;
  /** Mastered, or the number of days until it comes back; null when nothing changed (skipped, or no longer in the deck). */
  next: 'mastered' | number | null;
}

/** Moves an item after its review puzzle. A skipped one stays due. */
export function reviewed(d: ReviewDeck, key: string, outcome: Outcome, seen: string, today: number): ReviewResult {
  const item = d.items.find((i) => reviewKey(i) === key);
  if (!item || outcome === 'skipped') return { deck: d, next: null };
  if (outcome === 'correct' && item.step === 4) return { deck: { items: d.items.filter((i) => i !== item), mastered: d.mastered + 1 }, next: 'mastered' };
  const step = (outcome === 'correct' ? item.step + 1 : 1) as ReviewStep;
  const days = REVIEW_DAYS[step - 1];
  return { deck: { ...d, items: d.items.map((i) => (i === item ? { ...i, step, due: today + days, seen } : i)) }, next: days };
}

export const dropItem = (d: ReviewDeck, key: string): ReviewDeck => ({ ...d, items: d.items.filter((i) => reviewKey(i) !== key) });

const SEED_LETTERS = '0123456789abcdefghijkmnpqrstuvwxyz';

/**
 * A new puzzle for an item: the same structure with different details if one
 * turns up among 40 valid candidates, otherwise any other puzzle from that
 * generator (`same: false`, shown as "a similar puzzle"). Null when the
 * generator no longer exists or gives nothing new.
 */
export function reviewPuzzle(item: ReviewItem, rng: Rng, opts: { maxMs?: number; clock?: () => number } = {}): { puzzle: Puzzle; same: boolean } | null {
  const def = getGenerator(item.generator);
  if (!def || (def.minDifficulty ?? 1) > item.difficulty) return null;
  const clock = opts.clock ?? (() => performance.now());
  const start = clock();
  let similar: Puzzle | null = null;
  let valid = 0;
  for (let tries = 0; tries < 400 && valid < REVIEW_CANDIDATES; tries++) {
    let seed = 'r';
    for (let i = 0; i < 10; i++) seed += SEED_LETTERS[rng.int(0, SEED_LETTERS.length - 1)];
    let p: Puzzle;
    try {
      p = buildPuzzle(def, seed, item.difficulty);
    } catch {
      continue;
    }
    valid++;
    if (p.fingerprint.key !== item.seen) {
      if (p.fingerprint.structure === item.structure) return { puzzle: p, same: true };
      similar ??= p;
    }
    // slow generators: once there is something to play, stop looking after a moment
    if (similar && clock() - start > (opts.maxMs ?? 1500)) break;
  }
  return similar && { puzzle: similar, same: false };
}

export function sanitizeReview(raw: unknown): ReviewDeck | null {
  if (!isObj(raw)) return null;
  const items: ReviewItem[] = [];
  const keys = new Set<string>();
  for (const x of Array.isArray(raw.items) ? raw.items : []) {
    if (!isObj(x) || typeof x.generator !== 'string' || !x.generator || x.generator.length > 60 || typeof x.structure !== 'string' || x.structure.length > 400) continue;
    if (!ALL_CATEGORIES.includes(x.category as Category) || ![1, 2, 3, 4].includes(x.difficulty as number) || !Number.isInteger(x.due) || (x.due as number) < 0) continue;
    const item: ReviewItem = {
      generator: x.generator,
      structure: x.structure,
      category: x.category as Category,
      difficulty: x.difficulty as Difficulty,
      due: int(x.due),
      step: int(x.step, 1, 1, 4) as ReviewStep,
      seen: str(x.seen, 40),
    };
    if (keys.has(reviewKey(item))) continue;
    keys.add(reviewKey(item));
    items.push(item);
  }
  return { items: items.slice(-MAX_REVIEWS), mastered: int(raw.mastered) };
}
