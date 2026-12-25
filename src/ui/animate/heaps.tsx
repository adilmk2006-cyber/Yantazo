/** "Show me" for take-away games: the theory line by line, the winning move, and a sample game to the end. */
import type { Game, Move } from '../../engine/games/nim';
import { apply, binary, heapsText, LETTERS, moves, moveText, nimSum, refutation, SKINS, winningMoves, wythoffPairs } from '../../engine/games/nim';
import type { HeapsVisual, Puzzle } from '../../engine/types';
import { listJoin } from '../../engine/util';
import { HeapItem, STEP } from '../render/HeapsView';
import type { Show, ShowFrame } from './types';

interface Hidden {
  variant: Game['variant'];
  k?: number;
  heaps: number[];
  question: 'move' | 'count' | 'who';
  first: boolean;
}
interface Scene {
  heaps: number[];
  /** Being taken in this picture. */
  move: Move | null;
  /** How many of the notes are written. */
  notes: number;
  /** Winning moves written beside the heaps. */
  good: Move[];
}
/** Rounds of the sample game that are shown. */
const ROUNDS = 4;

export function nimShow(p: Puzzle): Show | null {
  const h = p.hidden as unknown as Hidden;
  const block = p.display.blocks[0];
  if (block.type !== 'visual' || block.visual.kind !== 'heaps') return null;
  const { skin } = block.visual;
  const s = SKINS.find((x) => x.key === skin)!;
  const g: Game = { variant: h.variant, k: h.k };
  const n = h.heaps.length;
  const steps = p.explanation.steps;
  const good = winningMoves(g, h.heaps);
  const text = (m: Move) => moveText(m, s, n);
  const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  /** The first explanation step after the theory. */
  const T = h.question === 'count' ? steps.indexOf('The winning moves:') : steps.length - 2;
  if (T < 1) return null;

  // the working beside the heaps, one line for each step of theory after the first
  const width = Math.max(...h.heaps, 1).toString(2).length;
  const m1 = (h.k ?? 0) + 1;
  const pairs = h.variant === 'wythoff' ? wythoffPairs(Math.max(...h.heaps) + 2).slice(0, 6) : [];
  const sums = (heaps: number[]): string[] => {
    if (h.variant === 'nim' || h.variant === 'misere') return [...heaps.map((x, i) => `${n > 1 ? `${LETTERS[i]}  ` : ''}${binary(x, width)}`), `=  ${binary(nimSum(heaps), width)}`];
    if (h.variant === 'wythoff') return [];
    return n === 1
      ? [`${heaps[0]} = ${m1} × ${Math.floor(heaps[0] / m1)} + ${heaps[0] % m1}`]
      : [...heaps.map((x, i) => `${LETTERS[i]}  ${x} → ${x % m1}`), `nim-sum ${nimSum(heaps.map((x) => x % m1))}`];
  };
  const lines = sums(h.heaps).length;

  const scenes: Scene[] = [];
  const frames: ShowFrame[] = [];
  const add = (caption: string, step: number, scene: Partial<Scene>) => {
    frames.push({ caption, step, state: [] });
    scenes.push({ heaps: h.heaps, move: null, notes: lines, good: [], ...scene });
  };
  add(
    `${n === 1 ? `One ${s.heap} of ${h.heaps[0]} ${s.items}` : `${listJoin(h.heaps.map((x, i) => `${LETTERS[i]} has ${x}`))}`}. ${h.question === 'who' ? 'Who can force a win?' : 'You move first.'}`,
    0,
    { notes: 0 },
  );
  add(steps[0], 0, { notes: 0 });
  // several piles are worked out in one step, so all their sums come together
  const say = (k: number) => (h.variant === 'subtract' ? steps[k] : k === T - 1 ? `Add them without carrying: ${steps[k]}.` : `In binary, ${steps[k]}.`);
  for (let k = 1; k < T; k++) add(say(k), k, { notes: h.variant === 'subtract' ? lines : k });

  const [me, you] = h.question === 'who' ? (h.first ? ['The first player', 'the second player'] : ['The second player', 'the first player']) : ['You', 'your opponent'];
  // after your move it is the other player who has to take the last counter
  const turn = (line: string) => line.replace('so you are forced', 'so the other player is forced');
  if (good.length) (h.question === 'count' ? good : good.slice(0, 1)).forEach((m, k) => add(turn(steps[h.question === 'count' ? T + 1 + k : T]), h.question === 'count' ? T + 1 + k : T, { move: m }));
  else add(steps[T], T, {});

  // a sample game: the loser takes as much as possible, the winner answers
  const tail = steps.length - 1;
  let now = good.length ? apply(h.heaps, good[0]) : h.heaps;
  const over = () => now.every((x) => x === 0);
  if (h.question === 'count' && !over()) add(`Take the first of them, and play on. This leaves ${heapsText(now)}.`, tail, { heaps: now });
  for (let r = 0; r < ROUNDS && !over(); r++) {
    const theirs = moves(g, now).sort((a, b) => b.take - a.take || a.from.length - b.from.length || a.from[0] - b.from[0])[0];
    add(`${r === 0 ? 'For example, ' : 'Then '}${you} may ${lower(text(theirs))}.`, tail, { heaps: now, move: theirs });
    now = apply(now, theirs);
    if (over()) {
      // misère play: whoever takes the last one loses
      add(`That was the last ${s.item}, so ${lower(me)} ${me === 'You' ? 'win' : 'wins'}.`, tail, { heaps: now });
      break;
    }
    const reply = refutation(g, now)!;
    const left = apply(now, reply);
    const done = left.every((x) => x === 0);
    add(
      `${me} can answer: ${lower(text(reply))}.${done ? ` That is the last ${s.item}${g.variant === 'misere' ? '.' : `, and it wins.`}` : ` This leaves ${heapsText(left)}, a losing position again.`}`,
      tail,
      { heaps: now, move: reply },
    );
    now = left;
  }
  add(`${over() ? '' : 'It goes on like this to the end. '}The answer: ${p.explanation.answer}`, tail, { good: h.question === 'count' ? good : good.slice(0, 1) });

  const widest = Math.max(...h.heaps, 1);
  const W = 60 + widest * STEP + 14;
  const rowH = 38;
  const taken = (m: Move | null, i: number) => (m?.from.includes(i) ? m.take : 0);
  return {
    frames,
    draw: ({ i, t }) => {
      const sc = scenes[i];
      const last = i === frames.length - 1;
      // the sums follow the heaps, so each winning move is seen to bring them to nothing
      const at = sc.move && t >= 0.5 ? apply(sc.heaps, sc.move) : sc.heaps;
      // with single counters only, the nim-sum is no longer what counts in misère play
      const bare = h.variant === 'misere' && i > T && at.every((x) => x <= 1);
      const single = last && sc.good.length === 1 ? sc.good[0] : null;
      return (
        <div className="sm-walk">
          <svg viewBox={`0 0 ${W} ${n * rowH + 10}`} className="sm-svg sm-heaps" style={{ maxWidth: `${Math.min(W * 1.15, 560)}px` }}>
            {sc.heaps.map((x, k) => {
              const gone = taken(sc.move ?? single, k);
              return (
                <g key={k} transform={`translate(0 ${k * rowH + 25})`} data-heap={k} data-left={x - (t >= 1 ? taken(sc.move, k) : 0)}>
                  {n > 1 && (
                    <text x={8} y={5} className="hp-label">
                      {LETTERS[k]}
                    </text>
                  )}
                  {Array.from({ length: x }, (_, c) => {
                    const cx = 44 + c * STEP;
                    if (c < x - gone) return <HeapItem key={c} skin={skin as HeapsVisual['skin']} x={cx} gone={false} />;
                    // what is taken lifts off and leaves a crossed outline
                    return (
                      <g key={c}>
                        <g opacity={+t.toFixed(3)}>
                          <HeapItem skin={skin as HeapsVisual['skin']} x={cx} gone />
                        </g>
                        {t < 1 && (
                          <g opacity={+(1 - t).toFixed(3)} transform={`translate(${(10 * t).toFixed(2)} ${(-16 * t).toFixed(2)})`}>
                            <HeapItem skin={skin as HeapsVisual['skin']} x={cx} gone={false} />
                          </g>
                        )}
                      </g>
                    );
                  })}
                  {x === 0 && (
                    <text x={44} y={5} className="hp-empty">
                      empty
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {(sc.notes > 0 && !bare) || pairs.length || sc.good.length ? (
            <ul className={`sm-notes${sc.good.length ? '' : ' is-sums'}`}>
              {sc.good.length
                ? sc.good.map((m) => (
                    <li key={text(m)} data-winning={`${m.from.join('+')}:${m.take}`}>
                      {text(m)}
                    </li>
                  ))
                : pairs.length
                  ? pairs.map(([a, b]) => {
                      const here = Math.min(...at) === a && Math.max(...at) === b;
                      return (
                        <li key={a} className={here ? 'is-now' : undefined}>
                          ({a}, {b}){here ? ' ←' : ''}
                        </li>
                      );
                    })
                  : sums(at)
                      .slice(0, sc.notes)
                      .map((x, k, all) => (
                        <li key={k} className={k === all.length - 1 && (i <= T || sc.move) ? 'is-now' : undefined}>
                          {x}
                        </li>
                      ))}
            </ul>
          ) : null}
        </div>
      );
    },
  };
}
