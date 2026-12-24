/**
 * E11 — scene memory: study a shelf of jars, a departure board, a desk of
 * documents or a route map, then answer from memory. Four question shapes:
 *  - nth: what was the third (second, fourth) item from the left / top / along a line;
 *  - count: how many items had an attribute;
 *  - moved: one item now sits somewhere else — which one;
 *  - swap: two items have swapped places (platforms, names) — which two.
 * Answers are recomputed from the scenes themselves in verify().
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { ObsDeparture, ObsDoc, ObsJar, ObsLine, ObsSceneVisual, ObsStop, Puzzle } from '../../types';
import type { Rng } from '../../rng';
import { DOC_NAMES, describeObsScene } from '../../observation/scenes';
import { capitalize, ORDINAL_WORDS, range, reject } from '../../util';
import { variant, wording } from '../../wording';

type Scene = ObsSceneVisual['scene'];
type Shape = 'nth' | 'count' | 'moved' | 'swap';

const JAR_LABELS = ['Jam', 'Honey', 'Rice', 'Sugar', 'Salt', 'Tea', 'Coffee', 'Flour', 'Oats', 'Lentils', 'Pickles', 'Olives', 'Buttons', 'Marbles', 'Nails', 'Beans'];
const DESTINATIONS = ['Harbour', 'Northgate', 'Elm Park', 'Riverside', 'Castle Hill', 'Old Town', 'Airport', 'Seaview', 'Market Square', 'Westfield', 'Lakeside', 'Kingsbridge'];
const STOP_NAMES = ['Alder', 'Birch', 'Cedar', 'Dunmore', 'Elmwood', 'Fernbank', 'Glenrow', 'Hollins', 'Ivybridge', 'Juniper', 'Kestrel', 'Linden'];
const LINE_DEFS: { name: string; dash: ObsLine['dash'] }[] = [
  { name: 'North', dash: 'solid' },
  { name: 'River', dash: 'dashed' },
  { name: 'Hill', dash: 'dotted' },
];
const DOC_KINDS: ObsDoc['kind'][] = ['letter', 'ticket', 'receipt', 'photo', 'postcard', 'map'];
const STATUSES: ObsDeparture['status'][] = ['On time', 'Delayed', 'Boarding', 'Cancelled'];

const SIZE: Record<Scene, number[]> = { shelf: [4, 5, 6, 7], board: [4, 5, 6, 7], desk: [4, 5, 5, 6], map: [5, 6, 7, 8] };
/** 1 → first, 2 → second … */
const ord = (k: number) => ORDINAL_WORDS[k - 1] ?? `${k}th`;

/* ---------------- building scenes ---------------- */

function shelf(rng: Rng, n: number): ObsSceneVisual {
  const labels = rng.sample(JAR_LABELS, n);
  const slots: (ObsJar | null)[] = Array(n + 2).fill(null);
  rng
    .sample(range(n + 2), n)
    .sort((a, b) => a - b)
    .forEach((s, i) => (slots[s] = { label: labels[i], lid: rng.pick(['cork', 'metal']), fill: rng.int(0, 3), band: rng.pick(['plain', 'striped', 'dotted']) }));
  return { kind: 'obs', scene: 'shelf', slots };
}
function board(rng: Rng, n: number): ObsSceneVisual {
  const tos = rng.sample(DESTINATIONS, n);
  let minute = rng.int(6, 9) * 60 + rng.pick([0, 5, 10, 15]);
  const rows = tos.map((to) => {
    minute += rng.pick([5, 10, 15, 20]);
    const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
    return { time, to, platform: rng.int(1, 6), status: rng.pick(STATUSES) } satisfies ObsDeparture;
  });
  return { kind: 'obs', scene: 'board', rows };
}
function desk(rng: Rng, n: number): ObsSceneVisual {
  const kinds = rng.sample(DOC_KINDS, n);
  const slots: (ObsDoc | null)[] = Array(n + 2).fill(null);
  rng
    .sample(range(n + 2), n)
    .sort((a, b) => a - b)
    .forEach((s, i) => (slots[s] = { kind: kinds[i], stamp: rng.chance(0.45), clip: rng.chance(0.4) }));
  return { kind: 'obs', scene: 'desk', slots };
}
function map(rng: Rng, n: number, difficulty: number): ObsSceneVisual {
  const names = rng.sample(STOP_NAMES, n);
  const nLines = difficulty >= 3 ? 3 : 2;
  // several layouts are tried: a line must not run close past a stop it does not serve
  for (let attempt = 0; attempt < 25; attempt++) {
    // stops on a jittered 4×3 lattice, well apart
    const cells = rng.sample(range(12), n);
    const stops: ObsStop[] = cells.map((c, i) => ({ name: names[i], x: 14 + (c % 4) * 24 + rng.int(-3, 3), y: 14 + Math.floor(c / 4) * 30 + rng.int(-3, 3) }));
    const lines: ObsLine[] = LINE_DEFS.slice(0, nLines).map((d) => ({ ...d, stops: rng.sample(range(n), rng.int(3, Math.min(5, n))) }));
    // every stop served by at least one line
    const served = new Set(lines.flatMap((l) => l.stops));
    for (const i of range(n)) if (!served.has(i)) lines[i % lines.length].stops.push(i);
    if (mapReadable(stops, lines)) return { kind: 'obs', scene: 'map', stops, lines };
  }
  return reject('a line passes too close to another stop');
}

