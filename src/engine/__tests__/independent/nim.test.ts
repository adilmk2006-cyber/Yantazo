/**
 * Independent ground truth for G1 take-away games (`game.nim`). Its own
 * whole-tree search (positions as strings, its own move generator), with
 * nothing from the engine; each puzzle is read from its prompt (heaps, rules)
 * and its options.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));

interface G {
  kind: 'nim' | 'misere' | 'subtract' | 'wythoff';
  k: number;
}
type Mv = { heaps: number[]; take: number };

function next(g: G, hs: number[]): { mv: Mv; to: number[] }[] {
  const out: { mv: Mv; to: number[] }[] = [];
  for (let i = 0; i < hs.length; i++)
    for (let t = 1; t <= (g.kind === 'subtract' ? Math.min(g.k, hs[i]) : hs[i]); t++) out.push({ mv: { heaps: [i], take: t }, to: hs.map((h, j) => (j === i ? h - t : h)) });
  if (g.kind === 'wythoff') for (let t = 1; t <= Math.min(hs[0], hs[1]); t++) out.push({ mv: { heaps: [0, 1], take: t }, to: [hs[0] - t, hs[1] - t] });
  return out;
}
const seen = new Map<string, boolean>();
function moverWins(g: G, hs: number[]): boolean {
  const key = `${g.kind}${g.k}:${hs.join('.')}`;
  if (seen.has(key)) return seen.get(key)!;
  const ns = next(g, hs);
  const r = ns.length === 0 ? g.kind === 'misere' : ns.some((n) => !moverWins(g, n.to));
  seen.set(key, r);
  return r;
}

function read(p: Puzzle): { g: G; hs: number[]; item: string } {
  const t = p.prompt;
  const one = /There is one \w+ of (\d+) (\w+)\./.exec(t);
  const hs = one ? [Number(one[1])] : [...t.matchAll(/([A-D]) has (\d+)/g)].map((m) => Number(m[2]));
  const item = one ? one[2] : /\w+s of (\w+):/.exec(t)![1];
  const k = /1 to (\d+)/.exec(t);
  const kind: G['kind'] = /same number from both/.test(t) ? 'wythoff' : k ? 'subtract' : /LOSES/.test(t) ? 'misere' : 'nim';
  return { g: { kind, k: k ? Number(k[1]) : 0 }, hs, item };
}
/** Parse "take 2 counters from pile B", "remove 1 matchstick", "take 3 coins from both rows". */
function parseMove(text: string): Mv {
  const m = /(?:take|remove) (\d+) \w+(?: from (?:both \w+|\w+ ([A-D])))?$/i.exec(text.trim())!;
  const take = Number(m[1]);
  if (/from both/.test(text)) return { heaps: [0, 1], take };
  return { heaps: [m[2] ? 'ABCD'.indexOf(m[2]) : 0], take };
}
const after = (hs: number[], mv: Mv) => hs.map((h, i) => (mv.heaps.includes(i) ? h - mv.take : h));

function check(p: Puzzle) {
  const { g, hs } = read(p);
  expect(hs.length).toBeGreaterThan(0);
  expect(p.prompt).toMatch(/play perfectly/);
  const first = moverWins(g, hs);
  const good = next(g, hs).filter((n) => !moverWins(g, n.to));
  if (p.answer.type === 'number') {
    expect(p.prompt).toMatch(/How many different first moves win/);
    expect(p.answer.value).toBe(good.length);
    return;
  }
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.answer.correct;
  for (const c of p.interaction.choices) {
    const text = c.text!;
    let right: boolean;
    if (/^The second player/.test(text)) right = !first;
    else {
      const mv = parseMove(text.replace(/^The first player, by starting: /, ''));
      const to = after(hs, mv);
      expect(
        to.every((h) => h >= 0),
        text,
      ).toBe(true);
      right = !moverWins(g, to);
      if (!right && c.id !== correct) {
        // the reason's reply must really win for the opponent
        const reason = p.explanation.alternatives.find((a) => a.choiceId === c.id)!.reason;
        const reply = /your opponent can ((?:take|remove) \d+ \w+(?: from (?:both \w+|\w+ [A-D]))?)/.exec(reason);
        expect(reply, reason).toBeTruthy();
        expect(moverWins(g, after(to, parseMove(reply![1]))), reason).toBe(false);
      }
    }
    expect(right, `${p.id}: ${text}`).toBe(c.id === correct);
  }
  if (/Exactly one first move wins/.test(p.prompt)) expect(good.length).toBe(1);
}

describe('game.nim — independent check', () => {
  const puzzles = samplePuzzles('game.nim', PER_TIER, 'ind-nim');
  it('samples every tier, variant and question', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    const kinds = new Set(puzzles.map((p) => read(p).g.kind));
    expect([...kinds].sort()).toEqual(['misere', 'nim', 'subtract', 'wythoff']);
    expect(puzzles.some((p) => p.answer.type === 'number')).toBe(true);
    expect(puzzles.some((p) => /Who wins/.test(p.prompt))).toBe(true);
    expect(puzzles.some((p) => /Exactly one/.test(p.prompt))).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
