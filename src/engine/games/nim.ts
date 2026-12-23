/**
 * G1 — take-away games, solved by a memoised brute-force search of the whole
 * game tree (`wins`), and — separately, for `verify()` — by theory
 * (`theoryWins`: nim-sum, Sprague–Grundy values, the misère rule, Wythoff's
 * losing pairs built by mex). Heaps ≤ 21, ≤ 4 heaps.
 *
 *  - nim: take any number from one heap; whoever takes the last counter wins.
 *  - misere: the same, but whoever takes the last counter loses.
 *  - subtract: take 1 to k from one heap; last counter wins.
 *  - wythoff: two heaps; take any number from one heap, or the same number
 *    from both; last counter wins.
 */
export type Variant = 'nim' | 'misere' | 'subtract' | 'wythoff';

export interface Game {
  variant: Variant;
  /** Most that may be taken at once (subtract only). */
  k?: number;
}

export interface Move {
  /** Heap indices taken from (two only in Wythoff's "from both"). */
  from: number[];
  take: number;
}

export function moves(g: Game, heaps: number[]): Move[] {
  const out: Move[] = [];
  heaps.forEach((h, i) => {
    const most = g.variant === 'subtract' ? Math.min(g.k!, h) : h;
    for (let t = 1; t <= most; t++) out.push({ from: [i], take: t });
  });
  if (g.variant === 'wythoff' && heaps.length === 2) for (let t = 1; t <= Math.min(heaps[0], heaps[1]); t++) out.push({ from: [0, 1], take: t });
  return out;
}

export function apply(heaps: number[], m: Move): number[] {
  const next = heaps.slice();
  for (const i of m.from) next[i] -= m.take;
  return next;
}

const memo = new Map<string, boolean>();
/** Does the player about to move win with perfect play? (Whole-tree search, memoised.) */
export function wins(g: Game, heaps: number[]): boolean {
  const key = `${g.variant}|${g.k ?? 0}|${[...heaps].sort((a, b) => a - b).join(',')}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const ms = moves(g, heaps);
  // no move left: in normal play the player to move has lost; in misère the opponent took the last counter, so the player to move has won
  const r = ms.length === 0 ? g.variant === 'misere' : ms.some((m) => !wins(g, apply(heaps, m)));
  memo.set(key, r);
  return r;
}

export function winningMoves(g: Game, heaps: number[]): Move[] {
  return moves(g, heaps).filter((m) => !wins(g, apply(heaps, m)));
}

/** A reply to `heaps` that leaves the mover's opponent lost (the refutation of a bad move), simplest first. */
export function refutation(g: Game, heaps: number[]): Move | null {
  const ws = winningMoves(g, heaps);
  if (!ws.length) return null;
  return ws.sort((a, b) => a.from.length - b.from.length || a.take - b.take || a.from[0] - b.from[0])[0];
}

// ---------- theory (used by verify) ----------

export const nimSum = (hs: number[]) => hs.reduce((a, b) => a ^ b, 0);

/** Wythoff's losing pairs (a, b), a < b, by mex: a_n is the least number not yet used, b_n = a_n + n. */
export function wythoffPairs(limit: number): [number, number][] {
  const used = new Set<number>();
  const out: [number, number][] = [[0, 0]];
  used.add(0);
  for (let n = 1; ; n++) {
    let a = 0;
    while (used.has(a)) a++;
    if (a > limit) break;
    out.push([a, a + n]);
    used.add(a);
    used.add(a + n);
  }
  return out;
}

export function theoryWins(g: Game, heaps: number[]): boolean {
  if (g.variant === 'nim') return nimSum(heaps) !== 0;
  if (g.variant === 'subtract') return nimSum(heaps.map((h) => h % (g.k! + 1))) !== 0;
  if (g.variant === 'misere') {
    if (heaps.every((h) => h <= 1)) return heaps.filter((h) => h === 1).length % 2 === 0;
    return nimSum(heaps) !== 0;
  }
  const [x, y] = [Math.min(...heaps), Math.max(...heaps)];
  return !wythoffPairs(y).some(([a, b]) => a === x && b === y);
}

// ---------- wording ----------

export interface Skin {
  key: string;
  item: string;
  items: string;
  heap: string;
  take: string;
}
export const SKINS: Skin[] = [
  { key: 'counters', item: 'counter', items: 'counters', heap: 'pile', take: 'take' },
  { key: 'coins', item: 'coin', items: 'coins', heap: 'row', take: 'take' },
  { key: 'matchsticks', item: 'matchstick', items: 'matchsticks', heap: 'row', take: 'remove' },
  { key: 'stones', item: 'stone', items: 'stones', heap: 'bowl', take: 'take' },
];
export const LETTERS = ['A', 'B', 'C', 'D'];

export function moveText(m: Move, s: Skin, heapCount: number): string {
  const n = `${m.take} ${m.take === 1 ? s.item : s.items}`;
  const verb = s.take.charAt(0).toUpperCase() + s.take.slice(1);
  if (m.from.length === 2) return `${verb} ${n} from both ${s.heap}s`;
  return heapCount === 1 ? `${verb} ${n}` : `${verb} ${n} from ${s.heap} ${LETTERS[m.from[0]]}`;
}

export const heapsText = (hs: number[]) => hs.join(', ');
export const binary = (n: number, width: number) => n.toString(2).padStart(width, '0');
