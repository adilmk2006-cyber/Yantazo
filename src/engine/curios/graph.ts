/**
 * W8 — graphs for one-stroke drawings and bridge walks.
 *
 * A graph is a number of points and a list of lines (multi-lines allowed,
 * for several bridges between the same two pieces of land). Two kinds of
 * answer live here and are compared against each other:
 *  - the rule: count the odd points and check the lines hang together
 *    (Euler 1736) — what the generator and the explanation use;
 *  - a search: depth-first, line by line, that actually traces a stroke —
 *    what `verify()` uses, so the rule is never checked against itself.
 */
export interface Graph {
  n: number;
  edges: readonly (readonly [number, number])[];
}

export type StrokeKind = 'circuit' | 'path' | 'none';

export function degreesOf(g: Graph): number[] {
  const d = new Array(g.n).fill(0);
  for (const [a, b] of g.edges) {
    d[a]++;
    d[b]++;
  }
  return d;
}

export function oddPoints(g: Graph): number[] {
  return degreesOf(g)
    .map((d, i) => (d % 2 === 1 ? i : -1))
    .filter((i) => i >= 0);
}

/** Are all the lines in one piece (points with no line are ignored)? */
export function linesConnected(g: Graph): boolean {
  if (!g.edges.length) return true;
  const adj: number[][] = Array.from({ length: g.n }, () => []);
  for (const [a, b] of g.edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  const seen = new Set<number>([g.edges[0][0]]);
  const stack = [g.edges[0][0]];
  while (stack.length) {
    const v = stack.pop()!;
    for (const w of adj[v]) if (!seen.has(w)) seen.add(w), stack.push(w);
  }
  return g.edges.every(([a]) => seen.has(a));
}

/** The odd-point rule: a closed tour, a stroke between the two odd points, or nothing. */
export function strokeKind(g: Graph): StrokeKind {
  if (!linesConnected(g)) return 'none';
  const odd = oddPoints(g).length;
  return odd === 0 ? 'circuit' : odd === 2 ? 'path' : 'none';
}

/**
 * Search for a stroke that uses every line exactly once, starting at
 * `start` (and, if `end` is given, finishing there). Returns the points in
 * order and the lines used, or null. Plain backtracking over lines.
 */
export function traceStroke(g: Graph, start: number, end?: number): { points: number[]; lines: number[] } | null {
  const used = new Array(g.edges.length).fill(false);
  const points = [start];
  const lines: number[] = [];
  const go = (v: number): boolean => {
    if (lines.length === g.edges.length) return end === undefined || v === end;
    // two unused lines between the same pair of points are interchangeable: try one of them only
    const tried = new Set<number>();
    for (let e = 0; e < g.edges.length; e++) {
      if (used[e]) continue;
      const [a, b] = g.edges[e];
      if (a !== v && b !== v) continue;
      const w = a === v ? b : a;
      if (tried.has(w)) continue;
      tried.add(w);
      used[e] = true;
      points.push(w);
      lines.push(e);
      if (go(w)) return true;
      used[e] = false;
      points.pop();
      lines.pop();
    }
    return false;
  };
  return go(start) ? { points, lines } : null;
}

/** By search alone: which points a stroke can start from, and whether a closed tour exists. */
export function searchStrokes(g: Graph): { starts: number[]; closed: boolean } {
  const deg = degreesOf(g);
  const starts: number[] = [];
  let closed = false;
  for (let v = 0; v < g.n; v++) {
    if (!deg[v]) continue;
    if (traceStroke(g, v)) starts.push(v);
    if (!closed && traceStroke(g, v, v)) closed = true;
  }
  return { starts, closed };
}

export function withoutEdge(g: Graph, e: number): Graph {
  return { n: g.n, edges: g.edges.filter((_, i) => i !== e) };
}

export function withEdge(g: Graph, a: number, b: number): Graph {
  return { n: g.n, edges: [...g.edges, [a, b] as const] };
}
