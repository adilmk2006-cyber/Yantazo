/**
 * Phase 5B — the final lock of a Vault Heist, built together with its key
 * fragments (one per stage). Three kinds:
 *
 *  - combo: a 4–5 symbol code (digits, or shapes); each fragment is one clue —
 *    a tried code with its right-place / wrong-place feedback, or a constraint;
 *  - route: the order in which the vault's rooms are visited, a positional
 *    logic puzzle built from `logic/positional.ts` (each fragment is one clue,
 *    checked with the CSP solver);
 *  - word: each fragment is a letter plus an ordering clue that names another
 *    door; together they spell a themed word from the shared dictionary.
 *
 * Every lock satisfies, by construction and by `metaProblems` below:
 *  1. with all fragments, exactly one answer;
 *  2. without any single fragment, at least two answers;
 *  3. with no fragments, at least 1,000 codes (combo) or 50 candidates (others).
 * Pure and deterministic: everything comes from the rng it is given.
 */
import type { Rng } from '../rng';
import type { ClueSpec, ThemeText } from '../logic/positional';
import { buildCsp, clueFactory, makeConstraint } from '../logic/positional';
import { countSolutions } from '../logic/csp';
import type { HeistTheme } from '../content/heistThemes';
import { dictionary } from '../content/dictionary';
import { ORDINAL_WORDS, range } from '../util';

export type MetaType = 'combo' | 'route' | 'word';

/* ================================================================== */
/* Combination lock                                                     */
/* ================================================================== */

export const SHAPE_NAMES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond'] as const;

export type ComboClue =
  | { kind: 'tried'; guess: number[]; exact: number; near: number }
  | { kind: 'odd'; pos: number; odd: boolean }
  | { kind: 'sum'; total: number }
  | { kind: 'distinct' }
  | { kind: 'is'; pos: number; sym: number }
  | { kind: 'isnt'; pos: number; sym: number }
  | { kind: 'greater'; a: number; b: number }
  | { kind: 'count'; sym: number; n: number };

export interface ComboMeta {
  type: 'combo';
  symbols: 'digits' | 'shapes';
  base: number;
  length: number;
  clues: ComboClue[];
  answer: number[];
}

/** Right-place and wrong-place counts of `guess` against `code`, as on a Mastermind board. */
export function feedback(code: number[], guess: number[]): { exact: number; near: number } {
  let exact = 0;
  const a = new Map<number, number>();
  const b = new Map<number, number>();
  code.forEach((c, i) => {
    if (c === guess[i]) exact++;
    else {
      a.set(c, (a.get(c) ?? 0) + 1);
      b.set(guess[i], (b.get(guess[i]) ?? 0) + 1);
    }
  });
  let near = 0;
  for (const [s, k] of a) near += Math.min(k, b.get(s) ?? 0);
  return { exact, near };
}

export function comboFits(code: number[], c: ComboClue): boolean {
  switch (c.kind) {
    case 'tried': {
      const f = feedback(code, c.guess);
      return f.exact === c.exact && f.near === c.near;
    }
    case 'odd':
      return code[c.pos] % 2 === (c.odd ? 1 : 0);
    case 'sum':
      return code.reduce((x, y) => x + y, 0) === c.total;
    case 'distinct':
      return new Set(code).size === code.length;
    case 'is':
      return code[c.pos] === c.sym;
    case 'isnt':
      return code[c.pos] !== c.sym;
    case 'greater':
      return code[c.a] > code[c.b];
    case 'count':
      return code.filter((x) => x === c.sym).length === c.n;
  }
}

export function allCodes(base: number, length: number): number[][] {
  const out: number[][] = [];
  const total = base ** length;
  for (let k = 0; k < total; k++) {
    const code: number[] = [];
    let x = k;
    for (let i = 0; i < length; i++) {
      code.unshift(x % base);
      x = Math.floor(x / base);
    }
    out.push(code);
  }
  return out;
}

const symName = (m: Pick<ComboMeta, 'symbols'>, s: number) => (m.symbols === 'digits' ? String(s) : SHAPE_NAMES[s]);
export const codeText = (m: Pick<ComboMeta, 'symbols'>, code: number[]) => (m.symbols === 'digits' ? code.join('') : code.map((s) => SHAPE_NAMES[s]).join('–'));
const ord = (i: number) => ORDINAL_WORDS[i] ?? `${i + 1}th`;

