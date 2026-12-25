/** "Show me" for gears and belts: the turning spreads from gear A, one link at a time. */
import type { Link, Mechanism } from '../../engine/curios/gears';
import { dirWord, reverses, speedText, spin } from '../../engine/curios/gears';
import type { GearsVisual, Puzzle } from '../../engine/types';
import { capitalize, listJoin } from '../../engine/util';
import { GearsView } from '../render/GearsView';
import type { Show, ShowFrame } from './types';

interface Hidden {
  question: 'direction' | 'speed' | 'fastest' | 'jam';
  m: Mechanism;
  rpm: number;
  target: number;
}
interface Hop {
  from: number;
  to: number;
  /** Number of the link. */
  link: number;
}
interface Scene {
  known: number[];
  lit: number[];
  links: number[];
  jam: boolean;
}

/** Links in the order in which the turning spreads, as in the explanation. */
function spread(links: readonly Link[]): Hop[] {
  const out: Hop[] = [];
  const queue = [0];
  for (let h = 0; h < queue.length; h++)
    links.forEach((l, link) => {
      if (l.a !== queue[h] && l.b !== queue[h]) return;
      const to = l.a === queue[h] ? l.b : l.a;
      if (queue.includes(to)) return;
      queue.push(to);
      out.push({ from: queue[h], to, link });
    });
  return out;
}
const HOW: Record<Link['kind'], string> = {
  mesh: 'They mesh, so the direction is reversed',
  crossed: 'The belt is crossed, so the direction is reversed',
  open: 'The belt is open, so the direction stays the same',
  axle: 'They share an axle, so they turn together',
};

