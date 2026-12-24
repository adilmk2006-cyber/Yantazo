import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';
import { BACKUP_FORMAT, MAX_BACKUP_BYTES, REMINDER_DAYS, backupDue, backupFileName, canonicalJson, makeBackup, readBackup } from './backup';
import { heistPlan } from './heist';
import { startHeist } from './heistPlay';
import type { AttemptRecord } from './progress';
import { dayNumber, emptyProfile, recordAttempt, recordDailyCompletion } from './progress';
import type { Slices } from './slices';
import { SLICE_KEYS, cleanSlices } from './slices';
import { DEFAULT_SETTINGS, emptyCaseProgress } from './stores';
import { APP_VERSION } from './version';

const attempt = (over: Partial<AttemptRecord> = {}): AttemptRecord => ({
  ref: { generator: 'logic.truthtellers', version: 1, difficulty: 2, seed: 'deck:logic:3:abc' },
  category: 'logic',
  family: 'Truth-tellers',
  title: 'Two Doors',
  difficulty: 2,
  outcome: 'correct',
  score: 1,
  hintsUsed: 0,
  timeMs: 41_000,
  replay: false,
  mode: 'endless',
  ...over,
});

/** A player with something in every saved key. */
function played(): Slices {
  const now = new Date(2027, 2, 14, 10);
  let profile = emptyProfile(new Date(2027, 0, 2).getTime());
  for (let i = 0; i < 9; i++) profile = recordAttempt(profile, attempt({ outcome: i % 4 === 3 ? 'incorrect' : 'correct', score: i % 4 === 3 ? 0.5 : 1, hintsUsed: i % 3 }), now).profile;
  profile = recordDailyCompletion(profile, '2027-03-13').profile;
  profile.mysteriesSolved = 1;
  const ref = attempt().ref;
  return cleanSlices({
    settings: { ...DEFAULT_SETTINGS, textSize: 'large', timerSeconds: 90 },
    profile,
    history: [{ k: 'abc', s: 'logic:2', g: ref.generator, c: 'logic', d: 2, v: 1, seed: ref.seed, f: ['liar'], t: 5 }],
    recent: [{ ref, title: 'Two Doors', family: 'Truth-tellers', category: 'logic', outcome: 'correct', hintsUsed: 0, timeMs: 41_000, at: 7, replay: false }],
    saved: [{ ref, title: 'Two Doors', family: 'Truth-tellers', category: 'logic', savedAt: 9 }],
    sessions: [
      {
        id: 's1',
        mode: 'endless',
        startedAt: 1,
        endedAt: 2,
        categories: ['logic'],
        difficulty: 'adaptive',
        timed: false,
        hints: true,
        counts: { correct: 6, incorrect: 3, revealed: 0, skipped: 1 },
        xp: 120,
      },
    ],
    daily: [{ date: '2027-03-13', results: ['correct', 'skipped', null, 'revealed', 'incorrect'], completed: false, xp: 40, refs: Array(5).fill(ref), retired: [2] }],
    cases: { 'glass-orchid': { ...emptyCaseProgress(), inspected: ['letter'], notes: { ada: 'Lied about 9 pm' }, solved: true, firstResult: 'correct', presented: ['ada:letter'] } },
    decks: { 'riddle.classic.2': { seed: 'x1', position: 3, version: 1, size: 12 } },
    heists: { weekly: [startHeist(heistPlan('2027-W09'), 11)], practice: null },
    challenges: [{ id: '', at: 5, role: 'sent', nick: 'Sam', me: 'Ada', refs: [ref], mine: [{ outcome: 'correct', hints: 1, secs: 41 }], theirs: [{ outcome: 'incorrect', hints: 0, secs: 60 }] }],
    review: { items: [{ generator: ref.generator, structure: 'logic:2', category: 'logic', difficulty: 2, due: 9940, step: 2, seen: 'k1' }], mastered: 3 },
    meta: { backupDay: 9000, reminderDay: 9010, tour: 'done' },
  });
}

