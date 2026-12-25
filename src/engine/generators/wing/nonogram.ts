/**
 * W4 — Nonograms (Curiosity Wing, Grid Classics).
 *
 * 5×5 at tier 1, 7×7 at tier 2, 10×10 at tier 3, 12×12 or 10 wide × 15 tall
 * at tier 4. Pictures come from an original pixel-art pool dealt through a
 * shuffled deck (`content/pixelart.ts`, 78 pictures, often mirrored), plus procedural
 * pictures — mirrored inkblots and rasterised shapes — dealt as extra deck
 * slots, so the supply never runs out. Every puzzle has exactly one solution;
 * tiers 1–3 are solved by line logic alone, tier 4 may need a what-if.
 * The verifier re-solves with an independent row-pattern enumeration
 * (`grids/nonogramCheck.ts`). The picture is named only after solving.
 */
import type { GeneratorDef } from '../../generator';
import type { Difficulty, GridShadeInteraction, PixelsVisual, Puzzle, Skill } from '../../types';
import type { Rng } from '../../rng';
import { counted, nounPlural, reject } from '../../util';
import { variant, wording } from '../../wording';
import { PIXEL_ART } from '../../content/pixelart';
import { countNonoSolutions, nonoLogicSolve, picClues } from '../../grids/nonogram';
import type { NonoLogicResult } from '../../grids/nonogram';
import { nonoBruteForce } from '../../grids/nonogramCheck';
import { narrateSteps, placedCount } from '../../grids/narrate';

type Theme = 'pixels' | 'mosaic' | 'stitch';
const THEMES: Record<Theme, { noun: string; titles: string[]; reveal: string }> = {
  pixels: { noun: 'pixel', titles: ['Pixel picture', 'Paint by numbers', 'Hidden picture'], reveal: 'Fill the pixels' },
  mosaic: { noun: 'tile', titles: ['Mosaic', 'Tiled picture', 'Hidden mosaic'], reveal: 'Lay the tiles' },
  stitch: { noun: 'stitch', titles: ['Cross-stitch chart', 'Needlework', 'Stitch pattern'], reveal: 'Place the stitches' },
};

const SIZES: Record<Difficulty, [number, number][]> = { 1: [[5, 5]], 2: [[7, 7]], 3: [[10, 10]], 4: [[12, 12], [15, 10]] };
/** Procedural slots in each tier's deck, after the drawn pictures. */
const PROC_SLOTS = 6;

function tierOf(rows: number, cols: number): Difficulty {
  return rows === 5 ? 1 : rows === 7 ? 2 : rows === 10 && cols === 10 ? 3 : 4;
}

const ART_BY_TIER: Record<Difficulty, typeof PIXEL_ART> = { 1: [], 2: [], 3: [], 4: [] };
for (const a of PIXEL_ART) ART_BY_TIER[tierOf(a.rows.length, a.rows[0].length)].push(a);

interface Picture {
  rows: number;
  cols: number;
  cells: boolean[];
  name: string;
  source: 'art' | 'shape' | 'blob';
  id: string;
}

/* ----------------------------- procedural ----------------------------- */

function rasterise(rows: number, cols: number, inside: (x: number, y: number) => boolean): boolean[] {
  const out: boolean[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      // normalised to [-1, 1], y pointing down, keeping the cells square
      const span = Math.max(rows, cols);
      const x = ((c + 0.5 - cols / 2) / span) * 2;
      const y = ((r + 0.5 - rows / 2) / span) * 2;
      out.push(inside(x, y));
    }
  return out;
}

function inPolygon(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const SHAPES: { name: string; minSize: number; inside: (rng: Rng) => (x: number, y: number) => boolean }[] = [
  {
    name: 'a star',
    minSize: 7,
    inside: (rng) => {
      const s = 0.85 + rng.next() * 0.12;
      const pts = Array.from({ length: 10 }, (_, k) => {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const r = k % 2 ? s * (0.42 + rng.next() * 0.06) : s;
        return [r * Math.cos(a), r * Math.sin(a) + 0.06] as [number, number];
      });
      return (x, y) => inPolygon(x, y, pts);
    },
  },
  {
    name: 'a ring',
    minSize: 7,
    inside: (rng) => {
      const outer = 0.8 + rng.next() * 0.15;
      const inner = outer * (0.45 + rng.next() * 0.15);
      return (x, y) => {
        const d = Math.hypot(x, y);
        return d <= outer && d >= inner;
      };
    },
  },
  {
    name: 'a diamond',
    minSize: 5,
    inside: (rng) => {
      const s = 0.8 + rng.next() * 0.18;
      const hole = rng.chance(0.5) ? s * 0.45 : -1;
      return (x, y) => Math.abs(x) + Math.abs(y) <= s && Math.abs(x) + Math.abs(y) > hole;
    },
  },
  {
    name: 'a heart',
    minSize: 7,
    inside: (rng) => {
      const k = 1.25 + rng.next() * 0.15;
      return (x, y) => {
        const X = x * k;
        const Y = -(y * k) + 0.25;
        return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 <= 0;
      };
    },
  },
  {
    name: 'a crescent moon',
    minSize: 7,
    inside: (rng) => {
      const r = 0.85 + rng.next() * 0.1;
      const off = 0.35 + rng.next() * 0.15;
      return (x, y) => Math.hypot(x, y) <= r && Math.hypot(x - off, y + 0.15) > r * 0.85;
    },
  },
  {
    name: 'a plus sign',
    minSize: 5,
    inside: (rng) => {
      const s = 0.85 + rng.next() * 0.12;
      const w = s * (0.25 + rng.next() * 0.12);
      return (x, y) => Math.abs(x) <= s && Math.abs(y) <= s && (Math.abs(x) <= w || Math.abs(y) <= w);
    },
  },
];

/** A mirrored random field, smoothed into blobs. */
function inkblot(rng: Rng, rows: number, cols: number): boolean[] {
  let g = Array.from({ length: rows * cols }, () => rng.chance(0.5));
  for (let r = 0; r < rows; r++) for (let c = Math.ceil(cols / 2); c < cols; c++) g[r * cols + c] = g[r * cols + (cols - 1 - c)];
  for (let pass = 0; pass < 2; pass++) {
    g = g.map((on, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      let n = 0;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && cc >= 0 && rr < rows && cc < cols && g[rr * cols + cc]) n++;
        }
      return n >= 5 || (on && n >= 4);
    });
  }
  return g;
}

