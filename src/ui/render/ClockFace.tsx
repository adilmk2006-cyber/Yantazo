/**
 * An analogue clock (W15). The hands sit where they really are (the hour
 * hand creeps between the numbers). A mirrored clock is the whole face
 * reflected left to right, numbers and hands alike. With `showAngle`, the
 * smaller angle between the hands is shaded and outlined.
 */
import type { ClockVisual } from '../../engine/types';
import { describeClock } from '../../engine/curios/describe';

const R = 50;
const polar = (deg: number, r: number) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)] as const;

export function ClockFace({ v, label }: { v: ClockVisual; label?: string }) {
  const minuteDeg = 6 * (v.minutes % 60);
  const hourDeg = 0.5 * (v.minutes % 720);
  // the smaller angle, as a wedge from the earlier hand clockwise
  let from = Math.min(minuteDeg, hourDeg);
  let to = Math.max(minuteDeg, hourDeg);
  if (to - from > 180) [from, to] = [to, from + 360];
  const [ax, ay] = polar(from, 20);
  const [bx, by] = polar(to, 20);
  return (
    <svg className="viz-clock" viewBox="-56 -56 112 112" role="img" aria-label={label ?? describeClock(v)}>
      <g transform={v.mirror ? 'scale(-1,1)' : undefined}>
        <circle r={R} className="ck-face" />
        {Array.from({ length: 60 }, (_, i) => {
          const [x1, y1] = polar(i * 6, i % 5 ? 46 : 42);
          const [x2, y2] = polar(i * 6, 49);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={i % 5 ? 'ck-tick' : 'ck-tick ck-hour'} />;
        })}
        {Array.from({ length: 12 }, (_, i) => {
          const [x, y] = polar((i + 1) * 30, 34);
          return (
            <text key={i} x={x} y={y + 3.5} textAnchor="middle" className="ck-num">
              {i + 1}
            </text>
          );
        })}
        {v.showAngle && to !== from && <path d={`M0,0 L${ax},${ay} A20,20 0 0 1 ${bx},${by} Z`} className="ck-angle" />}
        <line x1={0} y1={0} x2={polar(hourDeg, 24)[0]} y2={polar(hourDeg, 24)[1]} className="ck-hand ck-hour-hand" data-deg={hourDeg} />
        <line x1={0} y1={0} x2={polar(minuteDeg, 38)[0]} y2={polar(minuteDeg, 38)[1]} className="ck-hand ck-minute-hand" data-deg={minuteDeg} />
        <circle r={2.6} className="ck-pin" />
      </g>
    </svg>
  );
}
