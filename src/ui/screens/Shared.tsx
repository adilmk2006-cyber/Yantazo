/**
 * Shared puzzles and friendly challenges (Phase 9.4). Links are untrusted:
 * `readPuzzleCode` and `readChallengeCode` check them, and every name from a
 * link is shown as plain text.
 */
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { regeneratePuzzle } from '../../engine/registry';
import type { PuzzleRef } from '../../engine/types';
import { CATEGORY_INFO } from '../../engine/types';
import type { Challenge, PuzzleResult } from '../../state/challenges';
import { challengeId, cleanNickname, finished, toResult, totals } from '../../state/challenges';
import { heistPuzzles } from '../../state/heistPlay';
import type { ChallengeLink, LinkProblem } from '../../state/share';
import { LINK_PROBLEMS, challengeCode, readChallengeCode, readPuzzleCode, routeInText } from '../../state/share';
import { refKey } from '../../state/stores';
import { useGame } from '../GameContext';
import type { Candidate } from '../components/ChallengeBuilder';
import { ChallengeBuilder, NicknameField, TRUST_NOTE } from '../components/ChallengeBuilder';
import { ChallengeTable, verdict } from '../components/ChallengeTable';
import { Icon } from '../components/Icon';
import { ShareLink } from '../components/ShareLink';
import { ShareResult } from '../components/ShareResult';
import { dayNumber } from '../../state/dates';
import { resultCard } from '../../state/shareCard';
import { TierBadge } from '../components/TierBadge';
import { PuzzlePlayer } from '../play/PuzzlePlayer';
import { EmptyState } from '../primitives';
import { href, navigate } from '../router';

/** Whether a puzzle has been attempted before, as far as the saved records reach. */
export function usePlayedBefore(): (ref: PuzzleRef) => boolean {
  const { recent, daily, heists, challenges } = useGame();
  return (ref) => {
    const k = refKey(ref);
    return (
      recent.some((r) => refKey(r.ref) === k && r.outcome !== 'skipped') ||
      daily.some((d) => d.refs?.some((r, i) => refKey(r) === k && !!d.results[i] && d.results[i] !== 'skipped')) ||
      heistPuzzles(heists).some((h) => h.tried && refKey(h.ref) === k) ||
      challenges.some((c) => c.refs.some((r, i) => refKey(r) === k && !!c.mine[i] && c.mine[i]!.outcome !== 'skipped'))
    );
  };
}

function BadLink({ problem, title }: { problem: LinkProblem; title: string }) {
  return (
    <div className="screen narrow">
      <h1>{title}</h1>
      <p role="alert">{LINK_PROBLEMS[problem]}</p>
      <div className="actions">
        <a className="btn btn-primary" href={href('/')}>
          Go to Home
        </a>
        <a className="btn btn-ghost" href={href('/challenge')}>
          Challenges
        </a>
      </div>
    </div>
  );
}

/* ---------------- one shared puzzle ---------------- */

export function SharedPuzzleScreen({ code }: { code: string }) {
  const { settings } = useGame();
  const before = usePlayedBefore();
  const read = useMemo(() => readPuzzleCode(code), [code]);
  const puzzle = useMemo(() => (read.ok ? regeneratePuzzle(read.ref) : null), [read]);
  // decided when the link is opened, so recording the attempt does not turn it into a replay half-way
  const [replay] = useState(() => read.ok && before(read.ref));
  if (!read.ok) return <BadLink problem={read.problem} title="This puzzle can’t be opened" />;
  if (!puzzle) return <BadLink problem="damaged" title="This puzzle can’t be opened" />;
  return (
    <div className="screen play">
      <div className="session-bar">
        <div className="session-info">
          <strong>
            <Icon name="link" /> A puzzle shared with you
          </strong>
          {replay && <span className="muted">You have played this one before, so it counts as a replay.</span>}
        </div>
      </div>
      <PuzzlePlayer key={puzzle.id} puzzle={puzzle} hintsEnabled={settings.defaultHints} timeLimitSec={null} replay={replay} mode="shared" nextLabel="Go to Home" onNext={() => navigate('/')} />
    </div>
  );
}

