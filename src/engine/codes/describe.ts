/** Screen-reader text for cipher pictures: each code word and what it decodes to. */
import type { CipherVisual, SumVisual } from '../types';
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

/**
 * "SEND plus MORE equals MONEY, written in columns." With digits:
 * "SEND (9567) plus MORE (1085) equals MONEY (10652)", unknown digits as "?".
 */
export function describeSum(v: SumVisual): string {
  const op = v.op === '+' ? 'plus' : v.op === '−' ? 'minus' : 'times';
  const word = (w: string) => (v.digits ? `${w} (${[...w].map((L) => v.digits![L] ?? '?').join('')})` : w);
  // given letters only mean something once digits are shown (the rules state them otherwise)
  const extra = [v.digits && v.given?.length ? `Given: ${v.given.join(', ')}.` : '', v.wrong?.length ? `Wrong: ${v.wrong.join(', ')}.` : ''].filter(Boolean).join(' ');
  return `${v.operands.map(word).join(` ${op} `)} equals ${word(v.result)}, written in columns.${extra ? ` ${extra}` : ''}`;
}
