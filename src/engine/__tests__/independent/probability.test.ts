/**
 * Independent ground truth for W5 probability puzzles.
 *
 * Rebuilds each scenario from the text the player reads — the setup lines and
 * the question — never from `hidden`, then asks the brute-force enumerator
 * for the answer and checks it is the option marked correct (and that no
 * other option has the same value). This catches any drift between what is
 * shown and what is computed. Statement puzzles (the dice cycle) are re-read
 * from their listed faces and every duel is recounted here.
 */
import { describe, expect, it } from 'vitest';
import type { Scenario, Suit } from '../../chance/enumerate';
import { chanceTruth } from '../../chance/enumerate';
import { eq, frac, show } from '../../chance/frac';
import type { Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

const SUIT: Record<string, Suit> = { heart: 'hearts', spade: 'spades', diamond: 'diamonds', club: 'clubs' };
const RANK: Record<string, string> = { ace: 'A', jack: 'J', queen: 'Q', king: 'K' };
const FACES: Record<string, number[]> = { 'a six': [6], 'a five or a six': [5, 6], 'an even number': [2, 4, 6] };

function readScenario(p: Puzzle): Scenario | null {
  const setup = listItems(p).join(' ');
  const q = p.prompt;
  let m: RegExpMatchArray | null;
  if ((m = q.match(/add up to exactly (\d+)/))) return { mode: 'dice-sum', target: Number(m[1]) };
  // a hint about the dice comes first: with it, "or more" is a conditional question
  if ((m = setup.match(/"At least one of them shows a (four|five|six)\."/)) && (m = [m[0], m[1], q.match(/add up to (\d+) or more/)?.[1] ?? ''] as RegExpMatchArray) && m[2]) return { mode: 'sum-given-one', face: { four: 4, five: 5, six: 6 }[m[1]]!, target: Number(m[2]) };
  if ((m = q.match(/add up to (\d+) or more/))) return { mode: 'dice-atleast', target: Number(m[1]) };
  if ((m = setup.match(/^(\d+) fair coins are tossed/)) && (m = [m[0], m[1], q.match(/exactly (\d+) head/)![1]] as RegExpMatchArray)) return { mode: 'coins-k', n: Number(m[1]), k: Number(m[2]) };
  if ((m = q.match(/is an? (\w+) or an? (\w+) \(or both\)/))) return { mode: 'card-or', suit: SUIT[m[1]], rank: (RANK[m[2]] ?? m[2]) as never };
  if ((m = q.match(/the (higher|lower) of the two dice shows exactly (\d)/))) return { mode: 'dice-extreme', which: m[1] === 'higher' ? 'max' : 'min', m: Number(m[2]) };
  if ((m = setup.match(/The first card turns out to be an? (.+?)\./))) {
    const w = m[1];
    if (w === 'red card') return { mode: 'second-card', prop: { kind: 'red' } };
    if (w.startsWith('face card')) return { mode: 'second-card', prop: { kind: 'face' } };
    if (SUIT[w]) return { mode: 'second-card', prop: { kind: 'suit', suit: SUIT[w] } };
    return { mode: 'second-card', prop: { kind: 'rank', rank: (RANK[w] ?? w) as never } };
  }
  if ((m = setup.match(/A fair six-sided die is rolled (\d+) times/))) return { mode: 'at-least-one-six', rolls: Number(m[1]), sides: 6 };
  if ((m = setup.match(/A fair (\d+)-sided die, numbered 1 to \d+, is rolled (\d+) times/))) return { mode: 'at-least-one-six', rolls: Number(m[2]), sides: Number(m[1]) };
  if ((m = setup.match(/Two cards are dealt face down.*"At least one of them is an? (.+?)\."/))) {
    const w = m[1];
    const prop = w === 'red card' ? { kind: 'red' as const } : w === 'face card' ? { kind: 'face' as const } : SUIT[w] ? { kind: 'suit' as const, suit: SUIT[w] } : { kind: 'rank' as const, rank: (RANK[w] ?? w) as never };
    return { mode: 'both-given-one', item: 'cards', prop };
  }
  if ((m = setup.match(/"At least one of them shows (.+?)\."/))) return { mode: 'both-given-one', item: 'dice', faces: FACES[m[1]] };
  if (/"At least one of them is heads\."/.test(setup)) return { mode: 'both-given-one', item: 'coins' };
  if (/families with at least one boy\./.test(setup)) return { mode: 'both-given-one', item: 'children' };
  if (/whose older child is a boy/.test(setup)) return { mode: 'both-given-specific', item: 'children' };
  if ((m = setup.match(/"The red die shows (.+?)\."/))) return { mode: 'both-given-specific', item: 'dice', faces: FACES[m[1]] };
  if ((m = setup.match(/at least one boy born (on a Tuesday|in January|in spring)/))) return { mode: 'trait-boy', trait: m[1] === 'on a Tuesday' ? 'weekday' : m[1] === 'in January' ? 'month' : 'season' };
  if ((m = setup.match(/(\d+) people each pick one of (\d+) colours/))) return { mode: 'collision', people: Number(m[1]), colours: Number(m[2]) };
  if ((m = setup.match(/Player A wins as soon as ([HT ]+?) appears.*player B wins as soon as ([HT ]+?) appears/i))) return { mode: 'penney', a: m[1].replace(/ /g, ''), b: m[2].replace(/ /g, '') };
  if ((m = setup.match(/There are (\d+) closed doors/))) {
    const opened = setup.match(/He opens doors? ([\d, and]+): nothing there/)![1].split(/, | and /).length;
    return { mode: 'monty', doors: Number(m[1]), opened, host: /The host knows where the prize is/.test(setup) ? 'knows' : 'random', stay: /If you stay with door 1/.test(q) };
  }
  return null;
}

const puzzles = samplePuzzles('wing.probability', 40);

describe('wing.probability re-read from what the player sees', () => {
  it('samples every tier and many modes', () => {
    expect(new Set(puzzles.map((p) => p.difficulty))).toEqual(new Set([1, 2, 3, 4]));
    expect(new Set(puzzles.map((p) => p.fingerprint.features[0])).size).toBeGreaterThanOrEqual(12);
  });

  it('the option marked correct is the brute-force answer to the scenario as written, and no other option equals it', () => {
    let read = 0;
    for (const p of puzzles) {
      if (p.fingerprint.features[0] === 'mode:dice-cycle') continue;
      const s = readScenario(p);
      expect(s, `${p.id}: could not read the scenario from its text`).not.toBeNull();
      const truth = chanceTruth(s!);
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
      const correctId = p.answer.correct;
      for (const c of p.interaction.choices) {
        const [n, d] = (c.text ?? '').split('/').map(Number);
        expect(eq(frac(n, d ?? 1), truth), `${p.id}: option ${c.label} (${c.text}) vs ${show(truth)}`).toBe(c.id === correctId);
      }
      read++;
    }
    expect(read).toBeGreaterThan(100);
  });

  it('dice cycles: the faces as listed really form the stated cycle, and every other statement is false', () => {
    const cycles = puzzles.filter((p) => p.fingerprint.features[0] === 'mode:dice-cycle');
    expect(cycles.length).toBeGreaterThan(0);
    for (const p of cycles) {
      const listed = listItems(p)[0].replace(/^Three fair dice have unusual faces: /, '').replace(/\.$/, '').split(' · ');
      const dice = new Map(listed.map((part) => [part.split(': ')[0], part.split(': ')[1].split(', ').map(Number)] as const));
      const beats = (x: string, y: string) => dice.get(x)!.reduce((s, a) => s + dice.get(y)!.filter((b) => a > b).length, 0) > 18;
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('not a choice');
      for (const c of p.interaction.choices) {
        const text = c.text ?? '';
        let isTrue = false;
        const cyc = text.match(/^(\w+) usually beats (\w+), (\w+) usually beats (\w+), and (\w+) usually beats (\w+)\.$/);
        if (cyc) isTrue = beats(cyc[1], cyc[2]) && beats(cyc[3], cyc[4]) && beats(cyc[5], cyc[6]);
        const chain = text.match(/so (\w+) usually beats (\w+)\.$/);
        if (chain) isTrue = beats(chain[1], chain[2]);
        if (/evenly matched/.test(text)) isTrue = false; // every duel here is lopsided (checked by the cycle)
        expect(isTrue, `${p.id}: "${text}"`).toBe(c.id === p.answer.correct);
      }
    }
  });
});
