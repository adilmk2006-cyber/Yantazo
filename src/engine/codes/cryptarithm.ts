/**
 * W12 — cryptarithms: sums written in letters, each letter a different
 * digit, no number starting with 0.
 *
 *  - `solveSum` is the fast column-by-column search with carries used to
 *    find puzzles with exactly one answer.
 *  - `deduceSum` solves the way a person would: each column is a small
 *    equation linked to its neighbours by carries; letters keep the digits
 *    still possible. Steps look at one column, at two neighbouring columns
 *    at once, or try a digit for a letter and follow it ("what if"). A
 *    complete chain also proves the answer unique.
 *
 * Subtraction A − B = C is solved as the addition B + C = A.
 * Multiplication is a word times one letter (AB × C = DEF style).
 */

export type Op = '+' | '−' | '×';

export interface Sum {
  /** Upper-case words; for '−' the first minus the second; for '×' a word times one letter. */
  operands: string[];
  op: Op;
  result: string;
}

/** Distinct letters in reading order (the operands top to bottom, then the result). */
export function lettersOf(s: Sum): string[] {
  return [...new Set([...s.operands.join(''), ...s.result])];
}

/** Letters that start a number (they can't be 0). */
export function leadingOf(s: Sum): Set<string> {
  return new Set([...s.operands, s.result].map((w) => w[0]));
}

export function valueOf(word: string, map: Record<string, number>): number {
  let v = 0;
  for (const ch of word) v = v * 10 + map[ch];
  return v;
}

/** Does the arithmetic hold for this assignment? (Distinctness and leading zeros are not checked here.) */
export function sumHolds(s: Sum, map: Record<string, number>): boolean {
  const [a, b, c] = s.operands.map((w) => valueOf(w, map));
  const r = valueOf(s.result, map);
  if (s.op === '+') return s.operands.reduce((t, w) => t + valueOf(w, map), 0) === r;
  if (s.op === '−') return a - b === r;
  return a * b === r && c === undefined;
}

/** The addition the solver works on: subtraction A − B = C becomes B + C = A. */
export function additionForm(s: Sum): { addends: string[]; total: string } {
  return s.op === '−' ? { addends: [s.operands[1], s.result], total: s.operands[0] } : { addends: s.operands, total: s.result };
}

// ---------- the fast solver ----------

/**
 * Every answer (up to `limit`), as letter → digit maps, by a column search:
 * from the units column leftwards, try digits for the letters being added
 * and read off the digit the result letter must have.
 */
