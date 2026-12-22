/**
 * W8 — One-stroke drawings and bridges (Curiosity Wing, Curios).
 *
 * Drawings (a house, envelopes, a star, a fish, …, and procedural lattice
 * drawings) and town maps with bridges in the spirit of Königsberg. Three
 * questions: can it be drawn in one stroke (or can every bridge be crossed
 * exactly once)? where must you start? which ONE line or bridge would you
 * add or remove to make it possible? Tier 1 asks the first about small
 * drawings; tier 2 adds lattices and "where must you start?"; tier 3 brings
 * the town maps (with several bridges between the same banks) and the
 * "one change" question about drawings; tier 4 asks it about bigger maps,
 * where one tempting bridge fixes the counts but cuts the map in two.
 *
 * The generator uses Euler's odd-point rule; `verify()` re-decides every
 * option by actually searching for strokes line by line (graphs here have
 * at most 14 lines), so the rule is never checked against itself.
 */
import type { GeneratorDef } from '../../generator';
import type { BridgesVisual, Choice, Difficulty, GraphVisual, Puzzle, Skill, Visual } from '../../types';
import type { Rng } from '../../rng';
import { choiceLabel, reject } from '../../util';
import { variant, wording } from '../../wording';
import { FIGURES, MAPS } from '../../content/onestroke';
import type { MapLayout } from '../../content/onestroke';
import type { Graph } from '../../curios/graph';
import { degreesOf, linesConnected, oddPoints, searchStrokes, strokeKind, traceStroke, withEdge, withoutEdge } from '../../curios/graph';

type Source = 'figure' | 'lattice' | 'map';
type Mode = 'can' | 'start' | 'fix';
export type Change = { kind: 'remove'; edge: number } | { kind: 'add'; a: number; b: number; slot?: number };
/** An answer option: a kind of stroke, a pair of start points, one start point, or one change. */
export type Opt = { kind: 'anywhere' } | { kind: 'impossible' } | { kind: 'pair'; a: number; b: number } | { kind: 'point'; v: number } | Change;

interface StrokeHidden {
  source: Source;
  mode: Mode;
  figure?: string;
  layout?: MapLayout;
  graph: { n: number; edges: [number, number][] };
  labels: string[];
  options: Opt[];
  [k: string]: unknown;
}

interface Drawing {
  source: Source;
  graph: Graph & { edges: [number, number][] };
  labels: string[];
  /** Spoken names ("point A", "the west island (B)"). */
  names: string[];
  visual: GraphVisual | BridgesVisual;
  figure?: string;
  figureName?: string;
  layout?: MapLayout;
  /** Bridge slot of each edge (maps). */
  slots?: number[];
}

const LETTERS = 'ABCDEFGHIJKLMNOP';
const listText = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// ---------- building drawings and maps ----------

/** Letters in reading order (top to bottom, then left to right). */
function readingLabels(points: [number, number][]): string[] {
  const order = points.map((p, i) => ({ p, i })).sort((u, v) => u.p[1] - v.p[1] || u.p[0] - v.p[0]);
  const labels = new Array<string>(points.length);
  order.forEach(({ i }, k) => (labels[i] = LETTERS[k]));
  return labels;
}

function drawingFrom(points: [number, number][], lines: [number, number][], source: Source, figure?: { id: string; name: string }): Drawing {
  const labels = readingLabels(points);
  return {
    source,
    graph: { n: points.length, edges: lines.map(([a, b]) => [a, b] as [number, number]) },
    labels,
    names: labels.map((l) => `point ${l}`),
    visual: { kind: 'graph', nodes: points.map(([x, y], i) => ({ x, y, label: labels[i] })), edges: lines.map(([a, b]) => [a, b] as [number, number]) },
    figure: figure?.id,
    figureName: figure?.name,
  };
}

function figureDrawing(rng: Rng, maxLines: number, want: (g: Graph) => boolean): Drawing | null {
  const fits = FIGURES.filter((f) => f.lines.length <= maxLines && want({ n: f.points.length, edges: f.lines }));
  if (!fits.length) return null;
  const f = rng.pick(fits);
  const flip = rng.chance(0.5);
  const pts = f.points.map(([x, y]) => [flip ? Math.round((100 - x) * 10) / 10 : x, y] as [number, number]);
  return drawingFrom(pts, f.lines, 'figure', f);
}

