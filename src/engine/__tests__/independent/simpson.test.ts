/**
 * Independent ground truth for W14 Simpson's paradox (`wing.simpson`).
 *
 * Reads what the player sees — the table ("a of b" cells, rows headed by
 * name), the statements and the question — recounts every row, and compares
 * the rates with BigInt cross-multiplication (no engine code). Then:
 *  - the marked option is the one the recount gives, for every question;
 *  - every "a of b = p%" anywhere in the puzzle is a real cell or row total
 *    with its percentage right, and every "a × b = c" in the working is
 *    right;
 *  - across the sample, reversals and non-reversals both occur at the tiers
 *    that ask about the overall figures, so "it always reverses" is no cue.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 2));

type C = [number, number];
const cmp = (a: C, b: C) => {
  const l = BigInt(a[0]) * BigInt(b[1]);
  const r = BigInt(b[0]) * BigInt(a[1]);
  return l > r ? 1 : l < r ? -1 : 0;
};

function read(p: Puzzle) {
  const table = p.display.blocks.find((b) => b.type === 'table');
  if (!table || table.type !== 'table') throw new Error(`${p.id}: no table`);
  const rows = new Map(
    table.rows.map((r) => [
      r[0],
      r.slice(1).map((c) => {
        const m = /^(\d+) of (\d+)(?: \((\d+(?:\.\d)?)%\))?$/.exec(c);
        if (!m) throw new Error(`${p.id}: unread cell “${c}”`);
        if (m[3]) expect(Number(m[3]), `${c}`).toBe(Number(((100 * Number(m[1])) / Number(m[2])).toFixed(0)));
        return [Number(m[1]), Number(m[2])] as C;
      }),
    ]),
  );
  const total = (name: string): C => {
    const r = rows.get(name)!;
    return [r[0][0] + r[1][0], r[0][1] + r[1][1]];
  };
  const statements = p.display.blocks.find((b) => b.type === 'statements');
  return { names: [...rows.keys()], rows, total, statements: statements?.type === 'statements' ? statements.items.map((x) => x.text) : [] };
}

describe('wing.simpson — independent check', () => {
  const sample = samplePuzzles('wing.simpson', PER_TIER, 'ind-sim');

  it.each(sample.map((p) => [p.id, p] as const))('%s: the marked option is what the recount gives', (_, p) => {
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice puzzle');
    const { names, rows, total, statements } = read(p);
    expect(names).toHaveLength(2);
    const correctId = p.answer.correct;
    const marked = p.interaction.choices.find((c) => c.id === correctId)!.text!;
    const [A, B] = names;
    const g1 = cmp(rows.get(A)![0], rows.get(B)![0]);
    const g2 = cmp(rows.get(A)![1], rows.get(B)![1]);
    const all = cmp(total(A), total(B));
    expect([g1, g2, all], 'no ties').not.toContain(0);
    const q = p.prompt;
    if (/for both .* and .*\?$/.test(q) && /^Which /.test(q)) {
      // which is better in both groups?
      expect(marked).toBe(g1 === g2 ? (g1 > 0 ? A : B) : 'Neither: each is better in one group');
    } else if (/overall, counting all/.test(q)) {
      expect(marked).toBe(all > 0 ? A : B);
    } else if (/Why\?$/.test(q)) {
      const m = /^(\S+) has the higher .* for both .*, yet (\S+) has the higher .* overall\. Why\?$/.exec(q)!;
      const [better, overallWinner] = [m[1], m[2]];
      const s = (x: string, y: string) => cmp(rows.get(x)![0], rows.get(y)![0]) > 0 && cmp(rows.get(x)![1], rows.get(y)![1]) > 0;
      expect(s(better, overallWinner), 'the prompt is true: better in both').toBe(true);
      expect(cmp(total(overallWinner), total(better)), 'and worse overall').toBe(1);
      // the case-mix answer names the one with the bigger share of the hard group
      const share = (x: string): C => [rows.get(x)![1][1], total(x)[1]];
      expect(cmp(share(better), share(overallWinner)), 'it had more of the hard group').toBe(1);
      expect(marked.startsWith(`${better} `)).toBe(true);
    } else {
      // two statements
      expect(statements).toHaveLength(2);
      const m1 = /^(\S+) has a higher .* than (\S+) for both .*\.$/.exec(statements[0])!;
      const m2 = /^(\S+) has a higher .* than (\S+) overall\.$/.exec(statements[1])!;
      const t1 = cmp(rows.get(m1[1])![0], rows.get(m1[2])![0]) > 0 && cmp(rows.get(m1[1])![1], rows.get(m1[2])![1]) > 0;
      const t2 = cmp(total(m2[1]), total(m2[2])) > 0;
      expect(marked).toBe(t1 && t2 ? 'Both are true here.' : t1 ? 'Only statement 1 is true here.' : t2 ? 'Only statement 2 is true here.' : 'Neither is true here.');
      const wrongIdea = p.interaction.choices.find((c) => /^No — being better in both groups/.test(c.text!));
      expect(wrongIdea, 'the classic misconception is always offered').toBeTruthy();
    }
  });

  it.each(sample.map((p) => [p.id, p] as const))('%s: every figure quoted is a real count, and every product is right', (_, p) => {
    const { rows, names, total } = read(p);
    const real = new Set<string>();
    for (const name of names) {
      for (const c of rows.get(name)!) real.add(`${c[0]}/${c[1]}`);
      const t = total(name);
      real.add(`${t[0]}/${t[1]}`);
    }
    const texts = [...p.explanation.steps, ...p.explanation.alternatives.map((a) => a.reason)];
    for (const text of texts) {
      for (const m of text.matchAll(/(\d+) of (\d+) = (\d+(?:\.\d)?)%/g)) {
        expect(real.has(`${m[1]}/${m[2]}`), `${m[0]} in “${text}”`).toBe(true);
        const p1 = (100 * Number(m[1])) / Number(m[2]);
        expect([Number(p1.toFixed(0)), Number(p1.toFixed(1))], m[0]).toContain(Number(m[3]));
      }
      for (const m of text.matchAll(/(\d+) × (\d+) = (\d+)/g)) expect(Number(m[1]) * Number(m[2]), m[0]).toBe(Number(m[3]));
    }
  });

  it('reversals and non-reversals both occur wherever the overall figures are asked about', () => {
    for (const d of [2, 3, 4]) {
      const kinds = new Set(
        sample
          .filter((p) => p.difficulty === d)
          .map((p) => {
            const { names, rows, total } = read(p);
            const [A, B] = names;
            const g1 = cmp(rows.get(A)![0], rows.get(B)![0]);
            const g2 = cmp(rows.get(A)![1], rows.get(B)![1]);
            return g1 === g2 ? (cmp(total(A), total(B)) === g1 ? 'holds' : 'reverses') : 'split';
          }),
      );
      expect(kinds.has('reverses'), `tier ${d} reversals`).toBe(true);
      expect(kinds.has('holds') || kinds.has('split'), `tier ${d} non-reversals`).toBe(true);
    }
  });
});
