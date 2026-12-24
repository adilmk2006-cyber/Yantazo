/** A tier badge: the tier's name with one to four marks (shape, not only colour). */
import type { Difficulty } from '../../engine/types';
import { DIFFICULTY_NAMES } from '../../engine/types';

export function TierBadge({ d }: { d: Difficulty }) {
  return (
    <span className={`tier-badge-chip tier-${d}`}>
      <span className="tier-marks" aria-hidden="true">
        {[1, 2, 3, 4].map((k) => (
          <i key={k} className={k <= d ? 'is-on' : undefined} />
        ))}
      </span>
      {DIFFICULTY_NAMES[d]}
    </span>
  );
}
