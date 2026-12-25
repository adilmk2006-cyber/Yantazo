/**
 * The "Show me" player: plays a show frame by frame with play/pause, one step
 * back or forward, restart and speed. With reduced motion there is no
 * playback: the same frames are still pictures with Previous and Next.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Puzzle } from '../../engine/types';
import { Icon } from '../components/Icon';
import { useReducedMotion } from '../hooks';
import { SegmentedControl } from '../primitives';
import { hit, useShortcutScope } from '../shortcuts';
import { buildShow } from './build';
import { drawAt } from './types';

type Speed = 0.5 | 1 | 2;
/** How long one movement lasts, always within 400–900 ms. The pause after it makes up the rest of the step. */
const MOVE: Record<Speed, number> = { 0.5: 900, 1: 700, 2: 400 };
/** A whole step at normal speed: the movement and time to read the caption. */
export const stepTime = (caption: string) => Math.min(6500, Math.max(2200, 900 + caption.split(/\s+/).length * 190));

export default function ShowMe({ puzzle, onStep, onClose }: { puzzle: Puzzle; onStep(step: number | null): void; onClose(): void }) {
  const show = useMemo(() => buildShow(puzzle), [puzzle]);
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  const [t, setT] = useState(1);
  const [playing, setPlaying] = useState(!reduced);
  const [speed, setSpeed] = useState<Speed>(1);
  const region = useRef<HTMLDivElement>(null);
  useShortcutScope('show');

  const last = (show?.frames.length ?? 1) - 1;
  const frame = show?.frames[i];
  const moving = t < 1;

  useEffect(() => region.current?.focus(), []);
  useEffect(() => onStep(frame?.step ?? null), [frame, onStep]);
  useEffect(() => () => onStep(null), [onStep]);

  // the movement towards frame i
  useEffect(() => {
    if (!moving) return;
    if (reduced) {
      setT(1);
      return;
    }
    let id = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const next = Math.min(1, (now - start) / MOVE[speed]);
      setT(next);
      if (next < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a change of speed applies from the next movement
  }, [i, moving, reduced]);

  const go = useCallback(
    (to: number, animate: boolean) => {
      const n = Math.max(0, Math.min(last, to));
      setI(n);
      setT(animate && !reduced ? 0 : 1);
    },
    [last, reduced],
  );

  // the pause after a movement, then the next one
  useEffect(() => {
    if (!playing || moving || reduced || !frame) return;
    if (i >= last) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => go(i + 1, true), stepTime(frame.caption) / speed - MOVE[speed]);
    return () => clearTimeout(id);
  }, [playing, moving, reduced, frame, i, last, speed, go]);

  if (!show || !frame) return null;

  const back = () => {
    setPlaying(false);
    go(i - 1, false);
  };
  const forward = () => {
    setPlaying(false);
    if (i < last) go(i + 1, true);
  };
  const restart = () => {
    go(0, false);
    setPlaying(!reduced);
  };
  const toggle = () => {
    if (reduced) return;
    if (!playing && i >= last && !moving) restart();
    else setPlaying(!playing);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    if (hit(e, 'show.back')) back();
    else if (hit(e, 'show.forward')) forward();
    else if (hit(e, 'show.play') && !(e.target as HTMLElement).closest('button')) toggle();
    else return;
    e.preventDefault();
  };

  return (
    <div className="show-me" role="group" aria-label="Show me: the solution step by step" tabIndex={0} ref={region} onKeyDown={onKeyDown} aria-live="off">
      <div className="sm-stage" role="img" aria-label={`Picture ${i + 1} of ${last + 1}`}>
        {drawAt(show, i, t)}
      </div>
      <p className="sm-caption">
        <span className="sm-count" aria-hidden="true">
          {i + 1} / {last + 1}
        </span>
        <span aria-live="polite">{frame.caption}</span>
      </p>
      <div className="sm-controls">
        <button type="button" className="btn btn-secondary sm-btn" onClick={restart} aria-label="Restart">
          <Icon name="restart" />
        </button>
        <button type="button" className="btn btn-secondary sm-btn" onClick={back} aria-disabled={i === 0} aria-label={reduced ? undefined : 'Step back'}>
          <Icon name="back" />
          {reduced && 'Previous'}
        </button>
        {!reduced && (
          <button type="button" className="btn btn-primary sm-btn sm-play" onClick={toggle}>
            <Icon name={playing ? 'pause' : 'play'} />
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
        <button type="button" className="btn btn-secondary sm-btn" onClick={forward} aria-disabled={i === last} aria-label={reduced ? undefined : 'Step forward'}>
          {reduced && 'Next'}
          <Icon name="arrow" />
        </button>
        {!reduced && (
          <SegmentedControl<Speed>
            label="Speed"
            options={[
              { value: 0.5, label: '0.5×' },
              { value: 1, label: '1×' },
              { value: 2, label: '2×' },
            ]}
            value={speed}
            onChange={setSpeed}
          />
        )}
        <button type="button" className="btn btn-ghost sm-btn sm-close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
