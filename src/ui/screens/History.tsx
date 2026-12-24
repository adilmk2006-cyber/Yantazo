/**
 * History, saved puzzles and sessions (Phase 6d): filters by category,
 * outcome and date; a clear "unavailable after an update" state for puzzles
 * whose generator version has moved on (they cannot be rebuilt exactly, so
 * they offer no replay); replay buttons everywhere else.
 */
import { useMemo, useState } from 'react';
import type { Category, PuzzleRef } from '../../engine/types';
import { CATEGORY_INFO } from '../../engine/types';
import { GENERATORS } from '../../engine/generators';
import type { Outcome } from '../../state/progress';
import { refKey } from '../../state/stores';
import { useGame } from '../GameContext';
import { href } from '../router';
import { Icon } from '../components/Icon';
import { TierBadge } from '../components/TierBadge';
import { Dialog, EmptyState, SegmentedControl } from '../primitives';

type Tab = 'recent' | 'saved' | 'sessions';
type When = 'all' | 'today' | 'week' | 'month';

const VERSION = new Map(GENERATORS.map((g) => [g.id, g.version]));
/** A stored puzzle can be rebuilt exactly only while its generator still has the same version. */
export const refAvailable = (r: PuzzleRef) => VERSION.get(r.generator) === r.version;

const OUTCOME_WORD: Record<Outcome, string> = { correct: 'Solved', incorrect: 'Missed', revealed: 'Revealed', skipped: 'Skipped' };
const OUTCOME_ICON: Record<Outcome, string> = { correct: 'check', incorrect: 'cross', revealed: 'unlock', skipped: 'skip' };

function when(t: number) {
  return new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
function inRange(t: number, w: When): boolean {
  if (w === 'all') return true;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = w === 'today' ? 0 : w === 'week' ? 6 : 29;
  return t >= start.getTime() - days * 86400000;
}

function Filters({
  cats,
  cat,
  setCat,
  outcome,
  setOutcome,
  range,
  setRange,
  showOutcome = true,
}: {
  cats: Category[];
  cat: Category | 'all';
  setCat(c: Category | 'all'): void;
  outcome: Outcome | 'all';
  setOutcome(o: Outcome | 'all'): void;
  range: When;
  setRange(w: When): void;
  showOutcome?: boolean;
}) {
  return (
    <div className="history-filters" role="group" aria-label="Filters">
      <label className="field">
        <span className="field-label">Category</span>
        <select value={cat} onChange={(e) => setCat(e.target.value as Category | 'all')}>
          <option value="all">All categories</option>
          {cats.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_INFO[c].name}
            </option>
          ))}
        </select>
      </label>
      {showOutcome && (
        <div className="field">
          <span className="field-label">Outcome</span>
          <SegmentedControl
            label="Outcome"
            value={outcome}
            onChange={setOutcome}
            options={[
              { value: 'all', label: 'All' },
              { value: 'correct', label: 'Solved' },
              { value: 'incorrect', label: 'Missed' },
              { value: 'revealed', label: 'Revealed' },
              { value: 'skipped', label: 'Skipped' },
            ]}
          />
        </div>
      )}
      <div className="field">
        <span className="field-label">When</span>
        <SegmentedControl
          label="When"
          value={range}
          onChange={setRange}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'week', label: '7 days' },
            { value: 'month', label: '30 days' },
            { value: 'all', label: 'All' },
          ]}
        />
      </div>
    </div>
  );
}

function Unavailable() {
  return (
    <span className="unavailable" title="This puzzle's generator has changed in an update, so it can no longer be rebuilt exactly.">
      <Icon name="lock" size={14} /> Unavailable after an update
    </span>
  );
}

