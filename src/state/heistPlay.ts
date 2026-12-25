/**
 * Phase 5B — playing a Vault Heist: the stored record, what each stage
 * outcome does, the final lock's attempts, the weekly streak and the rewards.
 * All pure: the UI passes times in.
 *
 * Rules (H3):
 *  - Stages unlock in order; each solved stage earns its key fragment.
 *  - A wrong answer trips the alarm: the stage moves to its next backup puzzle
 *    (at most two). Solving a backup still earns the fragment, marked "alarm
 *    tripped". If the last backup is also answered wrongly, the stage jams and
 *    can only be revealed.
 *  - Revealing gives the fragment and marks the heist as assisted. Skipping is
 *    not possible — every fragment is needed.
 *  - The final lock allows three attempts; after the third wrong one the
 *    vault seals and the heist ends unopened.
 *  - A weekly heist finished after its week is "late": it still opens, but it
 *    does not count towards the weekly streak.
 */
import type { Category, Difficulty, PuzzleRef } from '../engine/types';
import { ALL_CATEGORIES, CATEGORIES, WING_CATEGORIES } from '../engine/types';
import type { ComboClue, MetaAttempt, MetaDef, WordClue } from '../engine/heist/meta';
import { SHAPE_NAMES, checkMeta } from '../engine/heist/meta';
import type { ClueSpec } from '../engine/logic/positional';
import type { MapStyle } from '../engine/content/heistThemes';
import { HEIST_THEMES } from '../engine/content/heistThemes';
import type { HeistPlan } from './heist';
import { isWeekId, prevWeekId } from './heist';
import type { AchievementDef, Profile } from './progress';
import { BASE_XP, checkAchievements } from './progress';
import { isObj, num, strings } from './clean';
import { isRef, plainRef } from './stores';

export type StageStatus = 'locked' | 'open' | 'alarmed' | 'jammed' | 'solved' | 'revealed';

export interface StageResult {
  status: StageStatus;
  /** The puzzle in play: 0 = the stage puzzle, 1 and 2 = its backups. */
  current: number;
  /** The alarm tripped at least once. */
  alarm: boolean;
  hints: number;
  timeMs: number;
  /** A stored puzzle could not be rebuilt after an update, so a replacement stands in (said on screen). */
  swapped?: boolean;
}

export interface HeistRecord {
  id: string;
  practice: boolean;
  theme: MapStyle;
  stages: { door: string; category: Category; difficulty: Difficulty; ref: PuzzleRef; backups: PuzzleRef[] }[];
  meta: MetaDef;
  fragments: string[];
  results: StageResult[];
  metaAttempts: number;
  metaLog: string[];
  assisted: boolean;
  startedAt: number;
  completedAt: number | null;
  /** The final lock sealed after three wrong attempts. */
  sealed: boolean;
  /** Opened after its week ended: does not count towards the streak. */
  late: boolean;
}

export const META_ATTEMPTS = 3;
export const MAX_BACKUPS = 2;
export const WEEKLY_KEPT = 12;
/** The flat bonus for opening the final lock: 2 × the Mastermind base XP (halved for a practice heist, like other practice). */
export const HEIST_BONUS = 2 * BASE_XP[4];

/** A fresh record, stored the first time a heist is opened; from then on the stored refs and lock are used. */
export function startHeist(plan: HeistPlan, now: number): HeistRecord {
  return {
    id: plan.id,
    practice: plan.practice,
    theme: plan.theme,
    stages: plan.stages.map((s) => ({ door: s.door, category: s.category, difficulty: s.difficulty, ref: s.ref, backups: s.backups.slice(0, MAX_BACKUPS) })),
    meta: plan.meta,
    fragments: plan.fragments,
    results: plan.stages.map((_, i) => ({ status: i === 0 ? 'open' : 'locked', current: 0, alarm: false, hints: 0, timeMs: 0 })),
    metaAttempts: 0,
    metaLog: [],
    assisted: false,
    startedAt: now,
    completedAt: null,
    sealed: false,
    late: false,
  };
}

