/**
 * Phase 5 — the practice profile: a radar chart of the player's own first
 * attempts, one axis per category, drawn as inline SVG (no chart library).
 *
 *  - Switcher: Endless (7 axes), Curiosity Wing (the rooms in this build), All.
 *  - Two shapes: all time (solid line, filled, round markers) and the last 30
 *    days (dashed line, square markers) — told apart by line and marker as
 *    well as colour.
 *  - An axis with too few first attempts is drawn as a dashed spoke and
 *    marked "not enough data yet", never as a zero.
 *  - The drawing is an image with a summary label; a visually hidden table
 *    repeats every number; each axis label is a focusable button that shows
 *    the exact values in a tooltip.
 */
import { useId, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Category } from '../../engine/types';
import { CATEGORIES, CATEGORY_INFO } from '../../engine/types';
import { MIN_ATTEMPTS, RECENT_DAYS, axisValues, profileSummary, round } from '../../state/practiceProfile';
import type { AxisValue } from '../../state/practiceProfile';
import type { Profile } from '../../state/progress';
import { TIERED_LIMIT } from '../../state/progress';
import { RINGS, VIEW, labelLayout, pointAt } from '../charts/radar';
import { openWingRooms } from '../sessionConfig';
import { useGame } from '../GameContext';

type View = 'endless' | 'wing' | 'all';
const VIEW_NAMES: Record<View, string> = { endless: 'Endless', wing: 'Curiosity Wing', all: 'All' };

const fmt = (v: number | null) => (v === null ? 'not enough data yet' : String(round(v)));

function describe(a: AxisValue): string {
  const name = CATEGORY_INFO[a.category].name;
  if (a.allTime === null) return `${name}: not enough data yet (${a.attempts} of ${MIN_ATTEMPTS} first attempts).`;
  const recent =
    a.last30 === null ? `last ${RECENT_DAYS} days: not enough data yet (${a.recentAttempts} first attempts)` : `last ${RECENT_DAYS} days ${round(a.last30)} (${a.recentAttempts} first attempts)`;
  return `${name}: all time ${round(a.allTime)} (${a.attempts} first attempts); ${recent}.`;
}

