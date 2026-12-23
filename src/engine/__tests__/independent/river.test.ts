/**
 * Independent ground truth for W20 (`wing.river`). The rules are
 * re-implemented here from their wording (people as name sets, banks as
 * sets), and the optimum found by this file's own search. The rules list the
 * player reads is checked against the puzzle's data.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import type { RiverSpec } from '../../curios/river';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

function safe(spec: RiverSpec, group: Set<string>): boolean {
  const it = spec.items.filter((x) => group.has(x.id));
  if (spec.kind === 'escort') return it.some((x) => x.rows) || !(spec.harms ?? []).some(([a, b]) => group.has(a) && group.has(b));
  if (spec.kind === 'outnumber') {
    const p = it.filter((x) => x.side === 'protected').length;
    return p === 0 || it.filter((x) => x.side === 'other').length <= p;
  }
  if (spec.kind === 'couples') return it.filter((x) => !x.leader).every((s) => it.some((k) => k.leader && k.pair === s.pair) || !it.some((k) => k.leader));
  return true;
}
function crossings(spec: RiverSpec, here: string[]): string[][] {
  const out: string[][] = [];
  const rec = (i: number, acc: string[]) => {
    if (acc.length && acc.length <= spec.capacity) out.push(acc);
    if (acc.length === spec.capacity) return;
    for (let j = i; j < here.length; j++) rec(j + 1, [...acc, here[j]]);
  };
  rec(0, []);
  return out.filter((g) => {
    const items = spec.items.filter((x) => g.includes(x.id));
    if (spec.kind === 'escort' && !items.some((x) => x.rows)) return false;
    if (spec.kind === 'couples' && !safe(spec, new Set(g))) return false;
    return true;
  });
}
function optimum(spec: RiverSpec): number {
  const all = spec.items.map((x) => x.id);
  const cost = (g: string[]) => (spec.kind === 'torch' ? Math.max(...g.map((id) => spec.items.find((x) => x.id === id)!.time!)) : 1);
  const best = new Map<string, number>();
  const start = `|L`;
  best.set(start, 0);
  const queue: [string[], boolean, number][] = [[[], false, 0]];
  let answer = Infinity;
  while (queue.length) {
    queue.sort((a, b) => a[2] - b[2]);
    const [far, boatFar, d] = queue.shift()!;
    if (far.length === all.length && boatFar) {
      answer = Math.min(answer, d);
      continue;
    }
    if (d > (best.get(`${[...far].sort()}|${boatFar ? 'R' : 'L'}`) ?? Infinity)) continue;
    const here = boatFar ? far : all.filter((x) => !far.includes(x));
    for (const g of crossings(spec, here)) {
      const nf = boatFar ? far.filter((x) => !g.includes(x)) : [...far, ...g];
      const near = all.filter((x) => !nf.includes(x));
      if (!safe(spec, new Set(near)) || !safe(spec, new Set(nf))) continue;
      const k = `${[...nf].sort()}|${boatFar ? 'L' : 'R'}`;
      const nd = d + cost(g);
      if (nd < (best.get(k) ?? Infinity)) {
        best.set(k, nd);
        queue.push([nf, !boatFar, nd]);
      }
    }
  }
  return answer;
}
function replay(spec: RiverSpec, plan: string[][]): { ok: boolean; total: number } {
  const all = spec.items.map((x) => x.id);
  let far: string[] = [];
  let boatFar = false;
  let total = 0;
  for (const g of plan) {
    const here = boatFar ? far : all.filter((x) => !far.includes(x));
    if (!g.every((x) => here.includes(x)) || !crossings(spec, here).some((c) => c.length === g.length && c.every((x) => g.includes(x)))) return { ok: false, total };
    far = boatFar ? far.filter((x) => !g.includes(x)) : [...far, ...g];
    boatFar = !boatFar;
    total += spec.kind === 'torch' ? Math.max(...g.map((id) => spec.items.find((x) => x.id === id)!.time!)) : 1;
    if (!safe(spec, new Set(all.filter((x) => !far.includes(x)))) || !safe(spec, new Set(far))) return { ok: false, total };
  }
  return { ok: far.length === all.length, total };
}

function check(p: Puzzle) {
  const spec = p.interaction.type === 'moves' ? p.interaction.spec : (p.hidden as { spec: RiverSpec }).spec;
  const rules = (p.display.blocks[0] as { items: string[] }).items.join(' ');
  expect(rules).toContain(`at most ${spec.kind === 'escort' ? spec.capacity - 1 : spec.capacity}`);
  for (const [a, b, v] of spec.harms ?? []) expect(rules).toContain(`the ${spec.items.find((x) => x.id === a)!.name} ${v} the ${spec.items.find((x) => x.id === b)!.name}`);
  if (spec.kind === 'torch') for (const x of spec.items) expect(rules).toContain(`${x.name} ${x.time} min`);
  const opt = optimum(spec);
  if (p.answer.type === 'number') {
    expect(p.answer.value).toBe(opt);
    return;
  }
  if (p.interaction.type !== 'moves' || p.answer.type !== 'moves') throw new Error('unexpected');
  expect(p.answer.best).toBe(opt);
  const r = replay(spec, p.answer.example);
  expect(r).toEqual({ ok: true, total: opt });
  expect(p.interaction.limit).toBeGreaterThanOrEqual(opt);
  expect(p.prompt).toContain(`at most ${p.interaction.limit}`);
}

describe('wing.river — independent check', () => {
  const puzzles = samplePuzzles('wing.river', PER_TIER, 'ind-riv');
  it('samples every tier and kind', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    const kinds = new Set(puzzles.map((p) => (p.interaction.type === 'moves' ? p.interaction.spec.kind : (p.hidden as { spec: RiverSpec }).spec.kind)));
    expect([...kinds].sort()).toEqual(['couples', 'escort', 'outnumber', 'torch']);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
