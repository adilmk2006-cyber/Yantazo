/** Suspect cards (W11): who is a criminal and who is innocent — the answer, or the player's marks with wrong ones crossed. */
import type { PersonsVisual } from '../../engine/types';
import { describePersons } from '../../engine/grids/describe';

export function PersonsView({ v, label }: { v: PersonsVisual; label?: string }) {
  return (
    <div className="viz-persons" role="img" aria-label={label ?? describePersons(v)} style={{ gridTemplateColumns: `repeat(${v.cols}, minmax(0, 1fr))` }}>
      {v.people.map((x, i) => (
        <div key={i} className={`pv-card${x.state ? ` is-${x.state}` : ''}${x.wrong ? ' is-wrong' : ''}`}>
          <span className="pv-name">{x.name}</span>
          <span className="pv-job">{x.job}</span>
          <span className="pv-state">
            {x.state === 'criminal' ? 'Criminal' : x.state === 'innocent' ? 'Innocent' : '—'}
            {x.wrong && <span className="pv-x"> ✗</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
