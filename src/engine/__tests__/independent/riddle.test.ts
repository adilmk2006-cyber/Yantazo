/**
 * Independent checks for riddle.squares and riddle.matchsticks.
 *
 * squares: rectangles are counted from the lines actually drawn (the union of
 * every cell outline), the way a player counts them — not from the cell list.
 *
 * matchsticks: a seven-segment table written out here (and compared with the
 * engine's) represents every equation as a set of stick positions. A single
 * move removes one stick and adds one elsewhere, with the "=" untouched.
 */
import { describe, expect, it } from 'vitest';
import { DIGIT_SEGMENTS } from '../../generators/riddle/matchsticks';
import { samplePuzzles } from './helpers';

/* ------------------------------------------------------------------ */
/* Counting rectangles from drawn lines                                 */
/* ------------------------------------------------------------------ */

function countDrawn(cells: [number, number][], W: number, H: number, squaresOnly: boolean): number {
  const drawn = new Set<string>();
  for (const [x, y] of cells) {
    drawn.add(`h${x},${y}`); // top edge of the cell
    drawn.add(`h${x},${y + 1}`); // bottom
    drawn.add(`v${x},${y}`); // left
    drawn.add(`v${x + 1},${y}`); // right
  }
  let n = 0;
  for (let x1 = 0; x1 <= W; x1++)
    for (let x2 = x1 + 1; x2 <= W; x2++)
      for (let y1 = 0; y1 <= H; y1++)
        for (let y2 = y1 + 1; y2 <= H; y2++) {
          if (squaresOnly && x2 - x1 !== y2 - y1) continue;
          let closed = true;
          for (let x = x1; x < x2 && closed; x++) closed = drawn.has(`h${x},${y1}`) && drawn.has(`h${x},${y2}`);
          for (let y = y1; y < y2 && closed; y++) closed = drawn.has(`v${x1},${y}`) && drawn.has(`v${x2},${y}`);
          if (closed) n++;
        }
  return n;
}