/** Every puzzle in the saved heists, backups included, and whether it has been attempted. */
export function heistPuzzles(store: HeistStore): { ref: PuzzleRef; tried: boolean }[] {
  return [...store.weekly, ...(store.practice ? [store.practice] : [])].flatMap((h) =>
    h.stages.flatMap((s, i) => [s.ref, ...s.backups].map((ref, k) => ({ ref, tried: k < h.results[i].current || (k === h.results[i].current && earned(h.results[i])) }))),
  );
}

export const earned = (r: StageResult) => r.status === 'solved' || r.status === 'revealed';
export const fragmentsEarned = (h: HeistRecord) => h.results.filter(earned).length;
export const allFragments = (h: HeistRecord) => h.results.every(earned);
/** The stage the player is on (the first not yet earned), or -1 when every fragment is in hand. */
export const currentStage = (h: HeistRecord) => h.results.findIndex((r) => !earned(r));

/** The puzzle a stage is on: its stored ref, or a backup. */
export const stageRef = (h: HeistRecord, i: number): PuzzleRef => {
  const s = h.stages[i];
  const c = h.results[i].current;
  return c === 0 ? s.ref : s.backups[c - 1];
};

/**
 * After an update a stored ref may no longer rebuild. Moves the stage on to the
 * first backup that does, marking it swapped. A category with a single family has
 * its backups from that family too, so an update can take all of them: the puzzles
 * still to come are then renewed (`renew` gives the ref in today's version), because
 * a door cannot be skipped. Returns null if that does not help either.
 */
export function ensurePlayable(h: HeistRecord, i: number, canBuild: (ref: PuzzleRef) => boolean, renew?: (ref: PuzzleRef) => PuzzleRef): HeistRecord | null {
  const r = h.results[i];
  for (let c = r.current; c <= h.stages[i].backups.length; c++) {
    const ref = c === 0 ? h.stages[i].ref : h.stages[i].backups[c - 1];
    if (canBuild(ref)) {
      if (c === r.current) return h;
      return withResult(h, i, { ...r, current: c, swapped: true });
    }
  }
  if (renew) {
    const s = h.stages[i];
    const stage = { ...s, ref: r.current === 0 ? renew(s.ref) : s.ref, backups: s.backups.map((b, k) => (k + 1 >= r.current ? renew(b) : b)) };
    const renewed = ensurePlayable({ ...h, stages: h.stages.map((x, j) => (j === i ? stage : x)) }, i, canBuild);
    return renewed && withResult(renewed, i, { ...renewed.results[i], swapped: true });
  }
  return null;
}

function withResult(h: HeistRecord, i: number, r: StageResult): HeistRecord {
  const results = h.results.map((x, j) => (j === i ? r : x));
  return { ...h, results };
}

export type StageOutcome = 'correct' | 'incorrect' | 'revealed';

/** Applies one answer on stage i. */
export function stageAnswered(h: HeistRecord, i: number, outcome: StageOutcome, hints: number, timeMs: number): HeistRecord {
  const r = h.results[i];
  if (earned(r) || r.status === 'locked') return h;
  if (r.status === 'jammed' && outcome !== 'revealed') return h;
  const base = { ...r, hints: r.hints + hints, timeMs: r.timeMs + timeMs };
  let next: StageResult;
  let assisted = h.assisted;
  if (outcome === 'correct') next = { ...base, status: 'solved' };
  else if (outcome === 'revealed') {
    next = { ...base, status: 'revealed' };
    assisted = true;
  } else if (r.current < h.stages[i].backups.length) next = { ...base, status: 'alarmed', alarm: true, current: r.current + 1 };
  else next = { ...base, status: 'jammed', alarm: true };
  let out = { ...withResult(h, i, next), assisted };
  if (earned(next) && i + 1 < out.results.length && out.results[i + 1].status === 'locked') out = withResult(out, i + 1, { ...out.results[i + 1], status: 'open' });
  return out;
}

