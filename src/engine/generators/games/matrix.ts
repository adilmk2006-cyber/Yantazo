/**
 * G2 — payoff matrices (Games & Strategy room). Two players choose at the
 * same time; the prompt states that each wants the most for themselves and
 * knows the whole table.
 *
 * Tier 1: 2×2 — "does X have a dominant strategy, and which?" and the
 * prisoner's-dilemma paradox ("which outcome is stable, and which is best for
 * both?"). Tier 2: 2×2 — "which outcomes are stable?" (multi: none, one or
 * two), and the paradox. Tier 3: 3×3 — repeated removal of strictly
 * dominated strategies, stable outcomes, dominant strategies. Tier 4: the
 * row player's mixing probability in a 2×2 game with no stable outcome
 * (exact fraction), and longer eliminations or stable outcomes in 3×3.
 *
 * Themes: two cafés setting prices, two drivers heading for each other,
 * two firms deciding whether to advertise, two hunters, two countries and a
 * shared lake, a penalty kick and a ticket inspector.
 *
 * Answers come from best replies (`games/matrix.ts`); `verify()` re-derives
 * them a second way (`games/matrixCheck.ts`).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { PayoffVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Cell, MatrixGame } from '../../games/matrix';
import { C, R, bestCol, bestRow, dominant, eliminate, fracText, mixCol, mixRow, mixRowOwn, oneMinus, stable } from '../../games/matrix';
import { dominantByPairs, eliminateColsFirst, indifferenceP, stableByDeviation } from '../../games/matrixCheck';
import { eq, frac } from '../../chance/frac';

type Question = 'dominant' | 'paradox' | 'stable' | 'eliminate' | 'mix';
type Shape = 'pd' | 'chicken' | 'stag' | 'random' | 'cycle';

interface Theme {
  key: string;
  rowP: string;
  colP: string;
  rowS: string[];
  colS: string[];
  unit: string;
  setting: string;
  /** Setting for random payoffs, which need not follow the story. */
  neutral?: string;
  /** Which shapes suit the story; for pd/chicken/stag, index 0 is the cooperative choice. */
  shapes: Shape[];
}

const THEMES: Theme[] = [
  {
    key: 'cafes',
    rowP: 'Café Rosa',
    colP: 'Café Lune',
    rowS: ['High prices', 'Low prices', 'Middle prices'],
    colS: ['High prices', 'Low prices', 'Middle prices'],
    unit: 'profit (£100s)',
    setting: 'Two cafés on the same street each set their prices for the week.',
    neutral: 'Two cafés on the same street each choose a price level for the week; the table shows each café’s profit for every pair of choices.',
    shapes: ['pd', 'random'],
  },
  {
    key: 'drivers',
    rowP: 'Kit',
    colP: 'Ash',
    rowS: ['Swerve', 'Drive straight', 'Slow down'],
    colS: ['Swerve', 'Drive straight', 'Slow down'],
    unit: 'points',
    setting: 'Two drivers race towards each other down a narrow road; whoever swerves looks timid, and if neither does, both crash.',
    shapes: ['chicken'],
  },
  {
    key: 'firms',
    rowP: 'Northfield',
    colP: 'Kestrel',
    rowS: ['Don’t advertise', 'Advertise', 'Advertise heavily'],
    colS: ['Don’t advertise', 'Advertise', 'Advertise heavily'],
    unit: 'profit (£1000s)',
    setting: 'Two snack firms each decide how much to spend on advertising this year.',
    neutral: 'Two snack firms each choose an advertising plan for the year; the table shows each firm’s profit for every pair of plans.',
    shapes: ['pd', 'random'],
  },
  {
    key: 'hunters',
    rowP: 'Oona',
    colP: 'Pell',
    rowS: ['Hunt the stag', 'Hunt hares', 'Set snares'],
    colS: ['Hunt the stag', 'Hunt hares', 'Set snares'],
    unit: 'meals',
    setting: 'Two hunters set out at dawn. A stag needs both of them; a hare can be caught alone.',
    shapes: ['stag'],
  },
  {
    key: 'lake',
    rowP: 'Velmark',
    colP: 'Ostria',
    rowS: ['Fish lightly', 'Fish heavily', 'Fish moderately'],
    colS: ['Fish lightly', 'Fish heavily', 'Fish moderately'],
    unit: 'catch (hundreds of tonnes)',
    setting: 'Two countries share a lake. Heavy fishing brings more now but shrinks next year’s stock for both.',
    neutral: 'Two countries share a lake and each sets a fishing plan; the table shows each country’s catch for every pair of plans.',
    shapes: ['pd', 'random'],
  },
  {
    key: 'penalty',
    rowP: 'Rio (shooting)',
    colP: 'Sam (in goal)',
    rowS: ['Shoot left', 'Shoot right'],
    colS: ['Dive left', 'Dive right'],
    unit: 'points (scoring chances out of 10)',
    setting: 'A penalty kick: the taker picks a side and the keeper dives, both at the same moment.',
    shapes: ['cycle'],
  },
  {
    key: 'inspector',
    rowP: 'The inspector',
    colP: 'The passenger',
    rowS: ['Check tickets', 'Don’t check'],
    colS: ['Buy a ticket', 'Ride without one'],
    unit: 'points',
    setting: 'A tram inspector decides whether to check tickets today; a passenger decides whether to buy one. Checking takes effort; a passenger caught without a ticket pays a fine.',
    shapes: ['cycle'],
  },
];

