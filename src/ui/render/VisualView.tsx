/** Renders every Visual kind as accessible inline SVG (no external images). */
import { useId } from 'react';
import { hit } from '../shortcuts';
import type { CubeSymbol, Figure, Visual } from '../../engine/types';
import { describeLetterCube, describeLetterNet } from '../../engine/spatial/cubeplus';
import { DIGIT_SEGMENTS } from '../../engine/generators/riddle/matchsticks';
import { GlyphShape, ShadeDefs, cubeSymbolShape, shapePath } from './shapes';
import { describeGlyph } from '../../engine/visual/shapes';
import { CipherView } from './CipherView';
import { BridgesView, GraphView } from './Graph';
import { MagicShapeView } from './MagicShape';
import { PersonsView } from './Persons';
import { SumView } from './SumView';
import { IconArrayView } from './IconArray';
import { ClockFace } from './ClockFace';
import { BallotsView } from './BallotsView';
import { BidsView } from './BidsView';
import { LoopView } from './LoopView';
import { MarkedView } from './MarkedView';
import { LinksView } from './LinksView';
import { CodeBoardView } from './CodeBoardView';
import { HeapsView } from './HeapsView';
import { RankingsView } from './RankingsView';
import { RoadsView } from './RoadsView';
import { PayoffTable } from './PayoffTable';
import { GameTree } from './GameTree';
import { ScaleView } from './ScaleView';
import { GearsView } from './GearsView';
import { BoardView } from './BoardView';
import { IllusionView } from './IllusionView';
import { VennView } from './VennView';
import { DuelView } from './DuelView';
import { HatsView } from './HatsView';
import { StackView } from './StackView';
import { ObsSceneView } from './ObsSceneView';
import { LatticeView } from './LatticeView';
import { CalendarMonth } from './CalendarMonth';
import { NumGridView } from './NumGrid';
import { PixelsView } from './Pixels';
import { MinefieldView } from './Minefield';
import { LightsView } from './Lights';
import { PipesView } from './Pipes';
import { ChanceView } from './Chance';

export type VisualSize = 'xs' | 'sm' | 'md' | 'lg';

function useSvgId() {
  return useId().replace(/[^a-zA-Z0-9_-]/g, '');
}

export function describeFigure(f: Figure): string {
  const lines = f.lines?.length
    ? `${f.lines.length} straight line${f.lines.length === 1 ? '' : 's'}: ${f.lines.map((l) => `from (${Math.round(l.x1)}, ${Math.round(l.y1)}) to (${Math.round(l.x2)}, ${Math.round(l.y2)})`).join(', ')}`
    : '';
  if (!f.glyphs.length) return lines || 'empty panel';
  const glyphs = f.glyphs.map((g) => describeGlyph(g, { orientation: true })).join(', ');
  return lines ? `${glyphs}; ${lines}` : glyphs;
}

export function FigureView({ figure, size = 'md', onGlyph, selected, label }: { figure: Figure; size?: VisualSize; onGlyph?: (i: number) => void; selected?: number[]; label?: string }) {
  const id = useSvgId();
  return (
    <svg viewBox="0 0 100 100" className={`viz viz-${size}`} role={onGlyph ? 'group' : 'img'} aria-label={label ?? describeFigure(figure)}>
      <ShadeDefs id={id} />
      <rect x="1" y="1" width="98" height="98" rx="8" className="viz-bg" />
      {figure.frame === 'grid3' && <GridLines n={3} />}
      {figure.frame === 'grid4' && <GridLines n={4} />}
      {figure.frame === 'ring8' && (
        <g className="viz-faint">
          <circle cx="50" cy="50" r="38" fill="none" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return <circle key={i} cx={50 + 38 * Math.sin(a)} cy={50 - 38 * Math.cos(a)} r="1.6" />;
          })}
        </g>
      )}
      {figure.lines?.map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} className={l.dashed ? 'viz-line-dashed' : 'viz-line'} />
      ))}
      {figure.glyphs.map((g, i) => (
        <GlyphShape
          key={i}
          g={g}
          defsId={id}
          onClick={onGlyph ? () => onGlyph(i) : undefined}
          selected={selected?.includes(i)}
          label={onGlyph ? `${describeGlyph(g, { orientation: true })} at ${Math.round(g.x)}, ${Math.round(g.y)}` : undefined}
        />
      ))}
    </svg>
  );
}

