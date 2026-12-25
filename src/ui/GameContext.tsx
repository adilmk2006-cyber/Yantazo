/**
 * Global game state with persistence. Each slice is saved to localStorage
 * (via the defensive wrapper) whenever it changes; storage failures are shown
 * as a non-blocking notice and never interrupt play.
 */
import type { Challenge } from '../state/challenges';
import { putChallenge } from '../state/challenges';
import type { HeistRecord, HeistStore } from '../state/heistPlay';
import { heistOpened, putHeist } from '../state/heistPlay';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { HistoryEntry } from '../engine/diversity';
import type { DeckProvider } from '../engine/wording';
import { drawFromDeck } from '../engine/wording';
import { randomSeed } from '../engine/rng';
import { historyEntryFor, pushHistory } from '../engine/diversity';
import type { Puzzle, PuzzleRef } from '../engine/types';
import type { AchievementDef, AttemptRecord, Profile, RecordResult } from '../state/progress';
import { checkAchievements, dayNumber, levelFor, recordAttempt, recordDailyCompletion, rollProfile } from '../state/progress';
import type { ReviewDeck, ReviewResult } from '../state/review';
import { addMistake, dropItem, isMistake, reviewed } from '../state/review';
import type { SliceKey, Slices } from '../state/slices';
import { SLICES, SLICE_KEYS } from '../state/slices';
import { hasActivity } from '../state/tour';
import { clearAll, lastStorageError, load, onQuotaPressure, save, storageIsPersistent } from '../state/storage';
import type { AppMeta, CaseProgress, DailyRecord, RecentPuzzle, SavedPuzzle, SessionSummary, Settings } from '../state/stores';
import { listenForInteraction, playSound, setSoundPrefs } from './sound';
import { LIMITS, MAX_DECKS, dailyComplete, emptyCaseProgress, pushBounded, refKey } from '../state/stores';

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: 'success' | 'info' | 'warning';
}

interface GameState {
  settings: Settings;
  setSettings(s: Partial<Settings>): void;
  profile: Profile;
  history: HistoryEntry[];
  recent: RecentPuzzle[];
  saved: SavedPuzzle[];
  sessions: SessionSummary[];
  daily: DailyRecord[];
  cases: Record<string, CaseProgress>;
  record(rec: AttemptRecord, puzzle: Puzzle | null): RecordResult;
  noteShown(puzzle: Puzzle): void;
  toggleSave(p: Puzzle): boolean;
  isSaved(ref: PuzzleRef): boolean;
  removeSaved(ref: PuzzleRef): void;
  addSession(s: SessionSummary): void;
  setDailyResult(date: string, index: number, outcome: DailyRecord['results'][number], size: number, xp: number, detail?: { hints: number; timeMs: number }): void;
  /** Stores the day's refs the first time it is opened, and which of them an update retired. */
  openDaily(date: string, refs: PuzzleRef[], retired: number[]): void;
  updateCase(id: string, fn: (c: CaseProgress) => CaseProgress): void;
  /** Vault Heist records (Phase 5B): the newest twelve weekly heists and one practice heist. */
  heists: HeistStore;
  saveHeist(h: HeistRecord): void;
  /** Applies the final-lock reward for an opened heist (bonus XP, counters, achievements). */
  rewardHeist(h: HeistRecord, streak: number): { xp: number; unlocked: AchievementDef[] };
  /** Friendly challenges (Phase 9.4): the last 20 sent or received. */
  challenges: Challenge[];
  saveChallenge(c: Challenge): void;
  /** Mistakes waiting to come back (Phase 9.6). */
  review: ReviewDeck;
  /** Moves an item after its review puzzle and says when it comes back. */
  finishReview(key: string, outcome: AttemptRecord['outcome'], puzzle: Puzzle): ReviewResult['next'];
  dropReview(key: string): void;
  mysterySolved(perfect: boolean, firstTime: boolean): void;
  resetHistory(): void;
  /** Deals authored-pool items without repeats; pass to generatePuzzle as `decks`. */
  decks: DeckProvider;
  resetAll(): void;
  /** Everything that is saved, as it stands now (for a backup). */
  snapshot(): Slices;
  /** Replaces all progress with imported data. */
  replaceAll(data: Slices): void;
  meta: AppMeta;
  /** Notes that a backup was exported, or that the reminder was dismissed. */
  noteBackup(kind: 'saved' | 'dismissed'): void;
  setMeta(m: Partial<AppMeta>): void;
  toasts: Toast[];
  pushToast(t: Omit<Toast, 'id'>): void;
  dismissToast(id: number): void;
  storageWarning: string | null;
  persistent: boolean;
}

