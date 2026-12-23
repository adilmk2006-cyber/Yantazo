/**
 * W17 — word ladders over the shared dictionary: change one letter at a time,
 * every rung a word. Words of one length form a graph (an edge joins words
 * that differ in exactly one letter); `distances` is a breadth-first search,
 * `shortestLadders` lists every shortest ladder, and `judgeLadder` checks a
 * player's ladder rung by rung.
 *
 * A rung may be any dictionary word (inflections included), except the
 * capitalised names (days, months, "I"): every reading the player could give
 * must be seen. Words the puzzle *shows* come from `displayWords()`.
 */
import { dictionary, displayWords } from '../content/dictionary';

const NAMES = new Set(
  'april august december february friday i january july june monday november october saturday september sunday thursday tuesday wednesday mondays tuesdays wednesdays thursdays fridays saturdays sundays'.split(
    ' ',
  ),
);

interface Graph {
  words: string[];
  set: Set<string>;
  /** pattern with one letter replaced by `_` → words fitting it */
  buckets: Map<string, string[]>;
}
const graphs = new Map<number, Graph>();

/** Is this a word a ladder may use? */
export function isRung(w: string): boolean {
  const d = dictionary();
  const x = w.toLowerCase();
  return d.all.has(x) && (!NAMES.has(x) || d.heads.includes(x) || d.baseOf.has(x));
}

export function graph(len: number): Graph {
  const g = graphs.get(len);
  if (g) return g;
  const words = [...dictionary().all].filter((w) => w.length === len && /^[a-z]+$/.test(w) && isRung(w)).sort();
  const buckets = new Map<string, string[]>();
  for (const w of words)
    for (let i = 0; i < len; i++) {
      const k = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      const b = buckets.get(k);
      if (b) b.push(w);
      else buckets.set(k, [w]);
    }
  const made = { words, set: new Set(words), buckets };
  graphs.set(len, made);
  return made;
}

export function neighbours(w: string): string[] {
  const g = graph(w.length);
  const out: string[] = [];
  for (let i = 0; i < w.length; i++) for (const x of g.buckets.get(`${w.slice(0, i)}_${w.slice(i + 1)}`) ?? []) if (x !== w) out.push(x);
  return out;
}

/** Breadth-first distances from a word (to every word it can reach). */
export function distances(from: string, limit = Infinity): Map<string, number> {
  const dist = new Map<string, number>([[from, 0]]);
  let frontier = [from];
  for (let d = 1; frontier.length && d <= limit; d++) {
    const next: string[] = [];
    for (const w of frontier)
      for (const x of neighbours(w))
        if (!dist.has(x)) {
          dist.set(x, d);
          next.push(x);
        }
    frontier = next;
  }
  return dist;
}

/** Every shortest ladder from → to (each a list of words, both ends included), up to `cap`. */
export function shortestLadders(from: string, to: string, cap = 5000): string[][] {
  const a = distances(from);
  const n = a.get(to);
  if (n === undefined) return [];
  const b = distances(to, n);
  const out: string[][] = [];
  const walk = (path: string[]) => {
    if (out.length >= cap) return;
    const w = path[path.length - 1];
    if (w === to) {
      out.push(path.slice());
      return;
    }
    const k = path.length; // the next word is k steps from `from`
    for (const x of neighbours(w).sort())
      if (a.get(x) === k && b.get(x) === n - k) {
        path.push(x);
        walk(path);
        path.pop();
      }
  };
  walk([from]);
  return out;
}

export const hamming = (a: string, b: string) => [...a].filter((c, i) => c !== b[i]).length;

/** Which letter changed between two words that differ in one place: "L → R (3rd letter)". */
export function change(a: string, b: string): string {
  const i = [...a].findIndex((c, k) => c !== b[k]);
  return `${a[i].toUpperCase()} → ${b[i].toUpperCase()}`;
}

export interface RungVerdict {
  word: string;
  ok: boolean;
  why: string;
}

/**
 * Check a ladder: `rungs` are the words typed between `from` and `to` (blanks
 * ignored). Right when every rung is a word of the right length, each step
 * changes exactly one letter, no word repeats, and there are at most `maxSteps` steps.
 */
export function judgeLadder(from: string, to: string, rungs: string[], maxSteps: number): { ok: boolean; reason: string; verdicts: RungVerdict[] } {
  const typed = rungs.map((r) => r.trim().toLowerCase()).filter(Boolean);
  const words = [from, ...typed, to];
  const verdicts: RungVerdict[] = [];
  let reason = '';
  const seen = new Set<string>([from]);
  for (let i = 1; i < words.length; i++) {
    const w = words[i];
    const prev = words[i - 1];
    let why = '';
    if (w.length !== from.length) why = `${w.toUpperCase()} does not have ${from.length} letters`;
    else if (!/^[a-z]+$/.test(w)) why = `${w.toUpperCase()} has a character that is not a letter`;
    else if (i < words.length - 1 && !isRung(w)) why = `${w.toUpperCase()} is not in the word list`;
    else if (hamming(prev, w) !== 1)
      why = hamming(prev, w) === 0 ? `${w.toUpperCase()} repeats ${prev.toUpperCase()}` : `${prev.toUpperCase()} → ${w.toUpperCase()} changes ${hamming(prev, w)} letters`;
    else if (seen.has(w)) why = `${w.toUpperCase()} is used twice`;
    seen.add(w);
    if (i < words.length - 1 || why) verdicts.push({ word: w, ok: !why, why: why || `${change(prev, w)}` });
    if (why && !reason) reason = why;
  }
  const steps = words.length - 1;
  if (!reason && steps > maxSteps) reason = `it takes ${steps} steps; the most allowed is ${maxSteps}`;
  return { ok: !reason, reason, verdicts };
}

/** Start and end words a puzzle may show: common headwords, no sensitive words. */
export function showableWords(len: number): string[] {
  const g = graph(len);
  return displayWords({ headsOnly: true }).filter((w) => w.length === len && g.set.has(w));
}
