/**
 * G7 — play a take-away game against the computer (Games & Strategy room,
 * `game-play` interaction). You always start from a winning position; the
 * computer plays perfectly from the solved game, so you win exactly when
 * every move you make leaves it a losing position.
 *
 * Tier 1: race to a target adding 1 to 2–3, or one pile taking 1 to 2–3.
 * Tier 2: bigger steps (up to 5), races from a running start. Tier 3: Nim
 * with two or three heaps. Tier 4: Nim with three or four heaps, or one pile
 * with an irregular set of allowed amounts (e.g. 1, 3 or 4).
 *
 * `verify()` checks the start and every position in the example game by
 * theory — nim-sum, remainders, Grundy values by mex — not by the search the
 * engine uses.
 */
import type { GeneratorDef } from '../../generator';
import type { Puzzle, Skill } from '../../types';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { PlayMove, PlaySpec } from '../../games/play';
import { after, computerMove, HEAP, judgePlay, longestWin, losingFirstMove, moveText, options, perfectLine, positionText, wins } from '../../games/play';

const ITEM: Record<PlaySpec['skin'], [string, string]> = {
  counters: ['counter', 'counters'],
  coins: ['coin', 'coins'],
  matchsticks: ['matchstick', 'matchsticks'],
  stones: ['stone', 'stones'],
};
const SETS = [
  [1, 3, 4],
  [1, 4],
  [2, 3, 5],
  [1, 2, 5],
  [1, 3],
];

const orList = (xs: number[]) => (xs.length === 1 ? String(xs[0]) : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);
const nimSum = (hs: number[]) => hs.reduce((a, b) => a ^ b, 0);
const isRange = (takes: number[]) => takes.every((t, i) => t === i + 1);

interface PlayHidden {
  spec: PlaySpec;
  [k: string]: unknown;
}

function makeSpec(rng: import('../../rng').Rng, difficulty: number, skin: PlaySpec['skin']): PlaySpec {
  const range = (k: number) => Array.from({ length: k }, (_, i) => i + 1);
  if (difficulty <= 2) {
    const k = difficulty === 1 ? rng.int(2, 3) : rng.int(3, 5);
    if (rng.chance(0.5)) {
      const target = difficulty === 1 ? rng.int(10, 25) : rng.int(20, 40);
      const start = difficulty === 1 ? 0 : rng.pick([0, rng.int(1, 9)]);
      return { kind: 'race', heaps: [target - start], takes: range(k), target, start, skin };
    }
    return { kind: 'pile', heaps: [difficulty === 1 ? rng.int(8, 25) : rng.int(15, 35)], takes: range(k), skin };
  }
  if (difficulty === 4 && rng.chance(0.4)) return { kind: 'pile', heaps: [rng.int(12, 30)], takes: rng.pick(SETS), skin };
  const n = difficulty === 3 ? rng.int(2, 3) : rng.int(3, 4);
  return { kind: 'nim', heaps: Array.from({ length: n }, () => rng.int(1, difficulty === 3 ? 6 : 7)), takes: [], skin };
}

