/**
 * Settings (Phase 6d): grouped into Display, Accessibility, Gameplay and
 * Data, using the switch and segmented primitives, with every existing
 * control kept. Destructive actions use the danger button and a
 * confirmation dialog that names exactly what will be lost.
 */
import { useState } from 'react';
import { usageBytes } from '../../state/storage';
import type { Settings } from '../../state/stores';
import { useGame } from '../GameContext';
import type { SoundName } from '../sound';
import { canPlaySound, canVibrate, playSound, setSoundPrefs } from '../sound';
import { href } from '../router';
import { Dialog, SegmentedControl, Toggle } from '../primitives';
import { Icon } from '../components/Icon';
import { keyLabel, setShortcutsOpen } from '../shortcuts';
import { BackupPanel } from '../components/BackupPanel';

export function SettingsScreen() {
  const game = useGame();
  const s = game.settings;
  const [ask, setAsk] = useState<null | 'history' | 'all'>(null);
  /** Changes a sound setting and lets the player hear (or feel) the result at once. */
  const tune = (change: Partial<Settings>, sample?: SoundName) => {
    game.setSettings(change);
    setSoundPrefs({ ...s, ...change });
    if (sample) playSound(sample);
  };
  const [sounds, vibrates] = [canPlaySound(), canVibrate()];
  return (
    <div className="screen narrow settings">
      <h1>
        <Icon name="gear" size={26} /> Settings
      </h1>

      <section className="panel settings-group" aria-labelledby="set-display">
        <h2 id="set-display">
          <Icon name="eye" /> Display
        </h2>
        <div className="field">
          <span className="field-label">Text size</span>
          <SegmentedControl
            label="Text size"
            value={s.textSize}
            onChange={(v) => game.setSettings({ textSize: v })}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'large', label: 'Large' },
              { value: 'xlarge', label: 'Extra large' },
            ]}
          />
        </div>
        <div className="field">
          <span className="field-label">Mystery style</span>
          <SegmentedControl
            label="Mystery style"
            value={s.mysteryStyle}
            onChange={(v) => game.setSettings({ mysteryStyle: v })}
            options={[
              { value: 'vault', label: 'Vault' },
              { value: 'parchment', label: 'Parchment' },
            ]}
          />
          <span className="field-help">
            Parchment turns the case files, and only those, into aged paper with stamps, clips and pins.{s.highContrast ? ' High contrast is on, so they keep the Vault style for now.' : ''}
          </span>
        </div>
      </section>

      <section className="panel settings-group" aria-labelledby="set-a11y">
        <h2 id="set-a11y">
          <Icon name="user" /> Accessibility
        </h2>
        <div className="field">
          <span className="field-label">Motion</span>
          <SegmentedControl
            label="Motion"
            value={s.reducedMotion}
            onChange={(v) => game.setSettings({ reducedMotion: v })}
            options={[
              { value: 'system', label: 'Follow my system' },
              { value: 'on', label: 'Reduce motion' },
              { value: 'off', label: 'Allow animations' },
            ]}
          />
          <span className="field-help">With reduced motion nothing slides, draws or turns; the vault dial and the vault door stay still.</span>
        </div>
        <Toggle
          checked={s.highContrast}
          onChange={(v) => game.setSettings({ highContrast: v })}
          label="High contrast"
          description="Brighter outlines and text. Shading is always shown with patterns as well as colour."
        />
        <div className="field">
          <span className="field-label">Colour palette</span>
          <SegmentedControl
            label="Colour palette"
            value={s.palette}
            onChange={(v) => game.setSettings({ palette: v })}
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'red-green', label: 'Red-green safe' },
              { value: 'blue-yellow', label: 'Blue-yellow safe' },
            ]}
          />
          <ul className="palette-sample" aria-label="Sample of this palette">
            <li className="is-right">
              <Icon name="check" size={14} /> Right
            </li>
            <li className="is-wrong">
              <Icon name="cross" size={14} /> Wrong
            </li>
            <li className="is-highlight">
              <Icon name="bulb" size={14} /> Highlighted
            </li>
            <li className="is-selected">Selected</li>
          </ul>
          <span className="field-help">
            The safe palettes keep right and wrong, categories, charts and puzzle shading apart if you confuse red with green, or blue with yellow. Every colour also has a mark, a pattern or a word.
          </span>
        </div>
        <label className="field">
          <span className="field-label">Memorisation time: ×{s.exposureMultiplier.toFixed(2)}</span>
          <input type="range" min={0.5} max={3} step={0.25} value={s.exposureMultiplier} onChange={(e) => game.setSettings({ exposureMultiplier: Number(e.target.value) })} />
          <span className="field-help">Longer exposure makes memory puzzles easier. Observation results are always tracked separately from logic and reasoning.</span>
        </label>
        <div className="danger-row">
          <div>
            <strong>Keyboard shortcuts</strong>
            <span className="muted small">Everything can be played from the keyboard. Press {keyLabel('global.help')} on any page to see the keys that work there.</span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => setShortcutsOpen(true)}>
            Show shortcuts
          </button>
        </div>
      </section>

      <section className="panel settings-group" aria-labelledby="set-sound">
        <h2 id="set-sound">
          <Icon name="sound" /> Sound
        </h2>
        <Toggle
          checked={s.sound && sounds}
          onChange={(v) => tune({ sound: v }, 'correct')}
          disabled={!sounds}
          label="Sound"
          description={sounds ? 'Short tones made by your browser. Everything they tell you is also shown and read out.' : 'This browser cannot play sounds.'}
        />
        {s.sound && sounds && (
          <>
            <label className="field">
              <span className="field-label">Volume: {s.soundVolume}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={s.soundVolume}
                aria-valuetext={`${s.soundVolume}%`}
                onChange={(e) => tune({ soundVolume: Number(e.target.value) }, s.soundInterface ? 'select' : 'xp')}
              />
            </label>
            <Toggle
              checked={s.soundInterface}
              onChange={(v) => tune({ soundInterface: v }, 'select')}
              label="Interface sounds"
              description="Choosing, right and wrong answers, hints, and finds in a mystery."
            />
            <Toggle checked={s.soundRewards} onChange={(v) => tune({ soundRewards: v }, 'xp')} label="Reward sounds" description="XP, a new level, achievements and an opened vault." />
          </>
        )}
        <Toggle
          checked={s.vibration && vibrates}
          onChange={(v) => tune({ vibration: v }, 'correct')}
          disabled={!vibrates}
          label="Vibration"
          description={vibrates ? 'A short buzz for a right answer and a double one for a wrong answer, on phones that support it.' : 'This browser cannot vibrate.'}
        />
      </section>

      <section className="panel settings-group" aria-labelledby="set-play">
        <h2 id="set-play">
          <Icon name="play" /> Gameplay
        </h2>
        <Toggle checked={s.defaultHints} onChange={(v) => game.setSettings({ defaultHints: v })} label="Hints on by default" description="New sessions start with the three hints available." />
        <Toggle checked={s.confirmReveal} onChange={(v) => game.setSettings({ confirmReveal: v })} label="Ask before revealing an answer" description="Revealing counts the puzzle as not solved." />
        <Toggle
          checked={s.reviewMistakes}
          onChange={(v) => game.setSettings({ reviewMistakes: v })}
          label="Bring back puzzles I got wrong"
          description="A missed puzzle returns after 1, 3, 7 and 14 days as a new puzzle of the same kind."
        />
        <Toggle checked={s.defaultTimed} onChange={(v) => game.setSettings({ defaultTimed: v })} label="Timed sessions by default" />
        <label className="field">
          <span className="field-label">Default seconds per timed puzzle: {s.timerSeconds}</span>
          <input type="range" min={20} max={600} step={10} value={s.timerSeconds} onChange={(e) => game.setSettings({ timerSeconds: Number(e.target.value) })} />
        </label>
        <Toggle
          checked={s.observationPractice}
          onChange={(v) => game.setSettings({ observationPractice: v })}
          label="Observation practice mode"
          description="Lets you view a memorised scene again; those attempts are recorded as practice, not as first attempts."
        />
        <a className="btn btn-secondary" href={href('/tour')}>
          <Icon name="restart" /> Replay tutorial
        </a>
      </section>

      <section className="panel settings-group" aria-labelledby="set-data">
        <h2 id="set-data">
          <Icon name="vault" /> Data
        </h2>
        <p className="muted small">
          Everything is stored on this device only ({(usageBytes() / 1024).toFixed(1)} KB used). Puzzles are stored as seeds, not copies.{' '}
          {game.persistent ? '' : 'Storage is currently unavailable, so data lasts only for this tab.'}
        </p>
        <BackupPanel />
        <div className="danger-row">
          <div>
            <strong>Recent-puzzle memory</strong>
            <span className="muted small">Forgets which puzzle structures you have seen recently, so repeats are no longer avoided against them. Statistics are kept.</span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => setAsk('history')}>
            Reset recent-puzzle memory…
          </button>
        </div>
        <div className="danger-row">
          <div>
            <strong>All progress</strong>
            <span className="muted small">Statistics, achievements, saved puzzles, daily and heist records, mystery progress and settings.</span>
          </div>
          <button type="button" className="btn btn-danger" onClick={() => setAsk('all')}>
            Reset all progress…
          </button>
        </div>
      </section>

      <Dialog
        open={ask === 'history'}
        title="Reset recent-puzzle memory?"
        onClose={() => setAsk(null)}
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                game.resetHistory();
                setAsk(null);
                game.pushToast({ title: 'Recent puzzle memory cleared', tone: 'info' });
              }}
            >
              Forget recent puzzles
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setAsk(null)}>
              Cancel
            </button>
          </>
        }
      >
        <p>This forgets which puzzle structures you have seen recently, so new sessions may show similar puzzles again sooner. Your statistics, achievements and saved puzzles are kept.</p>
      </Dialog>
      <Dialog
        open={ask === 'all'}
        title="Reset all progress?"
        onClose={() => setAsk(null)}
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                game.resetAll();
                setAsk(null);
                game.pushToast({ title: 'All progress reset', tone: 'warning' });
              }}
            >
              Delete everything
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setAsk(null)}>
              Keep my progress
            </button>
          </>
        }
      >
        <p>
          This permanently deletes your{' '}
          <strong>statistics and XP, achievements, saved puzzles, recent puzzles and sessions, daily challenge and Vault Heist records, mystery case progress and settings</strong> on this device. It
          cannot be undone.
        </p>
      </Dialog>
    </div>
  );
}
