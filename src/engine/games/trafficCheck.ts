/**
 * A second look at a traffic puzzle, used by verify(). It starts from the
 * labels on the drawing and follows single cars: each car has a route, and
 * for each car every other route is tried with that one car moved.
 */
import type { RoadsVisual } from '../types';

interface Street {
  name: string;
  from: string;
  to: string;
  time: (cars: number) => number;
}

/** "25 min", "3 per car" or "5 + 2 per car". */
export function readLabel(label: string): (cars: number) => number {
  const fixed = /^(\d+) min$/.exec(label);
  if (fixed) return () => Number(fixed[1]);
  const load = /^(?:(\d+) \+ )?(\d+) per \w+$/.exec(label);
  if (!load) throw new Error(`unreadable road label ${label}`);
  return (cars) => Number(load[1] ?? 0) + Number(load[2]) * cars;
}

const streets = (v: RoadsVisual, without: (name: string, state?: string) => boolean): Street[] =>
  v.roads
    .map((r) => ({ name: `${v.nodes[r.a].label} → ${v.nodes[r.b].label}`, from: v.nodes[r.a].label, to: v.nodes[r.b].label, time: readLabel(r.label), state: r.state }))
    .filter((r) => !without(r.name, r.state));

/** The trip times (sorted) in every stable state of the traffic, without repeats. */
export function restingTimes(v: RoadsVisual, cars: number, without: (name: string, state?: string) => boolean): { times: number[]; through: (stop: string) => number }[] {
  const all = streets(v, without);
  const [first, last] = [v.nodes[0].label, v.nodes[v.nodes.length - 1].label];
  let ways: Street[][] = all.filter((s) => s.from === first).map((s) => [s]);
  while (ways.some((w) => w[w.length - 1].to !== last)) {
    ways = ways.flatMap((w) => {
      const at = w[w.length - 1].to;
      return at === last ? [w] : all.filter((s) => s.from === at && s.to !== first && !w.some((x) => x.from === s.to)).map((s) => [...w, s]);
    });
  }
  const found: { times: number[]; through: (stop: string) => number }[] = [];
  /** `pick[k]` is the way car k drives; cars are interchangeable, so ways are given out in order. */
  const deal = (pick: number[]) => {
    if (pick.length < cars) {
      for (let w = pick.length ? pick[pick.length - 1] : 0; w < ways.length; w++) deal([...pick, w]);
      return;
    }
    const on = (s: Street, who: number[]) => who.reduce((c, w) => c + (ways[w].includes(s) ? 1 : 0), 0);
    const trip = (w: number, who: number[]) => ways[w].reduce((t, s) => t + s.time(on(s, who)), 0);
    const times: number[] = [];
    for (let k = 0; k < cars; k++) {
      const same = k > 0 && pick[k] === pick[k - 1];
      const mine = same ? times[k - 1] : trip(pick[k], pick);
      times.push(mine);
      if (same) continue;
      for (let w = 0; w < ways.length; w++) {
        if (w === pick[k]) continue;
        const moved = [...pick];
        moved[k] = w;
        if (trip(w, moved) < mine) return;
      }
    }
    found.push({ times: times.sort((a, b) => a - b), through: (stop) => pick.filter((w) => ways[w].some((s) => s.to === stop)).length });
  };
  if (ways.length) deal([]);
  return found;
}

/** The one trip time shared by every car in every stable state, or null. */
export function oneTime(states: { times: number[] }[]): number | null {
  const s = new Set(states.flatMap((x) => x.times));
  return s.size === 1 ? [...s][0] : null;
}
