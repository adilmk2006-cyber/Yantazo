/** The one-minute tour (Phase 9.7): five short pages, then one guided puzzle that is not recorded. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { regeneratePuzzle } from '../../engine/registry';
import { TOUR_REF } from '../../state/tour';
import { useGame } from '../GameContext';
import { Icon } from '../components/Icon';
import { NARROW, useMediaQuery } from '../hooks';
import { PuzzlePlayer } from '../play/PuzzlePlayer';
import { href, navigate } from '../router';
import { openWingRooms } from '../sessionConfig';

/** The card on Home. It is only ever shown there, so it never covers a shared puzzle or a challenge. */
export function TourOffer() {
  const { meta, setMeta } = useGame();
  if (meta.tour !== 'offer') return null;
  return (
    <section className="card reminder-card" aria-labelledby="tour-offer-h">
      <Icon name="vault" size={26} />
      <div>
        <h2 id="tour-offer-h">Take a 1-minute tour?</h2>
        <p className="muted small">See what is in the vault, how hints and XP work, and try one easy puzzle.</p>
      </div>
      <div className="reminder-actions">
        <a className="btn btn-primary" href={href('/tour')}>
          Take the tour
        </a>
        <button type="button" className="btn btn-ghost" onClick={() => setMeta({ tour: 'done' })}>
          Skip the tour
        </button>
      </div>
    </section>
  );
}

interface Page {
  icon: string;
  title: string;
  body: React.ReactNode;
}

type Point = 'prompt' | 'options' | 'hint';
const POINTS: Record<Point, string> = {
  prompt: 'Start with the question and the drawing above the options. Here the empty corner of the grid needs a panel.',
  options: 'These are the options. Pick the one that fits, with the mouse, by touch, or with Tab and the arrow keys.',
  hint: 'Stuck? Each hint gives a bit more help, and there are three. When you are ready, choose “Submit answer”.',
};
const TARGET = { options: '.tour-play .choices', hint: '.tour-play .hints', explanation: '.tour-play .explain' };
const ORDER: Point[] = ['prompt', 'options', 'hint'];

function usePages(): Page[] {
  const narrow = useMediaQuery(NARROW);
  const wing = openWingRooms().length > 0;
  return [
    {
      icon: 'vault',
      title: 'Welcome to MINDVAULT',
      body: (
        <>
          <p>This is a place to practise reasoning with puzzles that never run out. Each one is made on your device, checked to have one defensible answer, and explained step by step.</p>
          <p>It is practice and fun, not an IQ test. Your results stay on this device.</p>
        </>
      ),
    },
    {
      icon: 'infinity',
      title: 'Where to play',
      body: (
        <ul>
          <li>
            <strong>Endless</strong>: patterns, logic, riddles, space and memory, at a level that adapts to you.
          </li>
          {wing && (
            <li>
              <strong>Curiosity Wing</strong>: classic puzzles, paradoxes and games.
            </li>
          )}
          <li>
            <strong>Mysteries</strong>: written cases with evidence, interviews and a culprit.
          </li>
          <li>
            <strong>Daily</strong> and <strong>Heist</strong>: five puzzles a day, and one bigger challenge a week.
          </li>
        </ul>
      ),
    },
    {
      icon: 'bulb',
      title: 'When you get stuck',
      body: (
        <ul>
          <li>
            <strong>Hints</strong> help in three steps and never give the answer away.
          </li>
          <li>
            <strong>Reveal answer</strong> shows the solution and counts the puzzle as not solved.
          </li>
          <li>
            <strong>Skip</strong> moves on without counting as a wrong answer.
          </li>
        </ul>
      ),
    },
    {
      icon: 'trophy',
      title: 'How XP works',
      body: (
        <>
          <p>A solved puzzle earns XP, and harder ones earn more. Each hint takes a fifth off. Revealed and skipped puzzles earn nothing.</p>
          <p>XP raises your level. Progress shows your practice statistics, which describe your play here and nothing else.</p>
        </>
      ),
    },
    {
      icon: 'gear',
      title: 'Make it yours',
      body: (
        <p>
          Settings has text size, contrast, motion, hints, timing and backups. {narrow ? 'Find it under “More” at the bottom of the screen.' : 'Find it under “More” at the top of the screen.'} You can
          replay this tour from there too.
        </p>
      ),
    },
  ];
}

export function TourScreen() {
  const { setMeta } = useGame();
  const pages = usePages();
  const puzzle = useMemo(() => regeneratePuzzle(TOUR_REF), []);
  const [at, setAt] = useState(0);
  const [point, setPoint] = useState<Point | 'explanation'>('prompt');
  const heading = useRef<HTMLHeadingElement>(null);
  const total = pages.length + (puzzle ? 1 : 0);
  const guided = at === pages.length;

  useEffect(() => {
    // the guided puzzle puts the focus on its own title
    if (!guided) heading.current?.focus();
  }, [at, guided]);

  // bring the part being explained into view
  useEffect(() => {
    if (guided && point !== 'prompt') document.querySelector(TARGET[point])?.scrollIntoView?.({ block: 'nearest' });
  }, [guided, point]);

  const leave = () => {
    setMeta({ tour: 'done' });
    navigate('/');
  };

  const bar = (
    <div className="tour-bar">
      <span className="muted">
        Step {at + 1} of {total}
      </span>
      <button type="button" className="btn btn-ghost" onClick={leave}>
        Skip the tour
      </button>
    </div>
  );

  if (guided && puzzle) {
    const done = point === 'explanation';
    const k = done ? ORDER.length : ORDER.indexOf(point);
    return (
      <div className={`screen play tour-play point-${point}`}>
        {done ? null : bar}
        <h1 className="sr-only">Guided puzzle</h1>
        <aside className="tour-coach" aria-label="Guide">
          <Icon name="bulb" />
          <p aria-live="polite">
            {done ? 'Every puzzle ends with its explanation: the rule, the steps, and why each other option fails. That is the whole tour. This puzzle was not recorded.' : POINTS[point]}
          </p>
          {!done && k < ORDER.length - 1 && (
            <button type="button" className="btn btn-secondary" onClick={() => setPoint(ORDER[k + 1])}>
              Show me the next part
            </button>
          )}
        </aside>
        <PuzzlePlayer puzzle={puzzle} hintsEnabled timeLimitSec={null} replay={false} mode="endless" unrecorded onFinished={() => setPoint('explanation')} nextLabel="Finish the tour" onNext={leave} />
      </div>
    );
  }

  const page = pages[Math.min(at, pages.length - 1)];
  return (
    <div className="screen narrow tour">
      {bar}
      <section className="panel" aria-labelledby="tour-h">
        <h1 id="tour-h" tabIndex={-1} ref={heading}>
          <Icon name={page.icon} /> {page.title}
        </h1>
        {page.body}
        <div className="actions">
          {at > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => setAt(at - 1)}>
              Back
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => (at + 1 < total ? setAt(at + 1) : leave())}>
            {at + 1 === total ? 'Finish the tour' : at === pages.length - 1 ? 'Try a puzzle' : 'Next'} <Icon name="arrow" />
          </button>
        </div>
      </section>
    </div>
  );
}
