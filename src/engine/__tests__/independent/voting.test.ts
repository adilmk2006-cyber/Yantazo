/**
 * Independent ground truth for 10.1 voting (`game.voting`).
 *
 * Reads only what the player sees: the rows of the drawing, the printed
 * rules, the prompt and the options. The counting here works on a matrix of
 * "how many voters place i at position k" and on recursive removal, and
 * shares no code with the engine. For the tier-4 questions every other
 * ranking is tried for every group. Then:
 *  - exactly the marked options are true, for every question;
 *  - the voters add up to the number in the text;
 *  - the numbers in the worked table are right;
 *  - across the sample, methods agree with the most first choices about as
 *    often as they differ, cycles and orders both occur, and "None of them"
 *    is sometimes right and usually wrong.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

const PER_TIER = Math.max(20, Number(process.env.MV_SEEDS ?? 40));

interface Row {
  n: number;
  order: string[];
}
type How = 'most first choices' | 'two-round runoff' | 'instant runoff' | 'ranked points';

const total = (rows: Row[]) => rows.reduce((s, r) => s + r.n, 0);
const scores = (rows: Row[], weight: (place: number, size: number) => number) => {
  const t: Record<string, number> = {};
  for (const r of rows) r.order.forEach((x, i) => (t[x] = (t[x] ?? 0) + r.n * weight(i, r.order.length)));
  return t;
};
const drop = (rows: Row[], gone: string[]) => rows.map((r) => ({ n: r.n, order: r.order.filter((x) => !gone.includes(x)) }));
/** Everyone level at the top (or, with `sign` −1, at the bottom). */
const extreme = (t: Record<string, number>, sign = 1) => {
  const best = Math.max(...Object.values(t).map((x) => x * sign));
  return Object.keys(t).filter((x) => t[x] * sign === best);
};

/** The winner; `first(names)` settles ties for the better place, and throws where no tie may happen. */
function winner(how: How, rows: Row[], first: (level: string[]) => string): string {
  if (how === 'ranked points') {
    const top = extreme(scores(rows, (i, m) => m - 1 - i));
    return top.length === 1 ? top[0] : first(top);
  }
  const f = scores(rows, (i) => (i === 0 ? 1 : 0));
  const top = extreme(f);
  if (how === 'most first choices') return top.length === 1 ? top[0] : first(top);
  for (const x of Object.keys(f)) if (f[x] > total(rows) / 2) return x;
  if (rows[0].order.length === 1) return rows[0].order[0];
  if (how === 'instant runoff' || rows[0].order.length === 2) {
    let low = extreme(f, -1);
    while (low.length > 1) {
      const keep = first(low);
      low = low.filter((x) => x !== keep);
    }
    return winner(how, drop(rows, low), first);
  }
  const stay: string[] = [];
  let left = f;
  while (stay.length < 2) {
    const t = extreme(left);
    const pick = t.length === 1 || (stay.length === 0 && t.length === 2) ? t[0] : first(t);
    stay.push(pick);
    left = Object.fromEntries(Object.entries(left).filter(([x]) => x !== pick));
  }
  return winner(
    how,
    drop(
      rows,
      rows[0].order.filter((x) => !stay.includes(x)),
    ),
    first,
  );
}
const noTie = (level: string[]): string => {
  throw new Error(`a tie between ${level.join(', ')}`);
};
const byName = (level: string[]) => [...level].sort()[0];
const byNameBackwards = (level: string[]) => [...level].sort().reverse()[0];

const over = (rows: Row[], a: string, b: string) => rows.reduce((s, r) => s + (r.order.indexOf(a) < r.order.indexOf(b) ? r.n : -r.n), 0);
const orders = (xs: string[]): string[][] => (xs.length ? xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])) : [[]]);

