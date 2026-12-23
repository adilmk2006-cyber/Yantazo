/**
 * Paper folding (v2). A square sheet (4 × 4, or 6 × 6 at tier 4) is folded
 * 1–3 times (halves and diagonals), then punched or snipped, and unfolded.
 * Every result is computed by mapping each original cell through the folds;
 * distractors come from classic mistakes (sliding instead of reflecting,
 * forgetting a layer, …).
 *
 * Modes: punch (round holes); cut (a corner or edge square of the folded
 * paper snipped off); partial (only the last fold undone); reverse (which
 * folds and punch made this sheet?).
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Block, Puzzle, Skill, Visual } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';

type FoldId = 'L' | 'R' | 'T' | 'B' | 'D1' | 'D2';

interface Region {
  x0: number;
  y0: number;
  w: number;
  h: number;
  tri?: 'D1' | 'D2';
}

const FOLD_SHORT: Record<FoldId, string> = {
  L: 'left half over the right',
  R: 'right half over the left',
  T: 'top half down',
  B: 'bottom half up',
  D1: 'bottom-left triangle up over the top-right',
  D2: 'top-left triangle down over the bottom-right',
};

const FOLD_TEXT: Record<FoldId, string> = {
  L: 'fold the left half over onto the right half',
  R: 'fold the right half over onto the left half',
  T: 'fold the top half down onto the bottom half',
  B: 'fold the bottom half up onto the top half',
  D1: 'fold the bottom-left triangle up onto the top-right triangle (along the diagonal)',
  D2: 'fold the top-left triangle down onto the bottom-right triangle (along the diagonal)',
};

/** Where a cell of the current folded sheet lands after one fold. */
function foldCell(f: FoldId, r: Region, [x, y]: [number, number]): [number, number] {
  switch (f) {
    case 'L': {
      const mid = r.x0 + r.w / 2;
      return x < mid ? [2 * mid - 1 - x, y] : [x, y];
    }
    case 'R': {
      const mid = r.x0 + r.w / 2;
      return x >= mid ? [2 * mid - 1 - x, y] : [x, y];
    }
    case 'T': {
      const mid = r.y0 + r.h / 2;
      return y < mid ? [x, 2 * mid - 1 - y] : [x, y];
    }
    case 'B': {
      const mid = r.y0 + r.h / 2;
      return y >= mid ? [x, 2 * mid - 1 - y] : [x, y];
    }
    case 'D1': {
      const dx = x - r.x0;
      const dy = y - r.y0;
      return dy > dx ? [r.x0 + dy, r.y0 + dx] : [x, y];
    }
    case 'D2': {
      const s = r.w - 1;
      const dx = x - r.x0;
      const dy = y - r.y0;
      return dx + dy < s ? [r.x0 + s - dy, r.y0 + s - dx] : [x, y];
    }
  }
}

/** Mistaken unfold: slide instead of reflecting. */
function slideCell(f: FoldId, r: Region, [x, y]: [number, number]): [number, number] {
  switch (f) {
    case 'L':
      return x < r.x0 + r.w / 2 ? [x + r.w / 2, y] : [x, y];
    case 'R':
      return x >= r.x0 + r.w / 2 ? [x - r.w / 2, y] : [x, y];
    case 'T':
      return y < r.y0 + r.h / 2 ? [x, y + r.h / 2] : [x, y];
    case 'B':
      return y >= r.y0 + r.h / 2 ? [x, y - r.h / 2] : [x, y];
    default:
      return foldCell(f, r, [x, y]);
  }
}

function nextRegion(f: FoldId, r: Region): Region {
  switch (f) {
    case 'L':
      return { ...r, x0: r.x0 + r.w / 2, w: r.w / 2 };
    case 'R':
      return { ...r, w: r.w / 2 };
    case 'T':
      return { ...r, y0: r.y0 + r.h / 2, h: r.h / 2 };
    case 'B':
      return { ...r, h: r.h / 2 };
    case 'D1':
    case 'D2':
      return { ...r, tri: f };
  }
}

