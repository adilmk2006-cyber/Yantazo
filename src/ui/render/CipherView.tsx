/** Cipher pictures: code symbols (letters or glyphs) with what they decode to underneath. */
import type { CipherVisual } from '../../engine/types';
import { GLYPH_BY_ID } from '../../engine/codes/glyphs';
import { describeCipher } from '../../engine/codes/describe';

/** One glyph of the cipher alphabet, drawn in the current text colour. */
export function GlyphIcon({ id, size = 22 }: { id: string; size?: number }) {
  const g = GLYPH_BY_ID.get(id);
  if (!g) return <span>?</span>;
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className="glyph-icon" aria-hidden focusable="false">
      {g.d && <path d={g.d} />}
      {g.dots?.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.7} />)}
    </svg>
  );
}

export function CipherView({ v, label }: { v: CipherVisual; label?: string }) {
  return (
    <div className="viz-cipher" role="img" aria-label={label ?? describeCipher(v)}>
      {v.words.map((w, i) => (
        <span className="cv-word" key={i}>
          {w.map((c, j) => (
            <span key={j} className={`cv-cell${c.wrong ? ' is-wrong' : ''}${c.given ? ' is-given' : ''}`}>
              <span className="cv-sym">{v.glyphs ? <GlyphIcon id={c.sym} /> : c.sym}</span>
              {c.key !== undefined && <span className="cv-key">{c.key}</span>}
              <span className="cv-out">
                {c.out ?? ''}
                {c.wrong && <span className="cv-x">✗</span>}
              </span>
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}