export function solveSum(s: Sum, limit = 2, opts: { given?: Record<string, number>; leadingZero?: boolean } = {}): Record<string, number>[] {
  const letters = lettersOf(s);
  const idx = new Map(letters.map((L, i) => [L, i]));
  // with `leadingZero` (only used to build wrong options) a number may start with 0
  const lead = letters.map((L) => !opts.leadingZero && leadingOf(s).has(L));
  const val = new Int8Array(letters.length).fill(-1);
  let used = 0;
  for (const [L, d] of Object.entries(opts.given ?? {})) {
    const i = idx.get(L);
    if (i === undefined || used & (1 << d) || (d === 0 && lead[i])) return [];
    val[i] = d;
    used |= 1 << d;
  }
  const out: Record<string, number>[] = [];
  const emit = () => out.push(Object.fromEntries(letters.map((L, i) => [L, val[i]])));
  const rev = (w: string) => [...w].reverse().map((ch) => idx.get(ch)!);

  const take = (i: number, d: number) => {
    val[i] = d;
    used |= 1 << d;
  };
  const free = (i: number, d: number) => {
    val[i] = -1;
    used &= ~(1 << d);
  };

  if (s.op === '×') {
    const x = rev(s.operands[0]);
    const m = idx.get(s.operands[1])!;
    const r = rev(s.result);
    if (r.length < x.length || r.length > x.length + 1) return out;
    const col = (j: number, carry: number): void => {
      if (out.length >= limit) return;
      if (j === x.length) {
        // what is left of the carry is the rest of the result
        if (r.length === x.length) {
          if (carry === 0) emit();
          return;
        }
        const R = r[j];
        if (carry === 0) return;
        if (val[R] >= 0) {
          if (val[R] === carry) emit();
          return;
        }
        if (used & (1 << carry)) return;
        take(R, carry);
        emit();
        free(R, carry);
        return;
      }
      const X = x[j];
      const withX = (dx: number) => {
        const p = dx * val[m] + carry;
        const digit = p % 10;
        const R = r[j];
        if (val[R] >= 0) {
          if (val[R] === digit) col(j + 1, (p / 10) | 0);
          return;
        }
        if (used & (1 << digit) || (digit === 0 && lead[R])) return;
        take(R, digit);
        col(j + 1, (p / 10) | 0);
        free(R, digit);
      };
      if (val[X] >= 0) return withX(val[X]);
      for (let d = lead[X] ? 1 : 0; d <= 9; d++) {
        if (used & (1 << d)) continue;
        take(X, d);
        withX(d);
        free(X, d);
      }
    };
    if (val[m] >= 0) col(0, 0);
    else
      for (let d = lead[m] ? 1 : 0; d <= 9; d++) {
        if (used & (1 << d)) continue;
        take(m, d);
        col(0, 0);
        free(m, d);
        if (out.length >= limit) break;
      }
    return out;
  }

  const { addends, total } = additionForm(s);
  const t = rev(total);
  if (addends.some((w) => w.length > total.length)) return out;
  const terms = t.map((_, j) => addends.filter((w) => w.length > j).map((w) => idx.get(w[w.length - 1 - j])!));
  const go = (j: number, k: number, acc: number): void => {
    if (out.length >= limit) return;
    if (j === t.length) {
      if (acc === 0) emit();
      return;
    }
    const list = terms[j];
    if (k < list.length) {
      const L = list[k];
      if (val[L] >= 0) return go(j, k + 1, acc + val[L]);
      for (let d = lead[L] ? 1 : 0; d <= 9; d++) {
        if (used & (1 << d)) continue;
        take(L, d);
        go(j, k + 1, acc + d);
        free(L, d);
      }
      return;
    }
    const digit = acc % 10;
    const carry = (acc / 10) | 0;
    const T = t[j];
    if (val[T] >= 0) {
      if (val[T] === digit) go(j + 1, 0, carry);
      return;
    }
    if (used & (1 << digit) || (digit === 0 && lead[T])) return;
    take(T, digit);
    go(j + 1, 0, carry);
    free(T, digit);
  };
  go(0, 0, 0);
  return out;
}

/**
 * The first column, from the units leftwards, where an assignment fails:
 * the digit the column produces and the letter that should hold it
 * (null when the whole calculation works).
 */
export function firstBrokenColumn(s: Sum, map: Record<string, number>): { j: number; got: number; letter: string | null } | null {
  const m = modelOf(s);
  let carry = 0;
  for (const c of m.columns) {
    const v = (i: number) => map[m.letters[i]];
    const t = m.mult >= 0 ? (c.terms.length ? v(c.terms[0]) * v(m.mult) : 0) + carry : c.terms.reduce((a, i) => a + v(i), 0) + carry;
    const got = t % 10;
    carry = (t / 10) | 0;
    if (c.out < 0 ? t !== 0 : v(c.out) !== got) return { j: c.j, got, letter: c.out < 0 ? null : m.letters[c.out] };
  }
  return carry === 0 ? null : { j: m.columns.length, got: carry, letter: null };
}

// ---------- step-by-step deduction ----------

export type SumTechnique = 'column' | 'pair' | 'whatif';

/** A column: the letters added (or the multiplicand letter), the result letter, and the carries in and out. */
interface Column {
  j: number;
  terms: number[];
  /** The result letter (-1 past the end of a multiplication's result: the carry must then be 0). */
  out: number;
  cin: number;
  cout: number;
}

/** Domains: bit d of a letter's mask = digit d still possible; carries likewise. */
export interface SumState {
  letters: number[];
  carries: number[];
}