describe('riddle.squares, counted from the drawn figure', () => {
  it('counter sanity: a 3×3 grid has 14 squares and 36 rectangles', () => {
    const grid: [number, number][] = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) grid.push([x, y]);
    expect(countDrawn(grid, 3, 3, true)).toBe(14);
    expect(countDrawn(grid, 3, 3, false)).toBe(36);
  });

  it('every answer equals the count of closed rectangles in the drawing', () => {
    const puzzles = samplePuzzles('riddle.squares', 60);
    expect(puzzles.length).toBeGreaterThan(150);
    const wrong: string[] = [];
    for (const p of puzzles) {
      const b = p.display.blocks[0];
      if (b.type !== 'visual' || b.visual.kind !== 'cells' || p.answer.type !== 'number') throw new Error('unexpected shape');
      const squaresOnly = !/rectangle/.test(p.prompt); // both wordings name rectangles whenever rectangles are counted
      const drawnCount = countDrawn(b.visual.layers[0].cells, b.visual.w, b.visual.h, squaresOnly);
      if (drawnCount !== p.answer.value) wrong.push(`${p.id}: answer ${p.answer.value}, drawing shows ${drawnCount}`);
    }
    expect(wrong).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* Matchsticks                                                          */
/* ------------------------------------------------------------------ */

// Seven segments: a top, b upper right, c lower right, d bottom, e lower left, f upper left, g middle.
const SEVEN: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};
const OPERATOR: Record<string, string> = { '+': 'hv', '-': 'h' };
const sorted = (s: string) => s.split('').sort().join('');
const charOf = new Map<string, string>([...Object.entries(SEVEN), ...Object.entries(OPERATOR)].map(([ch, segs]) => [sorted(segs), ch]));

/** Stick positions of an equation, e.g. "3:a" for the top stick of the 4th character. */
function sticks(eq: string): Set<string> {
  const out = new Set<string>();
  eq.split('').forEach((ch, i) => {
    const segs = SEVEN[ch] ?? OPERATOR[ch] ?? (ch === '=' ? 'xy' : '');
    for (const s of segs) out.add(`${i}:${s}`);
  });
  return out;
}

function evaluateText(text: string): boolean {
  const m = text.replace(/\s+/g, '').replace('−', '-').match(/^(\d+)([+-])(\d+)=(\d+)$/);
  if (!m) return false;
  if ([m[1], m[3], m[4]].some((n) => n.length > 1 && n.startsWith('0'))) return false;
  const left = m[2] === '+' ? Number(m[1]) + Number(m[3]) : Number(m[1]) - Number(m[3]);
  return left === Number(m[4]);
}

/** Every equation (as text) reachable by moving exactly one stick. */
function oneMoveResults(eq: string): Set<string> {
  const have = sticks(eq);
  const out = new Set<string>();
  const slots = eq.split('').map((ch, i) => ({ ch, i })).filter(({ ch }) => ch !== '=');
  for (const from of have) {
    const [fi] = from.split(':');
    if (eq[Number(fi)] === '=') continue;
    for (const { ch, i } of slots) {
      const pool = ch === '+' || ch === '-' ? 'hv' : 'abcdefg';
      for (const s of pool) {
        const to = `${i}:${s}`;
        if (have.has(to) || to === from) continue;
        const next = new Set(have);
        next.delete(from);
        next.add(to);
        // read the characters back
        let text = '';
        let ok = true;
        eq.split('').forEach((orig, k) => {
          if (orig === '=') {
            text += '=';
            return;
          }
          const segs = [...next].filter((st) => st.startsWith(`${k}:`)).map((st) => st.split(':')[1]).join('');
          const c = charOf.get(sorted(segs));
          const isOp = orig === '+' || orig === '-';
          if (!c || (c === '+' || c === '-') !== isOp) ok = false;
          else text += c;
        });
        if (ok) out.add(text);
      }
    }
  }
  return out;
}

describe('riddle.matchsticks, re-solved with an independent stick model', () => {
  it('the seven-segment table matches the engine (and so the renderer)', () => {
    for (const ch of Object.keys(SEVEN)) expect(sorted(DIGIT_SEGMENTS[ch])).toBe(sorted(SEVEN[ch]));
    expect(sorted(DIGIT_SEGMENTS['+'])).toBe('hv');
    expect(DIGIT_SEGMENTS['-']).toBe('h');
  });

  it('hand-checked fixture: 2-8=70 is fixed only by 2+8=10', () => {
    // Working: 2−8=70 is false (−6). Taking the top stick (a) off the 7 leaves a 1, and
    // laying it vertically across the minus makes a plus: 2+8=10, which is true.
    // No other single move gives a true equation.
    const fixes = [...oneMoveResults('2-8=70')].filter(evaluateText);
    expect(fixes).toEqual(['2+8=10']);
  });

  it('exactly one option is true and one move away; the move is the only fix', () => {
    const puzzles = samplePuzzles('riddle.matchsticks', 60);
    expect(puzzles.length).toBeGreaterThan(150);
    for (const p of puzzles) {
      const shown = p.display.blocks[0];
      if (shown.type !== 'visual' || shown.visual.kind !== 'matchsticks') throw new Error('unexpected display');
      const eq = shown.visual.text;
      expect(evaluateText(eq), `${p.id} shows a true equation`).toBe(false);
      const reachable = oneMoveResults(eq);
      const fixes = [...reachable].filter(evaluateText);
      expect(fixes.length, `${p.id}: ${eq} has fixes ${fixes.join(', ')}`).toBe(1);
      if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') throw new Error('unexpected shape');
      const good = p.interaction.choices.filter((c) => {
        if (c.visual?.kind !== 'matchsticks') return false;
        // the printed caption must describe the drawn equation
        expect(c.text!.replace(/\s/g, '').replace('−', '-')).toBe(c.visual.text);
        return evaluateText(c.visual.text) && reachable.has(c.visual.text);
      });
      expect(good.map((c) => c.id), p.id).toEqual([p.answer.correct]);
      // Wrong options that are true equations must really be out of reach in one move.
      for (const c of p.interaction.choices) {
        if (c.id === p.answer.correct || c.visual?.kind !== 'matchsticks') continue;
        if (evaluateText(c.visual.text)) expect(reachable.has(c.visual.text)).toBe(false);
      }
    }
  });
});
