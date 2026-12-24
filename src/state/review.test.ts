/**
 * Mistake review deck (Phase 9.6): what goes in, the 1-3-7-14 day schedule,
 * mastering, the cap, the same kind missed twice, new puzzles that are never
 * the one that was missed, the "similar puzzle" fallback, retired
 * generators, and repairing saved data.
 */
import { describe, expect, it } from 'vitest';
import { GENERATORS } from '../engine/generators';
import { buildPuzzle, getGenerator } from '../engine/registry';
import { createRng } from '../engine/rng';
import type { Difficulty, Puzzle } from '../engine/types';
import type { AttemptRecord } from './progress';
import { xpFor } from './progress';
import type { ReviewDeck, ReviewItem } from './review';
import { MAX_REVIEWS, REVIEW_DAYS, addMistake, dropItem, dueItems, emptyReview, isDue, isMistake, nextDue, reviewKey, reviewPuzzle, reviewed, sanitizeReview } from './review';

const rec = (over: Partial<AttemptRecord> = {}): AttemptRecord => ({
  ref: { generator: 'logic.order', version: 1, difficulty: 2, seed: 'x' },
  category: 'logic',
  family: 'F',
  title: 'T',
  difficulty: 2,
  outcome: 'incorrect',
  score: 0,
  hintsUsed: 0,
  timeMs: 1000,
  replay: false,
  mode: 'endless',
  ...over,
});
/** Just enough of a puzzle for the deck. */
const fake = (structure: string, over: Partial<Puzzle> = {}) =>
  ({ generator: 'visual.matrix', category: 'visual', difficulty: 2, fingerprint: { structure, features: [], key: `k-${structure}` }, ...over }) as unknown as Puzzle;
const T = 10_000;

function real(id: string, difficulty: Difficulty, tag: string): Puzzle {
  for (let i = 0; i < 200; i++) {
    try {
      return buildPuzzle(getGenerator(id)!, `${tag}${i}`, difficulty);
    } catch {
      /* rejected candidate */
    }
  }
  throw new Error(`no puzzle from ${id}`);
}

describe('what goes in', () => {
  it('wrong and revealed first attempts only', () => {
    expect(isMistake(rec())).toBe(true);
    expect(isMistake(rec({ outcome: 'revealed' }))).toBe(true);
    for (const mode of ['wing', 'daily', 'heist', 'shared', 'challenge'] as const) expect(isMistake(rec({ mode })), mode).toBe(true);
    for (const over of [{ outcome: 'correct' }, { outcome: 'skipped' }, { replay: true }, { practice: true }, { mode: 'review' }] as Partial<AttemptRecord>[])
      expect(isMistake(rec(over)), JSON.stringify(over)).toBe(false);
  });
  it('is due the next day, with the kind of puzzle and nothing of its content', () => {
    const d = addMistake(emptyReview(), fake('grid:3'), T);
    expect(d.items).toEqual([{ generator: 'visual.matrix', structure: 'grid:3', category: 'visual', difficulty: 2, due: T + 1, step: 1, seen: 'k-grid:3' }]);
    expect(dueItems(d, T)).toEqual([]);
    expect(dueItems(d, T + 1)).toHaveLength(1);
    expect(nextDue(d, T)).toBe(T + 1);
    expect(nextDue(d, T + 1)).toBeNull();
  });
  it('the same kind missed again starts over instead of adding a second item', () => {
    let d = addMistake(emptyReview(), fake('a'), T);
    d = reviewed(d, reviewKey(d.items[0]), 'correct', 's', T + 1).deck;
    expect(d.items[0].step).toBe(2);
    d = addMistake(d, fake('a'), T + 2);
    expect(d.items).toMatchObject([{ step: 1, due: T + 3 }]);
    d = addMistake(d, fake('a', { difficulty: 3 }), T + 2);
    expect(d.items).toHaveLength(2); // another tier is another kind
  });
});

describe('the schedule', () => {
  it('1, 3, 7 and 14 days, then mastered and removed', () => {
    let d = addMistake(emptyReview(), fake('a'), T);
    const key = reviewKey(d.items[0]);
    let day = T;
    const seen: unknown[] = [];
    for (const wait of REVIEW_DAYS) {
      expect(d.items[0].due).toBe(day + wait);
      expect(isDue(d.items[0], day + wait - 1)).toBe(false);
      day += wait;
      const r = reviewed(d, key, 'correct', 'new', day);
      seen.push(r.next);
      d = r.deck;
    }
    expect(seen).toEqual([3, 7, 14, 'mastered']);
    expect(d).toEqual({ items: [], mastered: 1 });
    expect(day).toBe(T + 25);
  });
  it('missing or revealing goes back to step 1 without a second item; skipping changes nothing', () => {
    for (const outcome of ['incorrect', 'revealed'] as const) {
      let d = addMistake(emptyReview(), fake('a'), T);
      const key = reviewKey(d.items[0]);
      d = reviewed(d, key, 'correct', 's1', T + 1).deck;
      d = reviewed(d, key, 'correct', 's2', T + 4).deck;
      const r = reviewed(d, key, outcome, 's3', T + 11);
      expect(r.next).toBe(1);
      expect(r.deck.items).toMatchObject([{ step: 1, due: T + 12, seen: 's3' }]);
      expect(r.deck.mastered).toBe(0);
      expect(reviewed(r.deck, key, 'skipped', 's4', T + 12)).toEqual({ deck: r.deck, next: null });
    }
  });
  it('counts from the day it was done, not the day it was due', () => {
    const d = addMistake(emptyReview(), fake('a'), T);
    expect(reviewed(d, reviewKey(d.items[0]), 'correct', 's', T + 40).deck.items[0].due).toBe(T + 43);
  });
  it('a result for an item that has gone changes nothing', () => {
    expect(reviewed(emptyReview(), 'x', 'correct', 's', T)).toEqual({ deck: emptyReview(), next: null });
    const d = addMistake(emptyReview(), fake('a'), T);
    expect(dropItem(d, reviewKey(d.items[0])).items).toEqual([]);
  });
  it('the longest waiting comes first, and an impossible date counts as due', () => {
    let d: ReviewDeck = emptyReview();
    d = addMistake(d, fake('b'), T - 2);
    d = addMistake(d, fake('a'), T - 5);
    expect(dueItems(d, T).map((i) => i.structure)).toEqual(['a', 'b']);
    expect(isDue({ ...d.items[0], due: T + 14 }, T)).toBe(false);
    expect(isDue({ ...d.items[0], due: T + 900 }, T)).toBe(true); // saved while the clock was wrong
  });
  it('reviews earn normal XP', () => {
    expect(xpFor(rec({ mode: 'review', outcome: 'correct', score: 1 }))).toBe(xpFor(rec({ mode: 'endless', outcome: 'correct', score: 1 })));
  });
});

