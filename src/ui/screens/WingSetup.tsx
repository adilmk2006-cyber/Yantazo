/**
 * The Curiosity Wing setup: one card per open room, each with its own
 * illustration, what the room is about and the families inside it, then the
 * same difficulty and session options as Endless Reasoning.
 */
import { useState } from 'react';
import type { Category, WingCategory } from '../../engine/types';
import { CATEGORY_INFO } from '../../engine/types';
import { generatorsFor } from '../../engine/registry';
import { Icon } from '../components/Icon';
import { RoomArt } from '../render/RoomArt';
import { href, navigate } from '../router';
import { EmptyState } from '../primitives';
import type { SessionConfig } from '../sessionConfig';
import { hasSavedConfig, loadConfig, saveConfig, sectionCategories } from '../sessionConfig';
import { useGame } from '../GameContext';
import { SessionSettings, StartBar } from './setupParts';

export function WingSetup({ preset }: { preset: string | null }) {
  const { settings } = useGame();
  const rooms = sectionCategories('wing') as WingCategory[];
  const [cfg, setCfg] = useState<SessionConfig>(() => {
    const base = loadConfig('wing');
    const withDefaults = hasSavedConfig('wing') ? base : { ...base, hints: settings.defaultHints, timed: settings.defaultTimed, timerSeconds: settings.timerSeconds };
    if (preset === 'mixed') return { ...withDefaults, categories: [...rooms] };
    if (preset && rooms.includes(preset as WingCategory)) return { ...withDefaults, categories: [preset as Category] };
    return withDefaults;
  });
  const set = (p: Partial<SessionConfig>) => setCfg((c) => ({ ...c, ...p }));
  const toggle = (c: Category) => set({ categories: cfg.categories.includes(c) ? cfg.categories.filter((x) => x !== c) : [...cfg.categories, c] });
  const start = () => {
    if (!cfg.categories.length) return;
    saveConfig(cfg);
    navigate('/curiosities/play');
  };

  if (!rooms.length)
    return (
      <div className="screen narrow">
        <h1>The Curiosity Wing</h1>
        <EmptyState
          icon="curios"
          title="Opening soon"
          action={
            <a className="ui-btn ui-btn-primary" href={href('/endless')}>
              Go to Endless Reasoning
            </a>
          }
        >
          The first rooms of the Curiosity Wing are still being built. Endless Reasoning and the murder mysteries are open in the meantime.
        </EmptyState>
      </div>
    );

  return (
    <div className="screen setup wing-setup">
      <h1>The Curiosity Wing</h1>
      <p className="lead">Classic grids, paradoxes, codes and mechanisms — generated, checked and explained like everything else in the vault. Pick the rooms to wander through.</p>

      <section className="panel" aria-labelledby="rooms-h">
        <div className="panel-head">
          <h2 id="rooms-h">Rooms</h2>
          <div className="row-actions">
            <button type="button" className="btn btn-ghost" onClick={() => set({ categories: [...rooms] })}>
              Select all rooms
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => set({ categories: [] })}>
              Clear
            </button>
          </div>
        </div>
        <div className="room-grid">
          {rooms.map((c) => {
            const on = cfg.categories.includes(c);
            const families = generatorsFor(c).map((g) => g.family);
            const info = CATEGORY_INFO[c];
            return (
              <label key={c} className={`room-card cat-${c}${on ? ' is-on' : ''}`}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(c)} aria-label={info.name} aria-describedby={`room-${c}-about`} />
                <RoomArt room={c} />
                <span className="room-body">
                  <span className="room-name">
                    <Icon name={info.icon} size={18} />
                    <strong>{info.name}</strong>
                  </span>
                  <span className="room-about muted small" id={`room-${c}-about`}>
                    {info.blurb} Open now: {families.join(' · ')}.
                  </span>
                </span>
                <span className="room-state" aria-hidden>
                  {on ? (
                    <>
                      <Icon name="check" size={14} /> In this session
                    </>
                  ) : (
                    '+ Add this room'
                  )}
                </span>
              </label>
            );
          })}
        </div>
        <p className="muted small" role="status">
          {cfg.categories.length === 0
            ? 'Pick at least one room.'
            : cfg.categories.length === 1
              ? 'One room: puzzles rotate between its families.'
              : 'Several rooms: the same room never comes up twice in a row.'}
        </p>
      </section>

      <SessionSettings cfg={cfg} set={set} />

      <StartBar onStart={start} disabled={!cfg.categories.length} cfg={cfg} unit="room" />
    </div>
  );
}