const parse = (t: string) => JSON.parse(t) as { data: Record<string, unknown>; checksum: string; schema: unknown; [k: string]: unknown };
const good = (t: string) => {
  const r = readBackup(t);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('backup files', () => {
  it('export then import gives the identical state, with every saved key present and filled', () => {
    const state = played();
    const text = makeBackup(state, new Date(2027, 2, 14, 10));
    const file = parse(text);
    expect(Object.keys(file.data).sort()).toEqual([...SLICE_KEYS].sort());
    for (const k of SLICE_KEYS) expect(JSON.stringify(state[k]).length, k).toBeGreaterThan(10);
    const r = good(text);
    expect(r.data).toEqual(state);
    expect(r.checksumOk).toBe(true);
    expect(r.date).toBe('2027-03-14');
    expect(r.ignored).toEqual([]);
    expect(r.missing).toEqual([]);
    expect(r.summary).toMatchObject({ solved: state.profile.totalSolved, xp: state.profile.xp, dailyStreak: 1 });
    // and once more, so a backup of a restored backup is the same again
    expect(good(makeBackup(r.data)).data).toEqual(state);
  });

  it('has the format marker, versions, date and a dated file name', () => {
    const f = parse(makeBackup(played(), new Date(2027, 0, 5, 9)));
    expect(f).toMatchObject({ format: BACKUP_FORMAT, schema: 1, app: APP_VERSION });
    expect(APP_VERSION).toBe(pkg.version);
    expect(backupFileName(new Date(2027, 0, 5, 23, 59))).toBe('mindvault-backup-2027-01-05.json');
  });

  it('the checksum ignores key order and spacing but notices any changed value', () => {
    const text = makeBackup(played());
    const f = parse(text);
    const reordered = JSON.stringify(Object.fromEntries(Object.entries(f).reverse()));
    expect(good(reordered).checksumOk).toBe(true);
    const cheat = structuredClone(f);
    (cheat.data.profile as { xp: number }).xp += 1;
    const r = good(JSON.stringify(cheat));
    expect(r.checksumOk).toBe(false);
    expect(r.data.profile.xp).toBe((f.data.profile as { xp: number }).xp + 1);
    const { checksum: _gone, ...without } = f;
    expect(good(JSON.stringify(without)).checksumOk).toBe(false);
    expect(canonicalJson({ b: [1, { d: 2, c: undefined }], a: 'x' })).toBe('{"a":"x","b":[1,{"d":2}]}');
  });

  it('refuses damaged, foreign, newer, empty and oversize files with a plain message', () => {
    const text = makeBackup(played());
    const f = parse(text);
    const cases: [string, RegExp][] = [
      [text.slice(0, 400), /damaged or is not a backup/],
      ['', /damaged or is not a backup/],
      ['[]', /not a MINDVAULT backup/],
      ['null', /not a MINDVAULT backup/],
      ['{"format":"something-else","data":{}}', /not a MINDVAULT backup/],
      [JSON.stringify({ ...f, data: 'x' }), /not a MINDVAULT backup/],
      [JSON.stringify({ ...f, schema: 'one' }), /which format/],
      [JSON.stringify({ ...f, schema: 99 }), /newer version/],
      [JSON.stringify({ ...f, data: { other: 1 } }), /no progress in it/],
      [' '.repeat(MAX_BACKUP_BYTES + 1), /larger than 5 MB/],
    ];
    for (const [t, msg] of cases) {
      const r = readBackup(t);
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toMatch(msg);
    }
  });

  it('ignores unknown keys, including ones that try to change object prototypes', () => {
    const f = parse(makeBackup(played()));
    const text = JSON.stringify(f).replace('"data":{', '"data":{"__proto__":{"polluted":1},"extra":[1,2],');
    const r = good(text);
    expect(r.ignored).toContain('extra');
    expect(r.data).not.toHaveProperty('extra');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const cases = good(JSON.stringify({ ...f, data: JSON.parse('{"cases":{"__proto__":{"solved":true}}}') as unknown }));
    expect(Object.keys(cases.data.cases)).toEqual([]);
    expect(({} as Record<string, unknown>).solved).toBeUndefined();
  });

  it('loads a backup from before these keys existed (Phase 8 data)', () => {
    const f = parse(makeBackup(played()));
    const old = structuredClone(f.data);
    delete old.meta;
    delete (old.settings as Record<string, unknown>).backupReminder;
    const r = good(JSON.stringify({ ...f, data: old }));
    expect(r.missing).toContain('meta');
    expect(r.data.settings.backupReminder).toBe(true);
    expect(r.data.settings.textSize).toBe('large');
    expect(r.data.meta).toEqual({ backupDay: null, reminderDay: null, recapWeek: null, recapMonth: null, tour: null });
    expect(JSON.stringify(r.data.profile)).toBe(JSON.stringify(old.profile));
  });

  it('loads a schema-0 file with an early profile (no tiered points, no heist counters, no Wing rooms)', () => {
    const r = good(
      JSON.stringify({
        format: BACKUP_FORMAT,
        schema: 0,
        data: {
          profile: {
            version: 1,
            createdAt: 5,
            xp: 300,
            totalSolved: 12,
            categories: { logic: { attempts: 14, correct: 12, level: 2 } },
            daily: { lastDate: '2026-01-02', streak: 2, best: 4, completed: 6 },
          },
        },
      }),
    );
    expect(r.date).toBeNull();
    expect(r.checksumOk).toBe(false);
    expect(r.data.profile).toMatchObject({ xp: 300, totalSolved: 12, heist: { opened: 0 }, daily: { best: 4 } });
    expect(r.data.profile.categories.logic).toMatchObject({ attempts: 14, correct: 12, level: 2, log: { buckets: [], weeks: [] } });
    expect(r.data.profile.categories.grids.attempts).toBe(0);
  });
});

describe('hostile values never get through the sanitisers', () => {
  const junk: unknown[] = [null, 5, 'x', [], {}, [{}], { a: { b: [1] } }, [null, 7, 'x', [[]]], true];
  it('replaces any wrong type with something the app can use', () => {
    for (const key of SLICE_KEYS)
      for (const v of junk) {
        const out = cleanSlices({ [key]: v });
        // the result must itself be stable under the same sanitiser
        expect(cleanSlices(JSON.parse(JSON.stringify(out)) as Record<string, unknown>)[key], `${key} <- ${JSON.stringify(v)}`).toEqual(out[key]);
      }
  });

  it('corrupts one field at a time and still returns well-typed data', () => {
    const base = JSON.parse(JSON.stringify(played())) as Record<string, unknown>;
    const paths: (string | number)[][] = [];
    const walk = (x: unknown, path: (string | number)[]) => {
      if (path.length) paths.push(path);
      if (path.length > 5 || typeof x !== 'object' || x === null) return;
      if (Array.isArray(x)) x.slice(0, 2).forEach((v, i) => walk(v, [...path, i]));
      else for (const [k, v] of Object.entries(x)) walk(v, [...path, k]);
    };
    walk({ ...base, profile: { ...(base.profile as object), categories: { logic: (base.profile as { categories: Record<string, unknown> }).categories.logic } } }, []);
    expect(paths.length).toBeGreaterThan(200);
    const typeOf = (x: unknown): string => (x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x);
    for (const path of paths) {
      const copy = structuredClone(base);
      let at = copy as Record<string | number, unknown>;
      for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
      at[path[path.length - 1]] = { evil: { tag: '<img src=x onerror=alert(1)>' } };
      const out = cleanSlices(copy) as unknown as Record<string, unknown>;
      // every leaf that a screen prints must be a primitive: an object there would crash React
      const check = (clean: unknown, orig: unknown, where: string) => {
        if (typeof clean !== 'object' || clean === null) return;
        expect(JSON.stringify(clean), where).not.toContain('"tag"');
        expect(typeOf(clean), where).toBe(typeOf(orig));
      };
      for (const k of SLICE_KEYS) check(out[k], base[k], `${path.join('.')} in ${k}`);
    }
  });

  it('caps every list and long text', () => {
    const long = 'z'.repeat(100_000);
    const ref = { generator: 'logic.truthtellers', version: 1, difficulty: 1, seed: 's' };
    const many = <T>(v: T) => Array.from({ length: 5000 }, () => v);
    const out = cleanSlices({
      recent: many({ ref, title: long, family: long, category: 'logic', outcome: 'correct' }),
      saved: many({ ref, title: long, family: long, category: 'logic' }),
      sessions: many({ id: 'a', counts: {}, categories: many('logic') }),
      daily: Array.from({ length: 5000 }, () => ({ date: '2027-01-01', results: many('correct') })),
      history: many({ k: long, s: long, c: 'logic', f: many(long) }),
      cases: Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`c${i}`, { notes: { a: long }, board: many('x'), presented: many(`a:${'b'.repeat(500)}`) }])),
      decks: Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`d${i}`, { seed: 'a', position: 1, version: 1, size: 5 }])),
    });
    expect(out.recent.length).toBe(100);
    expect(out.recent[0].title.length).toBe(160);
    expect(out.saved.length).toBe(100);
    expect(out.sessions.length).toBe(30);
    expect(out.sessions[0].categories).toEqual(['logic']);
    expect(out.daily.length).toBe(60);
    expect(out.daily[0].results.length).toBe(20);
    expect(out.history.length).toBe(220);
    expect(Object.keys(out.cases).length).toBe(60);
    expect(out.cases.c4999.notes.a.length).toBe(4000);
    expect(out.cases.c4999.presented).toEqual([]);
    expect(Object.keys(out.decks).length).toBe(40);
    expect(JSON.stringify(out).length).toBeLessThan(1_500_000);
  });
});