function procedural(rng: Rng, tier: Difficulty): Picture | null {
  const [rows, cols] = rng.pick(SIZES[tier]);
  const shapes = SHAPES.filter((s) => s.minSize <= Math.min(rows, cols));
  const useBlob = rng.chance(0.35);
  let cells: boolean[];
  let name: string;
  if (useBlob) {
    cells = inkblot(rng, rows, cols);
    name = 'an inkblot';
  } else {
    const shape = rng.pick(shapes);
    cells = rasterise(rows, cols, shape.inside(rng));
    name = shape.name;
  }
  const count = cells.filter(Boolean).length;
  if (count < (rows * cols) / 5 || count > (rows * cols) * 0.75) return null;
  return { rows, cols, cells, name, source: useBlob ? 'blob' : 'shape', id: `${useBlob ? 'blob' : name.replace(/^an? /, '').replace(/ /g, '-')}` };
}

/** Does this picture make a fair puzzle for the tier? */
function fits(p: Picture, tier: Difficulty): NonoLogicResult | null {
  const clues = picClues(p.cells, p.rows, p.cols);
  if (countNonoSolutions(p.rows, p.cols, clues) !== 1) return null;
  const logic = nonoLogicSolve(p.rows, p.cols, clues, tier === 4);
  return logic.solved ? logic : null;
}

interface NonoHidden {
  rows: number;
  cols: number;
  cells: boolean[];
  name: string;
  source: Picture['source'];
  [k: string]: unknown;
}