function regionPolygon(r: Region): [number, number][] {
  const { x0, y0, w, h } = r;
  if (r.tri === 'D1')
    return [
      [x0, y0],
      [x0 + w, y0],
      [x0 + w, y0 + h],
    ];
  if (r.tri === 'D2')
    return [
      [x0 + w, y0],
      [x0 + w, y0 + h],
      [x0, y0 + h],
    ];
  return [
    [x0, y0],
    [x0 + w, y0],
    [x0 + w, y0 + h],
    [x0, y0 + h],
  ];
}

function foldLine(f: FoldId, r: Region): [number, number, number, number] {
  const { x0, y0, w, h } = r;
  if (f === 'L' || f === 'R') return [x0 + w / 2, y0, x0 + w / 2, y0 + h];
  if (f === 'T' || f === 'B') return [x0, y0 + h / 2, x0 + w, y0 + h / 2];
  if (f === 'D1') return [x0, y0, x0 + w, y0 + h];
  return [x0 + w, y0, x0, y0 + h];
}

function foldArrow(f: FoldId, r: Region): [number, number, number, number] {
  const { x0, y0, w, h } = r;
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  switch (f) {
    case 'L':
      return [x0 + w / 4, cy, x0 + (3 * w) / 4, cy];
    case 'R':
      return [x0 + (3 * w) / 4, cy, x0 + w / 4, cy];
    case 'T':
      return [cx, y0 + h / 4, cx, y0 + (3 * h) / 4];
    case 'B':
      return [cx, y0 + (3 * h) / 4, cx, y0 + h / 4];
    case 'D1':
      return [x0 + w / 4, y0 + (3 * h) / 4, x0 + (3 * w) / 4, y0 + h / 4];
    case 'D2':
      return [x0 + w / 4, y0 + h / 4, x0 + (3 * w) / 4, y0 + (3 * h) / 4];
  }
}

function cellsIn(r: Region): [number, number][] {
  const out: [number, number][] = [];
  for (let y = r.y0; y < r.y0 + r.h; y++)
    for (let x = r.x0; x < r.x0 + r.w; x++) {
      const dx = x - r.x0;
      const dy = y - r.y0;
      if (r.tri === 'D1' && dy >= dx) continue; // strictly above the diagonal (holes on a fold line are avoided)
      if (r.tri === 'D2' && dx + dy <= r.w - 1) continue;
      out.push([x, y]);
    }
  return out;
}

type Mapper = (f: FoldId, r: Region, c: [number, number]) => [number, number];

/** Cells of `region` (a sheet n wide) whose folded position, after `folds` from `start`, is one of the punched cells. */
export function unfoldFrom(n: number, start: Region, cells: [number, number][], folds: FoldId[], punches: [number, number][], mapper: Mapper = foldCell, skip = -1): number[] {
  const result: number[] = [];
  for (const [x, y] of cells) {
    let r = start;
    let c: [number, number] = [x, y];
    folds.forEach((f, i) => {
      if (i !== skip) c = mapper(f, r, c);
      r = nextRegion(f, r);
    });
    if (punches.some((p) => p[0] === c[0] && p[1] === c[1])) result.push(y * n + x);
  }
  return result.sort((a, b) => a - b);
}
const allCells = (n: number) => Array.from({ length: n * n }, (_, i) => [i % n, Math.floor(i / n)] as [number, number]);
export function unfold(n: number, folds: FoldId[], punches: [number, number][], mapper: Mapper = foldCell, skip = -1): number[] {
  return unfoldFrom(n, { x0: 0, y0: 0, w: n, h: n }, allCells(n), folds, punches, mapper, skip);
}