/** A line must not run close past a stop it does not stop at, or the drawing would mislead. */
function mapReadable(stops: ObsStop[], lines: ObsLine[]): boolean {
  for (const l of lines)
    for (let s = 1; s < l.stops.length; s++) {
      const a = stops[l.stops[s - 1]];
      const b = stops[l.stops[s]];
      for (const [i, c] of stops.entries()) if (i !== l.stops[s - 1] && i !== l.stops[s] && segmentDistance(a, b, c) < 7) return false;
    }
  return true;
}

/** Distance from point c to the segment ab. */
function segmentDistance(a: ObsStop, b: ObsStop, c: ObsStop): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - c.x, a.y + t * dy - c.y);
}

/* ---------------- items and labels ---------------- */

/** The items of a scene in reading order (left to right, top to bottom, or by stop). */
function items(v: ObsSceneVisual): string[] {
  switch (v.scene) {
    case 'shelf':
      return v.slots.filter((j): j is ObsJar => !!j).map((j) => j.label);
    case 'desk':
      return v.slots.filter((d): d is ObsDoc => !!d).map((d) => DOC_NAMES[d.kind]);
    case 'board':
      return v.rows.map((r) => r.to);
    case 'map':
      return v.stops.map((s) => s.name);
  }
}
const itemWord: Record<Scene, [string, string]> = { shelf: ['jar', 'jars'], desk: ['document', 'documents'], board: ['departure', 'departures'], map: ['stop', 'stops'] };
const itemName = (scene: Scene, it: string) => (scene === 'shelf' ? `the ${it} jar` : scene === 'desk' ? `the ${it}` : scene === 'board' ? `the ${it} departure` : it);

/** Where each item is: slot index (shelf, desk), platform (board) or position (map). */
function placeOf(v: ObsSceneVisual): Map<string, string> {
  const out = new Map<string, string>();
  if (v.scene === 'shelf') v.slots.forEach((j, i) => j && out.set(j.label, `space ${i + 1}`));
  if (v.scene === 'desk') v.slots.forEach((d, i) => d && out.set(DOC_NAMES[d.kind], `place ${i + 1}`));
  if (v.scene === 'board') v.rows.forEach((r) => out.set(r.to, `platform ${r.platform}`));
  if (v.scene === 'map') v.stops.forEach((s) => out.set(s.name, `${s.x},${s.y}`));
  return out;
}

