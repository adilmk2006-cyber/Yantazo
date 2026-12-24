/**
 * Independent ground truth for 10.2 selfish traffic (`game.traffic`).
 *
 * Reads only the picture's labels, the number of travellers in the text, the
 * prompt and the options. It names every route, tries every way to share the
 * travellers out, and calls a share stable when no traveller could arrive
 * sooner by changing route alone, counted from scratch each time. For small
 * towns it also gives every traveller a route of their own, one by one, and
 * must find the same stable times. Then:
 *  - every question has one answer, the marked one, and each wrong option is
 *    wrong;
 *  - the before-and-after table shows a stable split with the right times;
 *  - new roads help, hurt and change nothing in fair shares.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle, RoadsVisual } from '../../types';
import { listItems, samplePuzzles } from './helpers';

const PER_TIER = Math.max(16, Number(process.env.MV_SEEDS ?? 30));

type Net = { from: string; to: string; base: number; each: number }[];
const parse = (v: RoadsVisual, keep: (r: RoadsVisual['roads'][number], name: string) => boolean): Net =>
  v.roads
    .filter((r) => keep(r, `${v.nodes[r.a].label} → ${v.nodes[r.b].label}`))
    .map((r) => {
      const n = r.label.match(/\d+/g)!.map(Number);
      const per = r.label.includes(' per ');
      return { from: v.nodes[r.a].label, to: v.nodes[r.b].label, base: per ? (n.length === 2 ? n[0] : 0) : n[0], each: per ? n[n.length - 1] : 0 };
    });

const trips = (net: Net, at: string, goal: string, been: string[] = []): string[][] =>
  at === goal ? [[at]] : net.filter((r) => r.from === at && !been.includes(r.to)).flatMap((r) => trips(net, r.to, goal, [...been, at]).map((t) => [at, ...t]));
const uses = (trip: string[], r: Net[number]) => trip.some((p, i) => p === r.from && trip[i + 1] === r.to);
/** Minutes for `trip`, when `others` (trip → number of other travellers) are on their way too. */
const alone = (net: Net, all: string[][], others: number[], trip: string[]) =>
  net.filter((r) => uses(trip, r)).reduce((s, r) => s + r.base + r.each * (1 + all.reduce((k, t, i) => k + (uses(t, r) ? others[i] : 0), 0)), 0);

interface Rest {
  share: Map<string, number>;
  times: Set<number>;
}
function rests(net: Net, start: string, goal: string, n: number): Rest[] {
  const all = trips(net, start, goal);
  const out: Rest[] = [];
  const share = (left: number, k: number): number[][] => (k === 1 ? [[left]] : Array.from({ length: left + 1 }, (_, i) => i).flatMap((i) => share(left - i, k - 1).map((r) => [i, ...r])));
  if (!all.length) return out;
  for (const s of share(n, all.length)) {
    const times = new Set<number>();
    const ok = all.every((mine, i) => {
      if (!s[i]) return true;
      const others = s.map((c, j) => (j === i ? c - 1 : c));
      const t = alone(net, all, others, mine);
      times.add(t);
      return all.every((other) => alone(net, all, others, other) >= t);
    });
    if (ok) out.push({ share: new Map(all.map((t, i) => [t.join(' → '), s[i]])), times });
  }
  return out;
}
/** The same, giving every traveller a route by name. Only for small towns. */
function byName(net: Net, start: string, goal: string, n: number): Set<number> {
  const all = trips(net, start, goal);
  const times = new Set<number>();
  const pick: number[] = [];
  const go = () => {
    if (pick.length < n) {
      for (let i = 0; i < all.length; i++) {
        pick.push(i);
        go();
        pick.pop();
      }
      return;
    }
    const mine = pick.map((r, who) => {
      const others = all.map((_, i) => pick.filter((x, w) => w !== who && x === i).length);
      const t = alone(net, all, others, all[r]);
      return all.some((o) => alone(net, all, others, o) < t) ? null : t;
    });
    if (!mine.includes(null)) mine.forEach((t) => times.add(t!));
  };
  go();
  return times;
}
const only = (r: Rest[]): number => {
  const all = new Set(r.flatMap((x) => [...x.times]));
  expect(all.size, 'every stable split gives every traveller the same time').toBe(1);
  return [...all][0];
};

