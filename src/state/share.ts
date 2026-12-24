/**
 * Share and challenge links (Phase 9.4). A puzzle can be rebuilt from its
 * reference, so the link itself carries everything and no server is needed.
 *
 *   #/p/<code>          one puzzle
 *   #/challenge/<code>  up to five puzzles, a nickname and the sender's results
 *
 * A code is base64url text followed by a 4-character checksum. Links are
 * untrusted: length, checksum, types and generator ids are all checked, and
 * a bad one gives a friendly message, never an exception.
 */
import { getGenerator } from '../engine/registry';
import { hashString } from '../engine/rng';
import type { PuzzleRef } from '../engine/types';
import type { PuzzleResult } from './challenges';
import { MAX_CHALLENGE_PUZZLES, MAX_SECONDS, cleanNickname } from './challenges';
import type { Outcome } from './progress';
import { isRef, plainRef, refKey } from './stores';

export const MAX_LINK = 2000;
const MAX_PUZZLE_CODE = 600;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export type LinkProblem = 'damaged' | 'too-long' | 'version';
export const LINK_PROBLEMS: Record<LinkProblem, string> = {
  damaged: 'This link is incomplete or damaged. Ask for it again and copy all of it.',
  'too-long': 'This link is too long to be a MINDVAULT link.',
  version: 'This puzzle came from a different version of MINDVAULT and can’t be opened here.',
};
type Bad = { ok: false; problem: LinkProblem };
const bad = (problem: LinkProblem): Bad => ({ ok: false, problem });

/* ---------------- codes ---------------- */

function checksum(body: string): string {
  let h = hashString(`mv:${body}`);
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += ALPHABET[h & 63];
    h >>>= 6;
  }
  return out;
}

function encode(data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const body = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return body + checksum(body);
}

function decode(code: string, limit: number): { ok: true; data: unknown } | Bad {
  if (code.length > limit) return bad('too-long');
  if (!/^[A-Za-z0-9_-]{6,}$/.test(code)) return bad('damaged');
  const body = code.slice(0, -4);
  if (checksum(body) !== code.slice(-4)) return bad('damaged');
  try {
    const bin = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return bad('damaged');
  }
}

const packRef = (r: PuzzleRef) => [r.generator, r.version, r.difficulty, r.seed];
function unpackRef(x: unknown[]): PuzzleRef | LinkProblem {
  const ref = { generator: x[0], version: x[1], difficulty: x[2], seed: x[3] };
  if (!isRef(ref) || !Number.isInteger(ref.version) || !ref.seed || !/^[\w.:-]+$/.test(ref.seed)) return 'damaged';
  const def = getGenerator(ref.generator);
  if (!def || def.version !== ref.version) return 'version';
  return plainRef(ref);
}

/** Whether a reference can still be rebuilt by this version (without building it). */
export const canShare = (r: PuzzleRef) => getGenerator(r.generator)?.version === r.version;

export const puzzleCode = (ref: PuzzleRef) => encode([1, ...packRef(ref)]);

export function readPuzzleCode(code: string): { ok: true; ref: PuzzleRef } | Bad {
  const d = decode(code, MAX_PUZZLE_CODE);
  if (!d.ok) return d;
  if (!Array.isArray(d.data) || d.data.length !== 5) return bad('damaged');
  if (d.data[0] !== 1) return bad('version');
  const ref = unpackRef(d.data.slice(1));
  return typeof ref === 'string' ? bad(ref) : { ok: true, ref };
}

export interface ChallengeLink {
  /** A new challenge, or a friend's results sent back. */
  kind: 'challenge' | 'reply';
  nick: string;
  refs: PuzzleRef[];
  results: PuzzleResult[];
}

const OUTCOMES: readonly Outcome[] = ['correct', 'incorrect', 'revealed', 'skipped'];

export const challengeCode = (c: ChallengeLink) =>
  encode([1, c.kind === 'reply' ? 1 : 0, cleanNickname(c.nick), c.refs.map((r, i) => [...packRef(r), OUTCOMES.indexOf(c.results[i].outcome), c.results[i].hints, c.results[i].secs])]);

export function readChallengeCode(code: string): { ok: true; link: ChallengeLink } | Bad {
  const d = decode(code, MAX_LINK);
  if (!d.ok) return d;
  if (!Array.isArray(d.data)) return bad('damaged');
  const [version, kind, nick, list] = d.data as unknown[];
  if (version !== 1) return bad(typeof version === 'number' ? 'version' : 'damaged');
  if (d.data.length !== 4 || (kind !== 0 && kind !== 1) || typeof nick !== 'string' || !Array.isArray(list) || list.length < 1 || list.length > MAX_CHALLENGE_PUZZLES) return bad('damaged');
  const refs: PuzzleRef[] = [];
  const results: PuzzleResult[] = [];
  const whole = (x: unknown, max: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max;
  for (const p of list as unknown[]) {
    if (!Array.isArray(p) || p.length !== 7) return bad('damaged');
    const [, , , , outcome, hints, secs] = p as unknown[];
    if (!whole(outcome, 3) || !whole(hints, 3) || !whole(secs, MAX_SECONDS)) return bad('damaged');
    const ref = unpackRef(p);
    if (typeof ref === 'string') return bad(ref);
    refs.push(ref);
    results.push({ outcome: OUTCOMES[outcome], hints, secs });
  }
  if (new Set(refs.map(refKey)).size !== refs.length) return bad('damaged');
  return { ok: true, link: { kind: kind === 1 ? 'reply' : 'challenge', nick: cleanNickname(nick), refs, results } };
}

/* ---------------- links ---------------- */

/** True for a copy of the game opened straight from disk. */
export const isFileCopy = () => window.location.protocol === 'file:';

/**
 * The full link to a route. From a file on disk only the file's name is
 * given: the folder would not help a friend, and can contain the player's name.
 */
export function linkTo(path: string): string {
  return isFileCopy() ? `mindvault.html#${path}` : `${window.location.origin}${window.location.pathname}#${path}`;
}

/** Finds a share or challenge route in pasted text; null if there is none. */
export function routeInText(text: string): string | null {
  const m = text.slice(0, 5000).match(/#?\/(p|challenge)\/([A-Za-z0-9_-]{6,})/);
  return m ? `/${m[1]}/${m[2]}` : null;
}
