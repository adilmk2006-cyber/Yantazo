/**
 * W11 — the suspect grid. Every person in a small grid is either a criminal
 * or innocent, and everyone who speaks tells the truth. Clues talk about
 * neighbours (the up-to-eight people around someone, diagonals included),
 * rows, columns, jobs, pairs of people and the edge of the grid.
 *
 * A clue is a test on the assignment (bit i set = person i is a criminal),
 * built from masks so counting is fast. The deduction chain settles people
 * the way a solver would: from one clue on its own, from two clues that
 * share people, or — at the top tier — from all the clues together; each
 * deduction is checked by trying every arrangement of the unsettled people
 * the clues involve, so a complete chain also proves the answer unique.
 */
import type { Rng } from '../rng';

export interface Board {
  rows: number;
  cols: number;
  names: string[];
  /** Job of each person (singular, lower case). */
  jobs: string[];
}

export type SuspectClue =
  | { kind: 'neigh'; of: number; count: number }
  | { kind: 'row'; row: number; count: number }
  | { kind: 'col'; col: number; count: number }
  | { kind: 'job'; job: string; count: number }
  | {
      kind: 'pair';
      a: number;
      b: number;
      rel: 'one' | 'both' | 'neither' | 'atleast';
    }
  | { kind: 'rowjob'; row: number; job: string }
  | { kind: 'edge'; count: number }
  | { kind: 'more'; a: number; b: number };

export type ClueKind = SuspectClue['kind'];

// ---------- masks ----------

const POP = (() => {
  const t = new Uint8Array(1 << 16);
  for (let i = 1; i < t.length; i++) t[i] = t[i >> 1] + (i & 1);
  return t;
})();
export const popcount = (x: number) => POP[x & 0xffff] + POP[(x >>> 16) & 0xffff];

export function neighboursOf(b: Pick<Board, 'rows' | 'cols'>, i: number): number[] {
  const r = Math.floor(i / b.cols);
  const c = i % b.cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && cc >= 0 && rr < b.rows && cc < b.cols) out.push(rr * b.cols + cc);
    }
  return out;
}

const maskOf = (cells: readonly number[]) => cells.reduce((m, i) => m | (1 << i), 0);

export function rowCells(b: Pick<Board, 'rows' | 'cols'>, r: number): number[] {
  return Array.from({ length: b.cols }, (_, c) => r * b.cols + c);
}
export function colCells(b: Pick<Board, 'rows' | 'cols'>, c: number): number[] {
  return Array.from({ length: b.rows }, (_, r) => r * b.cols + c);
}
export function edgeCells(b: Pick<Board, 'rows' | 'cols'>): number[] {
  const out: number[] = [];
  for (let i = 0; i < b.rows * b.cols; i++) {
    const r = Math.floor(i / b.cols);
    const c = i % b.cols;
    if (r === 0 || c === 0 || r === b.rows - 1 || c === b.cols - 1) out.push(i);
  }
  return out;
}
export function jobCells(b: Board, job: string): number[] {
  return b.jobs.map((j, i) => (j === job ? i : -1)).filter((i) => i >= 0);
}

/** The people a clue talks about. */
export function clueScope(b: Board, c: SuspectClue): number[] {
  switch (c.kind) {
    case 'neigh':
      return neighboursOf(b, c.of);
    case 'row':
      return rowCells(b, c.row);
    case 'col':
      return colCells(b, c.col);
    case 'job':
      return jobCells(b, c.job);
    case 'pair':
      return [c.a, c.b];
    case 'rowjob':
      return rowCells(b, c.row);
    case 'edge':
      return edgeCells(b);
    case 'more':
      return [...new Set([...neighboursOf(b, c.a), ...neighboursOf(b, c.b)])];
  }
}

/** A compiled clue: a fast test on an assignment. */
export type Test = (x: number) => boolean;

