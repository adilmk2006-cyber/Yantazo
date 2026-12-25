import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import { deckId, deckIndexFromSeed, deckOrder, deckSeed, drawFromDeck, variant, wording } from '../wording';
import type { DeckState } from '../wording';
import { GENERATORS } from '../generators';
import { buildPuzzle, generatePuzzle, regeneratePuzzle } from '../registry';
import { RejectCandidate, counted, nounPlural, withArticle } from '../util';
import { AUTHORED_RIDDLES } from '../content/riddles';
import { sanitizeDecks } from '../../state/stores';

describe('wording variants', () => {
  it('draw from a fork, so wording never shifts the puzzle stream', () => {
    const a = createRng('seed-1');
    const b = createRng('seed-1');
    const w = wording(b);
    for (let i = 0; i < 5; i++) variant(w, ['x', 'y', 'z']);
    expect(Array.from({ length: 10 }, () => a.next())).toEqual(Array.from({ length: 10 }, () => b.next()));
  });
});

describe('shuffled decks', () => {
  const fresh = (() => {
    let n = 0;
    return () => `s${n++}`;
  })();

  it('deals every item once before anything repeats, then reshuffles', () => {
    let state: DeckState | undefined;
    const first: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = drawFromDeck(state, 12, 1, fresh);
      first.push(r.index);
      state = r.state;
    }
    expect([...first].sort((x, y) => x - y)).toEqual(Array.from({ length: 12 }, (_, i) => i));
    const seedBefore = state!.seed;
    const next = drawFromDeck(state, 12, 1, fresh);
    expect(next.state.seed).not.toBe(seedBefore);
    expect(next.state.position).toBe(1);
  });

  it('starts a new deck when the pool changes size or version', () => {
    const s: DeckState = { seed: 'abc', position: 3, version: 1, size: 12 };
    expect(drawFromDeck(s, 12, 2, fresh).state.position).toBe(1);
    expect(drawFromDeck(s, 13, 1, fresh).state.size).toBe(13);
    expect(drawFromDeck(s, 12, 1, fresh).state).toEqual({ ...s, position: 4 });
    expect(drawFromDeck(s, 12, 1, fresh).index).toBe(deckOrder('abc', 12)[3]);
  });

  it('carries the index in the seed, for this deck only', () => {
    const id = deckId('riddle.classic', 2);
    const seed = deckSeed(id, 17, 'k3j9x');
    expect(deckIndexFromSeed(seed, id)).toBe(17);
    expect(deckIndexFromSeed(seed, deckId('riddle.classic', 3))).toBeUndefined();
    expect(deckIndexFromSeed('k3j9x', id)).toBeUndefined();
  });

  it('stores only small, valid deck states', () => {
    const clean = sanitizeDecks({ a: { seed: 'x', position: 2, version: 1, size: 5 }, b: { seed: 'y', position: 9, version: 1, size: 5 }, c: 'junk', d: { seed: 1 } })!;
    expect(Object.keys(clean)).toEqual(['a']);
    expect(sanitizeDecks([1])).toBeNull();
  });
});

describe('riddle.classic through a deck', () => {
  const def = GENERATORS.find((g) => g.id === 'riddle.classic')!;
  const eligible = (d: number) => AUTHORED_RIDDLES.filter((r) => r.level <= d && r.level >= d - 2);

  it('a deck seed picks exactly that riddle, and the reference replays it', () => {
    for (const d of [1, 2, 3, 4] as const) {
      const pool = eligible(d);
      pool.forEach((r, i) => {
        const p = buildPuzzle(def, deckSeed(deckId('riddle.classic', d), i, 'z'), d);
        expect((p.hidden as { id: string }).id).toBe(r.id);
        expect(regeneratePuzzle({ generator: p.generator, version: p.version, difficulty: d, seed: p.seed })).toEqual(p);
      });
    }
  });

  it('a full pass through the deck shows every eligible riddle once', () => {
    const state: Record<string, DeckState> = {};
    let n = 0;
    const decks = {
      draw(id: string, size: number, version: number) {
        const r = drawFromDeck(state[id], size, version, () => `fresh${n++}`);
        state[id] = r.state;
        return r.index;
      },
    };
    const size = eligible(2).length;
    const seen: string[] = [];
    const rng = createRng('session');
    for (let i = 0; i < size; i++) seen.push((generatePuzzle({ generator: 'riddle.classic', difficulty: 2, decks, rng }).puzzle.hidden as { id: string }).id);
    expect(new Set(seen).size).toBe(size);
  });

  it('ordinary seeds still produce the same puzzles as before decks existed', () => {
    // seeds without a deck prefix take the original rng.pick path
    const p = buildPuzzle(def, 'pre-deck-seed', 2);
    expect(eligible(2).map((r) => r.id)).toContain((p.hidden as { id: string }).id);
  });
});

