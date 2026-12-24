/** Screen-reader text for one-stroke drawings and bridge maps: every line or bridge, and the counts when shown. */
import type { BridgesVisual, CalendarVisual, ClockVisual, GraphVisual, LightsVisual } from '../types';
import { dial, mirror } from './clock';
import { MONTHS, WEEKDAYS } from './calendar';
import { MAPS } from '../content/onestroke';

/** Lines as they stand after a rubbed-out or added line. */
export function graphLines(v: GraphVisual): [number, number][] {
  const kept = v.edges.filter((_, i) => i !== v.removed);
  return v.added ? [...kept, v.added] : kept;
}

export function bridgeList(v: BridgesVisual): { a: number; b: number; slot: number }[] {
  const kept = v.bridges.filter((_, i) => i !== v.removed);
  return v.added ? [...kept, v.added] : kept;
}

function counts(n: number, lines: [number, number][]): number[] {
  const d = new Array(n).fill(0);
  for (const [a, b] of lines) {
    d[a]++;
    d[b]++;
  }
  return d;
}

export function graphDegrees(v: GraphVisual): number[] {
  return counts(v.nodes.length, graphLines(v));
}

export function bridgeDegrees(v: BridgesVisual): number[] {
  return counts(
    MAPS[v.layout].regions.length,
    bridgeList(v).map((b) => [b.a, b.b]),
  );
}

const withOdd = (label: string, d: number) => `${label} ${d}${d % 2 ? ' (odd)' : ''}`;

export function describeGraph(v: GraphVisual): string {
  const L = (i: number) => v.nodes[i].label;
  const lines = v.edges.map(([a, b], i) => (i === v.removed ? null : `${L(a)}–${L(b)}`)).filter(Boolean);
  let s = `A drawing with ${v.nodes.length} points and ${lines.length} lines: ${lines.join(', ')}.`;
  if (v.removed !== undefined) s += ` The line ${L(v.edges[v.removed][0])}–${L(v.edges[v.removed][1])} is rubbed out.`;
  if (v.added) s += ` A new line ${L(v.added[0])}–${L(v.added[1])} is drawn.`;
  if (v.degrees) {
    const d = graphDegrees(v);
    const order = v.nodes.map((n, i) => ({ n, i })).sort((a, b) => a.n.label.localeCompare(b.n.label));
    s += ` Lines at each point: ${order.map(({ n, i }) => withOdd(n.label, d[i])).join(', ')}.`;
  }
  return s;
}

export function describeBridges(v: BridgesVisual): string {
  const spec = MAPS[v.layout];
  const name = (i: number) => String.fromCharCode(65 + i);
  const regions = spec.regions.map((r, i) => `${r.name} (${name(i)})`).join(', ');
  const parts = v.bridges.map((b, i) => (i === v.removed ? `bridge ${i + 1} (${name(b.a)}–${name(b.b)}) is taken down` : `bridge ${i + 1} joins ${name(b.a)} and ${name(b.b)}`));
  let s = `A river town: ${regions}. ${parts.length} bridges: ${parts.join('; ')}.`;
  if (v.added) s += ` A new bridge joins ${name(v.added.a)} and ${name(v.added.b)}.`;
  if (v.degrees) {
    const d = bridgeDegrees(v);
    s += ` Bridges on each piece of land: ${spec.regions.map((_, i) => withOdd(name(i), d[i])).join(', ')}.`;
  }
  return s;
}

/** "A clock showing 3:40." / "A clock seen in a mirror: the numbers read backwards and the hands appear to show 2:35." */
export function describeClock(v: ClockVisual): string {
  if (v.mirror) return `A clock seen in a mirror: the numbers read backwards and the hands appear to show ${dial(mirror(v.minutes))}.`;
  return `A clock showing ${dial(v.minutes)}.${v.showAngle ? ' The smaller angle between the hands is shaded.' : ''}`;
}

/** "January 2033: 31 days, starting on a Saturday. Sunday: the 2nd, 9th, 16th, 23rd and 30th." */
export function describeCalendar(v: CalendarVisual): string {
  const ord = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
  const groups = new Map<string, number[]>();
  for (const m of v.marks) groups.set(m.label, [...(groups.get(m.label) ?? []), m.day]);
  const marked = [...groups].map(([label, ds]) => `${label.charAt(0).toUpperCase() + label.slice(1)}: the ${ds.map(ord).join(', ').replace(/, ([^,]+)$/, ' and $1')}.`);
  return `${MONTHS[v.month - 1]} ${v.year}: ${v.days} days, starting on a ${WEEKDAYS[v.first]}.${marked.length ? ` ${marked.join(' ')}` : ''}`;
}

export function describeScale(v: import('../types').ScaleVisual): string {
  const side = (cs: number[]) => (cs.length ? `coin${cs.length === 1 ? '' : 's'} ${cs.join(', ')}` : 'nothing');
  const tilt = v.tilt === 'level' ? 'the pans balance' : v.tilt === 'left' ? 'the left pan goes down' : 'the right pan goes down';
  return `${v.title ? `${v.title}: ` : ''}${side(v.left)} on the left, ${side(v.right)} on the right — ${tilt}.`;
}