export interface SumStep {
  technique: SumTechnique;
  /** Columns looked at (one or two), numbered from the units column (0). */
  columns: number[];
  /** Letters fixed by this step, letters narrowed, carries fixed. */
  fixed: { letter: string; digit: number }[];
  /** Letters still open after the step: the digits left, and those this step ruled out (not counting digits other letters hold). */
  narrowed: { letter: string; digits: number[]; removed: number[] }[];
  carries: { into: number; value: number }[];
  /** What-if steps: the digit tried, what it would have fixed, and the column it broke. */
  tried?: { letter: string; digit: number; broke: number; then: { letter: string; digit: number }[] };
  /** The carry into each column looked at, as known just before the step (null: not known). */
  carriesIn: (number | null)[];
}

export interface SumModel {
  sum: Sum;
  letters: string[];
  columns: Column[];
  /** Highest carry value. */
  maxCarry: number;
  mult: number;
}

export function modelOf(s: Sum): SumModel {
  const letters = lettersOf(s);
  const idx = new Map(letters.map((L, i) => [L, i]));
  const columns: Column[] = [];
  if (s.op === '×') {
    const x = [...s.operands[0]].reverse();
    const r = [...s.result].reverse();
    const n = Math.max(x.length, r.length);
    for (let j = 0; j < n; j++) columns.push({ j, terms: j < x.length ? [idx.get(x[j])!] : [], out: j < r.length ? idx.get(r[j])! : -1, cin: j, cout: j + 1 });
    return { sum: s, letters, columns, maxCarry: 8, mult: idx.get(s.operands[1])! };
  }
  const { addends, total } = additionForm(s);
  const t = [...total].reverse();
  for (let j = 0; j < t.length; j++) columns.push({ j, terms: addends.filter((w) => w.length > j).map((w) => idx.get(w[w.length - 1 - j])!), out: idx.get(t[j])!, cin: j, cout: j + 1 });
  return { sum: s, letters, columns, maxCarry: addends.length - 1, mult: -1 };
}

export function startState(m: SumModel, given: Record<string, number> = {}): SumState {
  const lead = leadingOf(m.sum);
  const letters = m.letters.map((L) => (L in given ? 1 << given[L] : lead.has(L) ? 0x3fe : 0x3ff));
  const all = (1 << (m.maxCarry + 1)) - 1;
  // carry into the units column is 0; out of the last column too
  const carries = Array.from({ length: m.columns.length + 1 }, (_, k) => (k === 0 || k === m.columns.length ? 1 : all));
  return { letters, carries };
}

const bits = (mask: number) => {
  const out: number[] = [];
  for (let d = 0; d <= 9; d++) if (mask & (1 << d)) out.push(d);
  return out;
};
const single = (mask: number) => mask !== 0 && (mask & (mask - 1)) === 0;
const only = (mask: number) => 31 - Math.clz32(mask);

/**
 * Generalised arc consistency on a group of neighbouring columns: every
 * combination of the letters added and the carry in is tried; the result
 * digits and carries out follow. Returns the narrowed domains, or null if
 * nothing fits.
 */