/* ---------------- challenges ---------------- */

const friend = (nick: string) => nick || 'Your friend';

export function ChallengeScreen({ code }: { code: string | null }) {
  const read = useMemo(() => (code === null ? null : readChallengeCode(code)), [code]);
  if (!read) return <Challenges />;
  if (!read.ok) return <BadLink problem={read.problem} title="This challenge can’t be opened" />;
  return <OpenChallenge link={read.link} />;
}

function OpenChallenge({ link }: { link: ChallengeLink }) {
  const { challenges, saveChallenge } = useGame();
  const id = challengeId(link.refs);
  const rec = challenges.find((c) => c.id === id) ?? null;
  const puzzles = useMemo(() => link.refs.map((r) => regeneratePuzzle(r)), [link]);
  const [active, setActive] = useState<number | null>(null);
  const [nick, setNick] = useState(() => rec?.me || [...challenges].reverse().find((c) => c.me)?.me || '');
  const own = link.kind === 'challenge' && rec?.role === 'sent';
  const mine: (PuzzleResult | null)[] = rec?.mine ?? link.refs.map(() => null);
  const n = link.refs.length;
  const them = friend(link.nick);
  const next = mine.findIndex((r) => r === null);

  if (puzzles.some((p) => !p)) return <BadLink problem="damaged" title="This challenge can’t be opened" />;

  const store = (over: Partial<Challenge>) =>
    saveChallenge({
      id,
      at: rec?.at ?? Date.now(),
      role: rec?.role ?? 'received',
      nick: link.nick,
      me: rec?.me ?? '',
      refs: link.refs,
      mine,
      theirs: own ? (rec?.theirs ?? null) : link.results,
      ...over,
    });

  if (active !== null) {
    const go = () => setActive(null);
    return (
      <ChallengePuzzle
        key={active}
        index={active}
        count={n}
        them={them}
        refs={link.refs}
        last={mine.filter((r) => r === null).length <= 1}
        onResult={(r) => store({ mine: mine.map((x, i) => (i === active && !x ? r : x)) })}
        onBack={go}
        onNext={() => {
          const at = mine.findIndex((r, i) => r === null && i !== active);
          setActive(at < 0 ? null : at);
        }}
      />
    );
  }

  if (own)
    return (
      <div className="screen narrow challenge-screen">
        <h1>Your challenge</h1>
        <p>You sent this one. Pass the link on, and your friend can send their results back.</p>
        <ShareLink path={`/challenge/${challengeCode(link)}`} label="Challenge link" done="Challenge link copied" />
        <section className="panel" aria-labelledby="own-h">
          <h2 id="own-h">{rec!.theirs ? `You and ${friend(rec!.nick)}` : 'Your results'}</h2>
          {rec!.theirs ? (
            <ChallengeTable refs={link.refs} puzzles={puzzles} mine={mine} theirs={rec!.theirs} them={friend(rec!.nick)} />
          ) : (
            <p>
              {totals(mine).solved} of {n} solved. No reply yet: when your friend sends their link back, open it here to compare.
            </p>
          )}
        </section>
        <a className="btn btn-ghost" href={href('/challenge')}>
          All challenges
        </a>
      </div>
    );

  const done = mine.every((r) => r !== null);
  if (done) {
    const reply = `/challenge/${challengeCode({ kind: 'reply', nick: cleanNickname(nick), refs: link.refs, results: mine as PuzzleResult[] })}`;
    const answered = rec?.role === 'sent';
    return (
      <div className="screen narrow challenge-screen">
        <h1>You and {them}</h1>
        <p className="challenge-verdict" role="status">
          {verdict(mine, link.results, them)}
        </p>
        <section className="panel">
          <ChallengeTable refs={link.refs} puzzles={puzzles} mine={mine} theirs={link.results} them={them} />
          <p className="muted small">{TRUST_NOTE} More solved comes first, then fewer hints, then the shorter time.</p>
        </section>
        {answered ? (
          <SaveReply rec={rec!} link={link} />
        ) : (
          <section className="panel" aria-labelledby="back-h">
            <h2 id="back-h">Send yours back</h2>
            <NicknameField
              value={nick}
              onChange={(v) => {
                setNick(v);
                if (cleanNickname(v) !== rec?.me) store({ me: cleanNickname(v) });
              }}
            />
            <ShareLink path={reply} label="Link with your results" done="Your results were copied" />
          </section>
        )}
        <div className="actions">
          <ShareResult
            card={resultCard('Friendly challenge', dayNumber(new Date(rec?.at ?? Date.now())), mine)}
            candidates={link.refs.map((r, i) => ({ ref: r, title: puzzles[i]!.title, category: puzzles[i]!.category, difficulty: r.difficulty, result: mine[i]! }))}
          />
          <a className="btn btn-ghost" href={href('/challenge')}>
            All challenges
          </a>
        </div>
      </div>
    );
  }

  const played = mine.filter((r) => r !== null).length;
  return (
    <div className="screen narrow challenge-screen">
      <p className="eyebrow">Friendly challenge</p>
      <h1>{link.nick ? `${link.nick} challenges you` : 'A friend challenges you'}</h1>
      <p className="lead">Play the same {n === 1 ? 'puzzle' : `${n} puzzles`}. When you have finished, you see both results side by side and can send yours back.</p>
      <ol className="daily-list">
        {puzzles.map((p, i) => (
          <li key={p!.id} className={`daily-item cat-${p!.category}`}>
            <span className="di-num" aria-hidden="true">
              {i + 1}
            </span>
            <div className="di-main">
              <span className={`cat-chip chip-${p!.category}`}>
                <Icon name={CATEGORY_INFO[p!.category].icon} /> {CATEGORY_INFO[p!.category].short}
              </span>
              <TierBadge d={p!.difficulty} />
              <strong>{p!.family}</strong>
            </div>
            <span className="muted small">{mine[i] ? 'Played' : 'Not played'}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="btn btn-primary btn-lg"
        onClick={() => {
          store({});
          setActive(next);
        }}
      >
        <Icon name="play" /> {played ? `Continue with puzzle ${next + 1}` : 'Start the challenge'}
      </button>
      <p className="muted small">{TRUST_NOTE} You get one attempt at each puzzle here, and hints are allowed.</p>
    </div>
  );
}

/** A friend's reply to a challenge I sent: kept with the challenge once it has been seen. */
function SaveReply({ rec, link }: { rec: Challenge; link: ChallengeLink }) {
  const { saveChallenge } = useGame();
  const same = JSON.stringify([rec.nick, rec.theirs]) === JSON.stringify([link.nick, link.results]);
  return same ? (
    <p className="muted small">This result is saved with your challenge.</p>
  ) : (
    <button type="button" className="btn btn-primary" onClick={() => saveChallenge({ ...rec, nick: link.nick, theirs: link.results })}>
      Keep this result
    </button>
  );
}

function ChallengePuzzle({
  index,
  count,
  them,
  refs,
  last,
  onResult,
  onBack,
  onNext,
}: {
  index: number;
  count: number;
  them: string;
  refs: PuzzleRef[];
  last: boolean;
  onResult(r: PuzzleResult): void;
  onBack(): void;
  onNext(): void;
}) {
  const before = usePlayedBefore();
  const puzzle = useMemo(() => regeneratePuzzle(refs[index])!, [refs, index]);
  const [replay] = useState(() => before(refs[index]));
  // whether this was the last open puzzle when it was opened
  const [final] = useState(last);
  return (
    <div className="screen play">
      <div className="session-bar">
        <div className="session-info">
          <strong>Challenge from {them === 'Your friend' ? 'a friend' : them}</strong>
          <span className="session-count">
            Puzzle {index + 1} / {count}
          </span>
          {replay && <span className="muted">You have played this one before, so it counts as a replay.</span>}
        </div>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <Icon name="back" /> All challenge puzzles
        </button>
      </div>
      <PuzzlePlayer
        puzzle={puzzle}
        hintsEnabled
        timeLimitSec={null}
        replay={replay}
        mode="challenge"
        onFinished={(rec) => onResult(toResult(rec))}
        nextLabel={final ? 'Compare results' : 'Next puzzle'}
        onNext={onNext}
        onSkip={() => {
          onResult({ outcome: 'skipped', hints: 0, secs: 0 });
          onNext();
        }}
      />
    </div>
  );
}

/* ---------------- all challenges ---------------- */

function Challenges() {
  const { challenges, recent, heists } = useGame();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const heistRefs = new Set(heistPuzzles(heists).map((h) => refKey(h.ref)));
  // first attempts only, newest first; never the doors of a heist
  const candidates: Candidate[] = [...recent]
    .reverse()
    .filter((r) => !r.replay && r.mode !== 'heist' && !heistRefs.has(refKey(r.ref)))
    .slice(0, 20)
    .map((r) => ({ ref: r.ref, title: r.title, category: r.category, difficulty: r.ref.difficulty, result: toResult(r) }));
  const open = (e: FormEvent) => {
    e.preventDefault();
    const route = routeInText(text);
    if (route) navigate(route);
    else setError('There is no MINDVAULT link in this text. A link contains #/p/ or #/challenge/.');
  };
  const pathOf = (c: Challenge) => {
    if (c.role === 'sent' && !c.theirs) return `/challenge/${challengeCode({ kind: 'challenge', nick: c.me, refs: c.refs, results: c.mine as PuzzleResult[] })}`;
    return `/challenge/${challengeCode({ kind: c.role === 'sent' ? 'reply' : 'challenge', nick: c.nick, refs: c.refs, results: c.theirs! })}`;
  };
  const list = [...challenges].reverse().filter((c) => (c.role === 'sent' ? finished(c) : c.theirs));
  return (
    <div className="screen narrow challenge-screen">
      <h1>Friendly challenges</h1>
      <p className="lead">Send a friend puzzles you have played. They try the same ones, and you both see how it went.</p>
      <section className="panel" aria-labelledby="new-h">
        <h2 id="new-h">Challenge a friend</h2>
        <ChallengeBuilder candidates={candidates} />
      </section>
      <section className="panel" aria-labelledby="open-h">
        <h2 id="open-h">Open a link</h2>
        <form className="open-link" onSubmit={open}>
          <label htmlFor="open-link">Paste a puzzle or challenge link</label>
          <div className="open-link-row">
            <input id="open-link" type="text" className="copy-box" value={text} autoComplete="off" onChange={(e) => (setText(e.target.value), setError(null))} />
            <button type="submit" className="btn btn-secondary" disabled={!text.trim()}>
              Open
            </button>
          </div>
          {error && (
            <p role="alert" className="warn">
              {error}
            </p>
          )}
        </form>
      </section>
      <section className="panel" aria-labelledby="list-h">
        <h2 id="list-h">Your challenges</h2>
        {list.length === 0 ? (
          <EmptyState icon="user" title="No challenges yet">
            Challenges you send or receive are listed here, up to the last 20.
          </EmptyState>
        ) : (
          <ul className="challenge-list">
            {list.map((c) => {
              const done = finished(c);
              const status =
                c.role === 'sent'
                  ? c.theirs
                    ? `You ${totals(c.mine).solved}, ${friend(c.nick)} ${totals(c.theirs).solved} of ${c.refs.length}`
                    : 'Waiting for a reply'
                  : done
                    ? `You ${totals(c.mine).solved}, ${friend(c.nick)} ${totals(c.theirs!).solved} of ${c.refs.length}`
                    : `${c.mine.filter(Boolean).length} of ${c.refs.length} played`;
              return (
                <li key={c.id}>
                  <a href={href(pathOf(c))}>
                    <span>
                      <strong>{c.role === 'sent' ? (c.theirs ? `You and ${friend(c.nick)}` : 'Sent by you') : `From ${c.nick || 'a friend'}`}</strong>
                      <span className="muted small">
                        {c.refs.length} puzzle{c.refs.length === 1 ? '' : 's'} · {new Date(c.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </span>
                    <span className="small">{status}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
