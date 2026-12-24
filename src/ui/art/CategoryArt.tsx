/**
 * One small original illustration per Endless category (Phase 6a), drawn in
 * the category's accent with fine strokes. Decorative: the card's heading
 * names the category.
 */
import type { ReactElement } from 'react';
import type { Category } from '../../engine/types';

const W = 120;
const H = 72;

function Visual() {
  // a 3 × 3 matrix whose last cell waits for its answer
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return (
    <g>
      {cells.map((i) => {
        const x = 30 + (i % 3) * 20;
        const y = 8 + Math.floor(i / 3) * 20;
        return (
          <g key={i}>
            <rect x={x} y={y} width="17" height="17" rx="3" className={i === 8 ? 'ca-dash' : 'ca-line'} />
            {i !== 8 &&
              (i % 3 === 0 ? (
                <circle cx={x + 8.5} cy={y + 8.5} r={2 + Math.floor(i / 3) * 1.5} className="ca-fill" />
              ) : i % 3 === 1 ? (
                <path d={`M${x + 8.5} ${y + 3.5} l5 9 h-10 z`} className={Math.floor(i / 3) === 1 ? 'ca-fill' : 'ca-line'} />
              ) : (
                <rect x={x + 4} y={y + 4} width="9" height="9" className={Math.floor(i / 3) === 2 ? 'ca-fill' : 'ca-line'} />
              ))}
          </g>
        );
      })}
      <text x="78.5" y="57" textAnchor="middle" className="ca-text">
        ?
      </text>
    </g>
  );
}

function Fluid() {
  // a rule applied twice: one dot, two dots, then four
  return (
    <g>
      {[8, 48, 88].map((x, k) => (
        <g key={x}>
          <rect x={x} y="20" width="26" height="32" rx="5" className="ca-line" />
          {Array.from({ length: 2 ** k }, (_, j) => (
            <circle key={j} cx={x + 7 + (j % 2) * 12} cy={28 + Math.floor(j / 2) * 9 + (k === 0 ? 8 : 0)} r="3" className="ca-fill" transform={k === 0 ? 'translate(6 0)' : undefined} />
          ))}
        </g>
      ))}
      <path d="M36 36 h9 m-3 -3 l3 3 l-3 3 M76 36 h9 m-3 -3 l3 3 l-3 3" className="ca-line" />
    </g>
  );
}

function Logic() {
  // a deduction grid with ticks and crosses
  const marks = ['x', 'v', 'x', ' ', 'v', 'x', 'x', 'x', 'x', 'x', ' ', 'v', ' ', 'x', 'v', 'x'];
  return (
    <g>
      {marks.map((m, i) => {
        const x = 30 + (i % 4) * 15;
        const y = 6 + Math.floor(i / 4) * 15;
        return (
          <g key={i}>
            <rect x={x} y={y} width="15" height="15" className="ca-thin" />
            {m === 'x' && <path d={`M${x + 4} ${y + 4} l7 7 m0 -7 l-7 7`} className="ca-dim" />}
            {m === 'v' && <path d={`M${x + 3.5} ${y + 8} l3 3 l5 -6`} className="ca-bold" />}
          </g>
        );
      })}
      <path d="M30 6 v60 M30 6 h60" className="ca-line" />
    </g>
  );
}

function Lateral() {
  // a path that leaves the box through the one gap nobody looks at
  return (
    <g>
      <path d="M38 12 h44 v48 h-44 v-20 M38 30 v-18" className="ca-line" />
      <path d="M52 50 q8 -18 -2 -26 q-8 -6 -6 4 q2 10 -16 12 q-12 1 -18 6" className="ca-dash" />
      <circle cx="10" cy="46" r="3.5" className="ca-fill" />
      <circle cx="52" cy="50" r="3" className="ca-line" />
      <path d="M96 22 a8 8 0 1 1 8 0 v5 h-8 z M97 31 h6" className="ca-line" />
    </g>
  );
}

function Riddle() {
  // matchsticks spelling an equation with one stick to move
  const stick = (x1: number, y1: number, x2: number, y2: number, k: number, lifted = false) => (
    <g key={k} className={lifted ? 'ca-lifted' : undefined}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="ca-stick" />
      <circle cx={x2} cy={y2} r="2.6" className="ca-fill" />
    </g>
  );
  return (
    <g>
      {stick(18, 52, 18, 22, 1)}
      {stick(30, 37, 46, 37, 2)}
      {stick(38, 52, 38, 22, 3)}
      {stick(58, 32, 74, 32, 4)}
      {stick(58, 42, 74, 42, 5)}
      {stick(86, 52, 86, 22, 6)}
      {stick(96, 52, 104, 18, 7, true)}
    </g>
  );
}

function Spatial() {
  // an isometric cube and the arrow of a quarter turn
  return (
    <g>
      <path d="M60 10 l24 12 v26 l-24 12 l-24 -12 v-26 z" className="ca-line" />
      <path d="M36 22 l24 12 l24 -12 M60 34 v26" className="ca-line" />
      <path d="M60 10 l24 12 l-24 12 l-24 -12 z" className="ca-face-top" />
      <path d="M84 22 v26 l-24 12 v-26 z" className="ca-face-right" />
      <circle cx="49" cy="41" r="3" className="ca-fill" />
      <path d="M93 16 a34 34 0 0 1 4 30 m0 0 l-5 -4 m5 4 l2 -6" className="ca-dash" />
    </g>
  );
}

function Observation() {
  // an eye over a scene of dots, one of them circled
  return (
    <g>
      <path d="M30 26 q30 -26 60 0 q-30 26 -60 0 z" className="ca-line" />
      <circle cx="60" cy="26" r="8" className="ca-line" />
      <circle cx="60" cy="26" r="3.5" className="ca-fill" />
      {[
        [26, 58],
        [44, 54],
        [60, 62],
        [78, 55],
        [94, 60],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.5" className={i === 3 ? 'ca-fill' : 'ca-dim-fill'} />
      ))}
      <circle cx="78" cy="55" r="7" className="ca-dash" />
    </g>
  );
}

const ART: Partial<Record<Category, () => ReactElement>> = {
  visual: Visual,
  fluid: Fluid,
  logic: Logic,
  lateral: Lateral,
  riddle: Riddle,
  spatial: Spatial,
  observation: Observation,
};

export function CategoryArt({ category }: { category: Category }) {
  const Art = ART[category];
  if (!Art) return null;
  return (
    <svg className="category-art" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      <Art />
    </svg>
  );
}
