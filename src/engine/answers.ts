/**
 * Response checking. Structured answers are compared exactly; free text is
 * normalised and compared against explicit accepted answers and alternatives
 * with a small typo tolerance. Anything the system cannot judge reliably is
 * handed back to the player for self-comparison instead of being guessed.
 */
import { judgeMoves } from './curios/river';
import { playMines, safePresses } from './grids/mines';
import { playLights } from './curios/lights';
import { judgeTurns } from './grids/pipes';
import { judgeLinks } from './grids/links';
import { judgeLoop, shapeOf } from './grids/slither';
import { judgeGuesses } from './games/cracker';
import { judgePlay, losingFirstMove } from './games/play';
import { judgeLadder } from './codes/ladder';
import { judge } from './curios/make24';
import { plural } from './util';
import type { CheckResult, PlayerResponse, Puzzle } from './types';

const STOP_WORDS = new Set(['a', 'an', 'the', 'it', 'its', 'is', 'my', 'your', 'answer', 'i', 'am', 'was', 'of', 'some']);

export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '') // it's → its, Ola's → olas (no stray single letters)
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w))
    .map(stem)
    .join(' ')
    .trim();
}

/** Very small plural stemmer so "keys"/"key" and "boxes"/"box" compare equal. */
function stem(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('es') && /(s|x|z|ch|sh)$/.test(w.slice(0, -2))) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** The numbers and single-letter words in a normalised answer, in order. */
const exactTokens = (s: string) =>
  s
    .split(' ')
    .flatMap((w) => [...(w.match(/\d+/g) ?? []), ...(w.length === 1 && /[a-z]/.test(w) ? [w] : [])])
    .join(',');
const sameTokens = (a: string, b: string) => exactTokens(a) === exactTokens(b);

/** True when `input` matches one of `accepted` after normalisation (tolerating one typo in longer words, never in numbers or single letters). */
export function textMatches(input: string, accepted: readonly string[]): boolean {
  const n = normaliseText(input);
  if (!n) return false;
  for (const a of accepted) {
    const m = normaliseText(a);
    if (!m) continue;
    if (n === m) return true;
    // Typo tolerance is for misspelt words only: numbers and single letters must match exactly
    // (otherwise “30 december” would pass for “31 december”, or “letter s” for “letter e”).
    if (sameTokens(n, m)) {
      if (m.length >= 5 && levenshtein(n, m) <= 1) return true;
      if (m.length >= 9 && levenshtein(n, m) <= 2) return true;
    }
    // Accept the answer embedded in a short phrase ("it's a clock!" → clock), but not a negated one,
    // nor one that adds a number or letter of its own ("all 10" is not "all").
    const words = n.split(' ');
    const negated = words.some((w) => ['not', 'no', 'never', 'isnt', 'aint', 'nor'].includes(w));
    if (!negated && words.length <= 4 && ` ${n} `.includes(` ${m} `) && sameTokens(n, m)) return true;
  }
  return false;
}