export function comboClueText(m: Pick<ComboMeta, 'symbols'>, c: ComboClue): string {
  const unit = m.symbols === 'digits' ? 'digit' : 'symbol';
  const a = (s: number) => (m.symbols === 'digits' ? `a ${s}` : `a ${SHAPE_NAMES[s]}`);
  switch (c.kind) {
    case 'tried': {
      const right = c.exact === 0 ? 'none in the right place' : `${c.exact} in the right place`;
      const wrong = c.near === 0 ? 'none right but in the wrong place' : `${c.near} right but in the wrong place`;
      return `Someone tried ${codeText(m, c.guess)}: ${right}, ${wrong}.`;
    }
    case 'odd':
      return `The ${ord(c.pos)} digit is ${c.odd ? 'odd' : 'even'}.`;
    case 'sum':
      return `The digits add up to ${c.total}.`;
    case 'distinct':
      return `No ${unit} appears twice.`;
    case 'is':
      return `The ${ord(c.pos)} ${unit} is ${m.symbols === 'digits' ? c.sym : a(c.sym)}.`;
    case 'isnt':
      return `The ${ord(c.pos)} ${unit} is not ${m.symbols === 'digits' ? c.sym : a(c.sym)}.`;
    case 'greater':
      return `The ${ord(c.a)} digit is larger than the ${ord(c.b)}.`;
    case 'count':
      return c.n === 0
        ? `There is no ${symName(m, c.sym)} anywhere in the code.`
        : c.n === 1
          ? `There is exactly one ${symName(m, c.sym)} in the code.`
          : `There are exactly ${c.n} ${symName(m, c.sym)}s in the code.`;
  }
}

function comboPool(rng: Rng, m: Omit<ComboMeta, 'clues' | 'answer'>, secret: number[]): ComboClue[] {
  const pool: ComboClue[] = [];
  const L = m.length;
  for (let t = 0; t < 30; t++) {
    const guess = range(L).map(() => rng.int(0, m.base - 1));
    if (guess.join() === secret.join()) continue;
    pool.push({ kind: 'tried', guess, ...feedback(secret, guess) });
  }
  if (new Set(secret).size === L) pool.push({ kind: 'distinct' });
  for (let s = 0; s < m.base; s++) {
    const n = secret.filter((x) => x === s).length;
    if (n <= 2) pool.push({ kind: 'count', sym: s, n });
  }
  for (let i = 0; i < L; i++) {
    pool.push({ kind: 'is', pos: i, sym: secret[i] });
    for (let s = 0; s < m.base; s++) if (s !== secret[i]) pool.push({ kind: 'isnt', pos: i, sym: s });
  }
  if (m.symbols === 'digits') {
    for (let i = 0; i < L; i++) pool.push({ kind: 'odd', pos: i, odd: secret[i] % 2 === 1 });
    pool.push({ kind: 'sum', total: secret.reduce((x, y) => x + y, 0) });
    for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) if (i !== j && secret[i] > secret[j]) pool.push({ kind: 'greater', a: i, b: j });
  }
  return pool;
}

/**
 * Chooses exactly n clues, one after another, aiming each time at a share of
 * the remaining candidates that reaches one answer on the last clue; then
 * checks that every clue is needed. Retries with a fresh secret if not.
 */
function chooseClues<C, X>(rng: Rng, n: number, all: X[], poolFor: () => C[], fits: (x: X, c: C) => boolean, attempts = 120): C[] | null {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const pool = rng.shuffle(poolFor());
    let S = all;
    const chosen: C[] = [];
    for (let step = 0; step < n; step++) {
      const remaining = n - step;
      const target = Math.max(1, S.length ** ((remaining - 1) / remaining));
      let best: { c: C; next: X[]; score: number } | null = null;
      for (const c of pool) {
        if (chosen.includes(c)) continue;
        const next = S.filter((x) => fits(x, c));
        if (next.length >= S.length || next.length === 0) continue;
        if (remaining === 1 && next.length !== 1) continue;
        if (remaining > 1 && next.length === 1) continue;
        const score = Math.abs(Math.log(next.length) - Math.log(target)) + rng.next() * 0.35;
        if (!best || score < best.score) best = { c, next, score };
      }
      if (!best) break;
      chosen.push(best.c);
      S = best.next;
    }
    if (chosen.length !== n || S.length !== 1) continue;
    // every clue needed
    const needed = chosen.every((_, i) => all.filter((x) => chosen.every((c, j) => j === i || fits(x, c))).length >= 2);
    if (needed) return rng.shuffle(chosen);
  }
  return null;
}