export function compile(b: Board, c: SuspectClue): Test {
  switch (c.kind) {
    case 'neigh': {
      const m = maskOf(neighboursOf(b, c.of));
      return (x) => popcount(x & m) === c.count;
    }
    case 'row':
    case 'col':
    case 'job':
    case 'edge': {
      const m = maskOf(clueScope(b, c));
      return (x) => popcount(x & m) === c.count;
    }
    case 'pair': {
      const ma = 1 << c.a;
      const mb = 1 << c.b;
      const n = (x: number) => (x & ma ? 1 : 0) + (x & mb ? 1 : 0);
      return c.rel === 'one' ? (x) => n(x) === 1 : c.rel === 'both' ? (x) => n(x) === 2 : c.rel === 'neither' ? (x) => n(x) === 0 : (x) => n(x) >= 1;
    }
    case 'rowjob': {
      const row = maskOf(rowCells(b, c.row));
      const job = maskOf(jobCells(b, c.job));
      // every criminal in the row has the job. Read loosely, this is also true of a row with no
      // criminals; the generator only says it of rows that have some, and uniqueness is proved
      // under the loose reading, so the answer is the only one whichever way a player reads it.
      return (x) => (x & row & ~job) === 0;
    }
    case 'more': {
      const ma = maskOf(neighboursOf(b, c.a));
      const mb = maskOf(neighboursOf(b, c.b));
      return (x) => popcount(x & ma) > popcount(x & mb);
    }
  }
}

// ---------- words ----------

const plural = (job: string) => (/(s|sh|ch)$/.test(job) ? `${job}es` : `${job}s`);
const article = (job: string) => (/^[aeiou]/.test(job) ? 'an' : 'a');
const crim = (k: number) => (k === 1 ? 'is a criminal' : 'are criminals');

export function clueText(b: Board, c: SuspectClue, speaker: number): string {
  const N = (i: number) => b.names[i];
  switch (c.kind) {
    case 'neigh': {
      const whose = c.of === speaker ? 'my' : `${N(c.of)}’s`;
      const total = neighboursOf(b, c.of).length;
      if (c.count === 0) return `None of ${whose} neighbours are criminals.`;
      if (c.count === total) return `All of ${whose} neighbours are criminals.`;
      return `Exactly ${c.count} of ${whose} neighbours ${crim(c.count)}.`;
    }
    case 'row':
    case 'col': {
      const name = c.kind === 'row' ? `row ${c.row + 1}` : `column ${c.col + 1}`;
      const total = c.kind === 'row' ? b.cols : b.rows;
      const Name = name[0].toUpperCase() + name.slice(1);
      if (c.count === 0) return `There are no criminals in ${name}.`;
      if (c.count === total) return `Everyone in ${name} is a criminal.`;
      return `${Name} has exactly ${c.count} criminal${c.count === 1 ? '' : 's'}.`;
    }
    case 'job': {
      const total = jobCells(b, c.job).length;
      if (c.count === 0) return `None of the ${plural(c.job)} are criminals.`;
      if (c.count === total) return `All of the ${plural(c.job)} are criminals.`;
      return `Exactly ${c.count} of the ${plural(c.job)} ${crim(c.count)}.`;
    }
    case 'pair':
      return c.rel === 'one'
        ? `Exactly one of ${N(c.a)} and ${N(c.b)} is a criminal.`
        : c.rel === 'both'
          ? `${N(c.a)} and ${N(c.b)} are both criminals.`
          : c.rel === 'neither'
            ? `${N(c.a)} and ${N(c.b)} are both innocent.`
            : `At least one of ${N(c.a)} and ${N(c.b)} is a criminal.`;
    case 'rowjob':
      return `Every criminal in row ${c.row + 1} is ${article(c.job)} ${c.job}.`;
    case 'edge':
      return c.count === 0 ? 'Nobody around the edge of the grid is a criminal.' : `Exactly ${c.count} of the people around the edge of the grid ${crim(c.count)}.`;
    case 'more':
      return `${N(c.a)} has more criminal neighbours than ${N(c.b)}.`;
  }
}

// ---------- making true clues ----------