function GridLines({ n }: { n: number }) {
  const lines = [];
  for (let i = 1; i < n; i++) {
    const p = (i * 100) / n;
    lines.push(<line key={`v${i}`} x1={p} y1="4" x2={p} y2="96" />, <line key={`h${i}`} x1="4" y1={p} x2="96" y2={p} />);
  }
  return <g className="viz-faint">{lines}</g>;
}

function CellsView({ v, size }: { v: Extract<Visual, { kind: 'cells' }>; size: VisualSize }) {
  const s = 20;
  const pad = 4;
  const side = v.frame ? Math.max(v.frame, v.w, v.h) : 0;
  const W = (side || v.w) * s + pad * 2;
  const H = (side || v.h) * s + pad * 2;
  const ox = side ? ((side - v.w) * s) / 2 : 0;
  const oy = side ? ((side - v.h) * s) / 2 : 0;
  const label = v.layers.map((l) => `${l.cells.length} ${l.style} squares`).join(', ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`viz viz-${size} viz-cells`} role="img" aria-label={`Grid shape: ${label}`}>
      {v.layers.map((layer, li) =>
        layer.cells.map(([x, y], i) =>
          // Outline cells share their edges, so the figure reads as one ruled grid
          // (needed when counting rectangles that span several cells).
          layer.style === 'outline' ? (
            <rect key={`${li}-${i}`} x={pad + ox + x * s} y={pad + oy + y * s} width={s} height={s} className="cell cell-outline" />
          ) : (
            <rect key={`${li}-${i}`} x={pad + ox + x * s + 1} y={pad + oy + y * s + 1} width={s - 2} height={s - 2} rx="2.5" className={`cell cell-${layer.style}`} />
          ),
        ),
      )}
      {v.marks?.map((m, i) => (
        <text key={i} x={pad + ox + m.x * s + s / 2} y={pad + oy + m.y * s + s / 2 + 4} textAnchor="middle" className="cell-mark">
          {m.text}
        </text>
      ))}
    </svg>
  );
}

/** "Paper with 2 holes (B1, C3) and 2 squares cut out (A1, D4), with a fold line": positions by column letter and row number. */
export function describePaper(v: Extract<Visual, { kind: 'paper' }>): string {
  const at = (h: { x: number; y: number }) => `${String.fromCharCode(65 + Math.floor(h.x))}${Math.floor(h.y) + 1}`;
  const round = v.holes.filter((h) => h.shape !== 'square');
  const cut = v.holes.filter((h) => h.shape === 'square');
  const parts = [
    round.length ? `${round.length} hole${round.length > 1 ? 's' : ''} (${round.map(at).join(', ')})` : '',
    cut.length ? `${cut.length} square${cut.length > 1 ? 's' : ''} cut out (${cut.map(at).join(', ')})` : '',
  ].filter(Boolean);
  return `Paper${parts.length ? ` with ${parts.join(' and ')}` : ''}${v.foldLine ? ', with a fold line' : ''}`;
}

