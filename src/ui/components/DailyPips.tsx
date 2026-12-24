/**
 * The day's five puzzles as pips (Phase 6a): each shows its tier with small
 * marks and its state by shape as well as colour — solved (filled, tick),
 * missed (outlined, cross), revealed (outlined, open lock), skipped (dashed,
 * arrow), not played (dashed, empty) and retired (struck through).
 */
import type { Difficulty } from '../../engine/types';
import { DIFFICULTY_NAMES } from '../../engine/types';
import type { Outcome } from '../../state/progress';
import { Icon } from './Icon';

export type PipState = Outcome | 'open' | 'retired';

const WORD: Record<PipState, string> = {
  correct: 'solved',
  incorrect: 'missed',
  revealed: 'answer revealed',
  skipped: 'skipped',
  open: 'not played yet',
  retired: 'retired after an update',
};
const ICON: Partial<Record<PipState, string>> = { correct: 'check', incorrect: 'cross', revealed: 'unlock', skipped: 'skip' };

export function DailyPips({ tiers, states, size = 'md' }: { tiers: readonly Difficulty[]; states: PipState[]; size?: 'md' | 'lg' }) {
  return (
    <ol className={`daily-pips pips-${size}`} aria-label="Today’s puzzles">
      {tiers.map((d, i) => {
        const st = states[i] ?? 'open';
        return (
          <li key={i} className={`pip is-${st}`}>
            <span className="pip-dot" aria-hidden="true">
              {ICON[st] && <Icon name={ICON[st]!} size={size === 'lg' ? 18 : 14} />}
            </span>
            <span className="pip-tier" aria-hidden="true">
              {Array.from({ length: d }, (_, k) => (
                <i key={k} />
              ))}
            </span>
            <span className="sr-only">
              Puzzle {i + 1}, {DIFFICULTY_NAMES[d]}: {WORD[st]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
