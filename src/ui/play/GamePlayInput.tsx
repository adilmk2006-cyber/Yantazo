/**
 * Play a take-away game against the computer (G7). Choose a heap (Nim
 * only), choose an amount, then confirm; the computer replies at once and
 * its move is announced in a polite live region. Moves cannot be taken
 * back. Every control is a native radio button or button, so the whole game
 * can be played from the keyboard.
 */
import { useRef, useState } from 'react';
import type { GamePlayInteraction, HeapsVisual, PlayerResponse } from '../../engine/types';
import type { PlayMove } from '../../engine/games/play';
import { HEAP, judgePlay, moveText, options, over, positionText, total } from '../../engine/games/play';
import { HeapsView } from '../render/HeapsView';

interface Props {
  interaction: GamePlayInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function GamePlayInput({ interaction: it, value, onChange, disabled }: Props) {
  const spec = it.spec;
  const moves: PlayMove[] = value?.type === 'game-play' ? value.moves : [];
  const j = judgePlay(spec, moves, it.limit);
  const heaps = j.steps.length ? j.steps[j.steps.length - 1].heaps : spec.heaps;
  const finished = over(spec, heaps);
  const [heap, setHeap] = useState<number | null>(spec.kind === 'nim' ? null : 0);
  const [amount, setAmount] = useState<number | null>(null);
  const outcome = useRef<HTMLParagraphElement>(null);
  const legal = options(spec, heaps);
  const amounts = heap === null ? [] : legal.filter((m) => m[0] === heap).map((m) => m[1]);
  const ready = heap !== null && amount !== null && amounts.includes(amount);
  const verb = spec.kind === 'race' ? 'Add' : 'Take';
  const play = () => {
    if (!ready || finished) return;
    const next: PlayMove[] = [...moves, [heap!, amount!]];
    onChange({ type: 'game-play', moves: next });
    // the controls go away when the game is over, so the keyboard waits at the outcome, with the submit button next in line
    const steps = judgePlay(spec, next, it.limit).steps;
    if (over(spec, steps[steps.length - 1].heaps)) outcome.current?.focus();
    setAmount(null);
    if (spec.kind === 'nim') setHeap(null);
  };
  const last = j.steps.slice(-2);
  const lastComputer = last.find((s) => s.by === 'computer');
  const status = finished
    ? j.steps[j.steps.length - 1]?.by === 'you'
      ? `${cap(moveText(spec, j.steps[j.steps.length - 1].move, 'you'))} — ${spec.kind === 'race' ? `that makes ${spec.target}` : 'the last counter'}. You win!`
      : `${last.length === 2 ? `${cap(moveText(spec, last[0].move, 'you'))}. ` : ''}${cap(moveText(spec, lastComputer!.move, 'computer'))} — ${spec.kind === 'race' ? `that makes ${spec.target}` : 'the last counter'}. The computer wins.`
    : last.length === 2
      ? `${cap(moveText(spec, last[0].move, 'you'))}. ${cap(moveText(spec, last[1].move, 'computer'))}. Now ${positionText(spec, heaps)} — your move.`
      : `Your move: ${positionText(spec, heaps)}.`;
  const takenNow = spec.heaps.map((_, i) => (lastComputer && lastComputer.move[0] === i && !finished ? lastComputer.move[1] : 0));
  const visual: HeapsVisual = { kind: 'heaps', heaps, skin: spec.skin, taken: takenNow.some(Boolean) ? takenNow : undefined };
  return (
    <div className="gp-bench">
      {spec.kind === 'race' ? (
        <div className="gp-race">
          <p className="gp-total">
            Running total: <strong>{total(spec, heaps)}</strong> — target {spec.target}
          </p>
          <div className="gp-track" aria-hidden="true">
            {Array.from({ length: spec.target! }, (_, i) => (
              <span key={i} className={`gp-cell${i < total(spec, heaps) ? ' is-filled' : ''}`}>
                {i + 1}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <HeapsView v={visual} />
      )}
      {!finished && (
        <div className="gp-controls">
          {spec.kind === 'nim' && (
            <fieldset className="gp-pick">
              <legend>Choose a heap</legend>
              {heaps.map((h, i) => (
                <label key={i} className={`gp-opt${heap === i ? ' is-picked' : ''}`}>
                  <input
                    type="radio"
                    name="gp-heap"
                    checked={heap === i}
                    disabled={disabled || h === 0}
                    onChange={() => {
                      setHeap(i);
                      setAmount(null);
                    }}
                  />{' '}
                  Heap {HEAP[i]} ({h} left)
                </label>
              ))}
            </fieldset>
          )}
          {heap !== null && (
            <fieldset className="gp-pick">
              <legend>{spec.kind === 'race' ? 'How much to add' : 'How many to take'}</legend>
              {amounts.map((t) => (
                <label key={t} className={`gp-opt${amount === t ? ' is-picked' : ''}`}>
                  <input type="radio" name="gp-amount" checked={amount === t} disabled={disabled} onChange={() => setAmount(t)} /> {verb} {t}
                </label>
              ))}
            </fieldset>
          )}
          <button type="button" className="btn btn-primary" onClick={play} disabled={disabled || !ready}>
            {ready ? `Make move: ${verb.toLowerCase()} ${amount}${spec.kind === 'nim' ? ` from heap ${HEAP[heap!]}` : ''}` : 'Make move'}
          </button>
          <p className="field-help">
            Your move {moves.length + 1} (at most {it.limit}). Moves can’t be taken back.
          </p>
        </div>
      )}
      <p className="gp-status" aria-live="polite" ref={outcome} tabIndex={-1}>
        {status}
      </p>
      {j.steps.length > 0 && (
        <ol className="gp-log" aria-label="Moves so far">
          {j.steps.map((s, k) => (
            <li key={k}>
              {cap(moveText(spec, s.move, s.by))} → {positionText(spec, s.heaps)}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
