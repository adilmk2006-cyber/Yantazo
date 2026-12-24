/**
 * Independent ground truth for 10.3 stable matching (`game.matching`).
 *
 * Reads only the two columns, the drawn pairs, the prompt and the options. It
 * works with names, lets the askers ask one at a time in a scrambled order
 * (the result may not depend on the order), and separately lists every
 * matching to find the stable ones. Then:
 *  - exactly one option is true, the marked one;
 *  - the askers' result is stable, and no asker does better in any other
 *    stable matching;
 *  - whether it matters who asks varies across the sample.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { createRng } from '../../rng';
import { correctChoice, listItems, samplePuzzles } from './helpers';

const PER_TIER = Math.max(20, Number(process.env.MV_SEEDS ?? 40));

type Lists = Record<string, string[]>;
type Pairs = Record<string, string>;

function read(p: Puzzle) {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  if (b?.type !== 'visual' || b.visual.kind !== 'rankings') throw new Error('no rankings');
  const { left, right, pairs } = b.visual;
  const lists: Lists = {};
  left.names.forEach((n, i) => (lists[n] = left.ranks[i].map((j) => right.names[j])));
  right.names.forEach((n, j) => (lists[n] = right.ranks[j].map((i) => left.names[i])));
  return {
    lists,
    L: left.names,
    R: right.names,
    leftTitle: left.title.toLowerCase(),
    rightTitle: right.title.toLowerCase(),
    drawn: pairs ? Object.fromEntries(pairs.map((j, i) => [left.names[i], right.names[j]])) : null,
  };
}

/** One asker at a time, in any order; returns partner by asker. */
function ask(lists: Lists, askers: string[], order: () => number): Pairs {
  const holds: Pairs = {};
  const at: Record<string, number> = Object.fromEntries(askers.map((a) => [a, 0]));
  const waiting = [...askers];
  while (waiting.length) {
    const a = waiting.splice(Math.floor(order() * waiting.length), 1)[0];
    const b = lists[a][at[a]++];
    const now = holds[b];
    if (!now) holds[b] = a;
    else if (lists[b].indexOf(a) < lists[b].indexOf(now)) {
      holds[b] = a;
      waiting.push(now);
    } else waiting.push(a);
  }
  return Object.fromEntries(Object.entries(holds).map(([b, a]) => [a, b]));
}
const turn = (m: Pairs): Pairs => Object.fromEntries(Object.entries(m).map(([a, b]) => [b, a]));

/** Would x and y, one from each side, both leave? */
const leave = (lists: Lists, m: Pairs, back: Pairs, x: string, y: string) => m[x] !== y && lists[x].indexOf(y) < lists[x].indexOf(m[x]) && lists[y].indexOf(x) < lists[y].indexOf(back[y]);
function everyMatching(L: string[], R: string[]): Pairs[] {
  if (!L.length) return [{}];
  return R.flatMap((r) =>
    everyMatching(
      L.slice(1),
      R.filter((x) => x !== r),
    ).map((m) => ({ [L[0]]: r, ...m })),
  );
}

describe('game.matching — independent check', () => {
  const sample = samplePuzzles('game.matching', PER_TIER, 'ind-match');
  const matters: boolean[] = [];
  const judged: boolean[] = [];

  it.each(sample.map((p) => [p.id, p] as const))('%s: one option is true, the marked one', (_, p) => {
    const { lists, L, R, leftTitle, rightTitle, drawn } = read(p);
    for (const x of L) expect([...lists[x]].sort()).toEqual([...R].sort());
    for (const y of R) expect([...lists[y]].sort()).toEqual([...L].sort());
    const stable = everyMatching(L, R).filter((m) => {
      const back = turn(m);
      return !L.some((x) => R.some((y) => leave(lists, m, back, x, y)));
    });
    expect(stable.length).toBeGreaterThan(0);
    if (p.interaction.type !== 'choice') throw new Error('choice expected');
    const options = p.interaction.choices.map((c) => c.text!);
    let isTrue: (t: string) => boolean;
    if (drawn) {
      const back = turn(drawn);
      const out = L.flatMap((x) => R.filter((y) => leave(lists, drawn, back, x, y)).map((y) => [x, y]));
      expect(out.length).toBeLessThanOrEqual(1);
      isTrue = (t) => (t.startsWith('Yes') ? out.length === 0 : out.some(([x, y]) => t.replace('No: ', '').startsWith(`${x} and ${y}`)));
      if (options.some((t) => t.startsWith('Yes'))) judged.push(out.length === 0);
    } else {
      const rule = listItems(p).find((x) => / ask\. In each round/.test(x))!;
      const first = /^The (\w+) ask/.exec(rule)![1];
      expect([leftTitle, rightTitle]).toContain(first);
      const [A, B] = first === leftTitle ? [L, R] : [R, L];
      const rng = createRng(p.id);
      const got = ask(lists, A, () => 0);
      for (let k = 0; k < 5; k++) expect(ask(lists, A, () => rng.next())).toEqual(got);
      // it is a stable matching, and the best stable one for every asker
      const forA = stable.map((m) => (first === leftTitle ? m : turn(m)));
      expect(forA).toContainEqual(got);
      for (const m of forA) for (const a of A) expect(lists[a].indexOf(got[a])).toBeLessThanOrEqual(lists[a].indexOf(m[a]));
      const mine = first === leftTitle ? got : turn(got);
      const other = first === leftTitle ? turn(ask(lists, B, () => 0)) : ask(lists, B, () => 0);
      if (/^(Yes|No), /.test(options[0])) {
        const differ = L.filter((x) => mine[x] !== other[x]);
        matters.push(differ.length > 0);
        isTrue = (t) => {
          if (t.startsWith('No')) return differ.length === 0;
          if (t.startsWith('Yes, all')) return differ.length === L.length;
          return differ.length > 0 && differ.length < L.length && L.every((x) => new RegExp(`\\b${x}\\b`).test(t) === differ.includes(x));
        };
      } else if (options[0].includes(' – ')) {
        isTrue = (t) => t.split(', ').every((x) => mine[x.split(' – ')[0]] === x.split(' – ')[1]);
      } else {
        const who = [...L, ...R].filter((x) => new RegExp(`\\b${x}\\b`).test(p.prompt));
        expect(who).toHaveLength(1);
        isTrue = (t) => mine[who[0]] === t || mine[t] === who[0];
      }
    }
    expect(options.filter(isTrue)).toEqual([correctChoice(p).text]);
  });

  it('it sometimes matters who asks, and a matching is sometimes stable', () => {
    const share = (x: boolean[]) => x.filter(Boolean).length / x.length;
    expect(share(matters)).toBeGreaterThan(0.35);
    expect(share(matters)).toBeLessThan(0.9);
    expect(share(judged)).toBeGreaterThan(0.15);
    expect(share(judged)).toBeLessThan(0.7);
  });
});
