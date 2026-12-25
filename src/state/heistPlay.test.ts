/**
 * Phase 5B — Vault Heist play: stage rules (alarms, backups, jams, reveals),
 * a stored puzzle that no longer rebuilds, the final lock's three attempts,
 * the weekly streak, rewards and achievements, XP for existing modes
 * unchanged, and the stored records' sanitiser.
 */
import { describe, expect, it } from 'vitest';
import type { AttemptRecord } from './progress';
import { emptyProfile, sanitizeProfile, xpFor } from './progress';
import { heistPlan, nextWeekId } from './heist';
import type { HeistRecord } from './heistPlay';
import {
  HEIST_BONUS,
  WEEKLY_KEPT,
  allFragments,
  currentStage,
  emptyHeists,
  ensurePlayable,
  fragmentsEarned,
  heistOpened,
  heistStreak,
  heistSummary,
  lockAttempt,
  putHeist,
  sanitizeHeists,
  stageAnswered,
  stageRef,
  startHeist,
} from './heistPlay';
import type { MetaAttempt } from '../engine/heist/meta';
import { currentRef, regeneratePuzzle } from '../engine/registry';

const WEEK = '2027-W01';
const plan = heistPlan(WEEK);
const fresh = () => startHeist(plan, 1000);
const solveAll = (h: HeistRecord) => h.results.reduce((acc, _, i) => stageAnswered(acc, i, 'correct', 0, 1000), h);
function rightAttempt(h: HeistRecord): MetaAttempt {
  const m = h.meta;
  if (m.type === 'combo') return { type: 'combo', code: m.answer };
  if (m.type === 'route') return { type: 'route', order: m.answer.map((_, slot) => m.answer.indexOf(slot)) };
  return { type: 'word', word: m.answer };
}
function wrongAttempt(h: HeistRecord): MetaAttempt {
  const m = h.meta;
  if (m.type === 'combo') return { type: 'combo', code: m.answer.map((x, i) => (i === 0 ? (x + 1) % m.base : x)) };
  if (m.type === 'route') {
    const o = m.answer.map((_, slot) => m.answer.indexOf(slot));
    return { type: 'route', order: [o[1], o[0], ...o.slice(2)] };
  }
  return { type: 'word', word: m.answer[1] + m.answer[0] + m.answer.slice(2) };
}