/** A random connected drawing on a lattice of points (one diagonal at most per square). */
function latticeDrawing(rng: Rng, cols: number, minLines: number, maxLines: number, want: (g: Graph) => boolean): Drawing | null {
  const rows = 3;
  const xs = Array.from({ length: cols }, (_, c) => Math.round((12 + (76 * c) / (cols - 1)) * 10) / 10);
  const ys = [15, 50, 85];
  const id = (r: number, c: number) => r * cols + c;
  const cand: [number, number][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (c + 1 < cols) cand.push([id(r, c), id(r, c + 1)]);
      if (r + 1 < rows) cand.push([id(r, c), id(r + 1, c)]);
    }
  for (let tries = 0; tries < 80; tries++) {
    const lines: [number, number][] = rng.sample(cand, rng.int(Math.min(minLines, cand.length), Math.min(maxLines, cand.length)));
    // up to two diagonals, one per square
    const squares = rng.shuffle(Array.from({ length: (rows - 1) * (cols - 1) }, (_, k) => k)).slice(0, rng.int(0, 2));
    for (const k of squares) {
      const r = Math.floor(k / (cols - 1));
      const c = k % (cols - 1);
      lines.push(rng.chance(0.5) ? [id(r, c), id(r + 1, c + 1)] : [id(r, c + 1), id(r + 1, c)]);
    }
    if (lines.length > maxLines) continue;
    // keep only the points that are used, renumbered
    const used = [...new Set(lines.flat())].sort((a, b) => a - b);
    const re = new Map(used.map((v, i) => [v, i]));
    const g: Graph = { n: used.length, edges: lines.map(([a, b]) => [re.get(a)!, re.get(b)!] as [number, number]) };
    if (!linesConnected(g) || !want(g)) continue;
    const pts = used.map((v) => [xs[v % cols], ys[Math.floor(v / cols)]] as [number, number]);
    return drawingFrom(
      pts,
      g.edges.map(([a, b]) => [a, b] as [number, number]),
      'lattice',
    );
  }
  return null;
}

function mapDrawing(rng: Rng, layout: MapLayout, minBridges: number, maxBridges: number, want: (g: Graph) => boolean): Drawing | null {
  const spec = MAPS[layout];
  const n = spec.regions.length;
  const pairs = Object.keys(spec.slots);
  for (let tries = 0; tries < 120; tries++) {
    const bridges: { a: number; b: number; slot: number }[] = [];
    for (const key of pairs) {
      const [a, b] = key.split('-').map(Number);
      const k = rng.int(0, spec.slots[key].length);
      rng
        .shuffle(spec.slots[key].map((_, i) => i))
        .slice(0, k)
        .sort((x, y) => x - y)
        .forEach((slot) => bridges.push({ a, b, slot }));
    }
    if (bridges.length < minBridges || bridges.length > maxBridges) continue;
    const g: Graph = { n, edges: bridges.map((x) => [x.a, x.b] as [number, number]) };
    if (degreesOf(g).some((d) => d === 0) || !linesConnected(g) || !want(g)) continue;
    // number the bridges left to right, top to bottom, by their middles
    const mid = (x: { a: number; b: number; slot: number }) => {
      const [x1, y1, x2, y2] = spec.slots[pairKey(x.a, x.b)][x.slot];
      return [(x1 + x2) / 2, (y1 + y2) / 2];
    };
    bridges.sort((u, v) => mid(u)[1] - mid(v)[1] || mid(u)[0] - mid(v)[0]);
    const labels = spec.regions.map((_, i) => LETTERS[i]);
    return {
      source: 'map',
      graph: { n, edges: bridges.map((x) => [x.a, x.b] as [number, number]) },
      labels,
      names: spec.regions.map((r, i) => `${r.name} (${labels[i]})`),
      visual: { kind: 'bridges', layout, bridges },
      layout,
      slots: bridges.map((x) => x.slot),
    };
  }
  return null;
}

// ---------- the questions ----------

const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const num = (n: number) => NUM[n] ?? String(n);
/** Places in alphabetical order of their letters. */
const byLabel = (d: Drawing, vs: number[]) => [...vs].sort((a, b) => d.labels[a].localeCompare(d.labels[b]));
const oddText = (d: Drawing, odd: number[]) => listText(byLabel(d, odd).map((v) => d.labels[v]));
const unit = (d: Drawing) => (d.source === 'map' ? { thing: 'bridge', things: 'bridges', place: 'piece of land', places: 'pieces of land' } : { thing: 'line', things: 'lines', place: 'point', places: 'points' });

function degreeLine(d: Drawing, g: Graph): string {
  const deg = degreesOf(g);
  const u = unit(d);
  return `${u.things[0].toUpperCase()}${u.things.slice(1)} at each ${u.place}: ${byLabel(d, d.labels.map((_, i) => i)).map((i) => `${d.labels[i]} ${deg[i]}`).join(', ')}.`;
}

/** "One stroke that works: B → A → …" or "Start on A and cross bridges 2, 5, …". */
function exampleStroke(d: Drawing, g: Graph, start: number): string {
  const t = traceStroke(g, start)!;
  if (d.source === 'map') return `One walk that works: start on ${d.labels[start]} and cross bridges ${listText(t.lines.map((e) => String(e + 1)))}, ending on ${d.labels[t.points[t.points.length - 1]]}.`;
  return `One stroke that works: ${t.points.map((v) => d.labels[v]).join(' → ')}.`;
}

