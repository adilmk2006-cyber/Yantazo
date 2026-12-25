/**
 * Phase 5B — the weekly heist plan: week ids, determinism across simulated
 * updates (frozen pools), the stage rules, code-checked stages only, theme
 * and lock variety, and the theme content.
 */
import { describe, expect, it } from 'vitest';
import { GENERATORS } from '../engine/generators';
import type { GeneratorDef } from '../engine/generator';
import { buildPuzzle } from '../engine/registry';
import { CATEGORIES, WING_CATEGORIES } from '../engine/types';
import { HEIST_THEMES } from '../engine/content/heistThemes';
import { isWord } from '../engine/content/dictionary';
import { HEIST_POOL_EPOCHS, RAMPS, codeChecked, heistPlan, heistPool, isoWeekId, nextWeekId, prevWeekId, timeLeftInWeek, weekIndex, weekMetaType, weekTheme } from './heist';

describe('heist weeks', () => {
  it('names ISO weeks in local time, Monday first', () => {
    expect(isoWeekId(new Date(2027, 0, 4))).toBe('2027-W01'); // a Monday
    expect(isoWeekId(new Date(2027, 0, 10, 23, 59))).toBe('2027-W01'); // that Sunday night
    expect(isoWeekId(new Date(2027, 0, 11))).toBe('2027-W02');
    expect(isoWeekId(new Date(2026, 11, 31))).toBe('2026-W53'); // 2026 has 53 weeks
    expect(isoWeekId(new Date(2027, 0, 1))).toBe('2026-W53');
    expect(isoWeekId(new Date(2024, 11, 30))).toBe('2025-W01'); // a Monday that belongs to next year
    expect(isoWeekId(new Date(2000, 0, 3))).toBe('2000-W01');
  });
  it('steps between weeks and counts them', () => {
    let w = '2026-W50';
    for (let i = 0; i < 120; i++) {
      const n = nextWeekId(w);
      expect(prevWeekId(n)).toBe(w);
      expect(weekIndex(n)).toBe(weekIndex(w) + 1);
      w = n;
    }
    expect(weekIndex('2000-W01')).toBe(0);
  });
  it('reports the time left until Monday 00:00', () => {
    expect(timeLeftInWeek(new Date(2027, 0, 10, 23, 0))).toBe(60 * 60 * 1000);
    expect(timeLeftInWeek(new Date(2027, 0, 4, 0, 0))).toBe(7 * 24 * 60 * 60 * 1000);
  });
});