function supportOf(m: SumModel, st: SumState, cols: Column[]): { letters: Map<number, number>; carries: Map<number, number> } | null {
  // variables we choose: the letters added in these columns (and the multiplier), the carry into the first column
  const chosen: number[] = [];
  for (const c of cols) for (const L of c.terms) if (!chosen.includes(L)) chosen.push(L);
  if (m.mult >= 0 && !chosen.includes(m.mult)) chosen.push(m.mult);
  const n = m.letters.length;
  // typed arrays and undo rather than copies: this runs thousands of times per puzzle
  const val = new Int8Array(n).fill(-1);
  let used = 0; // digits held by letters assigned in this enumeration
  const seenL = new Int32Array(n);
  const seenC = new Int32Array(st.carries.length);
  const walkCarry = new Int8Array(cols.length + 1);
  const walkOut = new Int8Array(cols.length);
  let any = false;
  const cin0 = cols[0].cin;
  const cinMask = st.carries[cin0];
  const leaf = () => {
    for (let cin = 0; cin <= m.maxCarry; cin++) {
      if (!(cinMask & (1 << cin))) continue;
      // walk the columns, reading off result digits and carries
      let carry = cin;
      let ok = true;
      let k = 0;
      walkCarry[0] = cin;
      for (let ci = 0; ci < cols.length; ci++) {
        const c = cols[ci];
        let s = carry;
        if (m.mult >= 0) s += c.terms.length ? val[c.terms[0]] * val[m.mult] : 0;
        else for (const L of c.terms) s += val[L];
        const digit = s % 10;
        const next = (s / 10) | 0;
        if (c.out < 0) {
          if (s !== 0) ok = false;
        } else if (val[c.out] >= 0) {
          if (val[c.out] !== digit) ok = false;
        } else if (!(st.letters[c.out] & (1 << digit)) || used & (1 << digit)) {
          // different letters, different digits (among the letters of these columns)
          ok = false;
        } else {
          val[c.out] = digit;
          used |= 1 << digit;
          walkOut[k++] = c.out;
        }
        if (ok && (next > m.maxCarry || !(st.carries[c.cout] & (1 << next)))) ok = false;
        if (!ok) break;
        walkCarry[ci + 1] = next;
        carry = next;
      }
      if (ok) {
        any = true;
        for (const L of chosen) seenL[L] |= 1 << val[L];
        for (let q = 0; q < k; q++) seenL[walkOut[q]] |= 1 << val[walkOut[q]];
        seenC[cin0] |= 1 << walkCarry[0];
        for (let ci = 0; ci < cols.length; ci++) seenC[cols[ci].cout] |= 1 << walkCarry[ci + 1];
      }
      for (let q = 0; q < k; q++) {
        used &= ~(1 << val[walkOut[q]]);
        val[walkOut[q]] = -1;
      }
    }
  };
  const pick = (k: number) => {
    if (k === chosen.length) {
      leaf();
      return;
    }
    const L = chosen[k];
    const mask = st.letters[L] & ~used;
    for (let d = 0; d <= 9; d++) {
      if (!(mask & (1 << d))) continue;
      val[L] = d;
      used |= 1 << d;
      pick(k + 1);
      used &= ~(1 << d);
      val[L] = -1;
    }
  };
  pick(0);
  if (!any) return null;
  const letters = new Map<number, number>();
  for (const L of chosen) letters.set(L, seenL[L]);
  for (const c of cols) if (c.out >= 0) letters.set(c.out, seenL[c.out]);
  const carries = new Map<number, number>([[cin0, seenC[cin0]]]);
  for (const c of cols) carries.set(c.cout, seenC[c.cout]);
  return { letters, carries };
}

/** Cross a fixed letter's digit off every other letter (and, with all ten digits in use, give a digit only one letter can take to that letter). */
function settleDistinct(st: SumState): boolean {
  let changed = false;
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < st.letters.length; i++) {
      if (!single(st.letters[i])) continue;
      for (let k = 0; k < st.letters.length; k++)
        if (k !== i && st.letters[k] & st.letters[i]) {
          st.letters[k] &= ~st.letters[i];
          again = changed = true;
        }
    }
    if (st.letters.length === 10)
      for (let d = 0; d <= 9; d++) {
        const holders = st.letters.map((m, i) => (m & (1 << d) ? i : -1)).filter((i) => i >= 0);
        if (holders.length === 1 && !single(st.letters[holders[0]])) {
          st.letters[holders[0]] = 1 << d;
          again = changed = true;
        }
      }
  }
  return changed;
}

const broken = (st: SumState) => st.letters.some((m) => m === 0) || st.carries.some((m) => m === 0);
const count = (mask: number) => bits(mask).length;

