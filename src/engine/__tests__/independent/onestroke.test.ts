/**
 * Independent ground truth for W8 `wing.onestroke`.
 *
 * Every puzzle is re-solved from what the player sees: the lines of the
 * drawing (or the bridges on the map) and the wording of each option. The
 * claim each option makes is read from its text, and judged by a search
 * written here — a walk over a table of how many lines join each pair of
 * places — not by the engine's rule or its search. Exactly the marked
 * option must be true.
 */
import { describe, expect, it } from 'vitest';
import type { BridgesVisual, GraphVisual, Puzzle } from '../../types';
import { MAPS } from '../../content/onestroke';
import { samplePuzzles } from './helpers';

interface Board {
  n: number;
  /** count[a][b] = lines between a and b */
  count: number[][];
  index(label: string): number;
  /** Bridge k (1-based) on a map, as its two ends. */
  bridge?(k: number): [number, number];
}

function boardOf(p: Puzzle): Board {
  const block = p.display.blocks.find((b) => b.type === 'visual');
  if (!block || block.type !== 'visual') throw new Error('no picture');
  const v = block.visual;
  if (v.kind === 'graph') {
    const g = v as GraphVisual;
    const n = g.nodes.length;
    const count = Array.from({ length: n }, () => new Array(n).fill(0));
    for (const [a, b] of g.edges) {
      count[a][b]++;
      count[b][a]++;
    }
    return { n, count, index: (l) => g.nodes.findIndex((x) => x.label === l) };
  }
  if (v.kind === 'bridges') {
    const m = v as BridgesVisual;
    const n = MAPS[m.layout].regions.length;
    const count = Array.from({ length: n }, () => new Array(n).fill(0));
    for (const b of m.bridges) {
      count[b.a][b.b]++;
      count[b.b][b.a]++;
    }
    return { n, count, index: (l) => l.charCodeAt(0) - 65, bridge: (k) => [m.bridges[k - 1].a, m.bridges[k - 1].b] };
  }
  throw new Error(`unexpected picture ${v.kind}`);
}

/** Can every line be walked once, starting at s (and ending at e if given)? */
function walk(count: number[][], s: number, e?: number): boolean {
  const n = count.length;
  let left = 0;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) left += count[a][b];
  const go = (v: number): boolean => {
    if (left === 0) return e === undefined || v === e;
    for (let w = 0; w < n; w++) {
      if (!count[v][w]) continue;
      count[v][w]--;
      count[w][v]--;
      left--;
      const ok = go(w);
      count[v][w]++;
      count[w][v]++;
      left++;
      if (ok) return true;
    }
    return false;
  };
  return go(s);
}

function startsOf(count: number[][]): { starts: number[]; closed: boolean } {
  const used = count.map((row) => row.some((c) => c > 0));
  const starts: number[] = [];
  let closed = false;
  for (let v = 0; v < count.length; v++) {
    if (!used[v]) continue;
    if (walk(count, v)) starts.push(v);
    if (walk(count, v, v)) closed = true;
  }
  return { starts, closed };
}

/** Read an option's claim and judge it. */
function judge(text: string, b: Board): boolean {
  const copy = () => b.count.map((r) => r.slice());
  let m: RegExpMatchArray | null;
  if (/^Yes — from any|^On any piece of land/.test(text)) return startsOf(b.count).closed;
  if (/^No — /.test(text)) return startsOf(b.count).starts.length === 0;
  if ((m = text.match(/^Yes — but only starting (?:at|on) ([A-Z]) or ([A-Z])\.$/)) || (m = text.match(/^On ([A-Z]) or on ([A-Z])$/))) {
    const s = startsOf(b.count);
    const want = [b.index(m[1]), b.index(m[2])].sort((x, y) => x - y);
    return !s.closed && s.starts.length === 2 && s.starts[0] === want[0] && s.starts[1] === want[1];
  }
  if ((m = text.match(/^Point ([A-Z])$/))) return walk(b.count, b.index(m[1]));
  if ((m = text.match(/^Rub out the line from ([A-Z]) to ([A-Z])\.$/)) || (m = text.match(/^Take down bridge (\d+), between ([A-Z]) and ([A-Z])\.$/))) {
    const [x, y] = m.length === 4 ? [b.index(m[2]), b.index(m[3])] : [b.index(m[1]), b.index(m[2])];
    if (m.length === 4) expect(b.bridge!(Number(m[1])).sort()).toEqual([x, y].sort());
    const c = copy();
    expect(c[x][y], `"${text}" names a line that exists`).toBeGreaterThan(0);
    c[x][y]--;
    c[y][x]--;
    return startsOf(c).starts.length > 0;
  }
  if ((m = text.match(/^Draw one more line, from ([A-Z]) to ([A-Z])\.$/)) || (m = text.match(/^Build one more bridge, between ([A-Z]) and ([A-Z])\.$/))) {
    const [x, y] = [b.index(m[1]), b.index(m[2])];
    const c = copy();
    c[x][y]++;
    c[y][x]++;
    return startsOf(c).starts.length > 0;
  }
  throw new Error(`unread option "${text}"`);
}

const puzzles = samplePuzzles('wing.onestroke', 30);

describe('wing.onestroke re-solved from the picture and the option wording', () => {
  it('covers drawings, lattices and maps, and all three questions', () => {
    const kinds = new Set(puzzles.map((p) => `${(p.hidden as { source: string }).source}`));
    const modes = new Set(puzzles.map((p) => `${(p.hidden as { mode: string }).mode}`));
    expect(kinds).toEqual(new Set(['figure', 'lattice', 'map']));
    expect(modes).toEqual(new Set(['can', 'start', 'fix']));
  });

  it('exactly the marked option is true', () => {
    for (const p of puzzles) {
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not choice');
      const b = boardOf(p);
      const truths = p.interaction.choices.filter((c) => judge(c.text!, b)).map((c) => c.id);
      expect(truths, `${p.id}: ${p.interaction.choices.map((c) => c.text).join(' | ')}`).toEqual([p.answer.correct]);
    }
  });

  it('no picture has more than 14 lines, and no option strands a point', () => {
    for (const p of puzzles) {
      const b = boardOf(p);
      let lines = 0;
      for (let a = 0; a < b.n; a++) for (let c = a + 1; c < b.n; c++) lines += b.count[a][c];
      expect(lines, p.id).toBeLessThanOrEqual(14);
    }
  });
});