describe('the cap', () => {
  it('keeps 60 and drops the one due longest', () => {
    let d = emptyReview();
    for (let i = 0; i < MAX_REVIEWS; i++) d = addMistake(d, fake(`s${i}`), T + ((i * 7) % MAX_REVIEWS));
    expect(d.items).toHaveLength(60);
    const oldest = dueItems(d, T + 200)[0];
    expect(oldest.structure).toBe('s0');
    d = addMistake(d, fake('new'), T + 100);
    expect(d.items).toHaveLength(60);
    expect(d.items.some((i) => i.structure === oldest.structure)).toBe(false);
    expect(d.items.at(-1)!.structure).toBe('new');
    // a kind that is already there does not push another out
    d = addMistake(d, fake('new'), T + 101);
    expect(d.items).toHaveLength(60);
  });
});

describe('the review puzzle', () => {
  const itemFor = (p: Puzzle): ReviewItem => addMistake(emptyReview(), p, T).items[0];
  it('has the same structure with different details, never the same puzzle', () => {
    let same = 0;
    for (const id of ['visual.matrix', 'logic.implication', 'spatial.rotation', 'visual.analogy']) {
      const p = real(id, 2, 'miss');
      const item = itemFor(p);
      const seeds = new Set<string>([p.seed]);
      for (let k = 0; k < 6; k++) {
        const r = reviewPuzzle(item, createRng(`rv${k}`), { clock: () => 0 })!;
        expect(r.puzzle.generator).toBe(id);
        expect(r.puzzle.difficulty).toBe(2);
        expect(r.puzzle.fingerprint.key).not.toBe(p.fingerprint.key);
        expect(r.puzzle.seed).not.toBe(p.seed);
        expect(r.same).toBe(r.puzzle.fingerprint.structure === p.fingerprint.structure);
        if (r.same) same++;
        seeds.add(r.puzzle.seed);
      }
      expect(seeds.size).toBeGreaterThan(4);
    }
    expect(same).toBeGreaterThan(12);
  });
  it('falls back to any puzzle from that generator, marked as similar', () => {
    const r = reviewPuzzle({ ...itemFor(real('visual.matrix', 1, 'q')), structure: 'no such structure' }, createRng('f'), { clock: () => 0 })!;
    expect(r.same).toBe(false);
    expect(r.puzzle.generator).toBe('visual.matrix');
  });
  it('works for authored pools, where the same structure can mean the same riddle', () => {
    for (const g of GENERATORS.filter((x) => x.deck)) {
      const p = real(g.id, 2, 'deck');
      const r = reviewPuzzle(itemFor(p), createRng(g.id), { clock: () => 0 });
      expect(r, g.id).not.toBeNull();
      expect(r!.puzzle.fingerprint.key).not.toBe(p.fingerprint.key);
    }
  });
  it('is null for a generator that no longer exists', () => {
    expect(reviewPuzzle({ ...itemFor(real('visual.matrix', 1, 'q')), generator: 'visual.retired' }, createRng('x'))).toBeNull();
  });
  it('stops looking after a moment once it has something to play', () => {
    let t = 0;
    const r = reviewPuzzle({ ...itemFor(real('visual.matrix', 1, 'q')), structure: 'none' }, createRng('x'), { maxMs: 10, clock: () => (t += 100) });
    expect(r).not.toBeNull();
    expect(t).toBeLessThan(500);
  });
});

describe('saved data', () => {
  it('keeps a good deck and repairs or drops the rest', () => {
    let d = addMistake(emptyReview(), fake('a'), T);
    d = { ...addMistake(d, fake('b'), T), mastered: 4 };
    expect(sanitizeReview(JSON.parse(JSON.stringify(d)))).toEqual(d);
    const good = d.items[0];
    const bad = [
      null,
      'x',
      {},
      { ...good, generator: 5 },
      { ...good, structure: 'x'.repeat(401) },
      { ...good, category: 'nope' },
      { ...good, difficulty: 9 },
      { ...good, due: 1.5 },
      { ...good, due: -1 },
    ];
    expect(sanitizeReview({ items: [...bad, good, good, { ...good, structure: 'c', step: 9, seen: 7, extra: 1 }], mastered: -3 })).toEqual({
      items: [good, { ...good, structure: 'c', step: 1, seen: '' }],
      mastered: 0,
    });
    expect(sanitizeReview({ items: 'x' })).toEqual(emptyReview());
    expect(sanitizeReview([])).toBeNull();
    expect(sanitizeReview({ items: Array.from({ length: 200 }, (_, i) => ({ ...good, structure: `s${i}` })) })!.items).toHaveLength(60);
  });
});
