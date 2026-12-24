/**
 * An endless session: puzzles are generated one at a time on demand (at
 * most one prepared in advance while the player reads an explanation), so
 * memory use stays flat no matter how long the session runs.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Category, Difficulty, Puzzle, PuzzleRef } from '../../engine/types';
import { refKey } from '../../state/stores';
import { CATEGORY_INFO, DIFFICULTY_NAMES } from '../../engine/types';
import { generatePuzzle } from '../../engine/registry';
import { pickCategory } from '../../engine/diversity';
import { createRng, randomSeed } from '../../engine/rng';
import type { Outcome, Profile } from '../../state/progress';
import type { SessionSummary } from '../../state/stores';
import { useGame } from '../GameContext';
import { PuzzlePlayer } from '../play/PuzzlePlayer';
import { loadConfig } from '../sessionConfig';
import type { Section } from '../sessionConfig';
import { Icon } from '../components/Icon';
import { ChallengeButton } from '../components/ChallengeBuilder';
import { ShareResult } from '../components/ShareResult';
import { toResult } from '../../state/challenges';
import { dayNumber } from '../../state/dates';
import { resultCard } from '../../state/shareCard';
import { href, navigate } from '../router';

type Counts = Record<Outcome, number>;
/** One line per puzzle played in this session (for the summary). */
interface Played {
  ref: PuzzleRef;
  title: string;
  category: Category;
  difficulty: Difficulty;
  outcome: Outcome;
  hintsUsed: number;
  timeMs: number;
}
const zero = (): Counts => ({ correct: 0, incorrect: 0, revealed: 0, skipped: 0 });

