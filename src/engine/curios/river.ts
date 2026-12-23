/**
 * W20 — river crossings and the torch bridge. Everyone starts on the near
 * bank with the boat (or torch); the goal is to get everyone across.
 *
 * Kinds:
 *  - 'escort': only the escort can take the boat, with up to `capacity − 1`
 *    others; on a bank without the escort no "X harms Y" pair may be left
 *    together (farmer, goose and corn; engineer, robot and battery).
 *  - 'outnumber': anyone can take the boat (1..capacity); on either bank,
 *    where there are any of the protected group, the other group must not
 *    outnumber them (guards and thieves).
 *  - 'couples': anyone can take the boat; no partner may be on a bank or in
 *    the boat with another pair's leader unless their own leader is there
 *    too (knights and squires).
 *  - 'torch': 1..capacity people cross together at the slowest one's pace,
 *    and the torch must go with them; the least total time wins.
 *
 * `solve` is a breadth-first search (Dijkstra for the torch), `judgeMoves`
 * replays a player's moves and names the first rule broken.
 */
export type RiverKind = 'escort' | 'outnumber' | 'couples' | 'torch';

export interface RiverItem {
  id: string;
  name: string;
  /** May take the boat across (escort: only the escort). */
  rows: boolean;
  /** Torch: minutes to cross. */
  time?: number;
  /** Outnumber: 'protected' or 'other'. */
  side?: 'protected' | 'other';
  /** Couples: pair number and role. */
  pair?: number;
  leader?: boolean;
}

export interface RiverSpec {
  kind: RiverKind;
  items: RiverItem[];
  capacity: number;
  /** Escort: [harmer, harmed, verb] — may not be left together without the escort. */
  harms?: [string, string, string][];
  /** Group words: outnumber — protected and other (plural); couples — the leader word ("knight"). */
  words?: { protected?: string; other?: string; leader?: string };
}

/** A state: bitmask of items on the FAR bank, and where the boat is. */
interface State {
  far: number;
  boatFar: boolean;
}
const key = (s: State) => `${s.far}|${s.boatFar ? 1 : 0}`;
const bits = (n: number, m: number) => Array.from({ length: n }, (_, i) => i).filter((i) => (m >> i) & 1);

/** Why a bank (given as item indices) breaks the rules, or ''. */
export function bankProblem(spec: RiverSpec, idx: number[], label: string): string {
  const it = idx.map((i) => spec.items[i]);
  if (spec.kind === 'escort') {
    if (it.some((x) => x.rows)) return '';
    for (const [a, b, verb] of spec.harms ?? []) if (it.some((x) => x.id === a) && it.some((x) => x.id === b)) return `${label}, the ${name(spec, a)} ${verb} the ${name(spec, b)}`;
    return '';
  }
  if (spec.kind === 'outnumber') {
    const p = it.filter((x) => x.side === 'protected').length;
    const o = it.filter((x) => x.side === 'other').length;
    if (p > 0 && o > p) return `${label}, the ${plural(spec, 'other')} outnumber the ${plural(spec, 'protected')} ${o} to ${p}`;
    return '';
  }
  if (spec.kind === 'couples') {
    for (const w of it.filter((x) => !x.leader)) {
      const own = it.some((x) => x.leader && x.pair === w.pair);
      const other = it.find((x) => x.leader && x.pair !== w.pair);
      if (other && !own) return `${label}, ${w.name} is with ${other.name} without their own ${leaderWord(spec)}`;
    }
  }
  return '';
}
const name = (spec: RiverSpec, id: string) => spec.items.find((x) => x.id === id)!.name;
const plural = (spec: RiverSpec, side: 'protected' | 'other') => spec.words?.[side] ?? side;
const leaderWord = (spec: RiverSpec) => spec.words?.leader ?? 'leader';

/** Is this group allowed in the boat? '' if so, otherwise why not. */
export function boatProblem(spec: RiverSpec, group: number[]): string {
  if (!group.length) return 'nobody is in the boat';
  if (group.length > spec.capacity) return `the ${spec.kind === 'torch' ? 'bridge' : 'boat'} holds at most ${spec.capacity}`;
  if (spec.kind === 'escort' && !group.some((i) => spec.items[i].rows)) return `only the ${spec.items.find((x) => x.rows)!.name} can take the boat`;
  if (spec.kind !== 'escort' && spec.kind !== 'torch' && !group.some((i) => spec.items[i].rows)) return 'nobody in the boat can row';
  if (spec.kind === 'couples') return bankProblem(spec, group, 'In the boat');
  return '';
}

export interface Crossing {
  group: number[];
  cost: number;
}