describe('nouns that are filled in later', () => {
  it('take "es" after a hissing sound, "ies" for a "y" after a consonant, and "s" otherwise', () => {
    expect(['battery', 'key', 'day'].map(nounPlural)).toEqual(['batteries', 'keys', 'days']);
    expect(['stitch', 'cross', 'six', 'patch', 'dish'].map(nounPlural)).toEqual(['stitches', 'crosses', 'sixes', 'patches', 'dishes']);
    expect(['tile', 'pixel', 'square', 'ace', '8'].map(nounPlural)).toEqual(['tiles', 'pixels', 'squares', 'aces', '8s']);
  });

  it('take "an" before a vowel sound, also in numbers', () => {
    expect(['engineer', 'apprentice', 8, 11, 18, 80].map(withArticle)).toEqual(['an engineer', 'an apprentice', 'an 8', 'an 11', 'an 18', 'an 80']);
    expect(['robot', 'sack of corn', 7, 10, 12, 110].map(withArticle)).toEqual(['a robot', 'a sack of corn', 'a 7', 'a 10', 'a 12', 'a 110']);
  });

  it('stay in the singular after 1', () => {
    expect([counted(1, 'dot'), counted(3, 'dot'), counted(0, 'vote'), counted(1, 'first choice'), counted(2, 'first choice')]).toEqual([
      '1 dot',
      '3 dots',
      '0 votes',
      '1 first choice',
      '2 first choices',
    ]);
  });

  /** The text of the first puzzle of a family that matches. */
  const find = (id: string, want: RegExp, tiers: readonly (1 | 2 | 3 | 4)[] = [1, 2, 3, 4]) => {
    const def = GENERATORS.find((g) => g.id === id)!;
    for (const d of tiers)
      for (let k = 0; k < 400; k++) {
        try {
          const text = JSON.stringify(buildPuzzle(def, `pl-${k}`, d));
          if (want.test(text)) return text;
        } catch (e) {
          if (!(e instanceof RejectCandidate)) throw e;
        }
      }
    return null;
  };

  it('fifteen families have theirs right since their last version', () => {
    expect(find('wing.nonogram', /runs of filled stitches in that line/, [1])).toBeTruthy();
    expect(find('fluid.transform', /swap (?:\w+ and crosses|crosses and \w+) wherever/)).toBeTruthy();
    expect(find('wing.probability', /as if two sixes could never happen together/)).toBeTruthy();
    expect(find('wing.probability', /every roll is an 8/)).toBeTruthy();
    expect(find('riddle.numeric', /Two batteries plus/)).toBeTruthy();
    expect(find('riddle.numeric', /Two compasses plus/)).toBeTruthy();
    expect(find('riddle.numeric', /at the bottom of an (?:8|11|18) m well/)).toBeTruthy();
    expect(find('lateral.scenario', /on an 8-hour flight/)).toBeTruthy();
    expect(find('wing.kakuro', /needs an 8 \(/)).toBeTruthy();
    expect(find('wing.river', /An engineer must get a [a-z]+, a /)).toBeTruthy();
    expect(find('game.matching', /When an astronaut changes/)).toBeTruthy();
    expect(find('game.matching', /is kept by an apprentice higher/)).toBeTruthy();
    expect(find('visual.oddone', /[Ii]t has 1 dot — an odd number/)).toBeTruthy();
    expect(find('wing.ladder', /must be exactly 1 step from the start and \d from the end/)).toBeTruthy();
    expect(find('wing.baserate', /the 1 (?:spam email|bag with a forbidden item|faulty part|evening with a real fire|fraudulent payment) it missed/)).toBeTruthy();
    expect(find('game.voting', /has 1 first choice, /)).toBeTruthy();
    expect(find('game.voting', /goes out in round \d with 1 vote\./)).toBeTruthy();
    expect(find('wing.gears', /there is 1, an odd number/)).toBeTruthy();
    expect(find('riddle.numeric', /has 1 more wheel than one of the bicycles/)).toBeTruthy();
    // rare: this seed has the minute hand one minute past the hour
    expect(buildPuzzle(GENERATORS.find((g) => g.id === 'wing.clock')!, 'cl-2-608', 2).explanation.steps[0]).toContain('The minute hand is 1 minute round');
  });

  it('puzzles saved before that are refused, not changed', () => {
    for (const [generator, version] of [
      ['wing.nonogram', 2],
      ['fluid.transform', 2],
      ['wing.probability', 1],
      ['riddle.numeric', 3],
      ['lateral.scenario', 2],
      ['wing.kakuro', 1],
      ['wing.river', 1],
      ['game.matching', 1],
      ['visual.oddone', 2],
      ['wing.ladder', 1],
      ['wing.baserate', 1],
      ['game.voting', 1],
      ['wing.gears', 1],
      ['wing.dominoes', 1],
      ['wing.clock', 1],
    ] as const) {
      expect(regeneratePuzzle({ generator, version, difficulty: 2, seed: 'pl-0' }), generator).toBeNull();
      expect(GENERATORS.find((g) => g.id === generator)!.version, generator).toBe(version + 1);
    }
  });
});
