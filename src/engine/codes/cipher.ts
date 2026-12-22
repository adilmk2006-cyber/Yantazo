/**
 * W7 — cipher primitives and the uniqueness checks behind `wing.cipher`.
 *
 * Messages are uppercase words separated by single spaces. Every check
 * answers the brief's question — is there exactly one reading in which
 * every word is in the dictionary? — by trying every key:
 *  - Caesar: all 26 shifts (and the mirror alphabet when that is in play);
 *  - run-together number codes: every way to split each word's digits;
 *  - Vigenère: every key of every length up to the hinted one, pruned only
 *    by "this partial word starts no dictionary word";
 *  - rail fence: every number of rails;
 *  - substitution: a pattern solver over the dictionary that counts every
 *    consistent full decryption given the shown letters.
 */
import { dictionary } from '../content/dictionary';

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ord = (c: string) => c.charCodeAt(0) - 65;
const chr = (n: number) => String.fromCharCode(65 + (((n % 26) + 26) % 26));

export function wordsOf(text: string): string[] {
  return text.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
}

export function isDictWord(w: string): boolean {
  return dictionary().all.has(w.toLowerCase());
}

let prefixSet: Set<string> | null = null;
/** Every prefix of every dictionary word (uppercase), for pruning key searches. */
function prefixes(): Set<string> {
  if (prefixSet) return prefixSet;
  prefixSet = new Set();
  for (const w of dictionary().all) {
    const u = w.toUpperCase();
    for (let k = 1; k <= u.length; k++) prefixSet.add(u.slice(0, k));
  }
  return prefixSet;
}

// ---------- the ciphers ----------

/** Move every letter `k` places forward (k may be negative); other characters are kept. */
export function caesar(text: string, k: number): string {
  return text.replace(/[A-Z]/g, (c) => chr(ord(c) + k));
}

/** The mirror alphabet: A↔Z, B↔Y, … */
export function atbash(text: string): string {
  return text.replace(/[A-Z]/g, (c) => chr(25 - ord(c)));
}

/** Plain alphabet → cipher alphabet for a keyword cipher: the keyword's letters (repeats dropped), then the rest in order. */
export function keywordAlphabet(keyword: string): string {
  const seen = new Set<string>();
  let out = '';
  for (const c of keyword.toUpperCase() + ALPHABET) {
    if (/[A-Z]/.test(c) && !seen.has(c)) {
      seen.add(c);
      out += c;
    }
  }
  return out;
}

/** Vigenère: letter i of the message (spaces skipped) moves forward by key letter i mod L (dir 1) or back (dir −1). */
export function vigenere(text: string, key: string, dir: 1 | -1): string {
  let i = 0;
  return text.replace(/[A-Z]/g, (c) => chr(ord(c) + dir * ord(key[i++ % key.length])));
}

/** Rail of each position when n letters are written in a zigzag over `rails` rails. */
export function railOf(n: number, rails: number): number[] {
  if (rails < 2) return new Array(n).fill(0);
  const cycle = 2 * (rails - 1);
  return Array.from({ length: n }, (_, i) => {
    const t = i % cycle;
    return t < rails ? t : cycle - t;
  });
}

/** Rail fence on the letters only; the gaps of `text` are kept where they were. */
export function railEncrypt(text: string, rails: number): string {
  const letters = text.replace(/ /g, '');
  const rail = railOf(letters.length, rails);
  let out = '';
  for (let r = 0; r < Math.max(1, rails); r++) for (let i = 0; i < letters.length; i++) if (rail[i] === r) out += letters[i];
  return regap(out, text);
}

export function railDecrypt(text: string, rails: number): string {
  const letters = text.replace(/ /g, '');
  const rail = railOf(letters.length, rails);
  const order: number[] = [];
  for (let r = 0; r < Math.max(1, rails); r++) for (let i = 0; i < letters.length; i++) if (rail[i] === r) order.push(i);
  const out = new Array<string>(letters.length);
  order.forEach((pos, k) => (out[pos] = letters[k]));
  return regap(out.join(''), text);
}

/** Put the gaps of `shape` into `letters`. */
function regap(letters: string, shape: string): string {
  let k = 0;
  return shape.replace(/[^ ]/g, () => letters[k++]);
}

/** A1Z26 digits for a word: A=1 … Z=26, run together. */
export function numberWord(w: string): string {
  return [...w].map((c) => String(ord(c) + 1)).join('');
}

