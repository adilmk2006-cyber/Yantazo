import { describe, expect, it } from 'vitest';
import { GENERATORS } from '../engine/generators';
import type { GeneratorDef } from '../engine/generator';
import { regeneratePuzzle } from '../engine/registry';
import { CATEGORIES } from '../engine/types';
import { reject } from '../engine/util';
import { DAILY_POOL_EPOCHS, DAILY_SIZE, dailyPool, dailyRefs } from './daily';
import { dailyComplete, sanitizeDaily } from './stores';

const DATES = ['2026-12-21', '2027-01-01', '2027-02-28', '2027-06-15', '2028-02-29'];

describe('daily challenge stability', () => {
  it('gives the same five refs for the same date, and every ref rebuilds', () => {
    for (const date of DATES) {
      const a = dailyRefs(date);
      expect(a).toHaveLength(DAILY_SIZE);
      expect(dailyRefs(date)).toEqual(a);
      for (const r of a) {
        expect(regeneratePuzzle(r)).not.toBeNull();
        expect(CATEGORIES).toContain(GENERATORS.find((g) => g.id === r.generator)!.category);
      }
      expect(new Set(a.map((r) => GENERATORS.find((g) => g.id === r.generator)!.category)).size).toBe(DAILY_SIZE);
    }
  });

  it('is unchanged when an app update adds a new Endless generator outside the pool', () => {
    const newcomer: GeneratorDef = { ...GENERATORS.find((g) => g.id === 'logic.truth')!, id: 'logic.newcomer' };
    for (const date of DATES) expect(dailyRefs(date, { generators: [...GENERATORS, newcomer] })).toEqual(dailyRefs(date));
  });

  it('lets a generator join only from its epoch date onwards', () => {
    const newcomer: GeneratorDef = { ...GENERATORS.find((g) => g.id === 'logic.truth')!, id: 'logic.newcomer' };
    const epochs = [...DAILY_POOL_EPOCHS, { from: '2027-03-01', generators: [...DAILY_POOL_EPOCHS[0].generators, 'logic.newcomer'] }];
    expect(dailyPool('2027-02-28', epochs)).not.toContain('logic.newcomer');
    expect(dailyPool('2027-03-01', epochs)).toContain('logic.newcomer');
    // days before the epoch keep exactly the same puzzles
    for (const date of ['2026-12-21', '2027-02-28']) expect(dailyRefs(date, { generators: [...GENERATORS, newcomer], epochs })).toEqual(dailyRefs(date));
  });

  it('keeps generator and seed when a pool generator only bumps its version', () => {
    const bumped = GENERATORS.map((g) => (g.id === 'spatial.rotation' ? { ...g, version: g.version + 1 } : g));
    for (const date of DATES) {
      const before = dailyRefs(date);
      const after = dailyRefs(date, { generators: bumped });
      expect(after.map((r) => `${r.generator}|${r.seed}|${r.difficulty}`)).toEqual(before.map((r) => `${r.generator}|${r.seed}|${r.difficulty}`));
    }
  });

  it('contains a behaviour change to the slot that uses that generator', () => {
    // a generator that now rejects its first seeds: only its own slot may move
    for (const date of DATES) {
      const before = dailyRefs(date);
      const target = before[2].generator;
      const changed = GENERATORS.map((g) =>
        g.id === target
          ? {
              ...g,
              generate(ctx: Parameters<GeneratorDef['generate']>[0]) {
                if (ctx.rng.seed.includes('k0')) reject('changed behaviour');
                return g.generate(ctx);
              },
            }
          : g,
      );
      const after = dailyRefs(date, { generators: changed });
      before.forEach((r, i) => {
        if (r.generator !== target) expect(after[i]).toEqual(r);
      });
    }
  });
});

describe('daily records', () => {
  it('loads records saved before refs existed', () => {
    const old = [{ date: '2026-10-27', results: ['correct', null, 'skipped', null, null], completed: false, xp: 30 }];
    const [rec] = sanitizeDaily(old)!;
    expect(rec.results).toEqual(['correct', null, 'skipped', null, null]);
    expect(rec.refs).toBeUndefined();
    expect(rec.retired).toBeUndefined();
  });

  it('keeps valid stored refs and drops malformed ones', () => {
    const refs = dailyRefs('2026-12-21');
    const [good, bad] = sanitizeDaily([
      { date: '2026-12-21', results: [null, null, null, null, null], completed: false, xp: 0, refs, retired: [1, 1, 9, -1, 'x'] },
      { date: '2026-12-20', results: [null, null, null, null, null], completed: false, xp: 0, refs: [{ generator: 'x' }] },
    ])!;
    expect(good.refs).toEqual(refs);
    expect(good.retired).toEqual([1]);
    expect(bad.refs).toBeUndefined();
  });

  it('completes a day without its retired puzzles, but not with nothing played', () => {
    expect(dailyComplete({ results: ['correct', null, 'incorrect', 'skipped', 'correct'], retired: [1] })).toBe(true);
    expect(dailyComplete({ results: ['correct', null, 'incorrect', 'skipped', 'correct'] })).toBe(false);
    expect(dailyComplete({ results: [null, null, null, null, null], retired: [0, 1, 2, 3, 4] })).toBe(false);
  });
});

describe('the Phase 4 pool epoch', () => {
  const NEW = ['logic.syllogism', 'logic.twist', 'spatial.cubeplus', 'spatial.blocks', 'visual.embedded', 'observation.scene'];
  it('adds exactly the six new Endless families, and leaves earlier days on the first pool', () => {
    expect(DAILY_POOL_EPOCHS).toHaveLength(2);
    const [first, second] = DAILY_POOL_EPOCHS;
    expect(second.from > first.from).toBe(true);
    expect([...second.generators].filter((g) => !first.generators.includes(g)).sort()).toEqual([...NEW].sort());
    expect(first.generators.every((g) => second.generators.includes(g))).toBe(true);
    for (const id of second.generators) expect(CATEGORIES).toContain(GENERATORS.find((g) => g.id === id)!.category);
    expect(dailyPool('2027-01-03')).toEqual(first.generators);
    expect(dailyPool('2027-01-04')).toEqual(second.generators);
  });
  it('builds a full, rebuildable set on days under the new pool', () => {
    for (const date of ['2027-01-04', '2027-03-10', '2027-09-30']) {
      const refs = dailyRefs(date);
      expect(refs).toHaveLength(DAILY_SIZE);
      for (const r of refs) expect(regeneratePuzzle(r)).not.toBeNull();
    }
    // across many days, the new families do turn up
    const seen = new Set<string>();
    for (let d = 1; d <= 120; d++) {
      const date = new Date(Date.UTC(2027, 0, 4 + d)).toISOString().slice(0, 10);
      for (const r of dailyRefs(date)) seen.add(r.generator);
    }
    expect(NEW.filter((id) => seen.has(id)).length).toBeGreaterThanOrEqual(5);
  });
});
