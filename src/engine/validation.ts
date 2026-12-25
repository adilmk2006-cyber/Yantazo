/**
 * Shared validation layer. Every candidate puzzle passes through
 * `validatePuzzle` before it can be shown; generator-specific verifiers
 * re-derive the answer independently from the hidden rule data.
 */
import { SKILLS } from './types';
import { judgeMoves } from './curios/river';
import { CODE_SYMBOLS } from './content/codeSymbols';
import { playLights, reachOf } from './curios/lights';
import { judgeTurns, settlePipes, specOf } from './grids/pipes';
import { judgeLinks, settleLinks } from './grids/links';
import { judgeLoop, settleLoop } from './grids/slither';
import { judgeStars, settleStars } from './grids/stars';
import { judgeIslands, settleIslands } from './grids/islands';
import { countMines, playMines, safePresses, solveMines } from './grids/mines';
import { isLegal, judgeGuesses } from './games/cracker';
import { judgePlay, longestWin, losingFirstMove, wins } from './games/play';
import { judgeLadder } from './codes/ladder';
import { judge } from './curios/make24';
import type { GeneratorDef } from './generator';
import type { Puzzle } from './types';

function containsWord(haystack: string, needle: string): boolean {
  const n = needle.trim().toLowerCase();
  if (!n) return false;
  const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i').test(haystack);
}