function PaperView({ v, size }: { v: Extract<Visual, { kind: 'paper' }>; size: VisualSize }) {
  const u = 22;
  const pad = 8;
  const S = v.n * u + pad * 2;
  const P = (x: number) => pad + x * u;
  const markerId = `arrow-${useSvgId()}`;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className={`viz viz-${size}`} role="img" aria-label={describePaper(v)}>
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0L10,5L0,10Z" className="paper-arrowhead" />
        </marker>
      </defs>
      {v.ghost && <rect x={P(0)} y={P(0)} width={v.n * u} height={v.n * u} className="paper-ghost" />}
      <polygon points={v.region.map(([x, y]) => `${P(x)},${P(y)}`).join(' ')} className="paper" />
      {v.foldLine && <line x1={P(v.foldLine[0])} y1={P(v.foldLine[1])} x2={P(v.foldLine[2])} y2={P(v.foldLine[3])} className="paper-fold" />}
      {v.arrow && <line x1={P(v.arrow[0])} y1={P(v.arrow[1])} x2={P(v.arrow[2])} y2={P(v.arrow[3])} className="paper-arrow" markerEnd={`url(#${markerId})`} />}
      {v.holes.map((h, i) =>
        h.shape === 'square' ? (
          <rect key={i} x={P(h.x - 0.5)} y={P(h.y - 0.5)} width={u} height={u} className="paper-cut" data-cut />
        ) : (
          <circle key={i} cx={P(h.x)} cy={P(h.y)} r={u * 0.22} className="paper-hole" />
        ),
      )}
    </svg>
  );
}

export function SymbolInBox({ s, letter, rot }: { s: CubeSymbol; letter?: string; rot?: number }) {
  if (letter)
    return (
      <text
        x="0.5"
        y="0.5"
        transform={`rotate(${90 * (rot ?? 0)} 0.5 0.5)`}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="0.62"
        className="cube-letter"
        data-letter={letter}
        data-rot={rot ?? 0}
      >
        {letter}
      </text>
    );
  return <path d={shapePath(cubeSymbolShape(s))} transform="translate(0.5 0.5) scale(0.3)" className="cube-symbol" fillRule="evenodd" vectorEffect="non-scaling-stroke" />;
}

export const SYMBOL_LABEL: Record<CubeSymbol, string> = { circle: 'disc', ring: 'ring', cross: 'plus', xmark: 'cross', square: 'square', diamond: 'diamond', dots4: 'four dots', star4: 'star' };

function CubeView({ v, size }: { v: Extract<Visual, { kind: 'cube' }>; size: VisualSize }) {
  const faces: { m: string; pts: string; s: CubeSymbol; cls: string; side: 'top' | 'left' | 'right' }[] = [
    { m: 'matrix(35 -20 35 20 15 30)', pts: '50,10 85,30 50,50 15,30', s: v.top, cls: 'cube-top', side: 'top' },
    { m: 'matrix(35 20 0 40 15 30)', pts: '15,30 50,50 50,90 15,70', s: v.left, cls: 'cube-left', side: 'left' },
    { m: 'matrix(35 -20 0 40 50 50)', pts: '50,50 85,30 85,70 50,90', s: v.right, cls: 'cube-right', side: 'right' },
  ];
  const label =
    v.letters && v.rot
      ? describeLetterCube({ letters: v.letters, rot: v.rot })
      : `Cube showing ${SYMBOL_LABEL[v.top]} on top, ${SYMBOL_LABEL[v.left]} on the left face and ${SYMBOL_LABEL[v.right]} on the right face`;
  return (
    <svg viewBox="0 0 100 100" className={`viz viz-${size}`} role="img" aria-label={label}>
      {faces.map((f) => (
        <g key={f.cls} data-side={f.side}>
          <polygon points={f.pts} className={`cube-face ${f.cls}`} />
          <g transform={f.m}>
            <SymbolInBox s={f.s} letter={v.letters?.[f.side]} rot={v.rot?.[f.side]} />
          </g>
        </g>
      ))}
    </svg>
  );
}