/** A random clue for `speaker` that is true for `solution`, drawn from the allowed kinds. */
export function trueClue(b: Board, solution: number, speaker: number, kinds: readonly ClueKind[], rng: Rng): SuspectClue | null {
  const n = b.rows * b.cols;
  const count = (cells: number[]) => popcount(solution & maskOf(cells));
  const isC = (i: number) => (solution >> i) & 1;
  for (let tries = 0; tries < 20; tries++) {
    const kind = rng.pick(kinds);
    switch (kind) {
      case 'neigh': {
        // usually about the speaker, sometimes about a neighbour
        const of = rng.chance(0.7) ? speaker : rng.pick(neighboursOf(b, speaker));
        return { kind, of, count: count(neighboursOf(b, of)) };
      }
      case 'row': {
        const row = rng.int(0, b.rows - 1);
        return { kind, row, count: count(rowCells(b, row)) };
      }
      case 'col': {
        const col = rng.int(0, b.cols - 1);
        return { kind, col, count: count(colCells(b, col)) };
      }
      case 'job': {
        const job = rng.pick([...new Set(b.jobs)]);
        return { kind, job, count: count(jobCells(b, job)) };
      }
      case 'pair': {
        const pool = Array.from({ length: n }, (_, i) => i).filter((i) => i !== speaker);
        const [a, c2] = rng.sample(pool, 2).sort((p, q) => p - q);
        const k = isC(a) + isC(c2);
        const rel = k === 1 ? (rng.chance(0.25) ? 'atleast' : 'one') : k === 2 ? (rng.chance(0.5) ? 'both' : 'atleast') : 'neither';
        return { kind, a, b: c2, rel };
      }
      case 'rowjob': {
        // a row whose criminals all share a job that not everyone in the row has
        const rows = rng.shuffle(Array.from({ length: b.rows }, (_, r) => r));
        for (const row of rows) {
          const crims = rowCells(b, row).filter((i) => isC(i));
          if (!crims.length) continue;
          const jobs = new Set(crims.map((i) => b.jobs[i]));
          if (jobs.size !== 1) continue;
          const job = [...jobs][0];
          if (rowCells(b, row).every((i) => b.jobs[i] === job)) continue;
          return { kind, row, job };
        }
        continue;
      }
      case 'edge':
        return { kind, count: count(edgeCells(b)) };
      case 'more': {
        const nb = (i: number) => count(neighboursOf(b, i));
        const pairs: [number, number][] = [];
        for (let a = 0; a < n; a++) for (let c2 = 0; c2 < n; c2++) if (a !== c2 && nb(a) > nb(c2)) pairs.push([a, c2]);
        if (!pairs.length) continue;
        const [a, c2] = rng.pick(pairs);
        return { kind, a, b: c2 };
      }
    }
  }
  return null;
}

// ---------- deduction ----------

export type Technique = 'single' | 'pair' | 'probe';

export interface SuspectStep {
  /** Speakers whose clues were used. */
  speakers: number[];
  technique: Technique;
  /** People settled by this step, with their state (true = criminal). */
  settled: { p: number; criminal: boolean }[];
  /** People already known in the clues' scope (for the wording). */
  context: { p: number; criminal: boolean }[];
  /** What-if steps: the assumption tried, what would follow from it, and the clue it broke. */
  assumed?: {
    p: number;
    criminal: boolean;
    broken: number;
    then: { p: number; criminal: boolean }[];
  };
}

/**
 * Every assignment of the unknown people in `vars` (others fixed by
 * `known`) that passes `tests`; returns, for each var, whether it was
 * always criminal (1), always innocent (0) or mixed (-1). null when none.
 */
function agreement(vars: number[], known: Map<number, boolean>, tests: Test[]): Map<number, number> | null {
  let base = 0;
  for (const [p, c] of known) if (c) base |= 1 << p;
  let always1 = (1 << vars.length) - 1;
  let always0 = (1 << vars.length) - 1;
  let any = false;
  for (let m = 0; m < 1 << vars.length; m++) {
    let x = base;
    for (let k = 0; k < vars.length; k++) if (m & (1 << k)) x |= 1 << vars[k];
    if (!tests.every((t) => t(x))) continue;
    any = true;
    always1 &= m;
    always0 &= ~m;
  }
  if (!any) return null;
  const out = new Map<number, number>();
  vars.forEach((p, k) => out.set(p, always1 & (1 << k) ? 1 : always0 & (1 << k) ? 0 : -1));
  return out;
}

/** Every full assignment consistent with the tests and the known people (up to `limit`), by search with early checks. */
export function modelsOf(b: Board, clues: readonly (SuspectClue | null)[], known: Map<number, boolean>, limit: number): number[] {
  const n = b.rows * b.cols;
  const list = clues.map((c) => (c ? { scope: maskOf(clueScope(b, c)), test: compile(b, c) } : null)).filter((x): x is { scope: number; test: Test } => !!x);
  const order = Array.from({ length: n }, (_, i) => i).filter((i) => !known.has(i));
  let base = 0;
  let decided = 0;
  for (const [p, c] of known) {
    decided |= 1 << p;
    if (c) base |= 1 << p;
  }
  const out: number[] = [];
  const go = (k: number, x: number, done: number) => {
    if (out.length >= limit) return;
    // check every clue whose people are all decided
    for (const cl of list) if ((cl.scope & done) === cl.scope && !cl.test(x)) return;
    if (k === order.length) {
      out.push(x);
      return;
    }
    const p = order[k];
    go(k + 1, x, done | (1 << p));
    go(k + 1, x | (1 << p), done | (1 << p));
  };
  go(0, base, decided);
  return out;
}