const Ctx = createContext<GameState | null>(null);

export function useGame(): GameState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGame outside GameProvider');
  return v;
}

/** One saved slice: loaded through its sanitiser, stored again whenever it changes. */
function usePersisted<K extends SliceKey>(key: K, onFail: () => void) {
  const [value, setValue] = useState<Slices[K]>(() => load<Slices[K]>(key, SLICES[key].empty(), SLICES[key].sanitize));
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!save(key, value)) onFail();
  }, [key, value, onFail]);
  return [value, setValue] as const;
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const onFail = useCallback(() => setStorageWarning(lastStorageError() ?? 'Saving failed; progress is kept for this session only.'), []);
  const [settings, setSettingsState] = usePersisted('settings', onFail);
  const [profile, setProfile] = usePersisted('profile', onFail);
  const [history, setHistory] = usePersisted('history', onFail);
  const [recent, setRecent] = usePersisted('recent', onFail);
  const [saved, setSaved] = usePersisted('saved', onFail);
  const [sessions, setSessions] = usePersisted('sessions', onFail);
  const [daily, setDaily] = usePersisted('daily', onFail);
  const [cases, setCases] = usePersisted('cases', onFail);
  const [deckState, setDeckState] = usePersisted('decks', onFail);
  const [heists, setHeists] = usePersisted('heists', onFail);
  const [challenges, setChallenges] = usePersisted('challenges', onFail);
  const [review, setReview] = usePersisted('review', onFail);
  const [meta, setMetaState] = usePersisted('meta', onFail);
  const heistsRef = useRef(heists);
  heistsRef.current = heists;
  const deckRef = useRef(deckState);
  deckRef.current = deckState;
  const decks = useMemo<DeckProvider>(
    () => ({
      draw(id, size, version) {
        const { index, state } = drawFromDeck(deckRef.current[id], size, version, () => randomSeed(10));
        const ids = Object.keys(deckRef.current).filter((k) => k !== id);
        const kept = Object.fromEntries(ids.slice(-(MAX_DECKS - 1)).map((k) => [k, deckRef.current[k]]));
        deckRef.current = { ...kept, [id]: state };
        setDeckState(deckRef.current);
        return index;
      },
    }),
    [setDeckState],
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(1);

  // Under quota pressure, trim the largest optional collections first.
  useEffect(() => {
    onQuotaPressure(() => {
      setRecent((r) => r.slice(-30));
      setSessions((s) => s.slice(-10));
      setHistory((h) => h.slice(-80));
    });
  }, [setRecent, setSessions, setHistory]);

  const pushToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = toastId.current++;
    setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 5200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((x) => x.id !== id)), []);

  const announce = useCallback(
    (unlocked: AchievementDef[]) => {
      if (unlocked.length) playSound('achievement');
      for (const a of unlocked) pushToast({ title: `Achievement unlocked: ${a.name}`, body: a.description, tone: 'success' });
    },
    [pushToast],
  );

  /** XP from outside the puzzles: says how much, and whether it was enough for a new level. */
  const rewarded = useCallback(
    (title: string, before: number, after: number) => {
      if (after > before) playSound('xp');
      pushToast({ title, body: after > before ? `+${after - before} XP` : undefined, tone: 'success' });
      if (levelFor(after).level <= levelFor(before).level) return;
      playSound('levelUp');
      pushToast({ title: 'Level up!', body: 'Your practice level increased.', tone: 'success' });
    },
    [pushToast],
  );

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const reviewRef = useRef(review);
  reviewRef.current = review;
  const putReview = useCallback(
    (d: ReviewDeck) => {
      reviewRef.current = d;
      setReview(d);
    },
    [setReview],
  );
  const reviewOn = useRef(settings.reviewMistakes);
  reviewOn.current = settings.reviewMistakes;
  const finishReview = useCallback(
    (key: string, outcome: AttemptRecord['outcome'], puzzle: Puzzle) => {
      const r = reviewed(reviewRef.current, key, outcome, puzzle.fingerprint.key, dayNumber());
      putReview(r.deck);
      return r.next;
    },
    [putReview],
  );
  const dropReview = useCallback((key: string) => putReview(dropItem(reviewRef.current, key)), [putReview]);

  const record = useCallback(
    (rec: AttemptRecord, puzzle: Puzzle | null): RecordResult => {
      const res = recordAttempt(profileRef.current, rec);
      profileRef.current = res.profile;
      setProfile(res.profile);
      if (res.xp > 0) playSound('xp');
      if (res.levelUp) playSound('levelUp');
      announce(res.unlocked);
      if (puzzle && reviewOn.current && isMistake(rec)) putReview(addMistake(reviewRef.current, puzzle, dayNumber()));
      if (res.levelUp) pushToast({ title: 'Level up!', body: 'Your practice level increased.', tone: 'success' });
      if (res.adaptive) {
        const up = res.adaptive.to > res.adaptive.from;
        pushToast({ title: up ? 'Difficulty increased' : 'Difficulty eased', body: `Adaptive ${rec.category} difficulty is now tier ${res.adaptive.to}.`, tone: 'info' });
      }
      if (rec.outcome !== 'skipped' || puzzle) {
        setRecent((r) =>
          pushBounded(
            r,
            {
              ref: rec.ref,
              title: rec.title,
              family: rec.family,
              category: rec.category,
              outcome: rec.outcome,
              hintsUsed: rec.hintsUsed,
              timeMs: rec.timeMs,
              at: Date.now(),
              replay: rec.replay,
              ...(rec.mode === 'heist' ? { mode: 'heist' as const } : {}),
            },
            LIMITS.recentPuzzles,
          ),
        );
      }
      return res;
    },
    [announce, pushToast, setProfile, setRecent, putReview],
  );

  const noteShown = useCallback((p: Puzzle) => setHistory((h) => pushHistory(h, historyEntryFor(p))), [setHistory]);

  const isSaved = useCallback((ref: PuzzleRef) => saved.some((s) => refKey(s.ref) === refKey(ref)), [saved]);

  const toggleSave = useCallback(
    (p: Puzzle) => {
      const ref = { generator: p.generator, version: p.version, difficulty: p.difficulty, seed: p.seed };
      const exists = saved.some((s) => refKey(s.ref) === refKey(ref));
      if (exists) {
        setSaved((s) => s.filter((x) => refKey(x.ref) !== refKey(ref)));
        return false;
      }
      setSaved((s) => pushBounded(s, { ref, title: p.title, family: p.family, category: p.category, savedAt: Date.now() }, LIMITS.saved));
      const next = { ...profileRef.current, saved: profileRef.current.saved + 1 };
      const unlocked = checkAchievements(next);
      profileRef.current = next;
      setProfile(next);
      announce(unlocked);
      return true;
    },
    [saved, setSaved, setProfile, announce],
  );

  const removeSaved = useCallback((ref: PuzzleRef) => setSaved((s) => s.filter((x) => refKey(x.ref) !== refKey(ref))), [setSaved]);
  const addSession = useCallback((s: SessionSummary) => setSessions((list) => pushBounded(list, s, LIMITS.sessions)), [setSessions]);

  const saveHeist = useCallback(
    (h: HeistRecord) => {
      const next = putHeist(heistsRef.current, h);
      heistsRef.current = next;
      setHeists(next);
    },
    [setHeists],
  );
  const rewardHeist = useCallback(
    (h: HeistRecord, streak: number) => {
      const before = profileRef.current.xp;
      const r = heistOpened(profileRef.current, h, streak);
      profileRef.current = r.profile;
      setProfile(r.profile);
      playSound('vault');
      rewarded('Vault opened', before, r.profile.xp);
      announce(r.unlocked);
      return { xp: r.xp, unlocked: r.unlocked };
    },
    [setProfile, announce, rewarded],
  );

  const saveChallenge = useCallback((c: Challenge) => setChallenges((l) => putChallenge(l, c)), [setChallenges]);

  const dailyRef = useRef(daily);
  dailyRef.current = daily;

  const setDailyResult = useCallback(
    (date: string, index: number, outcome: DailyRecord['results'][number], size: number, xp: number, detail?: { hints: number; timeMs: number }) => {
      const list = dailyRef.current;
      const existing: DailyRecord = list.find((d) => d.date === date) ?? { date, results: new Array(size).fill(null), completed: false, xp: 0 };
      if (existing.results[index]) return; // only the first result of the day counts
      const results = existing.results.slice();
      results[index] = outcome;
      const marks = results.map((_, i) => (i === index ? (detail ? { h: detail.hints, t: Math.round(detail.timeMs / 1000) } : null) : (existing.detail?.[i] ?? null)));
      const completed = dailyComplete({ results, retired: existing.retired });
      const next = pushBounded(
        list.filter((d) => d.date !== date),
        { ...existing, results, completed, xp: existing.xp + xp, detail: marks },
        LIMITS.dailyDays,
      );
      dailyRef.current = next;
      setDaily(next);
      if (completed && !existing.completed) {
        const { profile: p, unlocked } = recordDailyCompletion(profileRef.current, date);
        profileRef.current = p;
        setProfile(p);
        pushToast({ title: 'Daily challenge complete', body: `Daily streak: ${p.daily.streak}`, tone: 'success' });
        announce(unlocked);
      }
    },
    [setDaily, setProfile, pushToast, announce],
  );

  const openDaily = useCallback(
    (date: string, refs: PuzzleRef[], retired: number[]) => {
      const list = dailyRef.current;
      const existing = list.find((d) => d.date === date);
      const sameRetired = (a: number[] = [], b: number[] = []) => a.length === b.length && a.every((i) => b.includes(i));
      if (existing?.refs && sameRetired(existing.retired, retired)) return;
      const base: DailyRecord = existing ?? { date, results: new Array(refs.length).fill(null), completed: false, xp: 0 };
      const rec: DailyRecord = { ...base, refs: base.refs ?? refs, retired: [...new Set([...(base.retired ?? []), ...retired])].sort((a, b) => a - b) };
      if (!rec.retired!.length) delete rec.retired;
      const next = pushBounded(
        list.filter((d) => d.date !== date),
        rec,
        LIMITS.dailyDays,
      );
      dailyRef.current = next;
      setDaily(next);
    },
    [setDaily],
  );

  const updateCase = useCallback((id: string, fn: (c: CaseProgress) => CaseProgress) => setCases((all) => ({ ...all, [id]: fn(all[id] ?? emptyCaseProgress()) })), [setCases]);

  const mysterySolved = useCallback(
    (perfect: boolean, firstTime: boolean) => {
      const p = { ...profileRef.current };
      const before = p.xp;
      if (firstTime) p.mysteriesSolved = Math.min(99, p.mysteriesSolved + 1);
      if (perfect) p.mysteriesPerfect += 1;
      p.xp += firstTime ? 150 : 30;
      const unlocked = checkAchievements(p);
      profileRef.current = p;
      setProfile(p);
      rewarded('Mystery solved', before, p.xp);
      announce(unlocked);
    },
    [setProfile, announce, rewarded],
  );

  // sound follows the settings, and waits for the first press or key
  useEffect(() => setSoundPrefs(settings), [settings]);
  useEffect(() => listenForInteraction(), []);

  const setSettings = useCallback((s: Partial<Settings>) => setSettingsState((prev) => ({ ...prev, ...s })), [setSettingsState]);
  // Anti-repetition memory: the structural history and the authored-pool decks.
  const resetHistory = useCallback(() => {
    setHistory([]);
    deckRef.current = {};
    setDeckState({});
  }, [setHistory, setDeckState]);
  /** Every slice's value and setter; the type makes a missing key a compile error. */
  const all: { [K in SliceKey]: readonly [Slices[K], (v: Slices[K]) => void] } = {
    settings: [settings, setSettingsState],
    profile: [profile, setProfile],
    history: [history, setHistory],
    recent: [recent, setRecent],
    saved: [saved, setSaved],
    sessions: [sessions, setSessions],
    daily: [daily, setDaily],
    cases: [cases, setCases],
    decks: [deckState, setDeckState],
    heists: [heists, setHeists],
    challenges: [challenges, setChallenges],
    review: [review, setReview],
    meta: [meta, setMetaState],
  };
  const allRef = useRef(all);
  allRef.current = all;
  /** Replaces everything, in storage and in memory, so no older state is left to overwrite it. */
  const replaceAll = useCallback(
    (data: Slices) => {
      clearAll();
      let ok = true;
      const put = <K extends SliceKey>(k: K) => {
        ok = save(k, data[k]) && ok;
        allRef.current[k][1](data[k]);
      };
      SLICE_KEYS.forEach(put);
      profileRef.current = data.profile;
      dailyRef.current = data.daily;
      heistsRef.current = data.heists;
      deckRef.current = data.decks;
      reviewRef.current = data.review;
      if (!ok) onFail();
    },
    [onFail],
  );
  const resetAll = useCallback(() => {
    const empty = {} as Record<SliceKey, unknown>;
    for (const k of SLICE_KEYS) empty[k] = SLICES[k].empty();
    replaceAll(empty as unknown as Slices);
    clearAll();
  }, [replaceAll]);
  const snapshot = useCallback((): Slices => {
    const out = {} as Record<SliceKey, unknown>;
    for (const k of SLICE_KEYS) out[k] = allRef.current[k][0];
    return out as unknown as Slices;
  }, []);
  const setMeta = useCallback((m: Partial<AppMeta>) => setMetaState((prev) => ({ ...prev, ...m })), [setMetaState]);
  const noteBackup = useCallback((kind: 'saved' | 'dismissed') => setMeta({ [kind === 'saved' ? 'backupDay' : 'reminderDay']: dayNumber() }), [setMeta]);

  // On each visit, and when the page comes back to the front on a later day: save the weeks and months that have finished.
  useEffect(() => {
    let last = -1;
    const visit = () => {
      const today = dayNumber();
      if (today === last || document.visibilityState === 'hidden') return;
      last = today;
      const p = rollProfile(profileRef.current);
      // a profile moved over today is stored at once, so the date in its "estimated" note stays put
      if (p === profileRef.current && p.estimatedBefore !== today) return;
      profileRef.current = p;
      setProfile({ ...p });
    };
    visit();
    document.addEventListener('visibilitychange', visit);
    return () => document.removeEventListener('visibilitychange', visit);
  }, [setProfile]);

  // The tour is offered on the first launch without any activity. Once offered it waits, also behind a shared puzzle, until it is finished or skipped.
  useEffect(() => {
    if (meta.tour === null) setMeta({ tour: hasActivity(snapshot()) ? 'done' : 'offer' });
  }, [meta.tour, setMeta, snapshot]);

  const value = useMemo<GameState>(
    () => ({
      settings,
      setSettings,
      profile,
      history,
      recent,
      saved,
      sessions,
      daily,
      cases,
      record,
      noteShown,
      toggleSave,
      isSaved,
      removeSaved,
      addSession,
      setDailyResult,
      openDaily,
      updateCase,
      heists,
      saveHeist,
      rewardHeist,
      challenges,
      saveChallenge,
      review,
      finishReview,
      dropReview,
      mysterySolved,
      resetHistory,
      decks,
      resetAll,
      snapshot,
      replaceAll,
      meta,
      noteBackup,
      setMeta,
      toasts,
      pushToast,
      dismissToast,
      storageWarning: storageWarning ?? (storageIsPersistent() ? null : 'Your browser is blocking local storage, so progress will not be kept after you close this tab.'),
      persistent: storageIsPersistent(),
    }),
    [
      settings,
      setSettings,
      profile,
      history,
      recent,
      saved,
      sessions,
      daily,
      cases,
      record,
      noteShown,
      toggleSave,
      isSaved,
      removeSaved,
      addSession,
      setDailyResult,
      openDaily,
      updateCase,
      heists,
      saveHeist,
      rewardHeist,
      challenges,
      saveChallenge,
      review,
      finishReview,
      dropReview,
      mysterySolved,
      resetHistory,
      decks,
      resetAll,
      snapshot,
      replaceAll,
      meta,
      noteBackup,
      setMeta,
      toasts,
      pushToast,
      dismissToast,
      storageWarning,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
