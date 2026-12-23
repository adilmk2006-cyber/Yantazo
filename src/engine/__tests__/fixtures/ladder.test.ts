/**
 * W17 — hand-checked word-ladder fixtures: classic ladders whose length
 * equals the number of differing letters (so they are shortest by counting),
 * and every rule the rung-by-rung checker enforces.
 */
import { describe, expect, it } from 'vitest';
import { distances, hamming, isRung, judgeLadder, neighbours, shortestLadders } from '../../codes/ladder';
import { ladderFacts } from '../../codes/ladderCheck';

describe('word-ladder fixtures (hand-checked)', () => {
  it('accepts classic ladders, rung by rung', () => {
    // LID → LED → LEG → PEG: I→E, D→G, L→P; all 3 letters differ, so 3 steps is the shortest possible
    expect(judgeLadder('lid', 'peg', ['led', 'leg'], 3).ok).toBe(true);
    expect(distances('lid').get('peg')).toBe(3);
    // CAN → BAN → BUN → BUY: 3 letters differ, 3 steps
    expect(judgeLadder('can', 'buy', ['ban', 'bun'], 3).ok).toBe(true);
    expect(ladderFacts('can', 'buy').d).toBe(3);
    // HATE → HAVE → HIVE → LIVE → LOVE: valid, 4 steps
    expect(judgeLadder('hate', 'love', ['have', 'hive', 'live'], 4).ok).toBe(true);
    // CAT → HAT → HOT → DOT → DOG, with a spare box left empty
    expect(judgeLadder('cat', 'dog', ['hat', '', 'hot', 'dot'], 5).ok).toBe(true);
  });

  it('says exactly what is wrong with a bad ladder', () => {
    expect(judgeLadder('lid', 'peg', ['led'], 3).reason).toBe('LED → PEG changes 2 letters');
    expect(judgeLadder('lid', 'peg', ['lxd', 'leg'], 3).reason).toBe('LXD is not in the word list');
    expect(judgeLadder('cat', 'dog', ['hat', 'hat', 'hot', 'dot'], 6).reason).toBe('HAT repeats HAT');
    expect(judgeLadder('cat', 'dog', ['hat', 'cat', 'hat', 'hot', 'dot'], 7).reason).toBe('CAT is used twice');
    expect(judgeLadder('lid', 'peg', ['lead', 'leg'], 3).reason).toBe('LEAD does not have 3 letters');
    expect(judgeLadder('hate', 'love', ['have', 'hive', 'live'], 3).reason).toBe('it takes 4 steps; the most allowed is 3');
  });

  it('allows ordinary words and inflections, not names', () => {
    expect(isRung('cats')).toBe(true); // plural
    expect(isRung('ran')).toBe(true); // irregular past
    expect(isRung('june')).toBe(false); // a month name
    expect(isRung('may')).toBe(true); // also an ordinary word
    expect(neighbours('cat')).toContain('hat');
    expect(neighbours('cat')).not.toContain('cat');
  });

  it('lists every shortest ladder, and counts them the same way twice', () => {
    for (const [a, b] of [
      ['cat', 'dog'],
      ['cold', 'warm'],
      ['lid', 'peg'],
      ['same', 'hall'],
      ['hate', 'love'],
      ['head', 'tail'],
    ]) {
      const all = shortestLadders(a, b);
      const f = ladderFacts(a, b);
      expect(all.length, `${a}-${b}`).toBe(f.count);
      for (const l of all) {
        expect(l.length - 1).toBe(f.d);
        for (let i = 1; i < l.length; i++) expect(hamming(l[i - 1], l[i])).toBe(1);
        expect(new Set(l).size).toBe(l.length);
      }
    }
    // the only HATE → LOVE ladder in four steps; two CAT → DOG ladders, through HAT or PAT
    expect(shortestLadders('hate', 'love')).toEqual([['hate', 'have', 'hive', 'live', 'love']]);
    expect(
      shortestLadders('cat', 'dog')
        .map((l) => l[1])
        .sort(),
    ).toEqual(['hat', 'pat']);
  });
});
