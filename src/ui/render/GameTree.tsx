/**
 * A small game tree (G3). Decision nodes are circles with the mover's
 * initial (and name in the description); moves are labelled lines; leaves
 * show both payoffs. Centipede games run along one line with each "Take"
 * dropping below. In the answer, the chosen move at each node is drawn
 * heavier and doubled, with a tick — shape and text, not colour.
 */
import type { GameTreeNodeV, GameTreeVisual } from '../../engine/types';
import { describeTree } from '../../engine/games/describe';

interface Placed {
  n: GameTreeNodeV;
  x: number;
  y: number;
}

function layout(v: GameTreeVisual): { nodes: Placed[]; edges: { a: Placed; b: Placed; label: string; chosen: boolean; id: string }[]; w: number; h: number } {
  const nodes: Placed[] = [];
  const edges: { a: Placed; b: Placed; label: string; chosen: boolean; id: string }[] = [];
  if (v.layout === 'line') {
    let n: GameTreeNodeV = v.root;
    let i = 0;
    let prev: Placed | null = null;
    let prevLabel = '';
    while (n) {
      const here: Placed = { n, x: i, y: 0 };
      nodes.push(here);
      if (prev) edges.push({ a: prev, b: here, label: prevLabel, chosen: v.chosen?.[prev.n.id] === 1, id: `${prev.n.id}-p` });
      if (!n.moves) break;
      const take: Placed = { n: n.moves[0].to, x: i, y: 1 };
      nodes.push(take);
      edges.push({ a: here, b: take, label: n.moves[0].action, chosen: v.chosen?.[n.id] === 0, id: `${n.id}-t` });
      prev = here;
      prevLabel = n.moves[1].action;
      n = n.moves[1].to;
      i++;
    }
    return { nodes, edges, w: i + 1, h: 2 };
  }
  let leaf = 0;
  let depth = 0;
  const place = (n: GameTreeNodeV, d: number): Placed => {
    depth = Math.max(depth, d);
    if (!n.moves) {
      const p = { n, x: leaf++, y: d };
      nodes.push(p);
      return p;
    }
    const kids = n.moves.map((m) => place(m.to, d + 1));
    const p = { n, x: (kids[0].x + kids[kids.length - 1].x) / 2, y: d };
    nodes.push(p);
    kids.forEach((k, i) => edges.push({ a: p, b: k, label: n.moves![i].action, chosen: v.chosen?.[n.id] === i, id: `${n.id}-${i}` }));
    return p;
  };
  place(v.root, 0);
  return { nodes, edges, w: leaf, h: depth + 1 };
}

export function GameTree({ v, label }: { v: GameTreeVisual; label?: string }) {
  const { nodes, edges, w, h } = layout(v);
  const line = v.layout === 'line';
  const DX = line ? 100 : 80;
  const DY = line ? 92 : 88;
  const X = (x: number) => 46 + x * DX;
  const Y = (y: number) => 30 + y * DY;
  const W = 92 + (w - 1) * DX;
  const H = 70 + (h - 1) * DY;
  const initial = (p: 0 | 1) => v.players[p].replace(/^The /, '').charAt(0).toUpperCase();
  return (
    <svg className="viz-tree" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label ?? describeTree(v)} style={{ maxWidth: `${Math.min(W * 1.1, 760)}px` }}>
      {edges.map((e) => {
        const [x1, y1, x2, y2] = [X(e.a.x), Y(e.a.y), X(e.b.x), Y(e.b.y)];
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        return (
          <g key={e.id} className={`gt-edge${e.chosen ? ' is-chosen' : ''}`} data-edge={e.id}>
            {e.chosen && <line x1={x1} y1={y1} x2={x2} y2={y2} className="gt-halo" />}
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            <text x={line && y1 === y2 ? mx : mx + (x2 < x1 ? -6 : 6)} y={line && y1 === y2 ? my - 8 : my} textAnchor={line && y1 === y2 ? 'middle' : x2 < x1 ? 'end' : 'start'} className="gt-action">
              {e.label}
              {e.chosen ? ' ✓' : ''}
            </text>
          </g>
        );
      })}
      {nodes.map((p) =>
        p.n.payoff ? (
          <g key={p.n.id} className="gt-leaf" data-leaf={p.n.id}>
            <rect x={X(p.x) - 34} y={Y(p.y) - 15} width={68} height={30} rx={6} />
            <text x={X(p.x)} y={Y(p.y) + 5} textAnchor="middle">
              {p.n.payoff[0]}, {p.n.payoff[1]}
            </text>
          </g>
        ) : (
          <g key={p.n.id} className="gt-node" data-node={p.n.id}>
            <circle cx={X(p.x)} cy={Y(p.y)} r={16} />
            <text x={X(p.x)} y={Y(p.y) + 5} textAnchor="middle">
              {initial(p.n.player!)}
            </text>
          </g>
        ),
      )}
    </svg>
  );
}
