/**
 * G1 — take-away games (Games & Strategy room). Two players take turns; the
 * prompt states the rules and that both play perfectly.
 *
 * Tier 1: one pile, take 1 to k (last counter wins), or Nim with two heaps.
 * Tier 2: Nim with three heaps, or one pile with a bigger k. Tier 3: Nim with
 * three or four heaps, or take 1 to k from one of two or three piles. Tier 4:
 * misère Nim (whoever takes the last counter loses) or Wythoff's game (take
 * from one heap or the same number from both).
 *
 * Questions: "who wins, and how?" (choice), "which move wins?" (only when
 * exactly one move wins), "how many first moves win?" (number). Every wrong
 * move's reason names the opponent's winning reply.
 *
 * Answers come from a whole-tree search (`games/nim.ts` `wins`); `verify()`
 * re-derives them from theory (nim-sum, Grundy values, the misère rule,
 * Wythoff's pairs).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { HeapsVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Game, Move, Skin, Variant } from '../../games/nim';
import { LETTERS, SKINS, apply, binary, heapsText, moveText, moves, nimSum, refutation, theoryWins, winningMoves, wins, wythoffPairs } from '../../games/nim';

type Question = 'who' | 'move' | 'count';

interface NimHidden {
  variant: Variant;
  k?: number;
  heaps: number[];
  question: Question;
  first: boolean;
  count: number;
  [key: string]: unknown;
}

function ruleText(g: Game, s: Skin, n: number): string {
  const one = n === 1;
  if (g.variant === 'subtract') return `On each turn a player ${s.take}s 1 to ${g.k} ${s.items}${one ? '' : ` from one ${s.heap}`}. Whoever ${s.take}s the last ${s.item} wins.`;
  if (g.variant === 'wythoff')
    return `On each turn a player ${s.take}s any number of ${s.items} from one ${s.heap}, or the same number from both ${s.heap}s. Whoever ${s.take}s the last ${s.item} wins.`;
  const base = `On each turn a player ${s.take}s one or more ${s.items} from a single ${s.heap}.`;
  return g.variant === 'misere' ? `${base} Whoever ${s.take}s the last ${s.item} LOSES.` : `${base} Whoever ${s.take}s the last ${s.item} wins.`;
}

/** Why a position is lost for the player to move, in the variant's own terms. */
function whyLost(g: Game, hs: number[], s: Skin): string {
  if (hs.every((h) => h === 0)) return g.variant === 'misere' ? 'nothing left — so the other player took the last one' : `no ${s.items} left`;
  if (g.variant === 'nim') return `a nim-sum of 0 (${hs.join(' ⊕ ')} = 0)`;
  if (g.variant === 'subtract')
    return hs.length === 1 ? `${hs[0]}, a multiple of ${g.k! + 1}` : `piles whose values (size mod ${g.k! + 1}: ${hs.map((h) => h % (g.k! + 1)).join(', ')}) have a nim-sum of 0`;
  if (g.variant === 'misere')
    return hs.every((h) => h <= 1) ? `an odd number of single ${s.items} (${hs.filter((h) => h === 1).length}), so you are forced to take the last` : `a nim-sum of 0 with a ${s.heap} of two or more`;
  const [a, b] = [Math.min(...hs), Math.max(...hs)];
  return `(${a}, ${b}), one of the losing pairs`;
}

const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function reasonFor(g: Game, hs: number[], m: Move, s: Skin): string {
  const after = apply(hs, m);
  const r = refutation(g, after)!;
  const left = apply(after, r);
  const n = hs.length;
  const finish = left.every((h) => h === 0) && g.variant !== 'misere';
  return finish
    ? `After that your opponent can ${lc(moveText(r, s, n))} — the last ${r.take === 1 ? s.item : `${r.take} ${s.items}`} — and win.`
    : `After that (${heapsText(after)}) your opponent can ${lc(moveText(r, s, n))}, leaving ${heapsText(left)}: ${whyLost(g, left, s)}, a losing position for you.`;
}

function binaryTable(hs: number[]): string[] {
  const width = Math.max(...hs, 1).toString(2).length;
  return [...hs.map((h, i) => `${hs.length === 1 ? '' : `${LETTERS[i]}: `}${h} = ${binary(h, width)}`), `nim-sum = ${binary(nimSum(hs), width)}${nimSum(hs) ? ` (${nimSum(hs)})` : ' (0)'}`];
}

