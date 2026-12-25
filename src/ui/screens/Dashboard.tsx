/**
 * Progress (Phase 6d): a level hero with an XP ring, personal bests as
 * record plaques, the practice profile radar, accuracy by category and tier
 * as small multiples with a recent-results sparkline and first-attempt vs
 * replay bars, solving time kept apart from accuracy (median and fastest
 * from recent solves), the reasoning families practised most, and the
 * achievement badges.
 */
import { ALL_CATEGORIES, CATEGORIES, CATEGORY_INFO, DIFFICULTY_NAMES } from '../../engine/types';
import type { Category, Difficulty } from '../../engine/types';
import { openWingRooms } from '../sessionConfig';
import { ACHIEVEMENTS, accuracy, levelFor } from '../../state/progress';
import { CASES } from '../../mysteries/cases';
import { useGame } from '../GameContext';
import { Icon } from '../components/Icon';
import { href } from '../router';
import { PracticeProfile } from './PracticeProfile';
import { ReviewSummary } from './Review';
import { isoWeekId } from '../../state/heist';
import { heistStreak } from '../../state/heistPlay';
import { AchievementBadge } from '../art/AchievementBadge';

function pct(x: number | null): string {
  return x === null ? '—' : `${Math.round(x * 100)}%`;
}
const secs = (ms: number) => `${Math.max(1, Math.round(ms / 1000))} s`;

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="muted small">Not enough results yet for a trend</span>;
  const w = 120;
  const h = 28;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - v * (h - 4)}`).join(' ');
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="sparkline" role="img" aria-label={`Recent results: average ${Math.round(avg * 100)}% over the last ${values.length} puzzles`}>
      <line x1="0" y1={h - 2 - 0.5 * (h - 4)} x2={w} y2={h - 2 - 0.5 * (h - 4)} className="spark-mid" />
      <polyline points={pts} />
    </svg>
  );
}

function XpRing({ into, needed, level }: { into: number; needed: number; level: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const k = needed ? into / needed : 0;
  return (
    <svg className="xp-ring" viewBox="0 0 128 128" role="img" aria-label={`Level ${level}: ${into} of ${needed} XP towards level ${level + 1}`}>
      <circle cx="64" cy="64" r={r} className="xr-track" />
      <circle cx="64" cy="64" r={r} className="xr-fill" strokeDasharray={`${c * k} ${c}`} transform="rotate(-90 64 64)" />
      {Array.from({ length: 24 }, (_, i) => (
        <line key={i} x1="64" y1="4" x2="64" y2={i % 6 === 0 ? 10 : 7} transform={`rotate(${i * 15} 64 64)`} className="xr-tick" />
      ))}
      <text x="64" y="62" textAnchor="middle" className="xr-level">
        {level}
      </text>
      <text x="64" y="82" textAnchor="middle" className="xr-label">
        LEVEL
      </text>
    </svg>
  );
}

function Record({ icon, value, label, detail }: { icon: string; value: string; label: string; detail?: string }) {
  return (
    <li className="record-plaque">
      <span className="rp-icon" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <span className={/\d/.test(value) ? 'rp-value' : 'rp-value is-word'}>{value}</span>
      <span className="rp-label">{label}</span>
      {detail && <span className="rp-detail muted small">{detail}</span>}
    </li>
  );
}

function TierBars({ c }: { c: Category }) {
  const { profile } = useGame();
  const s = profile.categories[c];
  return (
    <div className="tier-bars" role="img" aria-label={`Accuracy by tier: ${([1, 2, 3, 4] as Difficulty[]).map((d) => `${DIFFICULTY_NAMES[d]} ${pct(accuracy(s.byDifficulty[d]))}`).join(', ')}`}>
      {([1, 2, 3, 4] as Difficulty[]).map((d) => {
        const a = accuracy(s.byDifficulty[d]);
        return (
          <span key={d} className={`tb-col${a === null ? ' is-empty' : ''}`}>
            <span className="tb-bar" aria-hidden="true">
              <span style={{ height: `${(a ?? 0) * 100}%` }} />
            </span>
            <span className="tb-val" aria-hidden="true">
              {pct(a)}
            </span>
            <span className="tier-marks" aria-hidden="true">
              {[1, 2, 3, 4].map((k) => (
                <i key={k} className={k <= d ? 'is-on' : undefined} />
              ))}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function Dashboard() {
  const { profile, cases, saved, heists, recent } = useGame();
  const lvl = levelFor(profile.xp);
  const shown = [...CATEGORIES, ...openWingRooms()];
  const totals = ALL_CATEGORIES.reduce(
    (t, c) => {
      const s = profile.categories[c];
      return { attempts: t.attempts + s.attempts, correct: t.correct + s.correct, hints: t.hints + s.hintsUsed, rAttempts: t.rAttempts + s.replay.attempts, rCorrect: t.rCorrect + s.replay.correct };
    },
    { attempts: 0, correct: 0, hints: 0, rAttempts: 0, rCorrect: 0 },
  );
  const families = ALL_CATEGORIES.flatMap((c) => Object.entries(profile.categories[c].families).map(([f, t]) => ({ f, c, ...t }))).sort((a, b) => b.attempts - a.attempts);
  const solvedCases = CASES.filter((c) => cases[c.id]?.solved).length;
  const fastest = ALL_CATEGORIES.map((c) => ({ c, ms: profile.categories[c].fastestCorrectMs }))
    .filter((x): x is { c: Category; ms: number } => x.ms !== null)
    .sort((a, b) => a.ms - b.ms)[0];
  const hardest = ALL_CATEGORIES.map((c) => ({ c, d: profile.categories[c].maxSolved })).sort((a, b) => b.d - a.d)[0];
  // solving time: correct first attempts among the recent puzzles, per category
  const times = shown
    .map((c) => {
      const t = recent
        .filter((r) => r.category === c && r.outcome === 'correct' && !r.replay)
        .map((r) => r.timeMs)
        .sort((a, b) => a - b);
      return { c, t, median: t.length ? t[Math.floor((t.length - 1) / 2)] : null, fastest: t[0] ?? null };
    })
    .filter((x) => x.t.length > 0);
  const maxT = Math.max(1, ...times.flatMap((x) => x.t));
  const now = Date.now();

  return (
    <div className="screen dashboard">
      <h1>Your progress</h1>
      <p className="muted">
        These are practice statistics to track your own improvement. They are not an IQ score or a scientifically validated measure of intelligence, and solving speed is shown separately from accuracy
        on purpose.
      </p>

      <section className="panel level-hero" aria-label="Level">
        <XpRing into={lvl.into} needed={lvl.needed} level={lvl.level} />
        <div className="lh-text">
          <p className="eyebrow">Level {lvl.level}</p>
          <p className="lh-xp">
            <strong>{profile.xp}</strong> XP in total
          </p>
          <p className="muted">
            {lvl.needed - lvl.into} XP to level {lvl.level + 1}
          </p>
          <dl className="lh-facts">
            <div>
              <dt>First attempts</dt>
              <dd>{totals.attempts}</dd>
            </div>
            <div>
              <dt>Solved</dt>
              <dd>{totals.correct}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd>{pct(totals.attempts ? totals.correct / totals.attempts : null)}</dd>
            </div>
            <div>
              <dt>Hints per puzzle</dt>
              <dd>{totals.attempts ? (totals.hints / totals.attempts).toFixed(2) : '—'}</dd>
            </div>
            <div>
              <dt>Saved puzzles</dt>
              <dd>{saved.length}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="records-h">
        <h2 id="records-h" className="section-title">
          Personal bests
        </h2>
        <ul className="records">
          <Record icon="flame" value={String(profile.streak.best)} label="Correct in a row" detail={`now ${profile.streak.current}`} />
          <Record icon="clock" value={fastest ? secs(fastest.ms) : '—'} label="Fastest solve" detail={fastest ? CATEGORY_INFO[fastest.c].name : 'no solves yet'} />
          <Record
            icon="star"
            value={hardest && hardest.d ? DIFFICULTY_NAMES[hardest.d as Difficulty] : '—'}
            label="Hardest tier solved"
            detail={hardest && hardest.d ? CATEGORY_INFO[hardest.c].name : undefined}
          />
          <Record icon="calendar" value={String(profile.daily.best)} label="Longest daily streak" detail={`now ${profile.daily.streak}`} />
          <Record
            icon="vault"
            value={String(profile.heist.bestStreak)}
            label="Longest heist streak"
            detail={`now ${heistStreak(heists.weekly, isoWeekId(new Date()))} · ${profile.heist.opened} opened`}
          />
          <Record icon="mystery" value={`${solvedCases}/${CASES.length}`} label="Mysteries solved" />
        </ul>
      </section>

      <PracticeProfile profile={profile} />
      <ReviewSummary />

      <h2 className="section-title">Accuracy by category and tier</h2>
      <div className="stats-grid small-multiples">
        {shown.map((c) => {
          const s = profile.categories[c];
          const info = CATEGORY_INFO[c];
          const first = accuracy(s);
          const replay = s.replay.attempts ? s.replay.correct / s.replay.attempts : null;
          return (
            <section key={c} className={`panel stat-card cat-${c}`} aria-labelledby={`st-${c}`}>
              <h3 id={`st-${c}`}>
                <Icon name={info.icon} /> {info.name}
              </h3>
              <p className="sm-headline">
                <strong>{pct(first)}</strong> <span className="muted small">of {s.attempts} first attempts</span>
              </p>
              <TierBars c={c} />
              <div className="sm-trend">
                <span className="muted small">Recent results</span>
                <Sparkline values={s.recent} />
              </div>
              <div className="sm-compare" aria-label={`First attempts ${pct(first)}, replays ${pct(replay)}`}>
                <span className="muted small">First attempt</span>
                <span className="cp-bar" aria-hidden="true">
                  <span style={{ width: `${(first ?? 0) * 100}%` }} />
                </span>
                <span className="small">{pct(first)}</span>
                <span className="muted small">Replay</span>
                <span className="cp-bar is-replay" aria-hidden="true">
                  <span style={{ width: `${(replay ?? 0) * 100}%` }} />
                </span>
                <span className="small">
                  {pct(replay)} {s.replay.attempts ? <span className="muted">({s.replay.attempts})</span> : null}
                </span>
              </div>
              <details className="sm-more">
                <summary>More numbers</summary>
                <dl className="kv">
                  <dt>Completion rate</dt>
                  <dd>{pct(s.attempts + s.skips ? (s.attempts - s.reveals) / (s.attempts + s.skips) : null)}</dd>
                  <dt>Hints used</dt>
                  <dd>{s.hintsUsed}</dd>
                  <dt>Reveals / skips</dt>
                  <dd>
                    {s.reveals} / {s.skips}
                  </dd>
                  <dt>Adaptive tier</dt>
                  <dd>{DIFFICULTY_NAMES[s.level]}</dd>
                  <dt>Best streak</dt>
                  <dd>{s.bestStreak}</dd>
                  {c === 'observation' && (
                    <>
                      <dt>Practice-mode</dt>
                      <dd>
                        {s.practice.correct} / {s.practice.attempts}
                      </dd>
                    </>
                  )}
                </dl>
              </details>
            </section>
          );
        })}
      </div>

      <section className="panel" aria-labelledby="time-h">
        <h2 id="time-h">Solving time</h2>
        <p className="muted small">
          Kept apart from accuracy on purpose: each dot is a correct first attempt among your last {recent.length} puzzles; the tall mark is the median, the outlined dot the fastest.
        </p>
        {times.length === 0 ? (
          <p className="muted">Solve a few puzzles to see your times.</p>
        ) : (
          <ul className="time-strips">
            {times.map((x) => (
              <li key={x.c} className={`cat-${x.c}`}>
                <span className="ts-name">{CATEGORY_INFO[x.c].name}</span>
                <span className="ts-strip" role="img" aria-label={`${CATEGORY_INFO[x.c].name}: median ${secs(x.median!)}, fastest ${secs(x.fastest!)}, over ${x.t.length} solves`}>
                  <span className="ts-axis" aria-hidden="true" />
                  {x.t.map((ms, i) => (
                    <span key={i} className="ts-dot" aria-hidden="true" style={{ left: `${(ms / maxT) * 100}%` }} />
                  ))}
                  <span className="ts-median" aria-hidden="true" style={{ left: `${(x.median! / maxT) * 100}%` }} />
                  <span className="ts-fast" aria-hidden="true" style={{ left: `${(x.fastest! / maxT) * 100}%` }} />
                </span>
                <span className="small">
                  median {secs(x.median!)} · fastest {secs(x.fastest!)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">
          First attempts overall: {pct(totals.attempts ? totals.correct / totals.attempts : null)} · replays: {pct(totals.rAttempts ? totals.rCorrect / totals.rAttempts : null)} ({totals.rAttempts}).
          Replays never change your first-attempt record.
        </p>
      </section>

      <section className="panel" aria-labelledby="fam-h">
        <h2 id="fam-h">Reasoning families you practise most</h2>
        {families.length === 0 ? (
          <p className="muted">Play a few puzzles to see this.</p>
        ) : (
          <ul className="family-list">
            {families.slice(0, 12).map((f) => (
              <li key={`${f.c}-${f.f}`} className={`cat-${f.c}`}>
                <span>{f.f}</span>
                <span className="muted">
                  {f.correct}/{f.attempts} · {pct(f.attempts ? f.correct / f.attempts : null)}
                </span>
                <span className="bar" aria-hidden>
                  <span style={{ width: `${(f.attempts / families[0].attempts) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" id="achievements" aria-labelledby="ach-h">
        <h2 id="ach-h">
          Achievements · {Object.keys(profile.achievements).length} of {ACHIEVEMENTS.length}
        </h2>
        <ul className="badge-grid">
          {ACHIEVEMENTS.map((a) => {
            const at = profile.achievements[a.id];
            const fresh = at && now - at < 24 * 3600 * 1000;
            return (
              <li key={a.id} className={`badge${at ? ' is-earned' : ' is-locked'}${fresh ? ' is-new' : ''}`}>
                <AchievementBadge id={a.id} earned={!!at} />
                <strong>{a.name}</strong>
                <span className="muted small">{a.description}</span>
                <span className="badge-state small">{at ? `Unlocked ${new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' })}` : 'Locked'}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <p>
        <a href={href('/history')}>See session history and saved puzzles →</a>
      </p>
    </div>
  );
}
