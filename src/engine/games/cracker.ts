/**
 * Vault Cracker (10.4): find a hidden code from the feedback on your guesses.
 * Symbols are numbers here; the names and shapes belong to the drawing.
 *
 * `nextGuess` is one fixed way of playing well. A test plays it against every
 * possible code of every setting, so the limits in SETTINGS are proven: good
 * play always cracks the code in time.
 */
import { range } from '../util';

export interface CodeSpec {
  symbols: number;
  length: number;
  repeats: boolean;
}
export type Code = number[];

export interface Mark {
  /** Right symbol in the right place. */
  exact: number;
  /** Right symbol in the wrong place. */
  near: number;
}

const seenA = new Uint8Array(16);
const seenB = new Uint8Array(16);
/** Both counts in one number (exact × 10 + near), for sorting codes into groups quickly. */
function key(code: readonly number[], guess: readonly number[]): number {
  seenA.fill(0);
  seenB.fill(0);
  let exact = 0;
  for (let i = 0; i < code.length; i++) {
    if (code[i] === guess[i]) exact++;
    else {
      seenA[code[i]]++;
      seenB[guess[i]]++;
    }
  }
  let near = 0;
  for (let s = 0; s < 16; s++) near += seenA[s] < seenB[s] ? seenA[s] : seenB[s];
  return exact * 10 + near;
}
export function markOf(code: readonly number[], guess: readonly number[]): Mark {
  const k = key(code, guess);
  return { exact: Math.floor(k / 10), near: k % 10 };
}

export function allCodes(spec: CodeSpec): Code[] {
  let out: Code[] = [[]];
  for (let i = 0; i < spec.length; i++)
    out = out.flatMap((c) =>
      range(spec.symbols)
        .filter((s) => spec.repeats || !c.includes(s))
        .map((s) => [...c, s]),
    );
  return out;
}
export const isLegal = (spec: CodeSpec, g: readonly number[]) =>
  Array.isArray(g) && g.length === spec.length && g.every((s) => Number.isInteger(s) && s >= 0 && s < spec.symbols) && (spec.repeats || new Set(g).size === g.length);

/** The codes that would have given the same feedback. */
export const stillFit = (codes: readonly Code[], guess: readonly number[], m: Mark) => codes.filter((c) => key(c, guess) === m.exact * 10 + m.near);

/** The largest group of codes that one answer to this guess can leave. */
export function mostLeft(codes: readonly Code[], guess: readonly number[]): number {
  const n = new Uint32Array(100);
  let most = 0;
  for (const c of codes) {
    const k = key(c, guess);
    if (k === guess.length * 10) continue;
    if (++n[k] > most) most = n[k];
  }
  return most;
}

/** A strong first guess: two of each symbol when a longer code may repeat a few symbols, all different otherwise. */
export const opening = (spec: CodeSpec): Code => range(spec.length).map((i) => (spec.repeats && spec.length > 3 && spec.symbols <= 6 ? Math.floor(i / 2) : i));

const POOL = 80;
/** The next guess of the fixed way of playing: a code that still fits, and leaves as few codes as possible at worst. */
export function nextGuess(left: readonly Code[]): Code {
  if (left.length < 3) return left[0];
  const step = Math.max(1, Math.ceil(left.length / POOL));
  let best = left[0];
  let most = Infinity;
  for (let i = 0; i < left.length; i += step) {
    const m = mostLeft(left, left[i]);
    if (m < most) [best, most] = [left[i], m];
  }
  return best;
}

/** The guesses that way of playing needs for one code, the code itself last. */
export function solveLine(spec: CodeSpec, code: Code): Code[] {
  const line: Code[] = [];
  let left = allCodes(spec);
  let g = opening(spec);
  for (;;) {
    line.push(g);
    if (g.join() === code.join()) return line;
    left = stillFit(left, g, markOf(code, g));
    g = nextGuess(left);
  }
}

/** The most guesses that way of playing ever needs, over every possible code. */
export function worstCase(spec: CodeSpec): number {
  const go = (left: Code[], g: Code): number => {
    const groups = new Map<number, Code[]>();
    for (const c of left) {
      const k = key(c, g);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(c);
    }
    let worst = 1;
    for (const [k, codes] of groups) if (k !== spec.length * 10) worst = Math.max(worst, 1 + go(codes, nextGuess(codes)));
    return worst;
  };
  return go(allCodes(spec), opening(spec));
}

/** What each tier plays. `worst` is the most guesses the fixed way of playing needs over every code (a test proves each number); the limit adds two spare guesses. */
export interface CrackerSetting extends CodeSpec {
  worst: number;
}
export const SPARE = 2;
export const SETTINGS: Record<1 | 2 | 3 | 4, CrackerSetting[]> = {
  1: [
    { symbols: 4, length: 3, repeats: false, worst: 4 },
    { symbols: 5, length: 3, repeats: false, worst: 4 },
  ],
  2: [
    { symbols: 6, length: 3, repeats: false, worst: 5 },
    { symbols: 5, length: 4, repeats: false, worst: 6 },
    { symbols: 6, length: 4, repeats: false, worst: 6 },
  ],
  3: [
    { symbols: 5, length: 4, repeats: true, worst: 6 },
    { symbols: 6, length: 4, repeats: true, worst: 6 },
  ],
  4: [
    { symbols: 7, length: 4, repeats: true, worst: 7 },
    { symbols: 8, length: 4, repeats: true, worst: 8 },
    { symbols: 6, length: 5, repeats: true, worst: 7 },
  ],
};
/** The number of possible codes, by counting rather than listing. */
export const codeCount = (s: CodeSpec) => range(s.length).reduce((n, i) => n * (s.repeats ? s.symbols : s.symbols - i), 1);

export interface CrackerJudgement {
  /** Cracked within the limit, with legal guesses only. */
  ok: boolean;
  /** Nothing more can be guessed. */
  over: boolean;
  reason?: string;
  steps: { guess: Code; mark: Mark }[];
}
/** Replays the player's guesses against the code. The feedback always comes from here, never from what was stored. */
export function judgeGuesses(spec: CodeSpec, limit: number, code: Code, guesses: readonly (readonly number[])[]): CrackerJudgement {
  const steps: CrackerJudgement['steps'] = [];
  for (const g of guesses) {
    if (steps.length >= limit) return { ok: false, over: true, reason: 'more guesses than allowed', steps };
    if (!isLegal(spec, g)) return { ok: false, over: true, reason: 'a guess that is not a possible code', steps };
    const mark = markOf(code, g);
    steps.push({ guess: [...g], mark });
    if (mark.exact === spec.length) return steps.length === guesses.length ? { ok: true, over: true, steps } : { ok: false, over: true, reason: 'guesses after the code was found', steps };
  }
  const over = steps.length >= limit;
  return { ok: false, over, reason: over ? `no guess left after ${limit}` : 'the code has not been found', steps };
}

/** How many codes still fit after each guess. */
export function leftAfter(spec: CodeSpec, steps: CrackerJudgement['steps']): number[] {
  let left = allCodes(spec);
  return steps.map((s) => (left = stillFit(left, s.guess, s.mark)).length);
}
