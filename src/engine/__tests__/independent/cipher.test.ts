/**
 * Independent ground truth for W7 `wing.cipher`.
 *
 * Every puzzle is re-solved from what the player is shown — the setup text,
 * the code text on the workbench (or the big code block) and the given
 * letters — with code written here, none of the engine's cipher functions:
 *  - stated Caesar shifts are read from the wording and applied;
 *  - unknown shifts and "mirror or shift" try all 26 shifts and the mirror;
 *  - number blocks are split every possible way by a fresh recursion;
 *  - substitutions are counted by a left-to-right word backtracker;
 *  - Vigenère keys are derived from dictionary words, word by word;
 *  - rail fences are undone by walking a drawn zigzag for every rail count.
 * The single reading found must be the stored answer. Only the word list is
 * shared: it is the standard every reading is judged by.
 */
import { describe, expect, it } from 'vitest';
import type { MappingInteraction, Puzzle } from '../../types';
import { dictionary } from '../../content/dictionary';
import { GLYPHS } from '../../codes/glyphs';
import { samplePuzzles } from './helpers';

const WORDS = dictionary().all;
const isWord = (w: string) => WORDS.has(w.toLowerCase());
const A = 65;
const rot = (c: string, k: number) => String.fromCharCode(A + ((((c.charCodeAt(0) - A + k) % 26) + 26) % 26));

function setupText(p: Puzzle): string {
  return p.display.blocks.map((b) => (b.type === 'text' ? b.text : b.type === 'list' ? b.items.join('. ') : '')).join(' ');
}
function bigCode(p: Puzzle): string {
  const b = p.display.blocks.find((x) => x.type === 'visual' && x.visual.kind === 'text');
  return b && b.type === 'visual' && b.visual.kind === 'text' ? b.visual.text : '';
}
function answerText(p: Puzzle): string {
  if (p.answer.type === 'mapping') return p.answer.text!.canonical;
  if (p.answer.type === 'text') return p.answer.canonical;
  throw new Error('no text answer');
}

/** Every Caesar reading (k = how far letters were moved forward) of letter words. */
function caesarAll(words: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (let k = 0; k < 26; k++) {
    const plain = words.map((w) => [...w].map((c) => rot(c, -k)).join(''));
    if (plain.every(isWord)) out.set(`shift ${k}`, plain.join(' '));
  }
  return out;
}

function mirrorOf(w: string): string {
  return [...w].map((c) => String.fromCharCode(A + 25 - (c.charCodeAt(0) - A))).join('');
}

/** All ways to read a digit block as letters 1–26. */
function splits(d: string): string[] {
  if (!d) return [''];
  const out: string[] = [];
  const one = Number(d[0]);
  if (one >= 1) for (const r of splits(d.slice(1))) out.push(String.fromCharCode(A + one - 1) + r);
  if (d.length >= 2 && d[0] !== '0') {
    const two = Number(d.slice(0, 2));
    if (two >= 10 && two <= 26) for (const r of splits(d.slice(2))) out.push(String.fromCharCode(A + two - 1) + r);
  }
  return out;
}

/** Count substitution readings by placing whole words left to right (no heuristics), up to 2. */
function substitutionReadings(words: string[][], given: Record<string, string>): { count: number; map: Record<string, string> | null } {
  const byLen = new Map<number, string[]>();
  for (const w of WORDS) {
    const u = w.toUpperCase();
    byLen.set(u.length, [...(byLen.get(u.length) ?? []), u]);
  }
  const uniq = [...new Set(words.map((w) => w.join(' ')))].map((k) => k.split(' '));
  let count = 0;
  let found: Record<string, string> | null = null;
  const fwd = new Map(Object.entries(given));
  const back = new Map([...fwd].map(([s, l]) => [l, s]));
  const place = (i: number) => {
    if (count >= 2) return;
    if (i === uniq.length) {
      count++;
      found = Object.fromEntries(fwd);
      return;
    }
    const w = uniq[i];
    for (const cand of byLen.get(w.length) ?? []) {
      const added: string[] = [];
      let ok = true;
      for (let t = 0; t < w.length && ok; t++) {
        const have = fwd.get(w[t]);
        if (have !== undefined) ok = have === cand[t];
        else if (back.has(cand[t])) ok = false;
        else {
          fwd.set(w[t], cand[t]);
          back.set(cand[t], w[t]);
          added.push(w[t]);
        }
      }
      if (ok) place(i + 1);
      for (const s of added) {
        back.delete(fwd.get(s)!);
        fwd.delete(s);
      }
      if (count >= 2) return;
    }
  };
  place(0);
  return { count, map: found };
}

/** Vigenère readings over keys of 1…maxLen letters, built from dictionary words word by word. */
function vigenereAll(words: string[], maxLen: number): Set<string> {
  const byLen = new Map<number, string[]>();
  for (const w of WORDS) byLen.set(w.length, [...(byLen.get(w.length) ?? []), w.toUpperCase()]);
  const texts = new Set<string>();
  for (let len = 1; len <= maxLen; len++) {
    const key: (number | null)[] = new Array(len).fill(null);
    const plain: string[] = [];
    const go = (i: number, pos: number) => {
      if (texts.size > 2) return;
      if (i === words.length) {
        texts.add(plain.join(' '));
        return;
      }
      const w = words[i];
      for (const cand of byLen.get(w.length) ?? []) {
        const set: number[] = [];
        let ok = true;
        for (let t = 0; t < w.length && ok; t++) {
          const r = (pos + t) % len;
          const k = (w.charCodeAt(t) - cand.charCodeAt(t) + 26) % 26;
          if (key[r] === null) {
            key[r] = k;
            set.push(r);
          } else ok = key[r] === k;
        }
        if (ok) {
          plain.push(cand);
          go(i + 1, pos + w.length);
          plain.pop();
        }
        for (const r of set) key[r] = null;
      }
    };
    go(0, 0);
  }
  return texts;
}

