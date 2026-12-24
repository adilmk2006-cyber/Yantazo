/**
 * Observation scenes (E11): a shelf of jars, a departure board, a desk of
 * documents and a route map. Every attribute a question can ask about has a
 * non-colour cue — a cork lid is rounded and speckled while a metal lid is
 * flat and ridged; fill levels are heights; label bands are plain, striped or
 * dotted; stamps are round ink rings and clips are wire loops; route lines
 * are solid, dashed or dotted and named in a legend — and the whole scene is
 * described in the accessible label, so it can be memorised without seeing it.
 */
import type { ObsDoc, ObsJar, ObsSceneVisual } from '../../engine/types';
import { DOC_NAMES, describeObsScene } from '../../engine/observation/scenes';

const DASH: Record<string, string | undefined> = { solid: undefined, dashed: '6 4', dotted: '1 3.5' };

function Jar({ j, x }: { j: ObsJar; x: number }) {
  const top = 34;
  const bottom = 104;
  const level = bottom - ((bottom - top - 6) * j.fill) / 3;
  return (
    <g data-jar={j.label}>
      <rect x={x + 8} y={top} width={44} height={bottom - top} rx={7} className="ob-jar" />
      {j.fill > 0 && <rect x={x + 11} y={level} width={38} height={bottom - level - 3} rx={4} className="ob-fill" data-fill={j.fill} />}
      <rect x={x + 8} y={58} width={44} height={20} className={`ob-band ob-band-${j.band}`} data-band={j.band} />
      {j.lid === 'cork' ? (
        <g data-lid="cork">
          <path d={`M ${x + 14} ${top} Q ${x + 30} ${top - 16} ${x + 46} ${top} Z`} className="ob-cork" />
          {[18, 26, 34, 42].map((dx) => (
            <circle key={dx} cx={x + dx} cy={top - 4} r={1.2} className="ob-cork-dot" />
          ))}
        </g>
      ) : (
        <g data-lid="metal">
          <rect x={x + 6} y={top - 9} width={48} height={9} rx={1.5} className="ob-metal" />
          {[14, 22, 30, 38, 46].map((dx) => (
            <line key={dx} x1={x + dx} y1={top - 8} x2={x + dx} y2={top - 1} className="ob-ridge" />
          ))}
        </g>
      )}
      <text x={x + 30} y={124} textAnchor="middle" className="ob-text">
        {j.label}
      </text>
    </g>
  );
}

function DocIcon({ d, x }: { d: ObsDoc; x: number }) {
  const y = 24;
  const w = 52;
  const h = 64;
  const shape = (() => {
    switch (d.kind) {
      case 'letter':
        return (
          <>
            <rect x={x} y={y + 14} width={w} height={36} className="ob-paper" />
            <path d={`M ${x} ${y + 14} L ${x + w / 2} ${y + 34} L ${x + w} ${y + 14}`} className="ob-ink" />
          </>
        );
      case 'ticket':
        return (
          <>
            <path d={`M ${x} ${y + 16} h ${w} v 10 a 5 5 0 0 0 0 10 v 10 h ${-w} v -10 a 5 5 0 0 0 0 -10 Z`} className="ob-paper" />
            <line x1={x + 36} y1={y + 17} x2={x + 36} y2={y + 45} className="ob-ink ob-dash" />
          </>
        );
      case 'receipt':
        return (
          <>
            <path d={`M ${x + 12} ${y} h 28 v ${h - 6} l -4 6 l -4 -6 l -4 6 l -4 -6 l -4 6 l -4 -6 l -4 6 Z`} className="ob-paper" />
            {[10, 18, 26, 34, 42].map((dy) => (
              <line key={dy} x1={x + 16} y1={y + dy} x2={x + 36} y2={y + dy} className="ob-ink" />
            ))}
          </>
        );
      case 'photo':
        return (
          <>
            <rect x={x} y={y + 8} width={w} height={46} className="ob-paper" />
            <rect x={x + 5} y={y + 13} width={w - 10} height={36} className="ob-ink" />
            <path d={`M ${x + 7} ${y + 47} L ${x + 22} ${y + 28} L ${x + 32} ${y + 40} L ${x + 38} ${y + 33} L ${x + 45} ${y + 47}`} className="ob-ink" />
          </>
        );
      case 'postcard':
        return (
          <>
            <rect x={x} y={y + 12} width={w} height={40} className="ob-paper" />
            <line x1={x + w / 2} y1={y + 16} x2={x + w / 2} y2={y + 48} className="ob-ink" />
            <rect x={x + w - 12} y={y + 15} width={8} height={9} className="ob-ink" />
            {[30, 37, 44].map((dy) => (
              <line key={dy} x1={x + w / 2 + 4} y1={y + dy} x2={x + w - 5} y2={y + dy} className="ob-ink" />
            ))}
          </>
        );
      case 'map':
        return (
          <>
            <rect x={x} y={y + 8} width={w} height={48} className="ob-paper" />
            {[1, 2].map((k) => (
              <line key={k} x1={x + (k * w) / 3} y1={y + 8} x2={x + (k * w) / 3} y2={y + 56} className="ob-ink ob-dash" />
            ))}
            <path d={`M ${x + 5} ${y + 48} L ${x + 18} ${y + 30} L ${x + 30} ${y + 40} L ${x + 46} ${y + 16}`} className="ob-ink" />
          </>
        );
    }
  })();
  return (
    <g data-doc={d.kind} data-stamp={d.stamp ? 1 : 0} data-clip={d.clip ? 1 : 0}>
      {shape}
      {d.stamp && (
        <g className="ob-stamp">
          <circle cx={x + w - 8} cy={y + h - 12} r={9} />
          <circle cx={x + w - 8} cy={y + h - 12} r={5.5} />
        </g>
      )}
      {d.clip && <path d={`M ${x + 8} ${y + 22} v -20 a 4 4 0 0 1 8 0 v 16 a 2 2 0 0 1 -4 0 v -12`} className="ob-clip" />}
      <text x={x + w / 2} y={y + h + 20} textAnchor="middle" className="ob-text">
        {DOC_NAMES[d.kind]}
      </text>
    </g>
  );
}

