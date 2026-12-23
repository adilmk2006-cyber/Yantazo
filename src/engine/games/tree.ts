/**
 * G3 — small two-player game trees solved by backward induction: centipede
 * games, a market-entry game and the ultimatum game. Each decision node
 * belongs to one player; leaves carry [first player's payoff, second
 * player's payoff]. Generated trees have no ties at any decision except the
 * ultimatum responder's offer of nothing, where the prompt states the rule.
 */
export interface TreeNode {
  id: string;
  /** 0 = first player, 1 = second player (decision nodes only). */
  player?: 0 | 1;
  moves?: { action: string; to: TreeNode }[];
  payoff?: [number, number];
}

export interface Solved {
  payoff: [number, number];
  /** The action chosen at every decision node, by id. */
  choice: Map<string, number>;
  /** True if some player was indifferent at some node (the tie rule decided). */
  tie: boolean;
}

/** Backward induction. `tieRule(node)` picks among equally good moves (default: report a tie and take the first). */
export function solve(root: TreeNode, tieRule?: (node: TreeNode, best: number[]) => number): Solved {
  const choice = new Map<string, number>();
  let tie = false;
  const go = (n: TreeNode): [number, number] => {
    if (n.payoff) return n.payoff;
    const vals = n.moves!.map((m) => go(m.to));
    const p = n.player!;
    const top = Math.max(...vals.map((v) => v[p]));
    const best = vals.map((v, i) => (v[p] === top ? i : -1)).filter((i) => i >= 0);
    if (best.length > 1) tie = true;
    const pick = best.length > 1 && tieRule ? tieRule(n, best) : best[0];
    choice.set(n.id, pick);
    return vals[pick];
  };
  return { payoff: go(root), choice, tie };
}

/** The path of play from the root: the actions taken. */
export function path(root: TreeNode, s: Solved): { node: TreeNode; move: number }[] {
  const out: { node: TreeNode; move: number }[] = [];
  let n = root;
  while (n.moves) {
    const k = s.choice.get(n.id)!;
    out.push({ node: n, move: k });
    n = n.moves[k].to;
  }
  return out;
}

/** A centipede game: at turn i the mover takes (ending the game with take[i]) or passes; after the last turn the game ends with `end`. */
export function centipede(take: [number, number][], end: [number, number]): TreeNode {
  const build = (i: number): TreeNode =>
    i === take.length
      ? { id: 'end', payoff: end }
      : {
          id: `t${i + 1}`,
          player: (i % 2) as 0 | 1,
          moves: [
            { action: 'Take', to: { id: `take${i + 1}`, payoff: take[i] } },
            { action: 'Pass', to: build(i + 1) },
          ],
        };
  return build(0);
}

/** A market-entry game: the newcomer stays out or enters; if it enters, the incumbent fights or shares. */
export function entry(out: [number, number], fight: [number, number], share: [number, number], names: { out: string; enter: string; fight: string; share: string }): TreeNode {
  return {
    id: 'n1',
    player: 0,
    moves: [
      { action: names.out, to: { id: 'out', payoff: out } },
      {
        action: names.enter,
        to: {
          id: 'n2',
          player: 1,
          moves: [
            { action: names.fight, to: { id: 'fight', payoff: fight } },
            { action: names.share, to: { id: 'share', payoff: share } },
          ],
        },
      },
    ],
  };
}

/** The ultimatum game over `pot` coins: the proposer offers k (0..pot); the responder accepts (pot − k, k) or rejects (0, 0). */
export function ultimatum(pot: number): TreeNode {
  return {
    id: 'offer',
    player: 0,
    moves: Array.from({ length: pot + 1 }, (_, k) => ({
      action: `Offer ${k}`,
      to: {
        id: `r${k}`,
        player: 1 as const,
        moves: [
          { action: 'Accept', to: { id: `a${k}`, payoff: [pot - k, k] as [number, number] } },
          { action: 'Reject', to: { id: `x${k}`, payoff: [0, 0] as [number, number] } },
        ],
      },
    })),
  };
}
