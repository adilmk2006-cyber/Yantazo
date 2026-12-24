/**
 * The decoding workbench for `mapping` puzzles with a cipher bench (W7).
 *
 * - Code text with a box under every symbol: typing a letter decodes every
 *   copy of that symbol at once. The boxes are one tab stop (roving focus):
 *   ←/→ move, Home/End jump, Backspace clears (or steps back when empty).
 *   Each box is a real text input, so phones show their own keyboard.
 * - Vigenère puzzles instead have a key row; the message is decoded live.
 * - A frequency chart of the code symbols, and a shift dial for Caesar codes.
 * - A plaintext box: typing the message is an answer in its own right.
 * A letter used for two different symbols is flagged with "!" and in words.
 */
import { useId, useMemo, useRef, useState } from 'react';
import type { CipherVisual, MappingInteraction, PlayerResponse } from '../../engine/types';
import { symbolName } from '../../engine/codes/describe';
import { CipherView, GlyphIcon } from '../render/CipherView';
import { hit, useShortcutScope } from '../shortcuts';

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

interface Props {
  interaction: MappingInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

export function CipherBench({ interaction: it, value, onChange, disabled }: Props) {
  const bench = it.bench!;
  const given = useMemo(() => it.given ?? {}, [it.given]);
  const map: Record<string, string | null> = value?.type === 'mapping' ? value.map : {};
  const text = value?.type === 'mapping' ? (value.text ?? '') : '';
  const emit = (nextMap: Record<string, string | null>, nextText: string) => onChange({ type: 'mapping', map: nextMap, text: nextText || undefined });
  const valueOf = (s: string): string | null => given[s] ?? map[s] ?? null;
  const textId = useId();

  return (
    <div className="cipher-bench">
      {bench.keyed ? (
        <KeyRow it={it} map={map} onSet={(p, v) => emit({ ...map, [p]: v }, text)} disabled={disabled} />
      ) : (
        <LetterRows it={it} valueOf={valueOf} onSet={(s, v) => !(s in given) && emit({ ...map, [s]: v }, text)} disabled={disabled} />
      )}
      <div className="cb-tools">
        {!bench.keyed && <FreqChart words={bench.words} glyphs={!!bench.glyphs} />}
        {bench.dial && <ShiftDial start={bench.dial.start} disabled={disabled} />}
      </div>
      {it.acceptsText && (
        <div className="cb-plain">
          <label htmlFor={textId}>{bench.keyed ? 'Type the decoded message (or find the whole key above)' : 'Or type the whole message'}</label>
          <input
            id={textId}
            type="text"
            className="text-input"
            value={text}
            placeholder={it.acceptsText.placeholder}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            onChange={(e) => emit(map, e.target.value)}
          />
        </div>
      )}
    </div>
  );
}

/** Letter and glyph codes: the code text with an entry box under every symbol. */
function LetterRows({ it, valueOf, onSet, disabled }: { it: MappingInteraction; valueOf(s: string): string | null; onSet(s: string, v: string | null): void; disabled: boolean }) {
  useShortcutScope(...(disabled ? [] : (['cipher'] as const)));
  const bench = it.bench!;
  const given = it.given ?? {};
  const cells = useMemo(() => bench.words.flatMap((w, wi) => w.map((s, ci) => ({ s, wi, ci }))), [bench.words]);
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focus = (i: number) => {
    const k = Math.max(0, Math.min(cells.length - 1, i));
    setActive(k);
    refs.current[k]?.focus();
  };
  // a plain letter decoded from two different symbols cannot be right
  const owners = new Map<string, Set<string>>();
  for (const s of it.from) {
    const v = valueOf(s);
    if (v) owners.set(v, new Set([...(owners.get(v) ?? []), s]));
  }
  const clash = (s: string) => {
    const v = valueOf(s);
    return it.distinct && !!v && (owners.get(v)?.size ?? 0) > 1;
  };
  const name = (s: string) => symbolName(s, bench.glyphs);
  const noun = bench.glyphs ? 'symbol' : 'letter';
  const nextOpen = (from: number) => {
    for (let i = from + 1; i < cells.length; i++) if (!(cells[i].s in given) && !valueOf(cells[i].s)) return i;
    for (let i = from + 1; i < cells.length; i++) if (!(cells[i].s in given)) return i;
    return from;
  };

  return (
    <div className="cb-text" role="group" aria-label={`Code text: type what each code ${noun} stands for; every copy of it fills in`}>
      {bench.words.map((w, wi) => (
        <span className="cb-word" key={wi}>
          {w.map((s, ci) => {
            const idx = cells.findIndex((c) => c.wi === wi && c.ci === ci);
            const isGiven = s in given;
            const v = valueOf(s);
            const bad = clash(s);
            return (
              <span key={ci} className={`cb-cell${isGiven ? ' is-given' : ''}${bad ? ' is-clash' : ''}`}>
                <span className="cb-sym" aria-hidden>
                  {bench.glyphs ? <GlyphIcon id={s} size={24} /> : s}
                </span>
                <input
                  ref={(el) => {
                    refs.current[idx] = el;
                  }}
                  className="cb-in"
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={2}
                  value={v ?? ''}
                  readOnly={isGiven}
                  disabled={disabled}
                  tabIndex={idx === active ? 0 : -1}
                  aria-label={`Word ${wi + 1}, ${ordinal(ci + 1)} ${noun}: code ${name(s)}${isGiven ? ', given' : ''}${bad ? `, ${v} is also used for another code ${noun}` : ''}`}
                  onFocus={() => setActive(idx)}
                  onChange={(e) => {
                    if (isGiven) return;
                    const ch = e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z]/g, '')
                      .slice(-1);
                    onSet(s, ch || null);
                    if (ch) focus(nextOpen(idx));
                  }}
                  onKeyDown={(e) => {
                    if (hit(e, 'cipher.next')) {
                      e.preventDefault();
                      focus(idx + 1);
                    } else if (hit(e, 'cipher.previous')) {
                      e.preventDefault();
                      focus(idx - 1);
                    } else if (hit(e, 'cipher.first')) {
                      e.preventDefault();
                      focus(0);
                    } else if (hit(e, 'cipher.last')) {
                      e.preventDefault();
                      focus(cells.length - 1);
                    } else if ((hit(e, 'cipher.back') || hit(e, 'cipher.delete')) && (isGiven || !v)) {
                      e.preventDefault();
                      if (hit(e, 'cipher.back')) focus(idx - 1);
                    } else if (e.key.length === 1 && /[a-z]/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !isGiven) {
                      // replace rather than append, wherever the caret is
                      e.preventDefault();
                      onSet(s, e.key.toUpperCase());
                      focus(nextOpen(idx));
                    }
                  }}
                />
                {bad && (
                  <span className="cb-flag" aria-hidden>
                    !
                  </span>
                )}
              </span>
            );
          })}
        </span>
      ))}
    </div>
  );
}

