/**
 * W22 — domino tilings (Curiosity Wing, Curios). Can 2×1 dominoes cover a
 * board with some squares removed, exactly, with no overlaps?
 *
 * Every domino covers one shaded and one white square, so the counts must
 * match — but at tiers 3–4 boards also come where they match and a covering
 * is still impossible (some shaded squares touch too few white ones).
 *
 * Tier 1: small boards, one or two squares gone. Tier 2: bigger boards and
 * the classic chessboard without two opposite corners. Tier 3: balanced
 * boards that may still be impossible, and chessboards missing one square of
 * each colour (always possible). Tier 4: the same, and "which square can be
 * removed so the rest can be covered?".
 *
 * Coverings by bipartite matching (`curios/dominoes.ts`); `verify()` checks
 * with an independent backtracking tiler (`curios/dominoesCheck.ts`).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { BoardVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { counted, reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Board } from '../../curios/dominoes';
import { bottleneck, cells, components, counts, shaded, squareName, tile } from '../../curios/dominoes';
import { canTile } from '../../curios/dominoesCheck';

type Verdict = 'yes' | 'moreShaded' | 'moreWhite' | 'blocked';
const VERDICT_TEXT: Record<Verdict, string> = {
  yes: 'Yes — the dominoes can cover it',
  moreShaded: 'No — there are more shaded squares than white',
  moreWhite: 'No — there are more white squares than shaded',
  blocked: 'No — the colours balance, but part of it cannot be covered',
};

interface DomHidden {
  mode: 'verdict' | 'remove';
  rows: number;
  cols: number;
  removed: number[];
  [k: string]: unknown;
}

function randomBoard(rng: Rng, rows: number, cols: number, k: number, edgeBias: boolean): Board {
  const removed = new Set<number>();
  const all = Array.from({ length: rows * cols }, (_, i) => i);
  // edge-biased removals make cut-off pockets (balanced but impossible) far more likely
  const edge = all.filter((i) => Math.floor(i / cols) === 0 || Math.floor(i / cols) === rows - 1 || i % cols === 0 || i % cols === cols - 1);
  while (removed.size < k) removed.add(edgeBias && rng.chance(0.7) ? rng.pick(edge) : rng.pick(all));
  return { rows, cols, removed };
}

function verdictOf(b: Board): Verdict {
  const c = counts(b);
  if (c.shaded > c.white) return 'moreShaded';
  if (c.white > c.shaded) return 'moreWhite';
  return tile(b) ? 'yes' : 'blocked';
}

export const wingDominoes: GeneratorDef = {
  id: 'wing.dominoes',
  category: 'curios',
  // v2: "1 white square" was "1 white squares".
  version: 2,
  family: 'Domino tilings',
  description: 'Can dominoes cover the board? Count the colours — and then look again.',
  weight: 1,
  candidates: 3,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const title = variant(w, ['Cover the board', 'Dominoes', 'Every square covered']);
    const skills = ['spatial visualisation', 'deduction', 'abstract reasoning'] as Skill[];
    const mode: 'verdict' | 'remove' = difficulty === 4 && rng.chance(0.45) ? 'remove' : 'verdict';
    const rules = {
      type: 'list' as const,
      title: 'The rules',
      items: [
        'Each domino covers exactly two squares that share a side.',
        'Every remaining square must be covered once; no domino may hang over the edge or a removed square.',
        'Shaded and white squares alternate like a chessboard.',
      ],
    };

    if (mode === 'remove') {
      // an odd number of squares; exactly one offered square, once removed, leaves a board that can be covered
      for (let t = 0; t < 60; t++) {
        const rows = rng.int(5, 7);
        const cols = rng.int(5, 7);
        let b = randomBoard(rng, rows, cols, rng.int(1, 4), true);
        if (cells(b).length % 2 === 0) b = { ...b, removed: new Set([...b.removed, rng.pick(cells(b))]) };
        if (cells(b).length % 2 === 0) continue;
        const after = (i: number): Board => ({ ...b, removed: new Set([...b.removed, i]) });
        const good = cells(b).filter((i) => tile(after(i)));
        if (!good.length) continue;
        const ans = rng.pick(good);
        const wrongColour = rng.shuffle(cells(b).filter((i) => (shaded(b, i) === shaded(b, ans)) === false && !good.includes(i)));
        const blocked = rng.shuffle(cells(b).filter((i) => shaded(b, i) === shaded(b, ans) && !good.includes(i)));
        const picks = [...blocked.slice(0, 2), ...wrongColour].slice(0, 3);
        if (picks.length < 3 || !blocked.length) continue;
        const c0 = counts(b);
        const reason = (i: number) => {
          const bb = after(i);
          const c = counts(bb);
          if (c.shaded !== c.white) return `Removing ${squareName(b, i)} (${shaded(b, i) ? 'shaded' : 'white'}) leaves ${c.shaded} shaded and ${c.white} white squares — they must be equal.`;
          const bn = bottleneck(bb)!;
          const col = shaded(bb, bn.set[0]) ? 'shaded' : 'white';
          return `The colours would balance, but the ${col} squares ${bn.set.map((x) => squareName(b, x)).join(', ')} touch only ${bn.touch.length} square${bn.touch.length === 1 ? '' : 's'} of the other colour (${bn.touch.map((x) => squareName(b, x)).join(', ') || 'none'}) — not enough to pair them all.`;
        };
        const built = buildChoices(
          { key: String(ans), text: squareName(b, ans) },
          picks.map((i) => ({ key: String(i), text: squareName(b, i), reason: reason(i) })),
          rng,
        );
        const visual: BoardVisual = { kind: 'board', rows, cols, removed: [...b.removed] };
        const fin = after(ans);
        return {
          title,
          prompt: `This board has ${cells(b).length} squares left — an odd number, so dominoes cannot cover it yet. Which one square could you also remove so that the rest can be covered exactly?`,
          display: { blocks: [{ type: 'visual' as const, visual }, rules] },
          interaction: { type: 'choice', choices: built.choices, columns: 2 },
          answer: { type: 'choice', correct: built.correctId },
          hints: [
            `Count the colours now: ${c0.shaded} shaded, ${c0.white} white. Which colour must lose a square?`,
            'That rules out half the options. For the rest, look for corners and narrow strips that would be cut off.',
            'Try to pair up the squares near the removed ones first.',
          ],
          explanation: {
            answer: `${squareName(b, ans)}.`,
            rule: 'A covering needs equal numbers of shaded and white squares — and every group of squares of one colour must touch at least as many of the other.',
            steps: [
              `Now: ${c0.shaded} shaded, ${c0.white} white, so a ${c0.shaded > c0.white ? 'shaded' : 'white'} square must go.`,
              `With ${squareName(b, ans)} gone, the board can be covered — one way is drawn.`,
            ],
            alternatives: built.alternatives,
            skills,
            answerVisual: { ...visual, removed: [...fin.removed], dominoes: tile(fin)! },
          },
          metrics: { rules: 3, steps: 2, choices: 4 },
          fingerprint: {
            structure: `domino|remove|${rows}x${cols}|k${b.removed.size}|${wrongColour.length && picks.some((i) => wrongColour.includes(i)) ? 'mixed' : 'same-colour'}`,
            features: [`board:${rows}x${cols}`],
            detail: [...b.removed].sort((x, y) => x - y).join(','),
          },
          hidden: { mode, rows, cols, removed: [...b.removed] } satisfies DomHidden,
        };
      }
      reject('no remove-one board found');
    }

    // verdict
    const want: Verdict = difficulty <= 2 ? rng.pick(['yes', 'moreShaded', 'moreWhite', 'yes']) : rng.pick(['yes', 'blocked', 'blocked', 'moreShaded', 'moreWhite']);
    let b: Board | null = null;
    let classic = '';
    for (let t = 0; t < 400 && !b; t++) {
      let cand: Board;
      if (difficulty >= 2 && t === 0 && rng.chance(0.3) && want !== 'blocked') {
        // the chessboard: two opposite corners gone (impossible), or one square of each colour (always possible)
        if (want === 'yes') {
          const sq = rng.pick(Array.from({ length: 64 }, (_, i) => i).filter((i) => (Math.floor(i / 8) + (i % 8)) % 2 === 1));
          const wh = rng.pick(Array.from({ length: 64 }, (_, i) => i).filter((i) => (Math.floor(i / 8) + (i % 8)) % 2 === 0));
          cand = { rows: 8, cols: 8, removed: new Set([sq, wh]) };
          classic = 'one-of-each';
        } else {
          cand = {
            rows: 8,
            cols: 8,
            removed: new Set(
              rng.pick([
                [0, 63],
                [7, 56],
              ]),
            ),
          };
          classic = 'corners';
        }
      } else {
        const rows = difficulty === 1 ? rng.int(3, 5) : difficulty === 2 ? rng.int(4, 6) : rng.int(5, 7);
        const cols = difficulty === 1 ? rng.int(4, 5) : difficulty === 2 ? rng.int(4, 6) : rng.int(5, 7);
        const k = want === 'blocked' ? rng.int(2, 6) : rng.int(1, difficulty === 1 ? 2 : 4);
        cand = randomBoard(rng, rows, cols, k, want === 'blocked');
        classic = '';
      }
      if (verdictOf(cand) === want) b = cand;
    }
    if (!b) reject('no board with the wanted verdict');
    const c = counts(b);
    const v = verdictOf(b);
    if (classic === 'corners' && v !== 'moreWhite' && v !== 'moreShaded') reject('unexpected');
    const tiling = tile(b);
    const bn = v === 'blocked' ? bottleneck(b) : null;
    const names = (xs: number[]) =>
      xs.length <= 6
        ? xs.map((x) => squareName(b!, x)).join(', ')
        : `${xs
            .slice(0, 5)
            .map((x) => squareName(b!, x))
            .join(', ')} and ${xs.length - 5} more`;
    // the simplest story first: a cut-off group whose colours do not balance
    const cut =
      v === 'blocked'
        ? components(b)
            .filter((g) => g.filter((x) => shaded(b!, x)).length * 2 !== g.length)
            .sort((x, y) => x.length - y.length)[0]
        : undefined;
    const bnText = cut
      ? cut.length === 1
        ? `${squareName(b, cut[0])} is cut off: none of its neighbours is left, so no domino can cover it.`
        : `The ${cut.length} squares ${names(cut)} are cut off from the rest, and they hold ${cut.filter((x) => shaded(b!, x)).length} shaded and ${counted(cut.filter((x) => !shaded(b!, x)).length, 'white square')} — so they cannot be covered on their own.`
      : bn
        ? `${bn.set.length === 1 ? `The ${shaded(b, bn.set[0]) ? 'shaded' : 'white'} square ${names(bn.set)} touches` : `The ${bn.set.length} ${shaded(b, bn.set[0]) ? 'shaded' : 'white'} squares ${names(bn.set)} touch`} only ${bn.touch.length} square${bn.touch.length === 1 ? '' : 's'} of the other colour${bn.touch.length ? ` (${names(bn.touch)})` : ''}, so at least one of them can never be covered.`
        : '';
    const markSet = cut ?? bn?.set;
    const reasonFor = (o: Verdict): string => {
      if (o === 'yes')
        return v === 'blocked'
          ? `The colours balance (${c.shaded} each), but ${bnText.charAt(0).toLowerCase()}${bnText.slice(1)}`
          : `There are ${c.shaded} shaded and ${c.white} white squares; every domino covers one of each, so the numbers would have to be equal.`;
      if (o === 'moreShaded') return `Count them: ${c.shaded} shaded and ${c.white} white — ${c.shaded === c.white ? 'they balance' : 'it is the white squares that are more'}.`;
      if (o === 'moreWhite') return `Count them: ${c.shaded} shaded and ${c.white} white — ${c.shaded === c.white ? 'they balance' : 'it is the shaded squares that are more'}.`;
      return v === 'yes' ? 'It can be covered — one way is drawn in the answer.' : `The colours do not balance: ${c.shaded} shaded and ${c.white} white.`;
    };
    const built = buildChoices(
      { key: v, text: VERDICT_TEXT[v] },
      (Object.keys(VERDICT_TEXT) as Verdict[]).filter((o) => o !== v).map((o) => ({ key: o, text: VERDICT_TEXT[o], reason: reasonFor(o) })),
      rng,
    );
    const visual: BoardVisual = { kind: 'board', rows: b.rows, cols: b.cols, removed: [...b.removed] };
    const answerVisual: BoardVisual = tiling ? { ...visual, dominoes: tiling } : markSet ? { ...visual, marked: markSet, markLabel: cut ? 'Cut off' : 'Squares that cannot all be paired' } : visual;
    return {
      title,
      prompt: classic
        ? `A chessboard has had ${classic === 'corners' ? 'two opposite corners' : 'one shaded and one white square'} removed. Can 31 dominoes, each covering two neighbouring squares, cover the remaining 62 squares exactly?`
        : variant(w, [
            `Some squares have been cut out of this board. Can 2×1 dominoes cover every remaining square exactly once?`,
            `Can the remaining ${cells(b).length} squares be covered with dominoes, each covering two squares side by side, with no gaps or overlaps?`,
            `A board with holes: can dominoes tile what is left, exactly?`,
          ]),
      display: { blocks: [{ type: 'visual' as const, visual }, rules] },
      interaction: { type: 'choice', choices: built.choices },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        'Every domino covers one shaded and one white square.',
        'Count each colour first.',
        difficulty >= 3
          ? 'Equal counts are not always enough: look for corners or strips where some squares have too few neighbours.'
          : 'If the counts are equal, try to place dominoes starting from the corners.',
      ],
      explanation: {
        answer: `${VERDICT_TEXT[v]}.`,
        rule: 'Each domino covers one shaded and one white square — so the counts must be equal; and every group of squares of one colour must touch enough squares of the other.',
        steps: [
          `${c.shaded} shaded and ${c.white} white squares remain.`,
          v === 'yes'
            ? 'They balance, and a covering exists — one is drawn.'
            : v === 'blocked'
              ? `They balance — but ${bnText.charAt(0).toLowerCase()}${bnText.slice(1)}`
              : 'They do not balance, so no covering is possible.',
        ],
        alternatives: built.alternatives,
        skills,
        answerVisual,
      },
      metrics: { rules: 3, steps: 2, choices: 4 },
      fingerprint: {
        structure: `domino|verdict|${classic || `${b.rows}x${b.cols}`}|k${b.removed.size}|${v}${cut ? `|cut${Math.min(cut.length, 4)}` : bn ? `|hall${Math.min(bn.set.length, 4)}` : ''}`,
        features: [`board:${b.rows}x${b.cols}`],
        detail: [...b.removed].sort((x, y) => x - y).join(','),
      },
      hidden: { mode, rows: b.rows, cols: b.cols, removed: [...b.removed] } satisfies DomHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as DomHidden;
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const correct = p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)!.text!;
    const removed = new Set(h.removed);
    if (h.mode === 'remove') {
      for (const c of p.interaction.choices) {
        const i = (h.rows - Number(c.text!.slice(1))) * h.cols + 'ABCDEFGHIJ'.indexOf(c.text![0]);
        const ok = canTile(h.rows, h.cols, new Set([...removed, i]));
        if (ok !== (c.text === correct)) return [`removing ${c.text} ${ok ? 'works' : 'fails'} by backtracking`];
      }
      return [];
    }
    const ok = canTile(h.rows, h.cols, removed);
    if (ok !== correct.startsWith('Yes')) return ['the backtracking tiler disagrees'];
    return [];
  },
};
