/** "Show me" for the grid puzzles of the Curiosity Wing: nonograms, Lights Out and Minesweeper. */
import { gridCellName } from '../../engine/grids/entry';
import { pressAll, pressList, reachOf, lightCells } from '../../engine/curios/lights';
import type { LightsSpec } from '../../engine/curios/lights';
import { around, countMines, solveMines, startKnown, takeStep } from '../../engine/grids/mines';
import { stepText } from '../../engine/grids/minesText';
import { nonoLines, nonoLogicSolve } from '../../engine/grids/nonogram';
import type { NonoStep } from '../../engine/grids/nonogram';
import type { Puzzle } from '../../engine/types';
import { capitalize, listJoin, plural } from '../../engine/util';
import { LightMark } from '../render/Lights';
import { MineMark } from '../render/Minefield';
import { tell } from './steps';
import type { Show, ShowFrame } from './types';

/* ------------------------------- nonograms ------------------------------- */

export function nonogramShow(p: Puzzle): Show | null {
  if (p.interaction.type !== 'grid-shade' || p.answer.type !== 'grid-shade') return null;
  const { rows, cols, rowClues, colClues } = p.interaction;
  const clues = { rows: rowClues, cols: colClues };
  const logic = nonoLogicSolve(rows, cols, clues, true);
  if (!logic.solved) return null;
  const steps = p.explanation.steps;
  const lines = nonoLines(rows, cols, clues);
  /** The row or column a line step is about; −1 for a what-if. */
  const lineOf = (s: NonoStep) => (s.tech === 'probe' ? -1 : lines.findIndex((l) => s.text.startsWith(`${capitalize(l.name)} `)));
  const groups = tell(logic.steps, (s) => s.text, steps);

  const frames: ShowFrame[] = [{ caption: `An empty grid of ${rows} rows and ${cols} columns. The numbers give the runs of filled cells in each line.`, step: 0, state: [] }];
  const seen: Set<number>[] = [new Set()];
  const lit: number[][] = [[]];
  for (const g of groups) {
    const placed = g.moves.flatMap((m) => m.placed);
    const names = [...new Set(g.moves.map(lineOf).filter((k) => k >= 0))];
    const list = (from: number, to: number, one: string) => {
      const ns = names.filter((k) => k >= from && k < to).map((k) => k - from + 1);
      return ns.length ? [`${one}${ns.length === 1 ? '' : 's'} ${listJoin(ns.map(String))}`] : [];
    };
    frames.push({
      caption: g.exact
        ? g.moves[0].text
        : `${capitalize(listJoin([...list(0, rows, 'row'), ...list(rows, rows + cols, 'column')]))}: the same way of thinking settles ${plural(placed.length, 'more cell')}.`,
      step: g.step,
      state: [],
    });
    seen.push(new Set([...seen[seen.length - 1], ...placed]));
    lit.push(names);
  }
  frames.push({ caption: `Every line fits its numbers. ${p.explanation.answer}`, step: steps.length - 1, state: [] });
  seen.push(seen[seen.length - 1]);
  lit.push([]);

  const S = 10;
  const left = Math.max(...rowClues.map((c) => Math.max(1, c.length))) * 6 + 3;
  const top = Math.max(...colClues.map((c) => Math.max(1, c.length))) * 7 + 2;
  const [W, H] = [left + cols * S + 1, top + rows * S + 1];
  return {
    frames,
    draw: ({ i, t }) => {
      const before = seen[Math.max(0, i - 1)];
      const end = i === frames.length - 1;
      return (
        <svg viewBox={`0 0 ${W} ${H}`} className="sm-svg sm-grid" style={{ maxWidth: `${Math.min(24, 4 + cols * 1.4)}rem` }}>
          <rect x={left} y={top} width={cols * S} height={rows * S} className="sm-grid-bg" />
          {lit[i].map((k) =>
            k < rows ? (
              <rect key={k} x={0.5} y={top + k * S} width={left + cols * S - 0.5} height={S} className="sm-line-lit" data-line={`row${k}`} />
            ) : (
              <rect key={k} x={left + (k - rows) * S} y={0.5} width={S} height={top + rows * S - 0.5} className="sm-line-lit" data-line={`col${k - rows}`} />
            ),
          )}
          {rowClues.map((c, r) =>
            (c.length ? c : [0]).map((n, k, all) => (
              <text key={`r${r}.${k}`} x={left - 4 - (all.length - 1 - k) * 6} y={top + r * S + 7} className="sm-clue">
                {n}
              </text>
            )),
          )}
          {colClues.map((c, col) =>
            (c.length ? c : [0]).map((n, k, all) => (
              <text key={`c${col}.${k}`} x={left + col * S + S / 2} y={top - 3 - (all.length - 1 - k) * 7} className="sm-clue">
                {n}
              </text>
            )),
          )}
          {[...seen[i]].map((c) => {
            const k = before.has(c) ? 1 : t;
            const [x, y] = [left + (c % cols) * S + S / 2, top + Math.floor(c / cols) * S + S / 2];
            const on = logic.state[c] === 1;
            const fresh = !before.has(c);
            return on ? (
              <rect
                key={c}
                x={+(x - (S / 2) * k).toFixed(2)}
                y={+(y - (S / 2) * k).toFixed(2)}
                width={+(S * k).toFixed(2)}
                height={+(S * k).toFixed(2)}
                className={`sm-px${fresh ? ' is-new' : ''}`}
                data-on={c}
              />
            ) : end ? null : (
              <circle key={c} cx={x} cy={y} r={+(1.1 * k).toFixed(2)} className={`sm-px-off${fresh ? ' is-new' : ''}`} data-off={c} />
            );
          })}
          {Array.from({ length: cols + 1 }, (_, k) => (
            <line key={`v${k}`} x1={left + k * S} x2={left + k * S} y1={top} y2={top + rows * S} className={`sm-rule${k % 5 === 0 ? ' is-five' : ''}`} />
          ))}
          {Array.from({ length: rows + 1 }, (_, k) => (
            <line key={`h${k}`} y1={top + k * S} y2={top + k * S} x1={left} x2={left + cols * S} className={`sm-rule${k % 5 === 0 ? ' is-five' : ''}`} />
          ))}
        </svg>
      );
    },
  };
}

