/**
 * Independent ground truth for 12.2 Hashi (`wing.hashi`).
 *
 * Uses the printed numbers only. The map is swept cell by cell in reading
 * order; all that is remembered is what crosses the edge of the part already
 * seen: how many bridges run down in every column and to the right in this
 * row, and which of them hang together. Equal situations are counted
 * together, so every set of bridges is covered. Then:
 *  - every map has exactly one solution, and it is the marked and drawn one;
 *  - every statement of the explanation about a pair is true, sentence by
 *    sentence, and every what-if assumes the opposite of the truth;
 *  - the first two hints say nothing about a bridge, the last one tells the
 *    truth about one pair;
 *  - harder tiers use the kind of step they stand for.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(20, Number(process.env.MV_SEEDS ?? 100));

function read(p: Puzzle) {
  if (p.interaction.type !== 'island-links') throw new Error('no map');
  const { rows, cols, islands } = p.interaction;
  const n = new Array<number>(rows * cols).fill(0);
  for (const x of islands) n[x.at] = x.n;
  return { rows, cols, n };
}

/** A bundle of bridges that leaves the part already seen: how many, which group. */
interface End {
  k: number;
  group: number;
}
interface Front {
  down: End[];
  right: End;
  /** One group is complete: nothing may come after it. */
  shut: boolean;
  ways: number;
  picture: string;
}
const NONE: End = { k: 0, group: -1 };

function solutions(rows: number, cols: number, n: readonly number[]): { ways: number; picture: string } {
  let now = new Map<string, Front>([['', { down: new Array<End>(cols).fill(NONE), right: NONE, shut: false, ways: 1, picture: '' }]]);
  for (let i = 0; i < rows * cols; i++) {
    const c = i % cols;
    const next = new Map<string, Front>();
    const keep = (f: Front) => {
      // nothing runs over the right edge or the bottom
      if ((c === cols - 1 && f.right.k) || (i >= (rows - 1) * cols && f.down[c].k)) return;
      const names = [...new Set([...f.down, f.right].filter((e) => e.k).map((e) => e.group))];
      const rename = (e: End): End => (e.k ? { k: e.k, group: names.indexOf(e.group) } : NONE);
      const g = { ...f, down: f.down.map(rename), right: rename(f.right) };
      const key = [...g.down, g.right].map((e) => `${e.k}${e.k ? String.fromCharCode(97 + e.group) : ''}`).join('') + Number(g.shut);
      const old = next.get(key);
      if (old) old.ways += g.ways;
      else next.set(key, g);
    };
    for (const f of now.values()) {
      const [above, left] = [f.down[c], f.right];
      if (!n[i]) {
        // straight on, and never both ways at once
        if (above.k && left.k) continue;
        keep({ ...f, picture: f.picture + (above.k ? ' |H'[above.k] : left.k ? ' -='[left.k] : '.') });
        continue;
      }
      if (f.shut) continue;
      const open = n[i] - above.k - left.k;
      for (let right = 0; right <= 2; right++) {
        const below = open - right;
        if (below < 0 || below > 2) continue;
        const me = 1000;
        const same = (e: End): End => (e.k && ((above.k && e.group === above.group) || (left.k && e.group === left.group)) ? { k: e.k, group: me } : e);
        const down = f.down.map(same);
        down[c] = below ? { k: below, group: me } : NONE;
        const to: End = right ? { k: right, group: me } : NONE;
        // this group has no loose ends any more: it has to be the whole map
        const over = ![...down, to].some((e) => e.k && e.group === me);
        if (over && down.some((e) => e.k)) continue;
        keep({ down, right: to, shut: over, ways: f.ways, picture: f.picture + n[i] });
      }
    }
    now = next;
  }
  let ways = 0;
  let picture = '';
  for (const f of now.values()) {
    ways += f.ways;
    picture = f.picture;
  }
  return { ways, picture };
}

/** How many bridges a picture shows between two cells in a line. */
function shown(picture: string, cols: number, a: number, b: number): number {
  const [from, to] = a < b ? [a, b] : [b, a];
  const flat = Math.floor(from / cols) === Math.floor(to / cols);
  if (!flat && from % cols !== to % cols) throw new Error(`cells ${a} and ${b} are not in line`);
  const between: string[] = [];
  for (let x = from + (flat ? 1 : cols); x < to; x += flat ? 1 : cols) between.push(picture[x]);
  if (!between.length || between.some((x) => /\d/.test(x))) throw new Error(`cells ${a} and ${b} are not neighbours`);
  const one = flat ? '-' : '|';
  const two = flat ? '=' : 'H';
  return between.every((x) => x === one) ? 1 : between.every((x) => x === two) ? 2 : 0;
}

