/**
 * Phase 5B — Vault Heist screens: the landing page, the heist map, a stage
 * (the normal puzzle player with a heist header), the final lock and the
 * opened vault. Routes:
 *   #/heist                 landing (this week)
 *   #/heist/<id>            map
 *   #/heist/<id>/door       the current stage
 *   #/heist/<id>/lock       the final lock
 *   #/heist/<id>/opened     the opened vault
 * <id> is a week id (e.g. 2027-W03) or a practice heist id.
 */
import { useEffect, useMemo, useState } from 'react';
import type { Puzzle } from '../../engine/types';
import { CATEGORY_INFO, DIFFICULTY_NAMES } from '../../engine/types';
import { currentRef, regeneratePuzzle } from '../../engine/registry';
import { randomSeed } from '../../engine/rng';
import { themeById } from '../../engine/content/heistThemes';
import type { HeistTheme } from '../../engine/content/heistThemes';
import type { MetaAttempt } from '../../engine/heist/meta';
import { SHAPE_NAMES } from '../../engine/heist/meta';
import { heistPlan, heistSkeleton, isWeekId, isoWeekId, timeLeftInWeek } from '../../state/heist';
import type { HeistRecord, StageStatus } from '../../state/heistPlay';
import {
  HEIST_BONUS,
  META_ATTEMPTS,
  allFragments,
  currentStage,
  earned,
  ensurePlayable,
  fragmentsEarned,
  heistStreak,
  heistSummary,
  lockAttempt,
  stageAnswered,
  stageRef,
  startHeist,
} from '../../state/heistPlay';
import { useGame } from '../GameContext';
import { playSound } from '../sound';
import { PuzzlePlayer } from '../play/PuzzlePlayer';
import { Icon } from '../components/Icon';
import { ShareResult } from '../components/ShareResult';
import { heistCard } from '../../state/shareCard';
import { href, navigate } from '../router';

const STATUS_TEXT: Record<StageStatus, string> = {
  locked: 'Locked',
  open: 'Open — this door is next',
  alarmed: 'Alarm tripped — a backup puzzle guards it now',
  jammed: 'Jammed — reveal it to take the fragment',
  solved: 'Opened',
  revealed: 'Opened by revealing the answer',
};

const heistPath = (id: string, rest = '') => `/heist/${encodeURIComponent(id)}${rest}`;