function optText(d: Drawing, o: Opt, mode: Mode): string {
  const map = d.source === 'map';
  const L = (v: number) => d.labels[v];
  switch (o.kind) {
    case 'anywhere':
      return mode === 'start' ? 'On any piece of land' : map ? 'Yes — from any piece of land, ending back where it began.' : 'Yes — from any point, finishing back where it began.';
    case 'impossible':
      return map ? 'No — no walk crosses every bridge exactly once.' : 'No — it cannot be drawn in one stroke.';
    case 'pair':
      return mode === 'start' ? `On ${L(o.a)} or on ${L(o.b)}` : map ? `Yes — but only starting on ${L(o.a)} or ${L(o.b)}.` : `Yes — but only starting at ${L(o.a)} or ${L(o.b)}.`;
    case 'point':
      return `Point ${L(o.v)}`;
    default:
      return changeText(d, o);
  }
}

/** All pairs of places that have at least one line. */
function pairsOf(d: Drawing): [number, number][] {
  const deg = degreesOf(d.graph);
  const out: [number, number][] = [];
  for (let a = 0; a < d.graph.n; a++) for (let b = a + 1; b < d.graph.n; b++) if (deg[a] && deg[b]) out.push([a, b]);
  return out;
}

function changeText(d: Drawing, c: Change): string {
  if (c.kind === 'remove') {
    const [a, b] = d.graph.edges[c.edge];
    return d.source === 'map' ? `Take down bridge ${c.edge + 1}, between ${d.labels[a]} and ${d.labels[b]}.` : `Rub out the line from ${d.labels[a]} to ${d.labels[b]}.`;
  }
  return d.source === 'map' ? `Build one more bridge, between ${d.labels[c.a]} and ${d.labels[c.b]}.` : `Draw one more line, from ${d.labels[c.a]} to ${d.labels[c.b]}.`;
}

function applyChange(g: Graph, c: Change): Graph {
  return c.kind === 'remove' ? withoutEdge(g, c.edge) : withEdge(g, c.a, c.b);
}

/** Does a straight new line from a to b stay clear of the other points and lines? */
function clearLine(v: GraphVisual, a: number, b: number): boolean {
  const P = v.nodes;
  const [ax, ay, bx, by] = [P[a].x, P[a].y, P[b].x, P[b].y];
  const near = (px: number, py: number) => {
    const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    return Math.hypot(ax + t * (bx - ax) - px, ay + t * (by - ay) - py) < 6;
  };
  if (P.some((p, i) => i !== a && i !== b && near(p.x, p.y))) return false;
  const cross = (p: number, q: number) => {
    const s = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => Math.sign((x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1));
    const [cx, cy, dx, dy] = [P[p].x, P[p].y, P[q].x, P[q].y];
    return s(ax, ay, bx, by, cx, cy) * s(ax, ay, bx, by, dx, dy) < 0 && s(cx, cy, dx, dy, ax, ay) * s(cx, cy, dx, dy, bx, by) < 0;
  };
  return !v.edges.some(([p, q]) => p !== a && p !== b && q !== a && q !== b && cross(p, q));
}

/** Every single change on offer. A removal that would leave a point or a piece of land with no line at all is never offered. */
function possibleChanges(d: Drawing): Change[] {
  const deg = degreesOf(d.graph);
  const out: Change[] = d.graph.edges.flatMap(([a, b], e) => (deg[a] >= 2 && deg[b] >= 2 ? [{ kind: 'remove', edge: e } as Change] : []));
  if (d.source === 'map') {
    const spec = MAPS[d.layout!];
    for (const key of Object.keys(spec.slots)) {
      const [a, b] = key.split('-').map(Number);
      const taken = new Set(d.graph.edges.map((e, i) => (pairKey(e[0], e[1]) === key ? d.slots![i] : -1)));
      const free = spec.slots[key].map((_, i) => i).filter((i) => !taken.has(i));
      if (free.length) out.push({ kind: 'add', a, b, slot: free[0] });
    }
  } else {
    const v = d.visual as GraphVisual;
    const joined = new Set(d.graph.edges.map(([a, b]) => pairKey(a, b)));
    for (let a = 0; a < d.graph.n; a++) for (let b = a + 1; b < d.graph.n; b++) if (!joined.has(pairKey(a, b)) && clearLine(v, a, b)) out.push({ kind: 'add', a, b });
  }
  return out;
}

interface Question {
  mode: Mode;
  choices: Choice[];
  correct: string;
  options: Opt[];
  /** Three phrasings; the wording rng picks one. */
  prompts: string[];
  answer: string;
  answerVisual: Visual;
  steps: string[];
  alternatives: { choiceId: string; label: string; reason: string }[];
  hints: [string, string, string];
  outcome: string;
}