/** How much a support would settle: a letter or carry fixed counts far more than a digit ruled out. */
function gain(st: SumState, sup: { letters: Map<number, number>; carries: Map<number, number> }): number {
  let g = 0;
  for (const [L, mask] of sup.letters) {
    const now = st.letters[L] & mask;
    if (now === st.letters[L]) continue;
    g += (single(now) ? 100 : 0) + count(st.letters[L]) - count(now);
  }
  for (const [k, mask] of sup.carries) {
    const now = st.carries[k] & mask;
    if (now === st.carries[k]) continue;
    g += (single(now) ? 50 : 0) + count(st.carries[k]) - count(now);
  }
  return g;
}

function apply(st: SumState, sup: { letters: Map<number, number>; carries: Map<number, number> }) {
  for (const [L, mask] of sup.letters) st.letters[L] &= mask;
  for (const [k, mask] of sup.carries) st.carries[k] &= mask;
}

/**
 * Narrow the state using the allowed techniques until nothing more follows.
 * Records each step (unless `quiet`). Returns false on a contradiction,
 * with the column that broke.
 */
export function deduceSum(m: SumModel, st: SumState, techniques: ReadonlySet<SumTechnique>, steps: SumStep[] | null, depth = 0): { ok: boolean; broke?: number } {
  const record = (technique: SumTechnique, columns: number[], before: SumState, extra?: Partial<SumStep>) => {
    if (!steps) return;
    const fixed: SumStep['fixed'] = [];
    const narrowed: SumStep['narrowed'] = [];
    const carries: SumStep['carries'] = [];
    const taken = st.letters.reduce((t, mask) => (single(mask) ? t | mask : t), 0);
    st.letters.forEach((mask, i) => {
      if (mask === before.letters[i]) return;
      if (single(mask)) fixed.push({ letter: m.letters[i], digit: only(mask) });
      else narrowed.push({ letter: m.letters[i], digits: bits(mask), removed: bits(before.letters[i] & ~mask & ~taken) });
    });
    st.carries.forEach((mask, k) => {
      if (mask !== before.carries[k] && single(mask) && k < m.columns.length) carries.push({ into: k, value: only(mask) });
    });
    const carriesIn = columns.map((j) => (single(before.carries[j]) ? only(before.carries[j]) : null));
    steps.push({ technique, columns, fixed, narrowed, carries, carriesIn, ...extra });
  };
  const copy = (s: SumState): SumState => ({ letters: s.letters.slice(), carries: s.carries.slice() });
  settleDistinct(st);
  if (broken(st)) return { ok: false };
  for (let guard = 0; guard < 400; guard++) {
    if (st.letters.every(single)) return { ok: true };
    let moved = false;
    // one column at a time: when narrating, the column that settles most (a letter or a carry
    // fixed beats a few digits ruled out); when quiet, simply the first that settles anything
    let best: { c: Column; sup: NonNullable<ReturnType<typeof supportOf>>; score: number } | null = null;
    for (const c of m.columns) {
      const sup = supportOf(m, st, [c]);
      if (!sup) return { ok: false, broke: c.j };
      const score = gain(st, sup);
      if (score > 0 && (!best || score > best.score)) best = { c, sup, score };
      if (best && !steps) break;
    }
    if (best) {
      const before = copy(st);
      apply(st, best.sup);
      settleDistinct(st);
      if (broken(st)) return { ok: false, broke: best.c.j };
      record('column', [best.c.j], before);
      continue;
    }
    // two neighbouring columns together (the carry between them links them)
    if (techniques.has('pair')) {
      let bestPair: { j: number; sup: NonNullable<ReturnType<typeof supportOf>>; score: number } | null = null;
      for (let j = 0; j + 1 < m.columns.length; j++) {
        const pair = [m.columns[j], m.columns[j + 1]];
        const size = pair.flatMap((c) => c.terms).reduce((p, L) => p * bits(st.letters[L]).length, 1);
        if (size > 20000) continue;
        const sup = supportOf(m, st, pair);
        if (!sup) return { ok: false, broke: j + 1 };
        const score = gain(st, sup);
        if (score > 0 && (!bestPair || score > bestPair.score)) bestPair = { j, sup, score };
        if (bestPair && !steps) break;
      }
      if (bestPair) {
        const before = copy(st);
        apply(st, bestPair.sup);
        settleDistinct(st);
        if (broken(st)) return { ok: false, broke: bestPair.j + 1 };
        record('pair', [bestPair.j, bestPair.j + 1], before);
        continue;
      }
    }
    // what if? try a digit for a letter with few left, follow columns and pairs, look for a broken column
    if (techniques.has('whatif') && depth === 0) {
      const order = st.letters
        .map((mask, i) => [i, bits(mask).length] as const)
        .filter(([, k]) => k > 1)
        .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      for (const [L] of order) {
        for (const d of bits(st.letters[L])) {
          const trial = copy(st);
          trial.letters[L] = 1 << d;
          // the trial follows single columns only: a what-if a person can carry in their head
          const trialSteps: SumStep[] = [];
          const r = deduceSum(m, trial, new Set<SumTechnique>(['column']), trialSteps, depth + 1);
          if (r.ok || r.broke === undefined) continue;
          const then = trialSteps.flatMap((x) => x.fixed).filter((x) => x.letter !== m.letters[L]);
          const before = copy(st);
          st.letters[L] &= ~(1 << d);
          settleDistinct(st);
          if (broken(st)) return { ok: false };
          record('whatif', [r.broke], before, { tried: { letter: m.letters[L], digit: d, broke: r.broke, then } });
          moved = true;
          break;
        }
        if (moved) break;
      }
    }
    if (!moved) return { ok: true };
  }
  return { ok: true };
}

