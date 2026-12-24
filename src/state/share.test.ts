/**
 * Share and challenge links (Phase 9.4): round trips for every generator and
 * for deck seeds, checksums, untrusted input of every shape, retired
 * versions, length limits, nickname cleaning and the saved challenge list.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GENERATORS } from '../engine/generators';
import { buildPuzzle, generatePuzzle, getGenerator, regeneratePuzzle } from '../engine/registry';
import { createRng, hashString } from '../engine/rng';
import type { Difficulty, PuzzleRef } from '../engine/types';
import type { Challenge, PuzzleResult } from './challenges';
import { MAX_CHALLENGES, challengeId, cleanNickname, compareResults, putChallenge, sanitizeChallenges, toResult, totals } from './challenges';
import { MAX_LINK, challengeCode, isFileCopy, linkTo, puzzleCode, readChallengeCode, readPuzzleCode, routeInText } from './share';

afterEach(() => vi.unstubAllGlobals());
const ref = (generator: string, seed = 'abc123', difficulty: Difficulty = 2): PuzzleRef => ({ generator, version: getGenerator(generator)!.version, difficulty, seed });
const res = (outcome: PuzzleResult['outcome'] = 'correct', hints = 0, secs = 30): PuzzleResult => ({ outcome, hints, secs });

/** A second, separately written encoder, so tests can make codes the game never makes. */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function forge(data: unknown, raw = JSON.stringify(data)): string {
  const body = Buffer.from(raw, 'utf8').toString('base64url');
  const h = hashString(`mv:${body}`);
  return body + [0, 6, 12, 18].map((s) => ALPHABET[(h >>> s) & 63]).join('');
}
const five = GENERATORS.slice(0, 5).map((g) => ref(g.id));

describe('puzzle links', () => {
  it('round trip for every generator', () => {
    for (const g of GENERATORS) {
      const r = ref(g.id, 'k3x9', 3);
      const code = puzzleCode(r);
      expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(readPuzzleCode(code), g.id).toEqual({ ok: true, ref: r });
    }
  });
  it('round trip including deck seeds: the same puzzle comes back', () => {
    const decked = GENERATORS.filter((g) => g.deck);
    expect(decked.length).toBeGreaterThan(1);
    let n = 0;
    const decks = { draw: () => 3 };
    for (const g of decked) {
      const p = generatePuzzle({ generator: g.id, difficulty: 2, decks, rng: createRng(`d-${g.id}`) }).puzzle;
      if (!p.seed.startsWith('deck:')) continue;
      n++;
      const back = readPuzzleCode(puzzleCode(p));
      expect(back.ok && back.ref.seed).toBe(p.seed);
      expect(back.ok && regeneratePuzzle(back.ref)).toEqual(p);
    }
    expect(n).toBeGreaterThan(1);
  });
  it('carries the reference only: no title, prompt or answer', () => {
    const p = buildPuzzle(getGenerator('visual.matrix')!, 'q', 1);
    const text = Buffer.from(puzzleCode(p).slice(0, -4), 'base64url').toString();
    expect(JSON.parse(text)).toEqual([1, 'visual.matrix', p.version, 1, 'q']);
  });
  it('notices any changed, missing or added character', () => {
    const code = puzzleCode(five[0]);
    for (let i = 0; i < code.length; i++) {
      const other = code[i] === 'A' ? 'B' : 'A';
      expect(readPuzzleCode(code.slice(0, i) + other + code.slice(i + 1)).ok, String(i)).toBe(false);
    }
    expect(readPuzzleCode(code.slice(0, -1))).toEqual({ ok: false, problem: 'damaged' });
    expect(readPuzzleCode(`${code}x`)).toEqual({ ok: false, problem: 'damaged' });
  });
  it('says so when the version or the generator no longer exists', () => {
    const v = getGenerator('logic.order')?.version ?? GENERATORS[0].version;
    const id = getGenerator('logic.order') ? 'logic.order' : GENERATORS[0].id;
    expect(readPuzzleCode(forge([1, id, v + 1, 2, 'x']))).toEqual({ ok: false, problem: 'version' });
    expect(readPuzzleCode(forge([1, id, v - 1, 2, 'x']))).toEqual({ ok: false, problem: 'version' });
    expect(readPuzzleCode(forge([1, 'logic.nothing', 1, 2, 'x']))).toEqual({ ok: false, problem: 'version' });
    expect(readPuzzleCode(forge([1, '__proto__', 1, 2, 'x']))).toEqual({ ok: false, problem: 'version' });
    expect(readPuzzleCode(forge([2, id, v, 2, 'x']))).toEqual({ ok: false, problem: 'version' });
  });
  it('refuses wrong types, lengths and characters without throwing', () => {
    const id = GENERATORS[0].id;
    const v = GENERATORS[0].version;
    const bad: unknown[] = [null, 5, 'x', {}, [], [1], [1, id, v, 2], [1, id, v, 2, 'x', 'y'], [1, 7, v, 2, 'x'], [1, id, `${v}`, 2, 'x'], [1, id, v + 0.5, 2, 'x'], [1, id, v, 5, 'x']];
    bad.push([1, id, v, 2, ''], [1, id, v, 2, 'x'.repeat(121)], [1, id, v, 2, '<img src=x onerror=alert(1)>'], [1, id, v, 2, ['x']], [1, id, v, 2, 'a b']);
    for (const b of bad) expect(readPuzzleCode(forge(b)), JSON.stringify(b)).toEqual({ ok: false, problem: 'damaged' });
    expect(readPuzzleCode(forge(null, '{not json'))).toEqual({ ok: false, problem: 'damaged' });
    for (const text of ['', 'abc', '%%%%%%%%', 'häschen-code', '../../etc', 'A'.repeat(50)]) expect(readPuzzleCode(text)).toEqual({ ok: false, problem: 'damaged' });
    expect(readPuzzleCode('A'.repeat(601))).toEqual({ ok: false, problem: 'too-long' });
  });
});

