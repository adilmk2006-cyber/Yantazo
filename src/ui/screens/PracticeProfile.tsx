/**
 * The practice profile (Phase 5, rebuilt in 9.3): a radar chart of the
 * player's own first attempts, one axis per category.
 *
 *  - Views: Week, Month and All time, each against its own comparison; in the
 *    first two, Previous and Next step through the saved calendar periods.
 *  - Switcher: Endless (7 axes), Curiosity Wing (the rooms in this build), All.
 *  - The drawing is an image with a summary label; a visually hidden table
 *    repeats every number; each axis label is a focusable button that shows
 *    the exact values in a tooltip.
 */
import { useId, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Category } from '../../engine/types';
import { CATEGORIES, CATEGORY_INFO } from '../../engine/types';
import { MIN_ATTEMPTS, insightLines, profileView, round, savedPeriods } from '../../state/practiceProfile';
import type { AxisValue, ProfileView, ViewId } from '../../state/practiceProfile';
import type { Profile } from '../../state/progress';
import { VIEW, labelLayout } from '../charts/radar';
import { BlindIcon, RadarChart } from '../charts/RadarChart';
import { useReducedMotion } from '../hooks';
import { TabPanel, Tabs } from '../primitives';
import { Icon } from '../components/Icon';
import { openWingRooms } from '../sessionConfig';

type Section = 'endless' | 'wing' | 'all';
const SECTION_NAMES: Record<Section, string> = { endless: 'Endless', wing: 'Curiosity Wing', all: 'All' };
const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'all', label: 'All time' },
];

const attempts = (n: number) => `${n} first attempt${n === 1 ? '' : 's'}`;
export function valueText(a: AxisValue, min: number): string {
  if (a.state === 'ok') return String(round(a.value!));
  if (a.state === 'few') return `not enough data (${a.n} of ${min} first attempts)`;
  return a.state === 'none' ? 'blind spot, not played' : 'not recorded';
}
function compareText(a: AxisValue, min: number): string {
  if (a.compare !== null) return String(round(a.compare));
  if (a.compareN === null) return 'not recorded';
  return a.compareN === 0 ? 'not played' : `not enough data (${a.compareN} of ${min} first attempts)`;
}
function describe(a: AxisValue, v: ProfileView): string {
  const main = a.state === 'ok' ? `${round(a.value!)} from ${attempts(a.n)}` : valueText(a, v.min);
  const other = v.compareTitle ? ` ${v.compareTitle}: ${compareText(a, v.min)}${a.compare === null ? '' : ` from ${attempts(a.compareN!)}`}.` : '';
  return `${CATEGORY_INFO[a.category].name}: ${main}.${other}`;
}
/** The chart in one sentence, for the image label. */
export function chartLabel(v: ProfileView, section: string): string {
  const parts = v.axes.map((a) => `${CATEGORY_INFO[a.category].short} ${valueText(a, v.min)}${v.compareTitle && a.compare !== null ? ` (before: ${round(a.compare)})` : ''}`);
  return `Practice profile, ${section}, ${v.title}, ${v.range}: ${parts.join('; ')}.`;
}

/** Tooltip placement: below the label, anchored on the label's own side so it never runs off the chart. */
function tipStyle(box: { x: number; y: number; w: number; h: number }): CSSProperties {
  const top = `${Math.min(78, ((box.y + box.h + 6) / VIEW.h) * 100)}%`;
  const centre = box.x + box.w / 2;
  if (centre > VIEW.w * 0.6) return { top, right: `${Math.max(0, ((VIEW.w - box.x - box.w) / VIEW.w) * 100)}%` };
  if (centre < VIEW.w * 0.4) return { top, left: `${Math.max(0, (box.x / VIEW.w) * 100)}%` };
  return { top, left: '50%', transform: 'translateX(-50%)' };
}

