/**
 * Independent ground truth for W11 suspect grids (`wing.suspects`).
 *
 * Everything is re-read from what the player sees: the grid size, the
 * rules, and each person's name, job and clue sentence. The sentences are
 * parsed with this file's own grammar into tests on an array of marks
 * (1 = criminal), with neighbours worked out from row and column; no engine
 * code is used. Then:
 *  - every one of the 2^n assignments is tried: exactly one may fit the
 *    clues and the known person, and it must be the stored answer;
 *  - the tier is re-graded with this file's own propagators: tier 1 falls
 *    to single clues alone, tier 2 to single clues and pairs of clues;
 *    tier 3 does not fall to single clues alone; tier 4 resists single clues
 *    and pairs together (it needs a what-if). A pair is two clues about at
 *    least one common person with at most 12 people still open between them;
 *  - every verdict in the worked explanation ("…, so Ada is a criminal")
 *    agrees with the answer.
 */
import { describe, expect, it } from 'vitest';
import type { GridShadeInteraction, Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

const PER_TIER = Math.max(6, Math.round(Number(process.env.MV_SEEDS ?? 40) / 5));

type Marks = Uint8Array;
interface Clue {
  text: string;
  scope: number[];
  holds(a: Marks): boolean;
}

function readPuzzle(p: Puzzle) {
  const it = p.interaction as GridShadeInteraction;
  const { rows, cols } = it;
  const n = rows * cols;
  const people = it.people!;
  const names = people.map((x) => x.name);
  const jobs = people.map((x) => x.job);
  const rc = (i: number) => [Math.floor(i / cols), i % cols];
  const all = Array.from({ length: n }, (_, i) => i);
  const around = (i: number) => {
    const [r, c] = rc(i);
    return all.filter((j) => {
      const [r2, c2] = rc(j);
      return j !== i && Math.abs(r2 - r) <= 1 && Math.abs(c2 - c) <= 1;
    });
  };
  const line = (kind: string, k: number) => all.filter((j) => rc(j)[kind === 'row' ? 0 : 1] === k - 1);
  const edge = all.filter((j) => {
    const [r, c] = rc(j);
    return r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
  });
  const who = (s: string) => {
    const i = names.indexOf(s);
    if (i < 0) throw new Error(`${p.id}: unknown person “${s}”`);
    return i;
  };
  const jobFromPlural = (pl: string) => {
    const j = [...new Set(jobs)].find((x) => pl === `${x}s` || pl === `${x}es`);
    if (!j) throw new Error(`${p.id}: no job called “${pl}”`);
    return all.filter((i) => jobs[i] === j);
  };
  const sum = (cells: number[], a: Marks) => cells.reduce((s, i) => s + a[i], 0);
  const exactly = (text: string, cells: number[], k: number): Clue => ({ text, scope: cells, holds: (a) => sum(cells, a) === k });

  const parse = (text: string, speaker: number): Clue => {
    const owner = (s: string) => (s === 'my' ? speaker : who(s.replace(/’s$/, '')));
    let m: RegExpExecArray | null;
    if ((m = /^None of (my|\S+’s) neighbours are criminals\.$/.exec(text))) return exactly(text, around(owner(m[1])), 0);
    if ((m = /^All of (my|\S+’s) neighbours are criminals\.$/.exec(text))) return exactly(text, around(owner(m[1])), around(owner(m[1])).length);
    if ((m = /^Exactly (\d+) of (my|\S+’s) neighbours (is a criminal|are criminals)\.$/.exec(text))) {
      expect(m[3], text).toBe(m[1] === '1' ? 'is a criminal' : 'are criminals');
      return exactly(text, around(owner(m[2])), +m[1]);
    }
    if ((m = /^There are no criminals in (row|column) (\d+)\.$/.exec(text))) return exactly(text, line(m[1], +m[2]), 0);
    if ((m = /^Everyone in (row|column) (\d+) is a criminal\.$/.exec(text))) return exactly(text, line(m[1], +m[2]), line(m[1], +m[2]).length);
    if ((m = /^(Row|Column) (\d+) has exactly (\d+) criminals?\.$/.exec(text))) return exactly(text, line(m[1].toLowerCase(), +m[2]), +m[3]);
    if ((m = /^Nobody around the edge of the grid is a criminal\.$/.exec(text))) return exactly(text, edge, 0);
    if ((m = /^Exactly (\d+) of the people around the edge of the grid (?:is a criminal|are criminals)\.$/.exec(text))) return exactly(text, edge, +m[1]);
    if ((m = /^None of the (\w+) are criminals\.$/.exec(text))) return exactly(text, jobFromPlural(m[1]), 0);
    if ((m = /^All of the (\w+) are criminals\.$/.exec(text))) return exactly(text, jobFromPlural(m[1]), jobFromPlural(m[1]).length);
    if ((m = /^Exactly (\d+) of the (\w+) (?:is a criminal|are criminals)\.$/.exec(text))) return exactly(text, jobFromPlural(m[2]), +m[1]);
    const two = (a: string, b: string, ok: (k: number) => boolean): Clue => {
      const cells = [who(a), who(b)];
      return { text, scope: cells, holds: (x) => ok(sum(cells, x)) };
    };
    if ((m = /^Exactly one of (\S+) and (\S+) is a criminal\.$/.exec(text))) return two(m[1], m[2], (k) => k === 1);
    if ((m = /^At least one of (\S+) and (\S+) is a criminal\.$/.exec(text))) return two(m[1], m[2], (k) => k >= 1);
    if ((m = /^(\S+) and (\S+) are both criminals\.$/.exec(text))) return two(m[1], m[2], (k) => k === 2);
    if ((m = /^(\S+) and (\S+) are both innocent\.$/.exec(text))) return two(m[1], m[2], (k) => k === 0);
    if ((m = /^Every criminal in row (\d+) is (a|an) (\w+)\.$/.exec(text))) {
      const job = m[3];
      expect(jobs, text).toContain(job);
      expect(m[2], text).toBe(/^[aeiou]/.test(job) ? 'an' : 'a');
      const cells = line('row', +m[1]);
      return { text, scope: cells, holds: (a) => cells.every((i) => !a[i] || jobs[i] === job) };
    }
    if ((m = /^(\S+) has more criminal neighbours than (\S+)\.$/.exec(text))) {
      const x = around(who(m[1]));
      const y = around(who(m[2]));
      return { text, scope: [...new Set([...x, ...y])], holds: (a) => sum(x, a) > sum(y, a) };
    }
    throw new Error(`${p.id}: cannot read the clue “${text}”`);
  };

  const clues = people.flatMap((x, i) => (x.clue ? [parse(x.clue, i)] : []));
  const rules = listItems(p);
  const knownLine = rules.map((r) => /^(\S+) is known to be (a criminal|innocent)\.$/.exec(r)).find(Boolean);
  if (!knownLine) throw new Error(`${p.id}: no known person in the rules`);
  const known = { p: who(knownLine[1]), criminal: knownLine[2] === 'a criminal' };
  return { n, names, clues, known, rules, it };
}

/** Every assignment, in counting order; stops after a second fit. */
function fitting(n: number, clues: Clue[], known: { p: number; criminal: boolean }): number[] {
  const a = new Uint8Array(n);
  const out: number[] = [];
  for (let x = 0; x < 2 ** n && out.length < 2; x++) {
    for (let i = 0; i < n; i++) a[i] = Math.floor(x / 2 ** i) % 2;
    if (a[known.p] !== (known.criminal ? 1 : 0)) continue;
    if (clues.every((c) => c.holds(a))) out.push(x);
  }
  return out;
}

/** Settle people with single clues (and, if asked, pairs of clues); returns how many are settled. */
function propagate(n: number, clues: Clue[], start: Map<number, number>, pairs: boolean): number {
  const known = new Map(start);
  const settle = (group: Clue[]): boolean => {
    const scope = [...new Set(group.flatMap((c) => c.scope))];
    const open = scope.filter((i) => !known.has(i));
    if (!open.length || open.length > 12) return false;
    const a = new Uint8Array(n);
    for (const [i, v] of known) a[i] = v;
    const seen = open.map(() => new Set<number>());
    for (let m = 0; m < 2 ** open.length; m++) {
      open.forEach((i, k) => (a[i] = Math.floor(m / 2 ** k) % 2));
      if (group.every((c) => c.holds(a))) open.forEach((i, k) => seen[k].add(a[i]));
    }
    let changed = false;
    open.forEach((i, k) => {
      if (seen[k].size === 1) {
        known.set(i, [...seen[k]][0]);
        changed = true;
      }
    });
    return changed;
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (const c of clues) if (settle([c])) changed = true;
    if (changed || !pairs) continue;
    for (let i = 0; i < clues.length; i++)
      for (let j = i + 1; j < clues.length; j++) if (clues[i].scope.some((x) => clues[j].scope.includes(x)) && settle([clues[i], clues[j]])) changed = true;
  }
  return known.size;
}

/** "…, so Ada and Ben are criminals, and Cleo is innocent." → [[Ada, true], [Ben, true], [Cleo, false]] */
function verdicts(step: string): [string, boolean][] {
  const m = /(?:, so |[.”] So )([^“”]*)\.$/.exec(step);
  if (!m) throw new Error(`no verdict in “${step}”`);
  return m[1].split(', and ').flatMap((part) => {
    const v = /^(.+) (is a criminal|are criminals|is innocent|are innocent)$/.exec(part);
    if (!v) throw new Error(`cannot read “${part}” in “${step}”`);
    return v[1].split(/, | and /).map((name) => [name, v[2].includes('criminal')] as [string, boolean]);
  });
}

describe('wing.suspects — independent check', () => {
  const sample = samplePuzzles('wing.suspects', PER_TIER, 'ind-sus');

  it('samples every tier', () => {
    expect(new Set(sample.map((p) => p.difficulty)).size).toBe(4);
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: exactly one assignment fits what the player sees, and it is the answer', (_, p) => {
    const { n, clues, known, rules, it } = readPuzzle(p);
    expect(rules.some((r) => /diagonally/.test(r))).toBe(true);
    expect(it.fixed?.[known.p]).toBe(known.criminal ? 'on' : 'off');
    expect(it.fixed?.filter((m) => m !== null)).toHaveLength(1);
    if (p.answer.type !== 'grid-shade') throw new Error('not a grid-shade answer');
    const fits = fitting(n, clues, known);
    expect(fits, 'assignments that fit').toHaveLength(1);
    const a = p.answer.solution;
    expect(Array.from({ length: n }, (_, i) => Math.floor(fits[0] / 2 ** i) % 2 === 1)).toEqual(a);
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: the tier needs the reasoning it claims', (_, p) => {
    const { n, clues, known } = readPuzzle(p);
    const start = new Map([[known.p, known.criminal ? 1 : 0]]);
    const singles = propagate(n, clues, start, false);
    const withPairs = propagate(n, clues, start, true);
    if (p.difficulty === 1) expect(singles, 'single clues settle everyone').toBe(n);
    if (p.difficulty === 2) expect(withPairs, 'single clues and pairs settle everyone').toBe(n);
    if (p.difficulty === 3) {
      expect(singles, 'single clues alone stop short').toBeLessThan(n);
      expect(withPairs, 'single clues and pairs settle everyone').toBe(n);
    }
    if (p.difficulty === 4) expect(withPairs, 'single clues and pairs stop short').toBeLessThan(n);
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: every verdict in the explanation agrees with the answer', (_, p) => {
    const { names } = readPuzzle(p);
    if (p.answer.type !== 'grid-shade') throw new Error('not a grid-shade answer');
    const a = p.answer.solution;
    const settled = new Set<string>();
    for (const step of p.explanation.steps)
      for (const [name, criminal] of verdicts(step)) {
        expect(a[names.indexOf(name)], `${name} in “${step}”`).toBe(criminal);
        settled.add(name);
      }
    // with the known person, the steps settle everyone
    expect(settled.size).toBe(names.length - 1);
  });
});
