/**
 * An icon array (W13): one icon per individual. The shape says whether it
 * set the alarm off (triangle) or not (circle); the fill says whether it is
 * real (filled) or not (hollow); colour repeats both — never colour alone.
 * A legend with the counts sits underneath.
 */
import type { IconArrayVisual } from '../../engine/types';
import { describeIconArray } from '../../engine/chance/describe';
import { num } from '../../engine/chance/baserate';

const KINDS = [
  { ch: 'H', cls: 'ia-hit', key: 'hit' },
  { ch: 'M', cls: 'ia-miss', key: 'miss' },
  { ch: 'F', cls: 'ia-false', key: 'false' },
  { ch: 'Q', cls: 'ia-quiet', key: 'quiet' },
] as const;

/** One icon centred on (x, y), drawn in a 10 × 10 cell. */
function Glyph({ ch, x = 0, y = 0 }: { ch: string; x?: number; y?: number }) {
  if (ch === 'H' || ch === 'F') return <path d={`M${x},${y - 4} L${x + 4},${y + 3.4} L${x - 4},${y + 3.4} Z`} className={ch === 'H' ? 'ia-hit' : 'ia-false'} />;
  if (ch === 'M') return <circle cx={x} cy={y} r={3.6} className="ia-miss" />;
  return <circle cx={x} cy={y} r={2.4} className="ia-quiet" />;
}

export function IconArrayView({ v, label }: { v: IconArrayVisual; label?: string }) {
  const icons = [...v.icons];
  const rows = Math.ceil(icons.length / v.cols);
  const per = v.cols <= 10 ? 26 : v.cols <= 25 ? 17 : 12;
  const count = (ch: string) => icons.filter((x) => x === ch).length;
  return (
    <figure className="viz-icons" role="img" aria-label={label ?? describeIconArray(v)}>
      {v.caption && (
        <figcaption className="ia-caption" aria-hidden>
          {v.caption.charAt(0).toUpperCase() + v.caption.slice(1)}
        </figcaption>
      )}
      <svg viewBox={`0 0 ${v.cols * 10} ${rows * 10}`} style={{ width: `min(100%, ${v.cols * per}px)` }} aria-hidden>
        {icons.map((ch, i) => (
          <Glyph key={i} ch={ch} x={(i % v.cols) * 10 + 5} y={Math.floor(i / v.cols) * 10 + 5} />
        ))}
      </svg>
      <ul className="ia-legend" aria-hidden>
        {KINDS.map((k) => (
          <li key={k.ch}>
            <svg viewBox="-5 -5 10 10" width="16" height="16">
              <Glyph ch={k.ch} />
            </svg>
            <span className="ia-n">{num(count(k.ch))}</span> {v.labels[k.key]}
          </li>
        ))}
      </ul>
    </figure>
  );
}