export function ObsSceneView({ v, label }: { v: ObsSceneVisual; label?: string }) {
  const aria = label ?? describeObsScene(v);
  if (v.scene === 'shelf') {
    const W = v.slots.length * 60;
    return (
      <svg className="viz-obs viz-obs-shelf" viewBox={`0 0 ${W} 134`} role="img" aria-label={aria}>
        <defs>
          <pattern id="ob-stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" className="ob-pat" />
          </pattern>
          <pattern id="ob-dots" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.2" className="ob-pat-dot" />
          </pattern>
        </defs>
        <rect x={0} y={105} width={W} height={6} className="ob-plank" />
        {v.slots.map((j, i) => (j ? <Jar key={i} j={j} x={i * 60} /> : null))}
      </svg>
    );
  }
  if (v.scene === 'desk') {
    const W = v.slots.length * 70 + 8;
    return (
      <svg className="viz-obs viz-obs-desk" viewBox={`0 0 ${W} 124`} role="img" aria-label={aria}>
        <rect x={0} y={4} width={W} height={116} rx={6} className="ob-desk" />
        {v.slots.map((d, i) => (d ? <DocIcon key={i} d={d} x={i * 70 + 13} /> : null))}
      </svg>
    );
  }
  if (v.scene === 'board') {
    const rowH = 24;
    const H = (v.rows.length + 1) * rowH + 14;
    const cols = [10, 66, 196, 248];
    return (
      <svg className="viz-obs viz-obs-board" viewBox={`0 0 340 ${H}`} role="img" aria-label={aria}>
        <rect x={1} y={1} width={338} height={H - 2} rx={6} className="ob-board" />
        {['Time', 'To', 'Plat.', 'Status'].map((h, i) => (
          <text key={h} x={cols[i]} y={rowH - 4} className="ob-board-head">
            {h}
          </text>
        ))}
        {v.rows.map((r, i) => (
          <g key={i} data-row={i}>
            {[r.time, r.to, String(r.platform), r.status].map((t, c) => (
              <text key={c} x={cols[c]} y={(i + 2) * rowH - 4} className="ob-board-text">
                {t}
              </text>
            ))}
          </g>
        ))}
      </svg>
    );
  }
  // route map
  const legendY = 104;
  return (
    <svg className="viz-obs viz-obs-map" viewBox={`0 0 100 ${legendY + v.lines.length * 8 + 2}`} role="img" aria-label={aria}>
      {v.lines.map((l, li) => {
        const off = (li - (v.lines.length - 1) / 2) * 1.6;
        const pts = l.stops.map((s) => `${v.stops[s].x + off},${v.stops[s].y + off}`).join(' ');
        return <polyline key={l.name} points={pts} className="ob-route" strokeDasharray={DASH[l.dash]} data-line={l.name} />;
      })}
      {v.stops.map((s) => (
        <g key={s.name} data-stop={s.name}>
          <circle cx={s.x} cy={s.y} r={2.6} className="ob-stop" />
          <text x={s.x} y={s.y - 4.5} textAnchor="middle" className="ob-stop-name">
            {s.name}
          </text>
        </g>
      ))}
      {v.lines.map((l, li) => (
        <g key={`k${l.name}`}>
          <line x1={4} y1={legendY + li * 8} x2={20} y2={legendY + li * 8} className="ob-route" strokeDasharray={DASH[l.dash]} />
          <text x={24} y={legendY + li * 8 + 2} className="ob-legend">
            {`${l.name} line (${l.dash})`}
          </text>
        </g>
      ))}
    </svg>
  );
}