describe('heist stages', () => {
  it('starts with the first door open and the stored plan', () => {
    const h = fresh();
    expect(h.results.map((r) => r.status)).toEqual(['open', ...h.results.slice(1).map(() => 'locked')]);
    expect(h.stages.map((s) => s.ref)).toEqual(plan.stages.map((s) => s.ref));
    expect(h.meta).toEqual(plan.meta);
    expect(currentStage(h)).toBe(0);
  });
  it('a solved stage earns its fragment and opens the next door', () => {
    const h = stageAnswered(fresh(), 0, 'correct', 1, 5000);
    expect(h.results[0]).toMatchObject({ status: 'solved', hints: 1, timeMs: 5000, alarm: false });
    expect(h.results[1].status).toBe('open');
    expect(fragmentsEarned(h)).toBe(1);
  });
  it('a wrong answer trips the alarm and moves to a backup; solving it still earns the fragment', () => {
    let h = stageAnswered(fresh(), 0, 'incorrect', 0, 100);
    expect(h.results[0]).toMatchObject({ status: 'alarmed', current: 1, alarm: true });
    expect(stageRef(h, 0)).toEqual(plan.stages[0].backups[0]);
    h = stageAnswered(h, 0, 'incorrect', 0, 100);
    expect(h.results[0]).toMatchObject({ status: 'alarmed', current: 2 });
    expect(stageRef(h, 0)).toEqual(plan.stages[0].backups[1]);
    const solved = stageAnswered(h, 0, 'correct', 0, 100);
    expect(solved.results[0]).toMatchObject({ status: 'solved', alarm: true });
    expect(solved.assisted).toBe(false);
  });
  it('after both backups fail the stage jams and can only be revealed, which marks the heist assisted', () => {
    let h = fresh();
    for (let k = 0; k < 3; k++) h = stageAnswered(h, 0, 'incorrect', 0, 10);
    expect(h.results[0].status).toBe('jammed');
    expect(stageAnswered(h, 0, 'correct', 0, 10)).toEqual(h); // no more answers on a jammed door
    h = stageAnswered(h, 0, 'revealed', 0, 10);
    expect(h.results[0].status).toBe('revealed');
    expect(h.assisted).toBe(true);
    expect(h.results[1].status).toBe('open');
  });
  it('locked doors cannot be answered (no skipping ahead)', () => {
    const h = fresh();
    expect(stageAnswered(h, 2, 'correct', 0, 10)).toEqual(h);
  });
  it('a stored puzzle that no longer rebuilds is replaced by its backup, and says so', () => {
    const h = fresh();
    const broken = h.stages[1].ref;
    const swapped = ensurePlayable(h, 1, (r) => r !== broken)!;
    expect(swapped.results[1]).toMatchObject({ current: 1, swapped: true });
    expect(stageRef(swapped, 1)).toEqual(h.stages[1].backups[0]);
    expect(ensurePlayable(h, 1, () => true)).toBe(h);
    expect(ensurePlayable(h, 1, () => false)).toBeNull();
  });
  it('when an update took the puzzle and both backups, the door gets them in the new version', () => {
    const builds = (r: Parameters<typeof regeneratePuzzle>[0]) => regeneratePuzzle(r) !== null;
    const old = <T extends { version: number }>(r: T) => ({ ...r, version: r.version - 1 });
    const h = fresh();
    const stored = { ...h, stages: h.stages.map((s) => ({ ...s, ref: old(s.ref), backups: s.backups.map(old) })) };
    for (let i = 0; i < h.stages.length; i++) {
      expect(ensurePlayable(stored, i, builds)).toBeNull();
      const now = ensurePlayable(stored, i, builds, currentRef)!;
      expect(now.results[i]).toMatchObject({ current: 0, swapped: true });
      expect(now.stages[i]).toEqual(h.stages[i]);
      expect(now.stages.filter((_, j) => j !== i)).toEqual(stored.stages.filter((_, j) => j !== i));
      expect(now.meta).toBe(stored.meta);
    }
    // after an alarm only the puzzles still to come are renewed
    const alarmed = stageAnswered(stored, 0, 'incorrect', 0, 10);
    const now = ensurePlayable(alarmed, 0, builds, currentRef)!;
    expect(now.results[0]).toMatchObject({ status: 'alarmed', alarm: true, current: 1, swapped: true });
    expect(now.stages[0]).toEqual({ ...h.stages[0], ref: stored.stages[0].ref });
    // a door that jammed before the update can still be revealed
    const jammed = [1, 2].reduce((acc) => stageAnswered(acc, 0, 'incorrect', 0, 10), alarmed);
    expect(jammed.results[0].status).toBe('jammed');
    expect(ensurePlayable(jammed, 0, builds, currentRef)!.results[0].status).toBe('jammed');
    // nothing changes while a stored puzzle still builds, and a family that is gone stays gone
    expect(ensurePlayable(h, 0, builds, currentRef)).toBe(h);
    expect(ensurePlayable(h, 0, () => false, currentRef)).toBeNull();
  });
});

describe('the final lock', () => {
  it('is not ready until every fragment is earned', () => {
    const h = fresh();
    expect(lockAttempt(h, rightAttempt(h), 2000, WEEK).ok).toBe(false);
    expect(allFragments(solveAll(h))).toBe(true);
  });
  it('opens with the right answer and records when', () => {
    const h = solveAll(fresh());
    const r = lockAttempt(h, rightAttempt(h), 5000, WEEK);
    expect(r.ok).toBe(true);
    expect(r.record).toMatchObject({ completedAt: 5000, metaAttempts: 1, late: false });
    // opened after its week: still opens, marked late
    expect(lockAttempt(h, rightAttempt(h), 5000, nextWeekId(WEEK)).record.late).toBe(true);
  });
  it('allows three attempts, teaching something each time, then seals', () => {
    let h = solveAll(fresh());
    for (let k = 1; k <= 3; k++) {
      const r = lockAttempt(h, wrongAttempt(h), 5000, WEEK);
      expect(r.ok).toBe(false);
      expect(r.message.length).toBeGreaterThan(10);
      h = r.record;
      expect(h.metaAttempts).toBe(k);
    }
    expect(h.sealed).toBe(true);
    expect(lockAttempt(h, rightAttempt(h), 6000, WEEK).ok).toBe(false);
  });
});