/* ------------------------------- Lights Out ------------------------------ */

export function lightsShow(p: Puzzle): Show | null {
  const { board, lights } = p.hidden as unknown as { board: LightsSpec; lights: number[] };
  const v = p.explanation.answerVisual;
  if (v?.kind !== 'lights' || !v.presses) return null;
  const presses = pressList(v.presses);
  const steps = p.explanation.steps;
  const boards = [lights];
  for (const c of presses) boards.push(pressAll(board, boards[boards.length - 1], [c]));
  const on = lights.filter(Boolean).length;
  const frames: ShowFrame[] = [{ caption: `${plural(on, 'light is', 'lights are')} on. Here is a shortest solution.`, step: 0, state: [] }];
  presses.forEach((_, k) => frames.push({ caption: steps[k + 1], step: k + 1, state: [] }));
  frames.push({
    caption: `All dark after ${plural(presses.length, 'press', 'presses')}. ${p.interaction.type === 'choice' ? `The answer is ${p.explanation.answer}` : `The cells pressed are framed.`}`,
    step: steps.length - 1,
    state: [],
  });
  const tags = p.display.blocks.flatMap((b) => (b.type === 'visual' && b.visual.kind === 'lights' ? (b.visual.tags ?? []) : []));
  const right = p.interaction.type === 'choice' && p.answer.type === 'choice' ? tags[p.interaction.choices.findIndex((c) => c.id === (p.answer as { correct: string }).correct)]?.cell : undefined;

  const S = 12;
  const [W, H] = [board.cols * S, board.rows * S];
  return {
    frames,
    draw: ({ i, t }) => {
      const k = Math.min(i, presses.length);
      const press = i > 0 && i <= presses.length ? presses[i - 1] : null;
      const reach = press === null ? [] : reachOf(board, press);
      // the lights change once the press has gone down
      const state = lightCells(board, boards[press !== null && t < 0.5 ? k - 1 : k]);
      const done = presses.slice(0, press !== null && t < 0.5 ? k - 1 : k);
      const down = press === null ? 0 : Math.sin(Math.PI * t);
      return (
        <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className="sm-svg sm-lights viz-lights">
          <rect width={W} height={H} className="lt-board" />
          {[...state].map((s, c) => {
            const n = done.filter((x) => x === c).length;
            const tag = tags.find((x) => x.cell === c);
            return (
              <g key={c} transform={`translate(${(c % board.cols) * S} ${Math.floor(c / board.cols) * S})`} data-light={s}>
                <rect width={S} height={S} className={`lt-cell${i === frames.length - 1 && c === right ? ' sm-right' : ''}`} />
                <g transform={c === press ? `translate(6 6) scale(${(1 - 0.18 * down).toFixed(3)}) translate(-6 -6)` : undefined}>
                  <LightMark state={s} />
                </g>
                {reach.includes(c) && <rect x={0.5} y={0.5} width={S - 1} height={S - 1} rx={1.6} className="sm-reach" />}
                {n > 0 && <rect x={1.2} y={1.2} width={S - 2.4} height={S - 2.4} rx={1.6} className="lt-press" data-pressed={c} />}
                {n > 1 && (
                  <>
                    <rect x={7} y={7.6} width={4.6} height={4} rx={1} className="lt-tag" />
                    <text x={9.3} y={10.7} className="lt-text">
                      ×{n}
                    </text>
                  </>
                )}
                {tag && (
                  <>
                    <rect x={0.4} y={0.4} width={4} height={4} rx={1} className="lt-tag" />
                    <text x={2.4} y={3.5} className="lt-text">
                      {tag.text}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      );
    },
  };
}

/* ------------------------------ Minesweeper ------------------------------ */

export function minesShow(p: Puzzle): Show | null {
  if (p.interaction.type !== 'mines' || p.answer.type !== 'mines') return null;
  const it = p.interaction;
  const { rows, cols, total } = it;
  const numbers = countMines(rows, cols, p.answer.mines);
  const path = solveMines(it, numbers);
  if (!path) return null;
  const near = around(rows, cols);
  const steps = p.explanation.steps;
  const known = startKnown(it, numbers);
  const mines = new Set(p.answer.mines);
  const picture = (end = false) => known.seen.map((n, i) => (n !== null ? String(n) : known.mine[i] || (end && mines.has(i)) ? 'M' : '#'));

  const frames: ShowFrame[] = [{ caption: `The field as it opens. ${total === 1 ? 'One mine is' : `${total} mines are`} hidden.`, step: 0, state: [] }];
  const fields = [picture()];
  const from: number[][] = [[]];
  for (const g of tell(path, (d) => stepText(d, cols, numbers), steps, 3)) {
    let opened = 0;
    for (const d of g.moves) opened += takeStep(near, numbers, known, d).length;
    const found = g.moves.flatMap((d) => d.mines);
    const parts = [found.length ? `${plural(found.length, 'more mine')} found` : '', opened ? `${plural(opened, 'more cell')} opened` : ''].filter(Boolean);
    frames.push({ caption: g.exact ? stepText(g.moves[0], cols, numbers) : `Single numbers settle the next cells: ${parts.join(', and ')}.`, step: g.step, state: [] });
    fields.push(picture());
    from.push(g.exact ? g.moves[0].from : [...new Set(g.moves.flatMap((d) => d.from))]);
  }
  frames.push({
    caption: `Every safe cell is open. The ${total === 1 ? 'mine is' : 'mines are'} at ${listJoin([...mines].sort((a, b) => a - b).map((i) => gridCellName(i, cols)))}.`,
    step: steps.length - 1,
    state: [],
  });
  fields.push(picture(true));
  from.push([]);

  const S = 10;
  const [W, H] = [cols * S, rows * S];
  return {
    frames,
    draw: ({ i, t }) => {
      const before = fields[Math.max(0, i - 1)];
      return (
        <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} className="sm-svg sm-mines viz-minefield" style={{ maxWidth: `${Math.min(24, 4 + cols * 2)}rem` }}>
          <rect width={W} height={H} className="mf-bg" />
          {fields[i].map((mark, c) => {
            const fresh = mark !== before[c];
            // first the numbers it follows from, then what they settle
            const shown = fresh && t < 0.5 ? before[c] : mark;
            const size = fresh && t >= 0.5 ? 2 * t - 1 : 1;
            return (
              <g key={c} transform={`translate(${(c % cols) * S} ${Math.floor(c / cols) * S})`} data-field={shown}>
                <rect width={S} height={S} className={`mf-cell${fresh ? ' sm-settled' : ''}`} />
                {shown === '#' && <rect x={0.8} y={0.8} width={S - 1.6} height={S - 1.6} rx={1.4} className="mf-tile" />}
                <g transform={size < 1 ? `translate(5 5) scale(${size.toFixed(3)}) translate(-5 -5)` : undefined}>
                  {/[1-8]/.test(shown) ? (
                    <text x={5} y={7.3} className="mf-number">
                      {shown}
                    </text>
                  ) : (
                    <MineMark mark={shown} />
                  )}
                </g>
                {from[i].includes(c) && <rect x={0.7} y={0.7} width={S - 1.4} height={S - 1.4} rx={1.2} className="sm-from" data-from={c} />}
              </g>
            );
          })}
          <rect width={W} height={H} className="mf-border" />
        </svg>
      );
    },
  };
}