function withDegrees(d: Drawing, change?: Change): Visual {
  const v = { ...d.visual, degrees: true } as GraphVisual | BridgesVisual;
  if (!change) return v;
  if (change.kind === 'remove') return { ...v, removed: change.edge } as Visual;
  if (v.kind === 'bridges') return { ...v, added: { a: change.a, b: change.b, slot: change.slot! } };
  return { ...v, added: [change.a, change.b] };
}

function canQuestion(d: Drawing, rng: Rng): Question {
  const g = d.graph;
  const odd = oddPoints(g);
  const kind = strokeKind(g);
  const deg = degreesOf(g);
  const u = unit(d);
  const isOdd = (v: number) => odd.includes(v);
  const truePair = kind === 'path' ? ([odd[0], odd[1]] as [number, number]) : null;
  // wrong pairs: tempting ones first — two of the odd points when there are too many, an odd and an even one when there are two
  const others = rng.shuffle(pairsOf(d).filter(([a, b]) => !truePair || a !== truePair[0] || b !== truePair[1]));
  const tempting = others.filter(([a, b]) => (kind === 'none' ? isOdd(a) && isOdd(b) : kind === 'path' ? isOdd(a) !== isOdd(b) : true));
  const wrongPairs = [...tempting, ...others.filter((p) => !tempting.includes(p))].slice(0, truePair ? 1 : 2);
  if (wrongPairs.length < (truePair ? 1 : 2)) reject('too few pairs to offer');
  const pairs = rng.shuffle([...(truePair ? [truePair] : []), ...wrongPairs]);
  const options: Opt[] = [{ kind: 'anywhere' }, ...pairs.map(([a, b]) => ({ kind: 'pair', a, b }) as Opt), { kind: 'impossible' }];
  const correctIndex = kind === 'circuit' ? 0 : kind === 'none' ? 3 : 1 + pairs.indexOf(truePair!);
  const choices: Choice[] = options.map((o, i) => ({ id: `o${i}`, label: choiceLabel(i), text: optText(d, o, 'can') }));
  const oddList = oddText(d, odd);
  const reason = (o: Opt): string => {
    if (o.kind === 'anywhere') return `${oddList} ${odd.length === 1 ? 'has' : 'have'} an odd number of ${u.things}, so a tour that ends where it began is impossible${kind === 'path' ? ': they must be the start and the finish' : ''}.`;
    if (o.kind === 'impossible') return kind === 'circuit' ? `Every ${u.place} has an even number of ${u.things}, so it can be done from anywhere.` : `Only two ${u.places} are odd (${oddList}), so a ${d.source === 'map' ? 'walk' : 'stroke'} from one to the other exists.`;
    const p = o as { a: number; b: number };
    if (kind === 'circuit') return `Every ${u.place} has an even number of ${u.things}, so ${d.labels[p.a]} and ${d.labels[p.b]} are not special: any start works, and you finish where you began.`;
    if (kind === 'none') return `${oddList} are all odd: ${num(odd.length)} ends is too many for one ${d.source === 'map' ? 'walk' : 'stroke'}, wherever it starts.`;
    const evens = [p.a, p.b].filter((v) => !isOdd(v));
    return `${listText(evens.map((v) => `${d.labels[v]} (${deg[v]})`))} ${evens.length === 1 ? 'has' : 'have'} an even number of ${u.things}; the odd ${u.places}, ${oddList}, are where it must start and finish.`;
  };
  const steps = [degreeLine(d, g), odd.length ? `Odd: ${oddList} — ${num(odd.length)} of them.` : 'Odd: none — every count is even.'];
  if (kind === 'circuit') steps.push(`Each time the ${d.source === 'map' ? 'walk crosses over a piece of land' : 'pen passes through a point'} it uses two ${u.things}, one in and one out, so all-even counts mean you can start anywhere and finish where you began.`, exampleStroke(d, g, odd[0] ?? 0));
  else if (kind === 'path') steps.push(`An odd ${u.place} cannot be passed through every time, so it must be the start or the finish: begin at ${d.labels[odd[0]]} or ${d.labels[odd[1]]} and finish at the other.`, exampleStroke(d, g, odd[0]));
  else steps.push(`A single ${d.source === 'map' ? 'walk' : 'stroke'} has one start and one finish, so it can have at most two odd ${u.places}. With ${num(odd.length)}, it is impossible.`);
  const answer =
    kind === 'circuit'
      ? `${optText(d, options[0], 'can')} Every ${u.place} has an even number of ${u.things}.`
      : kind === 'path'
        ? `${optText(d, options[correctIndex], 'can')} They are the two ${u.places} with an odd number of ${u.things}: start at one, finish at the other.`
        : `${optText(d, options[3], 'can')} ${num(odd.length)[0].toUpperCase()}${num(odd.length).slice(1)} ${u.places} (${oddList}) have an odd number of ${u.things}.`;
  return {
    mode: 'can',
    choices,
    correct: `o${correctIndex}`,
    options,
    prompts:
      d.source === 'map'
        ? [
            'Can you take a walk that crosses every bridge exactly once? You can only cross the water by a bridge.',
            'Is there a walk around the town that crosses each bridge once and only once? The water can only be crossed by bridge.',
            'Could a visitor cross every bridge exactly once on a single walk? No swimming, no boats.',
          ]
        : [
            'Can this be drawn in one stroke — without lifting the pen and without going over any line twice?',
            'Could you trace every line of this drawing exactly once without taking the pen off the paper?',
            'Is there a way to draw this in one go, with the pen never lifted and no line drawn twice?',
          ],
    answer,
    answerVisual: withDegrees(d),
    steps,
    alternatives: options.map((o, i) => ({ o, i })).filter(({ i }) => i !== correctIndex).map(({ o, i }) => ({ choiceId: `o${i}`, label: `${choices[i].label} (${choices[i].text})`, reason: reason(o) })),
    hints: [
      `Count the ${u.things} meeting at each ${u.place}.`,
      `Each time you pass through a ${u.place} you use two ${u.things}: one in, one out. So where can a ${u.place} with an odd count be? (Odd ${u.places} always come in pairs.)`,
      odd.length ? `${d.labels[odd[0]]} has ${deg[odd[0]]} ${deg[odd[0]] === 1 ? u.thing : u.things}. How many ${u.places} like that are there?` : `${d.labels[0]} has ${deg[0]} ${u.things}. Is any count odd?`,
    ],
    outcome: kind,
  };
}