/** Solve step by step with the allowed techniques: the steps, and the answer if they reach it. */
export function solveByLogic(s: Sum, techniques: ReadonlySet<SumTechnique>, given: Record<string, number> = {}, quiet = false): { steps: SumStep[]; solved: Record<string, number> | null } {
  const m = modelOf(s);
  const st = startState(m, given);
  const steps: SumStep[] = [];
  const r = deduceSum(m, st, techniques, quiet ? null : steps);
  if (!r.ok || !st.letters.every(single)) return { steps, solved: null };
  return { steps, solved: Object.fromEntries(m.letters.map((L, i) => [L, only(st.letters[i])])) };
}

// ---------- words ----------

const PLACES = ['units', 'tens', 'hundreds', 'thousands', 'ten-thousands', 'hundred-thousands', 'millions', 'ten-millions'];
export const placeName = (j: number) => PLACES[j] ?? `${j + 1}th`;

const listAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const listOr = (xs: (string | number)[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

/** "D + E", "N + R + 1", "S + M + carry", "T × E + carry" — the left side of a column. */
function columnSide(m: SumModel, j: number, carryIn: number | null): string {
  const c = m.columns[j];
  const L = (i: number) => m.letters[i];
  const base = m.mult >= 0 ? (c.terms.length ? `${L(c.terms[0])} × ${L(m.mult)}` : '') : c.terms.map(L).join(' + ');
  const carry = j === 0 || carryIn === 0 ? '' : carryIn !== null ? String(carryIn) : 'carry';
  return [base, carry].filter(Boolean).join(' + ');
}

/** "the units column (D + E ends in Y)" */
function columnText(m: SumModel, j: number, carryIn: number | null): string {
  const c = m.columns[j];
  const side = columnSide(m, j, carryIn);
  const R = m.letters[c.out];
  if (!c.terms.length) return `the ${placeName(j)} column (${R} is only what is carried from the ${placeName(j - 1)} column)`;
  return `the ${placeName(j)} column (${side} ends in ${R})`;
}

/**
 * "D = 7, S is 8 or 9, Y can't be 0, and 1 is carried into the tens column": letters fixed (anywhere),
 * letters of these columns narrowed (what is left when little is, else what was ruled out), carries fixed.
 */
function factsText(m: SumModel, step: SumStep, columns: readonly number[]): string {
  const here = new Set(
    columns
      .flatMap((j) => [...m.columns[j].terms, m.columns[j].out, ...(m.mult >= 0 ? [m.mult] : [])])
      .filter((i) => i >= 0)
      .map((i) => m.letters[i]),
  );
  const parts = [
    ...step.fixed.map((f) => `${f.letter} = ${f.digit}`),
    ...step.narrowed
      .filter((f) => here.has(f.letter) && (f.digits.length <= 3 || f.removed.length))
      .map((f) => (f.digits.length <= 3 ? `${f.letter} is ${listOr(f.digits)}` : `${f.letter} can't be ${listOr(f.removed)}`)),
    ...step.carries
      .filter((c) => columns.includes(c.into) || columns.includes(c.into - 1))
      .map((c) => (c.value === 0 ? `nothing is carried into the ${placeName(c.into)} column` : `${c.value} is carried into the ${placeName(c.into)} column`)),
  ];
  return parts.length ? listAnd(parts) : 'only a few digits are ruled out';
}

/** One deduction in words. */
export function narrateSumStep(s: Sum, step: SumStep): string {
  const m = modelOf(s);
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  if (step.technique === 'whatif') {
    const t = step.tried!;
    const then = t.then.slice(0, 4).map((f) => `${f.letter} would be ${f.digit}`);
    const lead = then.length ? `Then ${listAnd(then)}, and ${columnText(m, t.broke, null)} could no longer work.` : `Then ${columnText(m, t.broke, null)} could not work.`;
    const after = step.fixed.find((f) => f.letter === t.letter);
    const narrowed = step.narrowed.find((f) => f.letter === t.letter);
    const others = { ...step, fixed: step.fixed.filter((f) => f.letter !== t.letter), narrowed: step.narrowed.filter((f) => f.letter !== t.letter) };
    const more = others.fixed.length ? `, and so ${listAnd(others.fixed.map((f) => `${f.letter} = ${f.digit}`))}` : '';
    const leaving = after ? `, which leaves ${t.letter} = ${after.digit}` : narrowed ? `: ${t.letter} is ${listOr(narrowed.digits)}` : '';
    return `Suppose ${t.letter} were ${t.digit}. ${lead} So ${t.letter} is not ${t.digit}${leaving}${more}.`;
  }
  if (step.technique === 'pair') {
    const [a, b] = step.columns;
    return `Take ${columnText(m, a, step.carriesIn[0])} together with ${columnText(m, b, step.carriesIn[1])}: the carry between them links them, so ${factsText(m, step, step.columns)}.`;
  }
  const j = step.columns[0];
  const c = m.columns[j];
  if (!c.terms.length && m.mult < 0)
    return `${s.op === '−' ? s.operands[0] : s.result} is longer than the numbers added, so its first letter ${m.letters[c.out]} is only what is carried from the ${placeName(j - 1)} column: ${factsText(m, step, step.columns)}.`;
  return `${cap(columnText(m, j, step.carriesIn[0]))}: ${factsText(m, step, step.columns)}.`;
}

/**
 * Each column, from the units leftwards, judged from the digits known so far: 'ok' when it adds up,
 * 'bad' when it can't, 'open' while a letter in it (or in a column to its right) is still unknown.
 */
export function columnStatus(s: Sum, digits: Record<string, number>): ('ok' | 'bad' | 'open')[] {
  const m = modelOf(s);
  const out: ('ok' | 'bad' | 'open')[] = [];
  let carry: number | null = 0;
  for (const c of m.columns) {
    const need = [...c.terms, ...(m.mult >= 0 && c.terms.length ? [m.mult] : []), ...(c.out >= 0 ? [c.out] : [])].map((i) => m.letters[i]);
    if (carry === null || need.some((L) => digits[L] === undefined)) {
      out.push('open');
      carry = null;
      continue;
    }
    const v = (i: number) => digits[m.letters[i]];
    const t: number = (m.mult >= 0 ? (c.terms.length ? v(c.terms[0]) * v(m.mult) : 0) : c.terms.reduce((a, i) => a + v(i), 0)) + carry;
    const ok: boolean = c.out < 0 ? t === 0 : v(c.out) === t % 10 && (c.j < m.columns.length - 1 || t < 10);
    out.push(ok ? 'ok' : 'bad');
    carry = ok ? (t / 10) | 0 : null;
  }
  return out;
}
