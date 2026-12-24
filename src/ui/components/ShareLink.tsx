/** Phase 9.4 — a link to pass on, with a copy button and, for a copy opened from disk, a note on who can open it. */
import { useRef, useState } from 'react';
import { isFileCopy, linkTo, puzzleCode } from '../../state/share';
import type { PuzzleRef } from '../../engine/types';
import { useGame } from '../GameContext';
import { Dialog } from '../primitives';
import { Icon } from './Icon';
import { copyText } from './ShareText';

export function ShareLink({ path, label, done }: { path: string; label: string; done: string }) {
  const { pushToast } = useGame();
  const box = useRef<HTMLInputElement>(null);
  const [manual, setManual] = useState(false);
  const link = linkTo(path);
  return (
    <div className="share-link">
      <label className="share-link-row">
        <span className="sr-only">{label}</span>
        <input ref={box} className="copy-box" readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <button
        type="button"
        className="btn btn-primary"
        onClick={async () => {
          if (await copyText(link)) {
            setManual(false);
            pushToast({ title: done, tone: 'success' });
          } else {
            setManual(true);
            box.current?.focus();
            box.current?.select();
          }
        }}
      >
        <Icon name="link" /> Copy link
      </button>
      {manual && (
        <p role="status" className="small">
          Your browser did not allow copying. The link is selected, so you can copy it yourself.
        </p>
      )}
      {isFileCopy() && (
        <p className="muted small share-file-note">
          You are playing from a file, so this link only works for someone with the same MINDVAULT file or site. They add the part from # onwards to the end of their own address, or paste the link on
          the Challenges page.
        </p>
      )}
    </div>
  );
}

/** "Share puzzle" on a result: only shown once the puzzle is over. */
export function SharePuzzle({ puzzle }: { puzzle: PuzzleRef }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
        <Icon name="link" /> Share puzzle
      </button>
      <Dialog
        open={open}
        title="Share this puzzle"
        onClose={() => setOpen(false)}
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
            Close
          </button>
        }
      >
        <p>The link opens this exact puzzle. It does not include the answer or your result.</p>
        <ShareLink path={`/p/${puzzleCode(puzzle)}`} label="Link to this puzzle" done="Puzzle link copied" />
      </Dialog>
    </>
  );
}