/** Vigenère: one box per key letter; the message below decodes live. */
function KeyRow({ it, map, onSet, disabled }: { it: MappingInteraction; map: Record<string, string | null>; onSet(p: string, v: string | null): void; disabled: boolean }) {
  const bench = it.bench!;
  const len = it.from.length;
  const key = it.from.map((p) => map[p] ?? null);
  let pos = 0;
  const live: CipherVisual = {
    kind: 'cipher',
    words: bench.words.map((w) =>
      w.map((s) => {
        const k = key[pos++ % len];
        return { sym: s, key: k ?? '?', out: k ? ALPHA[(ALPHA.indexOf(s) - ALPHA.indexOf(k) + 26) % 26] : null };
      }),
    ),
  };
  const decoded = live.words.map((w) => w.map((c) => c.out ?? '?').join('')).join(' ');
  return (
    <div className="cb-keyed">
      <div className="cb-keyrow" role="group" aria-label={`The key: ${len} letters`}>
        <span className="cb-keyrow-label" aria-hidden>
          Key
        </span>
        {it.from.map((p, i) => (
          <input
            key={p}
            className="cb-in cb-keyin"
            type="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={2}
            value={map[p] ?? ''}
            disabled={disabled}
            aria-label={`Key letter ${i + 1}`}
            onChange={(e) =>
              onSet(
                p,
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z]/g, '')
                  .slice(-1) || null,
              )
            }
          />
        ))}
      </div>
      <CipherView v={live} label={`Code text with the key so far: ${decoded}`} />
      <p className="sr-only" aria-live="polite">
        {key.some(Boolean) ? `Decoded so far: ${decoded}` : ''}
      </p>
    </div>
  );
}

