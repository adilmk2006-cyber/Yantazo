/**
 * The practice-profile radar as inline SVG (no chart library).
 *
 *  - Main shape: solid line, filled round markers. Comparison: dashed line,
 *    hollow square markers. They differ by line and marker, not only colour.
 *  - A category with too few first attempts has a dotted spoke; one that was
 *    not played at all has a crossed-out eye on its spoke. Neither is ever
 *    drawn as a zero.
 *  - When the values change, the shape moves to its new place in 360 ms, or
 *    at once with reduced motion.
 */
import { useEffect, useRef, useState } from 'react';
import type { AxisValue } from '../../state/practiceProfile';
import { CATEGORY_INFO } from '../../engine/types';
import { RINGS, VIEW, labelLayout, pointAt } from './radar';

const MOVE_MS = 360;

/** Follows a list of values, moving each number smoothly to its new one; a value that appears or disappears switches at once. */
export function useTween(target: (number | null)[], still: boolean): (number | null)[] {
  const [shown, setShown] = useState(target);
  const now = useRef(target);
  const key = target.map((v) => (v === null ? '-' : v.toFixed(3))).join(',');
  useEffect(() => {
    const from = now.current;
    const same = from.length === target.length;
    if (still || !same || typeof requestAnimationFrame !== 'function') {
      now.current = target;
      setShown(target);
      return;
    }
    let start: number | null = null; // the first frame's own time, so only one clock is used
    let id = 0;
    const step = (t: number) => {
      start ??= t;
      const k = Math.min(1, (t - start) / MOVE_MS);
      const e = 1 - (1 - k) ** 3;
      now.current = target.map((v, i) => (v === null || from[i] === null ? v : from[i]! + (v - from[i]!) * e));
      setShown(now.current);
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [key, still]); // eslint-disable-line react-hooks/exhaustive-deps
  // a different set of axes must never be drawn with the old set's values
  return shown.length === target.length ? shown : target;
}

/** Path through one series: closed when every axis has a value, otherwise only between neighbouring axes that both do. */
export function seriesPath(values: (number | null)[]): { d: string; closed: boolean } {
  const n = values.length;
  const pts = values.map((v, i) => (v === null ? null : pointAt(i, n, v)));
  const xy = (p: [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  if (pts.every(Boolean)) return { d: `M ${pts.map((p) => xy(p!)).join(' L ')} Z`, closed: true };
  const segs: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if (a && b && n > 1) segs.push(`M ${xy(a)} L ${xy(b)}`);
  }
  return { d: segs.join(' '), closed: false };
}

/** The blind-spot icon: an eye with a line through it, about 16 units wide, centred on (x, y). */
export function BlindIcon({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} className="pp-blind">
      <circle r={9.5} className="pp-blind-disc" />
      <path d="M-6.5 0 C-4 -4.4 4 -4.4 6.5 0 C4 4.4 -4 4.4 -6.5 0 Z M-6 5.5 L6 -5.5" />
      <circle r={1.7} />
    </g>
  );
}

export function RadarChart({ axes, label, still, focus = null, entrance = true }: { axes: AxisValue[]; label: string; still: boolean; focus?: number | null; entrance?: boolean }) {
  const n = axes.length;
  const main = useTween(
    axes.map((a) => a.value),
    still,
  );
  const other = useTween(
    axes.map((a) => a.compare),
    still,
  );
  const mainPath = seriesPath(main);
  const otherPath = seriesPath(other);
  return (
    <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="img" aria-label={label} className={`pp-svg${still || !entrance ? '' : ' pp-animate'}`} data-motion={still ? 'reduced' : 'full'}>
      {RINGS.map((r) => (
        <g key={r} className="pp-ring">
          <polygon
            points={axes
              .map((_, i) =>
                pointAt(i, n, r)
                  .map((x) => x.toFixed(1))
                  .join(','),
              )
              .join(' ')}
          />
          <text x={VIEW.cx + 3} y={VIEW.cy - (VIEW.r * r) / 100 - 2} className="pp-ring-label">
            {r}
          </text>
        </g>
      ))}
      {axes.map((a, i) => {
        const [x, y] = pointAt(i, n, 100);
        return <line key={a.category} x1={VIEW.cx} y1={VIEW.cy} x2={x} y2={y} className={`pp-spoke pp-spoke-${a.state}`} data-state={a.state} />;
      })}
      {mainPath.closed && <path d={mainPath.d} className="pp-area" />}
      {otherPath.d && <path d={otherPath.d} className="pp-series pp-compare" />}
      {mainPath.d && <path d={mainPath.d} className="pp-series pp-main" />}
      {other.map((v, i) => {
        if (v === null) return null;
        const [x, y] = pointAt(i, n, v);
        return <rect key={`c${i}`} x={x - 4} y={y - 4} width={8} height={8} className="pp-mark pp-mark-compare" />;
      })}
      {main.map((v, i) => {
        if (v === null) return null;
        const [x, y] = pointAt(i, n, v);
        return <circle key={`m${i}`} cx={x} cy={y} r={4} className="pp-mark pp-mark-main" />;
      })}
      {axes.map((a, i) => {
        if (a.state !== 'none') return null;
        const [x, y] = pointAt(i, n, 82);
        return <BlindIcon key={`b${i}`} x={x} y={y} />;
      })}
      {axes.map((a, i) => {
        const l = labelLayout(CATEGORY_INFO[a.category].short, i, n);
        return (
          <text key={`l${i}`} x={l.x} y={l.y} textAnchor={l.anchor} className={`pp-label${a.state === 'ok' ? '' : ' is-empty'}${focus === i ? ' is-focus' : ''}`}>
            {l.text}
          </text>
        );
      })}
    </svg>
  );
}
