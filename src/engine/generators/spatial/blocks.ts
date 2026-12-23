/**
 * E4 — block stacks and views (spatial; new id).
 *
 *  - count: how many cubes are in the stack, hidden ones included?
 *  - view: which picture shows the stack from the front, from the right or
 *    from above?
 *  - match: which stack has these three views?
 *  - minmax: the fewest (or most) cubes that give this front and right view.
 *
 * Every cube rests on the floor or on another cube (stated), so a stack is a
 * height map. Stacks that are shown must be readable: every column's top is
 * in view and no stack differing by a cube or two looks the same
 * (`spatial/blocks.ts`; the independent test tries every stack on small
 * floors). `verify()` recounts from the stored heights and re-derives every
 * view and the fewest/most counts by brute force over height maps.
 */
import type { GeneratorDef } from '../../generator';
import { buildChoices } from '../../generator';
import type { Puzzle, Skill, StackVisual, Visual } from '../../types';
import type { Rng } from '../../rng';
import { reject } from '../../util';
import { variant, wording } from '../../wording';
import type { Heights } from '../../spatial/blocks';
import { frontView, lookalike, maxCubes, minCubes, rightView, topsVisible, topView, total, visibleCubes } from '../../spatial/blocks';

type Mode = 'count' | 'view' | 'match' | 'minmax';
type Side = 'front' | 'right' | 'top';

export interface BlocksHidden {
  mode: Mode;
  heights?: Heights;
  /** view: which side is asked, and the offered pictures as 0/1 grids (rows top to bottom). */
  side?: Side;
  /** match: the offered stacks. */
  stacks?: Heights[];
  /** minmax */
  front?: number[];
  right?: number[];
  most?: boolean;
  offered?: boolean[][][];
  correct: number;
  [k: string]: unknown;
}

const stack = (h: Heights): StackVisual => ({ kind: 'stack', heights: h });

function randomStack(rng: Rng, rows: number, cols: number, maxH: number, minHidden: number): Heights {
  for (let t = 0; t < 300; t++) {
    // taller towards the back-left on the whole, so that most tops are in view
    const h = Array.from({ length: rows }, (_, y) =>
      Array.from({ length: cols }, (_, x) => Math.max(0, Math.min(maxH, rng.int(0, maxH) + (rng.chance(0.5) ? 1 : 0) - Math.floor(((x + y) * maxH) / (rows + cols)) + (rng.chance(0.3) ? 1 : 0)))),
    );
    if (total(h) < 4 || h.flat().filter((n) => n > 0).length < 3) continue;
    if (!topsVisible(h)) continue;
    if (total(h) - visibleCubes(h) < minHidden) continue;
    if (lookalike(h, maxH)) continue;
    return h;
  }
  reject('no readable stack');
}

/** A grid picture of a profile (front or right view) or of a top view, all drawn at one scale. */
function profile(heights: number[], maxH: number, frame: number): Visual {
  const cells: [number, number][] = [];
  heights.forEach((n, x) => {
    for (let z = 0; z < n; z++) cells.push([x, maxH - 1 - z]);
  });
  return { kind: 'cells', w: heights.length, h: maxH, layers: [{ cells, style: 'solid' }], gridLines: true, frame };
}
function topPicture(t: boolean[][], frame: number): Visual {
  const cells: [number, number][] = [];
  t.forEach((row, y) => row.forEach((on, x) => on && cells.push([x, y])));
  return { kind: 'cells', w: t[0].length, h: t.length, layers: [{ cells, style: 'solid' }], gridLines: true, frame };
}
/** A side's picture as a 0/1 grid (rows from the top), for storing and comparing. */
function asGrid(side: Side, h: Heights, maxH: number): boolean[][] {
  if (side === 'top') return topView(h);
  const prof = side === 'front' ? frontView(h) : rightView(h);
  return Array.from({ length: maxH }, (_, r) => prof.map((n) => n >= maxH - r));
}
const gridKey = (g: boolean[][]) => g.map((r) => r.map((b) => (b ? 1 : 0)).join('')).join('/');
const sideWords: Record<Side, string> = { front: 'from the front', right: 'from the right', top: 'from above' };

