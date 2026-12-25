/** "Show me" for selfish traffic: the flow on each road, from everybody's first idea to the stable split. */
import type { Outcome, Road, Route, Town } from '../../engine/games/traffic';
import { loadOf, outcome, routesOf, switchTime, tripTime } from '../../engine/games/traffic';
import type { Puzzle, RoadsVisual } from '../../engine/types';
import { R, RoadsView } from '../render/RoadsView';
import type { Show, ShowFrame } from './types';

interface Hidden {
  theme: string;
  question: 'time' | 'split' | 'after' | 'effect' | 'close';
  cars: number;
}
/** Reads "20 min", "3 per car" or "5 + 3 per car". */
function readRoad(r: RoadsVisual['roads'][number]): Road | null {
  const fixed = /^(\d+) min$/.exec(r.label);
  if (fixed) return { a: r.a, b: r.b, fixed: Number(fixed[1]), per: 0 };
  const m = /^(?:(\d+) \+ )?(\d+) per \w+$/.exec(r.label);
  return m ? { a: r.a, b: r.b, fixed: Number(m[1] ?? 0), per: Number(m[2]) } : null;
}

export function trafficShow(p: Puzzle): Show | null {
  const h = p.hidden as unknown as Hidden;
  const block = p.display.blocks.find((b) => b.type === 'visual');
  if (block?.type !== 'visual' || block.visual.kind !== 'roads') return null;
  const v = block.visual;
  const roads = v.roads.map(readRoad);
  if (roads.some((r) => !r)) return null;
  const town: Town = { n: h.cars, end: v.nodes.length - 1, roads: roads as Road[] };
  const steps = p.explanation.steps;
  const label = (i: number) => v.nodes[i].label;
  const roadName = (e: number) => `${label(town.roads[e].a)} → ${label(town.roads[e].b)}`;
  const way = (r: Route) => [label(0), ...r.map((e) => label(town.roads[e].b))].join(' → ');
  const one = v.roads.map((r) => / per (\w+)$/.exec(r.label)?.[1]).find(Boolean) ?? 'car';
  const count = (k: number) => `${k} ${k === 1 ? one : h.theme}`;

  const correct = p.answer.type === 'choice' && p.interaction.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)?.text : undefined;
  const drawn = v.roads.findIndex((r) => r.state);
  const opens = drawn >= 0 && v.roads[drawn].state === 'new';
  // the road that opens or closes; for "which should close?" it is the answer, if there is one
  const changed = h.question === 'close' ? town.roads.findIndex((_, e) => roadName(e) === correct) : drawn;

  interface Scene {
    closed: number;
    tag: 'new' | 'closed' | null;
    /** Roads lit up. */
    lit: number[];
  }
  const scenes: Scene[] = [];
  const frames: ShowFrame[] = [];
  const add = (caption: string, step: number, load: number[], sc: Partial<Scene> = {}) => {
    frames.push({ caption, step, state: load });
    scenes.push({ closed: -1, tag: null, lit: [], ...sc });
  };
  const none = town.roads.map(() => 0);
  const minutesOf = (o: Outcome) => o.time ?? Math.max(...o.spread.map((x) => x.max));

  const early = opens ? changed : -1;
  const before = outcome(town, early);
  if (!before.stable.length) return null;
  const s0 = before.stable[0];
  const only = h.question === 'time' || h.question === 'split';
  const base: Partial<Scene> = opens ? { closed: changed, tag: 'new' } : {};
  add(`${count(town.n)} set out from ${label(0)}, and each picks the quickest way to ${label(town.end)}.`, 0, none, base);
  // everybody's first idea: the way that is quickest while the roads are empty
  const routes = routesOf(town, early);
  const alone = routes.map((r) => r.reduce((x, e) => x + town.roads[e].fixed + town.roads[e].per, 0));
  const rush = alone.indexOf(Math.min(...alone));
  const allIn = routes.map((_, i) => (i === rush ? town.n : 0));
  const rushLoad = loadOf(town, routes, allIn);
  if (only && routes.length > 1 && s0.cars[rush] < town.n) {
    const now = tripTime(town, rushLoad, routes[rush]);
    const best = Math.min(...routes.filter((_, i) => i !== rush).map((r) => switchTime(town, rushLoad, routes[rush], r)));
    add(`If all of them took ${way(routes[rush])}, each trip would take ${now} minutes. One that switched would need only ${best}, so the crowd spreads out.`, 0, rushLoad, {
      ...base,
      lit: routes[rush],
    });
  }
  /** Shows where the traffic settles, with the steps that say so. */
  const settled = (o: Outcome, at: number, sc: Partial<Scene>) => {
    add(steps[at], at, o.stable[0].load, sc);
    if (at + 1 < steps.length) add(steps[at + 1], at + 1, o.stable[0].load, sc);
  };
  if (h.question === 'after') add(`${steps[0]} The ${h.theme} are split like this.`, 0, s0.load, base);
  else settled(before, 0, base);

  let end: { load: number[]; sc: Partial<Scene> } = { load: s0.load, sc: base };
  if (changed >= 0) {
    const after = outcome(town, opens ? -1 : changed);
    const sc: Partial<Scene> = opens ? { tag: 'new', lit: [changed] } : { closed: changed, tag: 'closed', lit: [changed] };
    const at = h.question === 'after' ? 1 : 2;
    if (opens) {
      const from = after.routes.find((r) => !r.includes(changed) && r.every((e) => s0.load[e] > 0)) ?? after.routes[0];
      const now = tripTime(town, s0.load, from);
      const quick = after.routes.filter((r) => r.includes(changed)).sort((a, b) => switchTime(town, s0.load, from, a) - switchTime(town, s0.load, from, b))[0];
      const t = switchTime(town, s0.load, from, quick);
      add(`${roadName(changed)} opens. The first ${one} to try ${way(quick)} would need ${t} minutes instead of ${now}${t < now ? ', so others follow.' : ', so it is no use yet.'}`, at - 1, s0.load, {
        ...sc,
        lit: quick,
      });
    } else {
      const lost = s0.load[changed];
      const load = after.stable.length ? s0.load.map((x, e) => (e === changed ? 0 : x)) : none;
      add(`${roadName(changed)} closes. ${lost === 0 ? `Nobody was using it.` : `The ${count(lost)} that used it ${lost === 1 ? 'has' : 'have'} to find another way.`}`, at - 1, load, sc);
    }
    if (after.stable.length) {
      if (steps.length > at + 1) settled(after, at, { ...sc, lit: [] });
      else add(`The traffic settles again. Trips now take ${after.time === null ? 'at most ' : ''}${minutesOf(after)} minutes.`, steps.length - 1, after.stable[0].load, { ...sc, lit: [] });
      end = { load: after.stable[0].load, sc: { ...sc, lit: [] } };
    }
  }
  const stop = h.question === 'split' ? /through (\w)\b/.exec(p.prompt)?.[1] : undefined;
  const lit = stop ? town.roads.flatMap((r, e) => (label(r.a) === stop || label(r.b) === stop ? [e] : [])) : [];
  const more = steps.slice(h.question === 'after' ? 3 : changed >= 0 && steps.length > 4 ? 4 : 2).join(' ');
  const answer =
    h.question === 'split'
      ? `So ${count(Number((p.answer as { value: number }).value))} ${(p.answer as { value: number }).value === 1 ? 'goes' : 'go'} through ${stop}.`
      : h.question === 'time' || h.question === 'after'
        ? `Each trip takes ${(p.answer as { value: number }).value} minutes.`
        : `The answer is ${p.explanation.answer.replace(/^([A-Z]): /, 'option $1: ')}.`;
  add(`${more ? `${more} ` : ''}${answer}`, steps.length - 1, end.load, { ...end.sc, lit });

  return {
    frames,
    draw: ({ i, t, state }) => {
      const sc = scenes[i];
      const load = state.map((x) => Math.round(x));
      const picture: RoadsVisual = {
        ...v,
        roads: v.roads.map(({ a, b, label: text }, e) => ({
          a,
          b,
          label: text,
          ...(e === changed && sc.tag ? { state: sc.tag } : {}),
          ...(i > 0 && e !== sc.closed ? { load: count(load[e]) } : {}),
        })),
      };
      return (
        <div className="sm-roads">
          <RoadsView
            v={picture}
            size="lg"
            traffic={town.roads.map((r, e) => {
              if (e === sc.closed) return null;
              const [p0, q0] = [v.nodes[r.a], v.nodes[r.b]];
              const len = Math.hypot(q0.x - p0.x, q0.y - p0.y);
              const [ux, uy] = [(q0.x - p0.x) / len, (q0.y - p0.y) / len];
              const [from, to] = [R + 5, len - R - 14];
              return (
                <g key={e} data-road={e} data-load={load[e]}>
                  {state[e] > 0.05 && (
                    <line
                      x1={p0.x + ux * R}
                      y1={p0.y + uy * R}
                      x2={p0.x + ux * (len - R - 10)}
                      y2={p0.y + uy * (len - R - 10)}
                      className="sm-flow"
                      style={{ strokeWidth: +(3 + (11 * state[e]) / town.n).toFixed(2) }}
                    />
                  )}
                  {sc.lit.includes(e) && <line x1={p0.x + ux * R} y1={p0.y + uy * R} x2={p0.x + ux * (len - R - 10)} y2={p0.y + uy * (len - R - 10)} className="sm-way" />}
                  {Array.from({ length: load[e] }, (_, k) => {
                    // dots drive on while the picture changes
                    const at = from + (((k + t) % load[e]) / load[e]) * (to - from) + (to - from) / (2 * load[e]);
                    return <circle key={k} cx={+(p0.x + ux * at).toFixed(1)} cy={+(p0.y + uy * at).toFixed(1)} r={3.1} className="sm-car" />;
                  })}
                </g>
              );
            })}
          />
        </div>
      );
    },
  };
}
