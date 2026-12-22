/** Setup sections shared by Endless Reasoning and the Curiosity Wing: difficulty, options, start. */
import type { Difficulty } from "../../engine/types";
import {
  DIFFICULTIES,
  DIFFICULTY_BLURBS,
  DIFFICULTY_NAMES,
} from "../../engine/types";
import { Icon } from "../components/Icon";
import type { SessionConfig } from "../sessionConfig";

export function SessionSettings({
  cfg,
  set,
}: {
  cfg: SessionConfig;
  set(p: Partial<SessionConfig>): void;
}) {
  return (
    <>
      <section className="panel" aria-labelledby="diff-h">
        <h2 id="diff-h">Difficulty</h2>
        <div className="radio-cards" role="radiogroup" aria-labelledby="diff-h">
          <label
            className={`radio-card${cfg.difficulty === "adaptive" ? " is-on" : ""}`}
          >
            <input
              type="radio"
              name="difficulty"
              checked={cfg.difficulty === "adaptive"}
              onChange={() => set({ difficulty: "adaptive" })}
            />
            <strong>Adaptive</strong>
            <span className="muted small">
              Each category adjusts separately to your recent first-attempt
              results and hint use.
            </span>
          </label>
          {DIFFICULTIES.map((d: Difficulty) => (
            <label
              key={d}
              className={`radio-card${cfg.difficulty === d ? " is-on" : ""}`}
            >
              <input
                type="radio"
                name="difficulty"
                checked={cfg.difficulty === d}
                onChange={() => set({ difficulty: d })}
              />
              <strong>{DIFFICULTY_NAMES[d]}</strong>
              <span className="muted small">{DIFFICULTY_BLURBS[d]}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="panel options-grid" aria-label="Session options">
        <label className="switch">
          <input
            type="checkbox"
            checked={cfg.hints}
            onChange={(e) => set({ hints: e.target.checked })}
          />
          <span>
            <strong>Hints available</strong>
            <span className="muted small">
              Three progressive hints per puzzle.
            </span>
          </span>
        </label>
        <label className="switch">
          <input
            type="checkbox"
            checked={cfg.timed}
            onChange={(e) => set({ timed: e.target.checked })}
          />
          <span>
            <strong>Timed play</strong>
            <span className="muted small">
              Each puzzle ends when its timer runs out.
            </span>
          </span>
        </label>
        {cfg.timed && (
          <label className="field inline">
            <span className="field-label">Seconds per puzzle</span>
            <input
              type="number"
              min={20}
              max={600}
              step={10}
              value={cfg.timerSeconds}
              onChange={(e) =>
                set({
                  timerSeconds: Math.min(
                    600,
                    Math.max(20, Number(e.target.value) || 120),
                  ),
                })
              }
            />
          </label>
        )}
        <fieldset className="field inline">
          <legend className="field-label">Session length</legend>
          <div className="seg">
            {[
              { v: 10, l: "Short (10)" },
              { v: 25, l: "Standard (25)" },
              { v: null, l: "Unlimited" },
            ].map((o) => (
              <label
                key={String(o.v)}
                className={`seg-btn${cfg.length === o.v ? " is-on" : ""}`}
              >
                <input
                  type="radio"
                  name="length"
                  checked={cfg.length === o.v}
                  onChange={() => set({ length: o.v })}
                />
                {o.l}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
    </>
  );
}

export function StartBar({
  onStart,
  disabled,
}: {
  onStart(): void;
  disabled: boolean;
}) {
  return (
    <div className="actions">
      <button
        type="button"
        className="btn btn-primary btn-lg"
        onClick={onStart}
        disabled={disabled}
      >
        <Icon name="play" /> Start session
      </button>
    </div>
  );
}
