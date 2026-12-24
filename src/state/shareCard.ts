/**
 * Share cards (Phase 9.5): a result as a few lines of text, and the same
 * thing as a picture. Only outcomes, hints, time and the date are used —
 * never a prompt, an answer, a puzzle's name or anything from a mystery.
 */
import type { PuzzleResult } from './challenges';
import { dayNumber, dayText, periodRange, rangeText } from './dates';
import type { HeistRecord } from './heistPlay';

export type Mark = 'clean' | 'hints' | 'miss' | 'none' | 'door' | 'alarm' | 'key';
export const SYMBOL: Record<Mark, string> = { clean: '🟩', hints: '🟨', miss: '🟥', none: '⬜', door: '🔓', alarm: '🚨', key: '🗝️' };

/** Longest row of marks; a longer session says how many are left out. */
export const MAX_MARKS = 30;

export interface ShareCard {
  title: string;
  date: string;
  marks: Mark[];
  stats: string;
  streak: number | null;
}

export const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
const hints = (n: number) => (n === 0 ? 'no hints' : `${n} hint${n === 1 ? '' : 's'}`);

export function markOf(r: PuzzleResult | null): Mark {
  if (!r || r.outcome === 'skipped') return 'none';
  if (r.outcome !== 'correct') return 'miss';
  return r.hints > 0 ? 'hints' : 'clean';
}

/** A Daily, a session or a challenge. `null` stands for a retired or unplayed puzzle. */
export function resultCard(title: string, day: number, results: readonly (PuzzleResult | null)[], opts: { total?: number; streak?: number | null; timed?: boolean } = {}): ShareCard {
  const solved = results.filter((r) => r?.outcome === 'correct').length;
  const parts = [`${solved}/${opts.total ?? results.length}`];
  if (opts.timed !== false) parts.push(hints(results.reduce((s, r) => s + (r?.hints ?? 0), 0)), clock(results.reduce((s, r) => s + (r?.secs ?? 0), 0)));
  return { title, date: dayText(day), marks: results.map(markOf), stats: parts.join(' · '), streak: opts.streak ?? null };
}

/** One symbol per door, then whether the vault opened. No theme clue, fragment or code. */
export function heistCard(h: HeistRecord, streak: number | null): ShareCard {
  const secs = Math.round(h.results.reduce((s, r) => s + r.timeMs, 0) / 1000);
  return {
    title: h.practice ? 'Practice heist' : 'Vault Heist',
    date: h.practice ? dayText(dayNumber(new Date(h.completedAt ?? h.startedAt))) : rangeText(...periodRange('week', h.id)),
    marks: h.results.map((r) => (r.status === 'revealed' ? 'key' : r.status !== 'solved' ? 'none' : r.alarm ? 'alarm' : 'door')),
    stats: [h.completedAt !== null ? 'Vault opened' : 'Vault sealed', hints(h.results.reduce((s, r) => s + r.hints, 0)), clock(secs)].join(' · '),
    streak,
  };
}

export const dayOfDate = (iso: string) => dayNumber(new Date(`${iso}T12:00:00`));

/** The text version, with an optional line inviting a friend. */
export function cardText(c: ShareCard, link: string | null = null): string {
  const shown = c.marks.slice(0, MAX_MARKS);
  const row = shown.map((m) => SYMBOL[m]).join('') + (c.marks.length > shown.length ? ` +${c.marks.length - shown.length}` : '');
  const lines = [`MINDVAULT · ${c.title} · ${c.date}`, `${row}  ${c.stats}`];
  if (c.streak) lines.push(`🔥 Streak ${c.streak}`);
  if (link) lines.push(`Can you beat it? ${link}`);
  return lines.join('\n');
}

/* ---------------- the picture ---------------- */

export const CARD_SIZE = { w: 1200, h: 630 };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Each mark has its own shape inside the tile, so the picture works without colour. Drawn in a 40 by 40 box. */
const TILE: Record<Mark, { fill: string; line: string; d: string; dashed?: boolean }> = {
  clean: { fill: '#1f8a5b', line: '#eafff5', d: 'M11 21 l6 6 l12 -14' },
  hints: { fill: '#b98516', line: '#fff8e6', d: 'M11 20 l5 5 l9 -11 M29 26 v.1' },
  miss: { fill: '#b23a48', line: '#fff0f2', d: 'M13 13 l14 14 M27 13 l-14 14' },
  none: { fill: 'none', line: '#7d8db3', d: 'M15 20 h10', dashed: true },
  door: { fill: '#1f8a5b', line: '#eafff5', d: 'M12 19 h16 v10 h-16 Z M15 19 v-4 a5 5 0 0 1 9.6 -2' },
  alarm: { fill: '#b23a48', line: '#fff0f2', d: 'M20 10 l11 19 h-22 Z M20 17 v5 M20 25.6 v.1' },
  key: { fill: '#b98516', line: '#fff8e6', d: 'M14.5 15 a4.5 4.5 0 1 0 .1 0 M19 19.5 h11 M26 19.5 v4 M30 19.5 v4' },
};

export function cardSvg(c: ShareCard): string {
  const { w, h } = CARD_SIZE;
  const shown = c.marks.slice(0, MAX_MARKS);
  const perRow = shown.length <= 6 ? 6 : shown.length <= 20 ? 10 : 15;
  const size = perRow === 6 ? 120 : perRow === 10 ? 84 : 58;
  const gap = size / 6;
  const rows = Math.max(1, Math.ceil(shown.length / perRow));
  const top = 330 - (rows * size + (rows - 1) * gap) / 2;
  const tiles = shown
    .map((m, i) => {
      const t = TILE[m];
      const x = 80 + (i % perRow) * (size + gap);
      const y = top + Math.floor(i / perRow) * (size + gap);
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(size / 40).toFixed(3)})"><rect x="1" y="1" width="38" height="38" rx="7" fill="${t.fill}" stroke="${t.line}" stroke-width="1.4"${t.dashed ? ' stroke-dasharray="4 3"' : ''}/><path d="${t.d}" fill="none" stroke="${t.line}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    })
    .join('');
  const more = c.marks.length > shown.length ? ` (${shown.length} of ${c.marks.length} shown)` : '';
  const font = 'font-family="Inter, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="${w}" height="${h}" fill="#0c1222"/><rect x="20" y="20" width="${w - 40}" height="${h - 40}" rx="28" fill="none" stroke="#2b3a5e" stroke-width="2"/>` +
    `<g transform="translate(80 66) scale(2.4)" fill="none" stroke="#4fd1e0" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h18v16H3z"/><circle cx="12" cy="12" r="4"/><path d="M12 12l2.4-2.4M5.5 20v1.6M18.5 20v1.6"/></g>` +
    `<text x="156" y="110" ${font} font-size="42" font-weight="800" letter-spacing="5" fill="#eef3ff">MIND<tspan fill="#f5b041">VAULT</tspan></text>` +
    `<text x="80" y="186" ${font} font-size="40" font-weight="700" fill="#eef3ff">${esc(c.title)}</text>` +
    `<text x="${w - 80}" y="186" ${font} font-size="32" text-anchor="end" fill="#a9b7d9">${esc(c.date)}</text>` +
    tiles +
    `<text x="80" y="530" ${font} font-size="44" font-weight="700" fill="#eef3ff">${esc(c.stats + more)}</text>` +
    (c.streak ? `<text x="${w - 80}" y="530" ${font} font-size="38" font-weight="700" text-anchor="end" fill="#f5b041">Streak ${c.streak}</text>` : '') +
    `</svg>`
  );
}
