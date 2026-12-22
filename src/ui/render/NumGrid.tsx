/** SVG renderer for `numgrid` visuals: sudoku-style grids, cages, shading, edge clues. */
import { useId } from 'react';
import type { NumGridVisual } from '../../engine/types';
import { describeNumGrid } from '../../engine/grids/describe';
import { shapePath } from './shapes';

const S = 20;

/** Thick line between cells of different boxes, thin otherwise. */
function edgeClass(v: NumGridVisual, a: number, b: number): string {
  return v.boxes && v.boxes[a] !== v.boxes[b] ? 'ng-line-box' : 'ng-line';
}

/** Geometry shared with the grid-entry input, which lays its cells over this picture. */
export function numGridLayout(v: Pick<NumGridVisual, 'rows' | 'cols' | 'edges'>) {
  const m = v.edges ? S : 2; // room for edge clues
  return { S, m, W: v.cols * S + 2 * m, H: v.rows * S + 2 * m };
}

export function NumGridView({ v, size = 'md', label }: { v: NumGridVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const hatch = `ng-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { m, W, H } = numGridLayout(v);
  const X = (c: number) => m + c * S;
  const Y = (r: number) => m + r * S;
  const shaded = new Set(v.shaded ?? []);
  const wrong = new Set(v.wrong ?? []);
  const lines: React.ReactNode[] = [];
  for (let r = 0; r < v.rows; r++)
    for (let c = 1; c < v.cols; c++) {
      const a = r * v.cols + c - 1;
      lines.push(<line key={`v${r}-${c}`} x1={X(c)} y1={Y(r)} x2={X(c)} y2={Y(r + 1)} className={edgeClass(v, a, a + 1)} />);
    }
  for (let r = 1; r < v.rows; r++)
    for (let c = 0; c < v.cols; c++) {
      const a = (r - 1) * v.cols + c;
      lines.push(<line key={`h${r}-${c}`} x1={X(c)} y1={Y(r)} x2={X(c + 1)} y2={Y(r)} className={edgeClass(v, a, a + v.cols)} />);
    }
  const cageOf = new Map<number, number>();
  (v.cages ?? []).forEach((cg, k) => cg.cells.forEach((i) => cageOf.set(i, k)));
  const cageEdges: React.ReactNode[] = [];
  (v.cageLines === 'none' ? [] : (v.cages ?? [])).forEach((cg, k) => {
    for (const i of cg.cells) {
      const r = Math.floor(i / v.cols);
      const c = i % v.cols;
      const inset = 2.2;
      const same = (rr: number, cc: number) => rr >= 0 && cc >= 0 && rr < v.rows && cc < v.cols && cageOf.get(rr * v.cols + cc) === k;
      const x1 = X(c) + inset;
      const x2 = X(c + 1) - inset;
      const y1 = Y(r) + inset;
      const y2 = Y(r + 1) - inset;
      if (!same(r - 1, c)) cageEdges.push(<line key={`ct${i}`} x1={x1} y1={y1} x2={x2} y2={y1} className="ng-cage" />);
      if (!same(r + 1, c)) cageEdges.push(<line key={`cb${i}`} x1={x1} y1={y2} x2={x2} y2={y2} className="ng-cage" />);
      if (!same(r, c - 1)) cageEdges.push(<line key={`cl${i}`} x1={x1} y1={y1} x2={x1} y2={y2} className="ng-cage" />);
      if (!same(r, c + 1)) cageEdges.push(<line key={`cr${i}`} x1={x2} y1={y1} x2={x2} y2={y2} className="ng-cage" />);
    }
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`viz viz-${size} viz-numgrid`} role="img" aria-label={label ?? describeNumGrid(v)}>
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1.4" height="4" className="ng-hatch" />
        </pattern>
      </defs>
      <rect x={m} y={m} width={v.cols * S} height={v.rows * S} className="ng-bg" />
      {[...shaded].map((i) => (
        <rect key={`s${i}`} x={X(i % v.cols)} y={Y(Math.floor(i / v.cols))} width={S} height={S} fill={`url(#${hatch})`} className="ng-shaded" />
      ))}
      {v.diagonals && (
        <g className="ng-diag">
          <line x1={X(0)} y1={Y(0)} x2={X(v.cols)} y2={Y(v.rows)} />
          <line x1={X(v.cols)} y1={Y(0)} x2={X(0)} y2={Y(v.rows)} />
        </g>
      )}
      {lines}
      {cageEdges}
      {(v.cages ?? []).map((cg) => {
        const first = Math.min(...cg.cells);
        return (
          <text key={`cl${first}`} x={X(first % v.cols) + 3} y={Y(Math.floor(first / v.cols)) + 6.2} className="ng-cage-label">
            {cg.label}
          </text>
        );
      })}
      {(v.blocked ?? []).map((b) => {
        const x = X(b.cell % v.cols);
        const y = Y(Math.floor(b.cell / v.cols));
        const clued = b.across !== undefined || b.down !== undefined;
        return (
          <g key={`b${b.cell}`} className="ng-block">
            <rect x={x} y={y} width={S} height={S} />
            {clued && <line x1={x} y1={y} x2={x + S} y2={y + S} className="ng-block-diag" />}
            {b.across !== undefined && (
              <text x={x + S - 2.2} y={y + 7.4} textAnchor="end" className="ng-clue">
                {b.across}
              </text>
            )}
            {b.down !== undefined && (
              <text x={x + 2.2} y={y + S - 2.6} className="ng-clue">
                {b.down}
              </text>
            )}
          </g>
        );
      })}
      <rect x={m} y={m} width={v.cols * S} height={v.rows * S} className="ng-border" />
      {v.values.map((val, i) => {
        if (val === null || val === '') return null;
        const cx = X(i % v.cols) + S / 2;
        const cy = Y(Math.floor(i / v.cols)) + S / 2;
        const glyph = v.glyphs?.[val];
        if (glyph) return <path key={`g${i}`} d={shapePath(glyph)} transform={`translate(${cx} ${cy}) scale(5.2)`} className={`ng-glyph${v.given?.[i] ? ' is-given' : ''}`} vectorEffect="non-scaling-stroke" />;
        return (
          <text key={`t${i}`} x={cx} y={cy + 4} textAnchor="middle" className={`ng-value${v.given?.[i] ? ' is-given' : ''}`}>
            {val}
          </text>
        );
      })}
      {v.star !== undefined && (
        <g className="ng-star">
          <rect x={X(v.star % v.cols) + 1.2} y={Y(Math.floor(v.star / v.cols)) + 1.2} width={S - 2.4} height={S - 2.4} />
          <text x={X(v.star % v.cols) + S / 2} y={Y(Math.floor(v.star / v.cols)) + S / 2 + 4} textAnchor="middle">
            ?
          </text>
        </g>
      )}
      {[...wrong].map((i) => {
        const x = X(i % v.cols);
        const y = Y(Math.floor(i / v.cols));
        return (
          <g key={`w${i}`} className="ng-wrong">
            <rect x={x + 1.2} y={y + 1.2} width={S - 2.4} height={S - 2.4} />
            <path d={`M${x + S - 6} ${y + 2.5}l3 3m0 -3l-3 3`} />
          </g>
        );
      })}
      {v.edges && (
        <g className="ng-edge">
          {v.edges.top.map((t, c) => (t === null ? null : <text key={`et${c}`} x={X(c) + S / 2} y={m - 5} textAnchor="middle">{t}</text>))}
          {v.edges.bottom.map((t, c) => (t === null ? null : <text key={`eb${c}`} x={X(c) + S / 2} y={Y(v.rows) + 13} textAnchor="middle">{t}</text>))}
          {v.edges.left.map((t, r) => (t === null ? null : <text key={`el${r}`} x={m - 6} y={Y(r) + S / 2 + 4} textAnchor="middle">{t}</text>))}
          {v.edges.right.map((t, r) => (t === null ? null : <text key={`er${r}`} x={X(v.cols) + 6} y={Y(r) + S / 2 + 4} textAnchor="middle">{t}</text>))}
        </g>
      )}
    </svg>
  );
}
