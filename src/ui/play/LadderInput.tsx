/**
 * The word-ladder input (W17): the start word, one box per rung, and the end
 * word. Any ladder that changes one letter a step, uses only words and fits
 * in the allowed number of steps is right; blank boxes are skipped.
 *
 * Live marks say only what can be seen from the letters typed — the length,
 * and how many letters changed from the word above. Whether a rung is in the
 * word list is shown after submitting, so the input never hints at words.
 */
import type { LadderInteraction, PlayerResponse } from '../../engine/types';
import { hamming } from '../../engine/codes/ladder';

interface Props {
  interaction: LadderInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

export function LadderInput({ interaction: it, value, onChange, disabled }: Props) {
  const slots = it.maxSteps - 1;
  const rungs = value?.type === 'ladder' ? value.rungs : [];
  const at = (i: number) => rungs[i] ?? '';
  const set = (i: number, v: string) => {
    const next = Array.from({ length: slots }, (_, k) =>
      k === i
        ? v
            .toLowerCase()
            .replace(/[^a-z]/g, '')
            .slice(0, it.from.length)
        : at(k),
    );
    onChange(next.some((x) => x) ? { type: 'ladder', rungs: next } : null);
  };
  // the word above each box: the start, or the nearest filled rung above
  const above = (i: number) => {
    for (let k = i - 1; k >= 0; k--) if (at(k)) return at(k);
    return it.from;
  };
  const filled = rungs.filter(Boolean);
  const last = filled[filled.length - 1] ?? it.from;
  const mark = (w: string, prev: string) => {
    if (!w) return null;
    if (w.length !== it.from.length) return { ok: false, text: `needs ${it.from.length} letters` };
    const h = hamming(prev, w);
    return h === 1 ? { ok: true, text: 'one letter changed' } : { ok: false, text: h === 0 ? 'same as the word above' : `${h} letters changed` };
  };
  const end = filled.length && last.length === it.to.length ? hamming(last, it.to) : null;
  return (
    <div className="ladder-in">
      <ol className="ladder-rungs" aria-label={`Ladder from ${it.from.toUpperCase()} to ${it.to.toUpperCase()}`}>
        <li className="ladder-rung is-end">
          <span className="ladder-word">{it.from.toUpperCase()}</span>
          <span className="ladder-note">start</span>
        </li>
        {Array.from({ length: slots }, (_, i) => {
          const m = mark(at(i), above(i));
          return (
            <li key={i} className={`ladder-rung${m ? (m.ok ? ' is-ok' : ' is-off') : ''}`}>
              <input
                type="text"
                className="ladder-box"
                value={at(i)}
                disabled={disabled}
                maxLength={it.from.length}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-label={`Word after step ${i + 1}${m ? `, ${m.text}` : ''}`}
                onChange={(e) => set(i, e.target.value)}
              />
              {m && (
                <span className="ladder-note">
                  <span aria-hidden="true">{m.ok ? '✓ ' : '✗ '}</span>
                  {m.text}
                </span>
              )}
            </li>
          );
        })}
        <li className={`ladder-rung is-end${end === null ? '' : end === 1 ? ' is-ok' : ' is-off'}`}>
          <span className="ladder-word">{it.to.toUpperCase()}</span>
          <span className="ladder-note">{end === null ? 'finish' : end === 1 ? '✓ one letter from your last word' : `✗ ${end} letters from your last word`}</span>
        </li>
      </ol>
      <p className="field-help">Change one letter at a time; every word must be a real word. At most {it.maxSteps} steps — leave spare boxes empty.</p>
    </div>
  );
}