/** Path through the points of one series: closed when every axis has a value, otherwise only between neighbouring axes that both do. */
function seriesPath(values: (number | null)[]): { d: string; closed: boolean } {
  const n = values.length;
  const pts = values.map((v, i) => (v === null ? null : pointAt(i, n, v)));
  if (pts.every(Boolean)) return { d: `M ${pts.map((p) => `${p![0].toFixed(1)} ${p![1].toFixed(1)}`).join(' L ')} Z`, closed: true };
  const segs: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    if (a && b && n > 1) segs.push(`M ${a[0].toFixed(1)} ${a[1].toFixed(1)} L ${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
  }
  return { d: segs.join(' '), closed: false };
}

/** Tooltip placement: below the label, anchored on the label's own side so it never runs off the chart. */
function tipStyle(box: { x: number; y: number; w: number; h: number }): CSSProperties {
  const top = `${Math.min(78, ((box.y + box.h + 6) / VIEW.h) * 100)}%`;
  const centre = box.x + box.w / 2;
  if (centre > VIEW.w * 0.6) return { top, right: `${Math.max(0, ((VIEW.w - box.x - box.w) / VIEW.w) * 100)}%` };
  if (centre < VIEW.w * 0.4) return { top, left: `${Math.max(0, (box.x / VIEW.w) * 100)}%` };
  return { top, left: '50%', transform: 'translateX(-50%)' };
}

export function PracticeProfile({ profile, now }: { profile: Profile; now?: Date }) {
  const { settings } = useGame();
  const rooms = openWingRooms();
  const views: View[] = rooms.length ? ['endless', 'wing', 'all'] : ['endless'];
  const [view, setView] = useState<View>('endless');
  const [focus, setFocus] = useState<number | null>(null);
  const uid = useId();
  const cats: Category[] = view === 'endless' ? [...CATEGORIES] : view === 'wing' ? rooms : [...CATEGORIES, ...rooms];
  const axes = useMemo(() => axisValues(profile, cats, now), [profile, cats.join(','), now?.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = axes.length;
  const reduced = settings.reducedMotion === 'on' || (settings.reducedMotion === 'system' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const summary = profileSummary(axes);
  const all = seriesPath(axes.map((a) => a.allTime));
  const recent = seriesPath(axes.map((a) => a.last30));
  const labels = axes.map((a, i) => labelLayout(CATEGORY_INFO[a.category].short, i, n));
  const aria = `Practice profile, ${VIEW_NAMES[view]}: ${axes.map((a) => `${CATEGORY_INFO[a.category].short} ${fmt(a.allTime)} all time, ${fmt(a.last30)} last ${RECENT_DAYS} days`).join('; ')}.`;

  return (
    <section className="panel practice-profile" aria-labelledby={`${uid}-h`}>
      <div className="pp-head">
        <h2 id={`${uid}-h`}>Practice profile</h2>
        {views.length > 1 && (
          <div className="seg pp-switch" role="group" aria-label="Categories shown">
            {views.map((v) => (
              <button key={v} type="button" className={`seg-btn${v === view ? ' is-on' : ''}`} aria-pressed={v === view} onClick={() => (setView(v), setFocus(null))}>
                {VIEW_NAMES[v]}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="pp-chart">
        <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="img" aria-label={aria} className={`pp-svg${reduced ? '' : ' pp-animate'}`} data-motion={reduced ? 'reduced' : 'full'}>
          {RINGS.map((r) => (
            <g key={r} className="pp-ring">
              <polygon
                points={axes
                  .map((_, i) =>
                    pointAt(i, n, r)
                      .map((x) => x.toFixed(1))
                      .join(','),
                  )
                  .join(' ')}
              />
              <text x={VIEW.cx + 3} y={VIEW.cy - (VIEW.r * r) / 100 - 2} className="pp-ring-label">
                {r}
              </text>
            </g>
          ))}
          {axes.map((a, i) => {
            const [x, y] = pointAt(i, n, 100);
            return <line key={a.category} x1={VIEW.cx} y1={VIEW.cy} x2={x} y2={y} className={a.allTime === null ? 'pp-spoke pp-spoke-empty' : 'pp-spoke'} data-empty={a.allTime === null ? 1 : 0} />;
          })}
          {all.d && <path d={all.d} className={`pp-series pp-all${all.closed ? ' is-closed' : ''}`} />}
          {recent.d && <path d={recent.d} className={`pp-series pp-recent${recent.closed ? ' is-closed' : ''}`} />}
          {axes.map((a, i) => {
            if (a.allTime === null) return null;
            const [x, y] = pointAt(i, n, a.allTime);
            return <circle key={`a${i}`} cx={x} cy={y} r={4} className="pp-mark pp-mark-all" />;
          })}
          {axes.map((a, i) => {
            if (a.last30 === null) return null;
            const [x, y] = pointAt(i, n, a.last30);
            return <rect key={`r${i}`} x={x - 3.5} y={y - 3.5} width={7} height={7} className="pp-mark pp-mark-recent" />;
          })}
          {labels.map((l, i) => (
            <text key={`l${i}`} x={l.x} y={l.y} textAnchor={l.anchor} className={`pp-label${axes[i].allTime === null ? ' is-empty' : ''}${focus === i ? ' is-focus' : ''}`}>
              {l.text}
            </text>
          ))}
        </svg>
        {/* Focusable axis labels (outside the image, so they stay real controls) with a tooltip of exact values. */}
        <div className="pp-hotspots">
          {labels.map((l, i) => (
            <button
              key={`b${axes[i].category}`}
              type="button"
              className="pp-hotspot"
              style={{ left: `${(l.box.x / VIEW.w) * 100}%`, top: `${(l.box.y / VIEW.h) * 100}%`, width: `${(l.box.w / VIEW.w) * 100}%`, height: `${(l.box.h / VIEW.h) * 100}%` }}
              aria-label={describe(axes[i])}
              aria-describedby={focus === i ? `${uid}-tip` : undefined}
              onFocus={() => setFocus(i)}
              onBlur={() => setFocus((f) => (f === i ? null : f))}
              onMouseEnter={() => setFocus(i)}
              onMouseLeave={() => setFocus((f) => (f === i ? null : f))}
            />
          ))}
          {focus !== null && axes[focus] && (
            <div id={`${uid}-tip`} role="tooltip" className="pp-tooltip" style={tipStyle(labels[focus].box)}>
              {describe(axes[focus])}
            </div>
          )}
        </div>
      </div>
      <ul className="pp-legend">
        <li>
          <svg viewBox="0 0 34 12" aria-hidden="true">
            <line x1={2} y1={6} x2={32} y2={6} className="pp-series pp-all" />
            <circle cx={17} cy={6} r={4} className="pp-mark pp-mark-all" />
          </svg>
          All time
        </li>
        <li>
          <svg viewBox="0 0 34 12" aria-hidden="true">
            <line x1={2} y1={6} x2={32} y2={6} className="pp-series pp-recent" />
            <rect x={13.5} y={2.5} width={7} height={7} className="pp-mark pp-mark-recent" />
          </svg>
          Last {RECENT_DAYS} days
        </li>
        <li>
          <svg viewBox="0 0 34 12" aria-hidden="true">
            <line x1={2} y1={6} x2={32} y2={6} className="pp-spoke pp-spoke-empty" />
          </svg>
          Not enough data yet (fewer than {MIN_ATTEMPTS} first attempts)
        </li>
      </ul>
      <p className="pp-summary">{summary}</p>
      {/* a table ignores the 1 px box of .sr-only, so the wrapper hides it */}
      <div className="sr-only">
        <table className="pp-table">
          <caption>Practice profile values, {VIEW_NAMES[view]} (0 to 100)</caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">All time</th>
              <th scope="col">Last {RECENT_DAYS} days</th>
              <th scope="col">First attempts (all time / last {RECENT_DAYS} days)</th>
            </tr>
          </thead>
          <tbody>
            {axes.map((a) => (
              <tr key={a.category}>
                <th scope="row">{CATEGORY_INFO[a.category].name}</th>
                <td>{fmt(a.allTime)}</td>
                <td>{fmt(a.last30)}</td>
                <td>
                  {a.attempts} / {a.recentAttempts}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="pp-how">
        <summary>How is this calculated?</summary>
        <p>
          Each category gets a value from 0 to 100 from your first attempts only (replays, practice mode and skipped puzzles do not count). Harder tiers count for more: a solve at Initiate is worth a
          quarter, Analyst a half, Investigator three quarters and Mastermind a whole point.
        </p>
        <p>
          <strong>All time</strong> adds up those points for every puzzle you solved in the category and divides by the number of puzzles you tried there, then turns it into a value out of 100.
        </p>
        <p>
          <strong>Last {RECENT_DAYS} days</strong> looks at your first attempts from the last {RECENT_DAYS} days (up to the {TIERED_LIMIT} most recent): each counts its tier’s worth times how well it
          went (a full point for a solve without hints, three quarters with one hint, a half with more, half your partial credit for a wrong answer, nothing for a revealed answer), and the value is
          the average.
        </p>
        <p>
          A category needs at least {MIN_ATTEMPTS} first attempts before it shows a value. This is a picture of your own practice, to help you choose what to work on — not a score of anything else.
        </p>
      </details>
    </section>
  );
}