/** Count questions: attribute wording and the test. */
function countAsks(v: ObsSceneVisual): { q: string; test: (i: number) => boolean; total: number }[] {
  switch (v.scene) {
    case 'shelf': {
      const jars = v.slots.filter((j): j is ObsJar => !!j);
      const t = (f: (j: ObsJar) => boolean) => (i: number) => f(jars[i]);
      return [
        { q: 'How many jars had a cork lid?', test: t((j) => j.lid === 'cork'), total: jars.length },
        { q: 'How many jars had a metal lid?', test: t((j) => j.lid === 'metal'), total: jars.length },
        { q: 'How many jars were full to the top?', test: t((j) => j.fill === 3), total: jars.length },
        { q: 'How many jars were empty?', test: t((j) => j.fill === 0), total: jars.length },
        { q: 'How many jars had a striped label?', test: t((j) => j.band === 'striped'), total: jars.length },
        { q: 'How many jars had a dotted label?', test: t((j) => j.band === 'dotted'), total: jars.length },
      ];
    }
    case 'desk': {
      const docs = v.slots.filter((d): d is ObsDoc => !!d);
      return [
        { q: 'How many documents were stamped?', test: (i) => docs[i].stamp, total: docs.length },
        { q: 'How many documents had a paper clip?', test: (i) => docs[i].clip, total: docs.length },
      ];
    }
    case 'board':
      return STATUSES.map((st) => ({ q: `How many departures were shown as “${st}”?`, test: (i: number) => v.rows[i].status === st, total: v.rows.length }));
    case 'map':
      return v.lines.map((l) => ({ q: `How many stops does the ${l.dash} ${l.name} line serve?`, test: (i: number) => l.stops.includes(i), total: v.stops.length }));
  }
}

/* ---------------- changes ---------------- */

function moveOne(rng: Rng, v: ObsSceneVisual): { after: ObsSceneVisual; item: string } | null {
  if (v.scene === 'shelf' || v.scene === 'desk') {
    const slots = (v.slots as (ObsJar | ObsDoc | null)[]).slice();
    const full = range(slots.length).filter((i) => slots[i]);
    const empty = range(slots.length).filter((i) => !slots[i]);
    const from = rng.pick(full);
    const to = rng.pick(empty);
    slots[to] = slots[from];
    slots[from] = null;
    const it = v.scene === 'shelf' ? (slots[to] as ObsJar).label : DOC_NAMES[(slots[to] as ObsDoc).kind];
    return { after: { ...v, slots } as ObsSceneVisual, item: it };
  }
  if (v.scene === 'board') {
    const rows = v.rows.map((r) => ({ ...r }));
    const i = rng.int(0, rows.length - 1);
    rows[i].platform = rng.pick(range(6, 1).filter((p) => p !== rows[i].platform));
    return { after: { ...v, rows }, item: rows[i].to };
  }
  const stops = v.stops.map((s) => ({ ...s }));
  const taken = new Set(stops.map((s) => `${Math.round((s.x - 14) / 24)},${Math.round((s.y - 14) / 30)}`));
  const free = range(12).filter((c) => !taken.has(`${c % 4},${Math.floor(c / 4)}`));
  if (!free.length) return null;
  const i = rng.int(0, stops.length - 1);
  const c = rng.pick(free);
  stops[i] = { ...stops[i], x: 14 + (c % 4) * 24, y: 14 + Math.floor(c / 4) * 30 };
  if (!mapReadable(stops, v.lines)) return null;
  return { after: { ...v, stops }, item: stops[i].name };
}

function swapTwo(rng: Rng, v: ObsSceneVisual): { after: ObsSceneVisual; pair: [string, string] } | null {
  if (v.scene === 'shelf' || v.scene === 'desk') {
    const slots = (v.slots as (ObsJar | ObsDoc | null)[]).slice();
    const [a, b] = rng.sample(
      range(slots.length).filter((i) => slots[i]),
      2,
    );
    [slots[a], slots[b]] = [slots[b], slots[a]];
    const name = (x: ObsJar | ObsDoc | null) => ('label' in x! ? (x as ObsJar).label : DOC_NAMES[(x as ObsDoc).kind]);
    return { after: { ...v, slots } as ObsSceneVisual, pair: [name(slots[a]), name(slots[b])] };
  }
  if (v.scene === 'board') {
    const rows = v.rows.map((r) => ({ ...r }));
    const pairs = range(rows.length).flatMap((a) =>
      range(rows.length)
        .filter((b) => b > a && rows[a].platform !== rows[b].platform)
        .map((b) => [a, b]),
    );
    if (!pairs.length) return null;
    const [a, b] = rng.pick(pairs);
    [rows[a].platform, rows[b].platform] = [rows[b].platform, rows[a].platform];
    return { after: { ...v, rows }, pair: [rows[a].to, rows[b].to] };
  }
  const stops = v.stops.map((s) => ({ ...s }));
  const [a, b] = rng.sample(range(stops.length), 2);
  [stops[a].name, stops[b].name] = [stops[b].name, stops[a].name];
  return { after: { ...v, stops }, pair: [stops[a].name, stops[b].name] };
}

