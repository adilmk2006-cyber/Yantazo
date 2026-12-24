/** Phase 9.3 — "Your week" and "Your month" on Home: a look back at the last finished period, until it is dismissed. */
import { CATEGORIES, CATEGORY_INFO } from '../../engine/types';
import type { PeriodKind } from '../../state/dates';
import type { ProfileView } from '../../state/practiceProfile';
import { changeText, insights, recapFor, recapText, round } from '../../state/practiceProfile';
import { RadarChart } from '../charts/RadarChart';
import { useGame } from '../GameContext';
import { useReducedMotion } from '../hooks';
import { href } from '../router';
import { chartLabel } from '../screens/PracticeProfile';
import { openWingRooms } from '../sessionConfig';
import { Icon } from './Icon';
import { CopyButton } from './ShareText';

function Recap({ kind, v }: { kind: PeriodKind; v: ProfileView }) {
  const { profile, setMeta } = useGame();
  const still = useReducedMotion();
  const x = insights(v.axes);
  const streak = profile.daily.streak;
  const blind = x.blindSpots.map((c) => CATEGORY_INFO[c].name);
  const facts: [string, string][] = [
    ['Strongest', x.strongest ? `${CATEGORY_INFO[x.strongest.category].name} (${round(x.strongest.value!)})` : `no category had ${v.min} first attempts`],
    ...(x.improvement ? ([['Biggest improvement', changeText(x.improvement)]] as [string, string][]) : []),
    ...(blind.length
      ? ([[blind.length === 1 ? 'Blind spot' : 'Blind spots', blind.length > 4 ? `${blind.slice(0, 3).join(', ')} and ${blind.length - 3} more` : blind.join(', ')]] as [string, string][])
      : []),
    ['Puzzles solved', `${x.solved} of ${x.played} first attempts`],
    ['Daily streak', `${streak} day${streak === 1 ? '' : 's'}`],
  ];
  const title = kind === 'week' ? 'Your week' : 'Your month';
  return (
    <article className="card recap-card" aria-label={title}>
      <header className="card-head">
        <h2>
          <Icon name="chart" /> {title}
        </h2>
        <button type="button" className="icon-btn" aria-label={`Dismiss ${title.toLowerCase()}`} onClick={() => setMeta({ [kind === 'week' ? 'recapWeek' : 'recapMonth']: v.period })}>
          <Icon name="cross" size={16} />
        </button>
      </header>
      <p className="muted small">{v.range}</p>
      <div className="recap-body">
        <div className="recap-chart">
          <RadarChart axes={v.axes} label={chartLabel(v, 'All')} still={still} entrance={false} />
        </div>
        <dl className="pp-facts">
          {facts.map(([k, t]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{t}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="reminder-actions">
        <a className="btn btn-secondary" href={href('/dashboard')}>
          See your practice profile
        </a>
        {kind === 'month' && x.strongest && (
          <CopyButton text={recapText(v)} done="Your month was copied">
            Share
          </CopyButton>
        )}
      </div>
    </article>
  );
}

export function RecapCards({ now }: { now?: Date }) {
  const { profile, meta } = useGame();
  const cats = [...CATEGORIES, ...openWingRooms()];
  const month = recapFor(profile, cats, 'month', meta.recapMonth, now);
  const week = recapFor(profile, cats, 'week', meta.recapWeek, now);
  if (!month && !week) return null;
  return (
    <section className="recaps" aria-label="Looking back">
      {month && <Recap kind="month" v={month} />}
      {week && <Recap kind="week" v={week} />}
    </section>
  );
}