/* ---------------- bitsets and a local search over clue choices ---------------- */

type Bits = Uint32Array;
function bitsOf(size: number, pred: (k: number) => boolean): Bits {
  const b = new Uint32Array(Math.ceil(size / 32));
  for (let k = 0; k < size; k++) if (pred(k)) b[k >>> 5] |= 1 << (k & 31);
  return b;
}
function popcount(b: Bits): number {
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    let x = b[i];
    x -= (x >>> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    n += (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }
  return n;
}
function andAll(parts: Bits[], words: number, skip = -1): Bits {
  const out = new Uint32Array(words).fill(0xffffffff);
  parts.forEach((p, i) => {
    if (i === skip) return;
    for (let w = 0; w < words; w++) out[w] &= p[w];
  });
  return out;
}

/**
 * Picks one candidate per slot (slots may share a pool; picks stay distinct)
 * so that together they leave exactly one answer and every pick is needed.
 * Score = log2(answers left) + number of picks that could be dropped; a
 * random local search drives it to zero.
 */
function searchClues(rng: Rng, slots: number[][], bits: Bits[], size: number, iterations = 4000): number[] | null {
  const words = Math.ceil(size / 32);
  // the padding bits beyond `size` must not count: clear them in an all-ones mask
  const mask = bitsOf(size, () => true);
  const count = (parts: Bits[], skip = -1) => {
    const b = andAll(parts, words, skip);
    for (let w = 0; w < words; w++) b[w] &= mask[w];
    return popcount(b);
  };
  const score = (pick: number[]) => {
    const parts = pick.map((c) => bits[c]);
    const c = count(parts);
    if (c !== 1) return Math.log2(c) + pick.length; // too loose: every pick counts as droppable
    let droppable = 0;
    for (let i = 0; i < pick.length; i++) if (count(parts, i) === 1) droppable++;
    return droppable;
  };
  for (let restart = 0; restart < 6; restart++) {
    const pick = slots.map((cands) => rng.pick(cands));
    if (new Set(pick).size !== pick.length) continue;
    let f = score(pick);
    for (let it = 0; it < iterations && f > 0; it++) {
      const i = rng.int(0, slots.length - 1);
      const c = rng.pick(slots[i]);
      if (c === pick[i] || pick.includes(c)) continue;
      const old = pick[i];
      pick[i] = c;
      const g = score(pick);
      if (g <= f || rng.chance(0.02)) f = g;
      else pick[i] = old;
    }
    if (f === 0) return pick;
  }
  return null;
}

export function buildCombo(rng: Rng, n: number): ComboMeta | null {
  const symbols = rng.chance(0.5) ? 'digits' : 'shapes';
  const base = symbols === 'digits' ? 10 : 6;
  const length = symbols === 'digits' ? 4 : rng.pick([4, 5]);
  const all = allCodes(base, length);
  for (let t = 0; t < 6; t++) {
    const secret = range(length).map(() => rng.int(0, base - 1));
    const shape = { type: 'combo' as const, symbols: symbols as ComboMeta['symbols'], base, length };
    const pool = comboPool(rng, shape, secret);
    const bits = pool.map((c) => bitsOf(all.length, (k) => comboFits(all[k], c)));
    const slots = range(n).map(() => range(pool.length));
    const pick = searchClues(rng, slots, bits, all.length);
    if (pick) return { ...shape, clues: pick.map((k) => pool[k]), answer: secret };
  }
  return null;
}

/* ================================================================== */
/* Vault route (positional logic)                                       */
/* ================================================================== */

/** Wording for the route lock, in the shape the positional clue builder expects. */
export const ROUTE_THEME: ThemeText = {
  id: 'heist-route',
  geometry: 'line',
  intro: (names, n) => `The guards’ route passes through ${n} rooms, each once: ${names.join(', ')}.`,
  slot: (i) => `${ORDINAL_WORDS[i]} on the route`,
  at: (a, i) => `${a} is the ${ORDINAL_WORDS[i]} room on the route.`,
  notAt: (a, i) => `${a} is not the ${ORDINAL_WORDS[i]} room on the route.`,
  before: (a, b) => `The guards reach ${a} at some point before ${b}.`,
  justBefore: (a, b) => `The guards go straight from ${a} to ${b}.`,
  adjacent: (a, b) => `${a} and ${b} are visited one straight after the other (in some order).`,
  notAdjacent: (a, b) => `${a} and ${b} are never visited one straight after the other.`,
  gap: (a, b, g) => `Exactly ${g === 1 ? 'one room lies' : `${g} rooms lie`} between ${a} and ${b} on the route.`,
  end: (a) => `${a} is either the first or the last room on the route.`,
  notEnd: (a) => `${a} is neither the first nor the last room on the route.`,
  between: (a, b, c) => `${a} is visited somewhere between ${b} and ${c}.`,
  gapAfter: (a, b, k) => `${b} comes exactly ${k} rooms after ${a}.`,
  elim: (a, slots) => `${a} cannot be ${slots.join(' or ')}.`,
  assign: (a, slot) => `${a} must be ${slot}.`,
  fact: (a, slot) => `${a} is ${slot}.`,
  question: 'In what order do the guards visit the rooms?',
};

export interface RouteMeta {
  type: 'route';
  rooms: string[];
  clues: ClueSpec[];
  texts: string[];
  /** answer[r] = position (0-based) of room r on the route. */
  answer: number[];
}

export function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const p of permutations(n - 1)) for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return out;
}