/** Every legal crossing from a state, with the state it leads to. */
export function* nextStates(spec: RiverSpec, s: State): Generator<{ c: Crossing; to: State }> {
  const n = spec.items.length;
  const full = (1 << n) - 1;
  const here = s.boatFar ? s.far : full & ~s.far;
  const avail = bits(n, here);
  const subsets = (from: number, size: number, acc: number[]): number[][] => {
    if (acc.length === size) return [acc];
    const out: number[][] = [];
    for (let i = from; i < avail.length; i++) out.push(...subsets(i + 1, size, [...acc, avail[i]]));
    return out;
  };
  for (let size = 1; size <= spec.capacity; size++)
    for (const g of subsets(0, size, [])) {
      if (boatProblem(spec, g)) continue;
      const mask = g.reduce((m, i) => m | (1 << i), 0);
      const far = s.boatFar ? s.far & ~mask : s.far | mask;
      const to = { far, boatFar: !s.boatFar };
      const near = bits(n, full & ~far);
      if (bankProblem(spec, near, 'On the near bank') || bankProblem(spec, bits(n, far), 'On the far bank')) continue;
      yield { c: { group: g, cost: spec.kind === 'torch' ? Math.max(...g.map((i) => spec.items[i].time!)) : 1 }, to };
    }
}

export interface Solution {
  best: number;
  moves: number[][];
  /** Number of distinct optimal move sequences (capped). */
  count: number;
}

/** Fewest crossings (or least time for the torch). */
export function solve(spec: RiverSpec, countCap = 50): Solution | null {
  const n = spec.items.length;
  const goal = key({ far: (1 << n) - 1, boatFar: true });
  const startS: State = { far: 0, boatFar: false };
  const dist = new Map<string, number>([[key(startS), 0]]);
  const ways = new Map<string, number>([[key(startS), 1]]);
  const prev = new Map<string, { from: State; group: number[] }>();
  const states = new Map<string, State>([[key(startS), startS]]);
  // Dijkstra (all crossings cost 1 for boats, so this is BFS order there)
  const open: State[] = [startS];
  const done = new Set<string>();
  while (open.length) {
    open.sort((a, b) => dist.get(key(a))! - dist.get(key(b))!);
    const s = open.shift()!;
    const ks = key(s);
    if (done.has(ks)) continue;
    done.add(ks);
    for (const { c, to } of nextStates(spec, s)) {
      const kt = key(to);
      const d = dist.get(ks)! + c.cost;
      const old = dist.get(kt);
      if (old === undefined || d < old) {
        dist.set(kt, d);
        ways.set(kt, ways.get(ks)!);
        prev.set(kt, { from: s, group: c.group });
        states.set(kt, to);
        open.push(to);
      } else if (d === old) ways.set(kt, Math.min(countCap, ways.get(kt)! + ways.get(ks)!));
    }
  }
  if (!dist.has(goal)) return null;
  const moves: number[][] = [];
  let k = goal;
  while (prev.has(k)) {
    const p = prev.get(k)!;
    moves.unshift(p.group);
    k = key(p.from);
  }
  return { best: dist.get(goal)!, moves, count: ways.get(goal)! };
}

/** Replay a player's moves (groups of item ids). */
export function judgeMoves(spec: RiverSpec, moves: string[][], limit: number): { ok: boolean; reason: string; total: number; steps: number } {
  const n = spec.items.length;
  const full = (1 << n) - 1;
  let s: State = { far: 0, boatFar: false };
  let total = 0;
  for (let k = 0; k < moves.length; k++) {
    const g = moves[k].map((id) => spec.items.findIndex((x) => x.id === id));
    if (g.some((i) => i < 0)) return { ok: false, reason: `crossing ${k + 1} names someone who is not in the puzzle`, total, steps: k };
    const here = s.boatFar ? s.far : full & ~s.far;
    const away = g.find((i) => !((here >> i) & 1));
    if (away !== undefined) return { ok: false, reason: `crossing ${k + 1}: ${spec.items[away].name} is on the other side`, total, steps: k };
    const bp = boatProblem(spec, g);
    if (bp) return { ok: false, reason: `crossing ${k + 1}: ${bp}`, total, steps: k };
    const mask = g.reduce((m, i) => m | (1 << i), 0);
    s = { far: s.boatFar ? s.far & ~mask : s.far | mask, boatFar: !s.boatFar };
    total += spec.kind === 'torch' ? Math.max(...g.map((i) => spec.items[i].time!)) : 1;
    const bank = bankProblem(spec, bits(n, full & ~s.far), 'on the near bank') || bankProblem(spec, bits(n, s.far), 'on the far bank');
    if (bank) return { ok: false, reason: `after crossing ${k + 1}, ${bank}`, total, steps: k + 1 };
  }
  if (s.far !== full)
    return {
      ok: false,
      reason: `not everyone is across yet (${bits(n, full & ~s.far)
        .map((i) => spec.items[i].name)
        .join(', ')} still on the near bank)`,
      total,
      steps: moves.length,
    };
  if (total > limit)
    return { ok: false, reason: spec.kind === 'torch' ? `it takes ${total} minutes; the limit is ${limit}` : `it takes ${total} crossings; the limit is ${limit}`, total, steps: moves.length };
  return { ok: true, reason: '', total, steps: moves.length };
}

export const groupText = (spec: RiverSpec, g: number[]) => g.map((i) => spec.items[i].name).join(' and ');
