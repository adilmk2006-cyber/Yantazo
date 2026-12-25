/**
 * "Show me" for shapes made of squares: turning and flipping (`spatial.rotation`)
 * and turning a piece into a gap (`spatial.assembly`). One square is dotted so
 * the eye can follow it.
 */
import type { Puzzle, Visual } from '../../engine/types';
import type { Show, ShowFrame } from './types';

type Cell = [number, number];
type Pt = [number, number];

/** One movement of a flat shape: a turn (degrees clockwise) or a flip. */
type Move = { turn: number } | { flip: 'x' | 'y' };
const MOVES: Record<string, { move: Move; text: string }> = {
  r1: { move: { turn: 90 }, text: 'Turn the shape a quarter turn clockwise' },
  r2: { move: { turn: 180 }, text: 'Turn the shape half a turn' },
  r3: { move: { turn: -90 }, text: 'Turn the shape a quarter turn anticlockwise' },
  r90: { move: { turn: 90 }, text: 'Turn it a quarter turn clockwise' },
  r180: { move: { turn: 180 }, text: 'Turn it half a turn' },
  r270: { move: { turn: -90 }, text: 'Turn it a quarter turn anticlockwise' },
  mh: { move: { flip: 'x' }, text: 'Flip it over, left to right' },
  mv: { move: { flip: 'y' }, text: 'Flip it over, top to bottom' },
};

const size = (cells: readonly Cell[]) => ({
  x0: Math.min(...cells.map((c) => c[0])),
  y0: Math.min(...cells.map((c) => c[1])),
  w: Math.max(...cells.map((c) => c[0])) - Math.min(...cells.map((c) => c[0])) + 1,
  h: Math.max(...cells.map((c) => c[1])) - Math.min(...cells.map((c) => c[1])) + 1,
});