const puzzles = samplePuzzles('wing.hashi', PER_TIER);
const truth = new Map(
  puzzles.map((p) => {
    const { rows, cols, n } = read(p);
    return [p, solutions(rows, cols, n)];
  }),
);
const cellOf = (name: string, cols: number) => {
  const m = /R(\d+)C(\d+)/.exec(name)!;
  return (Number(m[1]) - 1) * cols + Number(m[2]) - 1;
};
const cellsIn = (text: string, cols: number) => [...text.matchAll(/R\d+C\d+/g)].map((m) => cellOf(m[0], cols));

describe('the sweep itself', () => {
  it('agrees with small maps counted by hand', () => {
    const flat = (s: string) => [...s].map((x) => (x === '.' ? 0 : Number(x)));
    expect(solutions(1, 3, flat('1.1'))).toEqual({ ways: 1, picture: '1-1' });
    expect(solutions(1, 5, flat('1.2.1'))).toEqual({ ways: 1, picture: '1-2-1' });
    expect(solutions(3, 3, flat('4.2...3.1'))).toEqual({ ways: 1, picture: '4=2H..3-1' });
    // either two along the top and one below, or one along the top and one each way round
    expect(solutions(3, 3, flat('2.3...1.2')).ways).toBe(2);
    // two pairs that never come together; two pairs that cross
    expect(solutions(3, 3, flat('1.1...1.1')).ways).toBe(0);
    expect(solutions(3, 3, flat('.1.1.1.1.')).ways).toBe(0);
    // all 2s in a square: one bridge on every side, since pairs of two stay apart
    expect(solutions(3, 3, flat('2.2...2.2'))).toEqual({ ways: 1, picture: '2-2|.|2-2' });
  });
});