function theoryLine(g: Game, hs: number[]): string[] {
  if (g.variant === 'nim') return ['In Nim, a position is lost for the player to move exactly when the nim-sum (binary addition without carrying) is 0.', ...binaryTable(hs)];
  if (g.variant === 'subtract') {
    const k1 = g.k! + 1;
    if (hs.length === 1)
      return [
        `Taking 1 to ${g.k}, the player facing a multiple of ${k1} loses: whatever they take (t), the other takes ${k1} − t, keeping a multiple of ${k1}.`,
        `${hs[0]} = ${k1} × ${Math.floor(hs[0] / k1)} + ${hs[0] % k1}.`,
      ];
    return [
      `Each pile is worth its size mod ${k1} (its Grundy value); the whole position is lost for the player to move when those values have a nim-sum of 0.`,
      `Values: ${hs.map((h, i) => `${LETTERS[i]} ${h} → ${h % k1}`).join(', ')}; nim-sum ${nimSum(hs.map((h) => h % k1))}.`,
    ];
  }
  if (g.variant === 'misere')
    return [
      'In misère Nim, play exactly as in Nim (aim for nim-sum 0) until a move would leave only heaps of 0 or 1 — then leave an ODD number of single counters, so your opponent takes the last.',
      ...binaryTable(hs),
    ];
  const pairs = wythoffPairs(Math.max(...hs) + 2).slice(0, 6);
  return [
    `In Wythoff's game the positions lost for the player to move are ${pairs.map(([a, b]) => `(${a}, ${b})`).join(', ')}, …: each pair starts with the smallest number not used yet, and the gap grows by one each time.`,
  ];
}

function hintsFor(g: Game, q: Question, n: number): [string, string, string] {
  const work = 'Work backwards from the end: a position is losing if every move leads to a winning one, and winning if some move leads to a losing one.';
  if (g.variant === 'nim')
    return [
      'Write each heap as a sum of fours, twos and ones.',
      'Aim to leave heaps whose nim-sum (binary addition without carrying) is zero.',
      q === 'count' ? 'Check each heap in turn: can it be reduced to the nim-sum of the others?' : 'Find the highest binary place where the nim-sum has a one; the heap to change has a one there too.',
    ];
  if (g.variant === 'subtract')
    return n === 1
      ? [work, `With at most ${g.k} at a time, think about what happens when ${g.k! + 1} are left.`, 'Try to leave your opponent a pile they cannot escape from.']
      : [work, 'Each pile on its own behaves like a heap in Nim of a smaller size: find that size.', 'Combine the piles as in Nim, with binary addition without carrying.'];
  if (g.variant === 'misere')
    return [
      'For most of the game, misère Nim is played exactly like ordinary Nim.',
      'The difference comes only when every heap would have at most one counter.',
      'Near the end, you want your opponent to face an odd number of single counters.',
    ];
  return [work, 'List the losing positions, smallest first: each one uses the smallest number not used before.', 'A winning move is one that lands on a losing pair.'];
}

function makeGame(rng: Rng, difficulty: number): { g: Game; heaps: number[] } {
  const r = (lo: number, hi: number) => rng.int(lo, hi);
  if (difficulty === 1) return rng.chance(0.5) ? { g: { variant: 'subtract', k: rng.pick([2, 3]) }, heaps: [r(8, 18)] } : { g: { variant: 'nim' }, heaps: [r(1, 7), r(1, 7)] };
  if (difficulty === 2) return rng.chance(0.6) ? { g: { variant: 'nim' }, heaps: [r(1, 7), r(1, 7), r(1, 7)] } : { g: { variant: 'subtract', k: rng.pick([3, 4, 5]) }, heaps: [r(12, 21)] };
  if (difficulty === 3)
    return rng.chance(0.55)
      ? { g: { variant: 'nim' }, heaps: Array.from({ length: rng.pick([3, 4]) }, () => r(1, 7)) }
      : { g: { variant: 'subtract', k: rng.pick([2, 3, 4]) }, heaps: Array.from({ length: rng.pick([2, 3]) }, () => r(3, 12)) };
  // misère: near the end, where it differs from ordinary Nim — one big heap and some single counters, or two small heaps and singles
  if (rng.chance(0.5)) {
    const big = rng.chance(0.6) ? [r(2, 7)] : [r(2, 4), r(2, 3)];
    const singles = Array.from({ length: rng.int(1, 4 - big.length) }, () => 1);
    return { g: { variant: 'misere' }, heaps: rng.shuffle([...big, ...singles]) };
  }
  return { g: { variant: 'wythoff' }, heaps: [r(1, 10), r(1, 10)] };
}

