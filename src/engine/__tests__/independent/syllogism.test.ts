/**
 * Independent ground truth for E1 (`logic.syllogism`). The premises and the
 * options are read back from their words; the groups are taken from the
 * premises. A world here is a set of kinds of individual (each kind = which
 * groups it belongs to); a world fits when every group has a member and
 * every premise is true of it. An option must be true if it is true in every
 * fitting world, and so on — written without the engine's bitmasks.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

const PER_TIER = Math.max(10, Math.round(Number(process.env.MV_SEEDS ?? 40) / 4));

type Claim = { q: 'all' | 'no' | 'some' | 'somenot'; s: string; p: string };
function parse(t: string): Claim {
  let m = /^All (.+) are (.+)\.$/.exec(t);
  if (m) return { q: 'all', s: m[1], p: m[2] };
  m = /^No (.+) are (.+)\.$/.exec(t);
  if (m) return { q: 'no', s: m[1], p: m[2] };
  m = /^Some (.+) are not (.+)\.$/.exec(t);
  if (m) return { q: 'somenot', s: m[1], p: m[2] };
  m = /^Some (.+) are (.+)\.$/.exec(t);
  if (m) return { q: 'some', s: m[1], p: m[2] };
  throw new Error(`cannot read: ${t}`);
}

function check(p: Puzzle) {
  const premises = (p.display.blocks[0] as { items: string[] }).items.map(parse);
  const groups = [...new Set(premises.flatMap((c) => [c.s, c.p]))];
  const g = groups.length;
  // three or four groups, and every option speaks only of them (also keeps the enumeration small)
  expect(g === 3 || g === 4).toBe(true);
  if (p.interaction.type === 'choice') for (const c of p.interaction.choices) if (!/^Nothing definite/.test(c.text!)) for (const t of [parse(c.text!).s, parse(c.text!).p]) expect(groups).toContain(t);
  // every kind of individual: a non-empty list of the groups it is in
  const kinds: Set<string>[] = [];
  for (let k = 1; k < 1 << g; k++) kinds.push(new Set(groups.filter((_, i) => (k >> i) & 1)));
  const trueIn = (c: Claim, world: Set<string>[]) => {
    const s = world.filter((x) => x.has(c.s));
    if (c.q === 'all') return s.every((x) => x.has(c.p));
    if (c.q === 'no') return s.every((x) => !x.has(c.p));
    if (c.q === 'some') return s.some((x) => x.has(c.p));
    return s.some((x) => !x.has(c.p));
  };
  const worlds: Set<string>[][] = [];
  for (let w = 1; w < 2 ** kinds.length; w++) {
    const world = kinds.filter((_, i) => Math.floor(w / 2 ** i) % 2 === 1);
    if (groups.every((gr) => world.some((x) => x.has(gr))) && premises.every((c) => trueIn(c, world))) worlds.push(world);
  }
  expect(worlds.length).toBeGreaterThan(0);
  const judge = (text: string): 'must' | 'cannot' | 'may' => {
    const m = /^Nothing definite follows about (.+) and (.+)\.$/.exec(text);
    if (m) {
      // right when no statement of any form about the pair holds in every world
      const forced = (['all', 'no', 'some', 'somenot'] as const).some((q) =>
        [
          [m[1], m[2]],
          [m[2], m[1]],
        ].some(([s, pp]) => worlds.every((w) => trueIn({ q, s, p: pp }, w))),
      );
      return forced ? 'cannot' : 'must';
    }
    const c = parse(text);
    const yes = worlds.filter((w) => trueIn(c, w)).length;
    return yes === worlds.length ? 'must' : yes === 0 ? 'cannot' : 'may';
  };
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected');
  const q = /Which statement must be false\?$/.test(p.prompt) ? 'false' : /could be true/.test(p.prompt) ? 'could' : 'true';
  const fits = (s: 'must' | 'cannot' | 'may') => (q === 'false' ? s === 'cannot' : q === 'could' ? s !== 'cannot' : s === 'must');
  const right = p.interaction.choices.filter((c) => fits(judge(c.text!)));
  expect(right.map((c) => c.id)).toEqual([p.answer.correct]);
  // every wrong option's reason states the right kind of failure
  for (const c of p.interaction.choices) {
    if (c.id === p.answer.correct) continue;
    const reason = p.explanation.alternatives.find((a) => a.choiceId === c.id)!.reason;
    const s = judge(c.text!);
    if (/^Nothing definite/.test(c.text!)) expect(reason).toMatch(/^Something does follow/);
    else if (q === 'true') expect(reason).toMatch(s === 'cannot' ? /This cannot be true/ : /This does not have to be true/);
    else if (q === 'false') expect(reason).toMatch(s === 'must' ? /it must be true/ : /This could be true/);
    else expect(reason).toMatch(/This cannot be true/);
  }
  expect(p.prompt).toContain('Assume every group mentioned has at least one member.');
}

describe('logic.syllogism — independent check', () => {
  const puzzles = samplePuzzles('logic.syllogism', PER_TIER, 'ind-syl');
  it('samples every tier, four-group items and real-world (belief) items', () => {
    expect(new Set(puzzles.map((p) => p.difficulty)).size).toBe(4);
    expect(puzzles.some((p) => (p.display.blocks[0] as { items: string[] }).items.length === 3)).toBe(true);
    expect(puzzles.some((p) => /real (life|world)/.test(p.prompt))).toBe(true);
  });
  for (const p of puzzles) it(`${p.id}: exactly the marked option has the asked status`, () => check(p));
});