function startQuestion(d: Drawing, rng: Rng): Question {
  const g = d.graph;
  const odd = oddPoints(g);
  if (odd.length !== 2 || !linesConnected(g)) reject('start question needs exactly two odd points');
  const deg = degreesOf(g);
  const u = unit(d);
  const map = d.source === 'map';
  const walk = map ? 'walk' : 'stroke';
  let options: Opt[];
  let correct: Opt;
  if (map) {
    // two odd pieces of land are both possible starts, so the options are pairs
    correct = { kind: 'pair', a: odd[0], b: odd[1] };
    const wrong: Opt[] = rng
      .shuffle(pairsOf(d).filter(([a, b]) => a !== odd[0] || b !== odd[1]))
      .slice(0, 3)
      .map(([a, b]) => ({ kind: 'pair', a, b }));
    if (wrong.length < 3) wrong.push({ kind: 'anywhere' });
    options = rng.shuffle([correct, ...wrong]);
  } else {
    const even = d.labels.map((_, i) => i).filter((i) => !odd.includes(i) && deg[i] > 0);
    if (even.length < 3) reject('too few even points for options');
    const shown = rng.pick(odd);
    correct = { kind: 'point', v: shown };
    options = rng.shuffle([correct, ...rng.sample(even, 3).map((v) => ({ kind: 'point', v }) as Opt)]);
  }
  const choices: Choice[] = options.map((o, i) => ({ id: `o${i}`, label: choiceLabel(i), text: optText(d, o, 'start') }));
  const ci = options.indexOf(correct);
  const [p, q] = byLabel(d, odd).map((v) => d.labels[v]);
  const reason = (o: Opt): string => {
    if (o.kind === 'anywhere') return `Only the odd ${u.places}, ${p} and ${q}, work: a ${walk} that started anywhere else would have to finish there too.`;
    const evens = (o.kind === 'point' ? [o.v] : o.kind === 'pair' ? [o.a, o.b] : []).filter((v) => !odd.includes(v));
    return `${listText(evens.map((v) => `${d.labels[v]} (${deg[v]})`))} ${evens.length === 1 ? 'has' : 'have'} an even number of ${u.things}: a ${walk} starting there would have to finish there too, which is impossible while ${p} and ${q} are odd.`;
  };
  return {
    mode: 'start',
    choices,
    correct: `o${ci}`,
    options,
    prompts: map
      ? [
          'A walk that crosses every bridge exactly once is possible — but not from just anywhere. Where can it start?',
          'Someone wants to cross every bridge exactly once on one walk. It can be done — so where can they set off from?',
          'There is a walk over every bridge exactly once, but only from certain places. Where can it begin?',
        ]
      : [
          'This can be drawn in one stroke without going over a line twice — but not from just anywhere. Starting at which of these points does it work?',
          'There is a way to draw this in one stroke, never going over a line twice. Which of these points can the pen start from?',
          'The drawing can be traced in one go without repeating a line, but the start matters. Where can you begin?',
        ],
    answer: map
      ? `On ${p} or on ${q}: they are the two pieces of land with an odd number of bridges. The walk starts on one and ends on the other.`
      : `${choices[ci].text}: it is one of the two points with an odd number of lines. The stroke starts there and finishes at the other, ${correct.kind === 'point' && d.labels[correct.v] === p ? q : p}.`,
    answerVisual: withDegrees(d),
    steps: [
      degreeLine(d, g),
      `Odd: ${p} and ${q}. Every visit to a ${u.place} in the middle of the ${walk} uses two ${u.things}, so an odd ${u.place} must be the start or the finish.`,
      exampleStroke(d, g, correct.kind === 'point' ? correct.v : odd[0]),
    ],
    alternatives: options.map((o, i) => ({ o, i })).filter(({ i }) => i !== ci).map(({ o, i }) => ({ choiceId: `o${i}`, label: `${choices[i].label} (${choices[i].text})`, reason: reason(o) })),
    hints: [`Count the ${u.things} at each ${u.place}.`, `Every time you pass through a ${u.place}, you use two ${u.things}. Which ${u.places} can't be passed through every time?`, `Look for the ${u.places} with an odd number of ${u.things}.`],
    outcome: 'path',
  };
}