describe('backup reminder', () => {
  const start = new Date(2027, 0, 1, 12);
  const on = (days: number) => new Date(2027, 0, 1 + days, 12);
  const profile = recordAttempt(emptyProfile(start.getTime()), attempt(), start).profile;
  const state = { settings: { backupReminder: true }, profile, meta: { backupDay: null as number | null, reminderDay: null as number | null } };
  it('comes up 30 days after the start, the last backup or the last dismissal', () => {
    expect(REMINDER_DAYS).toBe(30);
    expect(backupDue(state, on(29))).toBe(false);
    expect(backupDue(state, on(30))).toBe(true);
    const saved = { ...state, meta: { backupDay: dayNumber(on(40)), reminderDay: null } };
    expect(backupDue(saved, on(69))).toBe(false);
    expect(backupDue(saved, on(70))).toBe(true);
    const dismissed = { ...state, meta: { backupDay: dayNumber(on(40)), reminderDay: dayNumber(on(71)) } };
    expect(backupDue(dismissed, on(100))).toBe(false);
    expect(backupDue(dismissed, on(101))).toBe(true);
  });
  it('stays quiet when switched off or when nothing has been played', () => {
    expect(backupDue({ ...state, settings: { backupReminder: false } }, on(400))).toBe(false);
    expect(backupDue({ ...state, profile: emptyProfile(start.getTime()) }, on(400))).toBe(false);
  });
});