export function gearsShow(p: Puzzle): Show | null {
  const { question, m, rpm, target } = p.hidden as unknown as Hidden;
  const block = p.display.blocks[0];
  if (block.type !== 'visual' || block.visual.kind !== 'gears') return null;
  const visual = block.visual;
  const steps = p.explanation.steps;
  const name = (g: number) => m.gears[g].name;
  const closing = m.links.length - 1;
  const jams = !!spin(m, rpm).jam;
  // for a loop that jams, the speeds that the open chain would give
  const used = jams ? m.links.slice(0, -1) : m.links;
  const speed = spin({ ...m, links: used }, rpm).speed;
  if (speed.some((v) => !v)) return null;
  const withSpeed = question === 'speed' || question === 'fastest';

  const frames: ShowFrame[] = [];
  const scenes: Scene[] = [];
  // gear A turns a set amount in each picture, less if that would make another gear race
  const most = Math.max(...speed.map((v) => Math.abs(v!.n / v!.d))) / rpm;
  const turn = Math.min(75, 150 / most);
  let angles = m.gears.map(() => 0);
  const add = (caption: string, step: number, sc: Scene) => {
    if (frames.length && !sc.jam) angles = angles.map((a, g) => (sc.known.includes(g) ? a + (turn * (speed[g]!.n / speed[g]!.d)) / rpm : a));
    frames.push({ caption, step, state: angles });
    scenes.push(sc);
  };
  const known = [0];
  add(`Gear A turns clockwise${withSpeed ? ` at ${rpm} turns a minute` : ''}. Follow the links from there.`, 0, { known: [0], lit: [0], links: [], jam: false });

  let hops = spread(used);
  if (question === 'direction') {
    // only the way to the gear in question
    const way: Hop[] = [];
    for (let g = target; g !== 0; ) {
      const hop = hops.find((x) => x.to === g)!;
      way.unshift(hop);
      g = hop.from;
    }
    hops = way;
  }
  if (question === 'jam') {
    const c = m.links[closing];
    const loop = [...m.links.slice(Math.min(c.a, c.b), Math.max(c.a, c.b)).map((_, k) => Math.min(c.a, c.b) + k), closing];
    const ring = [...new Set(loop.flatMap((k) => [m.links[k].a, m.links[k].b]))];
    add(steps[0], 0, { known: [0], lit: ring, links: loop, jam: false });
    add(
      `${loop
        .map((k) => (reverses(m.links[k].kind) ? 'reversed' : 'same'))
        .join(', ')
        .replace(/^./, (x) => x.toUpperCase())}. ${steps[1]}`,
      1,
      { known: [0], lit: ring, links: loop, jam: false },
    );
  }
  hops.forEach((hop, k) => {
    known.push(hop.to);
    const l = m.links[hop.link];
    const v = speed[hop.to]!;
    const own = `${name(hop.from)} to ${name(hop.to)}. ${HOW[l.kind]}: ${name(hop.to)} turns ${dirWord(v)}.`;
    const step = withSpeed ? k : question === 'jam' ? (jams ? 1 : 2 + k) : 0;
    add(
      withSpeed && l.kind !== 'axle'
        ? `${name(hop.from)} to ${name(hop.to)}. ${HOW[l.kind]}, and the speed is × ${m.gears[hop.from].teeth}/${m.gears[hop.to].teeth}: ${name(hop.to)} turns ${dirWord(v)}, ${speedText(v)} turns a minute.`
        : withSpeed
          ? `${name(hop.from)} to ${name(hop.to)}. ${HOW.axle}: ${name(hop.to)} makes ${speedText(v)} turns a minute too.`
          : own,
      step,
      { known: [...known], lit: [hop.from, hop.to], links: [hop.link], jam: false },
    );
  });
  const all = m.gears.map((_, g) => g);
  const lastStep = steps.length - 1;
  if (jams) {
    const c = m.links[closing];
    const [a, b] = [c.a, c.b];
    const wants = reverses(c.kind) ? !(speed[a]!.n > 0) : speed[a]!.n > 0;
    add(
      `The last link closes the loop: ${name(a)} would make ${name(b)} turn ${wants ? 'clockwise' : 'anticlockwise'}, but ${name(b)} already turns ${dirWord(speed[b]!)}. It cannot do both, so nothing can move. It jams.`,
      1,
      { known: all, lit: [a, b], links: [closing], jam: true },
    );
  } else if (question === 'jam')
    add(`The loop agrees all the way round, so everything turns. Gear ${name(target)} turns ${dirWord(speed[target]!)}.`, lastStep, { known: all, lit: [target], links: [], jam: false });
  else if (question === 'direction') add(`${steps[1]} Gear ${name(target)} turns ${dirWord(speed[target]!)}.`, 1, { known: all, lit: [target], links: [], jam: false });
  else {
    const size = (g: number) => Math.abs(speed[g]!.n / speed[g]!.d);
    const best = question === 'speed' ? target : all.reduce((x, g) => (size(g) > size(x) ? g : x), 0);
    add(
      question === 'speed'
        ? `So gear ${name(target)} makes ${speedText(speed[target]!)} turns a minute.`
        : `${capitalize(listJoin(all.map((g) => `${name(g)} ${speedText(speed[g]!)}`)))}: gear ${name(best)} is the fastest.`,
      lastStep,
      { known: all, lit: [best], links: [], jam: false },
    );
  }

  return {
    frames,
    draw: ({ i, t, state }) => {
      const sc = scenes[i];
      const v: GearsVisual = {
        ...visual,
        turns: m.gears.map((_, g) => (sc.jam && t >= 0.5 ? 'jam' : sc.known.includes(g) ? (speed[g]!.n > 0 ? 'cw' : 'acw') : null)),
        speeds: withSpeed ? speed.map((x, g) => (sc.known.includes(g) ? speedText(x!) : null)) : undefined,
      };
      // a jammed train only shakes
      const shake = sc.jam ? 5 * Math.sin(6 * Math.PI * t) * (1 - t) : 0;
      return <GearsView v={v} play={{ angles: state.map((a) => a + shake), gears: sc.lit, links: sc.links }} />;
    },
  };
}
