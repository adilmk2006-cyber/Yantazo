/**
 * Home (Phase 6a): the hero with the turning vault dial, today's challenge,
 * what to continue, the three entrances, a card per Endless category and a
 * progress strip.
 */
import { useGame } from '../GameContext';
import { href, navigate } from '../router';
import { Icon } from '../components/Icon';
import { DailyPips } from '../components/DailyPips';
import { BackupReminder } from '../components/BackupPanel';
import { RecapCards } from '../components/RecapCards';
import { TourOffer } from './Tour';
import type { PipState } from '../components/DailyPips';
import { VaultDial } from '../art/VaultDial';
import { CategoryArt } from '../art/CategoryArt';
import { useReducedMotion } from '../hooks';
import { CATEGORIES, CATEGORY_INFO, DIFFICULTY_NAMES } from '../../engine/types';
import { ACHIEVEMENTS, levelFor, todayString } from '../../state/progress';
import { DAILY_RAMP, DAILY_SIZE } from '../../state/daily';
import { CASES } from '../../mysteries/cases';
import { loadConfig, openWingRooms, saveConfig } from '../sessionConfig';
import { heistSkeleton, isoWeekId } from '../../state/heist';
import { allFragments, fragmentsEarned, heistStreak } from '../../state/heistPlay';
import { refKey } from '../../state/stores';
import { dayNumber } from '../../state/dates';
import { dueItems } from '../../state/review';