function holesVisual(cells: number[], n: number, cut: boolean, region?: [number, number][]): Visual {
  return {
    kind: 'paper',
    n,
    region: region ?? [
      [0, 0],
      [n, 0],
      [n, n],
      [0, n],
    ],
    ...(region ? { ghost: true } : {}),
    holes: cells.map((i) => ({ x: (i % n) + 0.5, y: Math.floor(i / n) + 0.5, ...(cut ? { shape: 'square' as const } : {}) })),
  };
}

function pickFolds(rng: Rng, difficulty: number, n: number, allowDiag: boolean): FoldId[] {
  const v = rng.pick<FoldId>(['L', 'R']);
  const h = rng.pick<FoldId>(['T', 'B']);
  const d = rng.pick<FoldId>(['D1', 'D2']);
  if (n === 6) return allowDiag && rng.chance(0.5) ? [...rng.shuffle([v, h]), d] : rng.shuffle([v, h]);
  switch (difficulty) {
    case 1:
      return [rng.pick([v, h])];
    case 2:
      return rng.shuffle([v, h]);
    case 3:
      return allowDiag && rng.chance(0.5) ? [...rng.shuffle([v, h]), d] : ([v, h, rng.pick<FoldId>(['L', 'R'])] as FoldId[]);
    default:
      return allowDiag && rng.chance(0.5) ? [...rng.shuffle([v, h]), d] : [v, rng.pick<FoldId>(['L', 'R']), h];
  }
}

const cellName = (n: number, i: number) => `${String.fromCharCode(65 + (i % n))}${Math.floor(i / n) + 1}`;

type Mode = 'punch' | 'cut' | 'partial' | 'reverse';

export interface FoldHidden {
  mode: Mode;
  n: number;
  folds: FoldId[];
  punches: [number, number][];
  /** reverse: every offered folding (folds and punch), in option order. */
  offered?: { folds: FoldId[]; punches: [number, number][] }[];
  [k: string]: unknown;
}