describe('heist results, streak and rewards', () => {
  const opened = (week: string, late = false): HeistRecord => {
    const p = heistPlan(week);
    const h = solveAll(startHeist(p, 0));
    return lockAttempt(h, rightAttempt(h), 1, late ? nextWeekId(week) : week).record;
  };
  it('summarises a heist', () => {
    let h = stageAnswered(fresh(), 0, 'incorrect', 2, 100);
    h = stageAnswered(h, 0, 'correct', 1, 100);
    const s = heistSummary(h);
    expect(s).toMatchObject({ opened: false, alarms: 1, reveals: 0, hints: 3, metaAttempts: 0, timeMs: 200, stagesClean: 0 });
  });
  it('counts weeks in a row opened within their own week', () => {
    const w = ['2027-W01', '2027-W02', '2027-W03', '2027-W04'];
    const recs = w.map((x) => opened(x));
    expect(heistStreak(recs, '2027-W04')).toBe(4);
    expect(heistStreak(recs, '2027-W05')).toBe(4); // this week not opened yet: the run so far still counts
    expect(heistStreak(recs, '2027-W06')).toBe(0);
    expect(heistStreak([recs[0], opened('2027-W02', true), recs[2], recs[3]], '2027-W04')).toBe(2); // a late one breaks the run
  });
  it('the final lock gives a flat bonus of twice the Mastermind base XP, as its own entry', () => {
    const h = opened(WEEK);
    const r = heistOpened(emptyProfile(0), h, 1);
    expect(r.xp).toBe(HEIST_BONUS);
    expect(HEIST_BONUS).toBe(110);
    expect(r.profile.xp).toBe(110);
    expect(r.profile.heist.opened).toBe(1);
    expect(r.profile.heist.bonusLog).toEqual([{ id: WEEK, xp: 110, at: 1 }]);
    expect(r.unlocked.map((a) => a.id)).toContain('first-heist');
    expect(heistOpened(emptyProfile(0), { ...h, practice: true }, 0).xp).toBe(55);
  });
  it('awards Clean Job, Crew Regular and Master Thief only when earned', () => {
    const clean = opened(WEEK);
    let r = heistOpened(emptyProfile(0), clean, 4);
    const ids = r.unlocked.map((a) => a.id);
    expect(ids).toContain('clean-job');
    expect(ids).toContain('crew-regular');
    const hasBoth =
      clean.stages.some((s) => s.difficulty === 4 && ['visual', 'fluid', 'logic', 'lateral', 'riddle', 'spatial', 'observation'].includes(s.category)) &&
      clean.stages.some((s) => s.difficulty === 4 && ['grids', 'chance', 'codes', 'curios', 'games'].includes(s.category));
    expect(ids.includes('master-thief')).toBe(hasBoth);
    // a hint anywhere spoils a clean job
    const hinted = { ...clean, results: clean.results.map((x, i) => (i === 0 ? { ...x, hints: 1 } : x)) };
    r = heistOpened(emptyProfile(0), hinted, 1);
    expect(r.unlocked.map((a) => a.id)).not.toContain('clean-job');
    expect(r.unlocked.map((a) => a.id)).not.toContain('crew-regular');
  });
});