function useReducedMotion(): boolean {
  const { settings } = useGame();
  return settings.reducedMotion === 'on' || (settings.reducedMotion === 'system' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function findRecord(heists: { weekly: HeistRecord[]; practice: HeistRecord | null }, id: string): HeistRecord | null {
  return heists.weekly.find((h) => h.id === id) ?? (heists.practice?.id === id ? heists.practice : null);
}

function formatLeft(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const d = Math.floor(h / 24);
  return d >= 1 ? `${d} day${d === 1 ? '' : 's'} ${h % 24} h` : `${h} h ${Math.floor((ms % 3_600_000) / 60_000)} min`;
}

function Pips({ ramp }: { ramp: number[] }) {
  return (
    <span className="heist-pips" aria-label={`Difficulty by door: ${ramp.map((d) => DIFFICULTY_NAMES[d as 1 | 2 | 3 | 4]).join(', ')}`}>
      {ramp.map((d, i) => (
        <span key={i} className={`heist-pip tier-${d}`} aria-hidden="true">
          {'●'.repeat(d)}
        </span>
      ))}
    </span>
  );
}

function stateText(h: HeistRecord | null): string {
  if (!h) return 'Not started';
  if (h.completedAt !== null) return h.late ? 'Opened (after its week)' : 'Opened';
  if (h.sealed) return 'Sealed — the final lock jammed';
  const k = fragmentsEarned(h);
  return allFragments(h) ? 'Every fragment found — the final lock is waiting' : `In progress — ${k} of ${h.stages.length} doors open`;
}

/* ---------------- landing ---------------- */

function Landing() {
  const game = useGame();
  const now = new Date();
  const week = isoWeekId(now);
  // The landing page shows only what the skeleton knows (no puzzles are built until the heist starts).
  const sk = useMemo(() => heistSkeleton(week), [week]);
  const theme = sk.theme;
  const [preparing, setPreparing] = useState<string | null>(null);
  const rec = findRecord(game.heists, week);
  const streak = heistStreak(game.heists.weekly, week);
  const unfinished = game.heists.weekly.filter((h) => h.id !== week && h.completedAt === null && !h.sealed);
  const practice = game.heists.practice;

  // Building a plan (every door, its backups and the lock) can take up to a second, so say so first.
  const build = (id: string, message: string) => {
    setPreparing(message);
    window.setTimeout(() => {
      game.saveHeist(startHeist(heistPlan(id), Date.now()));
      navigate(heistPath(id));
    }, 30);
  };
  const start = () => (rec ? navigate(heistPath(week)) : build(week, 'Preparing this week’s heist…'));
  const newPractice = () => build(`practice-${randomSeed(8)}`, 'Preparing a practice heist…');

  return (
    <div className="screen heist heist-landing">
      <h1>
        <Icon name="vault" /> Vault Heist
      </h1>
      <section className={`panel heist-week theme-${theme.id}`} aria-labelledby="heist-week-h">
        <span className="eyebrow">This week · {week}</span>
        <h2 id="heist-week-h">{theme.name}</h2>
        <p>{theme.briefing}</p>
        <dl className="kv heist-facts">
          <dt>Doors</dt>
          <dd>{sk.n}, then the final lock</dd>
          <dt>Difficulty</dt>
          <dd>
            <Pips ramp={sk.ramp} />
          </dd>
          <dt>Time left this week</dt>
          <dd>{formatLeft(timeLeftInWeek(now))}</dd>
          <dt>Status</dt>
          <dd>{stateText(rec)}</dd>
          <dt>Weekly heist streak</dt>
          <dd>
            {streak} week{streak === 1 ? '' : 's'}
          </dd>
        </dl>
        <p className="muted small">
          Each door you open earns a key fragment, and the final lock needs every one of them — so doors cannot be skipped. A wrong answer trips the alarm and a backup puzzle takes its place;
          revealing an answer gives the fragment but marks the heist as assisted.
        </p>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={start} disabled={!!preparing}>
            {rec ? 'Continue' : 'Start'} <Icon name="arrow" />
          </button>
          <button type="button" className="btn btn-secondary" onClick={newPractice} disabled={!!preparing}>
            Practice heist
          </button>
          {practice && practice.completedAt === null && !practice.sealed && (
            <a className="btn btn-ghost" href={href(heistPath(practice.id))}>
              Continue practice heist ({themeById(practice.theme).name})
            </a>
          )}
        </div>
        <p className="heist-preparing" aria-live="polite">
          {preparing}
        </p>
        <p className="muted small">Practice heists use random puzzles; they earn half XP and do not count towards the weekly streak.</p>
      </section>
      {unfinished.length > 0 && (
        <section className="panel">
          <h2>Unfinished heists</h2>
          <p className="muted small">An earlier week’s heist can still be finished, but it no longer counts towards the weekly streak.</p>
          <ul className="heist-unfinished">
            {unfinished.map((h) => (
              <li key={h.id}>
                <a href={href(heistPath(h.id))}>
                  {h.id} — {themeById(h.theme).name}: {stateText(h)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------------- map ---------------- */

function MapDecor({ style }: { style: HeistTheme['id'] }) {
  switch (style) {
    case 'museum':
      return (
        <g className="hm-decor">
          {[30, 110, 190, 270, 350].map((x) => (
            <rect key={x} x={x} y={20} width={10} height={36} />
          ))}
        </g>
      );
    case 'liner':
      return (
        <g className="hm-decor">
          {[40, 100, 160, 220, 280, 340].map((x) => (
            <circle key={x} cx={x} cy={34} r={9} />
          ))}
        </g>
      );
    case 'clockwork':
      return (
        <g className="hm-decor">
          {[60, 200, 340].map((x) => (
            <circle key={x} cx={x} cy={36} r={16} strokeDasharray="4 3" />
          ))}
        </g>
      );
    case 'orbital':
      return (
        <g className="hm-decor">
          <ellipse cx={200} cy={36} rx={170} ry={16} />
        </g>
      );
    case 'tomb':
      return (
        <g className="hm-decor">
          <path d="M 140 56 L 200 14 L 260 56 Z M 160 56 L 200 28 L 240 56" />
        </g>
      );
    case 'observatory':
      return (
        <g className="hm-decor">
          <path d="M 150 56 A 50 40 0 0 1 250 56 Z" />
          <line x1={200} y1={16} x2={235} y2={6} />
        </g>
      );
    case 'mint':
      return (
        <g className="hm-decor">
          {[50, 85, 120, 280, 315, 350].map((x) => (
            <circle key={x} cx={x} cy={36} r={12} />
          ))}
        </g>
      );
    case 'library':
      return (
        <g className="hm-decor">
          {[20, 34, 48].map((y) => (
            <line key={y} x1={30} y1={y} x2={370} y2={y} />
          ))}
        </g>
      );
  }
}

/** Each theme's own door outline, in the shared line style (centred on x, y; about 26 × 38). */
function doorPath(theme: string, x: number, y: number): string {
  switch (theme) {
    case 'liner': // a round watertight door
      return `M ${x} ${y - 20} a 16 19 0 1 1 -0.1 0 Z`;
    case 'clockwork': // a door with a cog-toothed top
      return `M ${x - 13} ${y + 18} V ${y - 6} l 3 -4 l 3 2 l 3 -6 l 4 0 l 3 6 l 3 -2 l 3 4 V ${y + 18} Z`;
    case 'orbital': // a hexagonal hatch
      return `M ${x - 8} ${y - 20} h 16 l 8 14 v 14 l -8 10 h -16 l -8 -10 v -14 Z`;
    case 'tomb': // a tapering stone doorway
      return `M ${x - 15} ${y + 18} L ${x - 9} ${y - 20} H ${x + 9} L ${x + 15} ${y + 18} Z`;
    case 'observatory': // a domed door
      return `M ${x - 13} ${y + 18} V ${y - 2} a 13 16 0 0 1 26 0 V ${y + 18} Z`;
    case 'mint': // a square strongroom door
      return `M ${x - 14} ${y - 18} h 28 v 36 h -28 Z`;
    case 'library': // a pointed library arch
      return `M ${x - 13} ${y + 18} V ${y - 6} Q ${x - 13} ${y - 18} ${x} ${y - 22} Q ${x + 13} ${y - 18} ${x + 13} ${y - 6} V ${y + 18} Z`;
    default: // museum: a round-headed arch
      return `M ${x - 13} ${y + 18} V ${y - 8} a 13 13 0 0 1 26 0 V ${y + 18} Z`;
  }
}

function DoorGlyph({ status, x, y, theme }: { status: StageStatus; x: number; y: number; theme: string }) {
  return (
    <g className={`hm-door is-${status}`} data-status={status}>
      <path d={doorPath(theme, x, y)} />
      {status === 'locked' && <path className="hm-mark" d={`M ${x - 5} ${y + 4} h 10 v 8 h -10 Z M ${x - 3} ${y + 4} v -4 a 3 3 0 0 1 6 0 v 4`} />}
      {(status === 'solved' || status === 'revealed') && <path className="hm-mark" d={`M ${x - 7} ${y + 6} a 4 4 0 1 1 0.1 0 M ${x - 3} ${y + 6} h 11 M ${x + 5} ${y + 6} v 4`} />}
      {status === 'revealed' && <circle className="hm-mark" cx={x} cy={y - 6} r={2.5} />}
      {status === 'alarmed' && <path className="hm-mark" d={`M ${x - 18} ${y - 14} l 4 4 M ${x + 18} ${y - 14} l -4 4 M ${x} ${y - 26} v 5`} />}
      {status === 'jammed' && <path className="hm-mark" d={`M ${x - 7} ${y - 4} l 14 14 M ${x + 7} ${y - 4} l -14 14`} />}
      {status === 'open' && <path className="hm-mark" d={`M ${x - 4} ${y + 2} l 8 4 l -8 4 Z`} />}
    </g>
  );
}

/** The key ring: one key per door, hung on a ring — earned keys drawn solid, missing ones as dashed outlines. */
function KeyRing({ h }: { h: HeistRecord }) {
  const n = h.stages.length;
  return (
    <svg className="key-ring" viewBox="0 -10 220 130" aria-hidden="true" focusable="false">
      <circle cx="110" cy="22" r="14" className="kr-ring" />
      {h.stages.map((_, i) => {
        const a = ((i - (n - 1) / 2) / Math.max(1, n - 1)) * 150;
        const got = earned(h.results[i]);
        const alarm = h.results[i].alarm;
        return (
          <g key={i} transform={`rotate(${a} 110 22)`} className={`kr-key${got ? ' is-earned' : ''}${alarm && got ? ' is-alarm' : ''}`}>
            <line x1="110" y1="36" x2="110" y2="44" className="kr-link" />
            <circle cx="110" cy="50" r="6" />
            <path d="M110 56 V84 M110 76 h6 M110 82 h4" />
            <text x="110" y="53" textAnchor="middle" className="kr-num">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function HeistMap({ h }: { h: HeistRecord }) {
  const theme = themeById(h.theme);
  const n = h.stages.length;
  const pts = h.stages.map((_, i) => [40 + (i * 300) / Math.max(1, n - 1), i % 2 === 0 ? 100 : 160] as const);
  const vault: [number, number] = [372, 130];
  const opened = h.completedAt !== null;
  const cur = currentStage(h);
  const lastEarned = h.results.map(earned).lastIndexOf(true);
  return (
    <div className="screen heist heist-map-screen">
      <p>
        <a href={href('/heist')}>← Vault Heist</a>
      </p>
      <h1>{theme.name}</h1>
      <p className="muted">{lastEarned >= 0 && !opened ? theme.between[Math.min(lastEarned, theme.between.length - 1)] : theme.briefing}</p>
      {h.practice && <p className="muted small">Practice heist — half XP, not part of the weekly streak.</p>}
      <div className="heist-layout">
        <svg
          className={`heist-map theme-${theme.id}`}
          viewBox="0 0 400 200"
          role="img"
          aria-label={`Map of ${theme.name}: ${h.stages.map((s, i) => `${s.door}, ${STATUS_TEXT[h.results[i].status].toLowerCase()}`).join('; ')}; then the final vault, ${opened ? 'opened' : allFragments(h) ? 'waiting' : 'locked'}.`}
        >
          <MapDecor style={theme.id} />
          <polyline className="hm-path" points={[...pts, vault].map((p) => p.join(',')).join(' ')} />
          {pts.map(([x, y], i) => (
            <g key={i}>
              <DoorGlyph status={h.results[i].status} x={x} y={y} theme={theme.id} />
              <text x={x} y={y + 34} textAnchor="middle" className="hm-num">
                {i + 1}
              </text>
            </g>
          ))}
          <g className={`hm-vault${opened ? ' is-open' : ''}`}>
            <circle cx={vault[0]} cy={vault[1]} r={18} />
            <circle cx={vault[0]} cy={vault[1]} r={7} />
            <text x={vault[0]} y={vault[1] + 34} textAnchor="middle" className="hm-num">
              Vault
            </text>
          </g>
        </svg>
        <section className="panel heist-keyring" aria-labelledby="keyring-h">
          <KeyRing h={h} />
          <h2 id="keyring-h">
            <Icon name="lock" /> Key ring ({fragmentsEarned(h)} of {n})
          </h2>
          <ol>
            {h.stages.map((s, i) => (
              <li key={i} className={earned(h.results[i]) ? 'is-earned' : 'is-missing'}>
                <strong>{s.door}:</strong> {earned(h.results[i]) ? h.fragments[i] : <span className="muted">not yet found</span>}
                {h.results[i].alarm && earned(h.results[i]) && <span className="heist-tag"> alarm tripped</span>}
                {h.results[i].status === 'revealed' && <span className="heist-tag"> revealed</span>}
              </li>
            ))}
          </ol>
        </section>
      </div>
      <section className="panel" aria-labelledby="doors-h">
        <h2 id="doors-h">Doors</h2>
        <ol className="heist-doors">
          {h.stages.map((s, i) => {
            const r = h.results[i];
            const isCur = i === cur && !opened;
            return (
              <li key={i} className={`heist-door is-${r.status}`}>
                <span className="heist-door-name">
                  {i + 1}. {s.door}
                </span>
                <span className="muted small">
                  {CATEGORY_INFO[s.category].name} · {DIFFICULTY_NAMES[s.difficulty]}
                </span>
                <span className="heist-door-status">{STATUS_TEXT[r.status]}</span>
                {r.swapped && <span className="muted small">The puzzle stored for this door could not be rebuilt after an update, so a replacement stands in.</span>}
                {isCur && (r.status === 'open' || r.status === 'alarmed' || r.status === 'jammed') && (
                  <a className="btn btn-primary" href={href(heistPath(h.id, '/door'))}>
                    {r.status === 'jammed' ? 'Go to the jammed door' : r.status === 'alarmed' ? `Try backup puzzle ${r.current} of ${s.backups.length}` : `Enter the ${s.door}`}
                  </a>
                )}
              </li>
            );
          })}
          <li className={`heist-door is-${opened ? 'solved' : allFragments(h) ? 'open' : 'locked'}`}>
            <span className="heist-door-name">The final lock</span>
            <span className="heist-door-status">{opened ? 'Opened' : h.sealed ? 'Sealed' : allFragments(h) ? 'Waiting for your key fragments' : 'Needs every fragment'}</span>
            {allFragments(h) && !opened && !h.sealed && (
              <a className="btn btn-primary" href={href(heistPath(h.id, '/lock'))}>
                Go to the final lock
              </a>
            )}
            {opened && (
              <a className="btn btn-secondary" href={href(heistPath(h.id, '/opened'))}>
                See the opened vault
              </a>
            )}
          </li>
        </ol>
      </section>
    </div>
  );
}

/* ---------------- a stage ---------------- */

function Stage({ h }: { h: HeistRecord }) {
  const game = useGame();
  const theme = themeById(h.theme);
  // The door and its puzzle are fixed when the screen opens, so the result stays on screen after answering.
  // A stored puzzle that no longer rebuilds is replaced by a backup, or by itself in today's version (and the record says so).
  const [start] = useState(() => {
    const i = currentStage(h);
    return i < 0 ? null : { i, rec: ensurePlayable(h, i, (r) => regeneratePuzzle(r) !== null, currentRef) };
  });
  useEffect(() => {
    if (start?.rec && start.rec !== h) game.saveHeist(start.rec);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const puzzle: Puzzle | null = useMemo(() => (start?.rec ? regeneratePuzzle(stageRef(start.rec, start.i)) : null), [start]);
  if (!start) return <HeistMap h={h} />;
  const playable = start.rec;
  const i = start.i;
  if (!playable || !puzzle) {
    return (
      <div className="screen heist">
        <p>This door’s puzzle and both its backups can no longer be built in this version of MINDVAULT.</p>
        <a href={href(heistPath(h.id))}>Back to the map</a>
      </div>
    );
  }
  const r = playable.results[i];
  const s = playable.stages[i];
  if (r.status === 'jammed') {
    return (
      <div className="screen heist">
        <h1>{s.door}</h1>
        <p>The alarm has tripped on this door and both backup puzzles too. Revealing the answer gives you the fragment, but marks this heist as assisted.</p>
        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              game.saveHeist(stageAnswered(playable, i, 'revealed', 0, 0));
              navigate(heistPath(h.id));
            }}
          >
            Reveal and take the fragment
          </button>
          <a className="btn btn-ghost" href={href(heistPath(h.id))}>
            Back to the map
          </a>
        </div>
      </div>
    );
  }
  const header = (
    <span className="meta-pill pill-heist">
      {theme.name} · {s.door} · door {i + 1} of {playable.stages.length} · {fragmentsEarned(playable)} fragment{fragmentsEarned(playable) === 1 ? '' : 's'}
    </span>
  );
  return (
    <div className="screen heist heist-stage">
      <p className="heist-frame">
        {r.status === 'alarmed' ? (
          <>
            <strong>Alarm!</strong> A backup puzzle now seals the {s.door} (backup {r.current} of {s.backups.length}). Solve it and the fragment is still yours.
          </>
        ) : (
          <>The {s.door} is sealed by this puzzle. Solve it to earn the next key fragment.</>
        )}
        {r.swapped && <> The puzzle stored for this door could not be rebuilt after an update, so a replacement stands in.</>}
      </p>
      <PuzzlePlayer
        key={`${s.ref.seed}-${r.current}`}
        puzzle={puzzle}
        hintsEnabled={true}
        timeLimitSec={null}
        replay={false}
        mode="heist"
        strict
        practiceRecord={playable.practice}
        headerExtra={header}
        nextLabel="Back to the map"
        onFinished={(a) => {
          const outcome = a.outcome === 'correct' ? 'correct' : a.outcome === 'revealed' ? 'revealed' : 'incorrect';
          game.saveHeist(stageAnswered(playable, i, outcome, a.hintsUsed, a.timeMs));
        }}
        onNext={() => navigate(heistPath(h.id))}
      />
    </div>
  );
}

/* ---------------- the final lock ---------------- */

function Lock({ h }: { h: HeistRecord }) {
  const game = useGame();
  const m = h.meta;
  const n = h.stages.length;
  const [code, setCode] = useState<number[]>(() => (m.type === 'combo' ? Array(m.length).fill(0) : []));
  const [order, setOrder] = useState<number[]>(() => (m.type === 'route' ? Array(m.rooms.length).fill(-1) : []));
  const [word, setWord] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  if (!allFragments(h)) return <HeistMap h={h} />;
  const left = META_ATTEMPTS - h.metaAttempts;
  const done = h.completedAt !== null || h.sealed;

  const attempt = (): MetaAttempt | null => {
    if (m.type === 'combo') return { type: 'combo', code };
    if (m.type === 'route') return order.some((x) => x < 0) ? null : { type: 'route', order };
    return word.trim() ? { type: 'word', word } : null;
  };
  const submit = () => {
    const a = attempt();
    if (!a) {
      setMessage(m.type === 'route' ? 'Choose a room for every place on the route.' : 'Enter the word first.');
      return;
    }
    const week = isoWeekId(new Date());
    const res = lockAttempt(h, a, Date.now(), week);
    game.saveHeist(res.record);
    setMessage(res.message);
    if (res.ok) {
      const weekly = res.record.practice ? game.heists.weekly : [...game.heists.weekly.filter((x) => x.id !== res.record.id), res.record];
      game.rewardHeist(res.record, heistStreak(weekly, week));
      navigate(heistPath(h.id, '/opened'));
    } else playSound('wrong');
  };

  return (
    <div className="screen heist heist-lock">
      <p>
        <a href={href(heistPath(h.id))}>← Back to the map</a>
      </p>
      <h1>The final lock</h1>
      <p>
        {m.type === 'combo'
          ? `A ${m.length}-${m.symbols === 'digits' ? 'digit' : 'symbol'} combination dial guards ${themeById(h.theme).prize}. Your fragments are clues to the code.`
          : m.type === 'route'
            ? `To reach ${themeById(h.theme).prize} you must follow the guards’ route through ${m.rooms.length} rooms. Your fragments are clues to its order.`
            : `A word lock guards ${themeById(h.theme).prize}. Each fragment is one of its ${n} letters, with a clue to where it goes.`}
      </p>
      <section className="panel" aria-labelledby="frag-h">
        <h2 id="frag-h">Your key fragments</h2>
        <ol className="heist-fragments">
          {h.stages.map((s, i) => (
            <li key={i}>
              <span className="muted small">{s.door}</span>
              <span>{h.fragments[i]}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="panel heist-lock-ui" aria-labelledby="lock-h">
        <h2 id="lock-h">
          {m.type === 'combo' ? 'Combination dial' : m.type === 'route' ? 'Route builder' : 'Letter tiles'} · {left} attempt{left === 1 ? '' : 's'} left
        </h2>
        {m.type === 'combo' && (
          <>
            <svg className="dial-face" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
              <circle cx="100" cy="100" r="92" className="df-rim" />
              <circle cx="100" cy="100" r="78" className="df-ring" />
              {Array.from({ length: 60 }, (_, i) => (
                <line key={i} x1="100" y1="10" x2="100" y2={i % 5 === 0 ? 20 : 15} transform={`rotate(${i * 6} 100 100)`} className="df-tick" />
              ))}
              {code.map((v, i) => {
                const a = ((i - (code.length - 1) / 2) * 38 * Math.PI) / 180;
                const x = 100 + Math.sin(a) * 46;
                const y = 100 - Math.cos(a) * 46 + 22;
                return (
                  <g key={i}>
                    <rect x={x - 15} y={y - 18} width="30" height="36" rx="5" className="df-window" />
                    <text x={x} y={y + 7} textAnchor="middle" className="df-digit">
                      {m.symbols === 'digits' ? v : SHAPE_NAMES[v].slice(0, 2)}
                    </text>
                  </g>
                );
              })}
              <circle cx="100" cy="150" r="12" className="df-hub" />
              <path d="M100 138 v-8" className="df-pointer" />
            </svg>
            <div className="heist-dials">
              {code.map((v, i) => (
                <label key={i} className="heist-dial">
                  <span className="muted small">
                    {m.symbols === 'digits' ? 'Digit' : 'Symbol'} {i + 1}
                  </span>
                  <select
                    value={v}
                    disabled={done}
                    onChange={(e) => setCode(code.map((x, j) => (j === i ? Number(e.target.value) : x)))}
                    aria-label={`${m.symbols === 'digits' ? 'Digit' : 'Symbol'} ${i + 1} of ${m.length}`}
                  >
                    {Array.from({ length: m.base }, (_, s) => (
                      <option key={s} value={s}>
                        {m.symbols === 'digits' ? s : SHAPE_NAMES[s]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </>
        )}
        {m.type === 'route' && (
          <ol className="heist-route">
            {order.map((v, slot) => (
              <li key={slot}>
                <label>
                  <span className="muted small">Room {slot + 1} on the route</span>
                  <select value={v} disabled={done} onChange={(e) => setOrder(order.map((x, j) => (j === slot ? Number(e.target.value) : x)))} aria-label={`Room ${slot + 1} on the route`}>
                    <option value={-1}>— choose a room —</option>
                    {m.rooms.map((room, r) => (
                      <option key={r} value={r}>
                        {room}
                        {order.includes(r) && order[slot] !== r ? ' (already used)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ol>
        )}
        {m.type === 'word' && (
          <div className="heist-word">
            <div className="heist-tiles" role="group" aria-label="Letter tiles from your fragments">
              {m.letters.map((l, i) => (
                <button key={i} type="button" className="heist-tile" disabled={done} onClick={() => setWord((w) => (w + l).slice(0, n))} aria-label={`Add the letter ${l} (from the ${m.doors[i]})`}>
                  {l}
                </button>
              ))}
              <button type="button" className="btn btn-ghost" disabled={done} onClick={() => setWord('')}>
                Clear
              </button>
            </div>
            <label>
              <span className="muted small">The word ({n} letters)</span>
              <input
                type="text"
                value={word}
                disabled={done}
                maxLength={n}
                autoComplete="off"
                onChange={(e) => setWord(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                aria-label={`The word, ${n} letters`}
              />
            </label>
          </div>
        )}
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={submit} disabled={done}>
            Try the lock
          </button>
        </div>
        <div aria-live="polite" className="heist-feedback">
          {message && <p>{message}</p>}
          {h.metaLog.length > 0 && !message && <p className="muted">Last attempt: {h.metaLog[h.metaLog.length - 1]}</p>}
          {h.sealed && <p>This vault has sealed itself. You can still try a practice heist, or come back next week.</p>}
        </div>
        {h.sealed && <ShareHeist h={h} />}
      </section>
    </div>
  );
}

/* ---------------- the opened vault ---------------- */

function Opened({ h }: { h: HeistRecord }) {
  const game = useGame();
  const reduced = useReducedMotion();
  const theme = themeById(h.theme);
  const s = heistSummary(h);
  const bonus = game.profile.heist.bonusLog.find((b) => b.id === h.id)?.xp ?? (h.practice ? HEIST_BONUS / 2 : HEIST_BONUS);
  const ach = ['first-heist', 'clean-job', 'crew-regular', 'master-thief'].filter((a) => game.profile.achievements[a]);
  if (h.completedAt === null) return <HeistMap h={h} />;
  return (
    <div className="screen heist heist-opened">
      <div className={`vault-door${reduced ? '' : ' is-animated'}`} aria-hidden="true">
        <span className="vault-leaf">
          <svg viewBox="0 0 100 100" className="vault-face">
            <circle cx="50" cy="50" r="44" className="vf-ring" />
            <circle cx="50" cy="50" r="32" className="vf-ring thin" />
            <g className="vf-handle">
              <circle cx="50" cy="50" r="8" />
              <path d="M50 18 V42 M50 58 V82 M18 50 H42 M58 50 H82" />
            </g>
          </svg>
        </span>
      </div>
      <h1>The vault is open</h1>
      <p>{theme.closing}</p>
      <dl className="kv">
        <dt>Doors opened cleanly</dt>
        <dd>
          {s.stagesClean} of {h.stages.length}
        </dd>
        <dt>Alarms tripped</dt>
        <dd>{s.alarms}</dd>
        <dt>Answers revealed</dt>
        <dd>{s.reveals}</dd>
        <dt>Hints used</dt>
        <dd>{s.hints}</dd>
        <dt>Lock attempts</dt>
        <dd>{s.metaAttempts}</dd>
        <dt>Time on the doors</dt>
        <dd>{Math.round(s.timeMs / 60000)} min</dd>
        <dt>Final-lock bonus</dt>
        <dd>{bonus} XP</dd>
      </dl>
      {h.assisted && <p className="muted">Assisted: at least one answer was revealed.</p>}
      {h.late && <p className="muted">Opened after its week, so it does not count towards the weekly streak.</p>}
      {ach.length > 0 && (
        <p>Heist achievements so far: {ach.map((a) => ({ 'first-heist': 'First Heist', 'clean-job': 'Clean Job', 'crew-regular': 'Crew Regular', 'master-thief': 'Master Thief' })[a]).join(', ')}.</p>
      )}
      <div className="actions">
        <a className="btn btn-primary" href={href('/heist')}>
          Back to the Vault Heist
        </a>
        <ShareHeist h={h} />
      </div>
    </div>
  );
}

/** Shares how the doors went: never with a challenge link, because the answers open the lock. */
function ShareHeist({ h }: { h: HeistRecord }) {
  const { heists } = useGame();
  const run = h.practice || h.late || h.completedAt === null ? null : heistStreak(heists.weekly, h.id);
  return <ShareResult card={heistCard(h, run)} />;
}

/* ---------------- routing ---------------- */

export function HeistScreen({ segments }: { segments: string[] }) {
  const game = useGame();
  const id = segments[1] ? decodeURIComponent(segments[1]) : null;
  if (!id) return <Landing />;
  const h = findRecord(game.heists, id);
  if (!h) {
    return (
      <div className="screen heist">
        <h1>Heist not found</h1>
        <p>{isWeekId(id) ? 'This week’s heist has not been started yet.' : 'This practice heist is no longer stored.'}</p>
        <a href={href('/heist')}>Go to the Vault Heist</a>
      </div>
    );
  }
  const view = segments[2];
  if (view === 'door') return <Stage h={h} />;
  if (view === 'lock') return <Lock h={h} />;
  if (view === 'opened') return <Opened h={h} />;
  return <HeistMap h={h} />;
}
