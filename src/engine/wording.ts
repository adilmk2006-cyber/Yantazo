/**
 * Wording variety and shuffled decks for authored pools.
 *
 * Wording. Each generator declares its own TITLES, PROMPTS (template
 * functions) and THEMES and picks among them with `variant(wording(rng), …)`.
 * The wording stream is a FORK of the puzzle's rng, so adding or changing a
 * phrasing never shifts the puzzle's own random choices.
 *
 *   const w = wording(rng);
 *   const title = variant(w, TITLES);
 *   const prompt = variant(w, PROMPTS)(name, target);
 *
 * Decks. Authored pools (classic riddles, lateral scenarios, cipher
 * plaintexts, pixel-art pictures …) are dealt from a shuffled deck so nothing
 * repeats until the whole pool has been seen. Only `{ seed, position,
 * version, size }` is stored per pool, never the list. The chosen index is
 * passed into generation inside the puzzle seed —
 * `deck:<pool>:<index>:<random>` — so a puzzle stays a pure function of its
 * reference and can be replayed exactly.
 */
import type { Rng } from './rng';
import { createRng } from './rng';

/** Independent stream for wording choices. */
export function wording(rng: Rng): Rng {
  return rng.fork('wording');
}

export function variant<T>(rng: Rng, list: readonly T[]): T {
  return rng.pick(list);
}

/* ------------------------------------------------------------------ */
/* Decks                                                                */
/* ------------------------------------------------------------------ */

export interface DeckSpec {
  /** Stable pool name, e.g. "riddle.classic". */
  pool: string;
  /** Bump when the pool's content or order changes: players start a fresh deck. */
  version: number;
  /** Number of items eligible at this difficulty (decks are kept per tier). */
  size(difficulty: number): number;
}

/** Deck id for a pool at one difficulty. */
export function deckId(pool: string, difficulty: number): string {
  return `${pool}.d${difficulty}`;
}

/** Seed carrying a deck index into generation. */
export function deckSeed(id: string, index: number, rand: string): string {
  return `deck:${id}:${index}:${rand}`;
}

/** Index encoded in a deck seed for this deck id, or undefined for ordinary seeds. */
export function deckIndexFromSeed(seed: string, id: string): number | undefined {
  const m = seed.match(/^deck:([a-z0-9._-]+):(\d+):/i);
  if (!m || m[1] !== id) return undefined;
  return Number(m[2]);
}

export interface DeckState {
  seed: string;
  position: number;
  version: number;
  size: number;
}

/** Permuted order of a deck. */
export function deckOrder(seed: string, size: number): number[] {
  return createRng(`deck|${seed}`).shuffle(Array.from({ length: size }, (_, i) => i));
}

/**
 * Deals the next index. A new deck starts when none exists, when the pool's
 * version or size changed, or when every card has been dealt.
 */
export function drawFromDeck(state: DeckState | undefined, size: number, version: number, freshSeed: () => string): { index: number; state: DeckState } {
  let s = state;
  if (!s || s.version !== version || s.size !== size || s.position >= size) s = { seed: freshSeed(), position: 0, version, size };
  const index = deckOrder(s.seed, size)[s.position];
  return { index, state: { ...s, position: s.position + 1 } };
}

/** Source of deck indices used by generatePuzzle (the UI keeps the state). */
export interface DeckProvider {
  draw(id: string, size: number, version: number): number;
}