describe('challenge links', () => {
  const link = { kind: 'challenge' as const, nick: 'Ada 7', refs: five, results: [res(), res('incorrect', 1, 75), res('revealed', 3, 5999), res('skipped', 0, 0), res('correct', 2, 0)] };
  it('round trip with a nickname, results and up to five puzzles', () => {
    expect(readChallengeCode(challengeCode(link))).toEqual({ ok: true, link });
    const reply = { ...link, kind: 'reply' as const, nick: 'Łukasz é' };
    expect(readChallengeCode(challengeCode(reply))).toEqual({ ok: true, link: reply });
  });
  it('stays under 2,000 characters with the longest real references', () => {
    vi.stubGlobal('window', { location: { protocol: 'https:', origin: 'https://puzzles.example.com', pathname: '/games/mindvault/' } });
    const longest = GENERATORS.map((g) => g.id).sort((a, b) => b.length - a.length)[0];
    const refs = [1, 2, 3, 4, 5].map((k) => ref(longest, `deck:${'riddle.classic.long-name'}:${100 + k}:0123456789`, 4));
    const l = linkTo(`/challenge/${challengeCode({ ...link, nick: 'W'.repeat(20), refs })}`);
    expect(l.length).toBeLessThan(MAX_LINK);
    expect(l.length).toBeLessThan(800);
  });
  it('refuses an oversize link before looking inside', () => {
    expect(readChallengeCode(forge([1, 0, 'x'.repeat(3000), []]))).toEqual({ ok: false, problem: 'too-long' });
  });
  it('refuses malformed lists and impossible results', () => {
    const p = [five[0].generator, five[0].version, 2, 'a', 0, 0, 30];
    const with_ = (i: number, x: unknown) => p.map((v, k) => (k === i ? x : v));
    const bad: unknown[] = [
      [1, 0, 'x', []],
      [1, 0, 'x', Array(6).fill(p)],
      [1, 0, 'x', [p, p]],
      [1, 2, 'x', [p]],
      [1, 0, 5, [p]],
      [1, 0, 'x', 'p'],
      [1, 0, 'x', [p], 1],
      [1, 0, 'x', [null]],
      [1, 0, 'x', [p.slice(0, 6)]],
    ];
    for (const [i, v] of [
      [4, 4],
      [4, -1],
      [4, 'correct'],
      [5, 4],
      [5, 0.5],
      [6, -1],
      [6, 6000],
      [6, null],
      [6, 1e999],
    ] as const)
      bad.push([1, 0, 'x', [with_(i, v)]]);
    for (const b of bad) expect(readChallengeCode(forge(b)), JSON.stringify(b)).toEqual({ ok: false, problem: 'damaged' });
    expect(readChallengeCode(forge([1, 0, 'x', [with_(0, 'no.such')]]))).toEqual({ ok: false, problem: 'version' });
    expect(readChallengeCode(forge([9, 0, 'x', [p]]))).toEqual({ ok: false, problem: 'version' });
    const html = readChallengeCode(forge([1, 0, '<b>Eve</b>\u202e', [p]]));
    expect(html.ok && html.link.nick).toBe('bEveb');
  });
  it('a puzzle code is not a challenge code, nor the other way round', () => {
    expect(readChallengeCode(puzzleCode(five[0])).ok).toBe(false);
    expect(readPuzzleCode(challengeCode(link)).ok).toBe(false);
  });
});

