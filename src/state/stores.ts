/**
 * Persisted collections. Every list is bounded so storage use stays small no
 * matter how long someone plays. Puzzles are stored as references
 * (generator, version, difficulty, seed), never as full puzzle data.
 */
import type { Category, Difficulty, PuzzleRef } from '../engine/types';
import { ALL_CATEGORIES } from '../engine/types';
import type { HistoryEntry } from '../engine/diversity';
import { HISTORY_LIMITS } from '../engine/diversity';
import type { Outcome } from './progress';
import { isObject } from './storage';
import type { DeckState } from '../engine/wording';
import { int, num, record, str, strings } from './clean';
import { isMonthId, isWeekId } from './dates';

export const LIMITS = {
  recentPuzzles: 100,
  sessions: 30,
  saved: 100,
  dailyDays: 60,
  structural: HISTORY_LIMITS.total,
};

/* ---------------- settings ---------------- */

export interface Settings {
  reducedMotion: 'system' | 'on' | 'off';
  textSize: 'normal' | 'large' | 'xlarge';
  highContrast: boolean;
  /** Multiplies memorisation time in observation puzzles. */
  exposureMultiplier: number;
  /** Allow re-viewing the memorised scene (results recorded as practice). */
  observationPractice: boolean;
  confirmReveal: boolean;
  defaultHints: boolean;
  defaultTimed: boolean;
  timerSeconds: number;
  /** Phase 9.1: suggest a backup after every 30 days. */
  backupReminder: boolean;
  /** Phase 9.6: puzzles missed on the first attempt come back later as new ones of the same kind. */
  reviewMistakes: boolean;
  /** Phase 11.2: sound and vibration, off until the player turns them on. */
  sound: boolean;
  /** 0 to 100. */
  soundVolume: number;
  soundInterface: boolean;
  soundRewards: boolean;
  vibration: boolean;
  /** Phase 11.3: how the Murder Mysteries look. */
  mysteryStyle: 'vault' | 'parchment';
  /** Phase 11.4: colours that stay apart with a colour-vision deficiency. */
  palette: 'standard' | 'red-green' | 'blue-yellow';
}

export const DEFAULT_SETTINGS: Settings = {
  reducedMotion: 'system',
  textSize: 'normal',
  highContrast: false,
  exposureMultiplier: 1,
  observationPractice: false,
  confirmReveal: true,
  defaultHints: true,
  defaultTimed: false,
  timerSeconds: 120,
  backupReminder: true,
  reviewMistakes: true,
  sound: false,
  soundVolume: 50,
  soundInterface: true,
  soundRewards: true,
  vibration: false,
  mysteryStyle: 'vault',
  palette: 'standard',
};

export function sanitizeSettings(raw: unknown): Settings | null {
  if (!isObject(raw)) return null;
  // only known fields are kept, each one checked
  const one = <T>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
  const s: Settings = {
    reducedMotion: one(raw.reducedMotion, ['system', 'on', 'off'] as const, 'system'),
    textSize: one(raw.textSize, ['normal', 'large', 'xlarge'] as const, 'normal'),
    highContrast: !!raw.highContrast,
    exposureMultiplier: Math.min(3, Math.max(0.5, Number(raw.exposureMultiplier) || 1)),
    observationPractice: !!raw.observationPractice,
    confirmReveal: raw.confirmReveal !== false,
    defaultHints: raw.defaultHints !== false,
    defaultTimed: !!raw.defaultTimed,
    timerSeconds: Math.min(600, Math.max(20, Number(raw.timerSeconds) || 120)),
    backupReminder: raw.backupReminder !== false,
    reviewMistakes: raw.reviewMistakes !== false,
    // only an explicit yes turns these on
    sound: raw.sound === true,
    soundVolume: typeof raw.soundVolume === 'number' && Number.isFinite(raw.soundVolume) ? Math.round(Math.min(100, Math.max(0, raw.soundVolume))) : 50,
    soundInterface: raw.soundInterface !== false,
    soundRewards: raw.soundRewards !== false,
    vibration: raw.vibration === true,
    mysteryStyle: one(raw.mysteryStyle, ['vault', 'parchment'] as const, 'vault'),
    palette: one(raw.palette, ['standard', 'red-green', 'blue-yellow'] as const, 'standard'),
  };
  return s;
}

