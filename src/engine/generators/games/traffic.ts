/**
 * 10.2 — Selfish traffic (Curiosity Wing, Games & Strategy). Every car takes
 * the route that is quickest for itself, and roads fill up.
 *
 * Tier 1: the trip time, or the number of cars on one route, at the stable
 * split. Tier 2: the trip time after a road opens or closes. Tier 3: does the
 * new road help, hurt or change nothing (each about a third of the time)?
 * Tier 4: which road, if closed, makes every trip shorter?
 *
 * Kept only when every stable split gives every car the same trip time, so
 * there is one answer whichever way the traffic settles.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { ChoiceSpec } from '../../generator';
import type { Explanation, Puzzle, PuzzleDraft, RoadsVisual, Skill } from '../../types';
import type { Outcome, Road, Route, Split, Town } from '../../games/traffic';
import { closingHelps, outcome, routesOf, settledTime, switchTime, tripTime } from '../../games/traffic';
import { oneTime, restingTimes } from '../../games/trafficCheck';
import type { Rng } from '../../rng';
import { listJoin, reject } from '../../util';
import { variant, wording } from '../../wording';

interface Theme {
  id: string;
  /** One traveller, and several. */
  one: string;
  many: string;
  road: string;
  roads: string;
  intro: (n: number, end: string) => string;
  end: string;
}
const THEMES: Theme[] = [
  { id: 'cars', one: 'car', many: 'cars', road: 'road', roads: 'roads', end: 'Work', intro: (n, e) => `Every morning ${n} cars drive from Start to ${e}.` },
  { id: 'robots', one: 'robot', many: 'robots', road: 'corridor', roads: 'corridors', end: 'Dock', intro: (n, e) => `In a warehouse, ${n} robots roll from Start to the ${e}.` },
  { id: 'boats', one: 'boat', many: 'boats', road: 'canal', roads: 'canals', end: 'Port', intro: (n, e) => `Each day ${n} boats travel from Start to the ${e}.` },
  { id: 'skiers', one: 'skier', many: 'skiers', road: 'piste', roads: 'pistes', end: 'Inn', intro: (n, e) => `At closing time ${n} skiers go from Start to the ${e}.` },
];

type Layout = 'diamond' | 'three' | 'ladder' | 'merge';
interface Plan {
  points: [number, number, string][];
  /** Roads that are always there. */
  base: [number, number][];
  /** Roads that may be added. */
  extra: [number, number][];
}
/** Places are Start, A, B, … and the end. */
const PLANS: Record<Layout, Plan> = {
  diamond: {
    points: [
      [26, 110, 'Start'],
      [180, 26, 'A'],
      [180, 194, 'B'],
      [334, 110, 'end'],
    ],
    base: [
      [0, 1],
      [1, 3],
      [0, 2],
      [2, 3],
    ],
    extra: [
      [1, 2],
      [2, 1],
      [0, 3],
    ],
  },
  three: {
    points: [
      [26, 110, 'Start'],
      [190, 22, 'A'],
      [190, 110, 'B'],
      [190, 198, 'C'],
      [334, 110, 'end'],
    ],
    base: [
      [0, 1],
      [1, 4],
      [0, 2],
      [2, 4],
      [0, 3],
      [3, 4],
    ],
    extra: [
      [1, 2],
      [2, 1],
      [2, 3],
      [3, 2],
    ],
  },
  ladder: {
    points: [
      [26, 110, 'Start'],
      [118, 26, 'A'],
      [118, 194, 'B'],
      [242, 26, 'C'],
      [242, 194, 'D'],
      [334, 110, 'end'],
    ],
    base: [
      [0, 1],
      [1, 3],
      [3, 5],
      [0, 2],
      [2, 4],
      [4, 5],
    ],
    extra: [
      [1, 4],
      [2, 3],
      [1, 2],
      [2, 1],
      [3, 4],
      [4, 3],
    ],
  },
  merge: {
    points: [
      [26, 110, 'Start'],
      [118, 26, 'A'],
      [118, 194, 'B'],
      [226, 110, 'C'],
      [334, 110, 'end'],
    ],
    base: [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [3, 4],
    ],
    extra: [
      [1, 4],
      [2, 4],
      [1, 2],
      [2, 1],
    ],
  },
};