function NetView({ v, size }: { v: Extract<Visual, { kind: 'net' }>; size: VisualSize }) {
  const u = 24;
  const maxX = Math.max(...v.cells.map((c) => c.x)) + 1;
  const maxY = Math.max(...v.cells.map((c) => c.y)) + 1;
  return (
    <svg
      viewBox={`-2 -2 ${maxX * u + 4} ${maxY * u + 4}`}
      className={`viz viz-${size} viz-net`}
      role="img"
      aria-label={
        v.blank
          ? `An unlabelled shape of ${v.cells.length} squares${v.marked?.length ? `; ${v.marked.length} marked squares would land on the same face` : ''}`
          : v.cells.some((c) => c.letter)
            ? describeLetterNet(v.cells)
            : `Cube net with ${v.cells.map((c) => SYMBOL_LABEL[c.symbol]).join(', ')}`
      }
    >
      {v.cells.map((c, i) => (
        <g key={i} data-cell={i}>
          <rect x={c.x * u} y={c.y * u} width={u} height={u} className={`net-cell${v.marked?.includes(i) ? ' is-marked' : ''}`} />
          {v.marked?.includes(i) && <circle cx={c.x * u + u / 2} cy={c.y * u + u / 2} r={u * 0.2} className="net-mark" />}
          {!v.blank && (
            <g transform={`matrix(${u} 0 0 ${u} ${c.x * u} ${c.y * u})`}>
              <SymbolInBox s={c.symbol} letter={c.letter} rot={c.rot} />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

function TokensView({ v, size }: { v: Extract<Visual, { kind: 'tokens' }>; size: VisualSize }) {
  const w = 22;
  const total = v.tokens.length * w + 4;
  return (
    <svg viewBox={`0 0 ${Math.max(total, 30)} 26`} className={`viz-tokens viz-tokens-${size}`} role="img" aria-label={v.style === 'letter' ? v.tokens.join(' ') : v.tokens.join(', ')}>
      {v.tokens.map((t, i) => (
        <g key={i} transform={`translate(${2 + i * w} 2)`}>
          <rect width={w - 3} height="22" rx="4" className="token-box" />
          {v.style === 'letter' ? (
            <text x={(w - 3) / 2} y="16" textAnchor="middle" className="token-letter">
              {t}
            </text>
          ) : (
            <path d={shapePath(t as never)} transform={`translate(${(w - 3) / 2} 11) scale(6.5)`} className={`token-glyph token-${t}`} vectorEffect="non-scaling-stroke" fillRule="evenodd" />
          )}
        </g>
      ))}
    </svg>
  );
}

const SEG_GEOM: Record<string, StickLine> = {
  a: [4, 2, 22, 2],
  b: [24, 4, 24, 23],
  c: [24, 29, 24, 48],
  d: [4, 50, 22, 50],
  e: [2, 29, 2, 48],
  f: [2, 4, 2, 23],
  g: [4, 26, 22, 26],
};

export type StickLine = [number, number, number, number];
const MATCH_STEP = 34;
/** The sticks of one character, in its own box. */
const charSticks = (ch: string): StickLine[] =>
  ch === '='
    ? [
        [5, 20, 22, 20],
        [5, 32, 22, 32],
      ]
    : ch === '+' || ch === '-'
      ? [[4, 26, 23, 26], ...(ch === '+' ? [[13.5, 16, 13.5, 36] as StickLine] : [])]
      : (DIGIT_SEGMENTS[ch] ?? '').split('').map((s) => SEG_GEOM[s]);
/** Every stick of a matchstick equation, where the drawing puts it. */
export const stickLines = (text: string): StickLine[] => text.split('').flatMap((ch, i) => charSticks(ch).map(([a, b, c, d]): StickLine => [a + i * MATCH_STEP, b, c + i * MATCH_STEP, d]));
export const matchWidth = (text: string) => text.length * MATCH_STEP + 4;

function MatchView({ v, size }: { v: Extract<Visual, { kind: 'matchsticks' }>; size: VisualSize }) {
  return (
    <svg
      viewBox={`-4 -4 ${matchWidth(v.text)} 62`}
      className={`viz-match viz-match-${size}`}
      role="img"
      aria-label={`Matchstick equation ${v.text.replace('-', ' minus ').replace('+', ' plus ').replace('=', ' equals ')}`}
    >
      {v.text.split('').map((ch, i) => (
        <g key={i} transform={`translate(${i * MATCH_STEP} 0)`}>
          {charSticks(ch).map(([x1, y1, x2, y2], k) => (
            <Stick key={k} x1={x1} y1={y1} x2={x2} y2={y2} />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function Stick({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="stick" />
      <circle cx={x1} cy={y1} r="2.4" className="stick-head" />
    </g>
  );
}

function NumTriangle({ v, size }: { v: Extract<Visual, { kind: 'num-triangle' }>; size: VisualSize }) {
  return (
    <svg viewBox="0 0 100 92" className={`viz viz-${size}`} role="img" aria-label={`Triangle with corners ${v.corners.join(', ')} and centre ${v.center}`}>
      <polygon points="50,8 92,84 8,84" className="tri" />
      <text x="50" y="22" textAnchor="middle" className="tri-num">
        {v.corners[0]}
      </text>
      <text x="18" y="79" textAnchor="middle" className="tri-num">
        {v.corners[1]}
      </text>
      <text x="82" y="79" textAnchor="middle" className="tri-num">
        {v.corners[2]}
      </text>
      <text x="50" y="62" textAnchor="middle" className={`tri-center${v.center === '?' ? ' is-q' : ''}`}>
        {v.center}
      </text>
    </svg>
  );
}

export function PathGrid({ v, size, onCell, selected }: { v: Extract<Visual, { kind: 'path-grid' }>; size: VisualSize; onCell?: (i: number) => void; selected?: number | null }) {
  const u = 16;
  const off = v.labels ? 12 : 2;
  const W = v.cols * u + off + 2;
  const H = v.rows * u + off + 2;
  const blocked = new Set((v.blocked ?? []).map(([x, y]) => `${x},${y}`));
  const [sx, sy] = v.start;
  const rot = v.facing * 90;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`viz viz-${size}`} role={onCell ? 'group' : 'img'} aria-label="Grid map">
      {v.labels &&
        Array.from({ length: v.cols }, (_, x) => (
          <text key={`c${x}`} x={off + x * u + u / 2} y="9" textAnchor="middle" className="grid-label">
            {String.fromCharCode(65 + x)}
          </text>
        ))}
      {v.labels &&
        Array.from({ length: v.rows }, (_, y) => (
          <text key={`r${y}`} x="5" y={off + y * u + u / 2 + 3} textAnchor="middle" className="grid-label">
            {y + 1}
          </text>
        ))}
      {Array.from({ length: v.rows * v.cols }, (_, i) => {
        const x = i % v.cols;
        const y = Math.floor(i / v.cols);
        const isBlocked = blocked.has(`${x},${y}`);
        const cls = `grid-cell${isBlocked ? ' is-blocked' : ''}${selected === i ? ' is-selected' : ''}${onCell && !isBlocked ? ' is-clickable' : ''}`;
        return (
          <rect
            key={i}
            x={off + x * u + 0.6}
            y={off + y * u + 0.6}
            width={u - 1.2}
            height={u - 1.2}
            rx="0"
            className={cls}
            role={onCell && !isBlocked ? 'button' : undefined}
            tabIndex={onCell && !isBlocked ? 0 : undefined}
            aria-label={onCell ? `Square ${String.fromCharCode(65 + x)}${y + 1}${isBlocked ? ' (pillar)' : ''}` : undefined}
            aria-pressed={onCell ? selected === i : undefined}
            onClick={onCell && !isBlocked ? () => onCell(i) : undefined}
            onKeyDown={
              onCell && !isBlocked
                ? (e) => {
                    if (hit(e, 'global.press')) {
                      e.preventDefault();
                      onCell(i);
                    }
                  }
                : undefined
            }
          />
        );
      })}
      {v.path && <polyline points={v.path.map(([x, y]) => `${off + x * u + u / 2},${off + y * u + u / 2}`).join(' ')} className="grid-path" />}
      <g transform={`translate(${off + sx * u + u / 2} ${off + sy * u + u / 2}) rotate(${rot})`} className="grid-start">
        <circle r={u * 0.36} />
        <path d="M0,-5 L4,3 L0,1 L-4,3 Z" className="grid-start-arrow" />
      </g>
      {v.end && <circle cx={off + v.end[0] * u + u / 2} cy={off + v.end[1] * u + u / 2} r={u * 0.3} className="grid-end" />}
    </svg>
  );
}

export function VisualView({ v, size = 'md', label }: { v: Visual; size?: VisualSize; label?: string }) {
  switch (v.kind) {
    case 'figure':
      return <FigureView figure={v.figure} size={size} label={label} />;
    case 'cells':
      return <CellsView v={v} size={size} />;
    case 'paper':
      return <PaperView v={v} size={size} />;
    case 'cube':
      return <CubeView v={v} size={size} />;
    case 'net':
      return <NetView v={v} size={size} />;
    case 'tokens':
      return <TokensView v={v} size={size} />;
    case 'matchsticks':
      return <MatchView v={v} size={size} />;
    case 'num-triangle':
      return <NumTriangle v={v} size={size} />;
    case 'path-grid':
      return <PathGrid v={v} size={size} />;
    case 'numgrid':
      return <NumGridView v={v} size={size} label={label} />;
    case 'pixels':
      return <PixelsView v={v} size={size} label={label} reveal={!!v.name} />;
    case 'chance':
      return <ChanceView v={v} size={size} label={label} />;
    case 'cipher':
      return <CipherView v={v} label={label} />;
    case 'graph':
      return <GraphView v={v} size={size} label={label} />;
    case 'bridges':
      return <BridgesView v={v} size={size} label={label} />;
    case 'magic':
      return <MagicShapeView v={v} size={size} label={label} />;
    case 'persons':
      return <PersonsView v={v} label={label} />;
    case 'sum':
      return <SumView v={v} label={label} />;
    case 'icon-array':
      return <IconArrayView v={v} label={label} />;
    case 'clock':
      return <ClockFace v={v} label={label} />;
    case 'ballots':
      return <BallotsView v={v} label={label} />;
    case 'links':
      return <LinksView v={v} size={size} label={label} />;
    case 'marked':
      return <MarkedView v={v} size={size} label={label} />;
    case 'loop':
      return <LoopView v={v} size={size} label={label} />;
    case 'bids':
      return <BidsView v={v} label={label} />;
    case 'pipes':
      return <PipesView v={v} size={size} label={label} />;
    case 'lights':
      return <LightsView v={v} size={size} label={label} />;
    case 'minefield':
      return <MinefieldView v={v} size={size} label={label} />;
    case 'code-board':
      return <CodeBoardView v={v} label={label} />;
    case 'rankings':
      return <RankingsView v={v} label={label} />;
    case 'roads':
      return <RoadsView v={v} size={size} label={label} />;
    case 'heaps':
      return <HeapsView v={v} label={label} />;
    case 'payoff':
      return <PayoffTable v={v} label={label} />;
    case 'game-tree':
      return <GameTree v={v} label={label} />;
    case 'scale':
      return <ScaleView v={v} label={label} />;
    case 'gears':
      return <GearsView v={v} label={label} />;
    case 'board':
      return <BoardView v={v} label={label} />;
    case 'illusion':
      return <IllusionView v={v} label={label} />;
    case 'venn':
      return <VennView v={v} label={label} />;
    case 'duel':
      return <DuelView v={v} label={label} />;
    case 'hats':
      return <HatsView v={v} label={label} />;
    case 'stack':
      return <StackView v={v} label={label} />;
    case 'lattice':
      return <LatticeView v={v} label={label} />;
    case 'obs':
      return <ObsSceneView v={v} label={label} />;
    case 'calendar':
      return <CalendarMonth v={v} label={label} />;
    case 'text':
      return <div className={`viz-text${v.big ? ' is-big' : ''}`}>{v.text}</div>;
  }
}