export function checkResponse(p: Puzzle, r: PlayerResponse): CheckResult {
  const a = p.answer;
  switch (r.type) {
    case 'choice': {
      if (a.type === 'choice') return result(r.id === a.correct);
      if ((a.type === 'text' || a.type === 'number') && a.fallbackCorrect) return result(r.id === a.fallbackCorrect);
      return result(false);
    }
    case 'multi': {
      if (a.type !== 'multi') return result(false);
      const want = new Set(a.correct);
      const got = new Set(r.ids);
      const hits = [...got].filter((x) => want.has(x)).length;
      const exact = hits === want.size && got.size === want.size;
      return { correct: exact, score: exact ? 1 : Math.max(0, hits - (got.size - hits)) / Math.max(1, want.size) };
    }
    case 'text': {
      if (a.type !== 'text') return result(false);
      return result(textMatches(r.text, [a.canonical, ...a.accepted, ...(a.alternatives ?? [])]));
    }
    case 'number': {
      if (a.type !== 'number') return result(false);
      return result(Math.abs(r.value - a.value) < 1e-9);
    }
    case 'order': {
      if (a.type !== 'order') return result(false);
      const right = a.solution.filter((item, slot) => r.slots[slot] === item).length;
      return { correct: right === a.solution.length, score: right / a.solution.length, detail: `${right} of ${a.solution.length} positions correct` };
    }
    case 'assign': {
      if (a.type !== 'assign') return result(false);
      let right = 0;
      let total = 0;
      a.solution.forEach((row, i) =>
        row.forEach((v, j) => {
          total++;
          if (r.table[i]?.[j] === v) right++;
        }),
      );
      return { correct: right === total, score: right / total, detail: `${right} of ${total} entries correct` };
    }
    case 'cell':
      return result(a.type === 'cell' && a.index === r.index);
    case 'sequence': {
      if (a.type !== 'sequence') return result(false);
      const right = a.items.filter((x, i) => r.items[i] === x).length;
      const exact = right === a.items.length && r.items.length === a.items.length;
      return { correct: exact, score: right / a.items.length, detail: `${right} of ${a.items.length} symbols in the right place` };
    }
    case 'glyphs': {
      if (a.type !== 'glyphs') return result(false);
      const want = new Set(a.indices);
      const hits = r.indices.filter((i) => want.has(i)).length;
      const exact = hits === want.size && r.indices.length === want.size;
      return { correct: exact, score: hits / want.size, detail: `${hits} of ${want.size} found` };
    }
    case 'self': {
      const score = r.verdict === 'match' ? 1 : r.verdict === 'partial' ? 0.5 : 0;
      return { correct: r.verdict === 'match', score, selfAssessed: true };
    }
    case 'grid-shade': {
      if (a.type !== 'grid-shade') return result(false);
      const it = p.interaction;
      if (it.type === 'grid-shade' && it.people) {
        // a suspect grid: credit counts the people the player had to mark, not those known from the start
        const open = a.solution.map((_, i) => i).filter((i) => it.fixed?.[i] == null);
        const marked = open.filter((i) => (r.cells[i] === 'on') === a.solution[i]).length;
        const all = a.solution.every((on, i) => (r.cells[i] === 'on') === on);
        return { correct: all, score: open.length ? marked / open.length : 1, detail: `${marked} of ${open.length} people right` };
      }
      const right = a.solution.filter((on, i) => (r.cells[i] === 'on') === on).length;
      const all = right === a.solution.length;
      // on a board with its own rules most cells are right by accident, so only the whole answer counts
      return { correct: all, score: it.type === 'grid-shade' && it.board ? Number(all) : right / a.solution.length, detail: `${right} of ${a.solution.length} cells right` };
    }
    case 'grid-entry': {
      if (a.type !== 'grid-entry' || p.interaction.type !== 'grid-entry') return result(false);
      const it = p.interaction;
      const open = a.solution.map((_, i) => i).filter((i) => it.givens[i] === null);
      const right = open.filter((i) => r.cells[i] === a.solution[i]).length;
      return { correct: right === open.length, score: open.length ? right / open.length : 1, detail: `${right} of ${open.length} cells correct` };
    }
    case 'moves': {
      const it = p.interaction;
      if (a.type !== 'moves' || it.type !== 'moves') return result(false);
      const j = judgeMoves(it.spec, r.moves, it.limit);
      return { correct: j.ok, score: j.ok ? 1 : 0, detail: j.ok ? 'everyone across' : `not yet: ${j.reason}` };
    }
    case 'game-play': {
      const it = p.interaction;
      if (a.type !== 'game-play' || it.type !== 'game-play') return result(false);
      const j = judgePlay(it.spec, r.moves, it.limit);
      const score = j.yours ? j.good / j.yours : 0;
      return { correct: j.ok, score, detail: `${j.ok ? 'you won' : `not won: ${j.reason}`} — ${j.good} of ${j.yours} moves left the computer a losing position` };
    }
    case 'code-guess': {
      const it = p.interaction;
      if (a.type !== 'code-guess' || it.type !== 'code-guess') return result(false);
      const j = judgeGuesses({ symbols: it.symbols.length, length: it.length, repeats: it.repeats }, it.limit, a.code, r.guesses);
      return { correct: j.ok, score: j.ok ? 1 : 0, detail: j.ok ? `cracked in ${plural(j.steps.length, 'guess', 'guesses')}` : `not cracked: ${j.reason}` };
    }
    case 'mines': {
      const it = p.interaction;
      if (a.type !== 'mines' || it.type !== 'mines') return result(false);
      const g = playMines(it, a.mines, r.moves);
      const ok = g.won && g.legal;
      const safe = it.rows * it.cols - a.mines.length - it.open.length;
      const opened = g.shown.filter(Boolean).length - it.open.length;
      return { correct: ok, score: ok ? 1 : 0, detail: ok ? 'every safe cell opened' : `${g.boom !== null ? 'opened a mine' : 'not finished'}: ${opened} of ${safe} safe cells` };
    }
    case 'grid-press': {
      const it = p.interaction;
      if (a.type !== 'grid-press' || it.type !== 'grid-press') return result(false);
      const g = playLights(it, it.lights, r.presses);
      return { correct: g.solved, score: g.solved ? 1 : 0, detail: g.solved ? `Solved in ${plural(r.presses.length, 'press', 'presses')} (fewest: ${a.fewest})` : `${plural(g.on, 'light')} still on` };
    }
    case 'grid-rotate': {
      const it = p.interaction;
      if (a.type !== 'grid-rotate' || it.type !== 'grid-rotate') return result(false);
      const g = judgeTurns(it, r.rotations);
      const n = g.joined.filter(Boolean).length;
      return { correct: g.done, score: g.done ? 1 : 0, detail: g.done ? 'every tile joined, no leaks' : `${n} of ${g.tiles} tiles joined, ${plural(g.leaks.length, 'open end')}` };
    }
    case 'grid-edges': {
      const it = p.interaction;
      if (a.type !== 'grid-edges' || it.type !== 'grid-edges') return result(false);
      const g = judgeLoop(it, r.edges);
      const n = it.clues.filter((k) => k !== null).length;
      return { correct: g.done, score: g.done ? 1 : 0, detail: g.done ? 'one loop, every number right' : `${n - g.wrong.length} of ${n} numbers have their lines` };
    }
    case 'island-links': {
      const it = p.interaction;
      if (a.type !== 'island-links' || it.type !== 'island-links') return result(false);
      const j = judgeLinks(it, r.links);
      return { correct: j.done, score: j.done ? 1 : 0, detail: `${j.right} of ${it.islands.length} numbers right${j.groups > 1 ? `, in ${j.groups} groups` : ''}` };
    }
    case 'ladder': {
      const it = p.interaction;
      if (a.type !== 'ladder' || it.type !== 'ladder') return result(false);
      const j = judgeLadder(it.from, it.to, r.rungs, it.maxSteps);
      return { correct: j.ok, score: j.ok ? 1 : 0, detail: j.ok ? 'a valid ladder' : `not yet: ${j.reason}` };
    }
    case 'expression': {
      const it = p.interaction;
      if (a.type !== 'expression' || it.type !== 'expression') return result(false);
      const j = judge(r.text, it.numbers, it.target, it.operators);
      return { correct: j.ok, score: j.ok ? 1 : 0, detail: j.ok ? `makes ${it.target}` : `not yet: ${j.reason}` };
    }
    case 'mapping': {
      if (a.type !== 'mapping' || p.interaction.type !== 'mapping') return result(false);
      const given = p.interaction.given ?? {};
      const open = p.interaction.from.filter((s) => !(s in given));
      const right = open.filter((s) => r.map[s] === a.solution[s]).length;
      // a typed plaintext counts when it matches (usual text matching) or has exactly the right letters, ignoring spaces
      const typed = r.text?.trim() ?? '';
      const textOk = !!typed && !!a.text && (textMatches(typed, [a.text.canonical, ...a.text.accepted]) || lettersOnly(typed) === lettersOnly(a.text.canonical));
      if (textOk) return { correct: true, score: 1, detail: 'message decoded' };
      return { correct: right === open.length, score: open.length ? right / open.length : 1, detail: `${right} of ${open.length} letters right` };
    }
  }
}

