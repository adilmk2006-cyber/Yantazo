/** Screen-reader text for cipher pictures: each code word and what it decodes to. */
import type { CipherVisual } from '../types';
import { GLYPH_BY_ID } from './glyphs';

export function symbolName(sym: string, glyphs: boolean | undefined): string {
  return glyphs ? (GLYPH_BY_ID.get(sym)?.name ?? sym) : sym;
}

export function describeCipher(v: CipherVisual): string {
  const words = v.words.map((w) => {
    const code = v.glyphs ? `(${w.map((c) => symbolName(c.sym, true)).join(', ')})` : w.map((c) => c.sym).join('');
    const key = w.some((c) => c.key) ? ` with key letters ${w.map((c) => c.key ?? '?').join('')}` : '';
    const out = w.map((c) => c.out ?? '?').join('');
    const wrong = [...new Set(w.filter((c) => c.wrong).map((c) => symbolName(c.sym, v.glyphs)))];
    return `${code}${key} = ${out}${wrong.length ? ` (wrong: ${wrong.join(', ')})` : ''}`;
  });
  return `Coded message, ${v.words.length} word${v.words.length === 1 ? '' : 's'}: ${words.join('; ')}.`;
}