function read(p: Puzzle) {
  const block = p.display.blocks.find((b) => b.type === 'visual');
  if (block?.type !== 'visual' || block.visual.kind !== 'ballots') throw new Error('no ballots');
  const v = block.visual;
  const rows: Row[] = v.blocs!.map((b) => ({ n: b.n, order: b.rank.map((c) => v.names[c]) }));
  const rules = p.display.blocks.flatMap((b) => (b.type === 'list' && /count/i.test(b.title ?? '') ? b.items : []));
  const hows = rules.map((r) => r.split(':')[0].toLowerCase()).filter((r) => !r.startsWith('if two')) as How[];
  if (p.interaction.type !== 'choice' && p.interaction.type !== 'multi') throw new Error('not a choice');
  const right = new Set(p.answer.type === 'choice' ? [p.answer.correct] : p.answer.type === 'multi' ? p.answer.correct : []);
  return { rows, names: v.names, rules, hows, options: p.interaction.choices.map((c) => ({ text: c.text!, marked: right.has(c.id) })) };
}

/** Which options are true, from the words on the screen. */
function truth(p: Puzzle): { kind: string; holds: (text: string) => boolean } {
  const { rows, names, hows, rules } = read(p);
  const q = p.prompt;
  const beatsAll = (x: string) => names.every((y) => y === x || over(rows, x, y) > 0);
  if (rules.some((r) => r.startsWith('If two are level'))) {
    // tier 4: a group hands in a false ranking
    const honest = winner(hows[0], rows, noTie);
    const gives = (k: number, order: string[], tie: (l: string[]) => string) =>
      winner(
        hows[0],
        rows.map((r, i) => (i === k ? { n: r.n, order } : r)),
        tie,
      );
    const better = (k: number, x: string) => rows[k].order.indexOf(x) < rows[k].order.indexOf(honest);
    const can = (k: number, tie: (l: string[]) => string) => orders(names).some((o) => better(k, gives(k, o, tie)));
    const named = /the (\d+) \w+ who rank ([^?.,]+?)(?= want| a winner| dislike|\?|$)/i.exec(q);
    if (named) {
      const k = rows.findIndex((r) => r.n === Number(named[1]) && r.order.join(' > ') === named[2]);
      expect(k, q).toBeGreaterThanOrEqual(0);
      return {
        kind: 'how',
        holds: (t) => {
          const a = better(k, gives(k, t.split(' > '), byName));
          expect(better(k, gives(k, t.split(' > '), byNameBackwards)), 'the answer hangs on the tie-break').toBe(a);
          return a;
        },
      };
    }
    const group = (t: string) => rows.findIndex((r) => t === `The ${r.n} ${t.split(' ')[2]} who rank ${r.order.join(' > ')}`);
    return {
      kind: 'who',
      holds: (t) => {
        if (t === 'None of them') return !rows.some((_, k) => can(k, byName));
        const k = group(t);
        expect(k, t).toBeGreaterThanOrEqual(0);
        expect(can(k, byName)).toBe(can(k, byNameBackwards));
        return can(k, byName);
      },
    };
  }
  if (hows.length === 4) {
    const x = names.find((n) => new RegExp(`\\b${n}\\b`).test(q))!;
    return { kind: 'methods', holds: (t) => (t === 'None of them' ? !hows.some((h) => winner(h, rows, noTie) === x) : winner(t.toLowerCase() as How, rows, noTie) === x) };
  }
  if (p.interaction.type === 'multi') {
    const w = winner(hows[0], rows, noTie);
    expect(q).toContain(w);
    const differs = (x: string) => winner(hows[0], drop(rows, [x]), noTie) !== w;
    return { kind: 'withdraw', holds: (t) => (t === 'None of them' ? !names.some((x) => x !== w && differs(x)) : differs(t)) };
  }
  if (hows.length === 1) return { kind: 'count', holds: (t) => winner(hows[0], rows, noTie) === t };
  const texts = read(p).options.map((o) => o.text);
  if (texts.includes('It is a tie')) {
    const pair = names.filter((n) => new RegExp(`\\b${n}\\b`).test(q));
    expect(pair).toHaveLength(2);
    return { kind: 'pair', holds: (t) => (t === 'It is a tie' ? over(rows, pair[0], pair[1]) === 0 : pair.includes(t) && over(rows, t, pair.find((x) => x !== t)!) > 0) };
  }
  if (texts.some((t) => t.startsWith('Yes: ')))
    return {
      kind: 'cycle',
      holds: (t) =>
        t.startsWith('No')
          ? beatsAll(names.find((n) => t.includes(`${n} beats both`))!)
          : t
              .replace('Yes: ', '')
              .split(/, (?:and )?/)
              .every((c) => {
                const [a, b] = c.split(' beats ');
                expect(names).toContain(a);
                expect(names).toContain(b);
                return over(rows, a, b) > 0;
              }),
    };
  if (texts.includes('Nobody does')) return { kind: 'beats-all', holds: (t) => (t === 'Nobody does' ? !names.some(beatsAll) : beatsAll(t)) };
  return { kind: 'first', holds: (t) => winner('most first choices', rows, noTie) === t };
}

