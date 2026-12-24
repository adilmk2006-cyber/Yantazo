/**
 * Independent checks for the spatial families. Each test reads the puzzle the
 * way a player sees it (instruction text, drawn cells, fold diagrams) and
 * solves it with code written here, sharing nothing with poly.ts, path.ts or
 * folding.ts.
 *
 * Screen convention everywhere: x grows to the right, y grows DOWN.
 */
import { describe, expect, it } from 'vitest';
import type { Puzzle, Visual } from '../../types';
import type { Pt } from './helpers';
import { correctChoice, listItems, samplePuzzles, shapeKey } from './helpers';

/* ------------------------------------------------------------------ */
/* Grid navigation (spatial.path)                                       */
/* ------------------------------------------------------------------ */

// Headings as screen vectors. North is up the screen, i.e. y decreasing.
const HEADING: Record<string, Pt> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const HEADING_BY_INDEX: Pt[] = [HEADING.north, HEADING.east, HEADING.south, HEADING.west];
const nameOf = (v: Pt) => Object.keys(HEADING).find((k) => HEADING[k][0] === v[0] && HEADING[k][1] === v[1])!;
// On a y-down screen a quarter turn to the right maps (dx, dy) to (-dy, dx): north (0,-1) → east (1,0).
const turnRight = ([dx, dy]: Pt): Pt => [-dy, dx];
const turnLeft = ([dx, dy]: Pt): Pt => [dy, -dx];

describe('spatial.path, re-walked from the instruction text', () => {
  it('turning right from north faces east, and backward steps keep the facing', () => {
    expect(nameOf(turnRight(HEADING.north))).toBe('east');
    expect(nameOf(turnRight(HEADING.east))).toBe('south');
    expect(nameOf(turnLeft(HEADING.north))).toBe('west');
  });

  it('every generated route ends on the answer square', () => {
    const puzzles = samplePuzzles('spatial.path');
    expect(puzzles.length).toBeGreaterThan(100);
    for (const p of puzzles) {
      if (p.interaction.type !== 'cell' || p.interaction.base.kind !== 'path-grid' || p.answer.type !== 'cell') throw new Error('unexpected shape');
      const grid = p.interaction.base;
      let [x, y] = grid.start;
      let heading = HEADING_BY_INDEX[grid.facing];
      const stated = p.prompt.match(/Start facing (north|east|south|west)\./);
      if (stated) expect(stated[1]).toBe(nameOf(heading));
      const blocked = new Set((grid.blocked ?? []).map(([bx, by]) => `${bx},${by}`));
      const visit = () => {
        expect(x >= 0 && y >= 0 && x < grid.cols && y < grid.rows, `${p.id} leaves the grid`).toBe(true);
        expect(blocked.has(`${x},${y}`), `${p.id} walks through a pillar`).toBe(false);
      };
      for (const line of listItems(p)) {
        let m: RegExpMatchArray | null;
        if (line === 'Turn right.') heading = turnRight(heading);
        else if (line === 'Turn left.') heading = turnLeft(heading);
        else if (line === 'Turn around.') heading = [-heading[0], -heading[1]];
        else if ((m = line.match(/^Move forward (\d+) squares?\.$/))) {
          for (let i = 0; i < Number(m[1]); i++) {
            x += heading[0];
            y += heading[1];
            visit();
          }
        } else if ((m = line.match(/^Step backward (\d+) squares? \(without turning\)\.$/))) {
          for (let i = 0; i < Number(m[1]); i++) {
            x -= heading[0];
            y -= heading[1];
            visit();
          }
        } else throw new Error(`unparsed instruction "${line}"`);
      }
      expect(p.answer.index, p.id).toBe(y * grid.cols + x);
      const square = `${String.fromCharCode(65 + x)}${y + 1}`;
      expect(p.explanation.answer).toBe(`Square ${square}, facing ${nameOf(heading)}.`);
    }
  });
});

/* ------------------------------------------------------------------ */
/* Rotation and reflection (spatial.rotation)                           */
/* ------------------------------------------------------------------ */

