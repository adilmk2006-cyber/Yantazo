import { useEffect, useMemo, useState } from 'react';
import { regeneratePuzzle } from '../../engine/registry';
import type { Puzzle, PuzzleRef } from '../../engine/types';
import { CATEGORY_INFO } from '../../engine/types';
import { DAILY_RAMP, DAILY_SIZE, dailyRefs } from '../../state/daily';
import { todayString } from '../../state/progress';
import { useGame } from '../GameContext';
import { PuzzlePlayer } from '../play/PuzzlePlayer';
import { Icon } from '../components/Icon';
import { DailyPips } from '../components/DailyPips';
import type { PipState } from '../components/DailyPips';
import { TierBadge } from '../components/TierBadge';
import { useReducedMotion } from '../hooks';
import type { PuzzleResult } from '../../state/challenges';
import { MAX_SECONDS, toResult } from '../../state/challenges';
import { dayOfDate, resultCard } from '../../state/shareCard';
import { ShareResult } from '../components/ShareResult';
import { refKey } from '../../state/stores';
import type { Candidate } from '../components/ChallengeBuilder';
import { ChallengeButton } from '../components/ChallengeBuilder';
import type { Outcome } from '../../state/progress';

const OUTCOME_WORD: Record<Outcome, string> = { correct: 'Solved', incorrect: 'Missed', revealed: 'Revealed', skipped: 'Skipped' };
const OUTCOME_ICON: Record<Outcome, string> = { correct: 'check', incorrect: 'cross', revealed: 'unlock', skipped: 'skip' };