const distinct = (rng: Rng, n: number, lo: number, hi: number) =>
  rng
    .sample(
      Array.from({ length: hi - lo + 1 }, (_, i) => lo + i),
      n,
    )
    .sort((a, b) => b - a);

/** Symmetric 2×2 shapes; index 0 = cooperate (C), 1 = defect (D). Values [CC, CD, DC, DD] for the row player. */
function shaped(rng: Rng, shape: 'pd' | 'chicken' | 'stag'): [number, number][][] | null {
  const [a, b, c, d] = distinct(rng, 4, 0, 9); // a > b > c > d
  let T: number, Rw: number, P: number, S: number;
  if (shape === 'pd')
    [T, Rw, P, S] = [a, b, c, d]; // T > R > P > S
  else if (shape === 'chicken')
    [T, Rw, S, P] = [a, b, c, d]; // T > R > S > P
  else [Rw, T, P, S] = [a, b, c, d]; // R > T > P > S
  if (shape === 'pd' && 2 * Rw <= T + S) return null;
  return [
    [
      [Rw, Rw],
      [S, T],
    ],
    [
      [T, S],
      [P, P],
    ],
  ];
}

/** Random payoffs with no ties along any line a player chooses along. */
function randomPay(rng: Rng, n: number): [number, number][][] {
  const rowCols = Array.from({ length: n }, () => rng.sample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], n)); // rowCols[c][r]
  const colRows = Array.from({ length: n }, () => rng.sample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], n)); // colRows[r][c]
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => [rowCols[c][r], colRows[r][c]] as [number, number]));
}

function cyclePay(rng: Rng, theme: Theme): [number, number][][] {
  if (theme.key === 'penalty') {
    // redraw until neither player's mix is exactly a half (it would collide with the "half and half" option)
    let lo1 = 0;
    let lo2 = 0;
    let hi1 = 0;
    let hi2 = 0;
    for (let k = 0; k < 50; k++) {
      [lo1, lo2, hi1, hi2] = [rng.int(1, 4), rng.int(1, 4), rng.int(6, 9), rng.int(6, 9)];
      if (hi1 !== hi2 && hi1 - lo1 !== hi2 - lo2 && hi1 + lo1 !== hi2 + lo2) break;
    }
    // the taker scores more when the keeper dives the wrong way; the keeper gets the rest of the 10
    return [
      [
        [lo1, 10 - lo1],
        [hi1, 10 - hi1],
      ],
      [
        [hi2, 10 - hi2],
        [lo2, 10 - lo2],
      ],
    ];
  }
  // inspector: checking pays only if the passenger rides without; the passenger buys only if checked
  const [ib, ir] = [rng.int(1, 3), rng.int(5, 9)]; // check: passenger bought / rode
  const [nb, nr] = [rng.int(4, 6), rng.int(0, 2)]; // don't check: bought / rode
  if (!(ir > nr && nb > ib)) return cyclePay(rng, theme);
  const [pb1, pr1] = [rng.int(2, 4), rng.int(0, 1)]; // checked: buy vs fined
  const [pb2, pr2] = [pb1, rng.int(pb1 + 1, 8)]; // not checked: buy vs free ride
  return [
    [
      [ib, pb1],
      [ir, pr1],
    ],
    [
      [nb, pb2],
      [nr, pr2],
    ],
  ];
}

