/**
 * G4 — truels (Games & Strategy room), told as paintball: three players,
 * each hits with a stated chance; they take turns in a fixed order; a player
 * who is hit is out; on a turn a player may aim at someone or fire into the
 * air on purpose. The prompt states the assumptions: with three in, the
 * others always aim at the best shot still in; with two left, they aim at
 * each other; everyone wants to be the last one in.
 *
 * Tier 1: the weakest fires first, the best never misses — whom should the
 * weakest aim at? Tier 2: the best shot can miss too; the same question, or
 * who is most likely to win. Tier 3: any firing order; the question may be
 * about the middle player. Tier 4: also "what is the weakest player's chance
 * of winning, playing their best?" (an exact fraction).
 *
 * Exact chances by solving the absorbing Markov chain (`games/truel.ts`);
 * `verify()` re-solves by repeated averaging and checks the answer is a best
 * response. Candidates where two choices tie exactly are rejected.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { DuelVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Aim, Truel } from '../../games/truel';
import { aimOf, choices, fracWord, sameFrac } from '../../games/truel';
import type { Frac } from '../../chance/frac';
import { eq, frac } from '../../chance/frac';

type Question = 'aim' | 'winner' | 'chance';
const CHANCES: [number, number][] = [
  [1, 4],
  [1, 3],
  [2, 5],
  [1, 2],
  [3, 5],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 6],
];
const val = (f: Frac) => f.n / f.d;
/** "2/3", or "every time" for a sure shot. */
const chanceWord = (f: Frac) => (f.n === f.d ? 'every time' : fracWord(f));
const cmp = (a: Frac, b: Frac) => a.n * b.d - b.n * a.d;

function pickChances(rng: Rng, difficulty: number): Frac[] {
  const pool = rng.sample(CHANCES, 3).map(([n, d]) => frac(n, d));
  if (difficulty === 1) {
    const two = rng.sample(CHANCES, 2).map(([n, d]) => frac(n, d));
    two.sort(cmp);
    return [...two, frac(1)];
  }
  return pool.sort(cmp);
}

interface TruelHidden {
  q: Question;
  t: Truel;
  chooser: number;
  [k: string]: unknown;
}

