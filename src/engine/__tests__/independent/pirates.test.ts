/**
 * Independent ground truth for G3 backward induction (`game.pirates`).
 * Pirate games are read from the prompt (pirates, coins, voting rule) and
 * solved by this file's own recursion — each voter asked "would you vote yes
 * to k coins?" — and, for small games, by trying every split. Tree games are
 * read from the picture and solved by a separate recursion with the stated
 * tie rule.
 */
import { describe, expect, it } from 'vitest';
import type { GameTreeNodeV, GameTreeVisual, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(12, Math.round(Number(process.env.MV_SEEDS ?? 40) / 3));
const WORDS: Record<string, number> = { Three: 3, Four: 4, Five: 5, Six: 6 };

interface Out {
  gold: number[];
  alive: boolean[];
  amb: boolean;
}

/** Outcome when pirates first..N−1 are aboard. */
function play(N: number, coins: number, half: boolean, first: number, memo = new Map<number, Out>()): Out {
  if (memo.has(first)) return memo.get(first)!;
  const n = N - first;
  const gold = new Array(N).fill(0);
  const alive = new Array(N).fill(false).map((_, i) => i >= first);
  if (n === 1) {
    gold[first] = coins;
    const r = { gold, alive, amb: false };
    memo.set(first, r);
    return r;
  }
  const next = play(N, coins, half, first + 1, memo);
  const need = half ? Math.ceil(n / 2) : Math.floor(n / 2) + 1;
  const yesTo = (v: number, k: number) => !next.alive[v] || k > next.gold[v];
  const price = (v: number) => {
    for (let k = 0; k <= coins + 1; k++) if (yesTo(v, k)) return k;
    return Infinity;
  };
  const prices = Array.from({ length: n - 1 }, (_, i) => first + 1 + i)
    .map((v) => ({ v, k: price(v) }))
    .sort((a, b) => a.k - b.k);
  const buy = prices.slice(0, need - 1);
  const cost = buy.reduce((s, x) => s + x.k, 0);
  const edge = buy.length ? buy[buy.length - 1].k : 0;
  const amb = next.amb || (prices.length > need - 1 && need > 1 && edge > 0 && prices[need - 1].k === edge);
  let r: Out;
  if (cost <= coins) {
    buy.forEach((x) => (gold[x.v] = x.k));
    gold[first] = coins - cost;
    r = { gold, alive, amb };
  } else r = { gold: next.gold.slice(), alive: next.alive.map((a, i) => (i === first ? false : a)), amb: next.amb };
  memo.set(first, r);
  return r;
}

/** Every split at every stage (small games only). */
function brute(N: number, coins: number, half: boolean): Out {
  let next: Out | null = null;
  for (let first = N - 1; first >= 0; first--) {
    const n = N - first;
    const need = half ? Math.ceil(n / 2) : Math.floor(n / 2) + 1;
    let best: number[] | null = null;
    let count = 0;
    const rec = (left: number, i: number, acc: number[]) => {
      if (i === n - 1) {
        const plan = [...acc, left];
        let yes = 1;
        for (let j = 1; j < n; j++) if (next && (!next.alive[first + j] || plan[j] > next.gold[first + j])) yes++;
        if (n === 1 || yes >= need) {
          if (!best || plan[0] > best[0]) {
            best = plan;
            count = 1;
          } else if (plan[0] === best[0]) count++;
        }
        return;
      }
      for (let g = 0; g <= left; g++) rec(left - g, i + 1, [...acc, g]);
    };
    rec(coins, 0, []);
    const gold = new Array(N).fill(0);
    if (best) {
      (best as number[]).forEach((g, i) => (gold[first + i] = g));
      next = { gold, alive: new Array(N).fill(false).map((_, i) => i >= first), amb: count > 1 || ((next as Out | null)?.amb ?? false) };
    } else next = { gold: next!.gold.slice(), alive: next!.alive.map((a, i) => (i === first ? false : a)), amb: next!.amb };
  }
  return next!;
}

function solveTree(t: GameTreeNodeV, acceptTies: boolean | null): { pay: [number, number]; pick: Map<string, number> } {
  const pick = new Map<string, number>();
  const go = (n: GameTreeNodeV): [number, number] => {
    if (n.payoff) return n.payoff;
    const vals = n.moves!.map((m) => go(m.to));
    const p = n.player!;
    let k = 0;
    vals.forEach((v, i) => {
      if (v[p] > vals[k][p]) k = i;
      else if (v[p] === vals[k][p] && i !== k) {
        // only the ultimatum responder may be indifferent; "Accept" is move 0, "Reject" move 1
        expect(acceptTies, `a tie at ${n.id}`).not.toBeNull();
        if (!acceptTies) k = i;
      }
    });
    pick.set(n.id, k);
    return vals[k];
  };
  return { pay: go(t), pick };
}

function check(p: Puzzle) {
  const pir = /^(Three|Four|Five|Six) pirates — .* share (\d+) coins?\./.exec(p.prompt);
  if (pir) {
    const N = WORDS[pir[1]];
    const coins = Number(pir[2]);
    const half = /If at least half vote yes/.test(p.prompt);
    expect(half || /If more than half vote yes/.test(p.prompt)).toBe(true);
    expect(p.prompt).toMatch(/first, to stay alive/);
    const out = play(N, coins, half, 0);
    expect(out.amb, 'never asks an ambiguous game').toBe(false);
    if (N <= 4 && coins <= 10) {
      const b = brute(N, coins, half);
      expect(b.gold).toEqual(out.gold);
      expect(b.amb).toBe(false);
    }
    const plan = out.gold.map((g, i) => `${'ABCDEF'[i]} ${g}`).join(', ');
    if (p.answer.type === 'number') {
      const v = p.answer.value;
      if (/thrown overboard\?$/.test(p.prompt)) expect(v).toBe(out.alive.filter((a) => !a).length);
      else if (/does A keep\?$/.test(p.prompt)) expect(v).toBe(out.gold[0]);
      else {
        const who = 'ABCDEF'.indexOf(/does ([B-F]) end up with/.exec(p.prompt)![1]);
        expect(v).toBe(out.gold[who]);
      }
    } else if (p.interaction.type === 'choice' && p.answer.type === 'choice') {
      const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text;
      expect(correct).toBe(plan);
    }
    // the table's bottom row is the outcome
    const last = p.explanation.table!.rows[p.explanation.table!.rows.length - 1];
    expect(last.slice(1)).toEqual(out.gold.map((g, i) => (out.alive[i] ? String(g) : 'overboard')));
    return;
  }
  const b = p.display.blocks.find((x) => x.type === 'visual');
  if (!b || b.type !== 'visual' || b.visual.kind !== 'game-tree') throw new Error('no tree');
  const v = b.visual as GameTreeVisual;
  if (/How many coins does .* offer\?$/.test(p.prompt)) {
    const accept = /accepts when it makes no difference/.test(p.prompt);
    const s = solveTree(v.root, accept);
    if (p.answer.type !== 'number') throw new Error('not a number');
    expect(p.answer.value).toBe(s.pick.get('offer'));
    return;
  }
  const s = solveTree(v.root, null);
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
  if (/Where does the game end\?$/.test(p.prompt)) {
    let n: GameTreeNodeV = v.root;
    let turn = 1;
    while (n.moves && s.pick.get(n.id) === 1) {
      n = n.moves[1].to;
      turn++;
    }
    if (!n.moves) expect(correct).toMatch(/^Nobody takes/);
    else expect(correct).toBe(`${v.players[(turn - 1) % 2]} takes at turn ${turn}`);
    return;
  }
  // market entry
  const enters = s.pick.get(v.root.id) === 1;
  const inc = v.root.moves![1].to;
  const fights = s.pick.get(inc.id) === 0;
  expect(correct).toBe(
    !enters
      ? `${v.players[0]} stays out`
      : fights
        ? `${v.players[0]} enters and ${v.players[1]} starts a ${inc.moves![0].action.toLowerCase()}`
        : `${v.players[0]} enters and ${v.players[1]} shares the market`,
  );
}

describe('game.pirates — independent check', () => {
  const puzzles = samplePuzzles('game.pirates', PER_TIER, 'ind-pir');
  it('samples every tier and every kind', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    for (const re of [/does A keep\?$/, /end up with\?$/, /What does A propose\?$/, /thrown overboard\?$/, /offer\?$/, /What happens\?$/, /Where does the game end\?$/])
      expect(
        puzzles.some((p) => re.test(p.prompt)),
        String(re),
      ).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: the answer is right`, () => check(p));
});