// ---------- every key ----------

/** Every shift k (plain letters were moved k forward) whose reading is all dictionary words. */
export function caesarReadings(cipher: string): number[] {
  const words = wordsOf(cipher);
  const out: number[] = [];
  for (let k = 0; k < 26; k++) if (words.every((w) => isDictWord(caesar(w, -k)))) out.push(k);
  return out;
}

export function atbashReads(cipher: string): boolean {
  return wordsOf(cipher).every((w) => isDictWord(atbash(w)));
}

/** Every way to split a digit string into numbers 1–26 (no leading zeros), as letters. */
export function splitNumbers(digits: string): string[] {
  const memo = new Map<number, string[]>();
  const go = (i: number): string[] => {
    if (i === digits.length) return [''];
    const hit = memo.get(i);
    if (hit) return hit;
    const out: string[] = [];
    for (const len of [1, 2]) {
      const part = digits.slice(i, i + len);
      if (part.length !== len || part[0] === '0') continue;
      const n = Number(part);
      if (n < 1 || n > 26) continue;
      for (const rest of go(i + len)) out.push(chr(n - 1) + rest);
    }
    memo.set(i, out);
    return out;
  };
  return go(0);
}

/** For each number word, the dictionary words among all its splits. */
export function numberReadings(cipher: string): string[][] {
  return cipher.split(' ').map((d) => splitNumbers(d).filter(isDictWord));
}

/**
 * Distinct all-word readings of a Vigenère message over every key of length
 * 1…maxLen (stops after `limit`). Keys are built letter by letter; a branch
 * is cut only when some word's already-decided opening is no dictionary
 * word's opening, so no key with an all-word reading is ever skipped.
 */
export function vigenereReadings(cipher: string, maxLen: number, limit = 2): { key: string; text: string }[] {
  const words = wordsOf(cipher);
  const starts: number[] = [];
  let pos = 0;
  for (const w of words) {
    starts.push(pos);
    pos += w.length;
  }
  const pre = prefixes();
  const found = new Map<string, string>();
  for (let len = 1; len <= maxLen && found.size < limit; len++) {
    const key: number[] = [];
    const ok = (fixed: number): boolean => {
      // residues 0..fixed-1 are decided
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        let s = '';
        for (let t = 0; t < w.length; t++) {
          const r = (starts[i] + t) % len;
          if (r >= fixed) break;
          s += chr(ord(w[t]) - key[r]);
        }
        if (!s) continue;
        if (s.length === w.length ? !isDictWord(s) : !pre.has(s)) return false;
      }
      return true;
    };
    const dfs = (j: number) => {
      if (found.size >= limit) return;
      if (j === len) {
        const text = words.map((w, i) => [...w].map((c, t) => chr(ord(c) - key[(starts[i] + t) % len])).join('')).join(' ');
        if (!found.has(text)) found.set(text, key.map((k) => chr(k)).join(''));
        return;
      }
      for (let k = 0; k < 26; k++) {
        key[j] = k;
        if (ok(j + 1)) dfs(j + 1);
      }
      key.length = j;
    };
    dfs(0);
  }
  return [...found].map(([text, key]) => ({ key, text }));
}

/** Every number of rails (1 … letters) whose reading is all dictionary words, with that reading. */
export function railReadings(cipher: string): { rails: number; text: string }[] {
  const n = cipher.replace(/ /g, '').length;
  const out: { rails: number; text: string }[] = [];
  for (let r = 1; r <= n; r++) {
    const text = railDecrypt(cipher, r);
    if (wordsOf(text).every(isDictWord) && !out.some((o) => o.text === text)) out.push({ rails: r, text });
  }
  return out;
}

// ---------- substitution: the pattern solver ----------

/** "SEE" → "0.1.1": where each letter first appeared. */
export function patternOf(symbols: readonly string[]): string {
  const first = new Map<string, number>();
  return symbols.map((s, i) => (first.has(s) ? first.get(s)! : (first.set(s, i), i))).join('.');
}

let byPattern: Map<string, string[]> | null = null;
function patternIndex(): Map<string, string[]> {
  if (byPattern) return byPattern;
  byPattern = new Map();
  for (const w of dictionary().all) {
    const u = w.toUpperCase();
    const key = patternOf([...u]);
    const list = byPattern.get(key);
    if (list) list.push(u);
    else byPattern.set(key, [u]);
  }
  for (const list of byPattern.values()) list.sort();
  return byPattern;
}