describe('wing.hashi, solved from the printed numbers', () => {
  it('has puzzles at every tier', () => {
    for (const d of [1, 2, 3, 4]) expect(puzzles.filter((p) => p.difficulty === d).length).toBeGreaterThan(PER_TIER * 0.6);
  });

  it('every map has exactly one solution, and it is the marked and drawn one', () => {
    for (const p of puzzles) {
      const { ways, picture } = truth.get(p)!;
      const { rows, cols, n } = read(p);
      expect(ways, `${p.seed} tier ${p.difficulty}`).toBe(1);
      // the answer lists, island by island in reading order, the pair to the right and the pair below
      const links: number[] = [];
      n.forEach((k, i) => {
        if (!k) return;
        for (let x = i + 1; x % cols > 0; x++)
          if (n[x]) {
            links.push(shown(picture, cols, i, x));
            break;
          }
        for (let x = i + cols; x < rows * cols; x += cols)
          if (n[x]) {
            links.push(shown(picture, cols, i, x));
            break;
          }
      });
      expect((p.answer as { links: number[] }).links, p.seed).toEqual(links);
      const v = p.explanation.answerVisual;
      if (v?.kind !== 'links') throw new Error('no drawing');
      for (const s of v.spans) expect(shown(picture, cols, s.from, s.to), p.seed).toBe(s.n);
      expect(v.spans.length).toBe(links.filter(Boolean).length);
      expect(p.explanation.answer).toMatch(new RegExp(`^${links.reduce((a, b) => a + b, 0)} \\w+s join all ${n.filter(Boolean).length} `));
    }
  });

  it('every statement of the explanation is true', () => {
    let checked = 0;
    for (const p of puzzles) {
      const { picture } = truth.get(p)!;
      const { cols, n } = read(p);
      const { link } = (p.interaction as { nouns: { link: string } }).nouns;
      const holds: Record<string, (k: number) => boolean> = {
        no: (k) => k === 0,
        'no second': (k) => k === 1,
        'exactly one': (k) => k === 1,
        'at least one': (k) => k >= 1,
        'at most one': (k) => k <= 1,
        two: (k) => k === 2,
      };
      for (const s of p.explanation.steps.slice(1)) {
        const at = `${p.seed} tier ${p.difficulty}: ${s}`;
        for (const m of s.matchAll(/[Tt]he (\d) in (R\d+C\d+)/g)) expect(n[cellOf(m[2], cols)], at).toBe(Number(m[1]));
        let some = false;
        // "at least one bridge each to R1C3 and R5C1", seen from the island the sentence is about
        const me = /(?:^The|complete the) \d in (R\d+C\d+)/.exec(s);
        const amount = `(no second|no|exactly one|at least one|at most one|two) ${link}s?`;
        for (const m of s.matchAll(new RegExp(`${amount}(?: each)? to ((?:R\\d+C\\d+(?:, | and | or )?)+)`, 'g')))
          for (const c of cellsIn(m[2], cols)) {
            expect(holds[m[1]](shown(picture, cols, cellOf(me![1], cols), c)), at).toBe(true);
            some = true;
            checked++;
          }
        // "there is exactly one bridge between R1C1 and R1C3"
        for (const m of s.matchAll(new RegExp(`there (?:is|are) ${amount} between (R\\d+C\\d+) and (R\\d+C\\d+)`, 'g'))) {
          expect(holds[m[1]](shown(picture, cols, cellOf(m[2], cols), cellOf(m[3], cols))), at).toBe(true);
          some = true;
          checked++;
        }
        expect(some, at).toBe(true);
        // "at most two to R1C3 and one to R3C1. To reach …"
        const room = /: at most (.+)\. To reach/.exec(s);
        if (room) for (const m of room[1].matchAll(/(one|two) to (R\d+C\d+)/g)) expect(shown(picture, cols, cellOf(me![1], cols), cellOf(m[2], cols)), at).toBeLessThanOrEqual(m[1] === 'one' ? 1 : 2);
        // what is only imagined is not so
        const ends = /between the \d in (R\d+C\d+) and the \d in (R\d+C\d+)/.exec(s);
        if (ends) {
          const k = shown(picture, cols, cellOf(ends[1], cols), cellOf(ends[2], cols));
          if (/^Two|^What if there were two/.test(s)) expect(k, at).toBeLessThan(2);
          else if (/^Without|^What if there were no /.test(s)) expect(k, at).toBeGreaterThan(0);
          else if (/^What if there were not two/.test(s)) expect(k, at).toBe(2);
          else if (/^A |^What if there were a /.test(s)) expect(k, at).toBe(0);
          else throw new Error(`what is this? ${at}`);
        }
        const wall = /^The \w+ between (R\d+C\d+) and (R\d+C\d+) is in the way/.exec(s);
        if (wall) expect(shown(picture, cols, cellOf(wall[1], cols), cellOf(wall[2], cols)), at).toBeGreaterThan(0);
      }
    }
    expect(checked).toBeGreaterThan(puzzles.length * 8);
  });

  it('hints: a method, a place, and the truth about one pair', () => {
    for (const p of puzzles) {
      const { picture } = truth.get(p)!;
      const { cols } = read(p);
      expect(cellsIn(p.hints[0], cols), p.seed).toEqual([]);
      expect(p.hints[1], p.seed).toMatch(/\? \(R2C3 is row 2, column 3\.\)$/);
      expect(p.hints[1], p.seed).not.toMatch(/there (is|are) |exactly|at least|it has /);
      const m = /^There (is exactly one|are two) \w+ between (R\d+C\d+) and (R\d+C\d+)\./.exec(p.hints[2]);
      expect(m, p.hints[2]).not.toBeNull();
      expect(shown(picture, cols, cellOf(m![2], cols), cellOf(m![3], cols)), p.seed).toBe(m![1] === 'are two' ? 2 : 1);
    }
  });

  it('every tier uses the kind of step it stands for, and nothing harder', () => {
    const two = /would use up both numbers/;
    const group = /complete the whole group|would fall into two parts|ways? left to complete/;
    for (const p of puzzles) {
      const t = p.explanation.steps.join(' ');
      if (p.difficulty === 1) expect(t, p.seed).not.toMatch(two);
      if (p.difficulty === 2) expect(t, p.seed).toMatch(two);
      if (p.difficulty < 3) expect(t, p.seed).not.toMatch(group);
      if (p.difficulty === 3) expect(t, p.seed).toMatch(group);
      if (p.difficulty < 4) expect(t, p.seed).not.toContain('What if');
      else expect(t, p.seed).toContain('What if');
    }
  });
});