describe('XP for existing modes is unchanged', () => {
  // xpFor outputs recorded before the Vault Heist was added: every mode, tier, outcome, hint count and replay / practice flag
  const SNAPSHOT =
    '10,3,5,8,2,4,4,1,2,3,1,1,2,1,1,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,20,5,10,16,4,8,8,2,4,5,1,3,4,1,2,2,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,35,9,18,28,7,14,14,4,7,9,2,4,7,2,4,4,1,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,14,28,44,11,22,22,6,11,14,3,7,11,3,6,6,1,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,10,3,5,8,2,4,4,1,2,3,1,1,2,1,1,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,20,5,10,16,4,8,8,2,4,5,1,3,4,1,2,2,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,35,9,18,28,7,14,14,4,7,9,2,4,7,2,4,4,1,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,14,28,44,11,22,22,6,11,14,3,7,11,3,6,6,1,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,15,4,8,12,3,6,6,2,3,4,1,2,3,1,2,2,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,30,8,15,24,6,12,12,3,6,8,2,4,6,2,3,3,1,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,53,13,26,42,11,21,21,5,11,13,3,7,11,3,5,5,1,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,83,21,41,66,17,33,33,8,17,21,5,10,17,4,8,8,2,4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,10,3,5,8,2,4,4,1,2,3,1,1,2,1,1,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,20,5,10,16,4,8,8,2,4,5,1,3,4,1,2,2,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,35,9,18,28,7,14,14,4,7,9,2,4,7,2,4,4,1,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,14,28,44,11,22,22,6,11,14,3,7,11,3,6,6,1,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,10,3,5,8,2,4,4,1,2,3,1,1,2,1,1,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,20,5,10,16,4,8,8,2,4,5,1,3,4,1,2,2,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,35,9,18,28,7,14,14,4,7,9,2,4,7,2,4,4,1,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,55,14,28,44,11,22,22,6,11,14,3,7,11,3,6,6,1,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0'
      .split(',')
      .map(Number);
  const grid = () => {
    const out: { rec: AttemptRecord; mode: AttemptRecord['mode'] }[] = [];
    for (const mode of ['endless', 'wing', 'daily', 'saved', 'history'] as const)
      for (const d of [1, 2, 3, 4] as const)
        for (const outcome of ['correct', 'incorrect', 'revealed', 'skipped'] as const)
          for (const hintsUsed of [0, 1, 3])
            for (const flags of [{}, { replay: true }, { practice: true }])
              out.push({
                mode,
                rec: {
                  ref: { generator: 'x', version: 1, difficulty: d, seed: 's' },
                  category: 'logic',
                  family: 'F',
                  title: 'T',
                  difficulty: d,
                  outcome,
                  score: outcome === 'incorrect' ? 0.5 : 1,
                  hintsUsed,
                  timeMs: 1,
                  replay: false,
                  mode,
                  ...flags,
                } as AttemptRecord,
              });
    return out;
  };
  it('matches the snapshot exactly', () => {
    expect(grid().map((g) => xpFor(g.rec))).toEqual(SNAPSHOT);
  });
  it('a heist stage earns exactly what the same attempt earns in Endless (no extra multiplier)', () => {
    for (const g of grid().filter((x) => x.mode === 'endless')) expect(xpFor({ ...g.rec, mode: 'heist' })).toBe(xpFor(g.rec));
  });
});

describe('heist storage', () => {
  it('starts empty, and old profiles get heist counters', () => {
    expect(sanitizeHeists(undefined)).toBeNull();
    expect(sanitizeHeists('junk')).toEqual(emptyHeists());
    const old = sanitizeProfile({ version: 1, xp: 50, categories: {} })!;
    expect(old.heist).toEqual({ opened: 0, clean: 0, masterThief: 0, bestStreak: 0, bonusLog: [] });
    expect(sanitizeProfile({ version: 1, heist: { opened: 3, clean: -1, bestStreak: 'x', bonusLog: [{ id: 'a', xp: 5, at: 1 }, 7] } })!.heist).toEqual({
      opened: 3,
      clean: 0,
      masterThief: 0,
      bestStreak: 0,
      bonusLog: [{ id: 'a', xp: 5, at: 1 }],
    });
  });
  it('round-trips a record and drops broken ones', () => {
    const h = stageAnswered(fresh(), 0, 'incorrect', 1, 10);
    const store = putHeist(emptyHeists(), h);
    const back = sanitizeHeists(JSON.parse(JSON.stringify(store)))!;
    expect(back.weekly).toEqual([h]);
    const broken = { ...JSON.parse(JSON.stringify(h)), results: [{ status: 'nonsense' }] };
    const noMeta = { ...JSON.parse(JSON.stringify(h)), meta: { type: 'combo' } };
    expect(sanitizeHeists({ weekly: [broken, noMeta, 5, null], practice: 'x' })).toEqual(emptyHeists());
  });
  it('keeps the newest twelve weekly records and one practice heist', () => {
    let store = emptyHeists();
    let w = '2027-W01';
    for (let i = 0; i < 15; i++) {
      store = putHeist(store, { ...fresh(), id: w });
      w = nextWeekId(w);
    }
    expect(store.weekly).toHaveLength(WEEKLY_KEPT);
    expect(store.weekly[0].id).toBe('2027-W04');
    const practice = startHeist(heistPlan('practice-1'), 0);
    store = putHeist(store, practice);
    store = putHeist(store, startHeist(heistPlan('practice-2'), 0));
    expect(store.practice!.id).toBe('practice-2');
    expect(sanitizeHeists(JSON.parse(JSON.stringify(store)))!.weekly).toHaveLength(WEEKLY_KEPT);
  });
});