describe('game.voting — independent check', () => {
  const sample = samplePuzzles('game.voting', PER_TIER, 'ind-vote');
  const kinds = new Map<string, { n: number; none: number; agree: number }>();

  it.each(sample.map((p) => [p.id, p] as const))('%s: exactly the marked options are true', (_, p) => {
    const { rows, names, options } = read(p);
    const { kind, holds } = truth(p);
    for (const o of options) expect(holds(o.text), `${p.prompt} ${o.text}`).toBe(o.marked);
    expect(options.filter((o) => o.marked).length).toBeGreaterThan(0);
    // the text and the drawing agree, and every ranking is complete
    expect(listItems(p).join(' ')).toContain(`There are ${total(rows)} `);
    expect(total(rows)).toBeGreaterThanOrEqual(5);
    expect(total(rows)).toBeLessThanOrEqual(60);
    for (const r of rows) expect([...r.order].sort()).toEqual([...names].sort());
    expect(new Set(rows.map((r) => r.order.join())).size).toBe(rows.length);
    // the worked table
    const table = p.explanation.table!;
    expect(table.headers.slice(1)).toEqual(names);
    const line = (h: string) => table.rows.find((r) => r[0] === h)?.slice(1);
    expect(line('First choices')).toEqual(names.map((n) => String(rows.reduce((s, r) => s + (r.order[0] === n ? r.n : 0), 0))));
    expect(line('Ranked points')).toEqual(names.map((n) => String(names.reduce((s, y) => s + (y === n ? 0 : (over(rows, n, y) + total(rows)) / 2), 0)))); // points = head-to-head votes added up
    const won = line('Head-to-heads won');
    if (won) expect(won).toEqual(names.map((n) => `${names.filter((y) => y !== n && over(rows, n, y) > 0).length} of ${names.length - 1}`));
    const k = kinds.get(kind) ?? { n: 0, none: 0, agree: 0 };
    k.n++;
    const marked = options.filter((o) => o.marked).map((o) => o.text);
    if (/^(None of them|Nobody does|Yes: )/.test(marked[0])) k.none++;
    if (marked[0] === winner('most first choices', rows, byName)) k.agree++;
    kinds.set(kind, k);
  });

  it('no answer is a safe guess', () => {
    expect([...kinds.keys()].sort()).toEqual(['beats-all', 'count', 'cycle', 'first', 'how', 'methods', 'pair', 'who', 'withdraw']);
    const share = (k: string, f: 'none' | 'agree') => kinds.get(k)![f] / kinds.get(k)!.n;
    for (const [k, f, lo, hi] of [
      ['count', 'agree', 0.25, 0.75],
      ['beats-all', 'none', 0.1, 0.8],
      ['cycle', 'none', 0.2, 0.8],
      ['withdraw', 'none', 0.05, 0.7],
      ['who', 'none', 0.02, 0.6],
    ] as const) {
      if (kinds.get(k)!.n < 10) continue;
      expect(share(k, f), k).toBeGreaterThanOrEqual(lo);
      expect(share(k, f), k).toBeLessThanOrEqual(hi);
    }
  });
});
