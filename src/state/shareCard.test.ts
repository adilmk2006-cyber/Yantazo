/**
 * Share cards (Phase 9.5): the exact text for a Daily, a session, a heist and
 * a challenge, every symbol, long sessions, nothing that gives a puzzle away,
 * and a picture that says the same with shapes as well as colours.
 */
import { describe, expect, it } from 'vitest';
import { heistPlan } from './heist';
import type { HeistRecord } from './heistPlay';
import { startHeist } from './heistPlay';
import type { PuzzleResult } from './challenges';
import type { Mark } from './shareCard';
import { MAX_MARKS, SYMBOL, cardSvg, cardText, clock, dayOfDate, heistCard, markOf, resultCard } from './shareCard';

const r = (outcome: PuzzleResult['outcome'], hints = 0, secs = 60): PuzzleResult => ({ outcome, hints, secs });

describe('text', () => {
  it('matches the agreed Daily layout exactly', () => {
    const c = resultCard('Daily', dayOfDate('2027-01-14'), [r('correct', 0, 72), r('correct', 0, 60), r('correct', 1, 90), r('incorrect', 0, 80), r('correct', 0, 70)], { streak: 9 });
    expect(cardText(c)).toBe('MINDVAULT · Daily · 14 Jan 2027\n🟩🟩🟨🟥🟩  4/5 · 1 hint · 6:12\n🔥 Streak 9');
  });
  it('has one symbol per outcome', () => {
    expect([r('correct'), r('correct', 2), r('incorrect'), r('revealed'), r('skipped'), null].map(markOf)).toEqual(['clean', 'hints', 'miss', 'miss', 'none', 'none']);
    expect(cardText(resultCard('Endless', dayOfDate('2027-02-01'), [r('correct', 1), r('revealed', 2), r('skipped', 0, 0)]))).toBe('MINDVAULT · Endless · 1 Feb 2027\n🟨🟥⬜  1/3 · 3 hints · 2:00');
  });
  it('leaves out hints and time that were not kept, a zero streak, and a retired puzzle', () => {
    const c = resultCard('Daily', dayOfDate('2027-01-14'), [r('correct'), r('correct'), null, r('correct'), r('correct')], { total: 4, streak: 0, timed: false });
    expect(cardText(c)).toBe('MINDVAULT · Daily · 14 Jan 2027\n🟩🟩⬜🟩🟩  4/4');
  });
  it('adds the challenge link as its own line', () => {
    expect(cardText(resultCard('Endless', 0, [r('correct')]), 'https://x.example/#/challenge/abc').split('\n')).toEqual([
      'MINDVAULT · Endless · 1 Jan 2000',
      '🟩  1/1 · no hints · 1:00',
      'Can you beat it? https://x.example/#/challenge/abc',
    ]);
  });
  it('shortens a long session and says so', () => {
    const c = resultCard(
      'Endless',
      0,
      Array.from({ length: 45 }, () => r('correct', 0, 10)),
    );
    expect(cardText(c).split('\n')[1]).toBe(`${'🟩'.repeat(MAX_MARKS)} +15  45/45 · no hints · 7:30`);
    expect(cardSvg(c)).toContain('(30 of 45 shown)');
    expect(clock(0)).toBe('0:00');
    expect(clock(3725)).toBe('62:05');
  });
});

describe('heists', () => {
  const heist = (over: Partial<HeistRecord> = {}): HeistRecord => {
    const h = startHeist(heistPlan('2027-W01'), Date.UTC(2027, 0, 5));
    const results = h.results.map((x, i) => ({ ...x, status: i === 2 ? ('revealed' as const) : ('solved' as const), alarm: i === 1 || i === 2, hints: i === 0 ? 1 : 0, timeMs: 60_000 }));
    return { ...h, results, completedAt: Date.UTC(2027, 0, 6), ...over };
  };
  it('one symbol per door, then whether the vault opened', () => {
    const h = heist();
    const text = cardText(heistCard(h, 3));
    const doors = '🔓🚨🗝️' + '🔓'.repeat(h.stages.length - 3);
    expect(text).toBe(`MINDVAULT · Vault Heist · 4–10 Jan 2027\n${doors}  Vault opened · 1 hint · ${h.stages.length}:00\n🔥 Streak 3`);
    expect(cardText(heistCard(heist({ completedAt: null, sealed: true }), null))).toContain('Vault sealed');
    expect(cardText(heistCard(heist({ practice: true }), null))).toMatch(/^MINDVAULT · Practice heist · 6 Jan 2027/);
  });
  it('gives away nothing: no theme, door, fragment or final answer', () => {
    for (const id of ['2027-W01', '2027-W05', '2027-W09', '2027-W14', '2027-W20', '2027-W31']) {
      const h = startHeist(heistPlan(id), 1);
      const card = heistCard({ ...h, completedAt: 2, results: h.results.map((x) => ({ ...x, status: 'solved' as const })) }, 1);
      const out = `${cardText(card)}\n${cardSvg(card).replace(/<[^>]*>/g, ' ')}`;
      const secrets = [h.theme, ...h.stages.map((s) => s.door), ...h.fragments].filter((t) => t.length > 3);
      for (const s of secrets) expect(out.includes(s), `${id}: ${s}`).toBe(false);
      expect(JSON.stringify(card)).not.toMatch(/meta|fragment|seed|generator/);
    }
  });
});

describe('the picture', () => {
  const marks: Mark[] = ['clean', 'hints', 'miss', 'none', 'door', 'alarm', 'key'];
  it('draws every mark with a different shape, not only a different colour', () => {
    const paths = marks.map((m) => cardSvg({ title: 'T', date: 'D', marks: [m], stats: 'S', streak: null }).match(/<path d="([^"]+)" fill="none" stroke="#[0-9a-f]+" stroke-width="3"/)![1]);
    expect(new Set(paths).size).toBe(marks.length);
    expect(new Set(marks.map((m) => SYMBOL[m])).size).toBe(marks.length);
  });
  it('carries the same title, date, stats and streak as the text, escaped', () => {
    const svg = cardSvg({ title: 'A <b> & "c"', date: '14 Jan 2027', marks, stats: '4/5 · 1 hint', streak: 9 });
    expect(svg).toContain('A &lt;b&gt; &amp; &quot;c&quot;');
    for (const t of ['14 Jan 2027', '4/5 · 1 hint', 'Streak 9']) expect(svg).toContain(t);
    expect(svg.match(/<g transform="translate\([\d. ]+\) scale\([\d.]+\)"><rect/g)).toHaveLength(marks.length);
  });
  it('keeps every tile inside the card and above the stats, for any number of marks', () => {
    for (let n = 1; n <= MAX_MARKS + 5; n++) {
      const svg = cardSvg({ title: 'T', date: 'D', marks: Array<Mark>(n).fill('clean'), stats: 'S', streak: null });
      const tiles = [...svg.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)"><rect/g)].map((m) => m.slice(1).map(Number));
      expect(tiles).toHaveLength(Math.min(n, MAX_MARKS));
      for (const [x, y, k] of tiles) {
        expect(x + 40 * k).toBeLessThanOrEqual(1120);
        expect(y).toBeGreaterThanOrEqual(200);
        expect(y + 40 * k).toBeLessThanOrEqual(480);
      }
    }
  });
  it('uses no outside image, font or link', () => {
    const svg = cardSvg({ title: 'T', date: 'D', marks, stats: 'S', streak: 1 });
    expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:|href|@import|url\((?!#)|foreignObject|<script/);
  });
});