export function buildRoute(rng: Rng, n: number, theme: HeistTheme): RouteMeta | null {
  const k = n <= 5 ? 5 : 6;
  const rooms = rng.sample(theme.rooms, k);
  const perms = permutations(k); // perms[x][room] = position
  for (let t = 0; t < 6; t++) {
    const pos = rng.shuffle(range(k));
    const makers = clueFactory(ROUTE_THEME, k, pos, k).filter((mk) => mk.kind !== 'at');
    const poolFor = () => makers.flatMap((mk) => mk.make());
    const test = (spec: ClueSpec) => makeConstraint(spec, ROUTE_THEME, rooms, k);
    const cache = new Map<string, ReturnType<typeof test>>();
    const fits = (p: number[], spec: ClueSpec) => {
      const key = JSON.stringify(spec);
      let c = cache.get(key);
      if (!c) cache.set(key, (c = test(spec)));
      return c.test(c.vars.map((v) => p[v]));
    };
    const clues = chooseClues(rng, n, perms, poolFor, fits, 20);
    if (!clues) continue;
    // confirm with the CSP solver: one solution with every clue, two or more without any one
    const csp = (specs: ClueSpec[]) =>
      buildCsp(
        ROUTE_THEME,
        rooms,
        k,
        specs.map((s) => ({ ...s, constraint: test(s) })),
      );
    if (countSolutions(csp(clues), 2).count !== 1) continue;
    if (!clues.every((_, i) => countSolutions(csp(clues.filter((__, j) => j !== i)), 2).count >= 2)) continue;
    return { type: 'route', rooms, clues, texts: clues.map((c) => test(c).text), answer: pos };
  }
  return null;
}

/* ================================================================== */
/* Word lock                                                            */
/* ================================================================== */

export type WordClue =
  | { kind: 'first' }
  | { kind: 'last' }
  | { kind: 'nth'; k: number }
  | { kind: 'rightAfter'; ref: number }
  | { kind: 'rightBefore'; ref: number }
  | { kind: 'twoAfter'; ref: number }
  | { kind: 'before'; ref: number }
  | { kind: 'after'; ref: number }
  | { kind: 'apart'; ref: number };

export interface WordMeta {
  type: 'word';
  word: string;
  /** letters[i] is fragment i's letter. */
  letters: string[];
  /** clues[i] is about fragment i's letter. */
  clues: WordClue[];
  /** Door names, so the clues can name them. */
  doors: string[];
  answer: string;
}

/** Does placing fragment letters at positions p (p[i] = position of fragment i) satisfy clue i? */
export function wordFits(p: number[], i: number, c: WordClue, n: number): boolean {
  const me = p[i];
  switch (c.kind) {
    case 'first':
      return me === 0;
    case 'last':
      return me === n - 1;
    case 'nth':
      return me === c.k;
    case 'rightAfter':
      return me === p[c.ref] + 1;
    case 'rightBefore':
      return me === p[c.ref] - 1;
    case 'twoAfter':
      return me === p[c.ref] + 2;
    case 'before':
      return me < p[c.ref];
    case 'after':
      return me > p[c.ref];
    case 'apart':
      return Math.abs(me - p[c.ref]) > 1;
  }
}

