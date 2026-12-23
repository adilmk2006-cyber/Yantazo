/**
 * Independent ground truth for W24 (`wing.venn`): every number is read from
 * the survey text, and the regions are found by brute force — every split of
 * the people into the 4 (or 8) regions that matches every stated total —
 * which also proves the totals pin the asked quantity down.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle, VennVisual } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

function check(p: Puzzle) {
  const v = (p.display.blocks[0] as { visual: VennVisual }).visual;
  const lines = (p.display.blocks[1] as { items: string[] }).items;
  expect(p.prompt).not.toContain(lines[1]); // the prompt does not repeat the survey
  const num = (re: RegExp) => {
    const l = lines.find((x) => re.test(x));
    return l ? Number(/^(\d+)/.exec(l)![1]) : undefined;
  };
  const N = num(/were asked/)!;
  const g = v.sets;
  const word = (s: string) => new RegExp(`\\b${s.toLowerCase()}\\b`, 'i');
  const single = (s: string) => num(new RegExp(`^\\d+ (belong to|speak|have|play) (?!both)(the |a |)${s}( club)?\\.$`, 'i'));
  const pair = (a: string, b: string) => {
    const l = lines.find((x) => /both/.test(x) && word(a).test(x) && word(b).test(x));
    return l ? Number(/^(\d+)/.exec(l)![1]) : undefined;
  };
  const neither = num(/neither/);
  const E2 = num(/exactly two/);
  const T = num(/all three/);
  const three = g.length === 3;
  const totals = g.map((s) => single(s)!);
  // brute force all region splits consistent with the totals
  const sols: number[][] = [];
  if (!three) {
    for (let ab = 0; ab <= N; ab++) {
      const oa = totals[0] - ab;
      const ob = totals[1] - ab;
      const nn = N - oa - ob - ab;
      if (oa < 0 || ob < 0 || nn < 0) continue;
      const pAB = pair(g[0], g[1]);
      if (pAB !== undefined && ab !== pAB) continue;
      if (neither !== undefined && nn !== neither) continue;
      sols.push([oa, ob, ab, nn]);
    }
  } else {
    const [pAB, pAC, pBC] = [pair(g[0], g[1]), pair(g[0], g[2]), pair(g[1], g[2])];
    for (let t = 0; t <= Math.min(...totals); t++)
      for (let ab = 0; ab + t <= Math.min(totals[0], totals[1]); ab++)
        for (let ac = 0; ac + t + ab <= totals[0]; ac++)
          for (let bc = 0; bc + t + ab <= totals[1] && bc + t + ac <= totals[2]; bc++) {
            const oa = totals[0] - ab - ac - t;
            const ob = totals[1] - ab - bc - t;
            const oc = totals[2] - ac - bc - t;
            const nn = N - oa - ob - oc - ab - ac - bc - t;
            if (oa < 0 || ob < 0 || oc < 0 || nn < 0) continue;
            if (T !== undefined && t !== T) continue;
            if (pAB !== undefined && ab + t !== pAB) continue;
            if (pAC !== undefined && ac + t !== pAC) continue;
            if (pBC !== undefined && bc + t !== pBC) continue;
            if (E2 !== undefined && ab + ac + bc !== E2) continue;
            sols.push([oa, ob, oc, ab, ac, bc, t, nn]);
          }
  }
  expect(sols.length).toBeGreaterThan(0);
  const askOf = (r: number[]) => {
    const q = p.prompt;
    if (/neither group\?$|none of the three groups\?$/.test(q)) return r[r.length - 1];
    if (/exactly one of the two/.test(q)) return r[0] + r[1];
    if (/exactly one of the three/.test(q)) return r[0] + r[1] + r[2];
    if (/in both groups\?$/.test(q)) return r[2];
    if (/but not/.test(q) && !three) return r[0];
    if (/only — neither of the other two/.test(q)) return r[0];
    if (/and .* but not/.test(q)) return r[3];
    throw new Error(`unknown question: ${q}`);
  };
  const answers = new Set(sols.map(askOf));
  expect(answers.size, 'the totals pin the answer down').toBe(1);
  if (p.answer.type !== 'number') throw new Error('not a number');
  expect(p.answer.value).toBe([...answers][0]);
  // the answer picture's regions are one of the consistent splits
  const ans = p.explanation.answerVisual as VennVisual;
  expect(sols.some((s) => s.join() === ans.counts!.join())).toBe(true);
}

describe('wing.venn — independent check', () => {
  const puzzles = samplePuzzles('wing.venn', PER_TIER, 'ind-venn');
  it('samples every tier', () => expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4));
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