export const gameNim: GeneratorDef = {
  id: 'game.nim',
  category: 'games',
  version: 1,
  family: 'Take-away games',
  description: 'Nim, subtraction games, misère Nim and Wythoff’s game with perfect play.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const s = variant(w, SKINS);
    const { g, heaps } = makeGame(rng, difficulty);
    if (heaps.every((h) => h === 0)) reject('an empty position');
    const n = heaps.length;
    const first = wins(g, heaps);
    const good = winningMoves(g, heaps);
    if (g.variant === 'misere') {
      // only ask misère questions whose answer differs from ordinary Nim's
      const plain = winningMoves({ variant: 'nim' }, heaps)
        .map((m) => `${m.from}:${m.take}`)
        .sort()
        .join();
      if (
        plain ===
          good
            .map((m) => `${m.from}:${m.take}`)
            .sort()
            .join() &&
        wins({ variant: 'nim' }, heaps) === first
      )
        reject('plays the same as ordinary Nim');
    }
    const bad = moves(g, heaps).filter((m) => !good.some((x) => x.from.join() === m.from.join() && x.take === m.take));
    const question: Question = !first ? 'who' : good.length === 1 ? rng.pick(['move', 'move', 'who']) : rng.pick(['count', 'count', 'who']);
    if (question === 'count' && difficulty === 1) reject('counting moves is for tier 2 and up');
    const visual: HeapsVisual = { kind: 'heaps', heaps, skin: s.key as HeapsVisual['skin'] };
    const title = variant(w, ['Take-away', 'The last ' + s.item, 'Perfect play']);
    const setup = `${n === 1 ? `There is one ${s.heap} of ${heaps[0]} ${s.items}.` : `There are ${n} ${s.heap}s of ${s.items}: ${heaps.map((h, i) => `${LETTERS[i]} has ${h}`).join(', ')}.`} ${ruleText(g, s, n)} Both players play perfectly.`;
    const display = {
      blocks: [
        { type: 'visual' as const, visual },
        {
          type: 'list' as const,
          title: 'Assumptions',
          items: ['Two players take turns; you move first.', `Each turn takes at least one ${s.item}.`, 'Both players play perfectly and know the rules.'],
        },
      ],
    };
    // simple, plausible bad moves first: same heap as a good move, then emptying a heap, then the rest
    const scored = rng.shuffle(bad).map((m) => ({ m, score: (good.some((x) => x.from.join() === m.from.join()) ? 2 : 0) + (m.from.length === 1 && heaps[m.from[0]] === m.take ? 1 : 0) + rng.next() }));
    scored.sort((a, b) => b.score - a.score);
    const badPick = scored.slice(0, 3).map((x) => x.m);
    // a single small pile (take 1 to 2 or 3) only has two or three moves in all
    if (badPick.length < Math.min(3, moves(g, heaps).length - 1) || badPick.length < 2) reject('too few losing moves to offer');
    const goodLines = (ms: Move[]) => ms.map((m) => `${moveText(m, s, n)} → ${heapsText(apply(heaps, m))}: ${whyLost(g, apply(heaps, m), s)}.`);
    const skills = ['strategic thinking', 'deduction', 'numerical reasoning'] as Skill[];
    const fp = (extra: string) => ({
      structure: `nim|${g.variant}|${question}|h${n}|${first ? 'first' : 'second'}|${extra}`,
      features: [`heaps:${[...heaps].sort((a, b) => a - b).join(',')}`, `variant:${g.variant}`],
      detail: JSON.stringify({ g, heaps }),
    });
    const hidden: NimHidden = { variant: g.variant, k: g.k, heaps, question, first, count: good.length };
    const assumptions = 'Both players play perfectly.';

    if (question === 'count') {
      const c = good.length;
      const wrongs: { v: number; why: string }[] = [
        { v: c - 1, why: `One short: every one of these wins — ${good.map((m) => lc(moveText(m, s, n))).join('; ')}.` },
        { v: c + 1, why: `Too many: only ${c} work. For example, ${lc(moveText(badPick[0], s, n))} fails. ${reasonFor(g, heaps, badPick[0], s)}` },
        { v: 0, why: `${moveText(good[0], s, n)} leaves ${whyLost(g, apply(heaps, good[0]), s)}, so at least one move wins.` },
        { v: c + 2, why: `Far too many: most first moves hand your opponent a winning reply, e.g. ${lc(moveText(badPick[1], s, n))}. ${reasonFor(g, heaps, badPick[1], s)}` },
      ]
        .filter((x) => x.v >= 0 && x.v !== c)
        .filter((x, i, arr) => arr.findIndex((y) => y.v === x.v) === i)
        .slice(0, 3);
      const built = buildChoices(
        { key: String(c), text: String(c) },
        wrongs.map((x) => ({ key: String(x.v), text: String(x.v), reason: x.why })),
        rng,
      );
      return {
        title,
        prompt: `${setup} You move first. How many different first moves win?`,
        display,
        interaction: { type: 'number', placeholder: 'Number of winning moves', fallback: built.choices },
        answer: { type: 'number', value: c, fallbackCorrect: built.correctId },
        hints: hintsFor(g, 'count', n),
        explanation: {
          answer: `${c} winning first moves.`,
          rule: `A move wins when it leaves a position that is lost for the player to move. ${assumptions}`,
          steps: [
            ...theoryLine(g, heaps),
            `The winning moves:`,
            ...goodLines(good),
            `Every other first move lets your opponent reply into a losing position for you (a full search of every possible game confirms the count).`,
          ],
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 3, steps: good.length + 2, choices: 4 },
        fingerprint: fp(`c${Math.min(c, 4)}`),
        hidden,
      };
    }

    if (question === 'move') {
      const m = good[0];
      const built = buildChoices(
        { key: moveText(m, s, n), text: moveText(m, s, n) },
        badPick.map((b) => ({ key: moveText(b, s, n), text: moveText(b, s, n), reason: reasonFor(g, heaps, b, s) })),
        rng,
      );
      return {
        title,
        prompt: `${setup} You move first. Exactly one first move wins — which?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: hintsFor(g, 'move', n),
        explanation: {
          answer: `${moveText(m, s, n)}.`,
          rule: `Leave your opponent a position that is lost for the player to move. ${assumptions}`,
          steps: [
            ...theoryLine(g, heaps),
            ...goodLines([m]),
            'Whatever your opponent does next, you can answer back into a losing position for them, until you win (a full search of every possible game confirms it).',
          ],
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 3, steps: 4, choices: 4 },
        fingerprint: fp(m.from.length === 2 ? 'both' : heaps[m.from[0]] === m.take ? 'empty' : 'part'),
        hidden,
      };
    }

    // who wins, and how?
    const second = 'The second player, whatever the first player does';
    const firstBy = (mv: Move) => `The first player, by starting: ${lc(moveText(mv, s, n))}`;
    const correct = first ? { key: firstBy(good[0]), text: firstBy(good[0]) } : { key: second, text: second };
    const wrongOpts = [
      ...(first ? [{ key: second, text: second, reason: `The first player can win: ${goodLines([good[0]])[0]}` }] : []),
      ...badPick.slice(0, first ? 2 : 3).map((b) => ({ key: firstBy(b), text: firstBy(b), reason: reasonFor(g, heaps, b, s) })),
    ];
    const built = buildChoices(correct, wrongOpts, rng);
    return {
      title,
      prompt: `${setup} Who wins, and how?`,
      display,
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: hintsFor(g, 'who', n),
      explanation: {
        answer: `${correct.text}.`,
        rule: `The player to move wins exactly when some move leaves a position that is lost for the player to move. ${assumptions}`,
        steps: [
          ...theoryLine(g, heaps),
          ...(first ? goodLines([good[0]]) : [`The starting position is itself ${whyLost(g, heaps, s)}: every first move lets the second player answer back into a losing position.`]),
          'A full search of every possible game confirms it.',
        ],
        alternatives: built.alternatives,
        skills,
      },
      metrics: { rules: 3, steps: 4, choices: 4 },
      fingerprint: fp(first ? `m${Math.min(good.length, 3)}` : 'none'),
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as NimHidden;
    const g: Game = { variant: h.variant, k: h.k };
    const first = theoryWins(g, h.heaps);
    if (first !== h.first) return [`theory says the ${first ? 'first' : 'second'} player wins`];
    const good = moves(g, h.heaps).filter((m) => !theoryWins(g, apply(h.heaps, m)));
    if (good.length !== h.count) return [`theory finds ${good.length} winning moves, not ${h.count}`];
    if (h.question === 'move' && good.length !== 1) return ['a "which move" question needs exactly one winning move'];
    if (p.interaction.type === 'choice' && p.answer.type === 'choice') {
      const s = SKINS.find((x) => p.prompt.includes(` ${x.items}`))!;
      const okTexts = new Set(good.map((m) => moveText(m, s, h.heaps.length).toLowerCase()));
      for (const c of p.interaction.choices) {
        const t = c.text!.toLowerCase();
        const right = h.question === 'move' ? okTexts.has(t) : t.startsWith('the second player') ? !first : okTexts.has(t.replace('the first player, by starting: ', ''));
        if (right !== (c.id === p.answer.correct)) return [`option “${c.text}” is ${right ? 'right' : 'wrong'} by theory`];
      }
    }
    return [];
  },
};