function read(p: Puzzle) {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  if (b?.type !== 'visual' || b.visual.kind !== 'roads') throw new Error('no roads');
  const v = b.visual;
  const n = Number(/\d+/.exec(listItems(p)[0])![0]);
  return { v, n, start: v.nodes[0].label, goal: v.nodes[v.nodes.length - 1].label };
}

describe('game.traffic — independent check', () => {
  const sample = samplePuzzles('game.traffic', PER_TIER, 'ind-traffic');
  const effects: string[] = [];
  const closures: string[] = [];

  it.each(sample.map((p) => [p.id, p] as const))('%s: the traffic settles as marked', (_, p) => {
    const { v, n, start, goal } = read(p);
    const isNew = v.roads.some((r) => r.state === 'new');
    const marked = v.roads.some((r) => r.state);
    const old = rests(
      parse(v, (r) => r.state !== 'new'),
      start,
      goal,
      n,
    );
    const now = only(old);
    const text = (id: string) => (p.interaction.type === 'choice' ? p.interaction.choices : p.interaction.type === 'number' ? p.interaction.fallback! : []).find((c) => c.id === id)!.text!;
    if (marked) {
      const net = parse(v, (r) => r.state !== 'closed');
      const later = rests(net, start, goal, n);
      const then = only(later);
      if (n <= 6) expect(byName(net, start, goal, n)).toEqual(new Set([then]));
      if (p.answer.type === 'number') expect(p.answer.value).toBe(then);
      else {
        if (p.answer.type !== 'choice') throw new Error('choice expected');
        const kind = then < now ? 'It helps' : then > now ? 'It hurts' : 'It changes nothing';
        expect(isNew).toBe(true);
        expect(text(p.answer.correct).startsWith(kind)).toBe(true);
        effects.push(kind);
      }
      // the table's later columns are one of the stable splits
      const rows = p.explanation.table!.rows;
      const shown = new Map(rows.map((r) => [r[0], r[3]]));
      expect(later.some((s) => [...s.share].every(([trip, k]) => shown.get(trip) === String(k)))).toBe(true);
      for (const r of rows) if (Number(r[3]) > 0) expect(r[4]).toBe(String(then));
      for (const r of rows) if (Number(r[1]) > 0) expect(r[2]).toBe(String(now));
    } else if (p.answer.type === 'number') {
      if (n <= 7 && v.nodes.length === 4)
        expect(
          byName(
            parse(v, () => true),
            start,
            goal,
            n,
          ),
        ).toEqual(new Set([now]));
      const stop = /through (\w)\b/.exec(p.prompt)?.[1];
      if (stop) {
        const through = new Set(old.map((s) => [...s.share].reduce((k, [trip, c]) => k + (trip.split(' → ').includes(stop) ? c : 0), 0)));
        expect(through).toEqual(new Set([p.answer.value]));
      } else expect(p.answer.value).toBe(now);
    } else {
      // tier 4: close every road in turn
      if (p.answer.type !== 'choice' || p.interaction.type !== 'choice') throw new Error('choice expected');
      const names = v.roads.map((r) => `${v.nodes[r.a].label} → ${v.nodes[r.b].label}`);
      const good = names.filter((x) => {
        const s = rests(
          parse(v, (_r, name) => name !== x),
          start,
          goal,
          n,
        );
        const better = s.map((r) => Math.max(...r.times) < now);
        expect(new Set(better).size).toBeLessThanOrEqual(1);
        return better.length > 0 && better[0];
      });
      expect(good.length).toBeLessThanOrEqual(1);
      const right = text(p.answer.correct);
      if (good.length) expect(right).toBe(good[0]);
      else expect(right.startsWith('None of them')).toBe(true);
      expect(p.interaction.choices.some((c) => c.text!.startsWith('None of them'))).toBe(true);
      closures.push(good.length ? 'one' : 'none');
    }
  });

  it('a new road helps, hurts and changes nothing in fair shares', () => {
    expect(effects.length).toBeGreaterThan(10);
    for (const k of ['It helps', 'It hurts', 'It changes nothing']) {
      const share = effects.filter((e) => e === k).length / effects.length;
      expect(share, k).toBeGreaterThan(0.15);
      expect(share, k).toBeLessThan(0.6);
    }
    const none = closures.filter((c) => c === 'none').length / closures.length;
    expect(none).toBeGreaterThan(0.05);
    expect(none).toBeLessThan(0.6);
  });
});