/** The square to follow: one at an end of the shape. */
function marker(cells: readonly Cell[]): number {
  const has = new Set(cells.map((c) => c.join()));
  const touching = cells.map(([x, y]) => [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`].filter((k) => has.has(k)).length);
  return touching.indexOf(Math.min(...touching));
}

/** Where a point (measured from the middle of the shape) is after `done` of the moves; 1.5 is halfway through the second. */
function moved(q: Pt, moves: readonly Move[], done: number): Pt {
  let [x, y] = q;
  moves.forEach((m, i) => {
    const f = Math.max(0, Math.min(1, done - i));
    if (!f) return;
    if ('turn' in m) {
      const a = (m.turn * f * Math.PI) / 180;
      [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    } else {
      // seen turning over: one half comes forward, the other goes back
      const a = f * Math.PI;
      if (m.flip === 'x') [x, y] = [x * Math.cos(a), y - 0.28 * x * Math.sin(a)];
      else [x, y] = [x + 0.28 * y * Math.sin(a), y * Math.cos(a)];
    }
  });
  return [x, y];
}

/** The squares of a shape as polygons, placed around (cx, cy). */
function Squares({
  cells,
  at,
  u,
  moves = [],
  done = 0,
  className,
  live,
  dot = true,
}: {
  cells: readonly Cell[];
  at: Pt;
  u: number;
  moves?: readonly Move[];
  done?: number;
  className: string;
  live?: boolean;
  dot?: boolean;
}) {
  const b = size(cells);
  const mark = marker(cells);
  const spot = (x: number, y: number) => {
    const [a, c] = moved([x - b.x0 - b.w / 2, y - b.y0 - b.h / 2], moves, done);
    return [+(at[0] + a * u).toFixed(2), +(at[1] + c * u).toFixed(2)];
  };
  const g = 0.05;
  return (
    <g data-live={live || undefined}>
      {cells.map(([x, y], i) => (
        <polygon key={i} className={`cell ${className}`} points={[spot(x + g, y + g), spot(x + 1 - g, y + g), spot(x + 1 - g, y + 1 - g), spot(x + g, y + 1 - g)].map((p) => p.join()).join(' ')} />
      ))}
      {dot && <circle cx={spot(cells[mark][0] + 0.5, cells[mark][1] + 0.5)[0]} cy={spot(cells[mark][0] + 0.5, cells[mark][1] + 0.5)[1]} r={u * 0.2} className="sm-dot" />}
    </g>
  );
}

const cellsOf = (v: Visual | null | undefined): Cell[] | null => (v?.kind === 'cells' ? (v.layers[0].cells as Cell[]) : null);
function correctOption(p: Puzzle) {
  if (p.interaction.type !== 'choice' || p.answer.type !== 'choice') return null;
  const id = p.answer.correct;
  return p.interaction.choices.find((c) => c.id === id) ?? null;
}

export function rotationShow(p: Puzzle): Show | null {
  const h = p.hidden as unknown as { mode: 'rotate' | 'mirror' | 'compose' | 'analogy'; base: Cell[]; ops: string[] };
  const option = correctOption(p);
  if (!option) return null;
  const that = `That is option ${option.label}.`;
  const block = p.display.blocks[0];
  const third = block.type === 'sequence' ? cellsOf(block.items[2]) : null;
  const moves = h.ops.map((id) => MOVES[id].move);
  const text = h.ops.map((id) => MOVES[id].text);
  const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
  const last = p.explanation.steps.length - 1;
  const rows: { cells: Cell[]; left: string; right: string }[] = [];
  let frames: ShowFrame[];

  if (h.mode === 'analogy') {
    if (!third) return null;
    rows.push({ cells: h.base, left: 'Shape 1', right: 'Shape 2' }, { cells: third, left: 'Shape 3', right: 'Answer' });
    frames = [
      { caption: 'Copies of shapes 1 and 3. Follow the dotted square in each.', step: 0, state: [0, 0] },
      { caption: `Shape 1 becomes shape 2. ${text[0]}.`, step: 0, state: [1, 0] },
      { caption: `Do the same to shape 3: ${lower(text[0])}. ${that}`, step: last, state: [1, 1] },
    ];
  } else if (h.mode === 'mirror') {
    rows.push({ cells: h.base, left: 'Original', right: 'Reflection' });
    frames = [
      { caption: 'The shape beside the mirror. Follow the dotted square.', step: 0, state: [0] },
      { caption: 'Swing a copy across the mirror line. Every square keeps its height and its distance from the mirror.', step: 0, state: [1] },
      { caption: `The reflection has left and right swapped, and nothing has moved up or down. ${that}`, step: last, state: [1] },
    ];
  } else {
    rows.push({ cells: h.base, left: 'Original', right: 'Result' });
    frames = [
      { caption: 'The original shape and a copy of it. Follow the dotted square.', step: 0, state: [0] },
      ...text.map((x, i) => ({
        caption: `${text.length > 1 ? (i ? 'Second move: ' : 'First move: ') + lower(x) : x}.${i === text.length - 1 ? ` ${that}` : ''}`,
        step: Math.min(i, last),
        state: [i + 1],
      })),
    ];
  }

  const u = rows.length > 1 ? 17 : 24;
  const W = 284;
  const rowH = rows.length > 1 ? 104 : 150;
  return {
    frames,
    draw: ({ state }) => (
      <svg viewBox={`0 0 ${W} ${rowH * rows.length}`} className="sm-svg">
        {rows.map((r, k) => {
          const cy = rowH * k + (rowH - 14) / 2 + 2;
          const b = size(r.cells);
          const mirrorX = W / 2;
          return (
            <g key={k}>
              {h.mode === 'mirror' ? (
                <>
                  {/* the shape stands right beside the mirror; the copy turns about the mirror line itself */}
                  <Squares cells={r.cells} at={[mirrorX - 8 - (b.w * u) / 2, cy]} u={u} className="cell-solid" />
                  <line x1={mirrorX} y1={6} x2={mirrorX} y2={rowH - 16} className="sm-mirror" />
                  <Swing cells={r.cells} from={[mirrorX - 8 - (b.w * u) / 2, cy]} axis={mirrorX} u={u} f={state[k]} />
                </>
              ) : (
                <>
                  <Squares cells={r.cells} at={[W / 4, cy]} u={u} className="cell-solid" />
                  <path d={`M${W / 2 - 9},${cy} h16 m-6,-5 l6,5 l-6,5`} className="sm-arrow" />
                  <Squares cells={r.cells} at={[(3 * W) / 4, cy]} u={u} moves={moves} done={state[k]} className="cell-solid" live />
                </>
              )}
              <text x={W / 4} y={rowH * (k + 1) - 3} textAnchor="middle" className="sm-label">
                {r.left}
              </text>
              <text x={(3 * W) / 4} y={rowH * (k + 1) - 3} textAnchor="middle" className="sm-label">
                {r.right}
              </text>
            </g>
          );
        })}
      </svg>
    ),
  };
}

/** A copy of the shape swinging across a vertical mirror line, like turning a page. */
function Swing({ cells, from, axis, u, f }: { cells: readonly Cell[]; from: Pt; axis: number; u: number; f: number }) {
  const b = size(cells);
  const mark = marker(cells);
  const a = f * Math.PI;
  const spot = (x: number, y: number) => {
    const px = from[0] + (x - b.x0 - b.w / 2) * u;
    const py = from[1] + (y - b.y0 - b.h / 2) * u;
    const d = axis - px;
    return [+(axis - d * Math.cos(a)).toFixed(2), +(py - 0.25 * d * Math.sin(a)).toFixed(2)];
  };
  const g = 0.05;
  return (
    <g data-live>
      {cells.map(([x, y], i) => (
        <polygon key={i} className="cell cell-solid" points={[spot(x + g, y + g), spot(x + 1 - g, y + g), spot(x + 1 - g, y + 1 - g), spot(x + g, y + 1 - g)].map((p) => p.join()).join(' ')} />
      ))}
      <circle cx={spot(cells[mark][0] + 0.5, 0)[0]} cy={spot(cells[mark][0] + 0.5, cells[mark][1] + 0.5)[1]} r={u * 0.2} className="sm-dot" />
    </g>
  );
}

const quarterTurn = (cells: readonly Cell[]): Cell[] => cells.map(([x, y]) => [-y, x]);
const sameShape = (a: readonly Cell[], b: readonly Cell[]) => {
  const key = (c: readonly Cell[]) => {
    const s = size(c);
    return c
      .map(([x, y]) => `${x - s.x0},${y - s.y0}`)
      .sort()
      .join(';');
  };
  return key(a) === key(b);
};

export function assemblyShow(p: Puzzle): Show | null {
  const option = correctOption(p);
  const piece = cellsOf(option?.visual);
  const block = p.display.blocks[0];
  if (!option || !piece || block.type !== 'visual' || block.visual.kind !== 'cells') return null;
  const board = block.visual;
  const rest = board.layers[0].cells as Cell[];
  const hole = board.layers[1].cells as Cell[];
  let turns = 0;
  for (let c = piece; turns < 4 && !sameShape(c, hole); turns++) c = quarterTurn(c);
  if (turns === 4) return null;
  const angle = [0, 90, 180, -90][turns];
  const how = ['', 'a quarter turn clockwise', 'half a turn', 'a quarter turn anticlockwise'][turns];
  const n = hole.length;
  const frames: ShowFrame[] = [
    { caption: `The gap and the piece from option ${option.label}. Both have ${n} squares. Follow the dotted square.`, step: 0, state: [0, 0] },
    ...(turns ? [{ caption: `Turn the piece ${how}. It now has the same outline as the gap.`, step: 1, state: [angle, 0] }] : []),
    { caption: `Slide it in. It covers every square of the gap and nothing else, so option ${option.label} is the piece.`, step: 1, state: [angle, 1] },
  ];
  const u = 24;
  const x0 = 10;
  const H = Math.max(board.h, 4) * u + 20;
  const y0 = (H - board.h * u) / 2;
  const start: Pt = [x0 + board.w * u + 22 + 2.1 * u, H / 2];
  const b = size(hole);
  const end: Pt = [x0 + (b.x0 + b.w / 2) * u, y0 + (b.y0 + b.h / 2) * u];
  const W = start[0] + 2.2 * u;
  const fixed = (c: Cell, cls: string, i: number) => <rect key={`${cls}${i}`} x={x0 + c[0] * u + 1} y={y0 + c[1] * u + 1} width={u - 2} height={u - 2} rx="2.5" className={`cell ${cls}`} />;
  return {
    frames,
    draw: ({ state: [a, slide] }) => (
      <svg viewBox={`0 0 ${W} ${H}`} className="sm-svg">
        {rest.map((c, i) => fixed(c, 'cell-solid', i))}
        {hole.map((c, i) => fixed(c, 'cell-ghost', i))}
        <Squares cells={piece} at={[start[0] + (end[0] - start[0]) * slide, start[1] + (end[1] - start[1]) * slide]} u={u} moves={[{ turn: a }]} done={1} className="cell-accent" live />
      </svg>
    ),
  };
}