/** Just the letters, lowercased: "Meet at nine!" → "meetatnine". */
export function lettersOnly(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '');
}

function result(ok: boolean): CheckResult {
  return { correct: ok, score: ok ? 1 : 0 };
}

/** The response a perfect player would give (used by tests and the "reveal" view). */
export function correctResponse(p: Puzzle): PlayerResponse {
  const a = p.answer;
  switch (a.type) {
    case 'choice':
      return { type: 'choice', id: a.correct };
    case 'multi':
      return { type: 'multi', ids: a.correct };
    case 'text':
      return { type: 'text', text: a.canonical };
    case 'number':
      return { type: 'number', value: a.value };
    case 'order':
      return { type: 'order', slots: a.solution.slice() };
    case 'assign':
      return { type: 'assign', table: a.solution.map((r) => r.slice()) };
    case 'cell':
      return { type: 'cell', index: a.index };
    case 'sequence':
      return { type: 'sequence', items: a.items.slice() };
    case 'glyphs':
      return { type: 'glyphs', indices: a.indices.slice() };
    case 'self':
      return { type: 'self', text: a.model, verdict: 'match' };
    case 'grid-entry':
      return { type: 'grid-entry', cells: a.solution.slice() };
    case 'grid-shade':
      return { type: 'grid-shade', cells: a.solution.map((on) => (on ? 'on' : 'off')) };
    case 'mapping':
      return { type: 'mapping', map: { ...a.solution } };
    case 'expression':
      return { type: 'expression', text: a.example };
    case 'ladder':
      return { type: 'ladder', rungs: a.example.slice(1, -1) };
    case 'moves':
      return { type: 'moves', moves: a.example.map((g) => g.slice()) };
    case 'game-play':
      return { type: 'game-play', moves: a.line.map((m) => [m[0], m[1]]) };
    case 'code-guess':
      return { type: 'code-guess', guesses: a.line.map((g) => g.slice()) };
    case 'mines':
      return { type: 'mines', moves: p.interaction.type === 'mines' ? safePresses(p.interaction, a.mines) : [] };
    case 'grid-press':
      return { type: 'grid-press', presses: a.example.slice() };
    case 'grid-rotate':
      return { type: 'grid-rotate', rotations: a.rotations.slice() };
    case 'island-links':
      return { type: 'island-links', links: a.links.slice() };
    case 'grid-edges':
      return { type: 'grid-edges', edges: a.edges.map((x) => (x ? 'on' : 'off')) };
  }
}