const maxOf = (cells: readonly Pt[], k: 0 | 1) => Math.max(...cells.map((c) => c[k]));
// Quarter turn clockwise on screen: the top row becomes the right-hand column.
const cw = (cells: readonly Pt[]): Pt[] => cells.map(([x, y]) => [maxOf(cells, 1) - y, x]);
const flipLR = (cells: readonly Pt[]): Pt[] => cells.map(([x, y]) => [maxOf(cells, 0) - x, y]);
const flipTB = (cells: readonly Pt[]): Pt[] => cells.map(([x, y]) => [x, maxOf(cells, 1) - y]);
const turns = (cells: readonly Pt[], k: number) => {
  let c = cells.slice() as Pt[];
  for (let i = 0; i < k; i++) c = cw(c);
  return c;
};

const MOVES: Record<string, (c: readonly Pt[]) => Pt[]> = {
  'rotate 90° clockwise': (c) => turns(c, 1),
  'rotate 180°': (c) => turns(c, 2),
  'rotate 90° anticlockwise': (c) => turns(c, 3),
  'flip left ↔ right': flipLR,
  'flip top ↔ bottom': flipTB,
};

const cellsOf = (v: Visual | null | undefined): Pt[] => {
  if (!v || v.kind !== 'cells') throw new Error('expected a cells visual');
  return v.layers[0].cells as Pt[];
};

describe('spatial.rotation, re-solved with independent geometry', () => {
  it('the move helpers mean what they say on a y-down screen', () => {
    // An L of three cells: a vertical bar with a foot to the right at the bottom.
    const L: Pt[] = [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ];
    // Clockwise: the bar lies down along the top, the old top end goes to the right, the foot hangs at the left.
    expect(shapeKey(MOVES['rotate 90° clockwise'](L))).toBe(shapeKey([[0, 0], [1, 0], [2, 0], [0, 1]]));
    expect(shapeKey(flipLR(L))).toBe(shapeKey([[1, 0], [1, 1], [1, 2], [0, 2]]));
    expect(shapeKey(flipTB(L))).toBe(shapeKey([[0, 0], [1, 0], [0, 1], [0, 2]]));
  });

  it('exactly one option is correct, and it is the marked answer', () => {
    const puzzles = samplePuzzles('spatial.rotation');
    expect(puzzles.length).toBeGreaterThan(100);
    for (const p of puzzles) {
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected shape');
      const block = p.display.blocks[0];
      let accepts: (cells: Pt[]) => boolean;
      if (block.type === 'sequence') {
        // analogy: A → B, so C → ?
        const [a, b, c] = block.items.slice(0, 3).map(cellsOf);
        expect(block.items[3]).toBeNull();
        const fitting = Object.entries(MOVES).filter(([, f]) => shapeKey(f(a)) === shapeKey(b));
        expect(fitting.length, `${p.id}: the first pair must determine one move`).toBe(1);
        const want = shapeKey(fitting[0][1](c));
        accepts = (cells) => shapeKey(cells) === want;
      } else {
        if (block.type !== 'visual') throw new Error('unexpected block');
        const base = cellsOf(block.visual);
        const composed = p.prompt.match(/first (.+?), then (.+?)\. Which option/);
        if (composed) {
          const want = shapeKey(MOVES[composed[2]](MOVES[composed[1]](base)));
          accepts = (cells) => shapeKey(cells) === want;
        } else if (/mirror is placed along the right-hand side/.test(p.prompt)) {
          const want = shapeKey(flipLR(base));
          accepts = (cells) => shapeKey(cells) === want;
        } else if (/same shape, only rotated/.test(p.prompt)) {
          const wants = new Set([0, 1, 2, 3].map((k) => shapeKey(turns(base, k))));
          accepts = (cells) => wants.has(shapeKey(cells));
        } else throw new Error(`unrecognised prompt: ${p.prompt}`);
      }
      const good = p.interaction.choices.filter((c) => accepts(cellsOf(c.visual)));
      expect(good.map((c) => c.id), p.id).toEqual([p.answer.correct]);
    }
  });
});

/* ------------------------------------------------------------------ */
/* Shape assembly (spatial.assembly)                                    */
/* ------------------------------------------------------------------ */