/** One attempt at the final lock. */
export function lockAttempt(h: HeistRecord, a: MetaAttempt, now: number, currentWeek: string): { record: HeistRecord; ok: boolean; message: string } {
  if (!allFragments(h) || h.completedAt !== null || h.sealed) return { record: h, ok: false, message: 'The lock is not ready.' };
  const v = checkMeta(h.meta, a);
  const metaAttempts = h.metaAttempts + 1;
  if (v.ok) return { record: { ...h, metaAttempts, metaLog: [...h.metaLog, v.message], completedAt: now, late: !h.practice && h.id !== currentWeek }, ok: true, message: v.message };
  const sealed = metaAttempts >= META_ATTEMPTS;
  return { record: { ...h, metaAttempts, metaLog: [...h.metaLog, v.message], sealed }, ok: false, message: sealed ? `${v.message} The lock seals itself: this vault stays shut.` : v.message };
}

/* ---------------- results, streak, rewards ---------------- */

export interface HeistSummary {
  opened: boolean;
  stagesClean: number;
  alarms: number;
  reveals: number;
  hints: number;
  metaAttempts: number;
  timeMs: number;
}

export function heistSummary(h: HeistRecord): HeistSummary {
  return {
    opened: h.completedAt !== null,
    stagesClean: h.results.filter((r) => r.status === 'solved' && !r.alarm && r.hints === 0).length,
    alarms: h.results.filter((r) => r.alarm).length,
    reveals: h.results.filter((r) => r.status === 'revealed').length,
    hints: h.results.reduce((a, r) => a + r.hints, 0),
    metaAttempts: h.metaAttempts,
    timeMs: h.results.reduce((a, r) => a + r.timeMs, 0),
  };
}

export const isClean = (h: HeistRecord) => h.completedAt !== null && !h.practice && h.results.every((r) => r.status === 'solved' && !r.alarm && r.hints === 0);
export const isMasterThief = (h: HeistRecord) =>
  h.completedAt !== null && h.stages.some((s) => s.difficulty === 4 && CATEGORIES.includes(s.category)) && h.stages.some((s) => s.difficulty === 4 && WING_CATEGORIES.includes(s.category));

/** Weeks in a row with a weekly heist opened in its own week, ending this week (or last week, if this one is not opened yet). */
export function heistStreak(weekly: readonly HeistRecord[], currentWeek: string): number {
  const ok = new Set(weekly.filter((h) => !h.practice && h.completedAt !== null && !h.late).map((h) => h.id));
  let w = ok.has(currentWeek) ? currentWeek : prevWeekId(currentWeek);
  let n = 0;
  while (ok.has(w)) {
    n++;
    w = prevWeekId(w);
  }
  return n;
}

/** Applies the final-lock reward: the flat bonus as its own entry, the heist counters and achievements. */
export function heistOpened(prev: Profile, h: HeistRecord, streak: number): { profile: Profile; xp: number; unlocked: AchievementDef[] } {
  const p: Profile = JSON.parse(JSON.stringify(prev));
  const xp = h.practice ? HEIST_BONUS / 2 : HEIST_BONUS;
  p.xp += xp;
  p.heist = { ...p.heist };
  p.heist.opened++;
  if (isClean(h)) p.heist.clean++;
  if (isMasterThief(h)) p.heist.masterThief++;
  if (!h.practice) p.heist.bestStreak = Math.max(p.heist.bestStreak, streak);
  p.heist.bonusLog = [...(p.heist.bonusLog ?? []), { id: h.id, xp, at: h.completedAt ?? 0 }].slice(-20);
  const unlocked = checkAchievements(p);
  return { profile: p, xp, unlocked };
}

/* ---------------- storage ---------------- */

export interface HeistStore {
  weekly: HeistRecord[];
  practice: HeistRecord | null;
}
export const emptyHeists = (): HeistStore => ({ weekly: [], practice: null });