/** Undo a rail fence by drawing the zigzag on a grid of rails. */
function unrail(code: string, rails: number): string {
  const letters = code.replace(/ /g, '');
  const n = letters.length;
  const grid: (string | null)[][] = Array.from({ length: rails }, () => new Array(n).fill(null));
  let r = 0;
  let dir = 1;
  for (let i = 0; i < n; i++) {
    grid[r][i] = '*';
    if (rails > 1) {
      if (r === 0) dir = 1;
      else if (r === rails - 1) dir = -1;
      r += dir;
    }
  }
  let k = 0;
  for (const row of grid) for (let i = 0; i < n; i++) if (row[i] === '*') row[i] = letters[k++];
  let out = '';
  for (let i = 0; i < n; i++) for (const row of grid) if (row[i] && row[i] !== '*') out += row[i];
  let j = 0;
  return code.replace(/[^ ]/g, () => out[j++]);
}

const puzzles = samplePuzzles('wing.cipher', 30);
const modeOf = (p: Puzzle) => (p.hidden as { mode: string }).mode;

describe('wing.cipher re-solved from what the player sees', () => {
  it('covers every mode', () => {
    expect(new Set(puzzles.map(modeOf))).toEqual(new Set(['caesar-known', 'caesar', 'numbers', 'mirror', 'keyword', 'symbols', 'vigenere', 'rails']));
  });

  it('each puzzle has exactly one reading, and it is the answer', () => {
    for (const p of puzzles) {
      const mode = modeOf(p);
      const setup = setupText(p);
      const want = answerText(p);
      const it = p.interaction as MappingInteraction;
      const letters = it.bench ? it.bench.words.map((w) => w.join('')) : [];
      let readings: string[] = [];
      if (mode === 'caesar-known') {
        // the stated shift, read from the wording
        const m = setup.match(/letter (\d+) places? (later|earlier)/) ?? setup.match(/A is written as ([A-Z])/) ?? setup.match(/13 places away/);
        expect(m, p.id).toBeTruthy();
        const k = /13 places away/.test(m![0]) ? 13 : m![2] === 'later' ? Number(m![1]) : m![2] === 'earlier' ? -Number(m![1]) : m![1].charCodeAt(0) - A;
        expect(letters.map((w) => [...w].map((c) => rot(c, -k)).join('')).join(' '), p.id).toBe(want);
        readings = [...caesarAll(letters).values()];
      } else if (mode === 'caesar') {
        readings = [...caesarAll(letters).values()];
      } else if (mode === 'mirror') {
        readings = [...caesarAll(letters).values()];
        const mir = letters.map(mirrorOf);
        if (mir.every(isWord)) readings.push(mir.join(' '));
      } else if (mode === 'numbers') {
        const blocks = bigCode(p).split('·').map((s) => s.trim());
        const each = blocks.map((b) => splits(b).filter(isWord));
        expect(each.every((r) => r.length === 1), `${p.id}: every block has one word`).toBe(true);
        readings = [each.map((r) => r[0]).join(' ')];
      } else if (mode === 'keyword' || mode === 'symbols') {
        // the given letters, read back from the setup ("K stands for O", "the corner stands for E")
        const given: Record<string, string> = {};
        const told = setup.match(/You are told that (.*?)\./)![1];
        for (const part of told.split(/, | and /)) {
          const m = part.match(/^(?:the )?(.+) stands for ([A-Z])$/)!;
          const sym = mode === 'symbols' ? GLYPHS.find((g) => g.name === m[1])?.id : m[1];
          expect(sym, `${p.id}: given "${part}"`).toBeTruthy();
          given[sym!] = m[2];
        }
        expect(given, p.id).toEqual(it.given);
        const r = substitutionReadings(it.bench!.words, given);
        expect(r.count, `${p.id}: readings`).toBe(1);
        readings = [it.bench!.words.map((w) => w.map((s) => r.map![s]).join('')).join(' ')];
      } else if (mode === 'vigenere') {
        const len = Number(setup.match(/key of (\d) letters/)![1]);
        readings = [...vigenereAll(letters, len)];
      } else if (mode === 'rails') {
        const code = bigCode(p);
        const n = code.replace(/ /g, '').length;
        const seen = new Set<string>();
        for (let r = 1; r <= n; r++) {
          const t = unrail(code, r);
          if (t.split(' ').every(isWord)) seen.add(t);
        }
        readings = [...seen];
      }
      expect(readings, `${p.id} (${mode})`).toEqual([want]);
    }
  });

  it('the letter table (when there is one) decodes the code text into the answer', () => {
    for (const p of puzzles) {
      if (p.answer.type !== 'mapping' || p.interaction.type !== 'mapping' || p.interaction.bench?.keyed) continue;
      const sol = p.answer.solution;
      expect(p.interaction.bench!.words.map((w) => w.map((s) => sol[s]).join('')).join(' '), p.id).toBe(answerText(p));
    }
  });
});