export const gameTruel: GeneratorDef = {
  id: 'game.truel',
  category: 'games',
  version: 1,
  family: 'Truels',
  description: 'Three players, three hit chances, one winner: whom to aim at — and is missing on purpose best?',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const names = variant(w, [
      ['Ada', 'Bex', 'Cal'],
      ['Ivo', 'Jun', 'Kit'],
      ['Mo', 'Nia', 'Oz'],
    ]);
    const p = pickChances(rng, difficulty); // weakest, middle, best
    const order = difficulty <= 2 ? [0, 1, 2] : rng.shuffle([0, 1, 2]);
    const t: Truel = { names, p, order };
    const q: Question =
      difficulty === 1
        ? rng.pick(['aim', 'aim', 'winner'])
        : difficulty === 2
          ? rng.pick(['aim', 'aim', 'winner'])
          : difficulty === 3
            ? rng.pick(['aim', 'winner'])
            : rng.pick(['aim', 'winner', 'chance']);
    const chooser = difficulty >= 3 && q === 'aim' && rng.chance(0.35) ? 1 : 0;
    const opts = choices(t, chooser);
    // exact ties between the chooser's options are rejected
    for (let i = 0; i < opts.length; i++) for (let j = i + 1; j < opts.length; j++) if (eq(opts[i].s[chooser], opts[j].s[chooser])) reject('two choices tie exactly');
    const best = opts.reduce((a, b) => (cmp(b.s[chooser], a.s[chooser]) > 0 ? b : a));
    const s = best.s;
    const aimText = (a: Aim) => (a === 'air' ? 'Fire into the air' : `Aim at ${names[a]} (${p[a].n === p[a].d ? 'never misses' : `hits ${fracWord(p[a])}`})`);
    const aimDoing = (a: Aim) => (a === 'air' ? 'firing into the air' : `aiming at ${names[a]}`);
    const ord = ['first', 'second', 'third'];
    const facts = names.map((n, i) => `${n} hits ${p[i].n === p[i].d ? 'every time' : `${fracWord(p[i])} of the time`} and goes ${ord[order.indexOf(i)]}.`);
    const assumptions = [
      'Players take turns in this order, over and over, skipping anyone who is out.',
      'A player who is hit is out. On a turn, a player may aim at anyone still in, or fire into the air on purpose.',
      `While all three are in, ${chooser === 0 ? names.slice(1).join(' and ') : `${names[0]} and ${names[2]}`} always aim at the best shot still in (not counting themselves).`,
      'With two left, they aim at each other. Everyone wants to be the last one in, and plays to win.',
    ];
    const visual: DuelVisual = { kind: 'duel', shooters: names.map((n, i) => ({ name: n, chance: chanceWord(p[i]) })), order };
    const answerVisual: DuelVisual = { ...visual, survive: s.map(fracWord) };
    const skills = ['abstract reasoning', 'numerical reasoning', 'hypothesis testing'] as Skill[];
    const hidden: TruelHidden = { q, t, chooser, bestAim: best.aim };
    const C = names[chooser];
    const why = (a: Aim): string => {
      if (a === 'air') return `Firing into the air keeps ${C} out of the fight: the other two aim at each other, and ${C} then gets the first shot in the duel that follows.`;
      const left = [0, 1, 2].filter((x) => x !== chooser && x !== a)[0];
      return `If ${C} hits ${names[a]}, the duel that follows is against ${names[left]} (${p[left].n === p[left].d ? 'never misses' : `hits ${fracWord(p[left])}`})${order.indexOf(left) === (order.indexOf(chooser) + 1) % 3 ? `, who shoots next` : ''}.`;
    };
    const stepLines = opts.map((o) => `${aimText(o.aim)}: ${C} wins with chance ${fracWord(o.s[chooser])} (about ${Math.round(val(o.s[chooser]) * 100)}%).`);
    const display = {
      blocks: [
        { type: 'visual' as const, visual },
        { type: 'list' as const, title: 'The rules', items: [...facts, ...assumptions] },
      ],
    };
    const intro = variant(w, [
      'Three friends play a game of paintball, one against one against one.',
      'A three-way paintball match: the last player not hit wins.',
      'Three players settle a paintball contest, each for themselves.',
    ]);

    if (q === 'aim') {
      const built = buildChoices(
        { key: String(best.aim), text: aimText(best.aim) },
        opts
          .filter((o) => o !== best)
          .map((o) => ({
            key: String(o.aim),
            text: aimText(o.aim),
            reason: `${C} would win with chance ${fracWord(o.s[chooser])}, less than ${fracWord(best.s[chooser])} from ${aimDoing(best.aim)}. ${why(o.aim)}`,
          })),
        rng,
      );
      return {
        title: variant(w, ['Three-way paintball', 'Whom to aim at?', 'The weakest shot']),
        prompt: `${intro} With all three still in, it is ${C}'s turn. What should ${C} do to have the best chance of winning?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Ask what happens after each choice: who is left, and who shoots next?',
          'Removing the strongest player is not always good for you — think about who then aims at you.',
          'Missing on purpose is allowed: sometimes it is better to let the others fight.',
        ],
        explanation: {
          answer: `${aimText(best.aim)}.`,
          rule: `Compare ${C}'s chance of winning after each choice — the others play as stated.`,
          steps: [...stepLines, why(best.aim)],
          alternatives: built.alternatives,
          skills,
          answerVisual,
        },
        metrics: { rules: 6, steps: 4, choices: 3 },
        fingerprint: {
          structure: `truel|aim|${best.aim === 'air' ? 'air' : best.aim === 2 ? 'best' : 'other'}|w${Math.min(4, Math.floor(val(best.s[chooser]) * 10))}|${eq(p[2], frac(1)) ? 'sure' : 'unsure'}|c${chooser}|o${order.join('')}`,
          features: [`p:${p.map(fracWord).join(',')}`],
          detail: JSON.stringify({ p: p.map(fracWord), order }),
        },
        hidden,
      };
    }

    if (q === 'winner') {
      const top = [0, 1, 2].reduce((a, b) => (cmp(s[b], s[a]) > 0 ? b : a));
      if ([0, 1, 2].some((i) => i !== top && eq(s[i], s[top]))) reject('a tie for most likely winner');
      const built = buildChoices(
        { key: String(top), text: names[top] },
        [0, 1, 2].filter((i) => i !== top).map((i) => ({ key: String(i), text: names[i], reason: `${names[i]} wins with chance ${fracWord(s[i])}; ${names[top]} with ${fracWord(s[top])}.` })),
        rng,
      );
      return {
        title: variant(w, ['Last one standing', 'Who wins?', 'Three-way paintball']),
        prompt: `${intro} ${C} plays as well as possible too. Who is most likely to win?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: ['The best shot is everyone’s first target.', `Work out ${C}'s best first move, then follow the game from there.`, 'The weakest player is not always the least likely to win.'],
        explanation: {
          answer: `${names[top]}.`,
          rule: 'Being the biggest threat makes you everyone’s target.',
          steps: [...stepLines, `So ${C} chooses ${aimDoing(best.aim)}. Chances of winning: ${names.map((n, i) => `${n} ${fracWord(s[i])}`).join(', ')}.`],
          alternatives: built.alternatives,
          skills,
          answerVisual,
        },
        metrics: { rules: 6, steps: 4, choices: 3 },
        fingerprint: {
          structure: `truel|winner|${top === 0 ? 'weakest' : top === 1 ? 'middle' : 'best'}|${eq(p[2], frac(1)) ? 'sure' : 'unsure'}|o${order.join('')}`,
          features: [`p:${p.map(fracWord).join(',')}`],
          detail: JSON.stringify({ p: p.map(fracWord), order }),
        },
        hidden,
      };
    }

    // chance
    const mine = s[chooser];
    const wrongs = [
      ...opts.filter((o) => o !== best).map((o) => ({ f: o.s[chooser], why: `That is ${C}'s chance after ${aimDoing(o.aim)} — not the best choice.` })),
      { f: frac(1, 3), why: 'One in three would be true only if everyone were equally good.' },
      { f: p[chooser], why: `That is ${C}'s chance of hitting with one shot, not of winning the game.` },
    ]
      .filter((x) => !sameFrac(x.f, mine))
      .filter((x, i, a) => a.findIndex((y) => eq(y.f, x.f)) === i)
      .slice(0, 3);
    if (wrongs.length < 3) reject('too few distinct wrong chances');
    const built = buildChoices(
      { key: fracWord(mine), text: fracWord(mine) },
      wrongs.map((x) => ({ key: fracWord(x.f), text: fracWord(x.f), reason: x.why })),
      rng,
    );
    return {
      title: variant(w, ['Odds of winning', 'Exact chances', 'Three-way paintball']),
      prompt: `${intro} ${C} plays as well as possible. What is ${C}'s chance of winning?`,
      display,
      interaction: { type: 'choice', choices: built.choices, columns: 2 },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        `First find ${C}'s best move with all three in.`,
        'A duel where you shoot first and hit with chance p against q: you win with chance p ÷ (1 − (1 − p)(1 − q)).',
        'Add up the chances of each way the three-way stage can end.',
      ],
      explanation: {
        answer: `${fracWord(mine)}.`,
        rule: 'Each stage either ends or repeats; the chances come from solving those repeats exactly.',
        steps: [...stepLines, `${C}'s best choice is ${aimDoing(best.aim)}, giving ${fracWord(mine)}.`],
        alternatives: built.alternatives,
        skills,
        answerVisual,
      },
      metrics: { rules: 6, steps: 4, choices: 4 },
      fingerprint: {
        structure: `truel|chance|${best.aim === 'air' ? 'air' : 'aim'}|o${order.join('')}`,
        features: [`p:${p.map(fracWord).join(',')}`],
        detail: JSON.stringify({ p: p.map(fracWord), order }),
      },
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as TruelHidden & { bestAim: Aim };
    const t = h.t;
    // a second way: repeated averaging (value iteration) over the same states, in floating point
    const win = (choice: Aim): number[] => {
      const memo = new Map<string, number[]>();
      const states: { alive: number[]; pos: number }[] = [];
      const k = (al: number[], pos: number) => `${al.join('')}|${pos}`;
      const visit = (al: number[], pos: number) => {
        if (al.length < 2 || memo.has(k(al, pos))) return;
        memo.set(k(al, pos), [0, 0, 0]);
        states.push({ alive: al, pos });
        const sh = t.order[pos];
        let np = pos;
        do np = (np + 1) % 3;
        while (!al.includes(t.order[np]));
        visit(al, np);
        const aim = aimOf(t, sh, al, h.chooser, choice);
        if (aim !== 'air') {
          const left = al.filter((x) => x !== aim);
          let lp = pos;
          do lp = (lp + 1) % 3;
          while (!left.includes(t.order[lp]) && left.length > 1);
          visit(left, lp);
        }
      };
      visit([0, 1, 2], 0);
      for (let it = 0; it < 600; it++)
        for (const st of states) {
          const sh = t.order[st.pos];
          const aim = aimOf(t, sh, st.alive, h.chooser, choice);
          const ph = aim === 'air' ? 0 : t.p[sh].n / t.p[sh].d;
          let np = st.pos;
          do np = (np + 1) % 3;
          while (!st.alive.includes(t.order[np]));
          const miss = memo.get(k(st.alive, np))!;
          let hit = [0, 0, 0];
          if (aim !== 'air') {
            const left = st.alive.filter((x) => x !== aim);
            if (left.length === 1) hit = [0, 1, 2].map((i) => (i === left[0] ? 1 : 0));
            else {
              let lp = st.pos;
              do lp = (lp + 1) % 3;
              while (!left.includes(t.order[lp]));
              hit = memo.get(k(left, lp))!;
            }
          }
          memo.set(
            k(st.alive, st.pos),
            [0, 1, 2].map((i) => ph * hit[i] + (1 - ph) * miss[i]),
          );
        }
      return memo.get(k([0, 1, 2], 0))!;
    };
    const aims: Aim[] = [...[0, 1, 2].filter((x) => x !== h.chooser), 'air'];
    const res = aims.map((a) => ({ a, w: win(a) }));
    const best = res.reduce((x, y) => (y.w[h.chooser] > x.w[h.chooser] ? y : x));
    if (best.a !== h.bestAim) return ['value iteration finds a different best choice'];
    const correct = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text! : '';
    if (h.q === 'chance') {
      const [n, d] = correct.split('/').map(Number);
      if (Math.abs(n / d - best.w[h.chooser]) > 1e-9) return ['value iteration gives a different chance'];
    }
    if (h.q === 'winner') {
      const top = [0, 1, 2].reduce((a, b) => (best.w[b] > best.w[a] ? b : a));
      if (correct !== t.names[top]) return ['value iteration gives a different winner'];
    }
    return [];
  },
};