/** Stores a record: weekly ones by week (the newest twelve kept), one practice heist at a time. */
export function putHeist(store: HeistStore, h: HeistRecord): HeistStore {
  if (h.practice) return { ...store, practice: h };
  const weekly = [...store.weekly.filter((x) => x.id !== h.id), h].sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-WEEKLY_KEPT);
  return { ...store, weekly };
}

const STATUSES: StageStatus[] = ['locked', 'open', 'alarmed', 'jammed', 'solved', 'revealed'];
const PLAIN_CLUES = ['before', 'justBefore', 'adjacent', 'notAdjacent', 'end', 'notEnd', 'between'];
const PARAM_CLUES = ['at', 'notAt', 'gap', 'gapAfter'];
const text = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const below = (x: unknown, n: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < n;
const isPermutation = (x: unknown, n: number): x is number[] => Array.isArray(x) && x.length === n && x.every((v) => below(v, n)) && new Set(x).size === n;

/** Checks every field of a stored final lock (it may come from an imported file) and returns a clean copy. */
function cleanMeta(m: unknown, n: number): MetaDef | null {
  if (!isObj(m) || !Array.isArray(m.clues) || m.clues.length !== n || !m.clues.every(isObj)) return null;
  const clues = m.clues as Record<string, unknown>[];
  if (m.type === 'combo') {
    const base = m.symbols === 'digits' ? 10 : m.symbols === 'shapes' ? SHAPE_NAMES.length : 0;
    const length = m.length;
    if (!base || m.base !== base || (length !== 4 && length !== 5)) return null;
    const code = (x: unknown): x is number[] => Array.isArray(x) && x.length === length && x.every((v) => below(v, base));
    if (!code(m.answer)) return null;
    const ok = clues.every((c) => {
      switch (c.kind) {
        case 'tried':
          return code(c.guess) && below(c.exact, length + 1) && below(c.near, length + 1);
        case 'odd':
          return below(c.pos, length) && typeof c.odd === 'boolean';
        case 'sum':
          return below(c.total, 100);
        case 'distinct':
          return true;
        case 'is':
        case 'isnt':
          return below(c.pos, length) && below(c.sym, base);
        case 'greater':
          return below(c.a, length) && below(c.b, length);
        case 'count':
          return below(c.sym, base) && below(c.n, length + 1);
        default:
          return false;
      }
    });
    return ok ? { type: 'combo', symbols: m.symbols as 'digits' | 'shapes', base, length, clues: clues as unknown as ComboClue[], answer: m.answer } : null;
  }
  if (m.type === 'route') {
    const k = Array.isArray(m.rooms) ? m.rooms.length : 0;
    if (k < 5 || k > 6 || !(m.rooms as unknown[]).every((r) => text(r, 60)) || !isPermutation(m.answer, k)) return null;
    if (!Array.isArray(m.texts) || m.texts.length !== n || !m.texts.every((t) => text(t, 300))) return null;
    const ok = clues.every(
      (c) =>
        (PLAIN_CLUES.includes(c.kind as string) || (PARAM_CLUES.includes(c.kind as string) && below(c.param, k + 1))) &&
        Array.isArray(c.items) &&
        c.items.length > 0 &&
        c.items.length <= k &&
        c.items.every((v) => below(v, k)),
    );
    return ok ? { type: 'route', rooms: m.rooms as string[], clues: clues as unknown as ClueSpec[], texts: m.texts as string[], answer: m.answer } : null;
  }
  if (m.type === 'word') {
    const letters = (x: unknown, count: number) => typeof x === 'string' && new RegExp(`^[A-Z]{${count}}$`).test(x);
    if (!letters(m.answer, n) || !letters(m.word, n) || !Array.isArray(m.letters) || m.letters.length !== n || !m.letters.every((l) => letters(l, 1))) return null;
    if (!Array.isArray(m.doors) || m.doors.length !== n || !m.doors.every((d) => text(d, 60))) return null;
    const ok = clues.every((c) => {
      if (c.kind === 'first' || c.kind === 'last') return true;
      if (c.kind === 'nth') return below(c.k, n);
      return ['rightAfter', 'rightBefore', 'twoAfter', 'before', 'after', 'apart'].includes(c.kind as string) && below(c.ref, n);
    });
    return ok ? { type: 'word', word: m.word as string, letters: m.letters as string[], clues: clues as unknown as WordClue[], doors: m.doors as string[], answer: m.answer as string } : null;
  }
  return null;
}

function sanitizeRecord(x: unknown): HeistRecord | null {
  if (!isObj(x) || !text(x.id, 60)) return null;
  const stages = Array.isArray(x.stages) ? x.stages : null;
  const results = Array.isArray(x.results) ? x.results : null;
  if (!stages || !results || stages.length < 5 || stages.length > 7 || results.length !== stages.length) return null;
  const okStage = (s: unknown) =>
    isObj(s) &&
    isRef(s.ref) &&
    Array.isArray(s.backups) &&
    s.backups.length <= MAX_BACKUPS &&
    s.backups.every(isRef) &&
    text(s.door, 60) &&
    ALL_CATEGORIES.includes(s.category as Category) &&
    [1, 2, 3, 4].includes(s.difficulty as number);
  if (!stages.every(okStage)) return null;
  if (!results.every((r) => isObj(r) && STATUSES.includes(r.status as StageStatus) && typeof r.current === 'number' && r.current >= 0 && r.current <= MAX_BACKUPS)) return null;
  const meta = cleanMeta(x.meta, stages.length);
  if (!meta || !Array.isArray(x.fragments) || x.fragments.length !== stages.length || !x.fragments.every((f) => typeof f === 'string')) return null;
  if (!HEIST_THEMES.some((t) => t.id === x.theme)) return null;
  const practice = x.practice === true || !isWeekId(x.id);
  return {
    id: x.id,
    practice,
    theme: x.theme as MapStyle,
    stages: (stages as HeistRecord['stages']).map((s) => ({ door: s.door, category: s.category, difficulty: s.difficulty, ref: plainRef(s.ref), backups: s.backups.map(plainRef) })),
    meta,
    fragments: (x.fragments as string[]).map((f) => f.slice(0, 300)),
    results: (results as Record<string, unknown>[]).map((r, i) => ({
      status: r.status as StageStatus,
      current: Math.min(r.current as number, (stages[i] as { backups: unknown[] }).backups.length),
      alarm: r.alarm === true,
      hints: typeof r.hints === 'number' && r.hints >= 0 ? r.hints : 0,
      timeMs: typeof r.timeMs === 'number' && r.timeMs >= 0 ? r.timeMs : 0,
      ...(r.swapped === true ? { swapped: true } : {}),
    })),
    metaAttempts: typeof x.metaAttempts === 'number' ? Math.max(0, Math.min(META_ATTEMPTS, x.metaAttempts)) : 0,
    metaLog: strings(x.metaLog, META_ATTEMPTS, 400),
    assisted: x.assisted === true,
    startedAt: num(x.startedAt),
    completedAt: typeof x.completedAt === 'number' ? num(x.completedAt) : null,
    sealed: x.sealed === true,
    late: x.late === true,
  };
}

/** Repairs stored heists: drops broken records, keeps the newest twelve weekly ones and one practice heist. */
export function sanitizeHeists(raw: unknown): HeistStore | null {
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return emptyHeists();
  const weekly = (Array.isArray(raw.weekly) ? raw.weekly : [])
    .map(sanitizeRecord)
    .filter((h): h is HeistRecord => !!h && !h.practice)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const dedup = weekly.filter((h, i) => weekly.findIndex((x) => x.id === h.id) === i).slice(-WEEKLY_KEPT);
  const practice = sanitizeRecord(raw.practice);
  return { weekly: dedup, practice: practice && practice.practice ? practice : null };
}