export function EndlessSession({ section = 'endless' }: { section?: Section }) {
  const game = useGame();
  const [config] = useState(() => loadConfig(section));
  const setupPath = section === 'wing' ? '/curiosities' : '/endless';
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [status, setStatus] = useState<'generating' | 'playing' | 'error' | 'summary'>('generating');
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts>(zero);
  const [xp, setXp] = useState(0);
  const [paused, setPaused] = useState(false);
  const [played, setPlayed] = useState<Played[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [showMistakes, setShowMistakes] = useState(false);
  const streakAtStart = useRef(game.profile.streak.current);
  const [sessionId, setSessionId] = useState(() => randomSeed(8));
  const startedAt = useRef(Date.now());
  const prefetched = useRef<Puzzle | null>(null);
  const selRng = useRef(createRng(randomSeed()));
  const historyRef = useRef(game.history);
  historyRef.current = game.history;
  const profileRef = useRef(game.profile);
  profileRef.current = game.profile;
  const recorded = useRef(false);

  const done = counts.correct + counts.incorrect + counts.revealed + counts.skipped;

  const makePuzzle = useCallback(
    (profile: Profile): Puzzle => {
      const category: Category = pickCategory(config.categories, historyRef.current, selRng.current);
      const difficulty: Difficulty = config.difficulty === 'adaptive' ? profile.categories[category].level : config.difficulty;
      return generatePuzzle({ category, difficulty, recent: historyRef.current, rng: selRng.current, decks: game.decks }).puzzle;
    },
    [config, game.decks],
  );

  const showNext = useCallback(() => {
    setStatus('generating');
    setError(null);
    const ready = prefetched.current;
    prefetched.current = null;
    window.setTimeout(() => {
      try {
        const p = ready ?? makePuzzle(profileRef.current);
        game.noteShown(p);
        setPuzzle(p);
        setStatus('playing');
      } catch (e) {
        setError((e as Error).message);
        setStatus('error');
      }
    }, 30);
  }, [makePuzzle, game]);

  useEffect(() => {
    showNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const saveSummary = useCallback(() => {
    if (recorded.current || done === 0) return;
    recorded.current = true;
    const s: SessionSummary = {
      id: sessionId,
      mode: section,
      startedAt: startedAt.current,
      endedAt: Date.now(),
      categories: config.categories,
      difficulty: config.difficulty,
      timed: config.timed,
      hints: config.hints,
      counts,
      xp,
    };
    game.addSession(s);
  }, [done, sessionId, config, counts, xp, game]);

  // store the summary if the player navigates away mid-session
  const saveRef = useRef(saveSummary);
  saveRef.current = saveSummary;
  useEffect(() => () => saveRef.current(), []);

  const atLimit = config.length !== null && done >= config.length;

  const next = () => {
    if (atLimit) {
      saveSummary();
      setStatus('summary');
      return;
    }
    showNext();
  };

  const restart = () => {
    saveSummary();
    recorded.current = false;
    prefetched.current = null;
    setCounts(zero());
    setXp(0);
    setPlayed([]);
    setNote(null);
    setShowMistakes(false);
    streakAtStart.current = game.profile.streak.current;
    startedAt.current = Date.now();
    setPaused(false);
    setSessionId(randomSeed(8));
  };

  const end = () => {
    saveSummary();
    setStatus('summary');
  };

  if (status === 'summary') {
    const answered = counts.correct + counts.incorrect + counts.revealed;
    const mistakes = played.filter((x) => x.outcome === 'incorrect' || x.outcome === 'revealed');
    const hardest = played.filter((x) => x.outcome === 'correct').sort((a, b) => b.difficulty - a.difficulty || b.timeMs - a.timeMs)[0];
    const byCat = [...new Set(played.map((x) => x.category))].map((c) => {
      const mine = played.filter((x) => x.category === c && x.outcome !== 'skipped');
      return { c, n: mine.length, ok: mine.filter((x) => x.outcome === 'correct').length };
    });
    const streakNow = game.profile.streak.current;
    const total = Math.max(1, done);
    const sent = played.map((x) => ({ ...x, result: toResult(x) }));
    return (
      <div className="screen narrow session-summary">
        <h1>Session complete</h1>
        <div className="summary-grid">
          <Stat label="Solved" value={counts.correct} />
          <Stat label="Missed" value={counts.incorrect} />
          <Stat label="Revealed" value={counts.revealed} />
          <Stat label="Skipped" value={counts.skipped} />
          <Stat label="Accuracy" value={answered ? `${Math.round((counts.correct / answered) * 100)}%` : '—'} />
          <Stat label="XP earned" value={`+${xp}`} />
        </div>
        <section className="panel" aria-labelledby="outcomes-h">
          <h2 id="outcomes-h">How it went</h2>
          <div className="outcome-bar" aria-hidden="true">
            {(['correct', 'incorrect', 'revealed', 'skipped'] as const).map((o) => (counts[o] ? <span key={o} className={`ob-${o}`} style={{ width: `${(counts[o] / total) * 100}%` }} /> : null))}
          </div>
          <ul className="outcome-legend">
            <li className="ob-correct">
              <Icon name="check" size={14} /> {counts.correct} solved
            </li>
            <li className="ob-incorrect">
              <Icon name="cross" size={14} /> {counts.incorrect} missed
            </li>
            <li className="ob-revealed">
              <Icon name="unlock" size={14} /> {counts.revealed} revealed
            </li>
            <li className="ob-skipped">
              <Icon name="skip" size={14} /> {counts.skipped} skipped
            </li>
          </ul>
          {byCat.length > 1 && (
            <>
              <h3>By {section === 'wing' ? 'room' : 'category'}</h3>
              <ul className="cat-bars">
                {byCat.map((x) => (
                  <li key={x.c} className={`cat-${x.c}`}>
                    <span className="cat-bars-name">{CATEGORY_INFO[x.c].name}</span>
                    <span className="cp-bar" aria-hidden="true">
                      <span style={{ width: `${x.n ? (x.ok / x.n) * 100 : 0}%` }} />
                    </span>
                    <span className="small">
                      {x.ok} of {x.n}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <dl className="kv summary-facts">
            <dt>Correct-answer streak</dt>
            <dd>
              {streakAtStart.current} → {streakNow}
              {streakNow > streakAtStart.current ? ' (up)' : streakNow < streakAtStart.current ? ' (reset by a miss)' : ''}
            </dd>
            <dt>Hardest puzzle solved</dt>
            <dd>{hardest ? `${hardest.title} — ${DIFFICULTY_NAMES[hardest.difficulty]}` : 'None this time'}</dd>
          </dl>
          <p className="muted small">Skipped puzzles are not counted as wrong answers.</p>
        </section>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={restart}>
            <Icon name="restart" /> New session with the same settings
          </button>
          {mistakes.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => setShowMistakes((v) => !v)} aria-expanded={showMistakes} aria-controls="mistakes">
              <Icon name="back" /> Review mistakes ({mistakes.length})
            </button>
          )}
          {done > 0 && (
            <>
              <ShareResult card={resultCard(section === 'wing' ? 'Curiosity Wing' : 'Endless', dayNumber(new Date(startedAt.current)), played.map(toResult))} candidates={sent} />
              <ChallengeButton candidates={sent} className="btn btn-ghost" />
            </>
          )}
          <a className="btn btn-ghost" href={href(setupPath)}>
            Change settings
          </a>
          <a className="btn btn-ghost" href={href('/dashboard')}>
            View progress
          </a>
        </div>
        {showMistakes && (
          <section id="mistakes" className="panel" aria-label="Mistakes to review">
            <ul className="mistake-list">
              {mistakes.map((m, i) => (
                <li key={i}>
                  <span>
                    <strong>{m.title}</strong>
                    <span className="muted small">
                      {CATEGORY_INFO[m.category].name} · {DIFFICULTY_NAMES[m.difficulty]} · {m.outcome === 'revealed' ? 'revealed' : 'missed'}
                    </span>
                  </span>
                  <a className="btn btn-secondary" href={href(`/replay/${encodeURIComponent(refKey(m.ref))}`)}>
                    Try it again
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  const cats = config.categories.length === 1 ? CATEGORY_INFO[config.categories[0]].name : `Mixed (${config.categories.length} ${section === 'wing' ? 'rooms' : 'categories'})`;

  return (
    <div className="screen play">
      <div className="session-bar session-strip" role="region" aria-label="Session controls">
        <div className="session-strip-row">
          <div className="session-info">
            <strong>{cats}</strong>
            <span className="muted">{config.difficulty === 'adaptive' ? 'Adaptive difficulty' : DIFFICULTY_NAMES[config.difficulty]}</span>
            <span className="session-count">
              Puzzle {done + (status === 'playing' ? 1 : 0)} {config.length ? `of ${config.length}` : <span aria-label="of an unlimited session">· ∞</span>}
            </span>
            <span className="session-score" aria-label={`Session results: ${counts.correct} solved, ${counts.incorrect + counts.revealed} not solved, ${counts.skipped} skipped`}>
              <Icon name="check" /> {counts.correct} <Icon name="cross" /> {counts.incorrect + counts.revealed} <Icon name="skip" /> {counts.skipped}
            </span>
          </div>
          <div className="row-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
              <Icon name={paused ? 'play' : 'pause'} /> {paused ? 'Resume' : 'Pause'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={restart}>
              <Icon name="restart" /> Restart
            </button>
            <button type="button" className="btn btn-ghost" onClick={end}>
              End session
            </button>
          </div>
        </div>
        <div
          className={`session-progress${config.length ? '' : ' is-endless'}`}
          role={config.length ? 'progressbar' : undefined}
          aria-label={config.length ? 'Session progress' : undefined}
          aria-valuemin={config.length ? 0 : undefined}
          aria-valuemax={config.length ?? undefined}
          aria-valuenow={config.length ? done : undefined}
        >
          <span style={config.length ? { width: `${(done / config.length) * 100}%` } : undefined} />
        </div>
        {note && (
          <p className="session-note" role="status">
            {note}
          </p>
        )}
      </div>

      {status === 'generating' && (
        <div className="generating" role="status">
          <span className="spinner" aria-hidden /> Generating and validating the next puzzle…
        </div>
      )}
      {status === 'error' && (
        <div className="panel error-panel" role="alert">
          <h2>Could not build a puzzle</h2>
          <p>{error}</p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={showNext}>
              Try again
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => navigate(setupPath)}>
              Change settings
            </button>
          </div>
        </div>
      )}
      {status === 'playing' && puzzle && (
        <div className={`play-area${paused ? ' is-paused' : ''}`}>
          {paused && (
            <div className="pause-overlay" role="dialog" aria-label="Paused">
              <p>Paused — the puzzle is hidden and the timer is stopped.</p>
              <button type="button" className="btn btn-primary" onClick={() => setPaused(false)}>
                <Icon name="play" /> Resume
              </button>
            </div>
          )}
          {/* inert: while paused nothing inside can take focus or keys (e.g. a grid being typed into) */}
          <div aria-hidden={paused} inert={paused} className="play-content">
            <PuzzlePlayer
              key={puzzle.id}
              puzzle={puzzle}
              hintsEnabled={config.hints}
              timeLimitSec={config.timed ? config.timerSeconds : null}
              replay={false}
              mode={section}
              paused={paused}
              nextLabel={atLimit ? 'See session summary' : 'Next puzzle'}
              onFinished={(rec, res) => {
                setCounts((c) => ({ ...c, [rec.outcome]: c[rec.outcome] + 1 }));
                setPlayed((l) => [...l, { ref: rec.ref, title: rec.title, category: rec.category, difficulty: rec.difficulty, outcome: rec.outcome, hintsUsed: rec.hintsUsed, timeMs: rec.timeMs }]);
                setNote(null);
                setXp((x) => x + res.xp);
                // prepare the next puzzle while the explanation is being read
                window.setTimeout(() => {
                  try {
                    if (!prefetched.current && !(config.length !== null && done + 1 >= config.length)) prefetched.current = makePuzzle(res.profile);
                  } catch {
                    prefetched.current = null;
                  }
                }, 120);
              }}
              onNext={next}
              onSkip={() => {
                setCounts((c) => ({ ...c, skipped: c.skipped + 1 }));
                setPlayed((l) => [
                  ...l,
                  {
                    ref: { generator: puzzle.generator, version: puzzle.version, difficulty: puzzle.difficulty, seed: puzzle.seed },
                    title: puzzle.title,
                    category: puzzle.category,
                    difficulty: puzzle.difficulty,
                    outcome: 'skipped',
                    hintsUsed: 0,
                    timeMs: 0,
                  },
                ]);
                setNote(`Skipped “${puzzle.title}” — skipping is not counted as a wrong answer.`);
                if (config.length !== null && done + 1 >= config.length) {
                  setStatus('summary');
                  return;
                }
                showNext();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
