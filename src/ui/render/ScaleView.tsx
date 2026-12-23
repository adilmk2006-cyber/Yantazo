/**
 * A balance scale (W19). The beam tips towards the heavier pan; the result
 * is also written under the scale in words, so it never depends on the
 * drawing alone. Coins are numbered discs on each pan.
 */
import type { ScaleVisual } from '../../engine/types';
import { describeScale } from '../../engine/curios/describe';

export function ScaleView({ v, label }: { v: ScaleVisual; label?: string }) {
  const deg = v.tilt === 'left' ? -9 : v.tilt === 'right' ? 9 : 0;
  const per = 5;
  const pan = (cs: number[], cx: number, dy: number) => (
    <g transform={`translate(${cx} ${dy})`}>
      <line x1={-26} y1={-38} x2={-38} y2={0} className="sc-string" />
      <line x1={26} y1={-38} x2={38} y2={0} className="sc-string" />
      <path d="M -44 0 Q 0 16 44 0 Z" className="sc-pan" />
      {cs.map((c, i) => {
        const row = Math.floor(i / per);
        const col = i % per;
        const n = Math.min(per, cs.length - row * per);
        return (
          <g key={c} transform={`translate(${(col - (n - 1) / 2) * 15} ${-8 - row * 14})`} className="sc-coin" data-coin={c}>
            <circle r={7} />
            <text y={3.5} textAnchor="middle">
              {c}
            </text>
          </g>
        );
      })}
    </g>
  );
  const rad = (deg * Math.PI) / 180;
  const ly = -70 * Math.sin(rad);
  const ry = 70 * Math.sin(rad);
  const words = v.tilt === 'level' ? 'Balanced' : v.tilt === 'left' ? 'Left pan down' : 'Right pan down';
  return (
    <figure className="viz-scale" data-tilt={v.tilt}>
      <svg viewBox="-120 -70 240 150" role="img" aria-label={label ?? describeScale(v)}>
        <path d="M -24 70 L 24 70 L 4 60 L 4 -40 L -4 -40 L -4 60 Z" className="sc-stand" />
        <g transform={`rotate(${deg})`}>
          <rect x={-80} y={-44} width={160} height={6} rx={3} className="sc-beam" />
        </g>
        <circle cx={0} cy={-41} r={5} className="sc-pivot" />
        {pan(v.left, -70, 30 + ly)}
        {pan(v.right, 70, 30 + ry)}
      </svg>
      <figcaption>
        {v.title ? <b>{v.title}: </b> : null}
        {words}
      </figcaption>
    </figure>
  );
}