describe('spatial.assembly, re-solved with independent geometry', () => {
  it('exactly one piece fills the gap by turning only', () => {
    const puzzles = samplePuzzles('spatial.assembly');
    expect(puzzles.length).toBeGreaterThan(100);
    for (const p of puzzles) {
      expect(p.prompt).toMatch(/turned but not flipped|turn pieces but not flip/);
      const block = p.display.blocks[0];
      if (block.type !== 'visual' || block.visual.kind !== 'cells') throw new Error('unexpected board');
      const board = block.visual;
      const rest = board.layers.find((l) => l.style === 'solid')!.cells as Pt[];
      const gap = board.layers.find((l) => l.style === 'ghost')!.cells as Pt[];
      // the board is exactly the rectangle: filled part plus gap, no overlap
      const all = new Set([...rest, ...gap].map((c) => c.join(',')));
      expect(all.size).toBe(rest.length + gap.length);
      expect(all.size).toBe(board.w * board.h);
      const gapKey = shapeKey(gap);
      const fitsTurning = (cells: Pt[]) => [0, 1, 2, 3].some((k) => shapeKey(turns(cells, k)) === gapKey);
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected shape');
      const good = p.interaction.choices.filter((c) => fitsTurning(cellsOf(c.visual)));
      expect(good.map((c) => c.id), p.id).toEqual([p.answer.correct]);
    }
  });
});

/* ------------------------------------------------------------------ */
/* Paper folding (spatial.folding)                                      */
/* ------------------------------------------------------------------ */

type Line = [number, number, number, number];

/** Reflects a point across the line through (x1,y1)-(x2,y2). Exact for these axis/diagonal lines. */
function reflect([px, py]: Pt, [x1, y1, x2, y2]: Line): Pt {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
  const fx = x1 + t * dx;
  const fy = y1 + t * dy;
  return [2 * fx - px, 2 * fy - py];
}

/** Which side of the directed line a point is on (+1, -1, or 0 on the line). */
function side([px, py]: Pt, [x1, y1, x2, y2]: Line): number {
  return Math.sign((x2 - x1) * (py - y1) - (y2 - y1) * (px - x1));
}

const TEXT_DIRECTION: [RegExp, Pt][] = [
  [/^Fold the left half over onto the right half\.$/, [1, 0]],
  [/^Fold the right half over onto the left half\.$/, [-1, 0]],
  [/^Fold the top half down onto the bottom half\.$/, [0, 1]],
  [/^Fold the bottom half up onto the top half\.$/, [0, -1]],
  [/^Fold the bottom-left triangle up onto the top-right triangle \(along the diagonal\)\.$/, [1, -1]],
  [/^Fold the top-left triangle down onto the bottom-right triangle \(along the diagonal\)\.$/, [1, 1]],
];

