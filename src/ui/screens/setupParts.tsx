/**
 * Setup sections shared by Endless Reasoning and the Curiosity Wing
 * (Phase 6a): difficulty cards with the four tier names and blurbs plus the
 * adaptive option, switches for hints and the timer that say "On"/"Off",
 * the session length, and a live summary of the session about to start.
 */
import type { Difficulty } from '../../engine/types';
import { CATEGORY_INFO, DIFFICULTIES, DIFFICULTY_BLURBS, DIFFICULTY_NAMES } from '../../engine/types';
import { Icon } from '../components/Icon';
import { SegmentedControl, Toggle } from '../primitives';
import type { SessionConfig } from '../sessionConfig';

function TierMarks({ d }: { d: Difficulty }) {
  return (
    <span className="tier-marks" aria-hidden="true">
      {[1, 2, 3, 4].map((k) => (
        <i key={k} className={k <= d ? 'is-on' : undefined} />
      ))}
    </span>
  );
}

export function SessionSettings({ cfg, set }: { cfg: SessionConfig; set(p: Partial<SessionConfig>): void }) {
  return (
    <>
      <section className="panel setup-panel" aria-labelledby="diff-h">
        <h2 id="diff-h">Difficulty</h2>
        <div className="radio-cards tier-cards" role="radiogroup" aria-labelledby="diff-h">
          <label className={`radio-card tier-card tier-adaptive${cfg.difficulty === 'adaptive' ? ' is-on' : ''}`}>
            <input type="radio" name="difficulty" checked={cfg.difficulty === 'adaptive'} onChange={() => set({ difficulty: 'adaptive' })} />
            <span className="tier-card-head">
              <strong>Adaptive</strong>
              <span className="tier-badge">Recommended</span>
            </span>
            <span className="muted small">Each category adjusts separately to your recent first-attempt results and hint use.</span>
            <span className="tier-state" aria-hidden="true">
              {cfg.difficulty === 'adaptive' ? (
                <>
                  <Icon name="check" size={14} /> Selected
                </>
              ) : (
                'Select'
              )}
            </span>
          </label>
          {DIFFICULTIES.map((d: Difficulty) => (
            <label key={d} className={`radio-card tier-card${cfg.difficulty === d ? ' is-on' : ''}`}>
              <input type="radio" name="difficulty" checked={cfg.difficulty === d} onChange={() => set({ difficulty: d })} />
              <span className="tier-card-head">
                <strong>{DIFFICULTY_NAMES[d]}</strong>
                <TierMarks d={d} />
              </span>
              <span className="muted small">{DIFFICULTY_BLURBS[d]}</span>
              <span className="tier-state" aria-hidden="true">
                {cfg.difficulty === d ? (
                  <>
                    <Icon name="check" size={14} /> Selected
                  </>
                ) : (
                  'Select'
                )}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="panel setup-panel setup-options" aria-labelledby="opt-h">
        <h2 id="opt-h">Options</h2>
        <Toggle checked={cfg.hints} onChange={(v) => set({ hints: v })} label="Hints available" description="Three progressive hints per puzzle: a nudge, a clue and a big clue." />
        <Toggle checked={cfg.timed} onChange={(v) => set({ timed: v })} label="Timed play" description="Each puzzle ends when its timer runs out." />
        {cfg.timed && (
          <label className="field inline">
            <span className="field-label">Seconds per puzzle</span>
            <input type="number" min={20} max={600} step={10} value={cfg.timerSeconds} onChange={(e) => set({ timerSeconds: Math.min(600, Math.max(20, Number(e.target.value) || 120)) })} />
          </label>
        )}
        <div className="field">
          <span className="field-label" id="len-label">
            Session length
          </span>
          <SegmentedControl
            label="Session length"
            value={cfg.length}
            onChange={(v) => set({ length: v })}
            options={[
              { value: 10, label: 'Short (10)' },
              { value: 25, label: 'Standard (25)' },
              { value: null, label: 'Unlimited' },
            ]}
          />
        </div>
      </section>
    </>
  );
}

/** A live summary of the session the Start button will begin. */
export function SessionSummaryCard({ cfg, unit }: { cfg: SessionConfig; unit: 'category' | 'room' }) {
  const n = cfg.categories.length;
  const what = n === 0 ? `No ${unit} chosen yet` : n === 1 ? CATEGORY_INFO[cfg.categories[0]].name : `A mix of ${n} ${unit === 'room' ? 'rooms' : 'categories'}`;
  return (
    <aside className="session-preview" aria-live="polite" aria-label="Session summary">
      <h2>Your session</h2>
      <dl>
        <div>
          <dt>Puzzles from</dt>
          <dd>{what}</dd>
        </div>
        <div>
          <dt>Difficulty</dt>
          <dd>{cfg.difficulty === 'adaptive' ? 'Adaptive, per category' : DIFFICULTY_NAMES[cfg.difficulty]}</dd>
        </div>
        <div>
          <dt>Length</dt>
          <dd>{cfg.length ? `${cfg.length} puzzles` : 'Unlimited — end it whenever you like'}</dd>
        </div>
        <div>
          <dt>Hints</dt>
          <dd>{cfg.hints ? 'On' : 'Off'}</dd>
        </div>
        <div>
          <dt>Timer</dt>
          <dd>{cfg.timed ? `On, ${cfg.timerSeconds} s per puzzle` : 'Off'}</dd>
        </div>
      </dl>
    </aside>
  );
}

export function StartBar({ onStart, disabled, cfg, unit = 'category' }: { onStart(): void; disabled: boolean; cfg?: SessionConfig; unit?: 'category' | 'room' }) {
  return (
    <div className="start-bar">
      {cfg && <SessionSummaryCard cfg={cfg} unit={unit} />}
      <div className="actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={onStart} disabled={disabled}>
          <Icon name="play" /> Start session
        </button>
        {disabled && <span className="muted small">Choose at least one {unit} first.</span>}
      </div>
    </div>
  );
}