export const gamePlay: GeneratorDef = {
  id: 'game.play',
  category: 'games',
  version: 1,
  family: 'Beat the computer',
  description: 'Play a take-away game against a computer that never slips.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const skin = variant(w, ['counters', 'coins', 'matchsticks', 'stones'] as const);
    let spec: PlaySpec | null = null;
    for (let t = 0; t < 100 && !spec; t++) {
      const s = makeSpec(rng, difficulty, skin);
      if (!wins(s, s.heaps) || !losingFirstMove(s)) continue;
      if (s.kind === 'nim' && s.heaps.every((h) => h === s.heaps[0])) continue;
      spec = s;
    }
    if (!spec) reject('no winning start');
    const sp = spec;
    const [one, many] = ITEM[sp.skin];
    const line = perfectLine(sp);
    const limit = longestWin(sp);
    const j = judgePlay(sp, line, limit);
    const k = Math.max(...sp.takes, 0);
    const losingPiles = (upTo: number) => Array.from({ length: upTo + 1 }, (_, h) => h).filter((h) => !wins(sp, [h]));

    let rules: string;
    let idea: string;
    let target: string;
    let why: (heaps: number[]) => string;
    if (sp.kind === 'nim') {
      rules = `There are ${sp.heaps.length} heaps of ${many}: ${sp.heaps.map((h, i) => `${HEAP[i]} has ${h}`).join(', ')}. You and the computer take turns; on a turn, take any number of ${many} (at least one) from a single heap. Whoever takes the last ${one} wins.`;
      idea =
        'Write each heap in binary and add without carrying (the nim-sum). A position with nim-sum 0 is lost for the player to move: every move makes it non-zero, and from non-zero there is always a move back to 0.';
      target = 'After each of your moves, leave heaps whose nim-sum is 0.';
      why = (hs) => `nim-sum ${nimSum(hs)}`;
    } else if (isRange(sp.takes)) {
      rules =
        sp.kind === 'race'
          ? `Race to ${sp.target}: a running total starts at ${sp.start}. You and the computer take turns adding ${orList(sp.takes)} to it. Whoever makes the total exactly ${sp.target} wins.`
          : `There is a pile of ${sp.heaps[0]} ${many}. You and the computer take turns removing ${orList(sp.takes)}. Whoever takes the last ${one} wins.`;
      idea = `Whatever the other player does, you can answer so that the two moves together make ${k + 1}. So leaving a ${sp.kind === 'race' ? `gap to ${sp.target}` : 'pile'} that is a multiple of ${k + 1} wins.`;
      target =
        sp.kind === 'race'
          ? `After each of your moves, leave the total at one of: ${Array.from({ length: Math.floor((sp.target! - sp.start!) / (k + 1)) + 1 }, (_, i) => sp.target! - i * (k + 1))
              .filter((x) => x > sp.start!)
              .reverse()
              .join(', ')}.`
          : `After each of your moves, leave a multiple of ${k + 1}.`;
      why = (hs) => (sp.kind === 'race' ? `${sp.target! - hs[0]} to go, remainder ${hs[0] % (k + 1)} on dividing by ${k + 1}` : `${hs[0]} left, remainder ${hs[0] % (k + 1)} on dividing by ${k + 1}`);
    } else {
      rules = `There is a pile of ${sp.heaps[0]} ${many}. You and the computer take turns removing exactly ${orList(sp.takes)}. Whoever takes the last ${one} wins — and if you cannot move, you lose.`;
      const lp = losingPiles(sp.heaps[0]);
      idea = 'Work up from an empty pile: a pile is lost for the player to move if every allowed move leaves a pile that is won for the other player; it is won if some move leaves a lost pile.';
      target = `Piles that are lost for the player to move, up to ${sp.heaps[0]}: ${lp.join(', ')}. After each of your moves, leave one of those.`;
      why = (hs) => (lp.includes(hs[0]) ? `${hs[0]} is a losing pile` : `${hs[0]} is a winning pile`);
    }
    const first = line[0];
    const firstText = moveText(sp, first, 'you');
    const say = (m: PlayMove, who: 'you' | 'computer') => moveText(sp, m, who);
    const bad = options(sp, sp.heaps)
      .filter((m) => wins(sp, after(sp.heaps, m)))
      .slice(0, 2);
    const steps = j.steps.map((s) => {
      const pos = positionText(sp, s.heaps);
      const done = options(sp, s.heaps).length === 0;
      const tag = done
        ? s.by === 'you'
          ? 'you made the last move and win'
          : 'the computer wins'
        : s.nextWins
          ? `winning for ${s.by === 'you' ? 'the computer' : 'you'}`
          : `losing for ${s.by === 'you' ? 'the computer' : 'you'} (${why(s.heaps)})`;
      return `${say(s.move, s.by).charAt(0).toUpperCase() + say(s.move, s.by).slice(1)} → ${pos}: ${tag}.`;
    });
    const refuse = bad.map((m) => {
      const h1 = after(sp.heaps, m);
      return `A different start such as “${say(m, 'you')}” leaves ${positionText(sp, h1)} (${why(h1)}), a winning position for the computer — it would reply “${say(computerMove(sp, h1), 'computer')}” and keep winning.`;
    });
    const table = {
      headers: ['Move', 'Who', 'Position after', 'For the player to move'],
      rows: [
        ['Start', '—', positionText(sp, sp.heaps), `winning (you), ${why(sp.heaps)}`],
        ...j.steps.map((s, i) => [
          String(i + 1),
          s.by === 'you' ? 'You' : 'Computer',
          positionText(sp, s.heaps),
          options(sp, s.heaps).length === 0 ? 'game over' : `${s.nextWins ? 'winning' : 'losing'} (${s.by === 'you' ? 'computer' : 'you'}), ${why(s.heaps)}`,
        ]),
      ],
      caption: 'One perfect game: after each of your moves, the computer is left a losing position',
    };
    const lastWords = sp.kind === 'race' ? `making ${sp.target}` : `taking the last ${one}`;
    return {
      title: variant(w, ['Beat the computer', 'Your move', 'Last one wins']),
      prompt: `${rules} You go first, and the computer never makes a mistake. Win the game${limit > 1 ? ` (you have at most ${limit} moves — plenty, if you play well)` : ''}.`,
      display: {
        blocks: [
          {
            type: 'list' as const,
            title: 'How to play',
            items: [
              sp.kind === 'nim' ? 'Choose a heap, choose how many to take, then press “Make move”.' : `Choose how many to ${sp.kind === 'race' ? 'add' : 'take'}, then press “Make move”.`,
              'The computer replies straight away; its move is read out and listed.',
              'Moves can’t be taken back. When the game ends, submit it.',
            ],
          },
        ],
      },
      interaction: { type: 'game-play', spec: sp, limit },
      answer: { type: 'game-play', line },
      hints: [
        'Work backwards from the end: a position is losing for the player to move if every move from it hands the other player a winning position, and winning if some move leaves a losing one.',
        `${target}`,
        `Start with: ${firstText}. Then, after each reply, do the same again — leave the computer a losing position.`,
      ],
      explanation: {
        answer: `Win like this: ${j.steps.map((s) => say(s.move, s.by)).join('; ')} — ${lastWords}.`,
        rule: idea,
        steps: [...steps, ...refuse],
        table,
        alternatives: [],
        skills: ['abstract reasoning', 'numerical reasoning', 'deduction'] as Skill[],
      },
      metrics: { rules: 3, steps: line.length, choices: 0 },
      fingerprint: {
        structure: `play|${sp.kind}|${sp.kind === 'nim' ? `h${sp.heaps.length}` : isRange(sp.takes) ? `k${k}` : `set${sp.takes.join('')}`}|len${line.length}${sp.kind === 'race' && sp.start ? '|run' : ''}`,
        features: [`kind:${sp.kind}`],
        detail: `${sp.heaps.join(',')}|${sp.takes.join(',')}|${sp.target ?? ''}`,
      },
      hidden: { spec: sp } satisfies PlayHidden,
    };
  },
  verify(p: Puzzle) {
    if (p.interaction.type !== 'game-play' || p.answer.type !== 'game-play') return ['wrong interaction'];
    const sp = p.interaction.spec;
    // theory, not search: nim-sum; remainder mod k+1; Grundy values by mex for any other set
    const grundy: number[] = [];
    const g = (h: number): number => {
      for (let x = grundy.length; x <= h; x++) {
        const seen = new Set(sp.takes.filter((t) => t <= x).map((t) => grundy[x - t]));
        let m = 0;
        while (seen.has(m)) m++;
        grundy.push(m);
      }
      return grundy[h];
    };
    const lostForMover = (hs: number[]) => (sp.kind === 'nim' ? nimSum(hs) === 0 : isRange(sp.takes) ? hs[0] % (Math.max(...sp.takes) + 1) === 0 : g(hs[0]) === 0);
    if (lostForMover(sp.heaps)) return ['you do not start from a winning position'];
    let hs = sp.heaps.slice();
    for (const [i, t] of p.answer.line) {
      if (sp.kind === 'nim' ? t < 1 || t > hs[i] : !sp.takes.includes(t) || t > hs[i]) return ['an illegal move in the example game'];
      hs = hs.map((h, j) => (j === i ? h - t : h));
      if (!lostForMover(hs)) return ['a move in the example game does not leave a losing position'];
      if (hs.every((h) => (sp.kind === 'nim' ? h === 0 : !sp.takes.some((x) => x <= h)))) return [];
      const c = computerMove(sp, hs);
      hs = hs.map((h, j) => (j === c[0] ? h - c[1] : h));
      if (hs.every((h) => (sp.kind === 'nim' ? h === 0 : !sp.takes.some((x) => x <= h)))) return ['the computer wins the example game'];
    }
    return ['the example game does not finish'];
  },
};
