/**
 * A stack of cubes (E4), drawn from the front-right corner (isometric): the
 * floor plate first, then every cube from the back to the front (sorted by
 * x + y + z), each showing its top, right and front faces — told apart by
 * shading and outline, as in any drawing of solid blocks. The front and right
 * edges of the floor are labelled. The description does not give the
 * heights: reading them is the puzzle.
 */
import type { StackVisual } from '../../engine/types';

const W = 13; // half the width of a cube's top
const H = 7.5; // half its height

export function StackView({ v, label }: { v: StackVisual; label?: string }) {
  const rows = v.heights.length;
  const cols = v.heights[0].length;
  const P = (x: number, y: number, z: number) => [(x - y) * W, (x + y) * H - z * 2 * H] as const;
  const maxZ = Math.max(1, ...v.heights.flat());
  const minX = -rows * W - 4;
  const maxX = cols * W + 4;
  const minY = -maxZ * 2 * H - 4;
  const maxY = (rows + cols) * H + 14;
  const poly = (pts: (readonly [number, number])[]) => pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
  const cubes: [number, number, number][] = [];
  v.heights.forEach((row, y) => row.forEach((n, x) => Array.from({ length: n }, (_, z) => cubes.push([x, y, z]))));
  cubes.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  return (
    <svg
      className="viz-stack"
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      role="img"
      aria-label={label ?? `A stack of cubes on a ${cols} × ${rows} floor, seen from the front-right corner. Every cube rests on the floor or on another cube.`}
    >
      {v.heights.map((row, y) => row.map((_, x) => <polygon key={`f${x},${y}`} points={poly([P(x, y, 0), P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x, y + 1, 0)])} className="st-floor" />))}
      <text x={P(cols / 2, rows, 0)[0] - 4} y={P(cols / 2, rows, 0)[1] + 9} textAnchor="middle" className="st-label">
        FRONT
      </text>
      <text x={P(cols, rows / 2, 0)[0] + 4} y={P(cols, rows / 2, 0)[1] + 9} textAnchor="middle" className="st-label">
        RIGHT
      </text>
      {cubes.map(([x, y, z]) => (
        <g key={`${x},${y},${z}`} className="st-cube" data-cube={`${x},${y},${z}`}>
          <polygon points={poly([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)])} className="st-south" />
          <polygon points={poly([P(x + 1, y, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1)])} className="st-east" />
          <polygon points={poly([P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)])} className="st-top" />
        </g>
      ))}
    </svg>
  );
}
