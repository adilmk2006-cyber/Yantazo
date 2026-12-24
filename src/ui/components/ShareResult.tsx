/** Phase 9.5 — "Share result": the text to copy, an optional challenge link, and the same result as a picture. */
import { useMemo, useState } from 'react';
import { MAX_CHALLENGE_PUZZLES, challengeId } from '../../state/challenges';
import { challengeCode, isFileCopy, linkTo } from '../../state/share';
import type { ShareCard } from '../../state/shareCard';
import { CARD_SIZE, cardSvg, cardText } from '../../state/shareCard';
import { downloadBlob } from '../download';
import { useGame } from '../GameContext';
import { Dialog, Toggle } from '../primitives';
import type { Candidate } from './ChallengeBuilder';
import { usable } from './ChallengeBuilder';
import { Icon } from './Icon';
import { copyText } from './ShareText';

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Draws the SVG on a canvas; everything happens in the browser. */
export async function svgToPng(svg: string): Promise<Blob> {
  const img = new Image();
  img.width = CARD_SIZE.w;
  img.height = CARD_SIZE.h;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('the picture could not be drawn'));
    img.src = svgUrl(svg);
  });
  const canvas = document.createElement('canvas');
  canvas.width = CARD_SIZE.w;
  canvas.height = CARD_SIZE.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.drawImage(img, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/png'));
}

export function ShareResult({
  card,
  candidates = null,
  className = 'btn btn-secondary',
}: {
  card: ShareCard;
  /** Played puzzles for the optional challenge link; null when none may be offered (a heist). */ candidates?: readonly Candidate[] | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Icon name="link" /> Share result
      </button>
      {open && <ShareDialog card={card} candidates={candidates} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShareDialog({ card, candidates, onClose }: { card: ShareCard; candidates: readonly Candidate[] | null; onClose(): void }) {
  const { challenges, saveChallenge, pushToast } = useGame();
  const [withLink, setWithLink] = useState(false);
  const [manual, setManual] = useState(false);
  const playable = useMemo(() => usable(candidates ?? []), [candidates]);
  const chosen = useMemo(() => playable.slice(0, MAX_CHALLENGE_PUZZLES), [playable]);
  const me = [...challenges].reverse().find((c) => c.me)?.me ?? '';
  const refs = chosen.map((c) => c.ref);
  const results = chosen.map((c) => c.result);
  const link = withLink && chosen.length ? linkTo(`/challenge/${challengeCode({ kind: 'challenge', nick: me, refs, results })}`) : null;
  const text = cardText(card, link);
  const svg = useMemo(() => cardSvg(card), [card]);
  const file = async () => new File([await svgToPng(svg)], `mindvault-${card.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`, { type: 'image/png' });
  const failed = () => pushToast({ title: 'Your browser could not make the picture', body: 'The text version still works.', tone: 'warning' });
  /** A link that has been passed on is kept, so the reply can be compared. */
  const keep = () => {
    const id = challengeId(refs);
    if (link && !challenges.some((c) => c.id === id)) saveChallenge({ id, at: Date.now(), role: 'sent', nick: '', me, refs, mine: results, theirs: null });
  };
  const canShareFile = () => {
    try {
      return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] });
    } catch {
      return false;
    }
  };
  return (
    <Dialog
      open
      title="Share result"
      onClose={onClose}
      actions={
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Close
        </button>
      }
    >
      <textarea className="copy-box share-text" readOnly rows={text.split('\n').length + (link ? 2 : 1)} value={text} aria-label="Result as text" onFocus={(e) => e.target.select()} />
      {chosen.length > 0 && (
        <Toggle
          checked={withLink}
          onChange={setWithLink}
          label="Add a challenge link"
          description={`A friend can play ${chosen.length === 1 ? 'the same puzzle' : `${chosen.length < playable.length ? 'the first ' : 'the same '}${chosen.length} puzzles`} and compare.${isFileCopy() ? ' It only works for someone with the same MINDVAULT file or site.' : ''}`}
        />
      )}
      <div className="reminder-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => {
            keep();
            if (await copyText(text)) {
              setManual(false);
              pushToast({ title: 'Result copied', tone: 'success' });
            } else {
              setManual(true);
              document.querySelector<HTMLTextAreaElement>('textarea.share-text')?.select();
            }
          }}
        >
          Copy text
        </button>
      </div>
      {manual && (
        <p role="status" className="small">
          Your browser did not allow copying. The text is selected, so you can copy it yourself.
        </p>
      )}
      <figure className="share-picture">
        <img src={svgUrl(svg)} width={CARD_SIZE.w} height={CARD_SIZE.h} alt={cardText(card)} />
      </figure>
      <div className="reminder-actions">
        <button type="button" className="btn btn-secondary" onClick={() => void file().then((f) => downloadBlob(f.name, f), failed)}>
          Download picture
        </button>
        {canShareFile() && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              void file().then((f) => {
                keep();
                // closing the share sheet is not an error worth a message
                return navigator.share({ files: [f], text }).catch(() => undefined);
              }, failed)
            }
          >
            Share picture
          </button>
        )}
      </div>
    </Dialog>
  );
}
