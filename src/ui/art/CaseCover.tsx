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

function Chalet() {
  return (
    <g>
      <Sky id="ch" />
      <path d={`M0 120 L80 60 L150 110 L220 50 L300 110 L${W} 70 V${H} H0 Z`} className="cc-mountain" />
      <path d="M60 150 L110 112 L160 150 Z" className="cc-roof" />
      <rect x="74" y="148" width="72" height="32" className="cc-tower" />
      {[86, 110, 134].map((x) => (
        <rect key={x} x={x} y={154} width="12" height="10" className="cc-window" />
      ))}
      <path d="M200 150 l22 -16 l22 16 z" className="cc-roof" />
      <rect x="208" y="148" width="28" height="32" className="cc-tower" />
      <path d={`M0 180 q60 -10 120 0 t120 0 t120 0 V${H} H0 Z`} className="cc-snow" />
      {[
        [170, 172],
        [186, 166],
        [202, 160],
      ].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="5" ry="2.6" className="cc-print" />
      ))}
      {[40, 90, 150, 210, 270, 300].map((x, i) => (
        <circle key={x} cx={x} cy={30 + (i % 3) * 14} r="1.6" className="cc-star" />
      ))}
    </g>
  );
}

function Chess() {
  return (
    <g>
      <rect width={W} height={H} className="cc-wall" />
      <path d={`M0 128 H${W}`} className="cc-line" />
      <rect x="0" y="128" width={W} height="52" className="cc-floor" />
      <g>
        {Array.from({ length: 8 }, (_, r) =>
          Array.from({ length: 8 }, (_, f) => <rect key={`${r}-${f}`} x={118 + f * 11} y={66 + r * 7} width="11" height="7" className={(r + f) % 2 ? 'cc-sq-dark' : 'cc-sq-light'} />),
        )}
      </g>
      <path d="M118 66 h88 v56 h-88 z" className="cc-line" />
      <rect x="60" y="92" width="34" height="30" rx="3" className="cc-tower" />
      <circle cx="77" cy="104" r="9" className="cc-clockface" />
      <path d="M77 104 V98 M77 104 l4 3" className="cc-line" />
      <rect x="228" y="92" width="34" height="30" rx="3" className="cc-tower" />
      <circle cx="245" cy="104" r="9" className="cc-clockface" />
      <path d="M245 104 V98 M245 104 l5 2" className="cc-line" />
      <path d="M20 40 h60 M20 50 h40" className="cc-thin" />
    </g>
  );
}

function Radio() {
  return (
    <g>
      <rect width={W} height={H} className="cc-wall" />
      <rect x="0" y="120" width={W} height="60" className="cc-floor" />
      <path d="M150 120 V70 a18 18 0 0 1 20 0 V120" className="cc-line" />
      <ellipse cx="160" cy="62" rx="16" ry="20" className="cc-mic" />
      <path d="M146 58 h28 M146 66 h28" className="cc-thin" />
      <path d="M140 120 h40" className="cc-line" />
      <g className="cc-onair">
        <rect x="104" y="18" width="112" height="26" rx="6" />
        <text x="160" y="36" textAnchor="middle">
          ON AIR
        </text>
      </g>
      {[30, 46, 62, 78].map((x, i) => (
        <rect key={x} x={x} y={100 - i * 6} width="8" height={20 + i * 6} rx="2" className="cc-bar" />
      ))}
      {[242, 258, 274, 290].map((x, i) => (
        <rect key={x} x={x} y={82 + i * 5} width="8" height={38 - i * 5} rx="2" className="cc-bar" />
      ))}
    </g>
  );
}

function Cruise() {
  return (
    <g>
      <Sky id="cr" />
      <path d={`M0 128 H${W}`} className="cc-wave" />
      <path d={`M0 140 q40 -8 80 0 t80 0 t80 0 t80 0 V${H} H0 Z`} className="cc-sea" />
      <path d="M60 128 h200 l-18 -30 h-164 z" className="cc-tower" />
      <rect x="96" y="76" width="130" height="22" className="cc-carriage" />
      <rect x="120" y="58" width="80" height="18" className="cc-carriage" />
      {[104, 124, 144, 164, 184, 204].map((x) => (
        <rect key={x} x={x} y={82} width="10" height="9" rx="1" className="cc-window" />
      ))}
      <path d="M232 58 v-22 h12 v22 z" className="cc-tower" />
      <circle cx="268" cy="44" r="18" className="cc-clockface" />
      <path d="M268 44 V32 M268 44 l9 5" className="cc-line" />
      <path d="M286 36 a22 22 0 0 0 -8 -14" className="cc-dash" />
    </g>
  );
}

function Hospital() {
  return (
    <g>
      <rect width={W} height={H} className="cc-wall" />
      <path d="M0 40 H320 M0 150 H320" className="cc-thin" />
      <rect x="36" y="86" width="150" height="54" rx="6" className="cc-tower" />
      <rect x="36" y="74" width="46" height="12" rx="4" className="cc-carriage" />
      <path d="M186 140 v-66" className="cc-line" />
      <rect x="170" y="48" width="32" height="26" rx="4" className="cc-pump" />
      <path d="M176 56 h20 M176 62 h14" className="cc-thin" />
      <path d="M186 74 q18 16 6 30 q-10 12 -8 24" className="cc-line" />
      <path d="M232 150 V54 h56 v96 z" className="cc-tower" />
      {[62, 84, 106, 128].map((y) => (
        <path key={y} d={`M232 ${y} h56`} className="cc-thin" />
      ))}
      <path d="M248 36 h24 M260 24 v24" className="cc-cross" />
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
  chalet: Chalet,
  chess: Chess,
  radio: Radio,
  cruise: Cruise,
  hospital: Hospital,
};

export function CaseCover({ id, className }: { id: string; className?: string }) {
  const Art = COVERS[id];
  return (
    <svg className={`case-cover ${className ?? ''}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {Art ? <Art /> : <rect width={W} height={H} className="cc-wall" />}
    </svg>
  );
}