describe('heist plan', () => {
  const weeks = ['2027-W01', '2027-W02', '2027-W17', '2027-W40', '2028-W09', '2026-W53', '2027-W05', '2027-W06', '2027-W23'];

  it('is the same for the same week, built afresh or after an update that adds a generator', () => {
    const extra: GeneratorDef = { ...GENERATORS.find((g) => g.id === 'wing.sudoku')!, id: 'wing.newroom' };
    for (const w of weeks.slice(0, 3)) {
      const a = heistPlan(w);
      expect(heistPlan(w, { generators: GENERATORS })).toEqual(a);
      expect(heistPlan(w, { generators: [...GENERATORS, extra] })).toEqual(a);
      // a later epoch adding the generator leaves earlier weeks alone
      const later = [...HEIST_POOL_EPOCHS, { from: '2099-W01', generators: [...HEIST_POOL_EPOCHS[0].generators, 'wing.newroom'] }];
      expect(heistPlan(w, { generators: [...GENERATORS, extra], epochs: later })).toEqual(a);
    }
    expect(heistPool('2099-W02', [...HEIST_POOL_EPOCHS, { from: '2099-W01', generators: ['x'] }])).toEqual(['x']);
  });

  it('the Phase 10 families join from 2027-W05 and change nothing before it', () => {
    const [first, second] = HEIST_POOL_EPOCHS;
    expect(first.from).toBe('2000-W01');
    expect(first.generators).toHaveLength(72);
    expect(second.from).toBe('2027-W05');
    expect(second.generators.slice(0, 72)).toEqual(first.generators);
    const added = second.generators.slice(72);
    expect(added).toEqual(['game.voting', 'game.traffic', 'game.matching', 'wing.lights', 'wing.pipes']);
    // an attempt that gives something away before it is over could be restarted by leaving the door
    for (const id of ['game.cracker', 'wing.mines']) expect(second.generators).not.toContain(id);
    for (const id of second.generators)
      expect(
        GENERATORS.some((g) => g.id === id),
        id,
      ).toBe(true);

    expect(heistPool('2027-W04')).toBe(first.generators);
    expect(heistPool('2027-W05')).toBe(second.generators);
    for (const w of ['2026-W52', '2026-W53', '2027-W01', '2027-W04']) expect(heistPlan(w), w).toEqual(heistPlan(w, { epochs: [first] }));
    // and in the weeks after it every one of them turns up
    const seen = new Set<string>();
    let w = '2027-W05';
    for (let i = 0; i < 60; i++, w = nextWeekId(w)) for (const s of heistPlan(w).stages) for (const r of [s.ref, ...s.backups]) seen.add(r.generator);
    for (const id of added) expect(seen, id).toContain(id);
  });

  it('the Phase 12 families join from 2027-W09 and change nothing before it', () => {
    const [first, second, third] = HEIST_POOL_EPOCHS;
    expect(HEIST_POOL_EPOCHS).toHaveLength(3);
    expect(third.from).toBe('2027-W09');
    expect(third.generators.slice(0, second.generators.length)).toEqual(second.generators);
    const added = third.generators.slice(second.generators.length);
    expect(added).toEqual(['game.auction', 'wing.slitherlink', 'wing.nurikabe', 'wing.hashi', 'wing.starbattle']);
    for (const id of ['game.cracker', 'wing.mines']) expect(third.generators).not.toContain(id);
    for (const id of added)
      expect(
        GENERATORS.some((g) => g.id === id),
        id,
      ).toBe(true);

    expect(heistPool('2027-W08')).toBe(second.generators);
    expect(heistPool('2027-W09')).toBe(third.generators);
    for (const w of ['2026-W52', '2027-W04', '2027-W05', '2027-W08']) expect(heistPlan(w), w).toEqual(heistPlan(w, { epochs: [first, second] }));
    // and in the weeks after it every one of them turns up
    const seen = new Set<string>();
    let w = '2027-W09';
    for (let i = 0; i < 80; i++, w = nextWeekId(w)) for (const s of heistPlan(w).stages) for (const r of [s.ref, ...s.backups]) seen.add(r.generator);
    for (const id of added) expect(seen, id).toContain(id);
  });

  it('follows the stage rules', () => {
    for (const w of weeks) {
      const p = heistPlan(w);
      const n = p.stages.length;
      expect(n).toBeGreaterThanOrEqual(5);
      expect(n).toBeLessThanOrEqual(7);
      const cats = p.stages.map((s) => s.category);
      expect(new Set(cats).size).toBe(n); // all different, so never twice in a row
      expect(cats.filter((c) => WING_CATEGORIES.includes(c)).length).toBeGreaterThanOrEqual(2);
      expect(cats.filter((c) => CATEGORIES.includes(c)).length).toBeGreaterThanOrEqual(3);
      expect(p.stages.map((s) => s.difficulty)).toEqual(RAMPS[n]);
      const gens = p.stages.map((s) => s.ref.generator);
      expect(new Set(gens).size).toBe(n);
      const theme = HEIST_THEMES.find((t) => t.id === p.theme)!;
      expect(p.stages.map((s) => s.door)).toEqual(theme.doors.slice(0, n));
      expect(p.fragments).toHaveLength(n);
      for (const s of p.stages) {
        expect(s.backups).toHaveLength(2);
        for (const b of s.backups) {
          expect(b.difficulty).toBe(s.difficulty);
          expect(GENERATORS.find((g) => g.id === b.generator)!.category).toBe(s.category);
          // a backup uses a generator no other stage uses
          expect(gens.filter((g, j) => g === b.generator && p.stages[j] !== s)).toHaveLength(0);
        }
      }
    }
  });

  it('only ever deals puzzles with a code-checked answer', () => {
    for (const w of weeks) {
      for (const s of heistPlan(w).stages)
        for (const r of [s.ref, ...s.backups]) {
          const def = GENERATORS.find((g) => g.id === r.generator)!;
          const p = buildPuzzle(def, r.seed, r.difficulty);
          expect(codeChecked(p), `${r.generator} ${r.seed}`).toBe(true);
          expect(p.interaction.type).not.toBe('open');
          expect(p.answer.type).not.toBe('self');
        }
    }
    // the check itself refuses open and self-assessed puzzles
    const lateral = GENERATORS.find((g) => g.id === 'lateral.scenario')!;
    let refused = 0;
    for (let k = 0; k < 60; k++) {
      try {
        const p = buildPuzzle(lateral, `refuse${k}`, 4);
        if (!codeChecked(p)) refused++;
      } catch {
        /* rejected */
      }
    }
    expect(refused).toBeGreaterThan(0);
  });

  it('never repeats a theme or a lock type in consecutive weeks, and uses every theme and type', () => {
    let w = '2026-W40';
    const themes = new Set<string>();
    const types = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const n = nextWeekId(w);
      expect(weekTheme(n).id, n).not.toBe(weekTheme(w).id);
      expect(weekMetaType(n), n).not.toBe(weekMetaType(w));
      themes.add(weekTheme(n).id);
      types.add(weekMetaType(n));
      w = n;
    }
    expect(themes.size).toBe(HEIST_THEMES.length);
    expect(types.size).toBe(3);
  });

  it('practice heists use any other id and are marked practice', () => {
    const p = heistPlan('practice-abc123');
    expect(p.practice).toBe(true);
    expect(heistPlan('2027-W05').practice).toBe(false);
  });
});

describe('heist themes', () => {
  it('has at least eight complete, original themes', () => {
    expect(HEIST_THEMES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(HEIST_THEMES.map((t) => t.id)).size).toBe(HEIST_THEMES.length);
    for (const t of HEIST_THEMES) {
      expect(t.doors, t.id).toHaveLength(7);
      expect(new Set(t.doors).size).toBe(7);
      expect(t.between, t.id).toHaveLength(6);
      expect(t.rooms.length, t.id).toBeGreaterThanOrEqual(6);
      expect(t.briefing.length).toBeGreaterThan(80);
      expect(t.closing.length).toBeGreaterThan(40);
      for (const n of [5, 6, 7] as const) {
        expect(t.words[n].length, `${t.id} ${n}`).toBeGreaterThan(0);
        for (const word of t.words[n]) {
          expect(word).toHaveLength(n);
          expect(new Set(word).size, word).toBe(n);
          expect(isWord(word), word).toBe(true);
        }
      }
    }
  });
});