export function HistoryScreen() {
  const game = useGame();
  const [tab, setTab] = useState<Tab>('recent');
  const [confirm, setConfirm] = useState(false);
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [outcome, setOutcome] = useState<Outcome | 'all'>('all');
  const [range, setRange] = useState<When>('all');
  const recentCats = useMemo(() => [...new Set(game.recent.map((r) => r.category))], [game.recent]);
  const savedCats = useMemo(() => [...new Set(game.saved.map((r) => r.category))], [game.saved]);
  const recent = [...game.recent].reverse().filter((r) => (cat === 'all' || r.category === cat) && (outcome === 'all' || r.outcome === outcome) && inRange(r.at, range));
  const saved = [...game.saved].reverse().filter((r) => (cat === 'all' || r.category === cat) && inRange(r.savedAt, range));
  const tabs: { id: Tab; label: string }[] = [
    { id: 'recent', label: `Recent puzzles (${game.recent.length})` },
    { id: 'saved', label: `Saved (${game.saved.length})` },
    { id: 'sessions', label: `Sessions (${game.sessions.length})` },
  ];
  const clear = () => {
    setCat('all');
    setOutcome('all');
    setRange('all');
  };
  return (
    <div className="screen history-screen">
      <h1>
        <Icon name="history" size={26} /> History
      </h1>
      <div className="tabs" role="tablist" aria-label="History views">
        {tabs.map((t) => (
          <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} className={`tab${tab === t.id ? ' is-on' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'recent' && (
        <section role="tabpanel" className="panel">
          <p className="muted small">
            Only a compact reference (generator, version, difficulty and seed) is stored for each puzzle, so any of them can be rebuilt exactly — unless an update has changed its generator. The list
            keeps the last 100.
          </p>
          {game.recent.length === 0 ? (
            <EmptyState
              icon="history"
              title="No puzzles yet"
              action={
                <a className="btn btn-primary" href={href('/endless')}>
                  Start playing
                </a>
              }
            >
              Every puzzle you play appears here, ready to replay.
            </EmptyState>
          ) : (
            <>
              <Filters cats={recentCats} cat={cat} setCat={setCat} outcome={outcome} setOutcome={setOutcome} range={range} setRange={setRange} />
              <p className="muted small" role="status">
                Showing {recent.length} of {game.recent.length}.
              </p>
              {recent.length === 0 ? (
                <EmptyState
                  icon="history"
                  title="Nothing matches these filters"
                  action={
                    <button type="button" className="btn btn-secondary" onClick={clear}>
                      Clear filters
                    </button>
                  }
                />
              ) : (
                <ul className="history-list">
                  {recent.map((r, i) => (
                    <li key={`${refKey(r.ref)}-${i}`} className={`hist-row cat-${r.category}`}>
                      <span className={`cat-chip chip-${r.category}`}>
                        <Icon name={CATEGORY_INFO[r.category].icon} size={14} /> {CATEGORY_INFO[r.category].short}
                      </span>
                      <span className="grow">
                        <strong>{r.title}</strong> <span className="muted small">· {r.family}</span>
                        <span className="hist-meta">
                          <TierBadge d={r.ref.difficulty} /> <span className="muted small">{when(r.at)}</span>
                        </span>
                      </span>
                      <span className={`outcome outcome-${r.outcome}`}>
                        <Icon name={OUTCOME_ICON[r.outcome]} size={14} /> {OUTCOME_WORD[r.outcome]}
                      </span>
                      {r.replay && <span className="meta-pill pill-replay">replay</span>}
                      {refAvailable(r.ref) ? (
                        <a className="btn btn-ghost" href={href(`/replay/${encodeURIComponent(refKey(r.ref))}`)}>
                          <Icon name="restart" /> Replay
                        </a>
                      ) : (
                        <Unavailable />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <div className="danger-row">
            <div>
              <strong>Recent-puzzle memory</strong>
              <span className="muted small">Forgets which structures you have seen recently. Stats are kept.</span>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirm(true)}>
              Reset recent-puzzle memory…
            </button>
          </div>
        </section>
      )}

      {tab === 'saved' && (
        <section role="tabpanel" className="panel">
          {game.saved.length === 0 ? (
            <EmptyState icon="bookmark" title="No saved puzzles">
              Use the bookmark button on any puzzle to keep it here for later.
            </EmptyState>
          ) : (
            <>
              <Filters cats={savedCats} cat={cat} setCat={setCat} outcome={outcome} setOutcome={setOutcome} range={range} setRange={setRange} showOutcome={false} />
              {saved.length === 0 ? (
                <EmptyState
                  icon="bookmark"
                  title="Nothing matches these filters"
                  action={
                    <button type="button" className="btn btn-secondary" onClick={clear}>
                      Clear filters
                    </button>
                  }
                />
              ) : (
                <ul className="history-list">
                  {saved.map((s) => (
                    <li key={refKey(s.ref)} className={`hist-row cat-${s.category}`}>
                      <span className={`cat-chip chip-${s.category}`}>
                        <Icon name={CATEGORY_INFO[s.category].icon} size={14} /> {CATEGORY_INFO[s.category].short}
                      </span>
                      <span className="grow">
                        <strong>{s.title}</strong> <span className="muted small">· {s.family}</span>
                        <span className="hist-meta">
                          <TierBadge d={s.ref.difficulty} /> <span className="muted small">saved {when(s.savedAt)}</span>
                        </span>
                      </span>
                      {refAvailable(s.ref) ? (
                        <a className="btn btn-secondary" href={href(`/replay/${encodeURIComponent(refKey(s.ref))}`)}>
                          <Icon name="play" /> Play
                        </a>
                      ) : (
                        <Unavailable />
                      )}
                      <button type="button" className="btn btn-ghost" onClick={() => game.removeSaved(s.ref)}>
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}

      {tab === 'sessions' && (
        <section role="tabpanel" className="panel">
          {game.sessions.length === 0 ? (
            <EmptyState
              icon="chart"
              title="No sessions recorded yet"
              action={
                <a className="btn btn-primary" href={href('/endless')}>
                  Start a session
                </a>
              }
            />
          ) : (
            <ul className="history-list">
              {[...game.sessions].reverse().map((s) => {
                const answered = s.counts.correct + s.counts.incorrect + s.counts.revealed;
                return (
                  <li key={s.id} className="hist-row">
                    <span className="grow">
                      <strong>
                        {s.mode === 'wing' ? 'Curiosity Wing · ' : ''}
                        {s.categories.length === 1 ? (CATEGORY_INFO[s.categories[0]]?.name ?? s.categories[0]) : `Mixed (${s.categories.length})`}
                      </strong>
                      <span className="hist-meta muted small">
                        {s.difficulty === 'adaptive' ? 'Adaptive' : <TierBadge d={s.difficulty} />} · {when(s.startedAt)} · {Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000))} min
                        {s.timed ? ' · timed' : ''}
                        {s.hints ? '' : ' · no hints'}
                      </span>
                    </span>
                    <span className="session-result">
                      <Icon name="check" size={14} /> {s.counts.correct}/{answered} solved · {s.counts.skipped} skipped · <strong>+{s.xp} XP</strong>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      <Dialog
        open={confirm}
        title="Reset recent-puzzle memory?"
        onClose={() => setConfirm(false)}
        actions={
          <>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                game.resetHistory();
                setConfirm(false);
                game.pushToast({ title: 'Recent history cleared', tone: 'info' });
              }}
            >
              Forget recent puzzles
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
              Cancel
            </button>
          </>
        }
      >
        <p>This forgets which puzzle structures you have seen recently, so new sessions may show similar puzzles again sooner. Your statistics and saved puzzles are kept.</p>
      </Dialog>
    </div>
  );
}