export function validatePuzzle(p: Puzzle, def?: GeneratorDef): string[] {
  const problems: string[] = [];
  const fail = (msg: string) => problems.push(msg);

  if (!p.title.trim()) fail('missing title');
  if (!p.prompt.trim()) fail('missing prompt');
  if (p.hints.length !== 3 || p.hints.some((h) => !h || !h.trim())) fail('needs exactly three non-empty hints');
  if (new Set(p.hints).size !== p.hints.length) fail('hints must be distinct');
  if (!p.explanation.answer.trim()) fail('explanation is missing the answer');
  if (!p.explanation.rule.trim()) fail('explanation is missing the governing rule');
  if (p.explanation.steps.length === 0) fail('explanation needs at least one step');
  if (p.explanation.skills.length === 0) fail('explanation needs at least one skill');
  for (const sk of p.explanation.skills) if (!SKILLS.includes(sk)) fail(`unknown skill "${sk}"`);
  if (!p.fingerprint.structure || !p.fingerprint.key) fail('missing fingerprint');
  if (p.metrics.rules < 1 || p.metrics.steps < 1) fail('implausible difficulty metrics');
  if (p.display.blocks.length === 0 && !p.display.memorize) fail('nothing to display');

  const hintText = p.hints.join(' \n ');
  const it = p.interaction;
  const ans = p.answer;

  const checkChoiceSet = (choices: { id: string; label: string }[]) => {
    if (choices.length < 2) fail('needs at least two options');
    if (choices.length > 12) fail('too many options');
    if (new Set(choices.map((c) => c.id)).size !== choices.length) fail('duplicate option ids');
    if (new Set(choices.map((c) => c.label)).size !== choices.length) fail('duplicate option labels');
  };

  switch (it.type) {
    case 'choice':
    case 'investigation': {
      checkChoiceSet(it.choices);
      if (ans.type !== 'choice') {
        fail('choice interaction needs a choice answer');
        break;
      }
      const correct = it.choices.filter((c) => c.id === ans.correct);
      if (correct.length !== 1) fail('exactly one option must be correct');
      const label = correct[0]?.label;
      if (label && !p.explanation.answer.includes(label) && !(correct[0].text && p.explanation.answer.toLowerCase().includes(correct[0].text.toLowerCase().slice(0, 12))))
        fail('explanation does not name the correct option');
      // Every distractor must come with a reason it fails.
      const explained = new Set(p.explanation.alternatives.map((a) => a.choiceId).filter(Boolean));
      for (const c of it.choices) if (c.id !== ans.correct && !explained.has(c.id)) fail(`option ${c.label} has no explanation of why it is wrong`);
      if (label && new RegExp(`\\b(option|answer)\\s+${label}\\b`, 'i').test(hintText)) fail('a hint names the correct option');
      // Text options must not collide.
      const texts = it.choices.filter((c) => c.text).map((c) => c.text!.trim().toLowerCase());
      if (new Set(texts).size !== texts.length) fail('duplicate option texts');
      break;
    }
    case 'multi': {
      checkChoiceSet(it.choices);
      if (ans.type !== 'multi') {
        fail('multi interaction needs a multi answer');
        break;
      }
      const ids = new Set(it.choices.map((c) => c.id));
      if (ans.correct.some((id) => !ids.has(id))) fail('multi answer references unknown option');
      break;
    }
    case 'text': {
      if (ans.type !== 'text') {
        fail('text interaction needs a text answer');
        break;
      }
      if (ans.accepted.length === 0) fail('text answer needs accepted answers');
      for (const a of [ans.canonical, ...ans.accepted]) if (a.length > 2 && containsWord(hintText, a)) fail(`a hint reveals the answer "${a}"`);
      if (!p.explanation.answer.toLowerCase().includes(ans.canonical.toLowerCase())) fail('explanation does not state the answer');
      if (it.fallback) {
        checkChoiceSet(it.fallback);
        if (!it.fallback.some((c) => c.id === ans.fallbackCorrect)) fail('fallback choices miss the correct option');
        const fbTexts = it.fallback.map((c) => (c.text ?? '').toLowerCase());
        if (new Set(fbTexts).size !== fbTexts.length) fail('duplicate fallback options');
      }
      break;
    }
    case 'number': {
      if (ans.type !== 'number' || !Number.isFinite(ans.value)) {
        fail('number interaction needs a finite numeric answer');
        break;
      }
      if (new RegExp(`(^|[^0-9.])${String(ans.value).replace('.', '\\.')}($|[^0-9])`).test(hintText)) fail('a hint states the numeric answer');
      if (!p.explanation.answer.includes(String(ans.value))) fail('explanation does not state the number');
      if (it.fallback) {
        checkChoiceSet(it.fallback);
        const fb = it.fallback.find((c) => c.id === ans.fallbackCorrect);
        if (!fb) fail('fallback choices miss the correct option');
        else if (fb.text !== String(ans.value)) fail('fallback correct option does not match the value');
        const vals = it.fallback.map((c) => c.text);
        if (new Set(vals).size !== vals.length) fail('duplicate fallback options');
      }
      break;
    }
    case 'order': {
      if (ans.type !== 'order') {
        fail('order interaction needs an order answer');
        break;
      }
      if (ans.solution.length !== it.slots.length) fail('order solution length mismatch');
      const seen = new Set(ans.solution);
      if (seen.size !== ans.solution.length || ans.solution.some((i) => i < 0 || i >= it.items.length)) fail('order solution is not a valid assignment');
      break;
    }
    case 'assign': {
      if (ans.type !== 'assign') {
        fail('assign interaction needs an assign answer');
        break;
      }
      if (ans.solution.length !== it.rows.length) fail('assign solution row mismatch');
      ans.solution.forEach((row) => {
        if (row.length !== it.columns.length) fail('assign solution column mismatch');
        row.forEach((v, c) => {
          if (v < 0 || v >= it.columns[c].options.length) fail('assign solution option out of range');
        });
      });
      break;
    }
    case 'cell': {
      if (ans.type !== 'cell' || ans.index < 0 || ans.index >= it.rows * it.cols) fail('cell answer out of range');
      break;
    }
    case 'sequence': {
      if (ans.type !== 'sequence' || ans.items.length === 0) {
        fail('sequence answer missing');
        break;
      }
      const ids = new Set(it.palette.map((x) => x.id));
      if (ans.items.some((x) => !ids.has(x))) fail('sequence answer uses unknown symbols');
      if (ans.items.length !== it.length) fail('sequence length mismatch');
      break;
    }
    case 'glyphs': {
      if (ans.type !== 'glyphs') {
        fail('glyph interaction needs glyph answer');
        break;
      }
      if (ans.indices.length !== it.count) fail('glyph answer count mismatch');
      if (ans.indices.some((i) => i < 0 || i >= it.figure.glyphs.length)) fail('glyph answer out of range');
      break;
    }
    case 'grid-entry': {
      if (ans.type !== 'grid-entry') {
        fail('grid-entry interaction needs a grid-entry answer');
        break;
      }
      const size = it.rows * it.cols;
      if (it.givens.length !== size || ans.solution.length !== size) fail('grid size mismatch');
      if (it.symbols.length !== it.keys.length || it.symbols.length !== it.symbolNames.length) fail('symbols, keys and names must line up');
      if (new Set(it.keys.map((k) => k.toLowerCase())).size !== it.keys.length) fail('duplicate entry keys');
      // N toggles notes; keys are typed one character at a time
      if (it.keys.some((k) => k.length !== 1 || k.toLowerCase() === 'n' || k === ' ')) fail('entry keys must be single characters other than N and space');
      for (const g of it.unique ?? []) if (g.some((i) => i < 0 || i >= size)) fail('conflict group outside the grid');
      for (const m of it.marks ?? []) if (m.cells.some((i) => i < 0 || i >= size)) fail('mark outside the grid');
      const black = new Set((it.blocked ?? []).map((b) => b.cell));
      for (const b of it.blocked ?? []) if (b.cell < 0 || b.cell >= size || it.givens[b.cell] !== '' || ans.solution[b.cell] !== '') fail('a black cell must hold nothing');
      if (ans.solution.some((x, i) => !black.has(i) && !it.symbols.includes(x))) fail('solution uses a symbol the player cannot enter');
      if (it.givens.some((g, i) => g !== null && g !== ans.solution[i])) fail('a given disagrees with the solution');
      if (!it.givens.some((g) => g === null)) fail('nothing left to fill');
      if (it.boxes && it.boxes.length !== size) fail('box map size mismatch');
      for (const c of it.cages ?? []) if (c.cells.some((i) => i < 0 || i >= size)) fail('cage outside the grid');
      if (containsWord(hintText, ans.solution.join(''))) fail('a hint spells out the solution');
      break;
    }
    case 'grid-shade': {
      if (ans.type !== 'grid-shade') {
        fail('grid-shade interaction needs a grid-shade answer');
        break;
      }
      if (ans.solution.length !== it.rows * it.cols) fail('picture size mismatch');
      if (it.people) {
        // a suspect grid: one person per cell, settled people agree with the answer, someone left to mark
        if (it.people.length !== it.rows * it.cols) fail('one person per cell');
        if (new Set(it.people.map((x) => x.name)).size !== it.people.length) fail('two people share a name');
        if (it.fixed && it.fixed.some((m, i) => m !== null && (m === 'on') !== ans.solution[i])) fail('a settled person disagrees with the answer');
        if (it.fixed && it.fixed.every((m) => m !== null)) fail('nobody left to mark');
        if (!ans.solution.some(Boolean) || ans.solution.every(Boolean)) fail('needs criminals and innocents');
        break;
      }
      if (it.board?.kind === 'islands') {
        const spec = { rows: it.rows, cols: it.cols, clues: it.board.clues };
        if (spec.clues.length !== it.rows * it.cols || spec.clues.some((k) => k !== null && k < 1)) fail('the numbers do not match the board');
        const marks = ans.solution.map((x) => (x ? 'on' : 'off') as 'on' | 'off');
        if (!judgeIslands(spec, marks).done) fail('the answer does not meet the rules of the board');
        if (!settleIslands(spec)) fail('the board cannot be worked out step by step');
        break;
      }
      if (it.board?.kind === 'stars') {
        const spec = { size: it.rows, regions: it.board.regions };
        if (it.rows !== it.cols || spec.regions.length !== it.rows * it.cols || new Set(spec.regions).size !== it.rows) fail('the regions do not match the board');
        const marks = ans.solution.map((x) => (x ? 'on' : null) as 'on' | null);
        if (!judgeStars(spec, marks).done) fail('the answer does not meet the rules of the board');
        if (!settleStars(spec)) fail('the board cannot be worked out step by step');
        break;
      }
      if (it.rowClues.length !== it.rows || it.colClues.length !== it.cols) fail('clue count mismatch');
      const runs = (xs: boolean[]) => xs.reduce<number[]>((acc, on, k) => (on ? (k > 0 && xs[k - 1] ? [...acc.slice(0, -1), acc[acc.length - 1] + 1] : [...acc, 1]) : acc), []);
      for (let r = 0; r < it.rows; r++) if (runs(ans.solution.slice(r * it.cols, (r + 1) * it.cols)).join() !== it.rowClues[r].join()) fail(`row ${r + 1} clue does not describe the picture`);
      for (let c = 0; c < it.cols; c++)
        if (runs(Array.from({ length: it.rows }, (_, r) => ans.solution[r * it.cols + c])).join() !== it.colClues[c].join()) fail(`column ${c + 1} clue does not describe the picture`);
      if (!ans.solution.some(Boolean)) fail('an empty picture');
      break;
    }
    case 'moves': {
      if (ans.type !== 'moves') {
        fail('moves interaction needs a moves answer');
        break;
      }
      const j = judgeMoves(it.spec, ans.example, it.limit);
      if (!j.ok) fail(`the example plan fails: ${j.reason}`);
      if (j.total !== ans.best) fail('the example plan is not the best one');
      if (it.limit < ans.best) fail('the limit is below the best possible');
      break;
    }
    case 'game-play': {
      if (ans.type !== 'game-play') {
        fail('game-play interaction needs a game-play answer');
        break;
      }
      if (!wins(it.spec, it.spec.heaps)) fail('you do not start from a winning position');
      const j = judgePlay(it.spec, ans.line, it.limit);
      if (!j.ok) fail(`the example game is not a win: ${j.reason}`);
      if (j.good !== j.yours) fail('the example game has a move that is not winning');
      if (it.limit < longestWin(it.spec)) fail('the move limit is shorter than some perfect games');
      if (!losingFirstMove(it.spec)) fail('every first move wins');
      break;
    }
    case 'code-guess': {
      if (ans.type !== 'code-guess') {
        fail('code-guess interaction needs a code-guess answer');
        break;
      }
      const spec = { symbols: it.symbols.length, length: it.length, repeats: it.repeats };
      if (new Set(it.symbols).size !== it.symbols.length || it.symbols.some((s) => !(s in CODE_SYMBOLS))) fail('unknown or repeated symbols');
      if (!isLegal(spec, ans.code)) fail('the hidden code is not a possible code');
      const j = judgeGuesses(spec, it.limit, ans.code, ans.line);
      if (!j.ok) fail(`the example game does not crack the code: ${j.reason}`);
      if (hintText.includes(ans.code.map((s) => it.symbols[s]).join(', '))) fail('the hints give the code');
      break;
    }
    case 'mines': {
      if (ans.type !== 'mines') {
        fail('mines interaction needs a mines answer');
        break;
      }
      const size = it.rows * it.cols;
      if (new Set(ans.mines).size !== ans.mines.length || ans.mines.length !== it.total || ans.mines.some((m) => !Number.isInteger(m) || m < 0 || m >= size))
        fail('the mines do not match their number');
      if (it.open.some((i) => ans.mines.includes(i))) fail('a mine is open at the start');
      if (!solveMines(it, countMines(it.rows, it.cols, ans.mines))) fail('the field needs a guess');
      const g = playMines(it, ans.mines, safePresses(it, ans.mines));
      if (!g.won || !g.legal) fail('opening every safe cell does not win');
      break;
    }
    case 'grid-press': {
      if (ans.type !== 'grid-press') {
        fail('grid-press interaction needs a grid-press answer');
        break;
      }
      if (it.lights.length !== it.rows * it.cols || it.lights.some((v) => !Number.isInteger(v) || v < 0 || v >= it.states)) fail('the lights do not match the board');
      if (!it.lights.some(Boolean)) fail('every light is already off');
      if (it.wrap && reachOf(it, 0).length !== 5) fail('the board is too small to wrap around');
      if (!playLights(it, it.lights, ans.example).solved || ans.example.length !== ans.fewest) fail('the example does not turn every light off in the fewest presses');
      break;
    }
    case 'grid-rotate': {
      if (ans.type !== 'grid-rotate') {
        fail('grid-rotate interaction needs a grid-rotate answer');
        break;
      }
      if (it.tiles.length !== it.rows * it.cols || !it.tiles[it.source] || it.tiles[it.source].kind === 'blocked') fail('the tiles do not match the board');
      if (it.tiles.some((t) => t.kind === 'blocked' && !t.fixed)) fail('a blocked cell can be turned');
      if (!judgeTurns(it, ans.rotations).done) fail('the answer leaves a tile out or a pipe open');
      if (
        judgeTurns(
          it,
          it.tiles.map((t) => t.rot),
        ).done
      )
        fail('the board starts out finished');
      if (!settlePipes(specOf(it))) fail('the board cannot be worked out step by step');
      break;
    }
    case 'grid-edges': {
      if (ans.type !== 'grid-edges') {
        fail('grid-edges interaction needs a grid-edges answer');
        break;
      }
      if (it.clues.length !== it.rows * it.cols || it.clues.some((k) => k !== null && (k < 0 || k > 3))) fail('the numbers do not match the board');
      if (
        !judgeLoop(
          it,
          ans.edges.map((x) => (x ? 'on' : 'off')),
        ).done
      )
        fail('the answer is not one loop that fits the numbers');
      if (!settleLoop(it)) fail('the board cannot be worked out step by step');
      break;
    }
    case 'island-links': {
      if (ans.type !== 'island-links') {
        fail('island-links interaction needs an island-links answer');
        break;
      }
      if (it.islands.some((x, i) => x.at < 0 || x.at >= it.rows * it.cols || x.n < 1 || x.n > 8 || (i > 0 && x.at <= it.islands[i - 1].at))) fail('the islands are not in reading order on the map');
      if (!judgeLinks(it, ans.links).done) fail('the answer does not meet the rules of the map');
      if (!settleLinks(it)) fail('the map cannot be worked out step by step');
      break;
    }
    case 'ladder': {
      if (ans.type !== 'ladder') {
        fail('ladder interaction needs a ladder answer');
        break;
      }
      if (it.from.length !== it.to.length) fail('the two ends differ in length');
      if (ans.example[0] !== it.from || ans.example[ans.example.length - 1] !== it.to) fail('the example does not run from end to end');
      const j = judgeLadder(it.from, it.to, ans.example.slice(1, -1), it.maxSteps);
      if (!j.ok) fail(`the example is not a valid ladder: ${j.reason}`);
      const mid = ans.example.slice(1, -1);
      if (mid.length && mid.every((w) => new RegExp(`\\b${w}\\b`, 'i').test(hintText))) fail('the hints spell out the whole ladder');
      break;
    }
    case 'expression': {
      if (ans.type !== 'expression') {
        fail('expression interaction needs an expression answer');
        break;
      }
      if (it.numbers.length < 3 || it.numbers.length > 6) fail('three to six numbers');
      if (!it.operators.length) fail('no operators allowed');
      const j = judge(ans.example, it.numbers, it.target, it.operators);
      if (!j.ok) fail(`the example is not a solution: ${j.reason}`);
      if (hintText.replace(/\s+/g, '').includes(ans.example.replace(/\s+/g, ''))) fail('a hint spells out the solution');
      break;
    }
    case 'mapping': {
      if (ans.type !== 'mapping') {
        fail('mapping interaction needs a mapping answer');
        break;
      }
      const from = new Set(it.from);
      if (!it.from.length || from.size !== it.from.length) fail('mapping symbols must be present and distinct');
      if (it.from.some((s) => !(s in ans.solution))) fail('a symbol has no solution value');
      if (Object.keys(ans.solution).some((s) => !from.has(s))) fail('the solution maps an unknown symbol');
      if (Object.values(ans.solution).some((v) => !it.to.includes(v))) fail('a solution value is not one the player can choose');
      if (it.distinct && new Set(Object.values(ans.solution)).size !== Object.keys(ans.solution).length) fail('two symbols share a value');
      const given = it.given ?? {};
      if (Object.entries(given).some(([s, v]) => !from.has(s) || ans.solution[s] !== v)) fail('a given disagrees with the solution');
      if (it.from.every((s) => s in given)) fail('nothing left to decode');
      if (it.acceptsText && !ans.text) fail('a typed answer is offered but no plaintext is stored');
      if (ans.text && containsWord(hintText, ans.text.canonical)) fail('a hint spells out the message');
      if (it.sum) {
        // a cryptarithm: the table lists exactly the letters of the sum, and offers the ten digits
        const inSum = new Set([...it.sum.operands.join(''), ...it.sum.result]);
        if (it.from.some((s) => !inSum.has(s)) || [...inSum].some((s) => !from.has(s))) fail('the table and the sum list different letters');
        if (it.to.join('') !== '0123456789') fail('a letter sum must offer the ten digits');
      }
      if (it.bench) {
        const used = new Set(it.bench.words.flat());
        if (!it.bench.keyed && [...used].some((s) => !from.has(s))) fail('the workbench shows a symbol the table does not list');
        if (!it.bench.keyed && it.from.some((s) => !used.has(s))) fail('the table lists a symbol the message does not use');
      }
      break;
    }
    case 'open': {
      if (ans.type !== 'self' || !ans.model.trim() || ans.keyPoints.length === 0) fail('open puzzle needs a model answer and key points');
      break;
    }
  }

  try {
    JSON.stringify(p);
  } catch {
    fail('puzzle is not serialisable');
  }

  if (def?.verify) {
    try {
      problems.push(...def.verify(p));
    } catch (e) {
      problems.push(`verifier crashed: ${(e as Error).message}`);
    }
  }
  return problems;
}
