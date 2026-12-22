/** SVG scenes for the Chance room: doors, dice, special dice, cards, coins, children, colour picks. */
import type { ChanceVisual } from '../../engine/types';
import { describeChance } from '../../engine/chance/describe';

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
const SUIT_GLYPH = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' } as const;

function Die({ x, y, face, label }: { x: number; y: number; face: number | null; label?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-14} y={-14} width={28} height={28} rx={5} className="ch-die" />
      {face === null ? (
        <text y={5} textAnchor="middle" className="ch-q">
          ?
        </text>
      ) : (
        PIPS[face]?.map(([px, py], k) => <circle key={k} cx={px * 7} cy={py * 7} r={2.6} className="ch-pip" />)
      )}
      {label && (
        <text y={26} textAnchor="middle" className="ch-label">
          {label}
        </text>
      )}
    </g>
  );
}

export function ChanceView({ v, size = 'lg', label }: { v: ChanceVisual; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }) {
  const desc = label ?? describeChance(v);
  let w = 200;
  let h = 70;
  let body: React.ReactNode = null;
  switch (v.scene) {
    case 'doors': {
      w = Math.max(160, v.n * 34 + 16);
      h = 78;
      body = Array.from({ length: v.n }, (_, k) => {
        const x = 8 + k * 34;
        const open = v.open.includes(k);
        return (
          <g key={k}>
            <rect x={x} y={10} width={26} height={44} rx={2} className={open ? 'ch-door is-open' : 'ch-door'} />
            {open ? (
              <path d={`M${x + 7} ${30}l12 12m0 -12l-12 12`} className="ch-empty" />
            ) : (
              <circle cx={x + 20} cy={34} r={1.6} className="ch-knob" />
            )}
            <text x={x + 13} y={68} textAnchor="middle" className="ch-label">
              {k + 1}
            </text>
            {k === v.picked && <path d={`M${x + 13} 2l-5 -0 5 6 5 -6z`} className="ch-pick" />}
          </g>
        );
      });
      break;
    }
    case 'dice':
      w = Math.max(90, v.dice.length * 44 + 10);
      h = 62;
      body = v.dice.map((d, k) => <Die key={k} x={26 + k * 44} y={24} face={d.face} label={d.label} />);
      break;
    case 'special-dice':
      w = 240;
      h = 30 + v.dice.length * 26;
      body = v.dice.map((d, k) => (
        <g key={k} transform={`translate(0 ${14 + k * 26})`}>
          <text x={4} y={12} className="ch-label is-left">
            {d.name}
          </text>
          {d.faces.map((f, j) => (
            <g key={j} transform={`translate(${70 + j * 27} 0)`}>
              <rect x={0} y={-2} width={22} height={20} rx={4} className="ch-die" />
              <text x={11} y={12} textAnchor="middle" className="ch-face">
                {f}
              </text>
            </g>
          ))}
        </g>
      ));
      break;
    case 'cards':
      w = Math.max(90, (v.cards.length + v.hidden) * 46 + 12);
      h = 74;
      body = [
        ...v.cards.map((c, k) => (
          <g key={`c${k}`} transform={`translate(${10 + k * 46} 8)`}>
            <rect width={38} height={56} rx={4} className="ch-card" />
            <text x={6} y={16} className={`ch-card-text${c.suit === 'hearts' || c.suit === 'diamonds' ? ' is-red' : ''}`}>
              {c.rank}
            </text>
            <text x={19} y={42} textAnchor="middle" className={`ch-suit${c.suit === 'hearts' || c.suit === 'diamonds' ? ' is-red' : ''}`}>
              {SUIT_GLYPH[c.suit]}
            </text>
          </g>
        )),
        ...Array.from({ length: v.hidden }, (_, k) => (
          <g key={`h${k}`} transform={`translate(${10 + (v.cards.length + k) * 46} 8)`}>
            <rect width={38} height={56} rx={4} className="ch-card is-back" />
            <path d="M6 6h26v44H6z" className="ch-back-pattern" />
          </g>
        )),
      ];
      break;
    case 'coins':
      w = Math.max(...v.rows.map((r) => r.coins.length)) * 30 + 50;
      h = v.rows.length * 34 + 8;
      body = v.rows.map((r, k) => (
        <g key={k} transform={`translate(0 ${8 + k * 34})`}>
          <text x={4} y={18} className="ch-label is-left">
            {r.label}
          </text>
          {r.coins.map((c, j) => (
            <g key={j} transform={`translate(${52 + j * 30} 13)`}>
              <circle r={12} className="ch-coin" />
              <text y={4.5} textAnchor="middle" className="ch-face">
                {c ?? '?'}
              </text>
            </g>
          ))}
        </g>
      ));
      break;
    case 'children':
      w = 170;
      h = 84;
      body = v.kids.map((k, j) => (
        <g key={j} transform={`translate(${45 + j * 80} 8)`}>
          <circle cy={12} r={10} className="ch-head" />
          <path d="M-14 50q0 -24 14 -24t14 24z" className="ch-body" />
          <text y={36} textAnchor="middle" className="ch-q">
            {k.known ? '' : '?'}
          </text>
          <text y={64} textAnchor="middle" className="ch-label">
            {k.label}
          </text>
          {k.known && (
            <text y={76} textAnchor="middle" className="ch-label">
              {k.known}
            </text>
          )}
        </g>
      ));
      break;
    case 'colours':
      w = Math.max(v.people, v.colours) * 22 + 20;
      h = 70;
      body = [
        ...Array.from({ length: v.people }, (_, k) => (
          <g key={`p${k}`} transform={`translate(${16 + k * 22} 6)`}>
            <circle cy={6} r={5} className="ch-head" />
            <path d="M-7 26q0 -12 7 -12t7 12z" className="ch-body" />
          </g>
        )),
        ...Array.from({ length: v.colours }, (_, k) => <rect key={`c${k}`} x={8 + k * 22} y={44} width={16} height={16} rx={3} className={`ch-swatch sw-${k % 8}`} />),
      ];
      break;
  }
  return (
    // sized by content (about 1.7 px per unit), so one card or two dice do not balloon
    <svg viewBox={`0 0 ${w} ${h}`} className={`viz viz-${size} viz-chance`} style={{ width: `min(100%, ${Math.round(w * 1.7)}px)` }} role="img" aria-label={desc}>
      {body}
    </svg>
  );
}
