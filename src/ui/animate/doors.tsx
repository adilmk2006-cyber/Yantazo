/** "Show me" for the doors and the prize: each door's chance as a bar, before and after the host opens some. */
import type { Frac } from '../../engine/chance/frac';
import { frac, show, value } from '../../engine/chance/frac';
import type { Scenario } from '../../engine/chance/enumerate';
import type { Puzzle } from '../../engine/types';
import { listJoin, plural } from '../../engine/util';
import type { Show, ShowFrame } from './types';

export function doorsShow(p: Puzzle): Show | null {
  const s = (p.hidden as { scenario?: Scenario }).scenario;
  const block = p.display.blocks[1];
  if (s?.mode !== 'monty' || block?.type !== 'visual' || block.visual.kind !== 'chance' || block.visual.scene !== 'doors') return null;
  const { n, open } = block.visual;
  const doors = Array.from({ length: n }, (_, d) => d);
  const shut = doors.filter((d) => d !== 0 && !open.includes(d));
  const names = (ds: number[]) => `door${ds.length === 1 ? '' : 's'} ${listJoin(ds.map((d) => String(d + 1)))}`;
  const start = doors.map(() => frac(1, n));
  const after: Frac[] = doors.map((d) => (open.includes(d) ? frac(0) : s.host === 'random' ? frac(1, n - open.length) : d === 0 ? frac(1, n) : frac(n - 1, n * shut.length)));
  const steps = p.explanation.steps;
  const final = s.stay ? [0] : shut;

  interface Scene {
    chance: Frac[];
    opened: boolean;
    yours: boolean;
    lit: number[];
  }
  const scenes: Scene[] = [];
  const frames: ShowFrame[] = [];
  const add = (caption: string, step: number, sc: Scene) => {
    frames.push({ caption, step, state: sc.chance.map(value) });
    scenes.push(sc);
  };
  const most = Math.max(...after.map(value));
  add(`Before anything happens, each of the ${n} doors hides the prize with chance ${show(start[0])}.`, 0, { chance: start, opened: false, yours: false, lit: [] });
  add(`You pick door 1. It is right with chance ${show(start[0])}, and the prize is behind another door with chance ${show(frac(n - 1, n))}.`, 0, {
    chance: start,
    opened: false,
    yours: true,
    lit: [0],
  });
  add(
    s.host === 'knows'
      ? `The host knows, and opens empty ${names(open)}. He could always do that, so door 1 keeps its ${show(after[0])}. The whole ${show(frac(n - 1, n))} now lies behind ${names(shut)}.`
      : `This host opens ${names(open)} without knowing, and ${open.length === 1 ? 'it happens' : 'they happen'} to be empty. That rules out ${plural(open.length, 'door')}, and the ${n - open.length} closed doors stay equally likely: ${show(after[0])} each.`,
    1,
    { chance: after, opened: true, yours: true, lit: open },
  );
  add(
    s.stay
      ? `Staying with door 1 wins with chance ${show(after[0])}.`
      : shut.length === 1
        ? `Switching to door ${shut[0] + 1} wins with chance ${show(after[shut[0]])}.`
        : `Switching to one of ${names(shut)}, picked at random, wins with chance ${show(after[shut[0]])}.`,
    Math.min(2, steps.length - 1),
    { chance: after, opened: true, yours: true, lit: final },
  );

  const D = 40;
  const W = n * D + 8;
  const TALL = 46;
  return {
    frames,
    draw: ({ i, t, state }) => {
      const sc = scenes[i];
      const was = scenes[Math.max(0, i - 1)];
      const texts = t < 0.5 ? was.chance : sc.chance;
      return (
        <svg viewBox={`0 0 ${W} 146`} className="sm-svg sm-doors viz-chance" style={{ maxWidth: `${Math.min(30, 5 + n * 4.5)}rem` }}>
          {doors.map((d) => {
            const x = 4 + d * D;
            const opened = sc.opened && open.includes(d);
            // the door swings open around its left edge
            const swing = opened ? (was.opened ? 1 : t) : 0;
            const bar = (TALL * state[d]) / most;
            return (
              <g key={d} data-door={d + 1} data-chance={show(sc.chance[d])}>
                {sc.lit.includes(d) && <rect x={x} y={3} width={D - 2} height={140} rx={5} className="sm-line-lit" />}
                <rect x={x + 6} y={14} width={26} height={46} rx={2} className="ch-door is-open" />
                {opened && swing > 0.5 && <path d={`M${x + 13} 31l12 12m0 -12l-12 12`} className="ch-empty" />}
                {swing < 1 && <rect x={x + 6} y={14} width={+(26 * (1 - swing)).toFixed(2)} height={46} rx={2} className="ch-door" />}
                {swing === 0 && <circle cx={x + 27} cy={38} r={1.6} className="ch-knob" />}
                {sc.yours && d === 0 && <path d={`M${x + 19} 5l-5 0 5 6 5 -6z`} className="ch-pick" />}
                <text x={x + 19} y={74} className="ch-label" textAnchor="middle">
                  {d + 1}
                </text>
                <rect x={x + 8} y={+(80 + TALL - bar).toFixed(2)} width={22} height={+bar.toFixed(2)} className="sm-bar" />
                <line x1={x + 6} x2={x + 32} y1={80 + TALL} y2={80 + TALL} className="sm-rule is-five" />
                <text x={x + 19} y={139} className="sm-chance" textAnchor="middle">
                  {show(texts[d])}
                </text>
              </g>
            );
          })}
        </svg>
      );
    },
  };
}