/** Counting clues settle people on their own only when the count leaves no choice. */
function countClue(c: SuspectClue): number | null {
  return c.kind === 'neigh' || c.kind === 'row' || c.kind === 'col' || c.kind === 'job' || c.kind === 'edge' ? c.count : null;
}

/** Settle people step by step with the allowed techniques. */
export function deduce(
  b: Board,
  clues: readonly (SuspectClue | null)[],
  known0: Map<number, boolean>,
  techniques: ReadonlySet<Technique>,
): {
  steps: SuspectStep[];
  known: Map<number, boolean>;
  complete: boolean;
  contradiction: boolean;
  brokenBy?: number;
} {
  const n = b.rows * b.cols;
  const known = new Map(known0);
  const steps: SuspectStep[] = [];
  const speakers = clues.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  const scope = new Map(speakers.map((s) => [s, clueScope(b, clues[s]!)]));
  const test = new Map(speakers.map((s) => [s, compile(b, clues[s]!)]));
  // a clue (or pair) only needs another look when someone it covers has been settled since the last one
  const seen = new Map<string, number>();
  const fresh = (key: string, cells: number[]) => {
    const k = cells.reduce((m, p) => m + (known.has(p) ? 1 : 0), 0);
    if (seen.get(key) === k) return false;
    seen.set(key, k);
    return true;
  };
  const record = (used: number[], technique: Technique, agree: Map<number, number>, inScope: number[]) => {
    const settled = [...agree].filter(([, v]) => v !== -1).map(([p, v]) => ({ p, criminal: v === 1 }));
    if (!settled.length) return false;
    const context = inScope.filter((p) => known.has(p)).map((p) => ({ p, criminal: known.get(p)! }));
    for (const s of settled) known.set(s.p, s.criminal);
    steps.push({ speakers: used, technique, settled, context });
    return true;
  };
  for (let guard = 0; guard < n * 4 && known.size < n; guard++) {
    let moved = false;
    // one clue on its own
    for (const s of speakers) {
      const cells = scope.get(s)!;
      if (!fresh(`s${s}`, cells)) continue;
      const vars = cells.filter((p) => !known.has(p));
      const count = countClue(clues[s]!);
      let agree: Map<number, number> | null;
      if (count !== null) {
        // a count: all of the unknown people are criminals, all innocent, or nothing follows
        const need = count - cells.filter((p) => known.get(p) === true).length;
        if (need < 0 || need > vars.length) agree = null;
        else agree = new Map(vars.map((p) => [p, need === 0 ? 0 : need === vars.length ? 1 : -1]));
      } else agree = agreement(vars, known, [test.get(s)!]);
      if (!agree)
        return {
          steps,
          known,
          complete: false,
          contradiction: true,
          brokenBy: s,
        };
      if (vars.length && record([s], 'single', agree, cells)) {
        moved = true;
        break;
      }
    }
    if (moved) continue;
    // two clues that share people
    if (techniques.has('pair'))
      for (let i = 0; i < speakers.length && !moved; i++)
        for (let j = i + 1; j < speakers.length && !moved; j++) {
          const a = scope.get(speakers[i])!;
          const c2 = scope.get(speakers[j])!;
          if (!a.some((p) => c2.includes(p))) continue;
          const all = [...new Set([...a, ...c2])];
          const vars = all.filter((p) => !known.has(p));
          if (!vars.length || vars.length > 12) continue;
          if (!fresh(`p${speakers[i]}.${speakers[j]}`, all)) continue;
          const agree = agreement(vars, known, [test.get(speakers[i])!, test.get(speakers[j])!]);
          if (!agree)
            return {
              steps,
              known,
              complete: false,
              contradiction: true,
              brokenBy: speakers[j],
            };
          if (record([speakers[i], speakers[j]], 'pair', agree, all)) moved = true;
        }
    if (moved) continue;
    // what if? assume a state, follow single clues and pairs, and look for a broken clue —
    // trying first the people that the most clues talk about
    if (techniques.has('probe')) {
      const touched = (p: number) => speakers.filter((s) => scope.get(s)!.includes(p)).length;
      // at most six people are tried: a what-if a solver would think of starts where the clues crowd
      const order = [...Array(n).keys()]
        .filter((p) => !known.has(p))
        .sort((x, y) => touched(y) - touched(x) || x - y)
        .slice(0, 6);
      for (const p of order) {
        if (moved) break;
        for (const guess of [true, false]) {
          const sub = deduce(b, clues, new Map([...known, [p, guess]]), new Set<Technique>(['single', 'pair']));
          if (!sub.contradiction) continue;
          known.set(p, !guess);
          const then = sub.steps.flatMap((st) => st.settled);
          steps.push({
            speakers: [sub.brokenBy!],
            technique: 'probe',
            settled: [{ p, criminal: !guess }],
            context: [],
            assumed: { p, criminal: guess, broken: sub.brokenBy!, then },
          });
          moved = true;
          break;
        }
      }
    }
    if (!moved) break;
  }
  // the loop stops once everyone is settled: a clue not looked at since its last person was
  // settled may still be broken (this is how a what-if often ends)
  if (known.size === n) {
    let x = 0;
    for (const [p, c] of known) if (c) x |= 1 << p;
    for (const s of speakers) if (!test.get(s)!(x)) return { steps, known, complete: false, contradiction: true, brokenBy: s };
  }
  return { steps, known, complete: known.size === n, contradiction: false };
}

