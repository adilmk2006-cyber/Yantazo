/** Screen-reader text for one-stroke drawings and bridge maps: every line or bridge, and the counts when shown. */
import type { BridgesVisual, GraphVisual } from '../types';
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