export function describeGears(v: import('../types').GearsVisual): string {
  const word = { mesh: 'meshes with', open: 'is joined by an open belt to', crossed: 'is joined by a crossed belt to', axle: 'shares an axle with' } as const;
  const parts = v.gears.map((g, i) => `gear ${g.name} has ${g.teeth} teeth${v.turns[i] ? ` and turns ${v.turns[i] === 'cw' ? 'clockwise' : v.turns[i] === 'acw' ? 'anticlockwise' : 'nowhere — it jams'}` : ''}${v.speeds?.[i] ? ` at ${v.speeds[i]}` : ''}`);
  const links = v.links.map((l) => `${v.gears[l.a].name} ${word[l.kind]} ${v.gears[l.b].name}`);
  return `Gears: ${parts.join('; ')}. ${links.join('; ')}.`;
}

export function describeBoard(v: import('../types').BoardVisual): string {
  const name = (i: number) => `${'ABCDEFGHIJ'[i % v.cols]}${v.rows - Math.floor(i / v.cols)}`;
  const shadedCount = Array.from({ length: v.rows * v.cols }, (_, i) => i).filter((i) => !v.removed.includes(i) && (Math.floor(i / v.cols) + (i % v.cols)) % 2 === 1).length;
  const total = v.rows * v.cols - v.removed.length;
  return `A ${v.cols} by ${v.rows} chequered board, columns A to ${'ABCDEFGHIJ'[v.cols - 1]} and rows 1 to ${v.rows} from the bottom. Removed: ${v.removed.length ? v.removed.map(name).join(', ') : 'none'}. ${shadedCount} shaded and ${total - shadedCount} white squares remain.${v.dominoes ? ` Dominoes: ${v.dominoes.map(([a, b]) => `${name(a)}–${name(b)}`).join(', ')}.` : ''}${v.marked?.length ? ` ${v.markLabel ?? 'Marked'}: ${v.marked.map(name).join(', ')}.` : ''}`;
}

export function describeIllusion(v: import('../types').IllusionVisual): string {
  const what: Record<typeof v.type, string> = {
    'muller-lyer': 'Two horizontal lines: line A has arrowheads pointing inwards at both ends, line B has fins pointing outwards.',
    ebbinghaus: 'Two circles: circle A is surrounded by large circles, circle B by small circles.',
    ponzo: 'Two converging rails, like a railway going into the distance, with two horizontal bars across them: bar A near the top where the rails are close, bar B near the bottom.',
    delboeuf: 'Two dots, each inside a ring: dot A sits in a ring that fits it closely, dot B in a much wider ring.',
    'vertical-horizontal': 'An upside-down T: line A lies flat, line B stands up from its middle.',
  };
  const unit = v.type === 'ebbinghaus' || v.type === 'delboeuf' ? 'diameter' : 'length';
  return `${what[v.type]}${v.measure ? ` Measured: A has ${unit} ${(v.type === 'ebbinghaus' || v.type === 'delboeuf' ? 2 : 1) * v.a}, B has ${unit} ${(v.type === 'ebbinghaus' || v.type === 'delboeuf' ? 2 : 1) * v.b}.` : ''}`;
}

export const VENN_REGIONS: Record<number, string[]> = {
  2: ['only A', 'only B', 'both', 'neither'],
  3: ['only A', 'only B', 'only C', 'A and B only', 'A and C only', 'B and C only', 'all three', 'none'],
};
export function describeVenn(v: import('../types').VennVisual): string {
  const names = VENN_REGIONS[v.sets.length].map((r) => r.replace(/\b([ABC])\b/g, (m) => v.sets['ABC'.indexOf(m)]));
  const filled = v.counts ? names.map((n, i) => `${n}: ${v.counts![i] ?? '?'}`).join('; ') : '';
  const asked = v.askRegions?.length ? ` The question asks about ${v.askRegions.map((i) => names[i]).join(' and ')} together.` : v.ask !== undefined ? ` The question asks about the region “${names[v.ask]}”.` : '';
  if (v.marks) {
    const empty = names.filter((_, i) => v.marks![i] === 'empty');
    const some = names.filter((_, i) => v.marks![i] === 'some');
    return `A Venn diagram of ${v.sets.join(', ')}.${empty.length ? ` Ruled out (shaded): ${empty.join('; ')}.` : ' Nothing is ruled out.'}${some.length ? ` Someone must be in: ${some.join('; ')}.` : ''}`;
  }
  return `A Venn diagram of ${v.sets.length} overlapping groups — ${v.sets.join(', ')} — inside a box for everyone asked.${filled ? ` ${filled}.` : ''}${asked}`;
}

/** "4 by 4 board of lights. Row 1: on, off, on, pressed once, off. …" */
export function describeLights(v: LightsVisual): string {
  const three = v.cells.includes('o');
  const state = (x: string) => (x === '.' ? 'off' : x === 'o' ? 'dim' : three ? 'bright' : 'on');
  const cell = (i: number) => {
    const n = v.presses?.[i] ?? 0;
    const tag = v.tags?.find((t) => t.cell === i);
    return `${state(v.cells[i])}${n ? (n === 1 ? ' and pressed' : n === 2 ? ' and pressed twice' : ` and pressed ${n} times`) : ''}${tag ? ` (marked ${tag.text})` : ''}`;
  };
  const rows = Array.from({ length: v.rows }, (_, r) => `Row ${r + 1}: ${Array.from({ length: v.cols }, (_, c) => cell(r * v.cols + c)).join(', ')}.`);
  return `${v.rows} by ${v.cols} board of lights. ${rows.join(' ')}`;
}