// ---------- narration ----------

export const listAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** "Ada and Ben are criminals, and Cleo is innocent". */
export function verdictText(b: Board, list: readonly { p: number; criminal: boolean }[]): string {
  const c = list.filter((x) => x.criminal).map((x) => b.names[x.p]);
  const i = list.filter((x) => !x.criminal).map((x) => b.names[x.p]);
  return [c.length ? `${listAnd(c)} ${c.length === 1 ? 'is a criminal' : 'are criminals'}` : '', i.length ? `${listAnd(i)} ${i.length === 1 ? 'is innocent' : 'are innocent'}` : '']
    .filter(Boolean)
    .join(', and ');
}

/**
 * One deduction in words. The people it settles always come last, after
 * ", so" or ". So", so the verdict can be read back on its own.
 */
export function narrateStep(b: Board, clues: readonly (SuspectClue | null)[], s: SuspectStep): string {
  const N = (p: number) => b.names[p];
  const quote = (sp: number) => `“${clueText(b, clues[sp]!, sp)}”`;
  if (s.technique === 'probe') {
    const a = s.assumed!;
    const shown = a.then.slice(0, 6);
    const c = shown.filter((x) => x.criminal).map((x) => N(x.p));
    const i = shown.filter((x) => !x.criminal).map((x) => N(x.p));
    const would = [c.length ? `${listAnd(c)} would be ${c.length === 1 ? 'a criminal' : 'criminals'}` : '', i.length ? `${listAnd(i)} ${c.length ? '' : 'would be '}innocent` : '']
      .filter(Boolean)
      .join(', and ');
    const more = a.then.length > shown.length ? ` (and ${a.then.length - shown.length} more would follow)` : '';
    const lead = would ? `Then ${would}${more} — and` : 'Then';
    return `Suppose ${N(a.p)} were ${a.criminal ? 'a criminal' : 'innocent'}. ${lead} ${N(a.broken)}’s clue (${quote(a.broken)}) could no longer be true. So ${verdictText(b, s.settled)}.`;
  }
  if (s.technique === 'pair') {
    const known = s.context.length ? `We already know ${verdictText(b, s.context)}; only` : 'Only';
    return `Put ${N(s.speakers[0])}’s clue (${quote(s.speakers[0])}) together with ${N(s.speakers[1])}’s (${quote(s.speakers[1])}). ${known} one arrangement fits both clues, so ${verdictText(b, s.settled)}.`;
  }
  // "none of …" and "all of …" settle their people whatever else is known: no need to say what is
  const c = clues[s.speakers[0]]!;
  const absolute = 'count' in c && (c.count === 0 || c.count === clueScope(b, c).length);
  const known = s.context.length && !absolute ? `We already know ${verdictText(b, s.context)}, so ` : 'So ';
  return `${N(s.speakers[0])} says ${quote(s.speakers[0])} ${known}${verdictText(b, s.settled)}.`;
}