function fixQuestion(d: Drawing, rng: Rng): Question {
  const g = d.graph;
  const odd = oddPoints(g);
  if (odd.length !== 4 || !linesConnected(g)) reject('fix question needs four odd points');
  const all = possibleChanges(d);
  const fixes = all.filter((c) => strokeKind(applyChange(g, c)) !== 'none');
  const breaks = all.filter((c) => strokeKind(applyChange(g, c)) === 'none');
  if (!fixes.length) reject('no single change fixes it');
  const correct = rng.pick(rng.chance(0.5) && fixes.some((c) => c.kind === 'add') ? fixes.filter((c) => c.kind === 'add') : fixes.some((c) => c.kind === 'remove') ? fixes.filter((c) => c.kind === 'remove') : fixes);
  const isOdd = (v: number) => odd.includes(v);
  const ends = (c: Change): [number, number] => (c.kind === 'remove' ? (g.edges[c.edge] as [number, number]) : [c.a, c.b]);
  const splits = breaks.filter((c) => c.kind === 'remove' && isOdd(ends(c)[0]) && isOdd(ends(c)[1]));
  const pool = rng.shuffle(breaks.filter((c) => !splits.includes(c)));
  const picks: Change[] = [];
  // never two changes of the same kind between the same two places (parallel bridges are interchangeable)
  const sig = (c: Change) => `${c.kind}:${pairKey(...ends(c))}`;
  const taken = new Set([sig(correct)]);
  const take = (c: Change | undefined) => {
    if (c && picks.length < 3 && !taken.has(sig(c))) {
      picks.push(c);
      taken.add(sig(c));
    }
  };
  if (splits.length) take(rng.pick(splits));
  // one removal and one addition among the rest, if possible
  for (const kind of ['remove', 'add'] as const) take(pool.find((x) => x.kind === kind && !taken.has(sig(x))));
  for (const c of pool) take(c);
  if (picks.length < 3) reject('too few wrong changes');
  const opts = rng.shuffle([correct, ...picks]);
  const u = unit(d);
  const choices: Choice[] = opts.map((c, i) => ({ id: `o${i}`, label: choiceLabel(i), text: changeText(d, c) }));
  const correctId = `o${opts.indexOf(correct)}`;
  const after = applyChange(g, correct);
  const oddAfter = oddPoints(after);
  const deg = degreesOf(g);
  const parity = (v: number) => `${d.labels[v]} (${deg[v]}, ${deg[v] % 2 ? 'odd' : 'even'})`;
  const reasonFor = (c: Change): string => {
    const [a, b] = ends(c);
    const verb = c.kind === 'remove' ? 'taking it away' : 'adding it';
    if (splits.includes(c)) return `It joins two odd ${u.places}, so the counts would work — but without it the ${d.source === 'map' ? 'map' : 'drawing'} falls into two pieces, and no single ${d.source === 'map' ? 'walk' : 'stroke'} can reach both.`;
    if (isOdd(a) !== isOdd(b)) return `It joins ${parity(a)} and ${parity(b)}: ${verb} makes the odd one even but the even one odd, so four odd ${u.places} remain.`;
    return `Both its ends are even — ${parity(a)} and ${parity(b)} — so ${verb} makes both odd: six odd ${u.places}.`;
  };
  const [ca, cb] = ends(correct);
  return {
    mode: 'fix',
    choices,
    correct: correctId,
    options: opts,
    prompts:
      d.source === 'map'
        ? [
            'Nobody can take a walk that crosses every bridge exactly once. Which ONE change would make such a walk possible?',
            'The town wants a walk that crosses every bridge exactly once. Which ONE change to the bridges would allow it?',
            'As things stand, no walk crosses each bridge exactly once. Which ONE change would make it possible?',
          ]
        : [
            'This cannot be drawn in one stroke without going over a line twice. Which ONE change makes it possible?',
            'No single stroke draws this without repeating a line. Which ONE change would fix that?',
            'You cannot trace every line here exactly once. Which ONE change would make it possible?',
          ],
    answer: `${changeText(d, correct)} It joins two odd ${u.places}, ${d.labels[ca]} and ${d.labels[cb]}, and makes both even: only ${oddText(d, oddAfter)} stay odd, so ${d.source === 'map' ? 'a walk' : 'a stroke'} can run from one to the other.`,
    answerVisual: withDegrees({ ...d, graph: after } as Drawing, correct),
    steps: [degreeLine(d, g), `Odd now: ${oddText(d, odd)} — four, two too many. A change of one ${u.thing} alters the count at both of its ends, so it must join two of these odd ${u.places}${d.source === 'map' ? ' and leave the map in one piece' : ' and leave the drawing in one piece'}.`, `${changeText(d, correct)} Now: ${degreeLine(d, after).replace(/^[^:]+: /, '')}`, exampleStroke(d, after, oddAfter[0])],
    alternatives: opts
      .filter((c) => c !== correct)
      .map((c) => {
        const ch = choices[opts.indexOf(c)];
        return { choiceId: ch.id, label: `${ch.label} (${ch.text})`, reason: reasonFor(c) };
      }),
    hints: [`First find the odd ${u.places}: count the ${u.things} at each one.`, `Adding or removing a ${u.thing} changes the count at both of its ends. You need to end with at most two odd ${u.places}.`, `There are four odd ${u.places}. Which change pairs two of them up${d.source === 'map' ? ' without cutting the map in two' : ''}?`],
    outcome: correct.kind,
  };
}