export const wingNonogram: GeneratorDef = {
  id: 'wing.nonogram',
  category: 'grids',
  // v2: "stitches" was spelt "stitchs". v3: "1 more cell" was "1 more cells". The deck of pictures is unchanged and keeps its own version.
  version: 3,
  family: 'Nonogram',
  description: 'Shade the grid from the row and column numbers to reveal a hidden picture — drawn pictures and generated shapes.',
  weight: 1,
  candidates: 2,
  deck: { pool: 'wing.nonogram', version: 1, size: (d) => ART_BY_TIER[d as Difficulty].length + PROC_SLOTS },
  generate({ rng, difficulty, deck }) {
    const art = ART_BY_TIER[difficulty];
    const index = deck ?? rng.int(0, art.length + PROC_SLOTS - 1);
    let pic: Picture | null = null;
    let logic: NonoLogicResult | null = null;
    if (index < art.length) {
      const a = art[index];
      // a mirror image is a different puzzle of the same picture (never for letters)
      const mirrored = a.mirror !== false && rng.chance(0.5);
      const drawn = mirrored ? a.rows.map((r) => [...r].reverse().join('')) : a.rows;
      pic = { rows: a.rows.length, cols: a.rows[0].length, cells: drawn.join('').split('').map((ch) => ch === '#'), name: a.name, source: 'art', id: a.id };
      logic = fits(pic, difficulty);
      if (!logic) reject(`picture ${a.id} does not make a fair puzzle at this tier`);
    } else {
      for (let t = 0; t < 30 && !logic; t++) {
        pic = procedural(rng, difficulty);
        logic = pic ? fits(pic, difficulty) : null;
      }
      if (!logic || !pic) reject('no fair procedural picture');
    }
    const { rows, cols, cells, name } = pic!;
    const clues = picClues(cells, rows, cols);
    const w = wording(rng);
    const theme = variant(w, ['pixels', 'mosaic', 'stitch'] as Theme[]);
    const T = THEMES[theme];
    const interaction: GridShadeInteraction = { type: 'grid-shade', rows, cols, rowClues: clues.rows, colClues: clues.cols, cellNoun: T.noun };
    const probes = logic!.steps.filter((s) => s.tech === 'probe');
    const top = probes.length ? 'probe' : 'line';
    const steps = narrateSteps(logic!.steps, {
      top,
      rank: { line: 0, probe: 1 },
      names: { line: 'line steps', probe: 'what-if checks' },
      isSingle: (t) => t === 'line',
      summarise: (run) => `Then line logic decides ${counted(placedCount(run), 'more cell')}.`,
      rest: (k) => `Working line by line the same way decides the remaining ${counted(k, 'cell')}.`,
      between: 'line logic',
    });
    const first = logic!.steps[0];
    const key = probes[0] ?? logic!.steps.find((s) => !s.fresh) ?? logic!.steps[Math.min(2, logic!.steps.length - 1)];
    const rules = [
      `The numbers beside each row and above each column give the runs of filled ${nounPlural(T.noun)} in that line, in order.`,
      `Runs are separated by at least one empty ${T.noun}; a 0 means the line is empty.`,
      'The finished grid shows a picture.',
    ];
    const answerVisual: PixelsVisual = { kind: 'pixels', rows, cols, cells, name };
    const filled = cells.filter(Boolean).length;
    const lineSteps = logic!.steps.filter((s) => s.tech === 'line').length;
    const crossSteps = logic!.steps.filter((s) => s.tech === 'line' && !s.fresh).length;
    // Reasoning shape: how much the clues give at once vs. what crossing lines must add, and whether a what-if is needed.
    const shape = `${probes.length ? `probe-${probes.length > 2 ? 'many' : 'few'}` : 'lines'}|${crossSteps <= lineSteps / 3 ? 'clue-led' : crossSteps <= (lineSteps * 2) / 3 ? 'mixed' : 'cross-led'}|${filled / (rows * cols) > 0.5 ? 'dense' : 'sparse'}`;
    return {
      title: variant(w, T.titles),
      prompt: variant(w, [
        `${T.reveal} so that every row and column matches its numbers.`,
        `Shade the grid from the numbers around it; a picture appears when every line fits.`,
        `Each number is a run of filled ${nounPlural(T.noun)}. Work out the whole ${rows}×${cols} grid.`,
      ]),
      display: { blocks: [{ type: 'list', title: 'Rules', items: rules }] },
      interaction,
      answer: { type: 'grid-shade', solution: cells.slice() },
      hints: [
        top === 'probe'
          ? 'When no single line can move, try one cell as filled and follow the lines it touches: if a line can no longer fit its numbers, that cell must be empty (and the other way round).'
          : difficulty <= 2
            ? 'Start with the biggest numbers: a run longer than half its line always covers the middle cells, wherever it sits.'
            : 'Go back and forth between rows and columns: each cell you fill or cross out lets the crossing line move further.',
        `A good first line: ${first.text.split(':')[0]}.`,
        // ("Crucial", not "Key": a key is one of the pictures, and its name must not show before solving)
        `Crucial step: ${key.text}`,
      ],
      explanation: {
        answer: `The picture is ${name}.`,
        answerVisual,
        rule: `${rules.slice(0, 2).join(' ')} ${top === 'probe' ? 'This grid needs line logic and a what-if check.' : 'This grid can be solved one line at a time.'}`,
        steps: ['Rows are numbered from the top and columns from the left: R2C3 is row 2, column 3.', ...steps],
        alternatives: [],
        skills: ['deduction', 'constraint satisfaction', 'visual attention'] as Skill[],
      },
      metrics: { rules: top === 'probe' ? 3 : 2, steps: logic!.steps.length },
      fingerprint: {
        structure: `nonogram|${rows}x${cols}|${pic!.source}|${shape}`,
        features: [`size:${rows}x${cols}`, `source:${pic!.source}`, `picture:${pic!.id}`, ...(probes.length ? ['tech:probe'] : [])],
        detail: `${clues.rows.map((c) => c.join('.')).join('/')}|${clues.cols.map((c) => c.join('.')).join('/')}`,
      },
      hidden: { rows, cols, cells, name, source: pic!.source } satisfies NonoHidden,
    };
  },
  verify(p: Puzzle) {
    const h = p.hidden as unknown as NonoHidden;
    if (p.interaction.type !== 'grid-shade' || p.answer.type !== 'grid-shade') return ['wrong interaction'];
    const it = p.interaction;
    const sols = nonoBruteForce(it.rowClues, it.colClues, 2);
    if (sols.length !== 1) return [`independent solver found ${sols.length} solutions`];
    if (sols[0].some((v, i) => v !== h.cells[i])) return ['independent solution differs'];
    if (p.answer.solution.some((v, i) => v !== h.cells[i])) return ['answer does not match the picture'];
    // the picture's name is the reward: never before solving
    const noun = h.name.replace(/^(a|an|the) /, '').toLowerCase();
    const before = [p.title, p.prompt, ...p.hints].join(' ').toLowerCase();
    if (new RegExp(`\\b${noun}\\b`).test(before)) return ['the picture is named before it is solved'];
    return [];
  },
};
