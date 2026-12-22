/**
 * Illustrations for the Curiosity Wing room cards: a small scene per room,
 * drawn in the room's accent colour (`--cat`). Decorative — the card's text
 * names the room and lists its families — so hidden from screen readers.
 */
import type { WingCategory } from '../../engine/types';

const ART: Record<WingCategory, React.ReactNode> = {
  // a corner of a sudoku beside a shaded nonogram strip
  grids: (
    <>
      <rect x={8} y={8} width={60} height={60} rx={3} className="ra-panel" />
      {[1, 2].map((k) => (
        <g key={k}>
          <line x1={8 + 20 * k} y1={8} x2={8 + 20 * k} y2={68} className="ra-thin" />
          <line x1={8} y1={8 + 20 * k} x2={68} y2={8 + 20 * k} className="ra-thin" />
        </g>
      ))}
      {[
        [18, 21, '5'],
        [58, 21, '3'],
        [38, 41, '9'],
        [18, 61, '7'],
        [58, 61, '1'],
      ].map(([x, y, t]) => (
        <text key={`${x}${y}`} x={x} y={y} className="ra-digit">
          {t}
        </text>
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={82 + (i % 3) * 13} y={14 + Math.floor(i / 3) * 13} width={11} height={11} rx={1.5} className={[0, 2, 4, 5].includes(i) ? 'ra-fill' : 'ra-panel'} />
      ))}
      <text x={102} y={58} className="ra-small">
        1 1 · 2
      </text>
    </>
  ),
  // two dice and a door left ajar
  chance: (
    <>
      <rect x={10} y={30} width={26} height={26} rx={5} className="ra-panel" transform="rotate(-12 23 43)" />
      {[
        [17, 37],
        [23, 43],
        [29, 49],
      ].map(([x, y]) => (
        <circle key={`${x}`} cx={x} cy={y} r={2.4} className="ra-dot" transform="rotate(-12 23 43)" />
      ))}
      <rect x={40} y={38} width={24} height={24} rx={5} className="ra-panel" transform="rotate(9 52 50)" />
      {[
        [46, 44],
        [58, 44],
        [46, 56],
        [58, 56],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={2.2} className="ra-dot" transform="rotate(9 52 50)" />
      ))}
      <rect x={78} y={8} width={34} height={58} rx={2} className="ra-frame" />
      <path d="M78 8 L100 14 V72 L78 66 Z" className="ra-fill" />
      <circle cx={96} cy={41} r={1.8} className="ra-knob" />
      <text x={95} y={30} className="ra-mark">
        ?
      </text>
    </>
  ),
  // a cipher wheel and a coded word
  codes: (
    <>
      <circle cx={36} cy={38} r={28} className="ra-panel" />
      <circle cx={36} cy={38} r={17} className="ra-ring" />
      {'ABCDEFGH'.split('').map((c, i) => {
        const a = ((i * 45 - 90) * Math.PI) / 180;
        return (
          <text key={c} x={36 + 23 * Math.cos(a)} y={38 + 23 * Math.sin(a)} className="ra-tiny">
            {c}
          </text>
        );
      })}
      {'DEFGHIJK'.split('').map((c, i) => {
        const a = ((i * 45 - 90) * Math.PI) / 180;
        return (
          <text key={c} x={36 + 11 * Math.cos(a)} y={38 + 11 * Math.sin(a)} className="ra-tiny ra-accent">
            {c}
          </text>
        );
      })}
      {'KHOOR'.split('').map((c, i) => (
        <g key={i}>
          <text x={78 + i * 9} y={30} className="ra-code">
            {c}
          </text>
          <line x1={74 + i * 9} y1={44} x2={82 + i * 9} y2={44} className="ra-thin" />
        </g>
      ))}
      <text x={96} y={60} className="ra-small">
        A → D
      </text>
    </>
  ),
  // the house you draw without lifting the pen, beside a bridge over water
  curios: (
    <>
      <path d="M10 66 H50 V34 H10 Z M10 66 L50 34 M10 34 L50 66 M10 34 L30 12 L50 34" className="ra-stroke" />
      {[
        [10, 66],
        [50, 66],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={4} className="ra-odd" />
      ))}
      <path d="M62 50 Q90 40 118 50 V72 H62 Z" className="ra-water" />
      <path d="M66 48 Q90 30 114 48" className="ra-bridge" />
      {[72, 81, 90, 99, 108].map((x) => (
        <line key={x} x1={x} y1={42 - (x === 90 ? 3 : x === 81 || x === 99 ? 2 : 0)} x2={x} y2={48} className="ra-thin" />
      ))}
    </>
  ),
  // three heaps of counters (a take-away game)
  games: (
    <>
      {[
        [22, 3],
        [58, 5],
        [94, 4],
      ].map(([x, n]) =>
        Array.from({ length: n }, (_, k) => <circle key={`${x}-${k}`} cx={x + (k % 2 ? 6 : -6) * (k > 0 ? 1 : 0)} cy={62 - k * 10} r={7} className={k === n - 1 ? 'ra-fill' : 'ra-panel'} />),
      )}
    </>
  ),
};

export function RoomArt({ room }: { room: WingCategory }) {
  return (
    <svg viewBox="0 0 124 76" className="room-art" aria-hidden focusable="false">
      {ART[room]}
    </svg>
  );
}
