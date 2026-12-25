/** "Show me" for grid walks: the walker follows the route while each instruction lights up. */
import type { Puzzle } from '../../engine/types';
import { PathGrid } from '../render/VisualView';
import type { Show, ShowFrame } from './types';

type Step = { kind: 'F' | 'B'; n: number } | { kind: 'L' | 'R' | 'U' };
interface Hidden {
  steps: Step[];
  start: [number, number];
  facing: number;
}

export function pathShow(p: Puzzle): Show | null {
  const h = p.hidden as unknown as Hidden;
  const list = p.display.blocks[0];
  if (p.interaction.type !== 'cell' || p.interaction.base.kind !== 'path-grid' || list.type !== 'list') return null;
  const base = p.interaction.base;
  const lines = list.items;
  const name = (x: number, y: number) => `${String.fromCharCode(65 + x)}${y + 1}`;
  const COMPASS = ['north', 'east', 'south', 'west'];

  let [x, y] = h.start;
  let heading = h.facing * 90;
  const facing = () => COMPASS[(((heading / 90) % 4) + 4) % 4];
  const frames: ShowFrame[] = [{ caption: `Start at ${name(x, y)}, facing ${facing()}.`, step: 0, state: [x, y, heading] }];
  h.steps.forEach((s, i) => {
    let then: string;
    if (s.kind === 'F' || s.kind === 'B') {
      const a = (heading * Math.PI) / 180;
      const k = s.kind === 'F' ? s.n : -s.n;
      // north is up, and y grows downwards
      x += Math.round(Math.sin(a)) * k;
      y -= Math.round(Math.cos(a)) * k;
      then = i === h.steps.length - 1 ? `The walk ends at ${name(x, y)}` : `The walker is at ${name(x, y)}`;
    } else {
      heading += s.kind === 'L' ? -90 : s.kind === 'R' ? 90 : 180;
      then = `The walker faces ${facing()}`;
    }
    frames.push({
      caption: `Instruction ${i + 1} of ${h.steps.length}: ${lines[i]} ${then}${i === h.steps.length - 1 && s.kind !== 'F' && s.kind !== 'B' ? `, and the walk ends at ${name(x, y)}` : ''}.`,
      step: i + 1,
      state: [x, y, heading],
    });
  });

  // the same measures as the grid drawing under it
  const u = 16;
  const off = base.labels ? 12 : 2;
  const [W, H] = [base.cols * u + off + 2, base.rows * u + off + 2];
  const X = (v: number) => +(off + v * u + u / 2).toFixed(2);
  return {
    frames,
    draw: ({ i, t, state: [px, py, turn] }) => {
      const trail = [...frames.slice(0, i + (t >= 1 ? 1 : 0)).map((f) => f.state), [px, py]];
      const end = i === frames.length - 1 && t >= 1;
      return (
        <div className="sm-walk">
          <div className="sm-layers">
            <PathGrid v={base} size="md" />
            <svg viewBox={`0 0 ${W} ${H}`} className="viz viz-md sm-over">
              <polyline points={trail.map((q) => `${X(q[0])},${X(q[1])}`).join(' ')} className="grid-path" />
              {end && <rect x={X(px) - u / 2 + 0.8} y={X(py) - u / 2 + 0.8} width={u - 1.6} height={u - 1.6} className="grid-end" data-end />}
              <g transform={`translate(${X(px)} ${X(py)}) rotate(${turn.toFixed(1)})`} className="sm-token" data-x={px} data-y={py}>
                <circle r={u * 0.32} />
                <path d="M0,-4.4 L3.4,2.6 L0,1 L-3.4,2.6 Z" />
              </g>
            </svg>
          </div>
          <ol className="sm-lines">
            {lines.map((line, k) => (
              <li key={k} value={k + 1} className={`${k === i - 1 ? 'is-now' : k < i - 1 ? 'is-done' : ''}${Math.abs(k - Math.max(1, Math.min(lines.length - 2, i - 1))) <= 1 ? ' is-near' : ''}`}>
                {line}
              </li>
            ))}
          </ol>
        </div>
      );
    },
  };
}
