/**
 * Guesses at a hidden code (10.4): one line per guess, with its marks as
 * filled pegs (exact) and hollow rings (misplaced) and the same in words.
 * Symbols differ by outline, never by colour alone. Laid out as text, so it
 * grows with the text size.
 */
import type { CodeBoardVisual } from '../../engine/types';
import { CODE_SYMBOLS } from '../../engine/content/codeSymbols';
import { describeCodeBoard, markText } from '../../engine/games/describe';

export function CodeSymbol({ name }: { name: string }) {
  return (
    <svg className="cb-symbol" viewBox="0 0 24 24" aria-hidden focusable="false">
      <path d={CODE_SYMBOLS[name]} />
    </svg>
  );
}

/** Filled pegs, then rings, then a small dot for each place that earned nothing. */
export function CodePegs({ mark, places }: { mark: { exact: number; near: number }; places: number }) {
  return (
    <span className="cb-pegs" aria-hidden>
      {Array.from({ length: places }, (_, i) => (
        <span key={i} className={i < mark.exact ? 'is-exact' : i < mark.exact + mark.near ? 'is-near' : 'is-none'} />
      ))}
    </span>
  );
}

export function CodeRow({ symbols, code, mark, left, n }: { symbols: readonly string[]; code: readonly number[]; mark?: { exact: number; near: number }; left?: number; n?: number }) {
  return (
    <>
      {n !== undefined && <span className="cb-n">{n}</span>}
      <span className="cb-code">
        {code.map((s, i) => (
          <CodeSymbol key={i} name={symbols[s]} />
        ))}
      </span>
      {mark && (
        <span className="cb-mark">
          <CodePegs mark={mark} places={code.length} />
          <span className="cb-words">{markText(mark)}</span>
        </span>
      )}
      {left !== undefined && <span className="cb-left">{left === 1 ? '1 code fits' : `${left} codes fit`}</span>}
    </>
  );
}

export function CodeBoardView({ v, label }: { v: CodeBoardVisual; label?: string }) {
  const single = v.rows.length === 1 && !v.rows[0].mark;
  return (
    <div className={`viz-codeboard${single ? ' is-single' : ''}`} role="img" aria-label={label ?? describeCodeBoard(v)}>
      <div aria-hidden>
        {v.legend && (
          <ul className="cb-legend">
            {v.symbols.map((s) => (
              <li key={s}>
                <CodeSymbol name={s} /> {s}
              </li>
            ))}
          </ul>
        )}
        {v.rows.map((r, i) => (
          <div key={i} className="cb-row">
            <CodeRow symbols={v.symbols} code={r.code} mark={r.mark} left={r.left} n={single ? undefined : i + 1} />
          </div>
        ))}
      </div>
    </div>
  );
}