// ---------- tiers ----------

function plan(d: Difficulty, rng: Rng): { drawing: Drawing; mode: Mode } {
  const has = (k: number) => (g: Graph) => linesConnected(g) && oddPoints(g).length === k;
  // "can it be done?": half the time with two odd points (one of the two named pairs is right), else none or four or more
  const anyOutcome = () => {
    const k = rng.weighted([0, 2, 4], [1, 2, 1]);
    return (g: Graph) => linesConnected(g) && (k === 4 ? oddPoints(g).length >= 4 : oddPoints(g).length === k);
  };
  let drawing: Drawing | null = null;
  let mode: Mode = 'can';
  if (d === 1) {
    drawing = rng.chance(0.75) ? figureDrawing(rng, 10, anyOutcome()) : latticeDrawing(rng, 3, 5, 8, anyOutcome());
  } else if (d === 2) {
    mode = rng.chance(0.4) ? 'can' : 'start';
    const want = mode === 'can' ? anyOutcome() : has(2);
    drawing = rng.chance(0.5) ? figureDrawing(rng, 12, want) : latticeDrawing(rng, 3, 7, 12, want);
  } else if (d === 3) {
    if (rng.chance(0.55)) {
      mode = rng.chance(0.45) ? 'can' : 'start';
      const layout = rng.pick<MapLayout>(['one-island', 'lake', 'two-islands']);
      drawing = mapDrawing(rng, layout, 4, 10, mode === 'can' ? anyOutcome() : has(2));
    } else {
      mode = 'fix';
      drawing = rng.chance(0.5) ? figureDrawing(rng, 12, has(4)) : latticeDrawing(rng, 3, 7, 12, has(4));
    }
  } else if (rng.chance(0.65)) {
    // a fix needs even land to offer wrong changes, so it uses the five-region chain
    const layout = rng.pick<MapLayout>(['chain', 'chain', 'two-islands', 'lake']);
    mode = layout === 'chain' && rng.chance(0.7) ? 'fix' : 'start';
    drawing = mapDrawing(rng, layout, 6, 13, has(mode === 'fix' ? 4 : 2));
  } else {
    mode = 'fix';
    drawing = latticeDrawing(rng, 4, 9, 13, has(4));
  }
  if (!drawing) reject('no drawing with the wanted odd points');
  return { drawing, mode };
}

