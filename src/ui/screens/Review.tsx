/** Mistake review (Phase 9.6): the due items one after another, each as a new puzzle of the same kind. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRng, randomSeed } from '../../engine/rng';
import type { Puzzle } from '../../engine/types';
import { dayNumber, dayText } from '../../state/dates';
import type { ReviewItem, ReviewResult } from '../../state/review';
import { dueItems, nextDue, reviewKey, reviewPuzzle } from '../../state/review';
import { useGame } from '../GameContext';
import { Icon } from '../components/Icon';
import { PuzzlePlayer } from '../play/PuzzlePlayer';
import { href } from '../router';

const STEP_TEXT = ['', 'first review', 'second review', 'third review', 'last review'];
const comeBack = (next: ReviewResult['next']) =>
  next === 'mastered' ? 'Mastered: this kind of puzzle leaves your review deck.' : next === null ? null : next === 1 ? 'It comes back tomorrow.' : `It comes back in ${next} days.`;

export function ReviewScreen() {
  const game = useGame();
  const { review, settings, noteShown, dropReview } = game;
  const today = dayNumber();
  // the round is fixed when the screen opens, so a skipped item does not come straight back
  const [queue] = useState<ReviewItem[]>(() => (settings.reviewMistakes ? dueItems(review, today) : []));
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState<{ puzzle: Puzzle; same: boolean } | null>(null);
  const [next, setNext] = useState<ReviewResult['next']>(null);
  const [counts, setCounts] = useState({ solved: 0, played: 0, mastered: 0 });
  const rng = useRef(createRng(randomSeed()));
  const item = queue[at];

  const prepare = useCallback(() => {
    setShown(null);
    setNext(null);
    if (!item) return;
    const id = window.setTimeout(() => {
      const found = reviewPuzzle(item, rng.current);
      if (!found) {
        // the generator is gone: the item is dropped and the round goes on
        dropReview(reviewKey(item));
        setAt((k) => k + 1);
        return;
      }
      noteShown(found.puzzle);
      setShown(found);
    }, 30);
    return () => window.clearTimeout(id);
  }, [item, dropReview, noteShown]);
  useEffect(() => prepare(), [prepare]);

  if (!item) {
    const later = nextDue(review, today);
    return (
      <div className="screen narrow">
        <h1>{queue.length ? 'Review done' : 'Mistake review'}</h1>
        {counts.played > 0 && (
          <p className="lead" role="status">
            {counts.solved} of {counts.played} solved{counts.mastered ? `, ${counts.mastered} mastered` : ''}.
          </p>
        )}
        {!settings.reviewMistakes ? (
          <p>Reviews are turned off in Settings, under Gameplay.</p>
        ) : later !== null ? (
          <p>
            Nothing else is due today. The next review is on {dayText(later)}, and {review.items.length} {review.items.length === 1 ? 'puzzle is' : 'puzzles are'} in your deck.
          </p>
        ) : review.items.length ? (
          <p>The puzzles you skipped are still due. Come back to them whenever you like.</p>
        ) : (
          <p>Your review deck is empty. A puzzle you miss comes back here the next day, as a new puzzle of the same kind.</p>
        )}
        <div className="actions">
          <a className="btn btn-primary" href={href('/')}>
            Go to Home
          </a>
          <a className="btn btn-ghost" href={href('/dashboard')}>
            View progress
          </a>
        </div>
      </div>
    );
  }

  const note = comeBack(next);
  return (
    <div className="screen play">
      <div className="session-bar">
        <div className="session-info">
          <strong>
            <Icon name="restart" /> Mistake review
          </strong>
          <span className="session-count">
            Puzzle {at + 1} of {queue.length}
          </span>
          <span className="muted">
            {shown && !shown.same ? 'A similar puzzle' : 'A new puzzle of a kind you missed'} · {STEP_TEXT[item.step]}
          </span>
        </div>
      </div>
      {note && (
        <p className="session-note" role="status">
          {note}
        </p>
      )}
      {!shown ? (
        <div className="generating" role="status">
          <span className="spinner" aria-hidden /> Finding a new puzzle of this kind…
        </div>
      ) : (
        <PuzzlePlayer
          key={shown.puzzle.id}
          puzzle={shown.puzzle}
          hintsEnabled={settings.defaultHints}
          timeLimitSec={null}
          replay={false}
          mode="review"
          onFinished={(rec) => {
            const r = game.finishReview(reviewKey(item), rec.outcome, shown.puzzle);
            setNext(r);
            setCounts((c) => ({ solved: c.solved + (rec.outcome === 'correct' ? 1 : 0), played: c.played + 1, mastered: c.mastered + (r === 'mastered' ? 1 : 0) }));
          }}
          nextLabel={at + 1 < queue.length ? 'Next review' : 'Finish the review'}
          onNext={() => setAt(at + 1)}
          onSkip={() => setAt(at + 1)}
        />
      )}
    </div>
  );
}

/** The review section on the Progress screen. */
export function ReviewSummary() {
  const { review, settings } = useGame();
  const today = dayNumber();
  const due = dueItems(review, today).length;
  const later = nextDue(review, today);
  return (
    <section className="panel" aria-labelledby="review-h">
      <h2 id="review-h">Mistake review</h2>
      <p>Puzzles you miss come back after 1, 3, 7 and 14 days, each time as a new puzzle of the same kind.</p>
      <dl className="kv">
        <dt>Mistakes mastered</dt>
        <dd>{review.mastered}</dd>
        <dt>Due now</dt>
        <dd>{due}</dd>
        <dt>Waiting</dt>
        <dd>
          {review.items.length - due}
          {later !== null && ` (next on ${dayText(later)})`}
        </dd>
      </dl>
      {!settings.reviewMistakes ? (
        <p className="muted small">Reviews are turned off in Settings, under Gameplay. Your deck is kept.</p>
      ) : (
        due > 0 && (
          <a className="btn btn-primary" href={href('/review')}>
            Review {due === 1 ? '1 puzzle' : `${due} puzzles`} <Icon name="arrow" />
          </a>
        )
      )}
    </section>
  );
}