function outcome(g: MatrixGame, t: Theme, [r, c]: Cell): string {
  return g.rows[r] === g.cols[c] && t.rowS === t.colS ? `both ${g.rows[r].charAt(0).toLowerCase()}${g.rows[r].slice(1)}` : `${t.rowP}: ${g.rows[r]}; ${t.colP}: ${g.cols[c]}`;
}
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Why a box is not stable: the player who would switch, and to what. */
function whyNotStable(g: MatrixGame, t: Theme, [r, c]: Cell): string {
  const br = bestRow(g, c);
  if (br !== r) return `${t.rowP} would switch to ${lc(g.rows[br])} (${R(g, br, c)} instead of ${R(g, r, c)}).`;
  const bc = bestCol(g, r);
  return `${t.colP} would switch to ${lc(g.cols[bc])} (${C(g, r, bc)} instead of ${C(g, r, c)}).`;
}
const whyStable = (g: MatrixGame, t: Theme, [r, c]: Cell) =>
  `${outcome(g, t, [r, c])} is stable: ${t.rowP}'s ${R(g, r, c)} is the best in that column and ${t.colP}'s ${C(g, r, c)} the best in that row, so neither gains by switching alone.`;

function bestReplyLines(g: MatrixGame, t: Theme): string[] {
  const lines: string[] = [];
  g.cols.forEach((cn, c) => {
    const b = bestRow(g, c);
    lines.push(`If ${t.colP} chooses ${lc(cn)}, ${t.rowP}'s best reply is ${lc(g.rows[b])} (${g.rows.map((_, r) => R(g, r, c)).join(' vs ')}).`);
  });
  g.rows.forEach((rn, r) => {
    const b = bestCol(g, r);
    lines.push(`If ${t.rowP} chooses ${lc(rn)}, ${t.colP}'s best reply is ${lc(g.cols[b])} (${g.cols.map((_, c) => C(g, r, c)).join(' vs ')}).`);
  });
  return lines;
}

interface MatrixHidden {
  question: Question;
  game: MatrixGame;
  player?: 'row' | 'col';
  [k: string]: unknown;
}

