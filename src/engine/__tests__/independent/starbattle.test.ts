/**
 * Independent ground truth for 12.2 Star Battle (`wing.starbattle`).
 *
 * Uses the printed regions only. Stars are placed region by region, the
 * smallest region first, trying every cell of it; two stars are compared by
 * their distance alone (the same row or column, or one step apart each way).
 * Then:
 *  - every board has exactly one solution, and it is the marked and named one;
 *  - regions are in one piece and lettered in reading order;
 *  - every sentence of the explanation is true: every star that is found is
 *    one, no cell that is ruled out is one, and where the places of a region
 *    are listed, its star is among them; no what-if is about a star;
 *  - the first two hints say nothing about a star, the last one tells the
 *    truth about one line and leaves more than one cell open there;
 *  - harder tiers use the kind of step they stand for.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(20, Number(process.env.MV_SEEDS ?? 60));

function read(p: Puzzle) {
  if (p.interaction.type !== 'grid-shade' || p.interaction.board?.kind !== 'stars') throw new Error('no board');
  return { n: p.interaction.rows, area: p.interaction.board.area, star: p.interaction.cellNoun!, map: p.interaction.board.regions.map((k) => String.fromCharCode(65 + k)) };
}

function solutions(n: number, map: readonly string[]): number[][] {
  const cells = new Map<string, [number, number][]>();
  map.forEach((k, i) => cells.set(k, [...(cells.get(k) ?? []), [Math.floor(i / n), i % n]]));
  const order = [...cells.values()].sort((a, b) => a.length - b.length);
  const found: number[][] = [];
  const go = (k: number, stars: [number, number][]) => {
    if (k === order.length) {
      found.push(stars.map(([r, c]) => r * n + c).sort((a, b) => a - b));
      return;
    }
    for (const [r, c] of order[k]) {
      const clear = stars.every(([x, y]) => {
        const [dr, dc] = [Math.abs(x - r), Math.abs(y - c)];
        return dr > 0 && dc > 0 && Math.max(dr, dc) > 1;
      });
      if (clear) go(k + 1, [...stars, [r, c]]);
    }
  };
  go(0, []);
  return found;
}

const puzzles = samplePuzzles('wing.starbattle', PER_TIER);
const truth = new Map(
  puzzles.map((p) => {
    const { n, map } = read(p);
    return [p, solutions(n, map)];
  }),
);
const cellsIn = (text: string, n: number) => [...text.matchAll(/R(\d+)C(\d+)/g)].map((m) => (Number(m[1]) - 1) * n + Number(m[2]) - 1);

describe('the region-by-region search itself', () => {
  it('agrees with small boards counted by hand', () => {
    expect(solutions(4, [...'AAAABBBBCCCCDDDD'])).toEqual([
      [1, 7, 8, 14],
      [2, 4, 11, 13],
    ]);
    expect(solutions(4, [...'ABCCAACCAADDAADD'])).toEqual([[1, 7, 8, 14]]);
    expect(solutions(3, [...'AAABBBCCC'])).toEqual([]);
  });
});

describe('wing.starbattle, solved from the printed regions', () => {
  it('has puzzles at every tier', () => {
    for (const d of [1, 2, 3, 4]) expect(puzzles.filter((p) => p.difficulty === d).length).toBeGreaterThan(PER_TIER * 0.6);
  });

  it('every board has exactly one solution, and it is the marked and named one', () => {
    for (const p of puzzles) {
      const { n } = read(p);
      const at = `${p.seed} tier ${p.difficulty}`;
      expect(truth.get(p)!.length, at).toBe(1);
      const [stars] = truth.get(p)!;
      expect(
        (p.answer as { solution: boolean[] }).solution.flatMap((x, i) => (x ? [i] : [])),
        at,
      ).toEqual(stars);
      expect(cellsIn(p.explanation.answer, n), at).toEqual(stars);
      const v = p.explanation.answerVisual;
      expect(v?.kind === 'marked' && v.on, at).toEqual(stars);
    }
  });

  it('regions are in one piece and lettered in reading order', () => {
    for (const p of puzzles) {
      const { n, map } = read(p);
      expect([...new Set(map)].join(''), p.seed).toBe('ABCDEFGH'.slice(0, n));
      for (const k of new Set(map)) {
        const mine = map.flatMap((x, i) => (x === k ? [i] : []));
        const seen = [mine[0]];
        for (const i of seen)
          for (const j of mine) {
            const step = Math.abs(Math.floor(i / n) - Math.floor(j / n)) + Math.abs((i % n) - (j % n));
            if (step === 1 && !seen.includes(j)) seen.push(j);
          }
        expect(seen.length, `${p.seed}: ${k}`).toBe(mine.length);
      }
    }
  });

  it('every sentence of the explanation is true', () => {
    let checked = 0;
    for (const p of puzzles) {
      const { n, map, area, star } = read(p);
      const [stars] = truth.get(p)!;
      /** The star of "row 3", "column 2" or "sector B". */
      const inside = (name: string, i: number) => {
        const [kind, id] = name.toLowerCase().split(' ');
        return kind === 'row' ? Math.floor(i / n) + 1 === Number(id) : kind === 'column' ? (i % n) + 1 === Number(id) : map[i] === id.toUpperCase();
      };
      const starOf = (name: string) => stars.find((i) => inside(name, i))!;
      const list = (kind: string, ids: string) => ids.split(/, | and /).map((id) => `${kind.replace(/s$/, '')} ${id}`);
      const one = `(?:row|column|${area}) \\w`;
      const found: number[] = [];
      for (const s of p.explanation.steps.slice(1)) {
        const at = `${p.seed} tier ${p.difficulty}: ${s}`;
        const out = /(?:and|so|So|way,|is,) ((?:R\d+C\d+(?:, | and | ))+)(?:is|are) ruled out\.$/.exec(s);
        if (out) {
          for (const i of cellsIn(out[1], n)) expect(stars, at).not.toContain(i);
          checked++;
        }
        let m: RegExpExecArray | null;
        if ((m = new RegExp(`^(${one}) (?:is a single cell|has only one place left), so there is an? ${star} in (R\\d+C\\d+)\\.$`, 'i').exec(s))) {
          const [i] = cellsIn(m[2], n);
          expect(starOf(m[1]), at).toBe(i);
          if (s.includes('single cell')) expect(map.filter((k) => k === map[i]).length, at).toBe(1);
          found.push(i);
          checked++;
        } else if ((m = new RegExp(`^All places left in (${one}) are in (${one}), so the ${star} of (${one}) is one of them`).exec(s))) {
          expect(m[2], at).toBe(m[3]);
          expect(starOf(m[1]), at).toBe(starOf(m[2]));
          for (const i of cellsIn(out![1], n)) expect(inside(m[2], i) && !inside(m[1], i), at).toBe(true);
        } else if ((m = new RegExp(`^The ${star} of (${one}) is in ((?:R\\d+C\\d+(?:, | or )?)+)\\. (Either way|Wherever it is), `).exec(s))) {
          const places = cellsIn(m[2], n);
          expect(places, at).toContain(starOf(m[1]));
          expect(m[3] === 'Either way', at).toBe(places.length === 2);
          // each of the places really is in the way of each cell that goes
          for (const i of cellsIn(out![1], n))
            for (const k of places) {
              const [dr, dc] = [Math.abs(Math.floor(i / n) - Math.floor(k / n)), Math.abs((i % n) - (k % n))];
              expect(dr === 0 || dc === 0 || Math.max(dr, dc) === 1 || map[i] === map[k], at).toBe(true);
            }
        } else if ((m = new RegExp(`^All places left in (\\w+s) ([\\w, ]+) are in (\\w+s) ([\\w, ]+)\\. (Two|Three) ${star}s for (two|three) (\\w+s): nothing else fits there`).exec(s))) {
          const [mine, theirs] = [list(m[1], m[2]), list(m[3], m[4])];
          expect([mine.length, theirs.length, m[7]], at).toEqual([m[5] === 'Two' ? 2 : 3, m[5] === 'Two' ? 2 : 3, m[3]]);
          for (const u of mine)
            expect(
              theirs.some((v) => inside(v, starOf(u))),
              at,
            ).toBe(true);
          for (const i of cellsIn(out![1], n)) expect(theirs.some((v) => inside(v, i)) && !mine.some((u) => inside(u, i)), at).toBe(true);
        } else if ((m = new RegExp(`^What if there were an? ${star} in (R\\d+C\\d+)\\? (?:Then|After \\d) .*(${one}) would have no place left\\. So (R\\d+C\\d+) is ruled out\\.$`).exec(s))) {
          expect(m[3], at).toBe(m[1]);
          expect(stars, at).not.toContain(cellsIn(m[1], n)[0]);
        } else throw new Error(`what is this? ${at}`);
      }
      expect(
        found.sort((a, b) => a - b),
        p.seed,
      ).toEqual(stars);
    }
    expect(checked).toBeGreaterThan(puzzles.length * 6);
  });

  it('no word gets a wrong plural', () => {
    const text = puzzles.map((p) => JSON.stringify([p.title, p.prompt, p.display, p.hints, p.explanation])).join(' ');
    expect(text).not.toMatch(/\w(?:ch|sh|x|ss)s\b/);
    expect(text).toContain('patches');
  });

  it('hints: a method, a place to look, and the line of one star', () => {
    for (const p of puzzles) {
      const { n, map, area, star } = read(p);
      const [stars] = truth.get(p)!;
      expect(cellsIn(p.hints[0], n), p.seed).toEqual([]);
      expect(p.hints[1], p.seed).toMatch(/\? \(R2C3 is row 2, column 3\.\)$/);
      for (const i of cellsIn(p.hints[1].replace(/ \(R2C3.*$/, ''), n)) expect(stars, p.hints[1]).not.toContain(i);
      const m = new RegExp(`^The ${star} of ${area} (\\w) is in (row|column) (\\d)\\.$`).exec(p.hints[2])!;
      const line = (i: number) => (m[2] === 'row' ? Math.floor(i / n) : i % n) + 1;
      const i = stars.find((k) => map[k] === m[1])!;
      expect(line(i), p.hints[2]).toBe(Number(m[3]));
      expect(map.filter((k, j) => k === m[1] && line(j) === Number(m[3])).length, p.seed).toBeGreaterThan(1);
    }
  });

  it('every tier uses the kind of step it stands for, and nothing harder', () => {
    const two = /so the \w+ of [\w ]+ is one of them|Either way|Wherever it is/;
    for (const p of puzzles) {
      const t = p.explanation.steps.slice(1).join(' ');
      if (p.difficulty === 1) expect(t, p.seed).not.toMatch(two);
      if (p.difficulty === 2) expect(t, p.seed).toMatch(two);
      if (p.difficulty < 3) expect(t, p.seed).not.toMatch(/Two \w+s for two/);
      if (p.difficulty === 3) expect(t, p.seed).toMatch(/Two \w+s for two/);
      if (p.difficulty < 4) expect(t, p.seed).not.toMatch(/Three \w+s for three|What if/);
      else expect(t, p.seed).toMatch(/Three \w+s for three|What if/);
    }
  });
});