/* ---------------- recent puzzles (for the history screen) ---------------- */

export interface RecentPuzzle {
  ref: PuzzleRef;
  title: string;
  family: string;
  category: Category;
  outcome: Outcome;
  hintsUsed: number;
  timeMs: number;
  at: number;
  replay: boolean;
  /** Set for heist doors, which are never offered for a challenge. */
  mode?: 'heist';
}

export function pushBounded<T>(list: readonly T[], item: T, limit: number): T[] {
  const next = [...list, item];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

const OUTCOMES: readonly Outcome[] = ['correct', 'incorrect', 'revealed', 'skipped'];

/** A well-formed puzzle reference with bounded text (whether the generator still exists is checked when it is opened). */
export function isRef(x: unknown): x is PuzzleRef {
  return (
    isObject(x) &&
    typeof x.generator === 'string' &&
    x.generator.length <= 60 &&
    typeof x.seed === 'string' &&
    x.seed.length <= 120 &&
    typeof x.version === 'number' &&
    [1, 2, 3, 4].includes(x.difficulty as number)
  );
}
export const plainRef = (r: PuzzleRef): PuzzleRef => ({ generator: r.generator, version: r.version, difficulty: r.difficulty, seed: r.seed });
const isCategory = (c: unknown): c is Category => ALL_CATEGORIES.includes(c as Category);

export function sanitizeRecent(raw: unknown): RecentPuzzle[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((x): x is Record<string, unknown> & { ref: PuzzleRef; category: Category } => isObject(x) && isRef(x.ref) && isCategory(x.category) && OUTCOMES.includes(x.outcome as Outcome))
    .map((x) => ({
      ref: plainRef(x.ref),
      title: str(x.title, 160, 'Puzzle'),
      family: str(x.family, 80),
      category: x.category,
      outcome: x.outcome as Outcome,
      hintsUsed: int(x.hintsUsed, 0, 0, 3),
      timeMs: num(x.timeMs),
      at: num(x.at),
      replay: !!x.replay,
      ...(x.mode === 'heist' ? { mode: 'heist' as const } : {}),
    }))
    .slice(-LIMITS.recentPuzzles);
}

export function sanitizeHistory(raw: unknown): HistoryEntry[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((e): e is Record<string, unknown> => isObject(e) && typeof e.k === 'string' && typeof e.s === 'string' && isCategory(e.c))
    .map((e) => ({
      k: str(e.k, 400),
      s: str(e.s, 400),
      g: str(e.g, 60),
      c: e.c as Category,
      d: ([1, 2, 3, 4].includes(e.d as number) ? e.d : 1) as Difficulty,
      v: num(e.v, 1),
      seed: str(e.seed, 120),
      f: strings(e.f, HISTORY_LIMITS.featuresPerEntry),
      t: num(e.t),
    }))
    .slice(-LIMITS.structural);
}

/* ---------------- saved puzzles ---------------- */

export interface SavedPuzzle {
  ref: PuzzleRef;
  title: string;
  family: string;
  category: Category;
  savedAt: number;
}

export function sanitizeSaved(raw: unknown): SavedPuzzle[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((x): x is Record<string, unknown> & { ref: PuzzleRef; category: Category } => isObject(x) && isRef(x.ref) && isCategory(x.category))
    .map((x) => ({ ref: plainRef(x.ref), title: str(x.title, 160, 'Puzzle'), family: str(x.family, 80), category: x.category, savedAt: num(x.savedAt) }))
    .slice(-LIMITS.saved);
}

export function refKey(r: PuzzleRef): string {
  return `${r.generator}~${r.version}~${r.difficulty}~${r.seed}`;
}

/* ---------------- sessions ---------------- */

export interface SessionSummary {
  id: string;
  mode: 'endless' | 'wing' | 'daily' | 'saved';
  startedAt: number;
  endedAt: number;
  categories: Category[];
  difficulty: Difficulty | 'adaptive';
  timed: boolean;
  hints: boolean;
  counts: Record<Outcome, number>;
  xp: number;
}

const SESSION_MODES: readonly SessionSummary['mode'][] = ['endless', 'wing', 'daily', 'saved'];

export function sanitizeSessions(raw: unknown): SessionSummary[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((x): x is Record<string, unknown> & { id: string; counts: Record<string, unknown> } => isObject(x) && typeof x.id === 'string' && isObject(x.counts))
    .map((x) => ({
      id: str(x.id, 60),
      mode: SESSION_MODES.includes(x.mode as SessionSummary['mode']) ? (x.mode as SessionSummary['mode']) : 'endless',
      startedAt: num(x.startedAt),
      endedAt: num(x.endedAt),
      categories: Array.isArray(x.categories) ? [...new Set(x.categories.filter(isCategory))] : [],
      difficulty: [1, 2, 3, 4].includes(x.difficulty as number) ? (x.difficulty as Difficulty) : ('adaptive' as const),
      timed: !!x.timed,
      hints: x.hints !== false,
      counts: { correct: int(x.counts.correct), incorrect: int(x.counts.incorrect), revealed: int(x.counts.revealed), skipped: int(x.counts.skipped) },
      xp: num(x.xp),
    }))
    .filter((x) => x.categories.length > 0)
    .slice(-LIMITS.sessions);
}

/* ---------------- daily challenge ---------------- */

export interface DailyRecord {
  date: string;
  /** index → outcome for each of the day's puzzles */
  results: (Outcome | null)[];
  completed: boolean;
  xp: number;
  /**
   * The day's puzzles, stored when the day is first opened so that later app
   * updates cannot change them. Records saved before this field existed have none.
   */
  refs?: PuzzleRef[];
  /** Indices of stored refs that an update retired: shown as retired, never counted. */
  retired?: number[];
  /** Hints and whole seconds of each result (Phase 9.4), for challenges and share cards. */
  detail?: ({ h: number; t: number } | null)[];
}

const cleanDetail = (d: Record<string, unknown>) => ({ h: int(d.h, 0, 0, 3), t: int(d.t, 0, 0, 86_400) });

export function sanitizeDaily(raw: unknown): DailyRecord[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((x) => isObject(x) && typeof x.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Array.isArray(x.results))
    .map((x) => {
      const results = (x.results as unknown[]).slice(0, 20).map((r) => (OUTCOMES.includes(r as Outcome) ? (r as Outcome) : null));
      const rec: DailyRecord = { date: x.date as string, results, completed: !!x.completed, xp: Number.isFinite(x.xp) ? (x.xp as number) : 0 };
      if (Array.isArray(x.refs) && x.refs.length === results.length && x.refs.every(isRef)) rec.refs = (x.refs as PuzzleRef[]).map(plainRef);
      if (Array.isArray(x.retired)) rec.retired = [...new Set((x.retired as unknown[]).filter((i): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < results.length))];
      if (Array.isArray(x.detail)) rec.detail = results.map((_, i) => (isObject((x.detail as unknown[])[i]) ? cleanDetail((x.detail as Record<string, unknown>[])[i]) : null));
      return rec;
    })
    .slice(-LIMITS.dailyDays);
}

/** A day counts as completed when every puzzle that was not retired has a result (and at least one does). */
export function dailyComplete(rec: Pick<DailyRecord, 'results' | 'retired'>): boolean {
  const retired = rec.retired ?? [];
  return rec.results.some((r) => r !== null) && rec.results.every((r, i) => r !== null || retired.includes(i));
}

/* ---------------- murder mysteries ---------------- */

export interface Accusation {
  culprit: string;
  method: string | null;
  evidence: string | null;
  correct: boolean;
  methodCorrect: boolean;
  evidenceCorrect: boolean;
  at: number;
}

export interface CaseProgress {
  inspected: string[];
  interviewed: string[];
  contradictions: string[];
  notes: Record<string, string>;
  board: string[];
  timelinePlaced: Record<string, string>;
  accusations: Accusation[];
  solved: boolean;
  revealed: boolean;
  /** first attempt result is kept separately from replays */
  firstResult: 'correct' | 'incorrect' | 'revealed' | null;
  replays: number;
  replayCorrect: number;
  /** true while re-investigating a case that was already solved or revealed */
  replaying: boolean;
  /** Phase 7: evidence shown to suspects, as "suspectId:evidenceId" (older saves have none). */
  presented: string[];
}

export function emptyCaseProgress(): CaseProgress {
  return {
    inspected: [],
    interviewed: [],
    contradictions: [],
    notes: {},
    board: [],
    timelinePlaced: {},
    accusations: [],
    solved: false,
    revealed: false,
    firstResult: null,
    replays: 0,
    replayCorrect: 0,
    replaying: false,
    presented: [],
  };
}

const FIRST: readonly CaseProgress['firstResult'][] = ['correct', 'incorrect', 'revealed'];

export function sanitizeCases(raw: unknown): Record<string, CaseProgress> | null {
  if (!isObject(raw)) return null;
  const text = (max: number) => (v: unknown) => (typeof v === 'string' ? str(v, max) : null);
  const nameOrNull = (v: unknown) => (typeof v === 'string' ? str(v, 80) : null);
  return record(
    raw,
    60,
    (v): CaseProgress | null =>
      isObject(v)
        ? {
            inspected: strings(v.inspected, 100),
            interviewed: strings(v.interviewed, 100),
            contradictions: strings(v.contradictions, 100),
            notes: record(v.notes, 200, text(4000)),
            board: strings(v.board, 200),
            timelinePlaced: record(v.timelinePlaced, 200, text(120)),
            accusations: (Array.isArray(v.accusations) ? v.accusations : [])
              .filter((a): a is Record<string, unknown> => isObject(a) && typeof a.culprit === 'string')
              .map((a) => ({
                culprit: str(a.culprit, 200),
                method: nameOrNull(a.method),
                evidence: nameOrNull(a.evidence),
                correct: !!a.correct,
                methodCorrect: !!a.methodCorrect,
                evidenceCorrect: !!a.evidenceCorrect,
                at: num(a.at),
              }))
              .slice(-20),
            solved: !!v.solved,
            revealed: !!v.revealed,
            firstResult: FIRST.includes(v.firstResult as CaseProgress['firstResult']) ? (v.firstResult as CaseProgress['firstResult']) : null,
            replays: int(v.replays),
            replayCorrect: int(v.replayCorrect),
            replaying: !!v.replaying,
            presented: strings(v.presented, 200).filter((x) => x.includes(':')),
          }
        : null,
    60,
  );
}

/* ---------------- shuffled decks for authored pools ---------------- */

export const MAX_DECKS = 40;

/** Deck state per pool and tier: only a seed and a position are stored, never the list. */
export function sanitizeDecks(raw: unknown): Record<string, DeckState> | null {
  if (!isObject(raw)) return null;
  return record(raw, MAX_DECKS, (v): DeckState | null => {
    if (!isObject(v) || typeof v.seed !== 'string' || v.seed.length > 40) return null;
    const position = Number(v.position);
    const version = Number(v.version);
    const size = Number(v.size);
    if (![position, version, size].every((n) => Number.isInteger(n) && n >= 0) || size === 0 || position > size) return null;
    return { seed: v.seed, position, version, size };
  });
}

/* ---------------- app notes: reminders and one-off prompts (Phase 9) ---------------- */

export interface AppMeta {
  /** dayNumber() of the last exported backup, or null. */
  backupDay: number | null;
  /** dayNumber() on which the backup reminder was last dismissed, or null. */
  reminderDay: number | null;
  /** The newest week and month whose recap was dismissed ("2027-W03", "2027-01"). */
  recapWeek: string | null;
  recapMonth: string | null;
  /** The first-time tour (Phase 9.7): not decided yet, on offer, or finished or skipped. */
  tour: 'offer' | 'done' | null;
}
export const emptyMeta = (): AppMeta => ({ backupDay: null, reminderDay: null, recapWeek: null, recapMonth: null, tour: null });

export function sanitizeMeta(raw: unknown): AppMeta | null {
  if (!isObject(raw)) return null;
  const day = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 && (x as number) < 100_000 ? (x as number) : null);
  const id = (x: unknown, ok: (s: string) => boolean) => (typeof x === 'string' && ok(x) ? x : null);
  return {
    backupDay: day(raw.backupDay),
    reminderDay: day(raw.reminderDay),
    recapWeek: id(raw.recapWeek, isWeekId),
    recapMonth: id(raw.recapMonth, isMonthId),
    tour: raw.tour === 'offer' || raw.tour === 'done' ? raw.tour : null,
  };
}