export function wordClueText(m: Pick<WordMeta, 'doors'>, c: WordClue): string {
  const door = (j: number) => `the ${m.doors[j]}`;
  switch (c.kind) {
    case 'first':
      return 'This is the first letter of the word.';
    case 'last':
      return 'This is the last letter of the word.';
    case 'nth':
      return `This is the ${ORDINAL_WORDS[c.k]} letter of the word.`;
    case 'rightAfter':
      return `This letter comes straight after the letter from ${door(c.ref)}.`;
    case 'rightBefore':
      return `This letter comes straight before the letter from ${door(c.ref)}.`;
    case 'twoAfter':
      return `This letter comes two places after the letter from ${door(c.ref)}.`;
    case 'before':
      return `This letter comes somewhere before the letter from ${door(c.ref)}.`;
    case 'after':
      return `This letter comes somewhere after the letter from ${door(c.ref)}.`;
    case 'apart':
      return `This letter is not next to the letter from ${door(c.ref)}.`;
  }
}

function wordCandidates(p: number[], i: number, n: number): WordClue[] {
  const out: WordClue[] = [];
  const me = p[i];
  if (me === 0) out.push({ kind: 'first' });
  if (me === n - 1) out.push({ kind: 'last' });
  if (me !== 0 && me !== n - 1) out.push({ kind: 'nth', k: me });
  for (let j = 0; j < n; j++) {
    if (j === i) continue;
    if (me === p[j] + 1) out.push({ kind: 'rightAfter', ref: j });
    if (me === p[j] - 1) out.push({ kind: 'rightBefore', ref: j });
    if (me === p[j] + 2) out.push({ kind: 'twoAfter', ref: j });
    if (me < p[j]) out.push({ kind: 'before', ref: j });
    if (me > p[j]) out.push({ kind: 'after', ref: j });
    if (Math.abs(me - p[j]) > 1) out.push({ kind: 'apart', ref: j });
  }
  return out;
}

const wordCount = (perms: number[][], clues: (WordClue | null)[], n: number) => perms.filter((p) => clues.every((c, i) => !c || wordFits(p, i, c, n))).length;

export function buildWord(rng: Rng, n: number, theme: HeistTheme): WordMeta | null {
  const words = theme.words[n as 5 | 6 | 7];
  if (!words?.length) return null;
  const perms = permutations(n);
  for (let t = 0; t < 8; t++) {
    const word = rng.pick(words);
    const p = rng.shuffle(range(n)); // fragment i holds letter p[i] of the word
    const cands = range(n).map((i) => wordCandidates(p, i, n));
    // candidates are numbered across fragments; slot i may only use its own
    const flat: { i: number; c: WordClue }[] = cands.flatMap((cs, i) => cs.map((c) => ({ i, c })));
    const bits = flat.map(({ i, c }) => bitsOf(perms.length, (k) => wordFits(perms[k], i, c, n)));
    const slots = range(n).map((i) => flat.map((f, k) => (f.i === i ? k : -1)).filter((k) => k >= 0));
    const pick = searchClues(rng, slots, bits, perms.length);
    if (!pick) continue;
    const clues = pick.map((k) => flat[k].c);
    const letters = range(n).map((i) => word[p[i]]);
    return { type: 'word', word, letters, clues, doors: theme.doors.slice(0, n), answer: word };
  }
  return null;
}

/* ================================================================== */
/* Common                                                               */
/* ================================================================== */

export type MetaDef = ComboMeta | RouteMeta | WordMeta;

export function fragmentTexts(m: MetaDef): string[] {
  if (m.type === 'combo') return m.clues.map((c) => comboClueText(m, c));
  if (m.type === 'route') return m.texts;
  return m.clues.map((c, i) => `${m.letters[i]} — ${wordClueText(m, c)}`);
}