export const spatialFolding: GeneratorDef = {
  id: 'spatial.folding',
  category: 'spatial',
  // v2: 6 × 6 sheets at tier 4, snipped squares, part-unfolded states, reverse questions, varied wording.
  version: 2,
  family: 'Paper folding',
  description: 'Fold a square sheet, punch or snip it, and work out the unfolded pattern — or the folds that made it.',
  weight: 1.1,
  candidates: 6,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const mode: Mode = rng.pick(
      ({ 1: ['punch', 'punch', 'cut'], 2: ['punch', 'cut', 'partial'], 3: ['punch', 'cut', 'partial', 'reverse'], 4: ['punch', 'cut', 'partial', 'reverse'] } as Record<number, Mode[]>)[difficulty],
    );
    const n = difficulty === 4 && rng.chance(0.6) ? 6 : 4;
    const folds = pickFolds(rng, difficulty, n, mode !== 'cut');
    if (mode === 'partial' && folds.length < 2) reject('nothing to half-unfold');
    // diagonal folds need a square region
    let r: Region = { x0: 0, y0: 0, w: n, h: n };
    const regions: Region[] = [r];
    for (const f of folds) {
      if ((f === 'D1' || f === 'D2') && r.w !== r.h) reject('diagonal fold needs a square');
      if ((f === 'L' || f === 'R') && (r.w < 2 || r.w % 2)) reject('cannot halve the width');
      if ((f === 'T' || f === 'B') && (r.h < 2 || r.h % 2)) reject('cannot halve the height');
      r = nextRegion(f, r);
      regions.push(r);
    }
    const final = regions[regions.length - 1];
    const avail = cellsIn(final);
    if (avail.length === 0) reject('no punchable cell');
    let punches: [number, number][];
    let snip = '';
    if (mode === 'cut') {
      // a corner square, or a square along an edge, of the folded paper
      const corners: [number, number, string][] = [
        [final.x0, final.y0, 'top-left corner'],
        [final.x0 + final.w - 1, final.y0, 'top-right corner'],
        [final.x0, final.y0 + final.h - 1, 'bottom-left corner'],
        [final.x0 + final.w - 1, final.y0 + final.h - 1, 'bottom-right corner'],
      ];
      const edges: [number, number, string][] = [];
      if (final.w >= 3) for (let x = final.x0 + 1; x < final.x0 + final.w - 1; x++) edges.push([x, final.y0, 'top edge'], [x, final.y0 + final.h - 1, 'bottom edge']);
      if (final.h >= 3) for (let y = final.y0 + 1; y < final.y0 + final.h - 1; y++) edges.push([final.x0, y, 'left edge'], [final.x0 + final.w - 1, y, 'right edge']);
      const [cx, cy, where] = rng.pick(edges.length && rng.chance(0.35) ? edges : corners);
      punches = [[cx, cy]];
      snip = where;
    } else {
      const nPunch = difficulty === 4 && avail.length > 1 && rng.chance(0.5) ? 2 : 1;
      punches = rng.sample(avail, nPunch);
    }
    const cut = mode === 'cut';
    const truth = unfold(n, folds, punches);
    const key = (c: number[]) => c.join(',');
    const flipV = (cells: number[]) => cells.map((i) => (i % n) + (n - 1 - Math.floor(i / n)) * n).sort((a, b) => a - b);
    const flipH = (cells: number[]) => cells.map((i) => n - 1 - (i % n) + Math.floor(i / n) * n).sort((a, b) => a - b);
    const transpose = (cells: number[]) => cells.map((i) => Math.floor(i / n) + (i % n) * n).sort((a, b) => a - b);
    const shift = (cells: number[]) => cells.map((i) => (((i % n) + 1) % n) + Math.floor(i / n) * n).sort((a, b) => a - b);
    const nOpts = difficulty <= 2 ? 4 : 5;
    const what = cut ? 'cut-out' : 'hole';

    const stepVisuals: Visual[] = folds.map((f, i) => ({
      kind: 'paper',
      n,
      region: regionPolygon(regions[i]),
      ghost: i > 0,
      foldLine: foldLine(f, regions[i]),
      arrow: foldArrow(f, regions[i]),
      holes: [],
    }));
    const punched: Visual = { kind: 'paper', n, region: regionPolygon(final), ghost: true, holes: punches.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, ...(cut ? { shape: 'square' as const } : {}) })) };
    const foldList = folds.map((f) => FOLD_TEXT[f].charAt(0).toUpperCase() + FOLD_TEXT[f].slice(1) + '.');
    const actionText = cut
      ? `Snip off the marked square ${snip.endsWith('corner') ? 'at' : 'on'} the ${snip} of the folded paper, through every layer, then unfold completely.`
      : `Punch ${punches.length === 1 ? 'a hole' : 'two holes'} through every layer, then unfold completely.`;
    const stepsBlock = (lastCaption: string): Block[] => [
      { type: 'gallery', size: 'sm', items: [...stepVisuals.map((v, i) => ({ visual: v, caption: `Fold ${i + 1}` })), { visual: punched, caption: lastCaption }] },
      { type: 'list', ordered: true, items: [...foldList, actionText] },
    ];
    const layers = 2 ** folds.length;

    if (mode === 'reverse') {
      // which folding made this sheet? options: the folding used, and others that make different sheets
      const options: { folds: FoldId[]; punches: [number, number][]; why: string }[] = [{ folds, punches, why: '' }];
      const sig = (o: { folds: FoldId[]; punches: [number, number][] }) => key(unfold(n, o.folds, o.punches));
      const target = key(truth);
      const tryAdd = (o: { folds: FoldId[]; punches: [number, number][] }, why: string) => {
        let rr: Region = { x0: 0, y0: 0, w: n, h: n };
        for (const f of o.folds) {
          if ((f === 'D1' || f === 'D2') && rr.w !== rr.h) return;
          if ((f === 'L' || f === 'R') && (rr.w < 2 || rr.w % 2)) return;
          if ((f === 'T' || f === 'B') && (rr.h < 2 || rr.h % 2)) return;
          rr = nextRegion(f, rr);
        }
        if (!o.punches.every(([x, y]) => cellsIn(rr).some((c) => c[0] === x && c[1] === y))) return;
        if (new Set(o.punches.map((q) => q.join())).size !== o.punches.length) return; // two punches in one place
        const s2 = sig(o);
        if (s2 === target || options.some((x) => sig(x) === s2)) return;
        options.push({ ...o, why });
      };
      const opp: Record<FoldId, FoldId> = { L: 'R', R: 'L', T: 'B', B: 'T', D1: 'D2', D2: 'D1' };
      for (const pc of rng.shuffle(avail))
        if (options.length < 3)
          tryAdd(
            { folds, punches: [pc, ...punches.slice(1)] },
            `Same folds, but the punch is in a different place: unfolded, the holes land at ${unfold(n, folds, [pc, ...punches.slice(1)])
              .map((i) => cellName(n, i))
              .join(', ')}.`,
          );
      for (let i = 0; i < folds.length && options.length < nOpts; i++) {
        const alt = folds.map((f, j) => (j === i ? opp[f] : f));
        let rr: Region = { x0: 0, y0: 0, w: n, h: n };
        for (const f of alt) rr = nextRegion(f, rr);
        const cand = cellsIn(rr);
        if (cand.length) tryAdd({ folds: alt, punches: [rng.pick(cand)] }, `Folding the ${FOLD_SHORT[alt[i]]} at step ${i + 1} puts the holes at ${'#'}.`);
      }
      for (const pc of rng.shuffle(avail)) if (options.length < nOpts) tryAdd({ folds, punches: [pc] }, 'Same folds, but the punch is in a different place.');
      if (options.length < nOpts) reject('not enough other foldings');
      const describe = (o: { folds: FoldId[]; punches: [number, number][] }) =>
        `${o.folds.map((f, i) => `${i === 0 ? 'Fold the' : 'then the'} ${FOLD_SHORT[f]}`).join(', ')}; punch at ${o.punches.map(([x, y]) => cellName(n, y * n + x)).join(' and ')}.`;
      const fixWhy = (o: { folds: FoldId[]; punches: [number, number][]; why: string }) =>
        o.why.replace(
          '#',
          unfold(n, o.folds, o.punches)
            .map((i) => cellName(n, i))
            .join(', '),
        );
      const built = buildChoices(
        { key: describe(options[0]), text: describe(options[0]) },
        options.slice(1, nOpts).map((o) => ({ key: describe(o), text: describe(o), reason: fixWhy(o) })),
        rng,
      );
      const offered = built.choices.map((c) => options.find((o) => describe(o) === c.text)!);
      return {
        title: variant(w, ['Unfold it backwards', 'How was it folded?', 'Fold, punch — which way?']),
        prompt: `${variant(w, ['A square sheet was folded and punched, then opened out to look like this.', 'Here is a sheet of paper after it was folded, punched and opened out again.', 'This sheet was folded in halves (and maybe along a diagonal), punched through every layer, then unfolded.'])} Which folding and punch made it? (Squares are named by column letter and row number, A1 at the top left; the punch position is on the folded paper.)`,
        display: { blocks: [{ type: 'visual', visual: holesVisual(truth, n, false), caption: 'The unfolded sheet' }] },
        interaction: { type: 'choice', choices: built.choices, columns: 1 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Each fold line is a mirror line of the finished pattern: look for the lines the holes are symmetric about.',
          'The folded paper is the part that is left after every fold; the punch must be inside it.',
          'Check an option by unfolding it in your head: every fold doubles the holes, mirrored across its line.',
        ],
        explanation: {
          answer: `Option ${built.correctLabel}: ${describe(options[0])}`,
          answerVisual: holesVisual(truth, n, false),
          rule: 'A folding makes this sheet when unfolding it — mirroring every hole across each fold line, last fold first — gives exactly these holes.',
          steps: [
            `Unfolding option ${built.correctLabel}: ${[...folds]
              .reverse()
              .map((f, i) => `undo fold ${folds.length - i} (the ${FOLD_SHORT[f]})`)
              .join(', ')}, mirroring the holes each time — ${truth.length} holes at ${truth.map((i) => cellName(n, i)).join(', ')}.`,
          ],
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'mental rotation', 'hypothesis testing'] as Skill[],
        },
        metrics: { rules: folds.length, steps: folds.length + 1, choices: nOpts },
        fingerprint: {
          structure: `fold|reverse|n${n}|${folds.map((f) => (f.startsWith('D') ? 'D' : f === 'L' || f === 'R' ? 'V' : 'H')).join('')}`,
          features: ['mode:reverse'],
          detail: `${folds.join('')}|${punches.map((p2) => p2.join(',')).join(';')}`,
        },
        hidden: { mode, n, folds, punches, offered } satisfies FoldHidden,
      };
    }

    if (mode === 'partial') {
      // only the last fold is undone
      const k = folds.length;
      const before = regions[k - 1];
      // a diagonal fold only ever comes last, so the paper before the last fold is a rectangle
      const inBefore = cellsIn({ ...before, tri: undefined });
      const half = unfoldFrom(n, before, inBefore, [folds[k - 1]], punches);
      const poly = regionPolygon(before);
      const vis = (cells: number[]) => holesVisual(cells, n, false, poly);
      const cands: { cells: number[]; why: string; visual?: Visual }[] = [];
      const seen = new Set([key(half)]);
      const add = (cells: number[], why: string, visual?: Visual) => {
        if (!cells.length || seen.has(key(cells))) return;
        seen.add(key(cells));
        cands.push({ cells, why, visual });
      };
      add(truth, 'That is the sheet opened out completely; the question stops after undoing the last fold only.', holesVisual(truth, n, false));
      add(unfoldFrom(n, before, inBefore, [folds[k - 1]], punches, slideCell), 'This slides the top layer across instead of mirroring it over the fold line.');
      add(
        punches.map(([x, y]) => y * n + x).sort((a, b) => a - b),
        'Opening the last fold doubles every hole — this still shows only one layer.',
      );
      add(flipH(half), 'This is the right pattern mirrored left to right.');
      add(flipV(half), 'This is the right pattern upside down.');
      if (cands.length < nOpts - 1) reject('not enough part-unfolded distractors');
      const chosen = cands.slice(0, nOpts - 1);
      const built = buildChoices(
        { key: key(half), visual: vis(half) },
        chosen.map((c) => ({ key: `${key(c.cells)}${c.visual ? '|full' : ''}`, visual: c.visual ?? vis(c.cells), reason: c.why })),
        rng,
      );
      return {
        title: variant(w, ['Halfway open', 'One fold back', 'Partly unfolded']),
        prompt: variant(w, [
          'A square sheet is folded as shown and punched. Then only the last fold is undone. Which picture shows the paper now?',
          'The paper is folded and punched as shown; then the last fold — and only that one — is opened out. What does the paper look like?',
          'Fold, punch, then open just the last fold. Which option shows the paper at that moment?',
        ]),
        display: { blocks: stepsBlock(punches.length === 1 ? 'Punch' : 'Punch ×2') },
        interaction: { type: 'choice', choices: built.choices, columns: nOpts },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Only one fold is opened: the paper is still folded along all the others.',
          'Opening a fold mirrors every hole across that fold line.',
          `The paper after opening fold ${k} is the same shape it had just before fold ${k} was made.`,
        ],
        explanation: {
          answer: `Option ${built.correctLabel}: ${half.length} holes on the partly folded paper.`,
          answerVisual: vis(half),
          rule: 'Opening one fold mirrors every hole across that fold line; the other folds stay closed.',
          steps: [
            `Undo fold ${k} (${FOLD_TEXT[folds[k - 1]].replace(/^fold /, '')}): each hole gets a mirror partner across that line.`,
            `The paper is back to its shape after fold ${k - 1}, with holes at ${half.map((i) => cellName(n, i)).join(', ')}.`,
          ],
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'mental rotation'] as Skill[],
        },
        metrics: { rules: folds.length, steps: 2, choices: nOpts },
        fingerprint: {
          structure: `fold|partial|n${n}|${folds.map((f) => (f.startsWith('D') ? 'D' : f === 'L' || f === 'R' ? 'V' : 'H')).join('')}`,
          features: ['mode:partial'],
          detail: `${folds.join('')}|${punches.map((p2) => p2.join(',')).join(';')}`,
        },
        hidden: { mode, n, folds, punches } satisfies FoldHidden,
      };
    }

    // punch or cut, fully unfolded
    const distractors: { holes: number[]; why: string }[] = [];
    const seen = new Set([key(truth)]);
    const add = (h: number[], why: string) => {
      if (h.length === 0 || seen.has(key(h))) return;
      seen.add(key(h));
      distractors.push({ holes: h, why });
    };
    add(unfold(n, folds, punches, slideCell), `This slides the ${cut ? 'snipped' : 'punched'} layer across instead of mirroring it across each fold line.`);
    for (let i = 0; i < folds.length; i++) add(unfold(n, folds, punches, foldCell, i), `This forgets the layer created by fold ${i + 1}, so it has too few ${what}s.`);
    add(flipV(truth), 'This pattern is upside down relative to the real one.');
    add(flipH(truth), 'This pattern is mirrored left-to-right relative to the real one.');
    add(transpose(truth), 'This pattern is reflected across the wrong diagonal.');
    add(shift(truth), `Every ${what} here is one column off from where the ${cut ? 'snip' : 'punch'} passes through the layers.`);
    if (distractors.length < nOpts - 1) reject('not enough distractors');
    const chosen = distractors.slice(0, nOpts - 1);
    const built = buildChoices(
      { key: key(truth), visual: holesVisual(truth, n, cut) },
      chosen.map((d) => ({ key: key(d.holes), visual: holesVisual(d.holes, n, cut), reason: d.why })),
      rng,
    );
    return {
      title: variant(w, cut ? ['Fold and snip', 'Snip and unfold', 'Paper cut-outs'] : ['Fold, punch, unfold', 'Holes in the paper', 'Punch through the layers']),
      prompt: cut
        ? variant(w, [
            'A square sheet is folded as shown, and one square is snipped off the folded paper. Which option shows the sheet completely unfolded?',
            'Fold the paper as shown, snip off the marked square through every layer, and open it out. What do you see?',
            'After folding, a square is cut away through all the layers. Which picture shows the opened sheet?',
          ])
        : variant(w, [
            'A square sheet of paper is folded as shown, then punched. Which option shows the sheet when it is completely unfolded?',
            'The paper is folded and punched as shown. Which option shows it opened out flat?',
            'Fold, punch through every layer, unfold: which pattern of holes do you get?',
          ]),
      display: { blocks: stepsBlock(cut ? 'Snip' : punches.length === 1 ? 'Punch' : 'Punch ×2') },
      interaction: { type: 'choice', choices: built.choices, columns: nOpts },
      answer: { type: 'choice', correct: built.correctId },
      hints: [
        `Each fold doubles the layers under the ${cut ? 'snip' : 'punch'} — expect up to ${layers * punches.length} ${what}s (fewer only where layers coincide).`,
        `Unfold one step at a time, starting with the last fold. Every ${what} gets a mirror-image partner across that fold line.`,
        `Undo fold ${folds.length} first: reflect the ${cut ? 'snipped square' : 'punched hole'} across its fold line, then keep going backwards.`,
      ],
      explanation: {
        answer: `Option ${built.correctLabel}: ${truth.length} ${what}s.`,
        answerVisual: holesVisual(truth, n, cut),
        rule: `Unfolding reflects every ${what} across each fold line, in reverse order of folding.`,
        steps: [
          `The sheet ends up ${folds.length} fold${folds.length > 1 ? 's' : ''} thick in the ${cut ? 'snipped' : 'punched'} area (${layers} layers).`,
          ...[...folds].reverse().map((f, i) => `Undo fold ${folds.length - i} (${FOLD_TEXT[f].replace(/^fold /, '')}): mirror every ${what} across that fold line.`),
          `Result: ${truth.length} ${what}s, matching option ${built.correctLabel}. The answer was computed by tracing every square of the sheet through the folds.`,
        ],
        alternatives: built.alternatives,
        skills: ['spatial visualisation', 'mental rotation'] as Skill[],
      },
      metrics: { rules: folds.length, steps: folds.length + punches.length, choices: nOpts },
      fingerprint: {
        structure: `fold|${mode}|n${n}|${folds.map((f) => (f.startsWith('D') ? 'D' : f === 'L' || f === 'R' ? 'V' : 'H')).join('')}|${punches.length}${cut ? `|${snip.split(' ')[1]}` : ''}`,
        features: folds.map((f) => `fold:${f.startsWith('D') ? 'diag' : f === 'L' || f === 'R' ? 'vert' : 'horiz'}`).concat(`punches:${punches.length}`, `mode:${mode}`),
        detail: `${n}|${folds.join('')}|${punches.map((p2) => p2.join(',')).join(';')}`,
      },
      hidden: { mode, n, folds, punches } satisfies FoldHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as FoldHidden;
    const n = h.n;
    if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return ['wrong interaction'];
    const cellsOf = (v: Visual | undefined) =>
      v?.kind === 'paper'
        ? v.holes
            .map((o) => Math.floor(o.y) * n + Math.floor(o.x))
            .sort((a, b) => a - b)
            .join(',')
        : '';
    if (h.mode === 'reverse') {
      const target = unfold(n, h.folds, h.punches).join(',');
      const shown = p.display.blocks[0].type === 'visual' ? cellsOf(p.display.blocks[0].visual) : '';
      if (shown !== target) return ['the shown sheet is not the folding’s result'];
      const ok = h.offered!.map((o) => unfold(n, o.folds, o.punches).join(',') === target);
      const ci = p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct);
      return ok.filter(Boolean).length === 1 && ok[ci] ? [] : ['not exactly one folding makes the sheet'];
    }
    let want: string;
    if (h.mode === 'partial') {
      // walk every sheet cell through the folds but the last; keep those whose last fold lands on a punch, if they lie on the partly folded paper
      let r: Region = { x0: 0, y0: 0, w: n, h: n };
      for (const f of h.folds.slice(0, -1)) r = nextRegion(f, r);
      const last = h.folds[h.folds.length - 1];
      const out: number[] = [];
      for (let y = r.y0; y < r.y0 + r.h; y++)
        for (let x = r.x0; x < r.x0 + r.w; x++) {
          if (r.tri) {
            const dx = x - r.x0;
            const dy = y - r.y0;
            if (r.tri === 'D1' && dy > dx) continue;
            if (r.tri === 'D2' && dx + dy < r.w - 1) continue;
          }
          const c = foldCell(last, r, [x, y]);
          if (h.punches.some((q) => q[0] === c[0] && q[1] === c[1])) out.push(y * n + x);
        }
      want = out.sort((a, b) => a - b).join(',');
    } else want = unfold(n, h.folds, h.punches).join(',');
    const match = p.interaction.choices.filter((c) => cellsOf(c.visual) === want && !(h.mode === 'partial' && c.visual?.kind === 'paper' && !c.visual.ghost));
    if (match.length !== 1 || match[0].id !== p.answer.correct) return ['recomputed pattern does not match exactly one option'];
    return [];
  },
};
