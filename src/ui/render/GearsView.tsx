/**
 * Gears and belts (W21). Toothed wheels with their letter and tooth count;
 * open belts drawn as two straight runs, crossed belts as an X; gears on one
 * axle drawn one on top of the other with a dotted ring. Directions are
 * curved arrows with the word written beside them (never colour alone).
 */
import type { GearsVisual } from '../../engine/types';
import { describeGears } from '../../engine/curios/describe';

function toothPath(cx: number, cy: number, r: number, teeth: number): string {
  const n = Math.max(6, teeth);
  const inner = r - 2.6;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 2 * Math.PI;
    const a1 = ((i + 0.25) / n) * 2 * Math.PI;
    const a2 = ((i + 0.5) / n) * 2 * Math.PI;
    const a3 = ((i + 0.75) / n) * 2 * Math.PI;
    pts.push(
      `${cx + inner * Math.cos(a0)},${cy + inner * Math.sin(a0)}`,
      `${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)}`,
      `${cx + r * Math.cos(a2)},${cy + r * Math.sin(a2)}`,
      `${cx + inner * Math.cos(a3)},${cy + inner * Math.sin(a3)}`,
    );
  }
  return `M${pts.join(' L')} Z`;
}

function arrow(cx: number, cy: number, r: number, dir: 'cw' | 'acw'): string {
  const rr = r * 0.62;
  const a0 = -Math.PI * 0.85;
  const a1 = -Math.PI * 0.15;
  const [s, e] = dir === 'cw' ? [a0, a1] : [a1, a0];
  const sweep = dir === 'cw' ? 1 : 0;
  const ex = cx + rr * Math.cos(e);
  const ey = cy + rr * Math.sin(e);
  // arrowhead at the end, along the tangent
  const t = dir === 'cw' ? e + Math.PI / 2 : e - Math.PI / 2;
  const h1 = [ex - 5 * Math.cos(t - 0.5), ey - 5 * Math.sin(t - 0.5)];
  const h2 = [ex - 5 * Math.cos(t + 0.5), ey - 5 * Math.sin(t + 0.5)];
  return `M${cx + rr * Math.cos(s)},${cy + rr * Math.sin(s)} A${rr},${rr} 0 0 ${sweep} ${ex},${ey} M${h1[0]},${h1[1]} L${ex},${ey} L${h2[0]},${h2[1]}`;
}

export function GearsView({ v, label }: { v: GearsVisual; label?: string }) {
  const xs = v.gears.flatMap((g) => [g.x - g.r, g.x + g.r]);
  const ys = v.gears.flatMap((g) => [g.y - g.r, g.y + g.r]);
  const pad = 22;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const W = Math.max(...xs) - Math.min(...xs) + 2 * pad;
  const H = Math.max(...ys) - Math.min(...ys) + 2 * pad + 14;
  const axlePairs = v.links.filter((l) => l.kind === 'axle').map((l) => (v.gears[l.a].r < v.gears[l.b].r ? { small: l.a, big: l.b } : { small: l.b, big: l.a }));
  const onAxleTop = new Set(axlePairs.map((x) => x.small));
  const topOf = new Map(axlePairs.map((x) => [x.big, x.small]));
  // draw bigger gears first so smaller ones on the same axle sit on top
  const order = v.gears.map((_, i) => i).sort((a, b) => v.gears[b].r - v.gears[a].r);
  return (
    <svg className="viz-gears" viewBox={`${minX} ${minY} ${W} ${H}`} role="img" aria-label={label ?? describeGears(v)} style={{ maxWidth: `${Math.min(W * 1.5, 680)}px` }}>
      {v.links
        .filter((l) => l.kind === 'open' || l.kind === 'crossed')
        .map((l, k) => {
          const p = v.gears[l.a];
          const q = v.gears[l.b];
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          const nx = -(q.y - p.y) / d;
          const ny = (q.x - p.x) / d;
          const s = l.kind === 'crossed' ? -1 : 1;
          return (
            <g key={`b${k}`} className={`gr-belt gr-${l.kind}`} data-link={`${p.name}-${q.name}-${l.kind}`}>
              <line x1={p.x + nx * p.r} y1={p.y + ny * p.r} x2={q.x + s * nx * q.r} y2={q.y + s * ny * q.r} />
              <line x1={p.x - nx * p.r} y1={p.y - ny * p.r} x2={q.x - s * nx * q.r} y2={q.y - s * ny * q.r} />
            </g>
          );
        })}
      {order.map((i) => {
        const g = v.gears[i];
        const t = v.turns[i];
        return (
          <g key={i} className={`gr-gear${onAxleTop.has(i) ? ' is-top' : ''}${t === 'jam' ? ' is-jam' : ''}`} data-gear={g.name} data-turn={t ?? ''}>
            <path d={toothPath(g.x, g.y, g.r, g.teeth)} className="gr-body" />
            <circle cx={g.x} cy={g.y} r={2.2} className="gr-hub" />
            {t === 'cw' || t === 'acw' ? <path d={arrow(g.x, g.y, g.r, t)} className="gr-arrow" /> : null}
            <text x={g.x} y={g.y + 4 + (onAxleTop.has(i) ? 0 : topOf.has(i) ? g.r * 0.72 : g.r * 0.32)} textAnchor="middle" className="gr-name">
              {g.name}
            </text>
            {!onAxleTop.has(i) && (
              <text x={g.x} y={g.y + g.r + 11} textAnchor="middle" className="gr-teeth">
                {g.teeth} teeth
              </text>
            )}
            {topOf.has(i) && (
              <text x={g.x} y={g.y + g.r + 21} textAnchor="middle" className="gr-teeth">
                {v.gears[topOf.get(i)!].name} on the same axle: {v.gears[topOf.get(i)!].teeth} teeth
              </text>
            )}
          </g>
        );
      })}
      {v.turns.map((t, i) =>
        t && !onAxleTop.has(i) && (v.speeds?.[i] || t === 'jam' || i === 0 || v.speeds === undefined) ? (
          <text key={`w${i}`} x={v.gears[i].x} y={v.gears[i].y - v.gears[i].r - 4} textAnchor="middle" className="gr-word">
            {t === 'jam' ? 'jams' : t === 'cw' ? 'clockwise' : 'anticlockwise'}
            {v.speeds?.[i] ? `, ${v.speeds[i]}` : ''}
          </text>
        ) : null,
      )}
    </svg>
  );
}
