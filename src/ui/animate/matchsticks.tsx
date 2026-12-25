/** "Show me" for matchstick equations: the one stick lifts, moves and lands. */
import type { Puzzle } from '../../engine/types';
import type { StickLine } from '../render/VisualView';
import { matchWidth, Stick, stickLines } from '../render/VisualView';
import type { Show } from './types';

const same = (a: StickLine, b: StickLine) => a.every((v, i) => v === b[i]);
const pretty = (s: string) => s.replace('-', ' − ').replace('+', ' + ').replace('=', ' = ');

export function matchstickShow(p: Puzzle): Show | null {
  const { shown, solution } = p.hidden as unknown as { shown: string; solution: string };
  const before = stickLines(shown);
  const after = stickLines(solution);
  const from = before.filter((a) => !after.some((b) => same(a, b)));
  const to = after.filter((a) => !before.some((b) => same(a, b)));
  if (from.length !== 1 || to.length !== 1) return null;
  const still = before.filter((a) => a !== from[0]);
  const label = p.interaction.type === 'choice' && p.answer.type === 'choice' ? p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)?.label : '';

  const middle = ([a, b, c, d]: StickLine) => [(a + c) / 2, (b + d) / 2];
  const angle = ([a, b, c, d]: StickLine) => (Math.atan2(d - b, c - a) * 180) / Math.PI;
  const length = ([a, b, c, d]: StickLine) => Math.hypot(c - a, d - b);
  const [m0, m1] = [middle(from[0]), middle(to[0])];
  // a stick is lit red at one end, so it may turn at most a quarter
  const turn = angle(to[0]) - angle(from[0]);
  return {
    frames: [
      { caption: `The equation as given: ${pretty(shown)}. It uses ${before.length} sticks, and it is false.`, step: 0, state: [0, 0] },
      { caption: 'This is the stick to move. It lifts off the table.', step: 1, state: [1, 0] },
      { caption: `${p.explanation.steps[1]}`, step: 1, state: [1, 1] },
      { caption: `Put it down. Now it reads ${pretty(solution)}, which is true. That is option ${label}.`, step: 2, state: [0, 1] },
    ],
    draw: ({ i, state: [lift, go] }) => {
      const cx = m0[0] + (m1[0] - m0[0]) * go;
      const cy = m0[1] + (m1[1] - m0[1]) * go - 9 * lift - 10 * Math.sin(go * Math.PI);
      const a = ((angle(from[0]) + turn * go) * Math.PI) / 180;
      const r = (length(from[0]) + (length(to[0]) - length(from[0])) * go) / 2;
      const [dx, dy] = [Math.cos(a) * r, Math.sin(a) * r];
      return (
        <svg viewBox={`-4 -22 ${matchWidth(shown)} 82`} className="sm-svg sm-match">
          {still.map((s, k) => (
            <Stick key={k} x1={s[0]} y1={s[1]} x2={s[2]} y2={s[3]} />
          ))}
          {i > 1 && <line x1={from[0][0]} y1={from[0][1]} x2={from[0][2]} y2={from[0][3]} className="sm-was" />}
          <g className={i > 0 ? 'sm-moved' : undefined} data-live>
            <Stick x1={+(cx - dx).toFixed(2)} y1={+(cy - dy).toFixed(2)} x2={+(cx + dx).toFixed(2)} y2={+(cy + dy).toFixed(2)} />
          </g>
        </svg>
      );
    },
  };
}
