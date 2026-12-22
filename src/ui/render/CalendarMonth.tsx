/**
 * A month as a grid, Monday first (W15). Marked days are ringed and bold —
 * never colour alone — and listed with their reason under the grid.
 */
import type { CalendarVisual } from '../../engine/types';
import { describeCalendar } from '../../engine/curios/describe';
import { MONTHS } from '../../engine/curios/calendar';

const HEAD = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function CalendarMonth({ v, label }: { v: CalendarVisual; label?: string }) {
  const marks = new Map(v.marks.map((m) => [m.day, m.label]));
  const cells: (number | null)[] = [...Array(v.first).fill(null), ...Array.from({ length: v.days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const labels = [...new Set(v.marks.map((m) => m.label))];
  return (
    <figure className="viz-calendar" role="img" aria-label={label ?? describeCalendar(v)}>
      <figcaption className="cal-title" aria-hidden>
        {MONTHS[v.month - 1]} {v.year}
      </figcaption>
      <div className="cal-grid" aria-hidden>
        {HEAD.map((h) => (
          <span key={h} className="cal-head">
            {h}
          </span>
        ))}
        {cells.map((d, i) => (
          <span key={i} className={`cal-day${d === null ? ' is-blank' : ''}${d !== null && marks.has(d) ? ' is-marked' : ''}`} data-day={d ?? undefined}>
            {d ?? ''}
          </span>
        ))}
      </div>
      {labels.length > 0 && (
        <p className="cal-key" aria-hidden>
          Ringed: {labels.join(', ')}
        </p>
      )}
    </figure>
  );
}
