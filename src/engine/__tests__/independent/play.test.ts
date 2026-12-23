/**
 * Independent ground truth for G7 (`game.play`): the rules are read from
 * the prompt and the game is solved here by this file's own search. The
 * game in the explanation is replayed by those rules, and random games
 * against the real computer (through the real judge) check that the
 * computer never lets a won position slip and that you win exactly when
 * every move you make leaves a lost position.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { judgePlay } from '../../games/play';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

interface Rules {
  heaps: number[];
  takes: number[] | null; // null = any amount
  race: { target: number; start: number } | null;
}

function read(p: Puzzle): Rules {
  const nums = (s: string) => s.match(/\d+/g)!.map(Number);
  let m = /^Race to (\d+): a running total starts at (\d+)\. You and the computer take turns adding (.+?) to it\./.exec(p.prompt);
  if (m) return { heaps: [Number(m[1]) - Number(m[2])], takes: nums(m[3]), race: { target: Number(m[1]), start: Number(m[2]) } };
  m = /^There is a pile of (\d+) \w+\. You and the computer take turns removing (?:exactly )?(.+?)\. Whoever/.exec(p.prompt);
  if (m) return { heaps: [Number(m[1])], takes: nums(m[2]), race: null };
  m = /^There are \d+ heaps of \w+: (.+?)\. You and the computer/.exec(p.prompt);
  if (m) return { heaps: m[1].split(', ').map((x) => Number(/has (\d+)/.exec(x)![1])), takes: null, race: null };
  throw new Error(`cannot read rules: ${p.prompt}`);
}

function solver(r: Rules) {
  const memo = new Map<string, boolean>();
  const movesFrom = (hs: number[]) => {
    const out: [number, number][] = [];
    hs.forEach((h, i) => {
      const amounts = r.takes ?? Array.from({ length: h }, (_, k) => k + 1);
      for (const t of amounts) if (t >= 1 && t <= h) out.push([i, t]);
    });
    return out;
  };
  const apply = (hs: number[], [i, t]: [number, number]) => hs.map((h, j) => (j === i ? h - t : h));
  const won = (hs: number[]): boolean => {
    const key = hs.join(',');
    if (!memo.has(key))
      memo.set(
        key,
        movesFrom(hs).some((m) => !won(apply(hs, m))),
      );
    return memo.get(key)!;
  };
  return { movesFrom, apply, won };
}

function check(p: Puzzle, seed: number) {
  if (p.interaction.type !== 'game-play') throw new Error('unexpected');
  const it = p.interaction;
  const r = read(p);
  expect(r.heaps).toEqual(it.spec.heaps);
  const { movesFrom, apply, won } = solver(r);
  expect(won(r.heaps)).toBe(true);
  // the explanation's game, by these rules
  const m = /^Win like this: (.+) — /.exec(p.explanation.answer)!;
  const letters = 'ABCD';
  let hs = r.heaps.slice();
  let yours = 0;
  const segs = m[1].split('; ');
  segs.forEach((seg, k) => {
    const mv = /^(you|the computer) (?:takes?|adds?) (\d+)(?: from heap ([A-D]))?$/.exec(seg)!;
    const move: [number, number] = [mv[3] ? letters.indexOf(mv[3]) : 0, Number(mv[2])];
    expect(movesFrom(hs).some((x) => x[0] === move[0] && x[1] === move[1])).toBe(true);
    hs = apply(hs, move);
    if (mv[1] === 'you') {
      yours++;
      expect(won(hs)).toBe(false);
    }
    if (k === segs.length - 1) {
      expect(mv[1]).toBe('you');
      expect(movesFrom(hs).length).toBe(0);
    }
  });
  expect(yours).toBeLessThanOrEqual(it.limit);
  // random games against the real computer
  let x = seed;
  const rnd = (n: number) => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x % n;
  };
  for (let g = 0; g < 30; g++) {
    const mine: [number, number][] = [];
    let h = r.heaps.slice();
    let allGood = true;
    for (let guard = 0; guard < 200; guard++) {
      const opts = movesFrom(h);
      const good = opts.filter((o) => !won(apply(h, o)));
      // mostly sensible, sometimes a slip
      const pick = good.length && rnd(4) ? good[rnd(good.length)] : opts[rnd(opts.length)];
      if (won(apply(h, pick))) allGood = false;
      mine.push(pick);
      const j = judgePlay(it.spec, mine, 1000);
      if (j.over) {
        expect(j.ok).toBe(allGood);
        expect(j.good).toBe(mine.filter((_, i) => !j.steps[2 * i].nextWins).length);
        // whenever the computer faced a won position, it left a lost one
        j.steps.forEach((s, i) => {
          if (s.by === 'computer') {
            const before = j.steps[i - 1].heaps;
            if (won(before)) expect(won(s.heaps)).toBe(false);
          }
        });
        break;
      }
      h = j.steps[j.steps.length - 1].heaps;
    }
  }
}

describe('game.play — independent check', () => {
  const puzzles = samplePuzzles('game.play', PER_TIER, 'ind-play');
  it('samples every tier and every kind of game', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(new Set(puzzles.map((p) => (/^Race/.test(p.prompt) ? 'race' : /^There is a pile/.test(p.prompt) ? 'pile' : 'nim'))).size).toBe(3);
  });
  puzzles.forEach((p, i) => it(`${p.id}: you can win, and win exactly by perfect play`, () => check(p, 7 + i)));
});