/** A definitely-wrong response, or null when every response is self-assessed. */
export function wrongResponse(p: Puzzle): PlayerResponse | null {
  const a = p.answer;
  const it = p.interaction;
  switch (a.type) {
    case 'choice': {
      const choices = it.type === 'choice' || it.type === 'investigation' ? it.choices : [];
      const w = choices.find((c) => c.id !== a.correct);
      return w ? { type: 'choice', id: w.id } : null;
    }
    case 'multi':
      return { type: 'multi', ids: a.correct.slice(1) };
    case 'text':
      return { type: 'text', text: 'zzqx qqvz' };
    case 'number':
      return { type: 'number', value: a.value + 1 };
    case 'order':
      return { type: 'order', slots: [...a.solution.slice(1), a.solution[0]] };
    case 'assign': {
      const opts = it.type === 'assign' ? it.columns[0].options.length : 2;
      const table = a.solution.map((r) => r.slice());
      table[0][0] = (table[0][0] + 1) % opts;
      return { type: 'assign', table };
    }
    case 'cell':
      return { type: 'cell', index: a.index === 0 ? 1 : 0 };
    case 'sequence': {
      const palette = it.type === 'sequence' ? it.palette.map((x) => x.id) : [];
      const other = palette.find((id) => id !== a.items[0]) ?? 'nope';
      return { type: 'sequence', items: [other, ...a.items.slice(1)] };
    }
    case 'glyphs':
      return { type: 'glyphs', indices: a.indices.map((i) => i + 1000) };
    case 'self':
      return null;
    case 'grid-shade': {
      // the right picture with its first filled cell left empty (on a suspect grid: the first
      // criminal the player had to find, marked innocent)
      const cells: ('on' | 'off' | null)[] = a.solution.map((on) => (on ? 'on' : 'off'));
      const it = p.interaction;
      const fixed = it.type === 'grid-shade' && it.people ? (it.fixed ?? []) : [];
      cells[a.solution.findIndex((on, i) => on && fixed[i] == null)] = 'off';
      // a board of stars needs all of them: one is in the wrong place
      if (it.type === 'grid-shade' && it.board?.kind === 'stars') cells[a.solution.indexOf(false)] = 'on';
      return { type: 'grid-shade', cells };
    }
    case 'grid-entry': {
      const it = p.interaction;
      if (it.type !== 'grid-entry') return null;
      const cells = a.solution.slice() as (string | null)[];
      const i = it.givens.findIndex((g) => g === null);
      cells[i] = it.symbols.find((x) => x !== a.solution[i]) ?? null;
      return { type: 'grid-entry', cells };
    }
    case 'moves':
      // the best plan without its last crossing: someone is left behind
      return { type: 'moves', moves: a.example.slice(0, -1).map((g) => g.slice()) };
    case 'game-play': {
      // a first move that hands the computer a winning position (the generator makes sure one exists)
      const it = p.interaction;
      if (it.type !== 'game-play') return null;
      const bad = losingFirstMove(it.spec);
      return bad ? { type: 'game-play', moves: [bad] } : null;
    }
    case 'code-guess': {
      // the same wrong code until the guesses run out
      const it = p.interaction;
      if (it.type !== 'code-guess') return null;
      const wrong = [...a.code.slice(1), a.code[0]];
      const other = wrong.join() !== a.code.join() ? wrong : a.code.map((s) => (s + 1) % it.symbols.length);
      return { type: 'code-guess', guesses: Array.from({ length: it.limit }, () => other.slice()) };
    }
    case 'mines':
      return { type: 'mines', moves: [[a.mines[0], 0]] };
    case 'grid-press':
      return { type: 'grid-press', presses: a.example.slice(1) };
    case 'grid-rotate':
      return { type: 'grid-rotate', rotations: p.interaction.type === 'grid-rotate' ? p.interaction.tiles.map((t) => t.rot) : [] };
    case 'island-links': {
      // the right pairs, but one of them joined twice instead of once or the other way round
      const k = a.links.findIndex((x) => x > 0);
      return { type: 'island-links', links: a.links.map((x, i) => (i === k ? 3 - x : x)) };
    }
    case 'grid-edges': {
      // a loop round the first cell only
      if (p.interaction.type !== 'grid-edges') return null;
      const first = shapeOf(p.interaction.rows, p.interaction.cols).sides[0];
      return { type: 'grid-edges', edges: a.edges.map((_, e) => (first.includes(e) ? 'on' : null)) };
    }
    case 'ladder': {
      // the right ladder with its last rung left out: the final step changes two or more letters
      if (a.example.length < 4) return null;
      return { type: 'ladder', rungs: a.example.slice(1, -2) };
    }
    case 'expression': {
      // every number added up (or, if that happens to hit the target, multiplied)
      const it = p.interaction;
      if (it.type !== 'expression') return null;
      for (const sep of [' + ', ' × ', ' − ']) {
        const text = it.numbers.join(sep);
        if (!judge(text, it.numbers, it.target, ['+', '−', '×', '÷']).ok) return { type: 'expression', text };
      }
      return null;
    }
    case 'mapping': {
      // the right table with one open symbol given a wrong value
      const it = p.interaction;
      if (it.type !== 'mapping') return null;
      const map: Record<string, string | null> = { ...a.solution };
      const s = it.from.find((x) => !(x in (it.given ?? {})))!;
      map[s] = it.to.find((v) => v !== a.solution[s]) ?? null;
      return { type: 'mapping', map };
    }
  }
}