export const wingOneStroke: GeneratorDef = {
  id: 'wing.onestroke',
  category: 'curios',
  version: 1,
  family: 'One stroke and bridges',
  description: 'Can it be drawn without lifting the pen? Where must you start? Which one bridge would let you cross them all? Euler’s odd-point rule, from houses to island towns.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const { drawing, mode } = plan(difficulty, rng);
    const q = mode === 'can' ? canQuestion(drawing, rng) : mode === 'start' ? startQuestion(drawing, rng) : fixQuestion(drawing, rng);
    const w = wording(rng);
    const isMap = drawing.source === 'map';
    const intro = isMap
      ? `A river town: ${listText(drawing.names)}, joined by ${drawing.graph.edges.length} numbered bridges.`
      : `${drawing.figureName ? `The drawing shows ${drawing.figureName}` : 'The drawing shows dots joined by lines'}: ${drawing.graph.n} labelled points and ${drawing.graph.edges.length} lines. Lines only meet at the points.`;
    const u = unit(drawing);
    const deg = degreesOf(drawing.graph);
    const hidden: StrokeHidden = {
      source: drawing.source,
      mode,
      figure: drawing.figure,
      layout: drawing.layout,
      graph: { n: drawing.graph.n, edges: drawing.graph.edges.map(([a, b]) => [a, b] as [number, number]) },
      labels: drawing.labels,
      options: q.options,
    };
    return {
      title: variant(w, isMap ? ['Bridge walk', 'Every bridge once', 'A Sunday stroll'] : ['One stroke', 'Don’t lift the pen', 'Pen on paper']),
      prompt: variant(w, q.prompts),
      display: {
        blocks: [
          { type: 'text', text: intro },
          { type: 'visual', visual: drawing.visual, size: 'lg' },
        ],
      },
      interaction: { type: 'choice', choices: q.choices, columns: 1 },
      answer: { type: 'choice', correct: q.correct },
      hints: q.hints,
      explanation: {
        answer: q.answer,
        answerVisual: q.answerVisual,
        rule: isMap
          ? 'Every time a walk crosses onto a piece of land and off again it uses two bridges, so every piece of land except where the walk starts and ends needs an even number of bridges. No odd pieces: start anywhere and come back. Exactly two: start at one, end at the other. More: impossible. This is how Leonhard Euler settled the seven bridges of Königsberg in 1736.'
          : 'Every time the pen passes through a point it uses two lines, one in and one out, so every point except the start and the finish needs an even number of lines. No odd points: start anywhere and finish where you began. Exactly two: start at one, finish at the other. More than two: impossible (Euler, 1736).',
        steps: q.steps,
        alternatives: q.alternatives,
        skills: ['spatial visualisation', 'deduction', 'rule induction'] as Skill[],
      },
      metrics: { rules: 1, steps: q.steps.length, choices: 4 },
      fingerprint: {
        structure: `onestroke|${drawing.source === 'map' ? `map-${drawing.layout}` : drawing.source}|${mode}|${q.outcome}`,
        features: [`odd:${Math.min(oddPoints(drawing.graph).length, 6)}`, `${u.things}:${drawing.graph.edges.length}`, `max-degree:${Math.max(...deg)}`],
        detail: JSON.stringify({ g: hidden.graph, o: q.options, f: drawing.figure, v: drawing.visual }),
      },
      hidden,
    };
  },
  verify(p: Puzzle) {
    return verifyStroke(p);
  },
};

/** Re-decide every option by searching for strokes, never by counting odd points. */
function verifyStroke(p: Puzzle): string[] {
  const h = p.hidden as unknown as StrokeHidden;
  const problems: string[] = [];
  const g: Graph = h.graph;
  if (g.edges.length > 14) problems.push('more than 14 lines: too many to search');
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return [...problems, 'needs a choice'];
  const choices = p.interaction.choices;
  const searched = searchStrokes(g);
  const truth = (o: Opt): boolean => {
    switch (o.kind) {
      case 'anywhere':
        return searched.closed;
      case 'impossible':
        return searched.starts.length === 0;
      case 'pair':
        return !searched.closed && searched.starts.length === 2 && searched.starts.includes(o.a) && searched.starts.includes(o.b);
      case 'point':
        return traceStroke(g, o.v) !== null;
      default: {
        const after = o.kind === 'remove' ? withoutEdge(g, o.edge) : withEdge(g, o.a, o.b);
        if (degreesOf(after).some((d) => d === 0)) problems.push('an option leaves a point with no line');
        return searchStrokes(after).starts.length > 0;
      }
    }
  };
  const right = h.options.map((o, i) => (truth(o) ? choices[i]?.id : null)).filter(Boolean);
  if (right.length !== 1) problems.push(`${right.length} options are true by search`);
  else if (right[0] !== p.answer.correct) problems.push(`search says ${right[0]}, answer says ${p.answer.correct}`);
  // the picture shows the graph that was searched
  const v = p.display.blocks.find((b) => b.type === 'visual');
  const shown = v && v.type === 'visual' ? v.visual : null;
  const shownEdges = shown?.kind === 'graph' ? shown.edges : shown?.kind === 'bridges' ? shown.bridges.map((b) => [b.a, b.b]) : [];
  if (JSON.stringify(shownEdges) !== JSON.stringify(g.edges)) problems.push('the picture is not the graph searched');
  // a stroke never needs to visit a region with no bridges, but the town must not have one
  if (h.source === 'map' && degreesOf(g).some((d) => d === 0)) problems.push('a piece of land has no bridge');
  return problems;
}