describe('spatial.folding, unfolded geometrically from the diagrams', () => {
  it('reflection helper: across x = 2 and across the diagonal y = x', () => {
    expect(reflect([0.5, 1.5], [2, 0, 2, 4])).toEqual([3.5, 1.5]);
    expect(reflect([2.5, 0.5], [0, 0, 4, 4])).toEqual([0.5, 2.5]);
  });

  it('arrows match the fold text, and the unfolded holes match exactly one option', () => {
    const puzzles = samplePuzzles('spatial.folding');
    expect(puzzles.length).toBeGreaterThan(100);
    const modes = new Set<string>();
    for (const p of puzzles) {
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected shape');
      const holeKeys = (v: { holes: { x: number; y: number }[] }) => v.holes.map((h) => `${h.x},${h.y}`).sort().join(' ');
      const unfoldAcross = (holes: Set<string>, lines: Line[]) => {
        for (const line of [...lines].reverse()) {
          const next = new Set(holes);
          for (const key of holes) {
            const [x, y] = key.split(',').map(Number);
            next.add(reflect([x, y], line).join(','));
          }
          holes = next;
        }
        return [...holes].sort().join(' ');
      };
      if (/Which folding and punch made it\?/.test(p.prompt)) {
        // reverse: rebuild each option's fold lines from its words by halving the paper, unfold its punch, compare
        modes.add('reverse');
        const sheet = p.display.blocks[0];
        if (sheet.type !== 'visual' || sheet.visual.kind !== 'paper') throw new Error('sheet missing');
        const n = sheet.visual.n;
        const target = holeKeys(sheet.visual);
        const good = p.interaction.choices.filter((c) => {
          const [foldPart, punchPart] = c.text!.replace(/\.$/, '').split('; punch at ');
          let [x0, y0, w, h] = [0, 0, n, n];
          const lines: Line[] = [];
          for (const step of foldPart.replace(/^Fold the /, '').split(', then the ')) {
            if (step === 'left half over the right') (lines.push([x0 + w / 2, y0, x0 + w / 2, y0 + h]), (x0 += w / 2), (w /= 2));
            else if (step === 'right half over the left') (lines.push([x0 + w / 2, y0, x0 + w / 2, y0 + h]), (w /= 2));
            else if (step === 'top half down') (lines.push([x0, y0 + h / 2, x0 + w, y0 + h / 2]), (y0 += h / 2), (h /= 2));
            else if (step === 'bottom half up') (lines.push([x0, y0 + h / 2, x0 + w, y0 + h / 2]), (h /= 2));
            else if (step === 'bottom-left triangle up over the top-right') lines.push([x0, y0, x0 + w, y0 + h]);
            else if (step === 'top-left triangle down over the bottom-right') lines.push([x0 + w, y0, x0, y0 + h]);
            else throw new Error(`unparsed fold "${step}"`);
          }
          const punches = punchPart.split(' and ').map((name) => `${name.charCodeAt(0) - 65 + 0.5},${Number(name.slice(1)) - 1 + 0.5}`);
          expect(new Set(punches).size, `${p.id}: two punches in one place`).toBe(punches.length);
          return unfoldAcross(new Set(punches), lines) === target;
        });
        expect(good.map((c) => c.id), p.id).toEqual([p.answer.correct]);
        continue;
      }
      const gallery = p.display.blocks[0];
      if (gallery.type !== 'gallery') throw new Error('unexpected display');
      const visuals = gallery.items.map((i) => i.visual);
      const steps = visuals.slice(0, -1);
      const punched = visuals[visuals.length - 1];
      const texts = listItems(p).slice(0, -1);
      expect(texts.length).toBe(steps.length);
      const lines: Line[] = [];
      steps.forEach((v, i) => {
        if (v.kind !== 'paper' || !v.foldLine || !v.arrow) throw new Error('fold diagram missing parts');
        const dir = TEXT_DIRECTION.find(([re]) => re.test(texts[i]));
        expect(dir, `unparsed fold text "${texts[i]}"`).toBeDefined();
        const [ax1, ay1, ax2, ay2] = v.arrow;
        // the arrow points the way the text says the paper moves …
        expect([Math.sign(ax2 - ax1), Math.sign(ay2 - ay1)]).toEqual(dir![1]);
        // … and crosses the fold line, from the moving part to the part that stays
        const line = v.foldLine as Line;
        expect(side([ax1, ay1], line) * side([ax2, ay2], line)).toBe(-1);
        lines.push(line);
      });
      if (punched.kind !== 'paper') throw new Error('punch diagram missing');
      // holes are punched away from every fold line
      for (const h of punched.holes) for (const l of lines) expect(side([h.x, h.y], l)).not.toBe(0);
      const start = new Set(punched.holes.map((h) => `${h.x},${h.y}`));
      if (/only the last fold|the last fold — and only that one|open just the last fold/.test(p.prompt)) {
        // partial: only the last fold is opened
        modes.add('partial');
        const want = unfoldAcross(start, lines.slice(-1));
        const good = p.interaction.choices.filter((c) => c.visual?.kind === 'paper' && c.visual.ghost && holeKeys(c.visual) === want);
        expect(good.map((c) => c.id), p.id).toEqual([p.answer.correct]);
        continue;
      }
      modes.add(punched.holes.some((h) => (h as { shape?: string }).shape === 'square') ? 'cut' : 'punch');
      // unfold in reverse: every hole gains a mirror partner across each fold line
      const want = unfoldAcross(start, lines);
      const good = p.interaction.choices.filter((c) => c.visual?.kind === 'paper' && holeKeys(c.visual) === want);
      expect(good.map((c) => c.id), p.id).toEqual([p.answer.correct]);
    }
    expect([...modes].sort()).toEqual(['cut', 'partial', 'punch', 'reverse']);
  });
});

/* ------------------------------------------------------------------ */
/* Shared sanity: the answer visual is the correct option's visual       */
/* ------------------------------------------------------------------ */

describe('answer visuals agree with the marked option', () => {
  it.each(['spatial.rotation', 'spatial.folding'])('%s', (id) => {
    for (const p of samplePuzzles(id, 15, 'av')) {
      const c = correctChoice(p as Puzzle);
      if (c.visual) expect(JSON.stringify(p.explanation.answerVisual)).toBe(JSON.stringify(c.visual)); // reverse folding questions have text options
    }
  });
});