type Question = 'time' | 'split' | 'after' | 'effect' | 'close';
interface TrafficHidden {
  theme: string;
  question: Question;
  cars: number;
  [k: string]: unknown;
}

const roadLabel = (r: Road, t: Theme) => (r.per === 0 ? `${r.fixed} min` : `${r.fixed ? `${r.fixed} + ` : ''}${r.per} per ${t.one}`);

/** Times for a road: about half fixed, half growing with the traffic. */
function drawTimes(rng: Rng, n: number, pace: number, mixed: boolean, kind: 'fixed' | 'load' | null): { fixed: number; per: number } {
  if (kind ? kind === 'fixed' : rng.next() < 0.5) return { fixed: rng.int(Math.ceil((pace * n) / 3), Math.ceil(pace * n * 1.1)), per: 0 };
  const per = Math.max(1, pace + rng.int(-1, 1));
  return { fixed: mixed && rng.next() < 0.3 ? rng.int(1, 8) : 0, per };
}

/**
 * The classic arrangement: one route starts with a busy road and ends with a
 * steady one, the other the other way round, so that a link between them
 * tempts traffic onto both busy roads. Roads in the middle are free.
 */
function leaning(plan: Plan, a: number, b: number): 'fixed' | 'load' | null {
  const end = plan.points.length - 1;
  if (a === 0) return b === 1 ? 'load' : b === 2 ? 'fixed' : null;
  if (b === end && plan.base.filter((r) => r[1] === end).length > 1) return a % 2 === 1 ? 'fixed' : 'load';
  return null;
}

interface Found {
  town: Town;
  plan: Plan;
  layout: Layout;
  /** The road that opens or closes, if any. */
  changed: number;
  before: Outcome;
  after?: Outcome;
}