export function Home() {
  const { profile, daily, cases, heists, sessions, recent, review, settings } = useGame();
  const still = useReducedMotion();
  const lvl = levelFor(profile.xp);
  const today = daily.find((d) => d.date === todayString());
  const pipStates: PipState[] = Array.from({ length: DAILY_SIZE }, (_, i) => (today?.retired?.includes(i) ? 'retired' : (today?.results[i] ?? 'open')));
  const doneToday = today ? today.results.filter(Boolean).length : 0;
  const countToday = DAILY_SIZE - (today?.retired?.length ?? 0);
  const solvedCases = CASES.filter((c) => cases[c.id]?.solved).length;
  const wingRooms = openWingRooms();
  const week = isoWeekId(new Date());
  const heistWeek = heistSkeleton(week);
  const heistRec = heists.weekly.find((h) => h.id === week);
  const heistRun = heistStreak(heists.weekly, week);

  // what can be picked up again
  const openCase = CASES.find((c) => {
    const p = cases[c.id];
    return p && !p.solved && !p.revealed && (p.inspected.length > 0 || p.interviewed.length > 0 || p.contradictions.length > 0);
  });
  const lastSession = sessions[sessions.length - 1];
  const lastMiss = [...recent].reverse().find((r) => !r.replay && (r.outcome === 'incorrect' || r.outcome === 'revealed'));
  const due = settings.reviewMistakes ? dueItems(review, dayNumber()).length : 0;
  const heistOpen = heistRec && heistRec.completedAt === null && !heistRec.sealed;
  const resumeSession = () => {
    if (!lastSession) return;
    const section = lastSession.mode === 'wing' ? 'wing' : 'endless';
    saveConfig({ ...loadConfig(section), section, categories: lastSession.categories, difficulty: lastSession.difficulty, timed: lastSession.timed, hints: lastSession.hints });
    navigate(section === 'wing' ? '/curiosities/play' : '/play');
  };
  const recentBadges = Object.entries(profile.achievements)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => ACHIEVEMENTS.find((a) => a.id === id))
    .filter((a): a is (typeof ACHIEVEMENTS)[number] => !!a);
  const dailyAction = today?.completed ? 'See today’s results' : doneToday ? `Continue (${doneToday} of ${countToday} done)` : 'Start today’s challenge';

  return (
    <div className="screen home">
      <section className="hero" aria-labelledby="home-title">
        <VaultDial className="hero-dial" still={still} />
        <p className="eyebrow">Endless reasoning · The Curiosity Wing · Murder mysteries</p>
        <h1 id="home-title" className="logo" aria-label="MINDVAULT">
          MIND<span>VAULT</span>
        </h1>
        <p className="hero-headline">A vault of puzzles that never runs dry.</p>
        <p className="tagline">Every challenge is generated on demand, checked for a single defensible answer, and explained step by step.</p>
        <div className="hero-actions">
          <a className="btn btn-primary btn-lg" href={href('/endless')}>
            <Icon name="play" /> Start playing
          </a>
          <a className="btn btn-secondary btn-lg" href={href('/daily')}>
            <Icon name="calendar" /> Today’s challenge
          </a>
        </div>
      </section>

      <TourOffer />
      <BackupReminder />
      <RecapCards />

      <section className="home-row" aria-label="Today">
        <article className="card daily-card">
          <header className="card-head">
            <h2>
              <Icon name="calendar" /> Daily challenge
            </h2>
            <span className="streak-badge" title="Daily streak">
              <Icon name="flame" /> {profile.daily.streak} day{profile.daily.streak === 1 ? '' : 's'}
            </span>
          </header>
          <DailyPips tiers={DAILY_RAMP} states={pipStates} />
          <p className="muted small">
            {today?.completed
              ? 'Completed today — come back tomorrow for five new puzzles.'
              : `${doneToday} of ${countToday} puzzles done today, from ${DIFFICULTY_NAMES[1]} to ${DIFFICULTY_NAMES[4]}.`}
          </p>
          <a className="btn btn-primary" href={href('/daily')}>
            {dailyAction} <Icon name="arrow" />
          </a>
        </article>
        <article className="card heist-card">
          <header className="card-head">
            <h2>
              <Icon name="vault" /> Vault Heist
            </h2>
            <span className="streak-badge" title="Weekly heist streak">
              <Icon name="flame" /> {heistRun} week{heistRun === 1 ? '' : 's'}
            </span>
          </header>
          <p>
            <strong>{heistWeek.theme.name}</strong>: {heistWeek.n} doors and a final lock.
          </p>
          <p className="muted small">
            {heistRec
              ? heistRec.completedAt !== null
                ? 'Opened this week.'
                : heistRec.sealed
                  ? 'The lock sealed this week.'
                  : allFragments(heistRec)
                    ? 'Every fragment found — the lock is waiting.'
                    : `${fragmentsEarned(heistRec)} of ${heistRec.stages.length} doors open.`
              : 'Not started yet.'}
          </p>
          <a className="btn btn-secondary" href={href('/heist')}>
            {heistOpen ? 'Continue the heist' : heistRec ? 'See this week’s heist' : 'Plan this week’s heist'} <Icon name="arrow" />
          </a>
        </article>
        {(openCase || lastSession || lastMiss || heistOpen || due > 0) && (
          <article className="card continue-card" aria-labelledby="continue-h">
            <header className="card-head">
              <h2 id="continue-h">
                <Icon name="play" /> Continue
              </h2>
            </header>
            <ul className="continue-list">
              {openCase && (
                <li>
                  <a href={href(`/mysteries/${openCase.id}`)}>
                    <Icon name="mystery" />
                    <span>
                      <strong>{openCase.title}</strong>
                      <span className="muted small">
                        Case in progress · {cases[openCase.id].inspected.length} of {openCase.evidence.length} evidence examined
                      </span>
                    </span>
                  </a>
                </li>
              )}
              {lastSession && (
                <li>
                  <button type="button" onClick={resumeSession}>
                    <Icon name="restart" />
                    <span>
                      <strong>
                        {lastSession.categories.length === 1
                          ? CATEGORY_INFO[lastSession.categories[0]].name
                          : `Mixed session (${lastSession.categories.length} ${lastSession.mode === 'wing' ? 'rooms' : 'categories'})`}
                      </strong>
                      <span className="muted small">Same settings as last time · {lastSession.difficulty === 'adaptive' ? 'adaptive' : DIFFICULTY_NAMES[lastSession.difficulty]}</span>
                    </span>
                  </button>
                </li>
              )}
              {due > 0 && (
                <li>
                  <a href={href('/review')}>
                    <Icon name="restart" />
                    <span>
                      <strong>Review ({due} due)</strong>
                      <span className="muted small">New puzzles of the kinds you missed</span>
                    </span>
                  </a>
                </li>
              )}
              {lastMiss && due === 0 && (
                <li>
                  <a href={href(`/replay/${encodeURIComponent(refKey(lastMiss.ref))}`)}>
                    <Icon name="back" />
                    <span>
                      <strong>Try again: {lastMiss.title}</strong>
                      <span className="muted small">{lastMiss.outcome === 'revealed' ? 'You revealed this one' : 'You missed this one'} · replays do not change your first-attempt record</span>
                    </span>
                  </a>
                </li>
              )}
            </ul>
          </article>
        )}
      </section>

      <section className="entrances" aria-label="Choose a mode">
        <a className="entrance entrance-endless" href={href('/endless')}>
          <div className="entrance-art" aria-hidden>
            <Icon name="infinity" size={36} />
          </div>
          <h2>Endless Reasoning</h2>
          <p>Visual matrices, fluid reasoning, logic, lateral thinking, riddles, spatial and memory puzzles — freshly generated, with no fixed question bank.</p>
          <span className="entrance-cta">
            Enter the vault <Icon name="arrow" />
          </span>
        </a>
        {wingRooms.length > 0 && (
          <a className="entrance entrance-wing" href={href('/curiosities')}>
            <div className="entrance-art" aria-hidden>
              <Icon name="curios" size={36} />
            </div>
            <h2>The Curiosity Wing</h2>
            <p>{wingRooms.map((c) => CATEGORY_INFO[c].name).join(' · ')} — classic puzzles, paradoxes and games, generated and checked like the rest of the vault.</p>
            <span className="entrance-cta">
              Explore the wing <Icon name="arrow" />
            </span>
          </a>
        )}
        <a className="entrance entrance-mystery" href={href('/mysteries')}>
          <div className="entrance-art" aria-hidden>
            <Icon name="mystery" size={36} />
          </div>
          <h2>Murder Mysteries</h2>
          <p>{CASES.length} hand-crafted investigations: interview suspects, inspect evidence, expose contradictions and name the killer.</p>
          <span className="entrance-cta">
            {solvedCases ? `${solvedCases} of ${CASES.length} solved` : 'Open the case files'} <Icon name="arrow" />
          </span>
        </a>
      </section>

      <section aria-labelledby="quick-start">
        <h2 id="quick-start" className="section-title">
          Practise one category
        </h2>
        <div className="category-grid">
          {CATEGORIES.map((c) => {
            const info = CATEGORY_INFO[c];
            const s = profile.categories[c];
            const acc = s.attempts ? s.correct / s.attempts : 0;
            return (
              <a key={c} className={`category-card cat-${c}`} href={href(`/endless?focus=${c}`)}>
                <CategoryArt category={c} />
                <h3>
                  <Icon name={info.icon} /> {info.name}
                </h3>
                <p>{info.blurb}</p>
                <span className="category-progress">
                  {s.attempts ? (
                    <>
                      <span className="cp-bar" aria-hidden="true">
                        <span style={{ width: `${Math.round(acc * 100)}%` }} />
                      </span>
                      <span className="small">
                        {s.correct} of {s.attempts} solved · {DIFFICULTY_NAMES[s.level]}
                      </span>
                    </>
                  ) : (
                    <span className="small muted">Not tried yet</span>
                  )}
                </span>
              </a>
            );
          })}
          <a className="category-card cat-mixed" href={href('/endless?focus=mixed')}>
            <span className="category-icon" aria-hidden>
              <Icon name="shuffle" size={26} />
            </span>
            <h3>Mixed Challenge</h3>
            <p>An uninterrupted mix of every category that never repeats a category twice in a row.</p>
            <span className="category-progress small muted">Adaptive difficulty per category</span>
          </a>
        </div>
      </section>

      <a className="card challenge-strip" href={href('/challenge')}>
        <Icon name="user" size={22} />
        <span>
          <strong>Challenge a friend</strong>
          <span className="muted small">Send puzzles you have played, then compare how you both did.</span>
        </span>
        <Icon name="arrow" />
      </a>

      <section className="progress-strip" aria-label="Your progress">
        <a className="ps-level" href={href('/dashboard')}>
          <span className="ps-level-badge" aria-hidden="true">
            {lvl.level}
          </span>
          <span className="ps-level-text">
            <strong>Level {lvl.level}</strong>
            <span className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={lvl.needed} aria-valuenow={lvl.into} aria-label={`Level ${lvl.level} progress`}>
              <span style={{ width: `${(lvl.into / lvl.needed) * 100}%` }} />
            </span>
            <span className="muted small">
              {lvl.into} / {lvl.needed} XP to level {lvl.level + 1}
            </span>
          </span>
        </a>
        <div className="ps-stat">
          <Icon name="flame" />
          <span>
            <strong>{profile.streak.current}</strong>
            <span className="muted small">correct in a row (best {profile.streak.best})</span>
          </span>
        </div>
        <div className="ps-stat">
          <Icon name="check" />
          <span>
            <strong>{profile.totalSolved}</strong>
            <span className="muted small">puzzles solved</span>
          </span>
        </div>
        <div className="ps-badges">
          <span className="muted small">Recent achievements</span>
          {recentBadges.length ? (
            <ul>
              {recentBadges.map((a) => (
                <li key={a.id} title={a.description}>
                  <Icon name="trophy" /> {a.name}
                </li>
              ))}
            </ul>
          ) : (
            <span className="small">None yet — solve your first puzzle.</span>
          )}
        </div>
      </section>
    </div>
  );
}
