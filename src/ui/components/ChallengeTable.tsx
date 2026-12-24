/** Phase 9.4 — two sets of results side by side. Every result has an icon and a word, never only a colour. */
import type { Puzzle, PuzzleRef } from '../../engine/types';
import { CATEGORY_INFO, DIFFICULTY_NAMES } from '../../engine/types';
import type { PuzzleResult } from '../../state/challenges';
import { compareResults, totals } from '../../state/challenges';
import type { Outcome } from '../../state/progress';
import { refKey } from '../../state/stores';
import { Icon } from './Icon';

const WORD: Record<Outcome, string> = { correct: 'Solved', incorrect: 'Missed', revealed: 'Revealed', skipped: 'Skipped' };
const ICON: Record<Outcome, string> = { correct: 'check', incorrect: 'cross', revealed: 'unlock', skipped: 'skip' };

export const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
const hintsText = (n: number) => `${n} hint${n === 1 ? '' : 's'}`;

export function ResultText({ r }: { r: PuzzleResult | null }) {
  if (!r) return <span className="muted small">Not played</span>;
  return (
    <span className="result-text">
      <span className={`outcome outcome-${r.outcome}`}>
        <Icon name={ICON[r.outcome]} size={14} /> {WORD[r.outcome]}
      </span>
      {r.outcome !== 'skipped' && (
        <span className="muted small">
          {hintsText(r.hints)} · {clock(r.secs)}
        </span>
      )}
    </span>
  );
}

export function verdict(mine: readonly (PuzzleResult | null)[], theirs: readonly PuzzleResult[], them: string): string {
  const { ahead, by } = compareResults(mine, theirs);
  if (ahead === 'level') return 'A dead heat: the same solves, hints and time.';
  const who = ahead === 'me' ? 'You finish ahead' : `${them} finishes ahead`;
  return `${who}, ${by === 'solved' ? 'with more puzzles solved' : by === 'hints' ? 'with fewer hints' : 'with the faster time'}.`;
}

export function ChallengeTable({ refs, puzzles, mine, theirs, them }: { refs: PuzzleRef[]; puzzles: (Puzzle | null)[]; mine: (PuzzleResult | null)[]; theirs: PuzzleResult[]; them: string }) {
  const a = totals(mine);
  const b = totals(theirs);
  const n = refs.length;
  return (
    <table className="challenge-table">
      <caption className="sr-only">Your results and {them}’s, puzzle by puzzle</caption>
      <thead>
        <tr>
          <th scope="col">Puzzle</th>
          <th scope="col">You</th>
          <th scope="col">{them}</th>
        </tr>
      </thead>
      <tbody>
        {refs.map((r, i) => (
          <tr key={refKey(r)}>
            <th scope="row">
              {puzzles[i]?.title ?? `Puzzle ${i + 1}`}
              {puzzles[i] && (
                <span className="muted small">
                  {CATEGORY_INFO[puzzles[i]!.category].short} · {DIFFICULTY_NAMES[r.difficulty]}
                </span>
              )}
            </th>
            <td>
              <ResultText r={mine[i]} />
            </td>
            <td>
              <ResultText r={theirs[i]} />
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          {[a, b].map((t, i) => (
            <td key={i}>
              <strong>
                {t.solved} of {n} solved
              </strong>
              <span className="muted small">
                {hintsText(t.hints)} · {clock(t.secs)}
              </span>
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}