/** How often each code symbol appears, commonest first. */
function FreqChart({ words, glyphs }: { words: string[][]; glyphs: boolean }) {
  const counts = new Map<string, number>();
  for (const w of words) for (const s of w) counts.set(s, (counts.get(s) ?? 0) + 1);
  const rows = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = rows[0]?.[1] ?? 1;
  return (
    <figure className="cb-freq">
      <figcaption>How often each code {glyphs ? 'symbol' : 'letter'} appears</figcaption>
      <ol className="cb-bars">
        {rows.map(([s, n]) => (
          <li key={s} aria-label={`${symbolName(s, glyphs)}: ${n}`}>
            <span className="cb-count" aria-hidden>
              {n}
            </span>
            <span className="cb-bar" style={{ height: `${Math.round((n / max) * 100)}%` }} aria-hidden />
            <span className="cb-bar-sym" aria-hidden>
              {glyphs ? <GlyphIcon id={s} size={16} /> : s}
            </span>
          </li>
        ))}
      </ol>
      <p className="cb-note">In English the commonest letters are E, T, A, O, I, N, S, H and R.</p>
    </figure>
  );
}

/** A Caesar wheel: plain letters outside, code letters inside, turned by the shift. */
function ShiftDial({ start, disabled }: { start: number; disabled: boolean }) {
  useShortcutScope(...(disabled ? [] : (['cipher-wheel'] as const)));
  const [shift, setShift] = useState(((start % 26) + 26) % 26);
  const capId = useId();
  const turn = (d: number) => setShift((s) => (s + d + 26) % 26);
  const step = 360 / 26;
  const at = (i: number, r: number) => {
    const a = ((i * step - 90) * Math.PI) / 180;
    return { x: 120 + r * Math.cos(a), y: 120 + r * Math.sin(a), rot: i * step };
  };
  const code = (i: number) => ALPHA[(i + shift) % 26];
  return (
    <figure className="cb-dial">
      <figcaption id={capId}>Shift dial: find a code letter on the inner ring and read its plain letter outside</figcaption>
      <svg
        viewBox="0 0 240 240"
        className="cb-wheel"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-labelledby={capId}
        aria-valuemin={0}
        aria-valuemax={25}
        aria-valuenow={shift}
        aria-valuetext={`Shift ${shift}: code ${code(0)} is plain A, code ${code(1)} is plain B, code ${code(2)} is plain C`}
        onKeyDown={(e) => {
          if (disabled) return;
          if (hit(e, 'cipher-wheel.forward')) {
            e.preventDefault();
            turn(1);
          } else if (hit(e, 'cipher-wheel.back')) {
            e.preventDefault();
            turn(-1);
          } else if (hit(e, 'cipher-wheel.reset')) {
            e.preventDefault();
            setShift(0);
          }
        }}
      >
        <circle cx={120} cy={120} r={112} className="cb-ring-outer" />
        <circle cx={120} cy={120} r={84} className="cb-ring-inner" />
        {[...ALPHA].map((c, i) => {
          const p = at(i, 98);
          return (
            <text key={`o${c}`} x={p.x} y={p.y} transform={`rotate(${p.rot} ${p.x} ${p.y})`} className="cb-plainl">
              {c}
            </text>
          );
        })}
        {[...ALPHA].map((_, i) => {
          const p = at(i, 70);
          return (
            <text key={`i${i}`} x={p.x} y={p.y} transform={`rotate(${p.rot} ${p.x} ${p.y})`} className="cb-codel">
              {code(i)}
            </text>
          );
        })}
        <path d="M114 0 H126 L120 8 Z" className="cb-pointer" />
      </svg>
      <div className="cb-dial-controls">
        <button type="button" className="btn btn-ghost" onClick={() => turn(-1)} disabled={disabled} aria-label="Turn the dial back one place">
          ◀
        </button>
        <output aria-live="polite">Shift {shift}</output>
        <button type="button" className="btn btn-ghost" onClick={() => turn(1)} disabled={disabled} aria-label="Turn the dial on one place">
          ▶
        </button>
      </div>
      <div className="cb-strip" aria-hidden>
        {[0, 13].flatMap((from) => [
          <div key={`c${from}`}>
            <span className="cb-strip-label">Code</span>
            {[...ALPHA.slice(from, from + 13)].map((_, i) => (
              <span key={i}>{code(from + i)}</span>
            ))}
          </div>,
          <div key={`p${from}`}>
            <span className="cb-strip-label">Plain</span>
            {[...ALPHA.slice(from, from + 13)].map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>,
        ])}
      </div>
    </figure>
  );
}
