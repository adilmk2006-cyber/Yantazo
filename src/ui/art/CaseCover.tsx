/**
 * Original covers for the six case files (Phase 6c): the setting only — a
 * lighthouse on a tidal rock, a gallery gala, a theatre stage, an
 * observatory under meteors, a night train, a glasshouse. Spoiler rule: no
 * cover shows a person, a weapon, a method or a clue; each is a place at
 * night. Decorative; the card's heading names the case.
 */
import type { ReactElement } from 'react';

const W = 320;
const H = 180;

function Sky({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`cc-sky-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--bg)" />
          <stop offset="1" stopColor="var(--panel-2)" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#cc-sky-${id})`} />
      {[
        [24, 20],
        [70, 34],
        [120, 14],
        [180, 28],
        [236, 18],
        [290, 40],
        [150, 48],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.4 : 0.9} className="cc-star" />
      ))}
    </>
  );
}

function Lighthouse() {
  return (
    <g>
      <Sky id="lh" />
      <path d={`M0 150 q40 -8 80 0 t80 0 t80 0 t80 0 V${H} H0 Z`} className="cc-sea" />
      <path d="M0 160 q40 -6 80 0 t80 0 t80 0 t80 0" className="cc-wave" />
      <path d="M150 150 l18 -22 h52 l26 22 z" className="cc-rock" />
      <path d="M182 128 l6 -70 h16 l6 70 z" className="cc-tower" />
      <path d="M186 98 h20 M184 116 h24" className="cc-line" />
      <rect x="185" y="46" width="22" height="12" rx="2" className="cc-lamp" />
      <path d="M180 46 l16 -10 l16 10 z" className="cc-roof" />
      <path d="M207 52 L320 34 V68 Z" className="cc-beam" />
      <path d="M110 150 q20 -4 40 0" className="cc-wave" />
    </g>
  );
}

function Gallery() {
  return (
    <g>
      <rect width={W} height={H} className="cc-wall" />
      <path d={`M0 140 H${W}`} className="cc-line" />
      <rect x="0" y="140" width={W} height="40" className="cc-floor" />
      {[
        [34, 50, 64, 52],
        [124, 40, 72, 66],
        [222, 54, 60, 46],
      ].map(([x, y, w, h], i) => (
        <g key={i}>
          <rect x={x} y={y} width={w} height={h} className="cc-frame" />
          <rect x={x + 6} y={y + 6} width={w - 12} height={h - 12} className="cc-canvas" />
          <path d={`M${x + w / 2 - 8} ${y - 12} l8 -10 l8 10`} className="cc-thin" />
          <path d={`M${x + w / 2 - 14} ${y + h + 26} h28`} className="cc-thin" />
        </g>
      ))}
      <path d="M160 0 v12" className="cc-thin" />
      <path d="M146 12 h28 l-6 10 h-16 z" className="cc-lamp" />
      {[150, 160, 170].map((x) => (
        <circle key={x} cx={x} cy="26" r="2" className="cc-glint" />
      ))}
    </g>
  );
}

function Theatre() {
  return (
    <g>
      <rect width={W} height={H} className="cc-wall" />
      <path d="M0 0 h70 q-10 70 6 150 H0 Z" className="cc-curtain" />
      <path d={`M${W} 0 h-70 q10 70 -6 150 H${W} Z`} className="cc-curtain" />
      <path d="M0 0 H320 V18 q-160 16 -320 0 Z" className="cc-valance" />
      <path d="M40 150 H280 L300 180 H20 Z" className="cc-stage" />
      <path d="M160 18 L120 150 H200 Z" className="cc-beam" />
      <ellipse cx="160" cy="150" rx="44" ry="6" className="cc-pool" />
      {[100, 130, 160, 190, 220].map((x) => (
        <path key={x} d={`M${x} 166 a6 6 0 0 1 12 0`} className="cc-thin" />
      ))}
    </g>
  );
}

function Observatory() {
  return (
    <g>
      <Sky id="ob" />
      {[
        [60, 22, 30],
        [130, 10, 22],
        [250, 30, 26],
      ].map(([x, y, l], i) => (
        <path key={i} d={`M${x} ${y} l${l} ${l * 0.55}`} className="cc-meteor" />
      ))}
      <path d={`M0 150 L70 104 L120 130 L180 92 L250 132 L320 112 V${H} H0 Z`} className="cc-mountain" />
      <path d="M150 112 a28 28 0 0 1 56 0 z" className="cc-dome" />
      <rect x="146" y="112" width="64" height="22" className="cc-tower" />
      <path d="M176 84 l12 26 M182 84 l12 26" className="cc-slit" />
      <rect x="168" y="120" width="8" height="10" className="cc-lamp" />
    </g>
  );
}

function NightTrain() {
  return (
    <g>
      <Sky id="nt" />
      <circle cx="262" cy="40" r="16" className="cc-moon" />
      <circle cx="270" cy="36" r="14" className="cc-moon-cut" />
      <path d={`M0 128 L60 96 L110 120 L170 90 L230 118 L320 98 V140 H0 Z`} className="cc-mountain" />
      <path d={`M0 156 H${W}`} className="cc-line" />
      <path d={`M0 162 H${W}`} className="cc-thin" />
      {[10, 112, 214].map((x) => (
        <g key={x}>
          <rect x={x} y="122" width="96" height="30" rx="4" className="cc-carriage" />
          {[0, 1, 2, 3].map((k) => (
            <rect key={k} x={x + 10 + k * 21} y="129" width="13" height="9" rx="1.5" className={k === 2 && x === 112 ? 'cc-window is-dark' : 'cc-window'} />
          ))}
          <circle cx={x + 18} cy="154" r="4" className="cc-wheel" />
          <circle cx={x + 78} cy="154" r="4" className="cc-wheel" />
        </g>
      ))}
    </g>
  );
}

function Glasshouse() {
  return (
    <g>
      <Sky id="gh" />
      <path d="M40 150 V92 Q160 18 280 92 V150 Z" className="cc-glass" />
      <path d="M40 92 Q160 18 280 92" className="cc-line" />
      {[70, 100, 130, 160, 190, 220, 250].map((x) => (
        <path key={x} d={`M${x} 150 V${92 - (1 - Math.abs(x - 160) / 120) * 52}`} className="cc-thin" />
      ))}
      <path d="M40 120 H280" className="cc-thin" />
      {[
        [84, 150, 26],
        [140, 150, 38],
        [210, 150, 30],
      ].map(([x, y, h], i) => (
        <g key={i}>
          <path d={`M${x} ${y} V${y - h}`} className="cc-stem" />
          <path d={`M${x} ${y - h} q-14 -4 -18 8 q12 0 18 -8 q14 -4 18 8 q-12 0 -18 -8`} className="cc-leaf" />
          <path d={`M${x} ${y - h * 0.55} q-10 -2 -14 6 q8 0 14 -6`} className="cc-leaf" />
        </g>
      ))}
      <path d={`M0 150 H${W}`} className="cc-line" />
    </g>
  );
}

const COVERS: Record<string, () => ReactElement> = {
  lighthouse: Lighthouse,
  gallery: Gallery,
  theatre: Theatre,
  observatory: Observatory,
  nighttrain: NightTrain,
  glasshouse: Glasshouse,
};

export function CaseCover({ id, className }: { id: string; className?: string }) {
  const Art = COVERS[id];
  return (
    <svg className={`case-cover ${className ?? ''}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {Art ? <Art /> : <rect width={W} height={H} className="cc-wall" />}
    </svg>
  );
}