export function ProfileLegend({ v }: { v: ProfileView }) {
  const has = (s: AxisValue['state']) => v.axes.some((a) => a.state === s);
  return (
    <ul className="pp-legend">
      <li>
        <svg viewBox="0 0 34 12" aria-hidden="true">
          <line x1={2} y1={6} x2={32} y2={6} className="pp-series pp-main" />
          <circle cx={17} cy={6} r={4} className="pp-mark pp-mark-main" />
        </svg>
        {v.title}
      </li>
      {v.compareTitle && (
        <li>
          <svg viewBox="0 0 34 12" aria-hidden="true">
            <line x1={2} y1={6} x2={32} y2={6} className="pp-series pp-compare" />
            <rect x={13} y={2} width={8} height={8} className="pp-mark pp-mark-compare" />
          </svg>
          {v.compareTitle}
        </li>
      )}
      {(has('few') || has('unknown')) && (
        <li>
          <svg viewBox="0 0 34 12" aria-hidden="true">
            <line x1={2} y1={6} x2={32} y2={6} className="pp-spoke pp-spoke-few" />
          </svg>
          {has('few') ? `Not enough data (fewer than ${v.min} first attempts)` : 'Not recorded'}
        </li>
      )}
      {has('none') && (
        <li>
          <svg viewBox="-10 -10 20 20" aria-hidden="true" className="pp-legend-blind">
            <BlindIcon x={0} y={0} />
          </svg>
          Blind spot (not played)
        </li>
      )}
    </ul>
  );
}