export function DailyScreen() {
  const game = useGame();
  const date = todayString();
  const record = game.daily.find((d) => d.date === date);
  // Once a day has been opened its refs are stored, so app updates cannot change it.
  const stored = record?.refs;
  const { refs, error } = useMemo(() => {
    if (stored) return { refs: stored, error: null as string | null };
    try {
      return { refs: dailyRefs(date), error: null as string | null };
    } catch (e) {
      return { refs: [] as PuzzleRef[], error: (e as Error).message };
    }
  }, [date, stored]);
  const puzzles = useMemo(() => refs.map((r) => regeneratePuzzle(r)), [refs]);
  const retired = useMemo(() => puzzles.flatMap((p, i) => (p ? [] : [i])), [puzzles]);
  const { openDaily } = game;
  useEffect(() => {
    if (refs.length) openDaily(date, refs, retired);
  }, [openDaily, date, refs, retired]);
  // Whether it is a replay is settled when the puzzle is opened: the result recorded by the first
  // attempt must not turn the finished puzzle, with its explanation, into a fresh copy.
  const [opened, setOpened] = useState<{ index: number; replay: boolean } | null>(null);
  const reduced = useReducedMotion();
  const results: (Outcome | null)[] = record?.results ?? new Array<Outcome | null>(DAILY_SIZE).fill(null);
  const firstOpen = results.findIndex((r, i) => !r && puzzles[i]);

  const setActive = (index: number | null) => setOpened(index === null ? null : { index, replay: !!results[index] });

  if (opened && puzzles[opened.index]) {
    const { index: active, replay } = opened;
    const p = puzzles[active] as Puzzle;
    // a puzzle that an update retired is passed over
    const after = puzzles.findIndex((q, i) => i > active && q);
    const next = after < 0 ? null : after;
    return (
      <div className="screen play">
        <div className="session-bar">
          <div className="session-info">
            <strong>Daily challenge · {date}</strong>
            <span className="session-count">
              Puzzle {active + 1} / {DAILY_SIZE}
            </span>
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => setActive(null)}>
            <Icon name="back" /> All daily puzzles
          </button>
        </div>
        <PuzzlePlayer
          key={p.id + String(replay)}
          puzzle={p}
          hintsEnabled
          timeLimitSec={null}
          replay={replay}
          mode="daily"
          onFinished={(rec, res) => {
            if (!replay) game.setDailyResult(date, active, rec.outcome, DAILY_SIZE, res.xp, { hints: rec.hintsUsed, timeMs: rec.timeMs });
          }}
          nextLabel={next !== null ? 'Next daily puzzle' : 'Back to the daily overview'}
          onNext={() => setActive(next)}
          onSkip={() => {
            if (!replay) game.setDailyResult(date, active, 'skipped', DAILY_SIZE, 0);
            setActive(next);
          }}
        />
      </div>
    );
  }

  // results from before details were kept are looked up in the recent list, or left out
  const played: (PuzzleResult | null)[] = results.map((outcome, i) => {
    const p = puzzles[i];
    if (!p || !outcome) return null;
    const d = record?.detail?.[i];
    if (outcome === 'skipped') return { outcome, hints: 0, secs: 0 };
    const old = d ? undefined : game.recent.find((r) => !r.replay && refKey(r.ref) === p.id);
    return d ? { outcome, hints: d.h, secs: Math.min(MAX_SECONDS, d.t) } : old ? { ...toResult(old), outcome } : null;
  });
  const candidates: Candidate[] = puzzles.flatMap((p, i) => (p && played[i] ? [{ ref: refs[i], title: p.title, category: p.category, difficulty: p.difficulty, result: played[i]! }] : []));
  const states: PipState[] = Array.from({ length: DAILY_SIZE }, (_, i) => (puzzles[i] === null ? 'retired' : (results[i] ?? 'open')));
  const solvedToday = results.filter((r) => r === 'correct').length;
  const playedToday = results.filter(Boolean).length;
  const countToday = DAILY_SIZE - retired.length;
  const complete = !!record?.completed;
  const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="screen narrow daily-screen">
      <section className={`daily-event${complete ? ' is-complete' : ''}`} aria-labelledby="daily-h">
        <div className="de-head">
          <p className="eyebrow">{dateLabel}</p>
          <h1 id="daily-h">
            <Icon name="calendar" size={26} /> Daily challenge
          </h1>
          <span className="streak-flame" title="Daily streak">
            <Icon name="flame" size={20} />
            <span>
              <strong>{game.profile.daily.streak}</strong> day{game.profile.daily.streak === 1 ? '' : 's'}
              <span className="muted small"> · best {game.profile.daily.best}</span>
            </span>
          </span>
        </div>
        <p className="lead">
          Five puzzles from different categories, rising in difficulty. Everyone playing MINDVAULT gets the same set today — it is generated from the date, entirely on your device. Your first attempt
          at each puzzle counts; replays are recorded separately.
        </p>
        <DailyPips tiers={DAILY_RAMP} states={states} size="lg" />
        {complete ? (
          <div className={`day-complete${reduced ? '' : ' is-animated'}`} role="status">
            <svg viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="20" />
              <path d="M15 25 l6 6 l12 -13" />
            </svg>
            <div>
              <strong>Day complete</strong>
              <p className="muted small">{retired.length ? 'Every remaining puzzle is done today.' : 'All five done today.'} Come back tomorrow for a new set.</p>
            </div>
          </div>
        ) : (
          <p className="muted small">
            {playedToday} of {countToday} played today.
          </p>
        )}
        {playedToday > 0 && (
          <dl className="day-summary" aria-label="Today so far">
            <div>
              <dt>Solved</dt>
              <dd>
                {solvedToday} / {countToday}
              </dd>
            </div>
            <div>
              <dt>XP today</dt>
              <dd>+{record?.xp ?? 0}</dd>
            </div>
            <div>
              <dt>Streak</dt>
              <dd>
                {game.profile.daily.streak} day{game.profile.daily.streak === 1 ? '' : 's'}
              </dd>
            </div>
          </dl>
        )}
        {complete && (
          <div className="actions">
            <ShareResult
              card={resultCard(
                'Daily',
                dayOfDate(date),
                played.map((r, i) => r ?? (results[i] ? { outcome: results[i]!, hints: 0, secs: 0 } : null)),
                { total: countToday, streak: game.profile.daily.streak, timed: played.every((r, i) => r || !results[i]) },
              )}
              candidates={candidates}
            />
            <ChallengeButton candidates={candidates} className="btn btn-ghost" />
          </div>
        )}
        {!complete && firstOpen >= 0 && (
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setActive(firstOpen)}>
            <Icon name="play" /> {playedToday ? 'Continue' : 'Start'} with puzzle {firstOpen + 1}
          </button>
        )}
      </section>
      {error && <p className="warn">Could not prepare today’s puzzles: {error}</p>}
      <ol className="daily-list">
        {puzzles.map((p, i) =>
          p ? (
            <li key={p.id} className={`daily-item cat-${p.category}${results[i] ? ` is-${results[i]}` : ''}`}>
              <span className="di-num" aria-hidden="true">
                {i + 1}
              </span>
              <div className="di-main">
                <span className={`cat-chip chip-${p.category}`}>
                  <Icon name={CATEGORY_INFO[p.category].icon} /> {CATEGORY_INFO[p.category].short}
                </span>
                <TierBadge d={p.difficulty} />
                <strong>{p.family}</strong>
              </div>
              <div className="row-actions">
                {results[i] ? (
                  <span className={`outcome outcome-${results[i]}`}>
                    <Icon name={OUTCOME_ICON[results[i] as Outcome]} size={14} /> {OUTCOME_WORD[results[i] as Outcome]}
                  </span>
                ) : (
                  <span className="muted small">Not played</span>
                )}
                <button type="button" className={`btn ${i === firstOpen ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setActive(i)}>
                  {results[i] ? 'Replay' : 'Play'}
                </button>
              </div>
            </li>
          ) : (
            <li key={i} className="daily-item is-retired">
              <span className="di-num" aria-hidden="true">
                {i + 1}
              </span>
              <span>
                <strong>Retired by an update.</strong> This puzzle can no longer be rebuilt exactly, so it does not count today — the other puzzles still complete the day.
              </span>
            </li>
          ),
        )}
      </ol>
    </div>
  );
}