/** Answers left when only the fragments in `keep` are known (exhaustive). */
export function metaSolutionCount(m: MetaDef, keep: boolean[]): number {
  if (m.type === 'combo') return allCodes(m.base, m.length).filter((x) => m.clues.every((c, i) => !keep[i] || comboFits(x, c))).length;
  if (m.type === 'route') {
    const k = m.rooms.length;
    const cons = m.clues.map((s) => makeConstraint(s, ROUTE_THEME, m.rooms, k));
    return permutations(k).filter((p) => cons.every((c, i) => !keep[i] || c.test(c.vars.map((v) => p[v])))).length;
  }
  const n = m.letters.length;
  return wordCount(
    permutations(n),
    m.clues.map((c, i) => (keep[i] ? c : null)),
    n,
  );
}

/** The rules of H2, checked: [] when the lock is sound. */
export function metaProblems(m: MetaDef): string[] {
  const n = m.type === 'combo' || m.type === 'route' ? m.clues.length : m.letters.length;
  const out: string[] = [];
  if (
    metaSolutionCount(
      m,
      range(n).map(() => true),
    ) !== 1
  )
    out.push('not exactly one answer with every fragment');
  for (let i = 0; i < n; i++)
    if (
      metaSolutionCount(
        m,
        range(n).map((j) => j !== i),
      ) < 2
    )
      out.push(`fragment ${i + 1} is not needed`);
  const none = m.type === 'combo' ? m.base ** m.length : m.type === 'route' ? permutations(m.rooms.length).length : [...dictionary().all].filter((w) => w.length === n && /^[a-z]+$/.test(w)).length;
  if (none < (m.type === 'combo' ? 1000 : 50)) out.push(`only ${none} possible answers with no fragments`);
  return out;
}

export function buildMeta(type: MetaType, rng: Rng, n: number, theme: HeistTheme): MetaDef | null {
  return type === 'combo' ? buildCombo(rng, n) : type === 'route' ? buildRoute(rng, n, theme) : buildWord(rng, n, theme);
}

/* ---------------- checking an attempt ---------------- */

export type MetaAttempt = { type: 'combo'; code: number[] } | { type: 'route'; order: number[] } | { type: 'word'; word: string };
export interface MetaVerdict {
  ok: boolean;
  /** What a wrong attempt teaches. */
  message: string;
}

export function checkMeta(m: MetaDef, a: MetaAttempt): MetaVerdict {
  if (m.type === 'combo' && a.type === 'combo') {
    if (a.code.join() === m.answer.join()) return { ok: true, message: 'The dial turns. The lock is open.' };
    const f = feedback(m.answer, a.code);
    const unit = m.symbols === 'digits' ? 'digit' : 'symbol';
    return { ok: false, message: `${f.exact} ${unit}${f.exact === 1 ? ' is' : 's are'} in the right place, and ${f.near} more ${f.near === 1 ? 'is' : 'are'} right but in the wrong place.` };
  }
  if (m.type === 'route' && a.type === 'route') {
    // a.order[slot] = room index
    const k = m.rooms.length;
    if (a.order.length !== k || new Set(a.order).size !== k || a.order.some((r) => r < 0 || r >= k)) return { ok: false, message: 'Put every room on the route exactly once.' };
    const pos = range(k).map((r) => a.order.indexOf(r));
    if (pos.join() === m.answer.join()) return { ok: true, message: 'The guards’ route is right. The vault door unlocks.' };
    const i = m.clues.findIndex((s) => {
      const c = makeConstraint(s, ROUTE_THEME, m.rooms, k);
      return !c.test(c.vars.map((v) => pos[v]));
    });
    return { ok: false, message: i >= 0 ? `That route breaks fragment ${i + 1}: “${m.texts[i]}”` : 'That route fits every fragment but is not the one the lock wants.' };
  }
  if (m.type === 'word' && a.type === 'word') {
    const w = a.word.trim().toUpperCase();
    if (w === m.answer) return { ok: true, message: 'The letters click into place. The vault opens.' };
    const n = m.letters.length;
    if (w.length !== n || [...w].sort().join('') !== [...m.letters].sort().join('')) return { ok: false, message: `Use each fragment’s letter exactly once (${n} letters).` };
    // map letters to fragments (letters are all different)
    const p = range(n).map((i) => w.indexOf(m.letters[i]));
    const i = m.clues.findIndex((c, j) => !wordFits(p, j, c, n));
    return { ok: false, message: i >= 0 ? `That breaks fragment ${i + 1}: “${fragmentTexts(m)[i]}”` : 'That fits every fragment but is not the word.' };
  }
  return { ok: false, message: 'That is not an answer for this lock.' };
}