export function PracticeProfile({ profile, now }: { profile: Profile; now?: Date }) {
  const still = useReducedMotion();
  const rooms = openWingRooms();
  const sections: Section[] = rooms.length ? ['endless', 'wing', 'all'] : ['endless'];
  const [section, setSection] = useState<Section>('endless');
  const everything: Category[] = [...CATEGORIES, ...rooms];
  // open on this week if anything was played in it, otherwise on all time, which always has the most to show
  const [view, setView] = useState<ViewId>(() => (profileView(profile, everything, 'week', null, now).axes.some((a) => a.n > 0) ? 'week' : 'all'));
  /** 0 = the live view; 1 = the newest finished calendar period, and so on. */
  const [back, setBack] = useState(0);
  const [focus, setFocus] = useState<number | null>(null);
  const uid = useId();
  const cats: Category[] = section === 'endless' ? [...CATEGORIES] : section === 'wing' ? rooms : everything;
  const at = now?.getTime();
  const periods = useMemo(() => (view === 'all' ? [] : savedPeriods(profile, everything, view, now)), [profile, view, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = Math.min(back, periods.length);
  const v = useMemo(() => profileView(profile, cats, view, step ? periods[step - 1] : null, now), [profile, cats.join(','), view, step, periods, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const labels = v.axes.map((a, i) => labelLayout(CATEGORY_INFO[a.category].short, i, v.axes.length));
  const go = (k: number) => {
    setBack(Math.max(0, Math.min(periods.length, k)));
    setFocus(null);
  };

  return (
    <section className="panel practice-profile" aria-labelledby={`${uid}-h`}>
      <div className="pp-head">
        <h2 id={`${uid}-h`}>Practice profile</h2>
        {sections.length > 1 && (
          <div className="seg pp-switch" role="group" aria-label="Categories shown">
            {sections.map((s) => (
              <button key={s} type="button" className={`seg-btn${s === section ? ' is-on' : ''}`} aria-pressed={s === section} onClick={() => (setSection(s), setFocus(null))}>
                {SECTION_NAMES[s]}
              </button>
            ))}
          </div>
        )}
      </div>
      <Tabs
        label="Period"
        idPrefix={uid}
        tabs={VIEWS}
        active={view}
        onChange={(id) => {
          setView(id as ViewId);
          setBack(0);
          setFocus(null);
        }}
      />
      <TabPanel idPrefix={uid} id={view} active={view}>
        <div className="pp-period">
          {view !== 'all' && (
            <button type="button" className="btn btn-ghost" aria-disabled={step >= periods.length} onClick={() => go(step + 1)}>
              <Icon name="back" /> Previous<span className="sr-only"> {view}</span>
            </button>
          )}
          <p className="pp-range" aria-live="polite">
            <strong>{v.title}</strong>
            {v.title !== v.range && <span>{v.range}</span>}
            {v.compareTitle && (
              <span className="muted small">
                compared with {v.compareTitle.replace(/^(The|Your)/, (w) => w.toLowerCase())}
                {v.compareRange && v.compareRange !== v.compareTitle ? ` (${v.compareRange})` : ''}
              </span>
            )}
          </p>
          {view !== 'all' && (
            <button type="button" className="btn btn-ghost" aria-disabled={step === 0} onClick={() => go(step - 1)}>
              Next<span className="sr-only"> {view}</span> <Icon name="arrow" />
            </button>
          )}
        </div>
        {view !== 'all' && periods.length === 0 && <p className="muted small pp-note">Finished {view}s are saved here, so you can step back through them later.</p>}
        <div className="pp-chart">
          <RadarChart axes={v.axes} label={chartLabel(v, SECTION_NAMES[section])} still={still} focus={focus} />
          {/* Focusable axis labels (outside the image, so they stay real controls) with a tooltip of exact values. */}
          <div className="pp-hotspots">
            {labels.map((l, i) => (
              <button
                key={`b${v.axes[i].category}`}
                type="button"
                className="pp-hotspot"
                style={{ left: `${(l.box.x / VIEW.w) * 100}%`, top: `${(l.box.y / VIEW.h) * 100}%`, width: `${(l.box.w / VIEW.w) * 100}%`, height: `${(l.box.h / VIEW.h) * 100}%` }}
                aria-label={describe(v.axes[i], v)}
                aria-describedby={focus === i ? `${uid}-tip` : undefined}
                onFocus={() => setFocus(i)}
                onBlur={() => setFocus((f) => (f === i ? null : f))}
                onMouseEnter={() => setFocus(i)}
                onMouseLeave={() => setFocus((f) => (f === i ? null : f))}
              />
            ))}
            {focus !== null && v.axes[focus] && (
              <div id={`${uid}-tip`} role="tooltip" className="pp-tooltip" style={tipStyle(labels[focus].box)}>
                {describe(v.axes[focus], v)}
              </div>
            )}
          </div>
        </div>
        <ProfileLegend v={v} />
        <dl className="pp-facts">
          {insightLines(v).map((l) => (
            <div key={l.id} data-fact={l.id}>
              <dt>{l.label}</dt>
              <dd>{l.text}</dd>
            </div>
          ))}
        </dl>
        {v.notes.map((t) => (
          <p key={t} className="muted small pp-note">
            {t}
          </p>
        ))}
        {/* a table ignores the 1 px box of .sr-only, so the wrapper hides it */}
        <div className="sr-only">
          <table className="pp-table">
            <caption>
              Practice profile values, {SECTION_NAMES[section]}, {v.title} (0 to 100)
            </caption>
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">{v.title}</th>
                <th scope="col">First attempts</th>
                {v.compareTitle && <th scope="col">{v.compareTitle}</th>}
              </tr>
            </thead>
            <tbody>
              {v.axes.map((a) => (
                <tr key={a.category}>
                  <th scope="row">{CATEGORY_INFO[a.category].name}</th>
                  <td>{valueText(a, v.min)}</td>
                  <td>{a.n}</td>
                  {v.compareTitle && <td>{compareText(a, v.min)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TabPanel>
      <details className="pp-how">
        <summary>How is this calculated?</summary>
        <p>
          Every first attempt earns between 0 and 1 point, and a category’s value is the average of its points in the period, out of 100. Replays, practice mode and skipped puzzles do not count. All
          three views use this same sum.
        </p>
        <p>
          <strong>How it went:</strong> a solve without hints counts fully, with one hint three quarters, with more hints a half. A wrong answer keeps half of its partial credit, and a revealed answer
          counts nothing.
        </p>
        <p>
          <strong>How hard it was:</strong> that is then multiplied by the tier: a quarter at Initiate, a half at Analyst, three quarters at Investigator, and a whole point at Mastermind. So solving
          everything at Initiate gives 25, and only clean Mastermind solves reach 100.
        </p>
        <p>
          The week needs at least {MIN_ATTEMPTS.week} first attempts in a category before it shows a value; the month and all time need {MIN_ATTEMPTS.month}. This is a picture of your own practice, to
          help you choose what to work on. It does not measure anything else.
        </p>
      </details>
    </section>
  );
}
