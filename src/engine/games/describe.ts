/** Screen-reader descriptions of the Games room pictures. */
import type { HeapsVisual } from '../types';
import { LETTERS, SKINS } from './nim';

export function describeHeaps(v: HeapsVisual): string {
  const s = SKINS.find((x) => x.key === v.skin)!;
  const n = (k: number) => `${k} ${k === 1 ? s.item : s.items}`;
  const parts = v.heaps.map((h, i) => {
    const gone = v.taken?.[i] ? ` (${v.taken[i]} just taken)` : '';
    return v.heaps.length === 1 ? `${n(h)}${gone}` : `${s.heap} ${LETTERS[i]}: ${n(h)}${gone}`;
  });
  return v.heaps.length === 1 ? `One ${s.heap} of ${parts[0]}.` : `${v.heaps.length} ${s.heap}s — ${parts.join('; ')}.`;
}
