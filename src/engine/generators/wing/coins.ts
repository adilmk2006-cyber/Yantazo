/**
 * W19 — the counterfeit coin (Curiosity Wing, Curios). One coin among N is
 * fake: heavier or lighter (sometimes the puzzle says which).
 *
 *  - results: given two or three weighings and how they came out, which
 *    coin is fake (and is it heavy or light)? Asked only when exactly one of
 *    the 2N (or N) possibilities fits every result.
 *  - first: which first weighing still guarantees finding the fake, and
 *    whether it is heavy or light, in three weighings? Checked by an
 *    exhaustive minimax over every way to continue.
 *  - fewest: what is the fewest weighings that always finds it?
 *
 * Tier 1: results with the direction known (two weighings); fewest with the
 * direction known. Tier 2: results with the direction unknown; fewest.
 * Tier 3: results over 10–12 coins and three weighings; first weighing for
 * 9–12 coins; fewest with the direction unknown. Tier 4: first weighing with
 * a spare genuine coin (up to 13 coins); harder results.
 *
 * The explanation includes a balance to experiment with.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle, ScaleVisual, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Hyp, Kinds, PanCounts, Tilt, Weighing } from '../../curios/coins';
import { afterWeighing, consistent, firstWeighingWorks, hypotheses, minWeighings, outcome, solvable, start } from '../../curios/coins';

type Mode = 'results' | 'first' | 'fewest';
const TILT: Record<Tilt, string> = { left: 'the left pan went down', right: 'the right pan went down', level: 'the pans balanced' };
const WOULD: Record<Tilt, string> = { left: 'made the left pan go down', right: 'made the right pan go down', level: 'balanced the pans' };
const hypText = (h: Hyp, known?: 'heavy' | 'light') => (known ? `Coin ${h.coin}` : `Coin ${h.coin}, ${h.heavy ? 'heavier' : 'lighter'}`);

interface CoinsHidden {
  mode: Mode;
  N: number;
  known?: 'heavy' | 'light';
  genuine?: number;
  ws?: Weighing[];
  rs?: Tilt[];
  k?: number;
  [key: string]: unknown;
}

function randomWeighing(rng: Rng, N: number): Weighing {
  const size = rng.int(1, Math.floor(N / 2));
  const coins = rng.shuffle(Array.from({ length: N }, (_, i) => i + 1));
  return { left: coins.slice(0, size).sort((a, b) => a - b), right: coins.slice(size, 2 * size).sort((a, b) => a - b) };
}

const wText = (w: Weighing) => `${w.left.join(' ')} against ${w.right.join(' ')}`;
const panText = (p: PanCounts, gLabel = 'the genuine coin') => [p.u ? `${p.u} coin${p.u === 1 ? '' : 's'}` : '', p.g ? gLabel : ''].filter(Boolean).join(' and ');

export const wingCoins: GeneratorDef = {
  id: 'wing.coins',
  category: 'curios',
  version: 1,
  family: 'Counterfeit coin',
  description: 'Find the fake coin with a balance scale: read the weighings, plan the first one, count the fewest.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const title = variant(w, ['The fake coin', 'Balance scale', 'Odd one out']);
    const mode: Mode =
      difficulty === 1
        ? rng.pick(['results', 'results', 'fewest'])
        : difficulty === 2
          ? rng.pick(['results', 'results', 'fewest'])
          : difficulty === 3
            ? rng.pick(['results', 'first', 'fewest'])
            : rng.pick(['first', 'first', 'results']);
    const skills = ['deduction', 'hypothesis testing', 'constraint satisfaction'] as Skill[];
    const story = variant(w, [
      (n: number) => `A jeweller has ${n} gold coins that look the same, numbered 1 to ${n}. One is a fake`,
      (n: number) => `A collector has ${n} identical-looking coins, numbered 1 to ${n}. One of them is counterfeit`,
      (n: number) => `There are ${n} coins on the table, numbered 1 to ${n}. Exactly one is forged`,
    ]);

    if (mode === 'results') {
      const known: 'heavy' | 'light' | undefined = difficulty === 1 ? rng.pick(['heavy', 'light']) : undefined;
      const N = difficulty === 1 ? rng.int(6, 9) : difficulty === 2 ? rng.int(6, 9) : rng.int(10, 12);
      const count = difficulty <= 2 ? (known ? 2 : rng.pick([2, 3])) : 3;
      const truth = rng.pick(hypotheses(N, known));
      for (let t = 0; t < 300; t++) {
        const ws = Array.from({ length: count }, () => randomWeighing(rng, N));
        if (difficulty >= 3 && ws.some((x) => x.left.length < 2)) continue;
        const rs = ws.map((x) => outcome(x, truth));
        const fit = consistent(N, ws, rs, known);
        if (fit.length !== 1) continue;
        // every weighing matters: dropping any one leaves more than one possibility
        if (
          ws.some(
            (_, i) =>
              consistent(
                N,
                ws.filter((__, j) => j !== i),
                rs.filter((__, j) => j !== i),
                known,
              ).length === 1,
          )
        )
          continue;
        // wrong options: possibilities that fit all but one weighing
        const near = hypotheses(N, known)
          .filter((h) => !(h.coin === truth.coin && h.heavy === truth.heavy))
          .map((h) => ({ h, bad: ws.findIndex((x, i) => outcome(x, h) !== rs[i]) }))
          .filter((x) => ws.filter((y, i) => outcome(y, x.h) !== rs[i]).length === 1);
        const others = rng.shuffle(near);
        const picks = others.slice(0, 3);
        if (picks.length < 3) continue;
        const built = buildChoices(
          { key: hypText(truth, known), text: hypText(truth, known) },
          picks.map(({ h, bad }) => ({
            key: hypText(h, known),
            text: hypText(h, known),
            reason: `If ${hypText(h, known).toLowerCase()} were fake${known ? '' : ''}, weighing ${bad + 1} (${wText(ws[bad])}) would have ${WOULD[outcome(ws[bad], h)]} — but ${TILT[rs[bad]]}.`,
          })),
          rng,
        );
        const visuals: ScaleVisual[] = ws.map((x, i) => ({ kind: 'scale', left: x.left, right: x.right, tilt: rs[i], title: `Weighing ${i + 1}` }));
        let alive = hypotheses(N, known);
        const steps = ws.map((x, i) => {
          alive = alive.filter((h) => outcome(x, h) === rs[i]);
          const desc =
            rs[i] === 'level'
              ? `every coin on the scale is genuine`
              : known
                ? `the fake is on the ${known === (rs[i] === 'left' ? 'heavy' : 'light') ? 'left' : 'right'} pan`
                : `the fake is a heavy coin on the ${rs[i]} pan or a light coin on the other`;
          return `Weighing ${i + 1} (${wText(x)}): ${TILT[rs[i]]}, so ${desc}. Still possible: ${alive.map((h) => hypText(h, known).replace('Coin ', '')).join('; ')}.`;
        });
        return {
          title,
          prompt: `${story(N)}${known ? `, and it is ${known === 'heavy' ? 'heavier' : 'lighter'} than the others` : ' — heavier or lighter, nobody knows which'}; every genuine coin weighs the same. These weighings were made on a balance scale. ${known ? 'Which coin is the fake?' : 'Which coin is the fake, and is it heavier or lighter?'}`,
          display: { blocks: visuals.map((v) => ({ type: 'visual' as const, visual: v, size: 'sm' as const })) },
          interaction: { type: 'choice', choices: built.choices, columns: 2 },
          answer: { type: 'choice', correct: built.correctId },
          hints: [
            'A balanced weighing clears every coin on the scale.',
            known
              ? `If a pan goes down, the ${known === 'heavy' ? 'heavier' : 'lighter'} fake must be on the ${known === 'heavy' ? 'lower' : 'higher'} pan.`
              : 'If a pan goes down, the fake is either a heavy coin on that pan or a light coin on the other.',
            'Go through the weighings one by one, crossing out every possibility that disagrees.',
          ],
          explanation: {
            answer: `${hypText(truth, known)}.`,
            rule: known
              ? 'Each weighing either clears the coins on the scale or points to one pan.'
              : 'Keep a list of possibilities — each coin heavy or light — and cross out any that disagrees with a result.',
            steps,
            alternatives: built.alternatives,
            skills,
            sandbox: { kind: 'scale', coins: N, fake: truth, known },
          },
          metrics: { rules: 2, steps: count, choices: 4 },
          fingerprint: {
            structure: `coins|results|${known ? 'known' : 'unknown'}|w${count}|${rs.map((r) => r[0]).join('')}|${truth.heavy ? 'h' : 'l'}`,
            features: [`N:${N}`],
            detail: JSON.stringify({ ws, rs }),
          },
          hidden: { mode, N, known, ws, rs } satisfies CoinsHidden,
        };
      }
      reject('no set of weighings with exactly one answer');
    }

    if (mode === 'fewest') {
      const known: 'heavy' | 'light' | undefined = difficulty <= 2 ? rng.pick(['heavy', 'light']) : undefined;
      const N = known ? rng.int(4, 30) : rng.int(3, 12);
      const k = minWeighings(N, known);
      const poss = known ? N : 2 * N;
      const wrongs = [
        {
          v: k - 1,
          why:
            k - 1 === 0
              ? 'With no weighing at all there is nothing to go on.'
              : `${k - 1} weighing${k - 1 === 1 ? '' : 's'} can end in at most ${3 ** (k - 1)} different ways${known ? '' : ' (and less once the pans must hold equal numbers)'}${3 ** (k - 1) < poss ? `, fewer than the ${poss} possibilities` : ', and no plan separates them all'}.`,
        },
        { v: k + 1, why: `${k} already always suffice${k === 1 ? '' : ': the first weighing splits the possibilities into three groups small enough for the rest'}.` },
        { v: Math.ceil(Math.log2(poss)), why: 'That counts each weighing as a yes/no question, but a balance has three results: left down, right down or level.' },
        { v: N - 1, why: 'That tests one coin at a time; weighing groups of coins is much faster.' },
        { v: Math.ceil(N / 2), why: 'That weighs coins two at a time; weighing larger groups is faster.' },
      ]
        .filter((x) => x.v >= 0 && x.v !== k)
        .filter((x, i, a) => a.findIndex((y) => y.v === x.v) === i)
        .slice(0, 3);
      if (wrongs.length < 3) reject('too few wrong counts');
      const built = buildChoices(
        { key: String(k), text: String(k) },
        wrongs.map((x) => ({ key: String(x.v), text: String(x.v), reason: x.why })),
        rng,
      );
      return {
        title,
        prompt: `${story(N)}${known ? `, and it is ${known === 'heavy' ? 'heavier' : 'lighter'} than the others` : ' — heavier or lighter, nobody knows which'}. Using only a balance scale (no weights), what is the fewest number of weighings that is always enough to find the fake${known ? '' : ' and say whether it is heavier or lighter'}?`,
        display: { blocks: [{ type: 'visual' as const, visual: { kind: 'scale', left: [], right: [], tilt: 'level' } as ScaleVisual, size: 'sm' as const }] },
        interaction: { type: 'number', placeholder: 'Weighings', fallback: built.choices },
        answer: { type: 'number', value: k, fallbackCorrect: built.correctId },
        hints: [
          'Each weighing has three possible results, not two.',
          known ? 'Split the coins into three groups: two on the scale, one off.' : 'Count the possibilities: each coin could be the fake, and heavy or light.',
          'Each extra weighing can at most triple the number of possibilities you can tell apart.',
        ],
        explanation: {
          answer: `${k} weighing${k === 1 ? '' : 's'}.`,
          rule: 'Each weighing has three results, so k weighings can separate at most 3^k possibilities — and a good plan gets close to that.',
          steps: known
            ? [
                `There are ${N} possibilities (one per coin).`,
                `${k - 1} weighing${k - 1 === 1 ? '' : 's'} give at most ${3 ** (k - 1)} results — not enough.`,
                `${k} weighing${k === 1 ? '' : 's'} give ${3 ** k}: split the coins into three nearly equal groups each time, two on the pans and one off.`,
              ]
            : [
                `There are ${poss} possibilities: each coin, heavy or light.`,
                `An exhaustive search over every plan shows ${k - 1} weighing${k - 1 === 1 ? '' : 's'} cannot always succeed, but ${k} can.`,
                `(With the pans holding equal numbers and no spare genuine coin, ${k} weighings can handle at most ${(3 ** k - 3) / 2} coins.)`,
              ],
          alternatives: built.alternatives,
          skills,
          sandbox: { kind: 'scale', coins: Math.min(N, 13), fake: { coin: 1, heavy: known !== 'light' }, known },
        },
        metrics: { rules: 2, steps: 3, choices: 4 },
        fingerprint: { structure: `coins|fewest|${known ? 'known' : 'unknown'}|k${k}|${known ? (N === 3 ** (k - 1) + 1 ? 'edge' : 'mid') : 'u'}`, features: [`N:${N}`], detail: `${N}|${known}` },
        hidden: { mode, N, known, k } satisfies CoinsHidden,
      };
    }

    // first weighing (direction unknown), three weighings
    const genuine = difficulty === 4 && rng.chance(0.6) ? 1 : 0;
    const N = genuine ? rng.int(10, 13) : rng.int(9, 12);
    const s: Kinds = start(N, undefined, genuine);
    const z: PanCounts = { u: 0, h: 0, l: 0, g: 0 };
    const options: { L: PanCounts; R: PanCounts }[] = [];
    for (let a = 1; 2 * a <= N; a++) options.push({ L: { ...z, u: a }, R: { ...z, u: a } });
    if (genuine) for (let a = 2; 2 * a - 1 <= N; a++) options.push({ L: { ...z, u: a }, R: { ...z, u: a - 1, g: 1 } });
    const works = options.filter((o) => firstWeighingWorks(s, o.L, o.R, 3));
    if (!works.length) reject('no first weighing works');
    const fails = options.filter((o) => !works.includes(o));
    const right = rng.pick(works);
    const wrong = rng.shuffle(fails).slice(0, 3);
    if (wrong.length < 2) reject('too few failing weighings');
    const text = (o: { L: PanCounts; R: PanCounts }) => `${panText(o.L)} against ${panText(o.R)}`;
    const why = (o: { L: PanCounts; R: PanCounts }) => {
      const a = afterWeighing(s, o.L, o.R);
      const bad = (['left', 'level', 'right'] as Tilt[]).find((t) => !solvable(a[t], 2))!;
      const st = a[bad];
      const n = 2 * st.u + st.h + st.l;
      const when = bad === 'level' ? 'If the pans balance' : 'If a pan goes down';
      return n > 9
        ? `${when}, ${n} possibilities remain, but two more weighings can tell apart at most 9.`
        : `${when}, ${n} possibilities remain, and a search of every way to continue shows no two weighings always separate them.`;
    };
    const built = buildChoices(
      { key: text(right), text: text(right) },
      wrong.map((o) => ({ key: text(o), text: text(o), reason: why(o) })),
      rng,
    );
    const a = afterWeighing(s, right.L, right.R);
    return {
      title,
      prompt: `${story(N)} — heavier or lighter, nobody knows which; every genuine coin weighs the same.${genuine ? ' You also have one extra coin that you know is genuine.' : ''} You have a balance scale and three weighings to find the fake and say whether it is heavier or lighter, whatever happens. Which first weighing still makes that possible?`,
      display: { blocks: [{ type: 'visual' as const, visual: { kind: 'scale', left: [], right: [], tilt: 'level' } as ScaleVisual, size: 'sm' as const }] },
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        `Count the possibilities: ${N} coins, each heavy or light — ${2 * N} in all.`,
        'After the first weighing, two weighings remain, and they can tell apart at most 9 possibilities.',
        'Check all three results of the first weighing: left down, right down and balanced.',
      ],
      explanation: {
        answer: `${text(right)}.`,
        rule: 'After the first weighing every one of its three results must leave few enough possibilities — and the right mix of coins — for the last two weighings.',
        steps: [
          `${2 * N} possibilities at the start.`,
          `If a pan goes down: ${2 * a.left.u + a.left.h + a.left.l} possibilities (each coin on the lower pan heavy, or on the higher pan light).`,
          `If the pans balance: ${2 * a.level.u + a.level.h + a.level.l} possibilities among the coins left off${a.level.g ? ', with genuine coins now known to help' : ''}.`,
          'A search of every way to continue confirms two more weighings always finish the job.',
        ],
        alternatives: built.alternatives,
        skills,
        sandbox: { kind: 'scale', coins: N, fake: { coin: 1, heavy: true } },
      },
      metrics: { rules: 3, steps: 4, choices: 4 },
      fingerprint: { structure: `coins|first|N${N}|g${genuine}|${right.R.g ? 'mixed' : 'plain'}`, features: [`N:${N}`], detail: `${N}|${genuine}` },
      hidden: { mode, N, genuine } satisfies CoinsHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as CoinsHidden;
    if (h.mode === 'results') {
      // a second way: weigh by numbers (genuine 10, fake 11 or 9) and compare pan totals
      const fits: string[] = [];
      for (let c = 1; c <= h.N; c++)
        for (const heavy of [true, false]) {
          if (h.known && heavy !== (h.known === 'heavy')) continue;
          const wt = (x: number) => (x === c ? (heavy ? 11 : 9) : 10);
          const ok = h.ws!.every((w, i) => {
            const d = w.left.reduce((s2, x) => s2 + wt(x), 0) - w.right.reduce((s2, x) => s2 + wt(x), 0);
            return (d > 0 ? 'left' : d < 0 ? 'right' : 'level') === h.rs![i];
          });
          if (ok) fits.push(hypText({ coin: c, heavy }, h.known));
        }
      if (fits.length !== 1) return [`${fits.length} possibilities fit the weighings`];
      const correct = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text : '';
      if (correct !== fits[0]) return [`the weights say ${fits[0]}`];
      return [];
    }
    if (h.mode === 'fewest') {
      const k = minWeighings(h.N, h.known);
      if (p.answer.type !== 'number' || p.answer.value !== k) return [`the minimax says ${k}`];
      // and k − 1 really fails
      if (solvable(start(h.N, h.known), k - 1)) return ['one fewer weighing would do'];
      return [];
    }
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const s = start(h.N, undefined, h.genuine ?? 0);
    for (const c of p.interaction.choices) {
      const m = /^(\d+) coins?(?: and the genuine coin)? against (\d+) coins?( and the genuine coin)?$/.exec(c.text!);
      if (!m) return [`cannot read option ${c.text}`];
      const L: PanCounts = { u: Number(m[1]), h: 0, l: 0, g: 0 };
      const R: PanCounts = { u: Number(m[2]), h: 0, l: 0, g: m[3] ? 1 : 0 };
      const ok = firstWeighingWorks(s, L, R, 3);
      if (ok !== (c.id === p.answer.correct)) return [`option ${c.text} ${ok ? 'works' : 'fails'}`];
    }
    return [];
  },
};
