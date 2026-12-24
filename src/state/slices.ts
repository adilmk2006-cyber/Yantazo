/**
 * The one list of everything MINDVAULT saves. GameContext loads and stores
 * these keys and the backup exports and imports them, so a key added here is
 * persisted, sanitised, reset and backed up without touching anything else.
 */
import type { HistoryEntry } from '../engine/diversity';
import type { DeckState } from '../engine/wording';
import type { Challenge } from './challenges';
import { sanitizeChallenges } from './challenges';
import type { HeistStore } from './heistPlay';
import { emptyHeists, sanitizeHeists } from './heistPlay';
import type { Profile } from './progress';
import { emptyProfile, sanitizeProfile } from './progress';
import type { ReviewDeck } from './review';
import { emptyReview, sanitizeReview } from './review';
import type { AppMeta, CaseProgress, DailyRecord, RecentPuzzle, SavedPuzzle, SessionSummary, Settings } from './stores';
import { DEFAULT_SETTINGS, emptyMeta, sanitizeCases, sanitizeDaily, sanitizeDecks, sanitizeHistory, sanitizeMeta, sanitizeRecent, sanitizeSaved, sanitizeSessions, sanitizeSettings } from './stores';

export interface Slices {
  settings: Settings;
  profile: Profile;
  history: HistoryEntry[];
  recent: RecentPuzzle[];
  saved: SavedPuzzle[];
  sessions: SessionSummary[];
  daily: DailyRecord[];
  cases: Record<string, CaseProgress>;
  decks: Record<string, DeckState>;
  heists: HeistStore;
  challenges: Challenge[];
  review: ReviewDeck;
  meta: AppMeta;
}
export type SliceKey = keyof Slices;

export interface SliceDef<T> {
  empty(): T;
  /** Repairs a stored or imported value; null means "unusable, start empty". */
  sanitize(raw: unknown): T | null;
}

export const SLICES: { readonly [K in SliceKey]: SliceDef<Slices[K]> } = {
  settings: { empty: () => ({ ...DEFAULT_SETTINGS }), sanitize: sanitizeSettings },
  profile: { empty: () => emptyProfile(), sanitize: sanitizeProfile },
  history: { empty: () => [], sanitize: sanitizeHistory },
  recent: { empty: () => [], sanitize: sanitizeRecent },
  saved: { empty: () => [], sanitize: sanitizeSaved },
  sessions: { empty: () => [], sanitize: sanitizeSessions },
  daily: { empty: () => [], sanitize: sanitizeDaily },
  cases: { empty: () => ({}), sanitize: sanitizeCases },
  decks: { empty: () => ({}), sanitize: sanitizeDecks },
  heists: { empty: emptyHeists, sanitize: sanitizeHeists },
  challenges: { empty: () => [], sanitize: sanitizeChallenges },
  review: { empty: emptyReview, sanitize: sanitizeReview },
  meta: { empty: emptyMeta, sanitize: sanitizeMeta },
};

export const SLICE_KEYS = Object.keys(SLICES) as SliceKey[];

/** Reads one slice out of a bag of raw values: sanitised, or empty when missing or unusable. */
export function cleanSlice<K extends SliceKey>(key: K, raw: unknown): Slices[K] {
  const def: SliceDef<Slices[K]> = SLICES[key];
  if (raw === undefined || raw === null) return def.empty();
  try {
    return def.sanitize(raw) ?? def.empty();
  } catch {
    return def.empty();
  }
}

export function cleanSlices(raw: Record<string, unknown>): Slices {
  const out = {} as Record<SliceKey, unknown>;
  for (const k of SLICE_KEYS) out[k] = cleanSlice(k, Object.hasOwn(raw, k) ? raw[k] : undefined);
  return out as unknown as Slices;
}