export const gameMatrix: GeneratorDef = {
  id: 'game.matrix',
  category: 'games',
  version: 1,
  family: 'Payoff matrices',
  description: 'Dominant strategies, stable outcomes, eliminating dominated strategies and mixing — with the paradox of the prisoner’s dilemma.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const question: Question =
      difficulty === 1
        ? rng.pick(['dominant', 'dominant', 'paradox'])
        : difficulty === 2
          ? rng.pick(['stable', 'stable', 'paradox'])
          : difficulty === 3
            ? rng.pick(['eliminate', 'stable', 'dominant'])
            : rng.pick(['mix', 'mix', 'eliminate', 'stable']);
    const size = difficulty >= 3 && question !== 'mix' ? 3 : 2;
    const themes = THEMES.filter((t) =>
      question === 'mix'
        ? t.shapes.includes('cycle')
        : question === 'paradox'
          ? t.shapes.includes('pd')
          : size === 3
            ? t.shapes.includes('random')
            : !t.shapes.every((s) => s === 'cycle') || question === 'stable',
    );
    const t = variant(w, themes);
    let shape: Shape;
    if (question === 'mix') shape = 'cycle';
    else if (question === 'paradox') shape = 'pd';
    else if (size === 3) shape = 'random';
    else shape = rng.pick(t.shapes.filter((s) => question !== 'dominant' || s !== 'cycle'));
    const pay = shape === 'cycle' ? cyclePay(rng, t) : shape === 'random' ? randomPay(rng, size) : shaped(rng, shape);
    if (!pay) reject('payoffs do not fit the shape');
    const g: MatrixGame = { rows: t.rowS.slice(0, size), cols: t.colS.slice(0, size), pay };
    const visual: PayoffVisual = { kind: 'payoff', rowPlayer: t.rowP, colPlayer: t.colP, rows: g.rows, cols: g.cols, pay, unit: t.unit };
    const assume = `They choose at the same time without talking; each wants the biggest payoff for themselves, and both know the whole table (payoffs in ${t.unit}).`;
    const display = { blocks: [{ type: 'visual' as const, visual }] };
    const setting = shape === 'random' && t.neutral ? t.neutral : t.setting;
    const title = variant(w, ['Payoff table', 'Choose at once', 'Two players, one table']);
    const ne = stable(g);
    const skills = ['abstract reasoning', 'deduction', 'hypothesis testing'] as Skill[];
    const hidden: MatrixHidden = { question, game: g };
    const fpBase = `matrix|${question}|${size}x${size}|${shape}`;

    if (question === 'dominant') {
      const player: 'row' | 'col' = rng.pick(['row', 'col']);
      hidden.player = player;
      const P = player === 'row' ? t.rowP : t.colP;
      const O = player === 'row' ? t.colP : t.rowP;
      const mine = player === 'row' ? g.rows : g.cols;
      const theirs = player === 'row' ? g.cols : g.rows;
      const v = (m: number, o: number) => (player === 'row' ? R(g, m, o) : C(g, o, m));
      const best = (o: number) => (player === 'row' ? bestRow(g, o) : bestCol(g, o));
      const d = dominant(g, player);
      const noText = `No — ${P}'s best choice depends on what ${O} does`;
      const opts = mine.map((s, m) => ({ key: `yes-${m}`, text: `Yes — ${lc(s)}`, m }));
      const correct = d === null ? { key: 'no', text: noText } : { key: opts[d].key, text: opts[d].text };
      const wrong = [
        ...opts
          .filter((o) => o.m !== d)
          .map((o) => {
            const against = theirs.findIndex((_, k) => best(k) !== o.m);
            const b = best(against);
            return {
              key: o.key,
              text: o.text,
              reason: `If ${O} chooses ${lc(theirs[against])}, ${P} does better with ${lc(mine[b])} (${v(b, against)}) than with ${lc(mine[o.m])} (${v(o.m, against)}).`,
            };
          }),
        ...(d === null
          ? []
          : [
              {
                key: 'no',
                text: noText,
                reason: `${mine[d]} is better whatever ${O} does: ${theirs
                  .map(
                    (tn, k) =>
                      `against ${lc(tn)}, ${v(d, k)} beats ${mine
                        .map((_, m) => m)
                        .filter((m) => m !== d)
                        .map((m) => v(m, k))
                        .join(' and ')}`,
                  )
                  .join('; ')}.`,
              },
            ]),
      ];
      const built = buildChoices(correct, wrong, rng);
      return {
        title,
        prompt: `${setting} ${assume} Does ${P} have a dominant strategy — one that is better whatever ${O} does? If so, which?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          `Look only at ${P}'s numbers — the ${player === 'row' ? 'first' : 'second'} number in each box.`,
          `Compare ${P}'s choices ${player === 'row' ? 'column by column' : 'row by row'}: one choice of ${O} at a time.`,
          'A dominant strategy wins every one of those comparisons, not just most of them.',
        ],
        explanation: {
          answer: `${correct.text}.`,
          rule: `A strategy is dominant when it gives strictly more than every other choice, whatever the other player does. ${assume}`,
          steps: theirs
            .map((tn, k) => `If ${O} chooses ${lc(tn)}: ${mine.map((s, m) => `${lc(s)} ${v(m, k)}`).join(', ')} — best is ${lc(mine[best(k)])}.`)
            .concat(d === null ? [`The best choice changes with ${O}'s choice, so ${P} has no dominant strategy.`] : [`${mine[d]} is best every time.`]),
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 2, steps: theirs.length + 1, choices: built.choices.length },
        fingerprint: { structure: `${fpBase}|${player}|${d === null ? 'none' : 'has'}`, features: [`theme:${t.key}`], detail: JSON.stringify(pay) },
        hidden,
      };
    }

    if (question === 'paradox') {
      // prisoner's dilemma: (D, D) stable, (C, C) best for both
      const sCell: Cell = [1, 1];
      const bCell: Cell = [0, 0];
      if (ne.length !== 1 || ne[0].join() !== '1,1') reject('not a dilemma');
      const combo = (s: Cell, b: Cell) => `Stable: ${outcome(g, t, s)} · Best for both: ${outcome(g, t, b)}`;
      const correct = { key: 'sb', text: combo(sCell, bCell) };
      const wrong = [
        { key: 'bb', text: combo(bCell, bCell), reason: `${outcome(g, t, bCell)} is best for both (${R(g, 0, 0)} each), but not stable: ${whyNotStable(g, t, bCell)}` },
        { key: 'ss', text: combo(sCell, sCell), reason: `${outcome(g, t, sCell)} is stable, but both would get more — ${R(g, 0, 0)} each instead of ${R(g, 1, 1)} — with ${outcome(g, t, bCell)}.` },
        { key: 'xb', text: combo([0, 1], bCell), reason: `${outcome(g, t, [0, 1])} is not stable: ${whyNotStable(g, t, [0, 1])}` },
      ];
      const built = buildChoices(correct, wrong, rng);
      return {
        title,
        prompt: `${setting} ${assume} Which outcome is stable — neither would switch alone — and which outcome is best for both?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'For each box, ask whether either player would gain by switching on their own.',
          'Then look for the box where both players get more than in the stable one.',
          'They need not be the same box — that is the point of this kind of game.',
        ],
        explanation: {
          answer: `${correct.text}.`,
          rule: `This is a prisoner’s dilemma: each player’s best reply is the selfish choice whatever the other does, so they end up somewhere worse for both. ${assume}`,
          steps: [
            ...bestReplyLines(g, t),
            whyStable(g, t, sCell),
            `Yet ${outcome(g, t, bCell)} gives both more: ${R(g, 0, 0)} each instead of ${R(g, 1, 1)}. It is not stable: ${whyNotStable(g, t, bCell)}`,
          ],
          alternatives: built.alternatives,
          skills,
        },
        metrics: { rules: 2, steps: 6, choices: 4 },
        fingerprint: { structure: `${fpBase}|${R(g, 0, 1) === 0 || R(g, 1, 0) === 9 ? 'extreme' : 'plain'}`, features: [`theme:${t.key}`], detail: JSON.stringify(pay) },
        hidden,
      };
    }

    if (question === 'stable') {
      const cells: Cell[] = g.rows.flatMap((_, r) => g.cols.map((__, c) => [r, c] as Cell));
      const isNE = (x: Cell) => ne.some((y) => y.join() === x.join());
      const choicesIn = [...cells.map((x) => ({ key: x.join(), text: outcome(g, t, x) })), { key: 'none', text: 'None of them' }];
      // ids a..; correct ids by key
      const labels = 'ABCDEFGHIJ';
      const choices = choicesIn.map((ch, i) => ({ id: ch.key === 'none' ? 'none' : `o${i}`, label: labels[i], text: ch.text, key: ch.key }));
      const correctIds = ne.length ? choices.filter((ch) => ch.key !== 'none' && isNE(ch.key.split(',').map(Number) as Cell)).map((ch) => ch.id) : ['none'];
      const alternatives = choices
        .filter((ch) => !correctIds.includes(ch.id))
        .map((ch) => ({ choiceId: ch.id, label: ch.label, reason: ch.key === 'none' ? whyStable(g, t, ne[0]) : whyNotStable(g, t, ch.key.split(',').map(Number) as Cell) }));
      const answerVisual: PayoffVisual = { ...visual, ring: ne };
      return {
        title,
        prompt: `${setting} ${assume} Which outcomes are stable — boxes where neither player would gain by switching on their own? There may be none, one or more.`,
        display,
        interaction: { type: 'multi', choices: choices.map(({ key: _k, ...c }) => c), instruction: 'Select every stable outcome, or “None of them”.' },
        answer: { type: 'multi', correct: correctIds },
        hints: [
          'For each choice of the column player, find the row player’s best reply (first numbers).',
          'For each choice of the row player, find the column player’s best reply (second numbers).',
          'A box where both are best replies is stable.',
        ],
        explanation: {
          answer: ne.length ? `${ne.map((x) => outcome(g, t, x)).join(' and ')}.` : 'None of them: in every box one player would switch.',
          rule: `A stable outcome (a Nash equilibrium) is one where each choice is the best reply to the other. ${assume}`,
          steps: [
            ...bestReplyLines(g, t),
            ...(ne.length ? ne.map((x) => whyStable(g, t, x)) : ['No box has both best replies, so the players keep wanting to switch — there is no stable outcome in pure strategies.']),
          ],
          alternatives,
          skills,
          answerVisual,
        },
        metrics: { rules: 2, steps: size * 2 + 1, choices: choices.length },
        fingerprint: { structure: `${fpBase}|ne${ne.length}`, features: [`theme:${t.key}`], detail: JSON.stringify(pay) },
        hidden,
      };
    }

    if (question === 'eliminate') {
      const el = eliminate(g);
      const need = difficulty === 4 ? 3 : 2;
      if (el.steps.length < need) reject('too few elimination steps');
      const desc = (rows: number[], cols: number[]) =>
        rows.length === 1 && cols.length === 1
          ? `Only ${outcome(g, t, [rows[0], cols[0]])}`
          : `${t.rowP}: ${rows.map((r) => lc(g.rows[r])).join(' or ')}; ${t.colP}: ${cols.map((c) => lc(g.cols[c])).join(' or ')}`;
      const correct = { key: `${el.rows}|${el.cols}`, text: desc(el.rows, el.cols) };
      const pool: { key: string; text: string; reason: string }[] = [];
      // stopping after the first removal
      {
        const s0 = el.steps[0];
        const rows = g.rows.map((_, i) => i).filter((r) => !(s0.player === 'row' && s0.removed === r));
        const cols = g.cols.map((_, i) => i).filter((c) => !(s0.player === 'col' && s0.removed === c));
        const s1 = el.steps[1];
        pool.push({
          key: `${rows}|${cols}`,
          text: desc(rows, cols),
          reason: `That stops after one removal. Once ${lc(s0.player === 'row' ? g.rows[s0.removed] : g.cols[s0.removed])} is gone, ${lc(s1.player === 'row' ? g.rows[s1.removed] : g.cols[s1.removed])} is beaten by ${lc(s1.player === 'row' ? g.rows[s1.by] : g.cols[s1.by])} too.`,
        });
      }
      // stopping one removal short of the end
      {
        const last = el.steps[el.steps.length - 1];
        const rows = last.player === 'row' ? [...el.rows, last.removed].sort((a, b) => a - b) : el.rows;
        const cols = last.player === 'col' ? [...el.cols, last.removed].sort((a, b) => a - b) : el.cols;
        const name = (pl: 'row' | 'col', i: number) => lc(pl === 'row' ? g.rows[i] : g.cols[i]);
        pool.push({
          key: `${rows}|${cols}`,
          text: desc(rows, cols),
          reason: `That stops one step short: ${name(last.player, last.by)} still beats ${name(last.player, last.removed)} for ${last.player === 'row' ? t.rowP : t.colP} against everything left.`,
        });
      }
      // the box best for both (largest total) if different
      const cells: Cell[] = g.rows.flatMap((_, r) => g.cols.map((__, c) => [r, c] as Cell));
      const top = cells.reduce((b, x) => (R(g, x[0], x[1]) + C(g, x[0], x[1]) > R(g, b[0], b[1]) + C(g, b[0], b[1]) ? x : b));
      pool.push({
        key: `${[top[0]]}|${[top[1]]}`,
        text: desc([top[0]], [top[1]]),
        reason: `That box has the biggest total, but ${el.rows.includes(top[0]) && el.cols.includes(top[1]) ? 'more survives the removals than this one box' : `${lc(el.rows.includes(top[0]) ? g.cols[top[1]] : g.rows[top[0]])} is removed along the way`}.`,
      });
      // each player's highest single payoff box
      for (const x of cells) {
        if (pool.length >= 6) break;
        const k = `${[x[0]]}|${[x[1]]}`;
        if (!el.rows.includes(x[0]))
          pool.push({
            key: k,
            text: desc([x[0]], [x[1]]),
            reason: `${g.rows[x[0]]} is removed: ${lc(g.rows[el.steps.find((s) => s.player === 'row' && s.removed === x[0])!.by])} beats it against every ${t.colP} choice still in play.`,
          });
        else if (!el.cols.includes(x[1]))
          pool.push({
            key: k,
            text: desc([x[0]], [x[1]]),
            reason: `${g.cols[x[1]]} is removed: ${lc(g.cols[el.steps.find((s) => s.player === 'col' && s.removed === x[1])!.by])} beats it against every ${t.rowP} choice still in play.`,
          });
      }
      const wrong = pool.filter((p) => p.key !== correct.key).filter((p, i, arr) => arr.findIndex((q) => q.key === p.key) === i);
      if (wrong.length < 3) reject('too few distinct wrong answers');
      // keep both "stopped early" answers (sets of strategies, like many right answers) and fill up with single boxes
      const early = wrong.filter((x) => x.reason.startsWith('That stops'));
      const rest = rng.shuffle(wrong.filter((x) => !x.reason.startsWith('That stops')));
      const built = buildChoices(correct, [...early, ...rest].slice(0, 3), rng);
      const answerVisual: PayoffVisual = {
        ...visual,
        struck: { rows: g.rows.map((_, i) => i).filter((r) => !el.rows.includes(r)), cols: g.cols.map((_, i) => i).filter((c) => !el.cols.includes(c)) },
      };
      return {
        title,
        prompt: `${setting} ${assume} Cross out any strategy that is strictly worse than another one against everything the other player might still do, and repeat until none is left. What remains?`,
        display,
        interaction: { type: 'choice', choices: built.choices },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          `For ${t.rowP}, compare rows using first numbers; for ${t.colP}, compare columns using second numbers.`,
          'A strategy goes only if another is better against every remaining choice of the other player — not just most.',
          'After each removal, look again: a strategy that survived before may now be beaten.',
        ],
        explanation: {
          answer: `${correct.text}.`,
          rule: `Repeatedly remove strictly dominated strategies; the order does not change what is left. ${assume}`,
          steps: el.steps
            .map((s) =>
              s.player === 'row'
                ? `${t.rowP}: ${lc(g.rows[s.by])} beats ${lc(g.rows[s.removed])} against every remaining column, so ${lc(g.rows[s.removed])} goes.`
                : `${t.colP}: ${lc(g.cols[s.by])} beats ${lc(g.cols[s.removed])} against every remaining row, so ${lc(g.cols[s.removed])} goes.`,
            )
            .concat(['Nothing left is strictly dominated.']),
          alternatives: built.alternatives,
          skills,
          answerVisual,
        },
        metrics: { rules: 2, steps: el.steps.length + 1, choices: 4 },
        fingerprint: { structure: `${fpBase}|steps${el.steps.length}|left${el.rows.length}x${el.cols.length}|${el.steps[0].player}`, features: [`theme:${t.key}`], detail: JSON.stringify(pay) },
        hidden,
      };
    }

    // mix: 2×2 with no stable outcome
    if (ne.length) reject('has a stable outcome');
    const p = mixRow(g);
    const q = mixCol(g);
    const own = mixRowOwn(g);
    if (!(p.n > 0 && p.n < p.d)) reject('mix outside 0 and 1');
    const opt = (f: typeof p) => `${fracText(f)} of the time`;
    const cands = [
      { f: own, reason: `That would make ${t.rowP} indifferent — but ${t.rowP}'s mix has to make ${t.colP} indifferent, or ${t.colP} would exploit it. Use ${t.colP}'s payoffs (second numbers).` },
      { f: oneMinus(p), reason: `That is how often ${t.rowP} should choose ${lc(g.rows[1])}, not ${lc(g.rows[0])}.` },
      { f: q, reason: `That is how often ${t.colP} should choose ${lc(g.cols[0])} — the mix that keeps ${t.rowP} indifferent.` },
      { f: oneMinus(q), reason: `That is how often ${t.colP} should choose ${lc(g.cols[1])}; it is ${t.colP}'s mix, not ${t.rowP}'s.` },
      {
        f: frac(1, 2),
        reason: `Half and half is not safe here: ${t.colP} would then get ${fracText(frac(C(g, 0, 0) + C(g, 1, 0), 2))} from ${lc(g.cols[0])} and ${fracText(frac(C(g, 0, 1) + C(g, 1, 1), 2))} from ${lc(g.cols[1])}, and pick the better.`,
      },
    ].filter((x) => !eq(x.f, p) && x.f.n > 0 && x.f.n < x.f.d);
    const uniq = cands.filter((x, i, arr) => arr.findIndex((y) => eq(y.f, x.f)) === i);
    if (uniq.length < 3) reject('too few distinct wrong mixes');
    const built = buildChoices(
      { key: fracText(p), text: opt(p) },
      uniq.slice(0, 3).map((x) => ({ key: fracText(x.f), text: opt(x.f), reason: x.reason })),
      rng,
    );
    const [a, b, c, d] = [C(g, 0, 0), C(g, 0, 1), C(g, 1, 0), C(g, 1, 1)];
    return {
      title,
      prompt: `${setting} ${assume} No box is stable, so each player should choose at random, in proportions the other cannot exploit. How often should ${t.rowP} choose ${lc(g.rows[0])}?`,
      display,
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        'In a mixed equilibrium, each player is left indifferent between their own choices.',
        `${t.rowP}'s proportions are what make ${t.colP} indifferent — so use ${t.colP}'s payoffs (second numbers).`,
        `Write ${t.colP}'s average payoff for each column in terms of p, the chance of ${lc(g.rows[0])}, and set the two equal.`,
      ],
      explanation: {
        answer: `${opt(p)}.`,
        rule: `Each player mixes so that the other has nothing to gain by leaning either way. ${assume}`,
        steps: [
          ...bestReplyLines(g, t),
          `Let p be the chance ${t.rowP} chooses ${lc(g.rows[0])}. ${t.colP} gets ${a}p + ${c}(1 − p) from ${lc(g.cols[0])} and ${b}p + ${d}(1 − p) from ${lc(g.cols[1])}.`,
          `Setting them equal: ${a - c}p + ${c} = ${b - d}p + ${d}, so p = ${fracText(p)}.`,
          `(Likewise ${t.colP} chooses ${lc(g.cols[0])} ${fracText(q)} of the time, which keeps ${t.rowP} indifferent.)`,
        ],
        alternatives: built.alternatives,
        skills: ['abstract reasoning', 'numerical reasoning', 'hypothesis testing'] as Skill[],
      },
      metrics: { rules: 2, steps: 7, choices: 4 },
      fingerprint: { structure: `${fpBase}|${t.key}|${p.d <= 4 ? 'simple' : 'fiddly'}`, features: [`theme:${t.key}`], detail: JSON.stringify(pay) },
      hidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as MatrixHidden;
    const g = h.game;
    const ne = stableByDeviation(g);
    const choice = p.interaction.type === 'choice' ? p.interaction.choices : [];
    const correctText = p.answer.type === 'choice' ? (choice.find((c) => c.id === (p.answer as { correct: string }).correct)?.text ?? '') : '';
    if (h.question === 'stable') {
      if (p.answer.type !== 'multi' || p.interaction.type !== 'multi') return ['wrong interaction'];
      // options are the boxes in reading order, then "None of them"
      const n = g.cols.length;
      const want = ne.length
        ? ne.map((k) => {
            const [r, c] = k.split(',').map(Number);
            return p.interaction.type === 'multi' ? p.interaction.choices[r * n + c].id : '';
          })
        : ['none'];
      if ([...p.answer.correct].sort().join() !== [...want].sort().join()) return [`second method finds ${ne.length ? ne.join(' / ') : 'none'}`];
      return [];
    }
    if (h.question === 'dominant') {
      const d = dominantByPairs(g, h.player!);
      const names = h.player === 'row' ? g.rows : g.cols;
      if (d === null ? !correctText.startsWith('No') : correctText.toLowerCase() !== `yes — ${names[d].toLowerCase()}`) return ['dominant strategy disagrees'];
      return [];
    }
    if (h.question === 'paradox') {
      if (ne.length !== 1 || ne[0] !== '1,1') return ['the stable outcome is not the selfish one'];
      if (!(g.pay[0][0][0] > g.pay[1][1][0] && g.pay[0][0][1] > g.pay[1][1][1])) return ['the cooperative outcome is not better for both'];
      return [];
    }
    if (h.question === 'eliminate') {
      const a = eliminateColsFirst(g);
      const b = eliminate(g);
      if (a.rows.join() !== b.rows.join() || a.cols.join() !== b.cols.join()) return ['elimination order changes the result'];
      return [];
    }
    if (ne.length) return ['a mixing question needs no stable outcome'];
    const pp = indifferenceP(g);
    if (!pp) return ['no mixing probability strictly between 0 and 1'];
    if (correctText !== `${fracText(pp)} of the time`) return [`second method gives ${fracText(pp)}`];
    return [];
  },
};