export type SymbolWord = readonly string[];

/** Dictionary words that fit a cipher word under a partial mapping (symbol → letter, injective). */
export function fits(word: SymbolWord, map: ReadonlyMap<string, string>, used: ReadonlyMap<string, string>): string[] {
  const list = patternIndex().get(patternOf(word)) ?? [];
  return list.filter((cand) => {
    for (let t = 0; t < word.length; t++) {
      const m = map.get(word[t]);
      if (m !== undefined) {
        if (m !== cand[t]) return false;
      } else {
        const owner = used.get(cand[t]);
        if (owner !== undefined && owner !== word[t]) return false;
      }
    }
    return true;
  });
}

/**
 * Count full decryptions — every word a dictionary word, one plain letter
 * per symbol and one symbol per plain letter — that agree with the shown
 * letters. Stops at `limit`.
 */
export function countSubstitutions(words: readonly SymbolWord[], given: Readonly<Record<string, string>>, limit = 2): { count: number; first: Record<string, string> | null } {
  const distinct = [...new Map(words.map((w) => [w.join('\u0001'), w])).values()];
  const map = new Map(Object.entries(given));
  const used = new Map([...map].map(([s, l]) => [l, s]));
  let count = 0;
  let first: Record<string, string> | null = null;
  const done = (w: SymbolWord) => w.every((s) => map.has(s));
  const go = () => {
    if (count >= limit) return;
    let best: { w: SymbolWord; cands: string[] } | null = null;
    for (const w of distinct) {
      if (done(w)) {
        if (!isDictWord(w.map((s) => map.get(s)).join(''))) return;
        continue;
      }
      const cands = fits(w, map, used);
      if (!cands.length) return;
      if (!best || cands.length < best.cands.length) best = { w, cands };
    }
    if (!best) {
      count++;
      if (!first) first = Object.fromEntries(map);
      return;
    }
    for (const cand of best.cands) {
      const added: string[] = [];
      best.w.forEach((s, t) => {
        if (!map.has(s)) {
          map.set(s, cand[t]);
          used.set(cand[t], s);
          added.push(s);
        }
      });
      go();
      for (const s of added) {
        used.delete(map.get(s)!);
        map.delete(s);
      }
      if (count >= limit) return;
    }
  };
  go();
  return { count, first };
}

export interface ForcedStep {
  /** Index of the first occurrence of this cipher word in the message. */
  word: number;
  plain: string;
  /** Symbols this step decided. */
  newSymbols: string[];
}

/**
 * Solve by forced steps only: repeatedly find a cipher word that exactly one
 * dictionary word fits, given the letters decided so far. Returns the steps
 * and whether every symbol was decided.
 */
export function forcedChain(words: readonly SymbolWord[], given: Readonly<Record<string, string>>): { steps: ForcedStep[]; map: Map<string, string>; complete: boolean } {
  const map = new Map(Object.entries(given));
  const used = new Map([...map].map(([s, l]) => [l, s]));
  const steps: ForcedStep[] = [];
  const firstIndex = new Map<string, number>();
  words.forEach((w, i) => {
    if (!firstIndex.has(w.join('\u0001'))) firstIndex.set(w.join('\u0001'), i);
  });
  const all = new Set(words.flat());
  for (;;) {
    if ([...all].every((s) => map.has(s))) return { steps, map, complete: true };
    let pick: { i: number; plain: string; gain: number } | null = null;
    for (const [k, i] of firstIndex) {
      const w = words[i];
      if (w.every((s) => map.has(s))) continue;
      const cands = fits(w, map, used);
      if (cands.length !== 1) continue;
      const gain = new Set(w.filter((s) => !map.has(s))).size;
      // prefer the word that decides the most new symbols, then the earliest
      if (!pick || gain > pick.gain) pick = { i, plain: cands[0], gain };
      void k;
    }
    if (!pick) return { steps, map, complete: false };
    const w = words[pick.i];
    const newSymbols: string[] = [];
    w.forEach((s, t) => {
      if (!map.has(s)) {
        map.set(s, pick!.plain[t]);
        used.set(pick!.plain[t], s);
        newSymbols.push(s);
      }
    });
    steps.push({ word: pick.i, plain: pick.plain, newSymbols: [...new Set(newSymbols)] });
  }
}