describe('nicknames', () => {
  it('keep letters, digits and single spaces, at most 20', () => {
    expect(cleanNickname('  Ada   Lovelace 1 ')).toBe('Ada Lovelace 1');
    expect(cleanNickname('x'.repeat(50))).toBe('x'.repeat(20));
    expect(cleanNickname('a-b_c.d@e/f\n\tg')).toBe('abcdefg');
    expect(cleanNickname('Zoë Łukasz 山田 अनीता')).toBe('Zoë Łukasz 山田 अनीता');
    expect(cleanNickname('😀🎉')).toBe('');
    expect(cleanNickname('a\u0301\u0302\u0303\u0304\u0305b').length).toBeLessThanOrEqual(4); // no towers of accents
    for (const x of [null, undefined, 5, {}, ['a']]) expect(cleanNickname(x)).toBe('');
    for (const t of ['Ada', 'Zoë 7', 'अनीता']) expect(cleanNickname(cleanNickname(t))).toBe(cleanNickname(t));
  });
});

describe('addresses', () => {
  it('a site gives the full address without its query', () => {
    vi.stubGlobal('window', { location: { protocol: 'https:', origin: 'https://example.com', pathname: '/mv/', search: '?who=me' } });
    expect(isFileCopy()).toBe(false);
    expect(linkTo('/p/abc')).toBe('https://example.com/mv/#/p/abc');
  });
  it('a file gives no folder, which could hold the player’s name', () => {
    vi.stubGlobal('window', { location: { protocol: 'file:', origin: 'null', pathname: '/C:/Users/Some%20Person/Desktop/mindvault.html' } });
    expect(isFileCopy()).toBe(true);
    expect(linkTo('/p/abc')).toBe('mindvault.html#/p/abc');
  });
  it('finds a route in pasted text', () => {
    expect(routeInText('Try this! https://example.com/mv/#/challenge/abc_DEF-1 :)')).toBe('/challenge/abc_DEF-1');
    expect(routeInText('mindvault.html#/p/abcdefgh')).toBe('/p/abcdefgh');
    expect(routeInText('/p/abcdefgh')).toBe('/p/abcdefgh');
    for (const t of ['', 'hello', 'https://example.com', 'javascript:alert(1)', '#/settings']) expect(routeInText(t)).toBeNull();
  });
});

describe('saved challenges', () => {
  const make = (k: number, over: Partial<Challenge> = {}): Challenge => {
    const refs = [ref(GENERATORS[0].id, `s${k}`)];
    return { id: challengeId(refs), at: k, role: 'received', nick: 'Sam', me: '', refs, mine: [null], theirs: [res()], ...over };
  };
  it('keeps the last 20, and one entry per set of puzzles', () => {
    let list: Challenge[] = [];
    for (let k = 0; k < 30; k++) list = putChallenge(list, make(k));
    expect(list).toHaveLength(MAX_CHALLENGES);
    expect(list[0].at).toBe(10);
    list = putChallenge(list, make(15, { mine: [res()] }));
    expect(list).toHaveLength(20);
    expect(list[19].mine).toEqual([res()]);
    expect(sanitizeChallenges(JSON.parse(JSON.stringify(list)))).toEqual(list);
    expect(sanitizeChallenges(Array.from({ length: 50 }, (_, k) => make(k)))).toHaveLength(20);
  });
  it('repairs or drops damaged entries', () => {
    const good = make(1);
    const list = sanitizeChallenges([
      null,
      { refs: [] },
      { refs: Array(6).fill(good.refs[0]) },
      { ...good, id: 'made-up', nick: '<b>', role: 'x', at: 'y', mine: [{ outcome: 'won' }], theirs: [{ outcome: 'correct', hints: 99, secs: -4 }], extra: 1 },
      good,
    ])!;
    expect(list).toEqual([{ ...good, at: 0, nick: 'b', mine: [null], theirs: [{ outcome: 'correct', hints: 0, secs: 0 }] }]);
    expect(sanitizeChallenges({})).toBeNull();
  });
  it('compares by solved, then hints, then time', () => {
    expect(totals([res(), null, res('incorrect', 2, 5)])).toEqual({ solved: 1, hints: 2, secs: 35 });
    expect(compareResults([res()], [res('incorrect')])).toEqual({ ahead: 'me', by: 'solved' });
    expect(compareResults([res('correct', 1, 5)], [res('correct', 0, 500)])).toEqual({ ahead: 'them', by: 'hints' });
    expect(compareResults([res('correct', 1, 5)], [res('correct', 1, 6)])).toEqual({ ahead: 'me', by: 'time' });
    expect(compareResults([res()], [res()])).toEqual({ ahead: 'level', by: null });
    expect(toResult({ outcome: 'correct', hintsUsed: 1, timeMs: 41_499 })).toEqual({ outcome: 'correct', hints: 1, secs: 41 });
    expect(toResult({ outcome: 'correct', hintsUsed: 0, timeMs: 1e9 }).secs).toBe(5999);
  });
});