export const spatialBlocks: GeneratorDef = {
  id: 'spatial.blocks',
  category: 'spatial',
  version: 1,
  family: 'Block stacks',
  description: 'Count the cubes, hidden ones too; match stacks to their front, side and top views.',
  weight: 1,
  candidates: 5,
  generate({ rng, difficulty }) {
    const w = wording(rng);
    const mode: Mode = rng.pick(({ 1: ['count', 'view'], 2: ['count', 'view', 'minmax'], 3: ['count', 'match', 'minmax'], 4: ['match', 'minmax', 'count'] } as Record<number, Mode[]>)[difficulty]);
    const rows = difficulty <= 2 ? 3 : rng.pick([3, 4]);
    const cols = difficulty <= 2 ? 3 : 4;
    const maxH = difficulty === 1 ? 2 : difficulty === 4 ? rng.pick([3, 4]) : 3;
    const support = 'Every cube rests on the floor or on another cube.';
    const frame = Math.max(rows, cols, maxH);

    if (mode === 'count') {
      const h = randomStack(rng, rows, cols, maxH, difficulty === 1 ? 0 : difficulty === 2 ? 1 : 2);
      const n = total(h);
      const seen = visibleCubes(h);
      const tops = h.flat().filter((x) => x > 0).length;
      const cands = [
        { v: seen, why: `That counts only the cubes you can see; ${n - seen} more are hidden underneath others.` },
        { v: tops, why: `That counts one cube per column — the ones on top — but most columns are taller than one cube.` },
        { v: n + 1, why: `One too many: column by column the heights add up to ${n}.` },
        { v: n - 1, why: `One too few: column by column the heights add up to ${n}.` },
        { v: n + 2, why: `Two too many: column by column the heights add up to ${n}.` },
      ].filter((c, i, all) => c.v !== n && c.v > 0 && all.findIndex((d) => d.v === c.v) === i);
      const built = buildChoices(
        { key: String(n), text: String(n) },
        cands.slice(0, 3).map((c) => ({ key: String(c.v), text: String(c.v), reason: c.why })),
        rng,
      );
      const rowSums = h.map((row, y) => `${y === 0 ? 'Back row' : y === rows - 1 ? 'Front row' : `Row ${y + 1} from the back`}: ${row.join(' + ')} = ${row.reduce((a, b) => a + b, 0)}.`);
      return {
        title: variant(w, ['Count the cubes', 'How many blocks?', 'Hidden cubes']),
        prompt: `${support} ${variant(w, ['How many cubes are in the stack altogether, counting the ones you cannot see?', 'How many cubes make up this stack? Some are hidden behind or under others.', 'Count every cube in the stack — the hidden ones too.'])}`,
        display: { blocks: [{ type: 'visual', visual: stack(h), caption: `A ${cols} × ${rows} floor, seen from the front-right corner` }] },
        interaction: { type: 'number', placeholder: 'Cubes', fallback: built.choices },
        answer: { type: 'number', value: n, fallbackCorrect: built.correctId },
        hints: [
          'Work column by column: every top you can see sits on a column that reaches down to the floor.',
          'Use the floor lines to see which square each column stands on, then count how many cubes tall it is.',
          'Write the height of each column on a little map of the floor, then add up the map.',
        ],
        explanation: {
          answer: `${n}.`,
          answerVisual: {
            kind: 'cells',
            w: cols,
            h: rows,
            layers: [{ cells: h.flatMap((row, y) => row.flatMap((k, x) => (k > 0 ? [[x, y] as [number, number]] : []))), style: 'outline' }],
            marks: h.flatMap((row, y) => row.map((k, x) => ({ x, y, text: String(k) }))),
            gridLines: true,
          },
          rule: 'Because every cube rests on the floor or on another cube, each column is solid from the floor to its top: the total is the sum of the column heights.',
          steps: ['The map shows each column’s height, seen from above (back row at the top).', ...rowSums, `Altogether: ${n} cubes, of which ${n - seen} cannot be seen.`],
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'numerical reasoning'] as Skill[],
        },
        metrics: { rules: 1, steps: rows + 1, choices: 4 },
        fingerprint: { structure: `blocks|count|${cols}x${rows}|h${maxH}|hidden${Math.min(n - seen, 4)}`, features: ['mode:count'], detail: h.map((r) => r.join('')).join('/') },
        hidden: { mode, heights: h, correct: -1 } satisfies BlocksHidden,
      };
    }

    if (mode === 'view') {
      const h = randomStack(rng, rows, cols, maxH, 0);
      const side: Side = difficulty === 1 ? rng.pick(['front', 'top'] as const) : rng.pick(['front', 'right', 'top'] as const);
      const want = asGrid(side, h, maxH);
      const mirror = (g: boolean[][]) => g.map((r) => r.slice().reverse());
      const flipV = (g: boolean[][]) => g.slice().reverse();
      const cands: { g: boolean[][]; why: string }[] = [];
      const other = (s: Side) => asGrid(s, h, maxH);
      if (side !== 'top') {
        const o: Side = side === 'front' ? 'right' : 'front';
        if (other(o)[0].length === want[0].length) cands.push({ g: other(o), why: `That is the stack seen ${sideWords[o]}.` });
        cands.push({ g: mirror(want), why: `That is the view ${sideWords[side]} reversed left to right — the stack seen from the opposite side.` });
        // one column wrong: the nearest column instead of the tallest
        const near = side === 'front' ? h[rows - 1] : h.map((r) => r[cols - 1]).reverse();
        cands.push({
          g: Array.from({ length: maxH }, (_, r) => near.map((k) => k >= maxH - r)),
          why: `That shows only the ${side === 'front' ? 'front row' : 'right-hand column'}; from ${side === 'front' ? 'the front' : 'the right'} you see the tallest column in each line, however far back it stands.`,
        });
      } else {
        cands.push({ g: mirror(want), why: 'That is the top view reversed left to right.' });
        cands.push({ g: flipV(want), why: 'That is the top view turned back to front — the front row should be at the bottom.' });
        const full = want.map((r) => r.map(() => true));
        cands.push({ g: full, why: 'From above, the squares with no cube on them show as empty floor.' });
        cands.push({ g: want.map((r, y) => r.map((b, x) => (y === 0 && x === 0 ? !b : b))), why: `The back-left square is ${want[0][0] ? 'covered' : 'empty'} on the real stack.` });
      }
      const wantKey = gridKey(want);
      const uniq: { g: boolean[][]; why: string }[] = [];
      for (const c of cands) if (gridKey(c.g) !== wantKey && !uniq.some((u) => gridKey(u.g) === gridKey(c.g))) uniq.push(c);
      if (uniq.length < 3) reject('views too alike');
      const pic = (g: boolean[][]): Visual => ({
        kind: 'cells',
        w: g[0].length,
        h: g.length,
        layers: [{ cells: g.flatMap((r, y) => r.flatMap((b, x) => (b ? [[x, y] as [number, number]] : []))), style: 'solid' }],
        gridLines: true,
        frame,
      });
      const built = buildChoices(
        { key: wantKey, visual: pic(want) },
        uniq.slice(0, 3).map((c) => ({ key: gridKey(c.g), visual: pic(c.g), reason: c.why })),
        rng,
      );
      const offered = built.choices.map((c) => [want, ...uniq.map((u) => u.g)].find((g) => JSON.stringify(pic(g)) === JSON.stringify(c.visual))!);
      return {
        title: variant(w, ['Seen from the side', 'Which view?', 'Views of a stack']),
        prompt: `${support} Which picture shows the stack seen ${sideWords[side]}${side === 'right' ? ' (front on the left, back on the right)' : side === 'top' ? ' (back row at the top)' : ''}?`,
        display: { blocks: [{ type: 'visual', visual: stack(h), caption: `A ${cols} × ${rows} floor, seen from the front-right corner` }] },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints:
          side === 'top'
            ? [
                'From above you see one square for every floor square that has at least one cube on it.',
                'Use the floor lines to find which squares are covered.',
                'Keep the back row at the top of the picture and the left side on the left.',
              ]
            : [
                `Seen ${sideWords[side]}, each line of columns shows only its tallest column.`,
                `Go ${side === 'front' ? 'left to right' : 'front to back'} and find the tallest column in each ${side === 'front' ? 'line running front to back' : 'row running left to right'}.`,
                'Columns further back are still seen if they are taller than those in front.',
              ],
        explanation: {
          answer: `Option ${built.correctLabel}.`,
          answerVisual: pic(want),
          rule:
            side === 'top' ? 'From above, a floor square shows as filled when at least one cube stands on it.' : `Seen ${sideWords[side]}, each line of columns shows as tall as its tallest column.`,
          steps:
            side === 'top'
              ? h.map((row, y) => `${y === 0 ? 'Back row' : y === rows - 1 ? 'Front row' : `Row ${y + 1}`}: ${row.map((k) => (k > 0 ? 'covered' : 'empty')).join(', ')}.`)
              : [(side === 'front' ? frontView(h) : rightView(h)).map((k, i) => `${side === 'front' ? `line ${i + 1} from the left` : `row ${i + 1} from the front`}: ${k}`).join('; ') + '.'],
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'mental rotation'] as Skill[],
        },
        metrics: { rules: 1, steps: 2, choices: 4 },
        fingerprint: { structure: `blocks|view|${side}|${cols}x${rows}|h${maxH}`, features: ['mode:view'], detail: h.map((r) => r.join('')).join('/') },
        hidden: { mode, heights: h, side, offered, correct: offered.findIndex((g) => gridKey(g) === wantKey) } satisfies BlocksHidden,
      };
    }

    if (mode === 'match') {
      const h = randomStack(rng, rows, cols, maxH, 0);
      const views = (g: Heights) => (['front', 'right', 'top'] as Side[]).map((s) => gridKey(asGrid(s, g, maxH)));
      const target = views(h);
      const wrong: { g: Heights; why: string }[] = [];
      const tryAdd = (g: Heights) => {
        if (!topsVisible(g) || lookalike(g, maxH) || total(g) === 0) return;
        const vg = views(g);
        const bad = (['front', 'right', 'top'] as Side[]).filter((_, i) => vg[i] !== target[i]);
        if (!bad.length) return; // looks the same from all three sides: not a wrong option
        if (wrong.some((x) => JSON.stringify(x.g) === JSON.stringify(g))) return;
        const first = bad[0];
        let why: string;
        if (first === 'top') {
          const [a, b] = [topView(g), topView(h)];
          const y = a.findIndex((row, yy) => row.some((v, xx) => v !== b[yy][xx]));
          const x = a[y].findIndex((v, xx) => v !== b[y][xx]);
          why = `From above, the square in row ${y + 1} from the back, ${x + 1} from the left, would be ${a[y][x] ? 'covered' : 'empty'} — in the picture it is ${b[y][x] ? 'covered' : 'empty'}.`;
        } else {
          const [a, b] = first === 'front' ? [frontView(g), frontView(h)] : [rightView(g), rightView(h)];
          const i = a.findIndex((v, k) => v !== b[k]);
          why = `Seen ${sideWords[first]}, ${first === 'front' ? `line ${i + 1} from the left` : `row ${i + 1} from the front`} would be ${a[i]} tall — the picture shows ${b[i]}.`;
        }
        wrong.push({ g, why });
      };
      // near misses: one column changed by one cube, keeping the stack readable
      for (const [x, y] of rng.shuffle(h.flatMap((row, yy) => row.map((_, xx) => [xx, yy] as [number, number]))))
        for (const d of rng.shuffle([-1, 1])) {
          if (wrong.length >= 3) break;
          const g = h.map((r) => r.slice());
          g[y][x] = Math.max(0, Math.min(maxH, g[y][x] + d));
          tryAdd(g);
        }
      // and the mirror image
      tryAdd(h.map((r) => r.slice().reverse()));
      if (wrong.length < 3) reject('not enough wrong stacks');
      const picks = rng.shuffle(wrong).slice(0, 3);
      const built = buildChoices(
        { key: 'h', visual: stack(h) },
        picks.map((p, i) => ({ key: `w${i}`, visual: stack(p.g), reason: p.why })),
        rng,
      );
      const stacks = built.choices.map((c) => (c.visual as StackVisual).heights);
      return {
        title: variant(w, ['Three views', 'Front, side and top', 'Which stack?']),
        prompt: `${support} Which stack looks like this from the front, from the right (front on the left) and from above (back row at the top)?`,
        display: {
          blocks: [
            {
              type: 'gallery',
              size: 'sm',
              items: [
                { visual: profile(frontView(h), maxH, frame), caption: 'From the front' },
                { visual: profile(rightView(h), maxH, frame), caption: 'From the right' },
                { visual: topPicture(topView(h), frame), caption: 'From above' },
              ],
            },
          ],
        },
        interaction: { type: 'choice', choices: built.choices, columns: 2 },
        answer: { type: 'choice', correct: built.correctId },
        hints: [
          'Check one view at a time and cross out the stacks that do not fit it.',
          'From above, a square is filled exactly when at least one cube stands on it.',
          'From the front or the right, each line shows its tallest column.',
        ],
        explanation: {
          answer: `Option ${built.correctLabel}.`,
          rule: 'A stack matches when its front view, right view and top view all agree with the pictures.',
          steps: [
            `The front view gives the tallest column in each line from the left: ${frontView(h).join(', ')}.`,
            `The right view gives the tallest in each row from the front: ${rightView(h).join(', ')}.`,
            'Only the marked stack fits all three.',
          ],
          alternatives: built.alternatives,
          skills: ['spatial visualisation', 'mental rotation'] as Skill[],
        },
        metrics: { rules: 3, steps: 3, choices: 4 },
        fingerprint: { structure: `blocks|match|${cols}x${rows}|h${maxH}`, features: ['mode:match'], detail: h.map((r) => r.join('')).join('/') },
        hidden: { mode, heights: h, stacks, correct: stacks.findIndex((g) => JSON.stringify(g) === JSON.stringify(h)) } satisfies BlocksHidden,
      };
    }

    // minmax: from a front and a right view, the fewest or the most cubes
    const most = difficulty === 2 ? true : difficulty === 4 ? false : rng.chance(0.5);
    const front = Array.from({ length: cols }, () => rng.int(1, maxH));
    const right = Array.from({ length: rows }, () => rng.int(1, maxH));
    // both views must reach the same top height
    const top = Math.max(...front);
    right[rng.int(0, rows - 1)] = top;
    if (Math.max(...right) !== top) reject('views disagree on the tallest column');
    const lo = minCubes(front, right);
    const hi = maxCubes(front, right);
    if (lo === hi) reject('no room between fewest and most');
    const value = most ? hi : lo;
    const cands = [
      {
        v: most ? lo : hi,
        why: most ? `That is the fewest; the most fills every column as tall as both views allow.` : `That is the most — every column as tall as both views allow; many of those cubes are not needed.`,
      },
      { v: front.reduce((a, b) => a + b, 0), why: 'That only counts what the front view needs, one column per line.' },
      { v: right.reduce((a, b) => a + b, 0), why: 'That only counts what the right view needs, one column per row.' },
      { v: front.reduce((a, b) => a + b, 0) + right.reduce((a, b) => a + b, 0), why: 'That builds the front view and the right view separately; one column can serve both views at once.' },
      { v: value + 1, why: `One ${most ? 'too many: no column can be taller than both views allow' : 'more than needed'}.` },
      { v: value - 1, why: `One ${most ? 'short of the most' : 'too few: a view would come out lower somewhere'}.` },
    ].filter((c, i, all) => c.v !== value && c.v > 0 && all.findIndex((d) => d.v === c.v) === i);
    const built = buildChoices(
      { key: String(value), text: String(value) },
      cands.slice(0, 3).map((c) => ({ key: String(c.v), text: String(c.v), reason: c.why })),
      rng,
    );
    const counts = [...new Set([...front, ...right])].sort((a, b) => b - a);
    return {
      title: variant(w, [most ? 'The most cubes' : 'The fewest cubes', 'Two views', 'Build it from the views']),
      prompt: `${support} A stack on a ${cols} × ${rows} floor looks like this from the front and from the right (front on the left). What is the ${most ? 'largest' : 'smallest'} number of cubes it could have?`,
      display: {
        blocks: [
          {
            type: 'gallery',
            size: 'sm',
            items: [
              { visual: profile(front, maxH, frame), caption: 'From the front' },
              { visual: profile(right, maxH, frame), caption: 'From the right' },
            ],
          },
        ],
      },
      interaction: { type: 'number', placeholder: 'Cubes', fallback: built.choices },
      answer: { type: 'number', value, fallbackCorrect: built.correctId },
      hints: most
        ? [
            'A column can be no taller than its line in the front view, and no taller than its row in the right view.',
            'Make every column as tall as both views allow.',
            'Write the limit for each floor square in a little table and add it up.',
          ]
        : [
            'Each line in the front view needs at least one column that tall; so does each row in the right view.',
            'One column can serve a line and a row at once when they need the same height.',
            'Pair up lines and rows that need the same height; everything else stays empty.',
          ],
      explanation: {
        answer: `${value}.`,
        rule: most
          ? 'The most: every column as tall as both views allow — the smaller of its line’s and its row’s height.'
          : 'The fewest: for each height, as many columns of that height as the front or the right view needs, whichever needs more — a column standing where a line and a row of that height cross serves both.',
        steps: most
          ? [
              `Front view, line by line from the left: ${front.join(', ')}. Right view, row by row from the front: ${right.join(', ')}.`,
              `Each floor square takes the smaller of its two limits; together that is ${hi} cubes.`,
            ]
          : [
              `Front view: ${front.join(', ')}. Right view: ${right.join(', ')}.`,
              ...counts.map(
                (v) =>
                  `Height ${v}: the front needs ${front.filter((f) => f === v).length}, the right needs ${right.filter((r) => r === v).length}, so ${Math.max(front.filter((f) => f === v).length, right.filter((r) => r === v).length)} column${Math.max(front.filter((f) => f === v).length, right.filter((r) => r === v).length) === 1 ? '' : 's'} of ${v}.`,
              ),
              `Altogether ${lo} cubes.`,
            ],
        alternatives: built.alternatives,
        skills: ['spatial visualisation', 'numerical reasoning', 'deduction'] as Skill[],
      },
      metrics: { rules: 2, steps: 3, choices: 4 },
      fingerprint: {
        structure: `blocks|${most ? 'max' : 'min'}|${cols}x${rows}|h${maxH}|d${new Set([...front, ...right]).size}`,
        features: [`mode:${most ? 'max' : 'min'}`],
        detail: `${front.join('')}|${right.join('')}`,
      },
      hidden: { mode, front, right, most, correct: -1 } satisfies BlocksHidden,
    };
  },
  verify(p: Puzzle) {
    return verifyBlocks(p);
  },
};

