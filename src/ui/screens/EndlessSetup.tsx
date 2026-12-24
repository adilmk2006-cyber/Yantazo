import { useState } from 'react';
import type { Category } from '../../engine/types';
import { CATEGORY_INFO } from '../../engine/types';
import { generatorsFor } from '../../engine/registry';
import { Icon } from '../components/Icon';
import { navigate } from '../router';
import type { SessionConfig } from '../sessionConfig';
import { hasSavedConfig, loadConfig, saveConfig, sectionCategories } from '../sessionConfig';
import { useGame } from '../GameContext';
import { SessionSettings, StartBar } from './setupParts';

const TEXT = {
  title: 'Endless reasoning',
  lead: 'Choose what to practise. Puzzles are generated one at a time as you play — there is no fixed total.',
  heading: 'Categories',
  unit: 'category',
  all: 'Select all (mixed)',
  play: '/play',
};

export function EndlessSetup({ preset }: { preset: string | null }) {
  const section = 'endless';
  const { settings } = useGame();
  const offered = sectionCategories(section);
  const text = TEXT;
  const [cfg, setCfg] = useState<SessionConfig>(() => {
    const base = loadConfig(section);
    // first visit this tab: start from the player's default settings
    const withDefaults = hasSavedConfig(section) ? base : { ...base, hints: settings.defaultHints, timed: settings.defaultTimed, timerSeconds: settings.timerSeconds };
    if (preset === 'mixed') return { ...withDefaults, categories: [...offered] };
    if (preset && offered.includes(preset as Category)) return { ...withDefaults, categories: [preset as Category] };
    return withDefaults;
  });
  const set = (p: Partial<SessionConfig>) => setCfg((c) => ({ ...c, ...p }));
  const toggleCat = (c: Category) => set({ categories: cfg.categories.includes(c) ? cfg.categories.filter((x) => x !== c) : [...cfg.categories, c] });
  const start = () => {
    if (!cfg.categories.length) return;
    saveConfig(cfg);
    navigate(text.play);
  };
  return (
    <div className="screen setup">
      <h1>{text.title}</h1>
      <p className="lead">{text.lead}</p>

      <section className="panel" aria-labelledby="cat-h">
        <div className="panel-head">
          <h2 id="cat-h">{text.heading}</h2>
          <div className="row-actions">
            <button type="button" className="btn btn-ghost" onClick={() => set({ categories: [...offered] })}>
              {text.all}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => set({ categories: [] })}>
              Clear
            </button>
          </div>
        </div>
        <div className="toggle-grid">
          {offered.map((c) => {
            const on = cfg.categories.includes(c);
            return (
              <label key={c} className={`toggle-card cat-${c}${on ? ' is-on' : ''}`}>
                <input type="checkbox" checked={on} onChange={() => toggleCat(c)} />
                <Icon name={CATEGORY_INFO[c].icon} size={22} />
                <span>
                  <strong>{CATEGORY_INFO[c].name}</strong>
                  <span className="muted small">
                    {generatorsFor(c)
                      .map((g) => g.family)
                      .join(' · ')}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <p className="muted small" role="status">
          {cfg.categories.length === 0
            ? `Pick at least one ${text.unit}.`
            : cfg.categories.length === 1
              ? `Focused session: puzzles rotate between the families of this ${text.unit}.`
              : `Mixed session: the same ${text.unit} never appears twice in a row.`}
        </p>
      </section>

      <SessionSettings cfg={cfg} set={set} />

      <StartBar onStart={start} disabled={!cfg.categories.length} cfg={cfg} />
    </div>
  );
}
