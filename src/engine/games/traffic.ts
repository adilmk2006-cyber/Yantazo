/**
 * Selfish traffic (10.2). A town is a set of one-way roads from the start
 * (node 0) to the end (the last node); a road takes `fixed` minutes plus `per`
 * minutes for each car on it. A split is stable when no single car would save
 * time by switching, counting itself as an extra car on the roads it joins.
 * All arithmetic is in whole cars and whole minutes.
 */
export interface Road {
  a: number;
  b: number;
  fixed: number;
  per: number;
}
export interface Town {
  /** Number of cars. */
  n: number;
  end: number;
  roads: Road[];
}
/** Road numbers in driving order. */
export type Route = number[];
export interface Split {
  /** Cars on each route, in the order of `routes`. */
  cars: number[];
  /** Cars on each road. */
  load: number[];
}
export interface Outcome {
  routes: Route[];
  stable: Split[];
  /** The trip time every car has in every stable split, or null when it differs. */
  time: number | null;
  /** Longest and shortest trip in each stable split. */
  spread: { min: number; max: number }[];
}

export function routesOf(t: Town, closed = -1): Route[] {
  const out: Route[] = [];
  const go = (at: number, path: Route, seen: number[]) => {
    if (at === t.end) {
      out.push(path);
      return;
    }
    t.roads.forEach((r, i) => {
      if (i !== closed && r.a === at && !seen.includes(r.b)) go(r.b, [...path, i], [...seen, r.b]);
    });
  };
  go(0, [], [0]);
  return out;
}

export const loadOf = (t: Town, routes: Route[], cars: readonly number[]): number[] => {
  const load = t.roads.map(() => 0);
  routes.forEach((r, i) => r.forEach((e) => (load[e] += cars[i])));
  return load;
};
export const minutes = (t: Town, load: readonly number[], e: number, extra = 0) => t.roads[e].fixed + t.roads[e].per * (load[e] + extra);
export const tripTime = (t: Town, load: readonly number[], r: Route) => r.reduce((s, e) => s + minutes(t, load, e), 0);
/** Trip time for one car that leaves route `from` for route `to`. */
export const switchTime = (t: Town, load: readonly number[], from: Route, to: Route) => to.reduce((s, e) => s + minutes(t, load, e, from.includes(e) ? 0 : 1), 0);

export function isStable(t: Town, routes: Route[], cars: readonly number[], load: readonly number[]): boolean {
  for (let i = 0; i < routes.length; i++) {
    if (!cars[i]) continue;
    const now = tripTime(t, load, routes[i]);
    for (let j = 0; j < routes.length; j++) if (j !== i && switchTime(t, load, routes[i], routes[j]) < now) return false;
  }
  return true;
}

/** One stable split: cars leave one at a time, then switch until nobody gains. */
export function settle(t: Town, routes: Route[]): Split {
  const cars = routes.map(() => 0);
  const load = t.roads.map(() => 0);
  const put = (r: number, d: number) => {
    cars[r] += d;
    for (const e of routes[r]) load[e] += d;
  };
  for (let k = 0; k < t.n; k++) {
    let best = 0;
    let at = Infinity;
    routes.forEach((r, i) => {
      const x = r.reduce((s, e) => s + minutes(t, load, e, 1), 0);
      if (x < at) [best, at] = [i, x];
    });
    put(best, 1);
  }
  // a car that switches to its best route always lowers the same total, so this ends
  for (let moved = true; moved; ) {
    moved = false;
    for (let i = 0; i < routes.length && !moved; i++) {
      if (!cars[i]) continue;
      const now = tripTime(t, load, routes[i]);
      for (let j = 0; j < routes.length; j++)
        if (j !== i && switchTime(t, load, routes[i], routes[j]) < now) {
          put(i, -1);
          put(j, 1);
          moved = true;
          break;
        }
    }
  }
  return { cars, load };
}

/** Every split of the cars over the routes, tested for stability. */
export function outcome(t: Town, closed = -1): Outcome {
  const routes = routesOf(t, closed);
  const stable: Split[] = [];
  const cars = routes.map(() => 0);
  const go = (i: number, left: number) => {
    if (i === routes.length - 1) {
      cars[i] = left;
      const load = loadOf(t, routes, cars);
      if (isStable(t, routes, cars, load)) stable.push({ cars: [...cars], load });
      return;
    }
    for (let k = 0; k <= left; k++) {
      cars[i] = k;
      go(i + 1, left - k);
    }
  };
  if (routes.length) go(0, t.n);
  const spread = stable.map((s) => {
    const times = routes.flatMap((r, i) => (s.cars[i] ? [tripTime(t, s.load, r)] : []));
    return { min: Math.min(...times), max: Math.max(...times) };
  });
  const same = spread.length > 0 && spread.every((s) => s.min === spread[0].min && s.max === spread[0].min);
  return { routes, stable, time: same ? spread[0].min : null, spread };
}

/** Quick test before the full one: do all cars take equally long in the split the cars settle into? */
export function settledTime(t: Town, closed = -1): number | null {
  const routes = routesOf(t, closed);
  if (!routes.length) return null;
  const s = settle(t, routes);
  const times = new Set(routes.flatMap((r, i) => (s.cars[i] ? [tripTime(t, s.load, r)] : [])));
  return times.size === 1 ? [...times][0] : null;
}

/** Does closing road `e` make every car faster than `now`? Null when it depends on the split. */
export function closingHelps(o: Outcome, now: number): boolean | null {
  if (!o.stable.length) return false;
  if (o.spread.every((s) => s.max < now)) return true;
  return o.spread.every((s) => s.max >= now) ? false : null;
}