export function verifyBlocks(p: Puzzle): string[] {
  const h = p.hidden as unknown as BlocksHidden;
  if (h.mode === 'count') {
    const n = h.heights!.flat().reduce((a, b) => a + b, 0);
    return p.answer.type === 'number' && p.answer.value === n ? [] : ['the count is not the sum of the heights'];
  }
  // views re-derived directly from the cubes, not from the helpers
  const cubes = (g: Heights) => g.flatMap((row, y) => row.flatMap((k, x) => Array.from({ length: k }, (_, z) => [x, y, z])));
  const look = (g: Heights, side: Side, maxH: number): string => {
    const rows = g.length;
    const cols = g[0].length;
    const on = new Set<string>();
    for (const [x, y, z] of cubes(g)) on.add(side === 'front' ? `${x},${maxH - 1 - z}` : side === 'right' ? `${rows - 1 - y},${maxH - 1 - z}` : `${x},${y}`);
    const w = side === 'right' ? rows : cols;
    const hh = side === 'top' ? rows : maxH;
    return Array.from({ length: hh }, (_, r) => Array.from({ length: w }, (_, c) => (on.has(`${c},${r}`) ? 1 : 0)).join('')).join('/');
  };
  if (h.mode === 'view') {
    const maxH = h.offered![0].length && h.side !== 'top' ? h.offered![0].length : Math.max(1, ...h.heights!.flat());
    const want = look(h.heights!, h.side!, maxH);
    const ok = h.offered!.map((g) => g.map((r) => r.map((b) => (b ? 1 : 0)).join('')).join('/') === want);
    return ok.filter(Boolean).length === 1 && ok[h.correct] ? [] : ['not exactly one picture is the asked view'];
  }
  if (h.mode === 'match') {
    const maxH = Math.max(...h.stacks!.flat(2), ...h.heights!.flat());
    const sig = (g: Heights) => (['front', 'right', 'top'] as Side[]).map((s) => look(g, s, maxH)).join('|');
    const want = sig(h.heights!);
    const ok = h.stacks!.map((g) => sig(g) === want);
    return ok.filter(Boolean).length === 1 && ok[h.correct] ? [] : ['not exactly one stack has the three views'];
  }
  // minmax, by a second route. Most: build the tallest stack the views allow and check its views.
  // Fewest: a best stack keeps only "witness" columns — each front line takes a row tall enough,
  // each right-view row takes a line tall enough — so try every such choice (at most 4^4 × 4^4).
  const rows = h.right!.length;
  const cols = h.front!.length;
  const F = h.front!;
  const S = h.right!.slice().reverse(); // by y, back to front
  let best: number;
  if (h.most) {
    const g = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => Math.min(F[x], S[y])));
    if (g[0].map((_, x) => Math.max(...g.map((r) => r[x]))).join() !== F.join() || g.map((r) => Math.max(...r)).join() !== S.join()) return ['the views cannot both be met'];
    best = g.flat().reduce((a, b) => a + b, 0);
  } else {
    best = Infinity;
    const lineChoices = F.map((f) => S.map((sv, y) => (sv >= f ? y : -1)).filter((y) => y >= 0));
    const rowChoices = S.map((sv) => F.map((f, x) => (f >= sv ? x : -1)).filter((x) => x >= 0));
    const pickLines = (i: number, acc: number[]) => {
      if (i === cols) {
        pickRows(0, acc, []);
        return;
      }
      for (const y of lineChoices[i]) pickLines(i + 1, [...acc, y]);
    };
    const pickRows = (j: number, lines: number[], acc: number[]) => {
      if (j === rows) {
        const need = new Map<string, number>();
        lines.forEach((y, x) => need.set(`${x},${y}`, Math.max(need.get(`${x},${y}`) ?? 0, F[x])));
        acc.forEach((x, y) => need.set(`${x},${y}`, Math.max(need.get(`${x},${y}`) ?? 0, S[y])));
        best = Math.min(
          best,
          [...need.values()].reduce((a, b) => a + b, 0),
        );
        return;
      }
      for (const x of rowChoices[j]) pickRows(j + 1, lines, [...acc, x]);
    };
    pickLines(0, []);
  }
  return p.answer.type === 'number' && p.answer.value === best ? [] : [`brute force gives ${best}`];
}