export const gameTraffic: GeneratorDef = {
  id: 'game.traffic',
  category: 'games',
  version: 1,
  family: 'Selfish traffic',
  description: 'Everyone takes the route that is quickest for themselves. Find where the traffic settles, and see whether a new road helps, hurts or changes nothing.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }): PuzzleDraft {
    const w = wording(rng);
    const theme = variant(w, THEMES);
    const question: Question = difficulty === 1 ? rng.pick(['time', 'split'] as const) : difficulty === 2 ? 'after' : difficulty === 3 ? 'effect' : 'close';
    const opens = question === 'effect' || (question === 'after' && rng.next() < 0.6);
    // the outcome is chosen first, so that no answer is a safe guess
    const effect = rng.pick(['shorter', 'longer', 'same'] as const);
    const wantRight = rng.next() < 0.75;

    /* ---- the network ---- */
    const find = (): Found => {
      for (let k = 0; k < 6000; k++) {
        const layout: Layout =
          difficulty === 1 ? rng.pick(['diamond', 'three']) : difficulty === 2 ? rng.pick(['diamond', 'three', 'merge']) : rng.pick(['diamond', 'three', 'ladder', 'ladder', 'merge']);
        const plan = PLANS[layout];
        const n = difficulty === 1 ? rng.int(5, 16) : rng.int(5, 12);
        const pace = rng.int(1, 4);
        const extras = question === 'time' || question === 'split' ? 0 : question === 'close' ? rng.pick([1, 2]) : 1;
        const added = rng.shuffle(plan.extra).slice(0, extras);
        if (added.length === 2 && added[0][0] === added[1][1] && added[0][1] === added[1][0]) continue;
        const opposed = rng.next() < 0.6;
        const roads: Road[] = [
          ...plan.base.map(([a, b]) => ({ a, b, ...drawTimes(rng, n, pace, difficulty >= 3, opposed ? leaning(plan, a, b) : null) })),
          // a link between two routes is usually short; a road past everything is not
          ...added.map(([a, b]) => ({ a, b, ...(b === plan.points.length - 1 ? drawTimes(rng, n, pace, false, null) : rng.next() < 0.75 ? { fixed: rng.int(1, 6), per: 0 } : { fixed: 0, per: 1 }) })),
        ];
        const town: Town = { n, end: plan.points.length - 1, roads };
        const changed = extras === 0 || question === 'close' ? -1 : opens ? roads.length - 1 : rng.int(0, roads.length - 1);
        if (question === 'close') {
          const now = settledTime(town);
          if (now === null || now < 8 || now > 150) continue;
          // quick look at every closure before the full search
          const quick = roads.map((_, e) => (routesOf(town, e).length ? settledTime(town, e) : Infinity));
          const better = quick.filter((t) => t !== null && t < now).length;
          if (better !== (wantRight ? 1 : 0)) continue;
          const before = outcome(town);
          if (before.time === null || (!wantRight && before.stable[0].cars.filter((c) => c > 0).length < 2)) continue;
          const helps = roads.map((_, e) => closingHelps(outcome(town, e), before.time!));
          if (helps.includes(null) || helps.filter(Boolean).length !== (wantRight ? 1 : 0)) continue;
          return { town, plan, layout, changed: helps.indexOf(true), before };
        }
        const [t0, t1] = [settledTime(town, opens ? changed : -1), changed < 0 ? 0 : settledTime(town, opens ? -1 : changed)];
        if (t0 === null || t1 === null || t0 < 8 || t0 > 150) continue;
        if (changed >= 0 && (t1 < t0 ? 'shorter' : t1 > t0 ? 'longer' : 'same') !== effect) continue;
        const before = outcome(town, opens ? changed : -1);
        if (before.time === null) continue;
        // every route is worth using in the first tier, and splits are mostly uneven
        const s = before.stable[0];
        if (difficulty === 1 && (s.cars.some((c) => c === 0) || (question === 'split' && before.stable.length > 1))) continue;
        if (difficulty === 1 && new Set(s.cars).size === 1 && rng.next() < 0.7) continue;
        if (changed < 0) return { town, plan, layout, changed, before };
        // both changes need something to change: traffic on two routes, and a new road that is worth a thought
        if (s.cars.filter((c) => c > 0).length < 2) continue;
        // a road nobody uses may close, but that gives the answer away
        if (!opens && before.stable.every((x) => x.load[changed] === 0)) continue;
        const after = outcome(town, opens ? -1 : changed);
        if (after.time === null) continue;
        if (opens && after.stable[0].load[changed] === 0) {
          const x = after.stable[0];
          const from = after.routes[x.cars.findIndex((c) => c > 0)];
          const tempting = Math.min(...after.routes.filter((r) => r.includes(changed)).map((r) => switchTime(town, x.load, from, r)));
          if (tempting > after.time * 1.3) continue;
        }
        return { town, plan, layout, changed, before, after };
      }
      return reject('no network of the wanted kind');
    };
    const { town, plan, layout, changed, before, after } = find();

    /* ---- words ---- */
    const n = town.n;
    const names = plan.points.map(([, , l]) => (l === 'end' ? theme.end : l));
    const road = (e: number) => `${names[town.roads[e].a]} → ${names[town.roads[e].b]}`;
    const way = (r: Route) => [names[0], ...r.map((e) => names[town.roads[e].b])].join(' → ');
    const count = (k: number) => `${k} ${k === 1 ? theme.one : theme.many}`;
    const now = before.time!;
    const then = after?.time ?? now;
    const picture = (load?: number[], only?: number): RoadsVisual => ({
      kind: 'roads',
      nodes: plan.points.map(([x, y], i) => ({ x, y, label: names[i] })),
      roads: town.roads.map((r, e) => ({
        a: r.a,
        b: r.b,
        label: roadLabel(r, theme),
        ...(e === (only ?? (question === 'close' ? -1 : changed)) ? { state: opens ? ('new' as const) : ('closed' as const) } : {}),
        ...(load && !(e === (only ?? changed) && !opens) ? { load: count(load[e]) } : {}),
      })),
    });
    const load = town.roads.find((r) => r.per > 0);
    const facts = [
      `${theme.intro(n, theme.end)} All ${theme.roads} are one-way, along the arrows.`,
      `“${town.roads.find((r) => r.per === 0) ? roadLabel(town.roads.find((r) => r.per === 0)!, theme) : '20 min'}” always takes that long.${load ? ` “${roadLabel(load, theme)}” depends on the traffic: with 4 ${theme.many} on that ${theme.road}, it takes each of them ${load.fixed + 4 * load.per} minutes.` : ''}`,
      `Everyone picks the route that is quickest for themselves. The split is stable when nobody could save time by switching alone. A ${theme.one} that switches counts as one more on the ${theme.roads} it joins.`,
    ];
    const splitText = (o: Outcome, s: Split) => listJoin(o.routes.flatMap((r, i) => (s.cars[i] ? [`${s.cars[i]} by ${way(r)}`] : [])));
    /** The best any single car could do by switching, for the proof of stability. */
    const bestSwitch = (o: Outcome, s: Split) => {
      let best: { t: number; to: Route } | null = null;
      o.routes.forEach((from, i) => {
        if (!s.cars[i]) return;
        o.routes.forEach((to, j) => {
          if (i === j) return;
          const t = switchTime(town, s.load, from, to);
          if (!best || t < best.t) best = { t, to };
        });
      });
      return best as { t: number; to: Route } | null;
    };
    const settledText = (o: Outcome): string[] => {
      const s = o.stable[0];
      const b = bestSwitch(o, s);
      return [
        `${o.stable.length > 1 ? 'One stable split' : 'The stable split'}: ${splitText(o, s)}. Each trip takes ${o.time} minutes.${o.stable.length > 1 ? ' Other stable splits give the same time.' : ''}`,
        b ? `Nobody gains by switching alone: the best switch would take ${b.t} minutes.` : 'There is no other route to switch to.',
      ];
    };
    const routeRows = (o: Outcome | undefined, r: Route): [string, string] => {
      if (!o) return ['–', '–'];
      const i = o.routes.findIndex((x) => x.join() === r.join());
      if (i < 0) return ['–', 'closed'];
      const s = o.stable[0];
      if (s.cars[i]) return [String(s.cars[i]), String(tripTime(town, s.load, r))];
      const from = o.routes[s.cars.findIndex((c) => c > 0)];
      return ['0', `${switchTime(town, s.load, from, r)} for one that switches`];
    };
    const allRoutes = routesOf(town);
    const [head1, head2] = opens ? ['Before', 'With the new one'] : ['Before', 'After closing'];
    const beforeAfter: Explanation['table'] = {
      caption: after ? 'Where the traffic settles, before and after' : 'Where the traffic settles',
      headers: ['Route', ...(after ? [`${head1}: ${theme.many}`, `${head1}: minutes`, `${head2}: ${theme.many}`, `${head2}: minutes`] : [`Number of ${theme.many}`, 'Minutes'])],
      rows: allRoutes.map((r) => [way(r), ...routeRows(before, r).map((x) => (opens && x === 'closed' ? 'not open' : x)), ...(after ? routeRows(after, r) : [])]),
    };
    const RULE = `Find the split where the routes in use take equally long and no single ${theme.one} can do better by switching.`;
    const PARADOX = `The new ${theme.road} is tempting for each ${theme.one} on its own, but the traffic it draws slows the ${theme.roads} that everyone shares. This is Braess’s paradox.`;
    const title = variant(
      w,
      ['The selfish traffic jam', 'Where does the traffic settle?', 'One road more, one road less', 'Everyone takes the quickest way'].map((t) =>
        theme.road === 'road' ? t : t.replace('One road more, one road less', `One ${theme.road} more, one ${theme.road} less`),
      ),
    );
    const skills: Skill[] = ['numerical reasoning', difficulty >= 3 ? 'hypothesis testing' : 'deduction', 'abstract reasoning'];
    const hidden: TrafficHidden = { theme: theme.id, question, cars: n };
    const kinds = town.roads.map((r) => (r.per ? 'v' : 'f')).join('');
    const uses = (o: Outcome) => o.stable[0].cars.filter((c) => c > 0).length;
    const common = {
      title,
      display: {
        blocks: [
          { type: 'list' as const, title: 'The traffic', items: facts },
          { type: 'visual' as const, visual: picture(), size: 'lg' as const },
        ],
      },
    };
    const detail = JSON.stringify({ n, layout, r: town.roads, changed: question === 'close' ? -1 : changed });

    /* ---- number questions ---- */
    if (question === 'time' || question === 'split' || question === 'after') {
      const o = after ?? before;
      const s = o.stable[0];
      const cands: { v: number; why: string }[] = [];
      let value: number;
      let prompt: string;
      let answer: string;
      let relation: string;
      let hints: [string, string, string];
      if (question === 'split') {
        const i = rng.int(0, o.routes.length - 1);
        const stop = names[town.roads[o.routes[i][0]].b];
        value = s.cars[i];
        prompt = variant(w, [
          `When the split is stable, how many ${theme.many} go through ${stop}?`,
          `The traffic settles, and nobody can gain by switching alone. How many ${theme.many} pass through ${stop}?`,
          `At the stable split, what is the number of ${theme.many} on the route through ${stop}?`,
        ]);
        answer = `${count(value)}`;
        // moving one car either way shows why the neighbours are wrong
        const shift = (d: 1 | -1) => {
          const j = o.routes.findIndex((_, k) => k !== i && s.cars[k] > (d === 1 ? 0 : -1));
          if (j < 0 || s.cars[i] + d < 0) return;
          const cars = s.cars.map((c, k) => (k === i ? c + d : k === j ? c - d : c));
          const l = town.roads.map((_, e) => o.routes.reduce((t, r, k) => t + (r.includes(e) ? cars[k] : 0), 0));
          const [mine, other] = [tripTime(town, l, o.routes[i]), tripTime(town, l, o.routes[j])];
          cands.push({ v: value + d, why: `With ${value + d} through ${stop}, that route takes ${mine} minutes and ${way(o.routes[j])} takes ${other}, so somebody would switch.` });
        };
        cands.push({ v: n - value, why: `That many ${theme.many} do not go through ${stop}.` });
        if (n % o.routes.length === 0) {
          const each = n / o.routes.length;
          const l = town.roads.map((_, e) => o.routes.reduce((t, r) => t + (r.includes(e) ? each : 0), 0));
          cands.push({ v: each, why: `An even split is not stable: the routes would take ${listJoin(o.routes.map((r) => String(tripTime(town, l, r))))} minutes.` });
        }
        shift(1);
        shift(-1);
        cands.push({
          v: n,
          why: `If all ${n} went through ${stop}, that route would take ${tripTime(
            town,
            town.roads.map((_, e) => (o.routes[i].includes(e) ? n : 0)),
            o.routes[i],
          )} minutes, and somebody would leave it.`,
        });
        relation = value * o.routes.length === n ? 'even' : 'uneven';
        hints = [
          'Write the time of each route as a formula, with the number on it as the unknown.',
          'At the stable split the routes in use take equally long, or so nearly that one more traveller would tip the balance.',
          `The numbers on all the routes add up to ${n}. Start from a guess, and move one at a time from the slow route to the quick one.`,
        ];
      } else {
        value = o.time!;
        prompt =
          question === 'time'
            ? variant(w, [
                `When the split is stable, how many minutes does each trip take?`,
                `The traffic settles, and nobody can gain by switching alone. How long is each trip then, in minutes?`,
                `How many minutes does every ${theme.one} need at the stable split?`,
              ])
            : opens
              ? variant(w, [
                  `The dashed ${theme.road} ${road(changed)} opens. When the split is stable again, how many minutes does each trip take?`,
                  `A new ${theme.road}, ${road(changed)}, opens, and everybody chooses afresh. Once nobody can gain by switching alone, how long is each trip, in minutes?`,
                  `With the new ${theme.road} ${road(changed)} open, how many minutes does every ${theme.one} need at the stable split?`,
                ])
              : variant(w, [
                  `The ${theme.road} ${road(changed)} closes. When the split is stable again, how many minutes does each trip take?`,
                  `${road(changed)} is closed, and everybody chooses afresh. Once nobody can gain by switching alone, how long is each trip, in minutes?`,
                  `Without the ${theme.road} ${road(changed)}, how many minutes does every ${theme.one} need at the stable split?`,
                ]);
        answer = `${value} minutes`;
        if (after && now !== value) cands.push({ v: now, why: `That was the stable time before the ${opens ? 'new' : 'marked'} ${theme.road} ${opens ? 'opened' : 'closed'}.` });
        for (const [i, from] of o.routes.entries())
          if (s.cars[i])
            for (const to of o.routes) {
              const t = switchTime(town, s.load, from, to);
              if (to !== from && t !== value) cands.push({ v: t, why: `That is the time for one ${theme.one} that switches from ${way(from)} to ${way(to)}.` });
            }
        const empty = o.routes.map((r) => ({ r, t: r.reduce((x, e) => x + town.roads[e].fixed + town.roads[e].per, 0) })).sort((a, b) => a.t - b.t)[0];
        cands.push({ v: empty.t, why: `That is ${way(empty.r)} with only one ${theme.one} on it. The others are on the ${theme.roads} too.` });
        const allOn = town.roads.map((_, e) => (empty.r.includes(e) ? n : 0));
        cands.push({ v: tripTime(town, allOn, empty.r), why: `That is the trip if all ${n} take ${way(empty.r)}. Then switching would pay.` });
        if (n % o.routes.length === 0) {
          const each = n / o.routes.length;
          const l = town.roads.map((_, e) => o.routes.reduce((t, r) => t + (r.includes(e) ? each : 0), 0));
          cands.push({ v: Math.max(...o.routes.map((r) => tripTime(town, l, r))), why: `That is the slowest route with an even split, which is not stable here.` });
        }
        relation = after ? (then < now ? 'shorter' : then > now ? 'longer' : 'same') : new Set(s.cars).size === 1 ? 'even' : 'uneven';
        hints = [
          after
            ? `Forget the old split. ${opens ? 'List every route again, with the new one in it' : 'List only the routes that are left'}, and let everybody choose afresh.`
            : 'Write the time of each route as a formula, with the number on it as the unknown.',
          `At the stable split the routes in use take equally long, or so nearly that one more traveller would tip the balance.`,
          `Start from a guess, and move one ${theme.one} at a time to a quicker route. A ${theme.road} shared by two routes carries the traffic of both.`,
        ];
      }
      const wrong: ChoiceSpec[] = [];
      for (const c of cands) if (c.v !== value && c.v >= 0 && !wrong.some((x) => x.key === String(c.v)) && wrong.length < 3) wrong.push({ key: String(c.v), text: String(c.v), reason: c.why });
      if (wrong.length < 3) reject('too few wrong numbers with a reason');
      const built = buildChoices({ key: String(value), text: String(value) }, wrong, rng);
      return {
        ...common,
        prompt,
        interaction: { type: 'number', placeholder: question === 'split' ? `Number of ${theme.many}` : 'Minutes', fallback: built.choices },
        answer: { type: 'number', value, fallbackCorrect: built.correctId },
        hints,
        explanation: {
          answer,
          answerVisual: picture(s.load),
          rule: RULE,
          steps: [
            ...(after ? [`Before ${opens ? 'it opens' : 'it closes'}, each trip takes ${now} minutes.`] : []),
            ...settledText(o),
            ...(after && opens && then > now ? [PARADOX] : []),
            ...(after && !opens && then < now ? [`Closing it helps everyone: it was drawing traffic onto ${theme.roads} that the other routes need.`] : []),
          ],
          table: beforeAfter,
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 2, steps: allRoutes.length + (after ? 2 : 0), choices: 4 },
        fingerprint: {
          structure: `traffic|${question}${question === 'after' ? (opens ? '-open' : '-close') : ''}|${layout}|${relation}|${uses(o)}`,
          features: [`theme:${theme.id}`, `kinds:${kinds}`],
          detail,
        },
        hidden,
      };
    }

    /* ---- does the new road help? ---- */
    if (question === 'effect') {
      const say = {
        shorter: 'It helps: every trip gets shorter',
        longer: 'It hurts: every trip gets longer',
        same: 'It changes nothing: every trip takes as long as before',
        mixed: 'Some trips get shorter and others get longer',
      };
      const kind = then < now ? 'shorter' : then > now ? 'longer' : 'same';
      const change = then === now ? `The stable time is ${now} minutes, with or without it.` : `The stable time goes from ${now} to ${then} minutes.`;
      const why = {
        shorter: `${change} No trip gets shorter.`,
        longer: `${change} No trip gets longer.`,
        same: change,
        mixed: `At each stable split every ${theme.one} needs the same time, so they all gain or lose together. ${change}`,
      };
      const built = buildChoices(
        { key: kind, text: say[kind] },
        (['shorter', 'longer', 'same', 'mixed'] as const).filter((k) => k !== kind).map((k) => ({ key: k, text: say[k], reason: why[k] })),
        rng,
      );
      const used = after!.stable[0].load[changed] > 0;
      return {
        ...common,
        prompt: variant(w, [
          `The dashed ${theme.road} ${road(changed)} opens, and the traffic settles again. What does it do to the trips?`,
          `Compare the stable split without the new ${theme.road} ${road(changed)} and with it. What changes?`,
          `A new ${theme.road}, ${road(changed)}, is built. Once nobody can gain by switching alone, are the trips better or worse than before?`,
        ]),
        interaction: { type: 'choice', choices: built.choices, columns: 1 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          `Work out two stable splits: one without the new ${theme.road}, and one with it.`,
          `A ${theme.road} can be the best choice for each ${theme.one} and still be bad for all of them together. It can also be useful, or useless.`,
          `Check the new ${theme.road} against the old split first. If one ${theme.one} would gain by using it, more will follow, and the ${theme.roads} it leads to fill up.`,
        ],
        explanation: {
          answer: `${built.correctLabel}: ${say[kind]}`,
          answerVisual: picture(after!.stable[0].load),
          rule: RULE,
          steps: [
            ...settledText(before).map((x) => `Without the new ${theme.road}. ${x}`),
            ...settledText(after!).map((x) => `With it. ${x}`),
            kind === 'longer'
              ? PARADOX
              : kind === 'same'
                ? used
                  ? 'Some use it, but the routes in use end up exactly as slow as before.'
                  : 'Nobody uses it, because it does not make any route quicker.'
                : `It takes traffic off the busy ${theme.roads}, so every trip gets shorter.`,
          ],
          table: beforeAfter,
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 3, steps: allRoutes.length + 3, choices: 4 },
        fingerprint: { structure: `traffic|effect|${layout}|${kind}|${used ? 'used' : 'unused'}|${uses(after!)}`, features: [`theme:${theme.id}`, `kinds:${kinds}`], detail },
        hidden,
      };
    }

    /* ---- which road should close? ---- */
    const right = changed;
    const without = town.roads.map((_, e) => outcome(town, e));
    const timeText = (o: Outcome) => (o.time !== null ? `${o.time}` : `up to ${Math.max(...o.spread.map((s) => s.max))}`);
    const reason = (e: number) => {
      const o = without[e];
      if (!o.routes.length) return `Without ${road(e)}, nobody can reach ${theme.end} at all.`;
      const longest = Math.max(...o.spread.map((s) => s.max));
      return `Without ${road(e)}, trips take ${timeText(o)} minutes when the split is stable, ${longest === now ? `no less than the ${now} now` : `and now they take ${now}`}.`;
    };
    const NONE = 'None of them: no closure makes every trip shorter';
    const linkStart = plan.base.length;
    // the links between routes are always on offer, so that being on the list tells nothing
    const others = [...rng.shuffle(town.roads.map((_, e) => e).filter((e) => e >= linkStart && e !== right)), ...rng.shuffle(town.roads.map((_, e) => e).filter((e) => e < linkStart && e !== right))];
    const listed = others.slice(0, right >= 0 ? 3 : 4);
    const gain = right >= 0 ? without[right] : null;
    const saves = gain ? now - Math.max(...gain.spread.map((s) => s.max)) : 0;
    const wrong: ChoiceSpec[] = listed.map((e) => ({ key: `r${e}`, text: road(e), reason: reason(e) }));
    if (gain) wrong.push({ key: 'none', text: NONE, reason: `Closing ${road(right)} does: trips go from ${now} to ${timeText(gain)} minutes.` });
    const built = buildChoices(right >= 0 ? { key: `r${right}`, text: road(right) } : { key: 'none', text: NONE }, wrong, rng);
    return {
      ...common,
      prompt: variant(w, [
        `One ${theme.road} may be closed for good. Which one makes every trip shorter, once the traffic has settled again?`,
        `Which ${theme.road}, if closed, leaves every ${theme.one} with a shorter trip at the new stable split?`,
        `The town wants shorter trips for everyone, and can close just one ${theme.road}. Which one?`
          .replace('The town wants', theme.id === 'cars' ? 'The town wants' : 'The planners want')
          .replace('and can', theme.id === 'cars' ? 'and can' : 'and they can'),
      ]),
      interaction: { type: 'choice', choices: built.choices, columns: 1 },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        `First find where the traffic settles with every ${theme.road} open. That is the time to beat.`,
        `A ${theme.road} that nobody uses cannot make a difference. Look for one that tempts traffic onto ${theme.roads} that other routes need.`,
        `Test a closure by splitting the ${n} ${theme.many} over the routes that are left. It may turn out that no closure helps.`,
      ],
      explanation: {
        answer: `${built.correctLabel}: ${right >= 0 ? road(right) : NONE}`,
        answerVisual: gain ? picture(gain.stable[0].load, right) : picture(before.stable[0].load),
        rule: `${RULE} Then do the same without each ${theme.road} in turn.`,
        steps: [
          ...settledText(before).map((x) => `With everything open. ${x}`),
          ...(gain && gain.time !== null ? settledText(gain).map((x) => `Without ${road(right)}. ${x}`) : []),
          gain
            ? `Every trip gets at least ${saves} minute${saves === 1 ? '' : 's'} shorter. ${road(right)} was drawing traffic onto ${theme.roads} that the other routes need. This is Braess’s paradox seen from the other side.`
            : `Whichever ${theme.road} closes, the stable trips are at least as long as now, so nothing should be closed.`,
        ],
        table: {
          caption: `Stable trip times without each ${theme.road} (${now} minutes with all of them)`,
          headers: [`Closed ${theme.road}`, 'Minutes', 'Every trip shorter?'],
          rows: town.roads.map((_, e) => [road(e), without[e].routes.length ? timeText(without[e]) : 'no route left', e === right ? 'yes' : 'no']),
        },
        alternatives: built.alternatives,
        skills,
      },
      metrics: { rules: 3, steps: town.roads.length + 2, choices: 5 },
      fingerprint: {
        structure: `traffic|close|${layout}|${right < 0 ? 'none' : right < linkStart ? 'main' : 'link'}|${town.roads.length - linkStart}|${uses(before)}`,
        features: [`theme:${theme.id}`, `kinds:${kinds}`],
        detail,
      },
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as TrafficHidden;
    const b = p.display.blocks.find((x) => x.type === 'visual');
    if (!b || b.type !== 'visual' || b.visual.kind !== 'roads') return ['no roads'];
    const v = b.visual;
    const none = () => false;
    const changed = (_: string, state?: string) => state !== undefined;
    const isNew = v.roads.some((r) => r.state === 'new');
    const before = restingTimes(v, h.cars, isNew ? changed : none);
    const now = oneTime(before);
    if (now === null) return ['the trips do not all take equally long'];
    if (h.question === 'close') {
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
      const helps = v.roads
        .map((r) => `${v.nodes[r.a].label} → ${v.nodes[r.b].label}`)
        .filter((name) => {
          const s = restingTimes(v, h.cars, (x) => x === name);
          const better = s.map((x) => Math.max(...x.times) < now);
          if (new Set(better).size > 1) throw new Error('a closure helps in one stable split and not in another');
          return better[0] === true;
        });
      const correct = p.answer.correct;
      const text = p.interaction.choices.find((c) => c.id === correct)!.text!;
      if (helps.length > 1) return ['two closures help'];
      return (helps[0] ?? 'None') === (text.startsWith('None') ? 'None' : text) ? [] : [`closing ${helps[0] ?? 'nothing'} helps, not ${text}`];
    }
    const after = h.question === 'after' || h.question === 'effect' ? restingTimes(v, h.cars, isNew ? none : changed) : before;
    const then = oneTime(after);
    if (then === null) return ['the later trips do not all take equally long'];
    if (h.question === 'effect') {
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
      const correct = p.answer.correct;
      const text = p.interaction.choices.find((c) => c.id === correct)!.text!;
      return text.startsWith(then < now ? 'It helps' : then > now ? 'It hurts' : 'It changes nothing') ? [] : [`${now} becomes ${then}, but the answer is “${text}”`];
    }
    if (p.answer.type !== 'number') return ['wrong answer type'];
    if (h.question === 'split') {
      const stop = /through (\w)\b/.exec(p.prompt)?.[1];
      const counts = new Set(after.map((s) => s.through(stop!)));
      return counts.size === 1 && counts.has(p.answer.value) ? [] : [`${[...counts].join(' or ')} go through ${stop}`];
    }
    return then === p.answer.value ? [] : [`the stable time is ${then}`];
  },
};
