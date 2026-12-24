/**
 * Friendly challenges (Phase 9.4): a few puzzles, my results and a friend's.
 * Only references and results are saved, for the last 20 challenges.
 */
import { hashString } from '../engine/rng';
import type { PuzzleRef } from '../engine/types';
import { int, isObj } from './clean';
import type { Outcome } from './progress';
import { isRef, plainRef, refKey } from './stores';

export const MAX_CHALLENGE_PUZZLES = 5;
export const MAX_CHALLENGES = 20;
export const NICK_LENGTH = 20;
/** Longest time a result can carry: 99:59. */
export const MAX_SECONDS = 5999;

export interface PuzzleResult {
  outcome: Outcome;
  hints: number;
  /** Whole seconds. */
  secs: number;
}

export interface Challenge {
  /** Hash of the puzzles, the same for both players. */
  id: string;
  at: number;
  role: 'sent' | 'received';
  /** The friend's nickname ("" when they gave none). */
  nick: string;
  /** The nickname I used. */
  me: string;
  refs: PuzzleRef[];
  mine: (PuzzleResult | null)[];
  theirs: PuzzleResult[] | null;
}

/** Letters (with their accents and vowel signs), digits and single spaces, at most 20 characters. */
export function cleanNickname(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const text = raw
    .slice(0, 200)
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, '')
    .replace(/(^|[^\p{L}\p{M}])\p{M}+/gu, '$1')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/ +/g, ' ')
    .trimStart();
  return [...text].slice(0, NICK_LENGTH).join('').trimEnd();
}

export const challengeId = (refs: readonly PuzzleRef[]) => hashString(refs.map(refKey).join('|')).toString(36);

const OUTCOMES: readonly Outcome[] = ['correct', 'incorrect', 'revealed', 'skipped'];
export function cleanResult(x: unknown): PuzzleResult | null {
  if (!isObj(x) || !OUTCOMES.includes(x.outcome as Outcome)) return null;
  return { outcome: x.outcome as Outcome, hints: int(x.hints, 0, 0, 3), secs: int(x.secs, 0, 0, MAX_SECONDS) };
}
export const toResult = (r: { outcome: Outcome; hintsUsed: number; timeMs: number }): PuzzleResult => ({
  outcome: r.outcome,
  hints: Math.max(0, Math.min(3, Math.round(r.hintsUsed))),
  secs: Math.max(0, Math.min(MAX_SECONDS, Math.round(r.timeMs / 1000))),
});

export const finished = (c: Challenge) => c.mine.every((r) => r !== null);

export function sanitizeChallenges(raw: unknown): Challenge[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Challenge[] = [];
  for (const x of raw) {
    if (!isObj(x) || !Array.isArray(x.refs) || x.refs.length < 1 || x.refs.length > MAX_CHALLENGE_PUZZLES || !x.refs.every(isRef)) continue;
    const refs = (x.refs as PuzzleRef[]).map(plainRef);
    const n = refs.length;
    const mine = Array.from({ length: n }, (_, i) => cleanResult(Array.isArray(x.mine) ? x.mine[i] : null));
    const theirs = Array.isArray(x.theirs) && x.theirs.length === n ? x.theirs.map(cleanResult) : null;
    const id = challengeId(refs);
    if (out.some((c) => c.id === id)) continue;
    out.push({
      id,
      at: int(x.at),
      role: x.role === 'sent' ? 'sent' : 'received',
      nick: cleanNickname(x.nick),
      me: cleanNickname(x.me),
      refs,
      mine,
      theirs: theirs && theirs.every((r): r is PuzzleResult => r !== null) ? theirs : null,
    });
  }
  return out.slice(-MAX_CHALLENGES);
}

/** Adds or replaces a challenge; the newest is last. */
export function putChallenge(list: readonly Challenge[], c: Challenge): Challenge[] {
  return [...list.filter((x) => x.id !== c.id), c].slice(-MAX_CHALLENGES);
}

export interface Totals {
  solved: number;
  hints: number;
  secs: number;
}
export const totals = (rs: readonly (PuzzleResult | null)[]): Totals => ({
  solved: rs.filter((r) => r?.outcome === 'correct').length,
  hints: rs.reduce((s, r) => s + (r?.hints ?? 0), 0),
  secs: rs.reduce((s, r) => s + (r?.secs ?? 0), 0),
});

/** More solved wins, then fewer hints, then the shorter time. */
export function compareResults(mine: readonly (PuzzleResult | null)[], theirs: readonly PuzzleResult[]): { ahead: 'me' | 'them' | 'level'; by: 'solved' | 'hints' | 'time' | null } {
  const a = totals(mine);
  const b = totals(theirs);
  if (a.solved !== b.solved) return { ahead: a.solved > b.solved ? 'me' : 'them', by: 'solved' };
  if (a.hints !== b.hints) return { ahead: a.hints < b.hints ? 'me' : 'them', by: 'hints' };
  if (a.secs !== b.secs) return { ahead: a.secs < b.secs ? 'me' : 'them', by: 'time' };
  return { ahead: 'level', by: null };
}
