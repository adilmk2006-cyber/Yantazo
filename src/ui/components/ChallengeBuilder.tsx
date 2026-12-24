/** Phase 9.4 — choose up to five played puzzles and make a challenge link. */
import { useId, useState } from 'react';
import type { Category, Difficulty, PuzzleRef } from '../../engine/types';
import { CATEGORY_INFO, DIFFICULTY_NAMES } from '../../engine/types';
import type { PuzzleResult } from '../../state/challenges';
import { MAX_CHALLENGE_PUZZLES, NICK_LENGTH, challengeId, cleanNickname } from '../../state/challenges';
import { MAX_LINK, canShare, challengeCode, linkTo } from '../../state/share';
import { refKey } from '../../state/stores';
import { useGame } from '../GameContext';
import { Dialog } from '../primitives';
import { Icon } from './Icon';
import { ResultText } from './ChallengeTable';
import { ShareLink } from './ShareLink';

export interface Candidate {
  ref: PuzzleRef;
  title: string;
  category: Category;
  difficulty: Difficulty;
  result: PuzzleResult;
}

export const TRUST_NOTE = 'Friendly challenge: results are taken on trust.';

/** Played puzzles that a link can carry: rebuildable by this version, each once. */
export function usable(list: readonly Candidate[]): Candidate[] {
  const seen = new Set<string>();
  return list.filter((c) => {
    const k = refKey(c.ref);
    if (seen.has(k) || c.result.outcome === 'skipped' || !canShare(c.ref)) return false;
    seen.add(k);
    return true;
  });
}

export function NicknameField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const id = useId();
  return (
    <div className="nick-field">
      <label htmlFor={id}>Your nickname (optional)</label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={60}
        autoComplete="off"
        aria-describedby={`${id}-d`}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onChange(cleanNickname(value))}
      />
      <span id={`${id}-d`} className="muted small">
        Up to {NICK_LENGTH} letters, digits and spaces. Anyone with the link can read it.
      </span>
    </div>
  );
}

export function ChallengeBuilder({ candidates }: { candidates: readonly Candidate[] }) {
  const { challenges, saveChallenge } = useGame();
  const [list] = useState(() => usable(candidates));
  const [picked, setPicked] = useState<string[]>(() => list.slice(0, MAX_CHALLENGE_PUZZLES).map((c) => refKey(c.ref)));
  const [nick, setNick] = useState(() => [...challenges].reverse().find((c) => c.me)?.me ?? '');
  const [path, setPath] = useState<string | null>(null);
  const full = picked.length >= MAX_CHALLENGE_PUZZLES;
  if (!list.length) return <p className="muted">There are no puzzles to send yet. Play a few first, then come back.</p>;

  const make = () => {
    const chosen = list.filter((c) => picked.includes(refKey(c.ref)));
    const refs = chosen.map((c) => c.ref);
    const results = chosen.map((c) => c.result);
    const me = cleanNickname(nick);
    const p = `/challenge/${challengeCode({ kind: 'challenge', nick: me, refs, results })}`;
    if (linkTo(p).length > MAX_LINK) return;
    saveChallenge({ id: challengeId(refs), at: Date.now(), role: 'sent', nick: '', me, refs, mine: results, theirs: null });
    setPath(p);
  };

  if (path)
    return (
      <div className="challenge-ready">
        <p>
          <strong>Your challenge is ready.</strong> Send this link to a friend. They play the same {picked.length === 1 ? 'puzzle' : `${picked.length} puzzles`}, then see both results side by side.
        </p>
        <ShareLink path={path} label="Challenge link" done="Challenge link copied" />
        <p className="muted small">{TRUST_NOTE}</p>
      </div>
    );
  return (
    <div className="challenge-builder">
      <fieldset>
        <legend>
          Choose up to {MAX_CHALLENGE_PUZZLES} puzzles ({picked.length} chosen)
        </legend>
        <ul className="pick-list">
          {list.map((c) => {
            const k = refKey(c.ref);
            const on = picked.includes(k);
            return (
              <li key={k}>
                <label className={on ? 'is-on' : undefined}>
                  <input type="checkbox" checked={on} disabled={!on && full} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== k) : [...p, k]))} />
                  <span>
                    <strong>{c.title}</strong>
                    <span className="muted small">
                      {CATEGORY_INFO[c.category].name} · {DIFFICULTY_NAMES[c.difficulty]}
                    </span>
                  </span>
                  <ResultText r={c.result} />
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <NicknameField value={nick} onChange={setNick} />
      <button type="button" className="btn btn-primary" onClick={make} disabled={!picked.length}>
        <Icon name="link" /> Make the challenge link
      </button>
      <p className="muted small">The link carries the puzzles, your nickname and your results. {TRUST_NOTE}</p>
    </div>
  );
}

/** A button that opens the builder with the puzzles just played. */
export function ChallengeButton({ candidates, className = 'btn btn-secondary' }: { candidates: readonly Candidate[]; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!usable(candidates).length) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Icon name="user" /> Challenge a friend
      </button>
      <Dialog
        open={open}
        title="Challenge a friend"
        onClose={() => setOpen(false)}
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Close
          </button>
        }
      >
        <ChallengeBuilder candidates={candidates} />
      </Dialog>
    </>
  );
}
