/**
 * G7 — play a take-away game against the computer.
 *
 *  - nim: heaps of counters; take any number from one heap.
 *  - pile: one pile; take one of the allowed amounts (`takes`).
 *  - race: a running total starts at `start`; add one of `takes`; whoever
 *    makes the total exactly `target` wins. Modelled as a pile of
 *    target − total, so "add 3" is "take 3".
 *
 * In every game whoever makes the last move wins. Positions are solved by a
 * memoised search of the whole game tree. The computer plays perfectly: a
 * winning move when it has one (the simplest: lowest heap, smallest amount),
 * otherwise a stalling move (the smallest amount from the largest heap). Its
 * replies are a fixed function of the position, so a list of your moves
 * replays to one game.
 */
export type PlayKind = 'nim' | 'pile' | 'race';

export interface PlaySpec {
  kind: PlayKind;
  heaps: number[];
  /** Allowed amounts (pile and race); empty for nim, where any amount is allowed. */
  takes: number[];
  target?: number;
  start?: number;
  skin: 'counters' | 'coins' | 'matchsticks' | 'stones';
}

/** [heap index, amount]. */
export type PlayMove = [number, number];

export const HEAP = 'ABCD';

export function options(spec: PlaySpec, heaps: number[]): PlayMove[] {
  const out: PlayMove[] = [];
  heaps.forEach((h, i) => {
    if (spec.kind === 'nim') for (let t = 1; t <= h; t++) out.push([i, t]);
    else for (const t of [...spec.takes].sort((a, b) => a - b)) if (t <= h) out.push([i, t]);
  });
  return out;
}

export const legal = (spec: PlaySpec, heaps: number[], m: PlayMove) => options(spec, heaps).some((o) => o[0] === m[0] && o[1] === m[1]);
export const after = (heaps: number[], m: PlayMove) => heaps.map((h, i) => (i === m[0] ? h - m[1] : h));
export const over = (spec: PlaySpec, heaps: number[]) => options(spec, heaps).length === 0;

const memo = new Map<string, boolean>();
/** Does the player about to move win with perfect play? */
export function wins(spec: PlaySpec, heaps: number[]): boolean {
  const key = `${spec.kind}|${spec.takes.join(',')}|${heaps.join(',')}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const r = options(spec, heaps).some((m) => !wins(spec, after(heaps, m)));
  memo.set(key, r);
  return r;
}

export function winningMoves(spec: PlaySpec, heaps: number[]): PlayMove[] {
  return options(spec, heaps).filter((m) => !wins(spec, after(heaps, m)));
}

export function computerMove(spec: PlaySpec, heaps: number[]): PlayMove {
  const w = winningMoves(spec, heaps);
  if (w.length) return w[0];
  const most = Math.max(...heaps.filter((h, i) => options(spec, heaps).some((o) => o[0] === i) && h > 0));
  return options(spec, heaps).find((o) => heaps[o[0]] === most)!;
}

export interface PlayStep {
  by: 'you' | 'computer';
  move: PlayMove;
  /** Position after the move. */
  heaps: number[];
  /** Is the position after the move a win for the player now to move? */
  nextWins: boolean;
}

export interface PlayJudgement {
  ok: boolean;
  over: boolean;
  /** Your moves that left the computer a losing position. */
  good: number;
  yours: number;
  steps: PlayStep[];
  reason?: string;
}

export function judgePlay(spec: PlaySpec, moves: PlayMove[], limit: number): PlayJudgement {
  let heaps = spec.heaps.slice();
  const steps: PlayStep[] = [];
  let good = 0;
  for (let k = 0; k < moves.length; k++) {
    if (over(spec, heaps)) return { ok: false, over: true, good, yours: k, steps, reason: 'the game was already over' };
    const m = moves[k];
    if (!legal(spec, heaps, m)) return { ok: false, over: false, good, yours: k, steps, reason: `move ${k + 1} is not allowed` };
    heaps = after(heaps, m);
    const lw = wins(spec, heaps);
    if (!lw) good++;
    steps.push({ by: 'you', move: m, heaps, nextWins: lw });
    if (over(spec, heaps)) {
      const extra = k < moves.length - 1;
      if (k + 1 > limit) return { ok: false, over: true, good, yours: k + 1, steps, reason: `you took more than ${limit} moves` };
      return { ok: !extra, over: true, good, yours: k + 1, steps, reason: extra ? 'moves after the end of the game' : undefined };
    }
    const c = computerMove(spec, heaps);
    heaps = after(heaps, c);
    steps.push({ by: 'computer', move: c, heaps, nextWins: wins(spec, heaps) });
    if (over(spec, heaps)) return { ok: false, over: true, good, yours: k + 1, steps, reason: 'the computer made the last move' };
  }
  return { ok: false, over: false, good, yours: moves.length, steps, reason: 'the game is not finished' };
}

/** Your longest game if you always keep a winning position (any winning move). */
export function longestWin(spec: PlaySpec, heaps: number[] = spec.heaps): number {
  let best = 0;
  for (const m of winningMoves(spec, heaps)) {
    const h1 = after(heaps, m);
    if (over(spec, h1)) best = Math.max(best, 1);
    else best = Math.max(best, 1 + longestWin(spec, after(h1, computerMove(spec, h1))));
  }
  return best;
}

/** The simplest perfect line from the start: always the first winning move. */
export function perfectLine(spec: PlaySpec): PlayMove[] {
  let heaps = spec.heaps.slice();
  const line: PlayMove[] = [];
  while (!over(spec, heaps)) {
    const m = winningMoves(spec, heaps)[0];
    line.push(m);
    heaps = after(heaps, m);
    if (over(spec, heaps)) break;
    heaps = after(heaps, computerMove(spec, heaps));
  }
  return line;
}

export const total = (spec: PlaySpec, heaps: number[]) => spec.target! - heaps[0];

export function moveText(spec: PlaySpec, m: PlayMove, who: 'you' | 'computer'): string {
  const subj = who === 'you' ? 'you' : 'the computer';
  const verb = (base: string) => (who === 'you' ? base : `${base}s`);
  if (spec.kind === 'race') return `${subj} ${verb('add')} ${m[1]}`;
  if (spec.kind === 'pile') return `${subj} ${verb('take')} ${m[1]}`;
  return `${subj} ${verb('take')} ${m[1]} from heap ${HEAP[m[0]]}`;
}

export function positionText(spec: PlaySpec, heaps: number[]): string {
  if (spec.kind === 'race') return `total ${total(spec, heaps)}`;
  if (spec.kind === 'pile') return `${heaps[0]} left`;
  return `heaps ${heaps.map((h, i) => `${HEAP[i]} ${h}`).join(', ')}`;
}

/** A first move that hands the computer a winning position, if any. */
export function losingFirstMove(spec: PlaySpec): PlayMove | null {
  return options(spec, spec.heaps).find((m) => wins(spec, after(spec.heaps, m))) ?? null;
}