/** Items whose place differs between two scenes (for maps, by name). */
export function changedItems(before: ObsSceneVisual, after: ObsSceneVisual): string[] {
  const a = placeOf(before);
  const b = placeOf(after);
  return [...a.keys()].filter((k) => a.get(k) !== b.get(k));
}

/* ---------------- the generator ---------------- */

interface SceneHidden {
  shape: Shape;
  before: ObsSceneVisual;
  after?: ObsSceneVisual;
  /** nth: position (1-based) and, on maps, the line; count: the question. */
  k?: number;
  line?: number;
  q?: string;
  [k: string]: unknown;
}

const pairText = (p: [string, string]) => capitalize([...p].sort().join(' and '));

export const obsScene: GeneratorDef = {
  id: 'observation.scene',
  category: 'observation',
  version: 1,
  family: 'Scene memory',
  description: 'Study a shelf of jars, a departure board, a desk or a route map, then answer from memory: what moved, what swapped, how many, which came third.',
  weight: 1,
  candidates: 6,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const scene = rng.pick<Scene>(['shelf', 'board', 'desk', 'map']);
    const shape = rng.pick<Shape>(['nth', 'count', 'moved', 'swap']);
    const n = SIZE[scene][difficulty - 1];
    const before = scene === 'shelf' ? shelf(rng, n) : scene === 'board' ? board(rng, n) : scene === 'desk' ? desk(rng, n) : map(rng, n, difficulty);
    const list = items(before);
    const [one, many] = itemWord[scene];
    const exposureMs = 3000 + (scene === 'map' ? 1400 : 1100) * n - 250 * (difficulty - 1) * 2;
    const memorize = {
      blocks: [{ type: 'visual' as const, visual: before, size: 'lg' as const }],
      exposureMs,
      instruction: `Memorise the ${scene === 'board' ? 'departure board' : scene === 'map' ? 'route map' : scene === 'shelf' ? 'shelf of jars' : 'desk'}: every ${one} and its details.`,
    };

    let question: string;
    let correct: string;
    let distractors: { text: string; reason: string }[] = [];
    let numberAnswer: number | null = null;
    let after: ObsSceneVisual | undefined;
    let k: number | undefined;
    let line: number | undefined;
    let q: string | undefined;
    let steps: string[];
    const hints: string[] = [];

    if (shape === 'nth') {
      if (before.scene === 'map') {
        const li = rng.int(0, before.lines.length - 1);
        const l = before.lines[li];
        if (l.stops.length < 3) reject('line too short');
        k = rng.int(2, Math.min(4, l.stops.length));
        line = li;
        const seq = l.stops.map((s) => before.stops[s].name);
        question = `Travelling along the ${l.dash} ${l.name} line from ${seq[0]}, what is the ${ord(k)} stop (counting ${seq[0]} as the first)?`;
        correct = seq[k - 1];
        distractors = rng
          .sample(
            list.filter((x) => x !== correct),
            3,
          )
          .map((x) => ({ text: x, reason: seq.includes(x) ? `${x} is stop number ${seq.indexOf(x) + 1} along the ${l.name} line.` : `${x} is not on the ${l.name} line.` }));
        steps = [`The ${l.name} line runs ${seq.join(' → ')}.`, `Counting ${seq[0]} as the first, stop number ${k} is ${correct}.`];
        hints.push(`The ${l.name} line is drawn ${l.dash}.`, `It starts at ${seq[0]}.`, `Count the stops one by one, starting with ${seq[0]}.`);
      } else {
        k = scene === 'board' ? rng.int(2, Math.min(4, list.length)) : difficulty === 1 ? 3 : rng.int(2, Math.min(4, list.length));
        const from = scene === 'board' ? 'from the top' : 'from the left';
        question =
          scene === 'board'
            ? `Where was the ${ord(k)} departure from the top going?`
            : `Which ${one} was ${ord(k)} from the left${scene === 'shelf' ? ' (counting jars, not empty spaces)' : ' (counting documents, not empty spaces)'}?`;
        correct = list[k - 1];
        distractors = rng
          .sample(
            list.filter((x) => x !== correct),
            3,
          )
          .map((x) => ({ text: capitalize(x), reason: `${capitalize(itemName(scene, x))} was ${ord(list.indexOf(x) + 1)} ${from}.` }));
        steps = [`In order ${from}: ${list.map((x, i) => `${i + 1}. ${x}`).join(', ')}.`, `Number ${k} is ${correct}.`];
        hints.push(
          `There were ${list.length} ${many}.`,
          k === 1 ? 'It was the very first.' : `It came straight after ${list[k - 2]}.`,
          k < list.length ? `It came just before ${list[k]}.` : `It was the last ${one}.`,
        );
      }
      correct = scene === 'map' ? correct : capitalize(correct);
    } else if (shape === 'count') {
      const asks = countAsks(before).filter((a) => {
        const c = range(a.total).filter(a.test).length;
        return c >= 1 && c <= a.total - 1;
      });
      if (!asks.length) reject('nothing worth counting');
      const a = rng.pick(asks);
      q = a.q;
      question = `${a.q}`;
      numberAnswer = range(a.total).filter(a.test).length;
      correct = String(numberAnswer);
      const near = rng.shuffle(range(a.total + 1).filter((x) => x !== numberAnswer)).sort((x, y) => Math.abs(x - numberAnswer!) - Math.abs(y - numberAnswer!));
      distractors = near.slice(0, 3).map((x) => ({ text: String(x), reason: `${x} is ${x > numberAnswer! ? 'too many' : 'too few'}: there were ${numberAnswer}.` }));
      if (distractors.length < 3) reject('too few count options');
      const which = range(a.total)
        .filter(a.test)
        .map((i) => list[i]);
      steps = [`They were: ${which.join(', ')}.`];
      hints.push(
        `There were ${list.length} ${many} in all.`,
        'Go through them one at a time in your memory.',
        `The ${one} ${scene === 'map' ? 'names' : 'details'} you remember best are a good place to start.`,
      );
    } else if (shape === 'moved') {
      const m = moveOne(rng, before);
      if (!m) reject('nowhere to move');
      after = m.after;
      const moved = changedItems(before, after);
      if (moved.length !== 1) reject('move not unique');
      correct = scene === 'map' ? m.item : capitalize(m.item);
      const where = placeOf(before);
      const whereNow = placeOf(after);
      question = scene === 'board' ? 'One departure has moved to a different platform. Which one?' : `One ${one} has moved to a different place. Which one?`;
      distractors = rng
        .sample(
          list.filter((x) => x !== m.item),
          3,
        )
        .map((x) => ({ text: scene === 'map' ? x : capitalize(x), reason: `${capitalize(itemName(scene, x))} is still ${scene === 'map' ? 'where it was' : `at ${where.get(x)}`}.` }));
      steps =
        scene === 'map'
          ? [`${m.item} now sits somewhere else on the map; every other stop is where it was.`]
          : [`${capitalize(itemName(scene, m.item))} was at ${where.get(m.item)} and is now at ${whereNow.get(m.item)}.`, `Every other ${one} is where it was.`];
      hints.push(
        `Exactly one ${one} has moved; the rest have not.`,
        scene === 'board' ? 'Compare the platform column.' : 'Look for a gap that was not there before.',
        `Check each ${one} against your memory of its place.`,
      );
    } else {
      const s = swapTwo(rng, before);
      if (!s) reject('nothing to swap');
      after = s.after;
      const changed = changedItems(before, after);
      if (changed.length !== 2) reject('swap not clean');
      correct = pairText(s.pair);
      const others = list.filter((x) => !s.pair.includes(x));
      const pairs: [string, string][] = [];
      // pairs sharing one swapped item first, so knowing only one of them is not enough
      for (const x of rng.shuffle(others)) pairs.push([rng.pick(s.pair), x]);
      for (const [x, y] of rng.shuffle(others.flatMap((x, i) => others.slice(i + 1).map((y) => [x, y] as [string, string])))) pairs.push([x, y]);
      const seen = new Set([correct]);
      for (const p of pairs) {
        const t = pairText(p);
        if (seen.has(t) || distractors.length >= 3) continue;
        seen.add(t);
        const still = p.filter((x) => !s.pair.includes(x));
        const at = (x: string) => (scene === 'map' ? 'still has its old name' : `is still at ${placeOf(before).get(x)}`);
        distractors.push({
          text: t,
          reason: still.length === 2 ? `Neither ${itemName(scene, still[0])} nor ${itemName(scene, still[1])} has changed.` : `${capitalize(itemName(scene, still[0]))} ${at(still[0])}.`,
        });
      }
      question = scene === 'board' ? 'Two departures have swapped platforms. Which two?' : scene === 'map' ? 'Two stops have swapped names. Which two?' : `Two ${many} have swapped places. Which two?`;
      steps = [`${capitalize(s.pair[0])} and ${s.pair[1]} have traded ${scene === 'board' ? 'platforms' : scene === 'map' ? 'names' : 'places'}; everything else is unchanged.`];
      hints.push(
        `Exactly two ${many} are involved.`,
        scene === 'board' ? 'Compare the platform column.' : scene === 'map' ? 'Compare the names at each point of the map.' : 'Compare each place with your memory of it.',
        'Once you find one, look for where its partner went.',
      );
    }
    if (distractors.length < 3) reject('not enough options');

    const built = buildChoices(
      { key: correct, text: correct },
      distractors.map((d) => ({ key: d.text, text: d.text, reason: d.reason })),
      rng,
    );
    const titles: Record<Shape, string[]> = {
      nth: ['Which came where?', 'In what order?', 'Count along'],
      count: ['How many were there?', 'Count from memory', 'Tally it up'],
      moved: ['What moved?', 'Something has moved', 'Spot the move'],
      swap: ['Which two swapped?', 'A quiet swap', 'Find the swap'],
    };
    const tail = after ? variant(w, ['Compare it with the scene you memorised.', 'Check it against what you remember.']) : variant(w, ['Answer from memory.', 'Answer from what you remember.']);
    const block = after
      ? [{ type: 'visual' as const, visual: after, size: 'lg' as const, caption: 'The scene now' }]
      : [{ type: 'text' as const, text: 'The scene is hidden now.', tone: 'note' as const }];
    const hidden: SceneHidden = { shape, before, after, k, line, q };
    return {
      title: variant(w, titles[shape]),
      prompt: `${question} ${tail}`,
      display: { memorize, blocks: block },
      interaction: numberAnswer !== null ? { type: 'number', placeholder: 'How many?', fallback: built.choices } : { type: 'choice', choices: built.choices, columns: 2 },
      answer: numberAnswer !== null ? { type: 'number', value: numberAnswer, fallbackCorrect: built.correctId } : { type: 'choice', correct: built.correctId },
      hints: hints as [string, string, string],
      explanation: {
        answer: numberAnswer !== null ? `${numberAnswer}.` : `Option ${built.correctLabel}: ${correct}.`,
        rule: `The scene: ${describeObsScene(before)}`,
        steps,
        alternatives: built.alternatives,
        skills: ['working memory', 'observation', 'visual attention'],
      },
      metrics: { rules: 1, steps: list.length, choices: 4 },
      fingerprint: {
        structure: `scene|${scene}|${shape}`,
        features: [`scene:${scene}`, `ask:${shape}`, `items:${list.length}`],
        detail: JSON.stringify([before, after ?? null, k ?? null, line ?? null, q ?? null]),
      },
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as SceneHidden;
    const problems: string[] = [];
    const list = items(h.before);
    let want: string | number;
    const b = h.before;
    if (h.shape === 'nth') {
      if (b.scene === 'map') {
        const l = b.lines[h.line!];
        want = b.stops[l.stops[h.k! - 1]].name;
      } else want = capitalize(list[h.k! - 1]);
    } else if (h.shape === 'count') {
      const a = countAsks(h.before).find((x) => x.q === h.q);
      if (!a) return ['unknown count question'];
      want = range(a.total).filter(a.test).length;
    } else if (h.shape === 'moved') {
      const c = changedItems(h.before, h.after!);
      if (c.length !== 1) return [`${c.length} items moved`];
      want = h.before.scene === 'map' ? c[0] : capitalize(c[0]);
    } else {
      const c = changedItems(h.before, h.after!);
      if (c.length !== 2) return [`${c.length} items changed in a swap`];
      want = pairText([c[0], c[1]]);
    }
    if (p.answer.type === 'number') {
      if (p.answer.value !== want) problems.push('count mismatch');
    } else if (p.answer.type === 'choice' && p.interaction.type === 'choice') {
      const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct);
      if (correct?.text !== want) problems.push(`marked ${correct?.text}, expected ${want}`);
      if (p.interaction.choices.filter((c) => c.text === want).length !== 1) problems.push('answer not unique among options');
    } else problems.push('unexpected interaction');
    return problems;
  },
};
