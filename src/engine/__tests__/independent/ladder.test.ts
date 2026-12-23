/**
 * Independent ground truth for W17 word ladders (`wing.ladder`). The word
 * list is data from the dictionary; everything else is separate: the graph
 * comes from comparing every pair of words, distances from a plain queue,
 * and shortest ladders from a depth-limited search pruned by the distance to
 * the end. Each puzzle is read from its prompt, interaction, options and
 * explanation.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { dictionary } from '../../content/dictionary';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));
const MONTHS_DAYS = /^(january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?$/;

const adj = new Map<number, Map<string, string[]>>();
function graphOf(len: number): Map<string, string[]> {
  const g0 = adj.get(len);
  if (g0) return g0;
  const d = dictionary();
  const heads = new Set(d.heads);
  const words = [...d.all].filter((w) => w.length === len && /^[a-z]+$/.test(w) && w !== 'i' && (!MONTHS_DAYS.test(w) || heads.has(w) || d.baseOf.has(w)));
  const g = new Map<string, string[]>(words.map((w) => [w, []]));
  for (let x = 0; x < words.length; x++)
    for (let y = x + 1; y < words.length; y++) {
      let diff = 0;
      for (let k = 0; k < len && diff < 2; k++) if (words[x][k] !== words[y][k]) diff++;
      if (diff === 1) {
        g.get(words[x])!.push(words[y]);
        g.get(words[y])!.push(words[x]);
      }
    }
  adj.set(len, g);
  return g;
}
function bfs(from: string): Map<string, number> {
  const g = graphOf(from.length);
  const dist = new Map([[from, 0]]);
  const queue = [from];
  for (let h = 0; h < queue.length; h++) for (const x of g.get(queue[h]) ?? []) if (!dist.has(x)) (dist.set(x, dist.get(queue[h])! + 1), queue.push(x));
  return dist;
}
function allShortest(from: string, to: string): string[][] {
  const g = graphOf(from.length);
  const toEnd = bfs(to);
  const n = toEnd.get(from);
  if (n === undefined) return [];
  const out: string[][] = [];
  const dfs = (path: string[]) => {
    const w = path[path.length - 1];
    if (path.length - 1 === n) {
      if (w === to) out.push([...path]);
      return;
    }
    for (const x of g.get(w)!) if (toEnd.get(x) === n - path.length && !path.includes(x)) dfs([...path, x]);
  };
  dfs([from]);
  return out;
}
const isWordHere = (w: string) => graphOf(w.length).has(w);

function check(p: Puzzle) {
  if (p.interaction.type === 'ladder') {
    const it = p.interaction;
    expect(p.prompt).toContain(it.from.toUpperCase());
    expect(p.prompt).toContain(it.to.toUpperCase());
    // the step limit in the prompt (stepping stones state the number of stones, one fewer)
    const steps = /at most (\d+) steps/.exec(p.prompt);
    const stones = /at most (\d+) stepping stones/.exec(p.prompt);
    expect(steps ? Number(steps[1]) : Number(stones![1]) + 1).toBe(it.maxSteps);
    const ladders = allShortest(it.from, it.to);
    const d = ladders[0].length - 1;
    expect(d).toBeLessThanOrEqual(it.maxSteps);
    if (p.answer.type !== 'ladder') throw new Error('no ladder');
    const ex = p.answer.example;
    expect(ex.length - 1).toBe(d);
    for (let i = 1; i < ex.length; i++) {
      expect(isWordHere(ex[i]), ex[i]).toBe(true);
      expect([...ex[i]].filter((c, k) => c !== ex[i - 1][k]).length).toBe(1);
    }
    expect(p.explanation.answer).toContain(`(${d} steps)`);
    const last = p.explanation.steps[p.explanation.steps.length - 1];
    if (ladders.length === 1) expect(last).toContain('only');
    else expect(last).toContain(`There are ${ladders.length} different`);
    return;
  }
  // must: one word after step i on every shortest ladder; options off every shortest ladder at that step
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const ends = /from ([A-Z]+) to ([A-Z]+)/.exec(p.prompt)!;
  const [a, b] = [ends[1].toLowerCase(), ends[2].toLowerCase()];
  const i = Number(/after (?:exactly )?step ?(\d+)|after exactly (\d+) steps?/.exec(p.prompt)!.slice(1).find(Boolean));
  const ladders = allShortest(a, b);
  const d = ladders[0].length - 1;
  expect(p.prompt).toMatch(new RegExp(`\\b${d}\\b`));
  const n = /There are (\d+) ways/.exec(p.prompt);
  if (n) expect(Number(n[1])).toBe(ladders.length);
  expect(ladders.length).toBeGreaterThan(1);
  const correct = p.answer.correct;
  for (const c of p.interaction.choices) {
    const x = c.text!.toLowerCase();
    const on = ladders.filter((l) => l[i] === x).length;
    if (c.id === correct) expect(on, `${c.text}`).toBe(ladders.length);
    else {
      expect(on, `${c.text}`).toBe(0);
      // the reason's distances are right
      const reason = p.explanation.alternatives.find((r) => r.choiceId === c.id)!.reason;
      const da = bfs(a).get(x);
      const db = bfs(b).get(x);
      for (const m of reason.matchAll(/(\d+) steps? from ([A-Z]+)/g)) expect(Number(m[1]), reason).toBe(m[2].toLowerCase() === a ? da : db);
    }
  }
}

describe('wing.ladder — independent check', () => {
  const puzzles = samplePuzzles('wing.ladder', PER_TIER, 'ind-lad');
  it('samples every tier and both modes', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(puzzles.some((p) => p.interaction.type === 'choice')).toBe(true);
    expect(puzzles.some((p) => p.interaction.type === 'ladder')).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
