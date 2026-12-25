/** "Show me" for matrices and sequences: one rule at a time, marked along each row, column or line of panels. */
import type { Figure, Puzzle, Visual } from '../../engine/types';
import { capitalize } from '../../engine/util';
import type { AttrDef, MatrixRule, PanelCtx, SeqRule, Values } from '../../engine/visual/attributes';
import { attrDef, describeMatrixRule, describeSeqRule, maskPositions, renderPanel } from '../../engine/visual/attributes';
import { VisualView } from '../render/VisualView';
import type { Show, ShowFrame } from './types';

interface Hidden {
  ctx: PanelCtx;
  rules: (MatrixRule | SeqRule)[];
  missing?: number;
}
interface Told {
  rule: MatrixRule | SeqRule;
  def: AttrDef;
  /** Explanation step that states it. */
  step: number;
}
/** What is lit up in a picture. */
interface Lit {
  told: number;
  lines: 'rows' | 'cols' | 'all' | null;
  /** Only the line with the missing panel. */
  final: boolean;
}

/** A property's value in a word or two, for the tag under a panel. */
const short = (def: AttrDef, v: number) =>
  def
    .describe(v)
    .replace(/^(pointing|turned) /, '')
    .replace(/^dot at the (.+) position$/, '$1');

/** Which cells of a 3 × 3 pattern are filled, drawn small. */
function MiniMask({ mask }: { mask: number }) {
  return (
    <svg viewBox="0 0 9 9" className="sm-mask" data-mask={mask}>
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={(i % 3) * 3 + 0.3} y={Math.floor(i / 3) * 3 + 0.3} width={2.4} height={2.4} className={maskPositions(mask).includes(i) ? 'is-on' : undefined} />
      ))}
    </svg>
  );
}
const Value = ({ def, v }: { def: AttrDef; v: number }) => (def.name === 'mask' ? <MiniMask mask={v} /> : <>{short(def, v)}</>);

const told = (p: Puzzle, h: Hidden): Told[] =>
  h.rules
    .map((rule) => ({ rule, def: attrDef(rule.attr, h.ctx), step: p.explanation.steps.findIndex((s) => s.startsWith(`${capitalize(attrDef(rule.attr, h.ctx).label)}: `)) }))
    .filter((x) => x.step >= 0)
    .sort((a, b) => a.step - b.step);

const answerFigure = (h: Hidden, at: number): Figure => renderPanel(Object.fromEntries(h.rules.map((r) => [r.attr, r.values[at]])) as Values, h.ctx);
const letterOf = (p: Puzzle) =>
  p.interaction.type === 'choice' && p.answer.type === 'choice' ? (p.interaction.choices.find((c) => c.id === (p.answer as { correct: string }).correct)?.label ?? '') : '';

/** The place of the missing panel: what is known so far, and the finished panel at the end. */
function Gap({ list, at, figure, seen }: { list: Told[]; at: number; figure: Figure | null; seen: number }) {
  if (figure)
    return (
      <div className="sm-answer" style={{ opacity: seen }} data-answer>
        <VisualView v={{ kind: 'figure', figure }} size="md" />
      </div>
    );
  return (
    <div className="sm-gap">
      {list.length === 0 && <span className="sm-q">?</span>}
      <ul>
        {list.map((x) => (
          <li key={x.def.name} data-known={x.def.name}>
            <Value def={x.def} v={x.rule.values[at]} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Closing pictures: what never changes, then all rules together. */
function closing(p: Puzzle): { caption: string; step: number }[] {
  const steps = p.explanation.steps;
  const same = steps.findIndex((s) => s.startsWith('Unchanged throughout: '));
  return [...(same >= 0 ? [{ caption: steps[same], step: same }] : []), { caption: steps[steps.length - 1], step: steps.length - 1 }];
}

export function matrixShow(p: Puzzle): Show | null {
  const h = p.hidden as unknown as Hidden;
  const block = p.display.blocks[0];
  if (block.type !== 'matrix' || block.cols !== 3 || block.cells.length !== 9) return null;
  const cells = block.cells;
  const list = told(p, h);
  const frames: ShowFrame[] = [{ caption: 'The last panel is missing. Take the rules one at a time.', step: 0, state: [] }];
  const lit: Lit[] = [{ told: 0, lines: null, final: false }];
  list.forEach((x, k) => {
    const lines = x.rule.kind === 'col-progression' ? 'cols' : 'rows';
    const statement = describeMatrixRule(x.rule as MatrixRule, x.def);
    frames.push({ caption: `Rule ${k + 1} of ${list.length}, ${lines === 'rows' ? 'along the rows' : 'down the columns'}: ${statement}`, step: x.step, state: [] });
    lit.push({ told: k, lines, final: false });
    const [a, b] = lines === 'rows' ? [6, 7] : [2, 5];
    const value = (i: number) => x.def.describe(x.rule.values[i]);
    const given = x.def.name === 'mask' ? 'Use the first two patterns' : value(a) === value(b) ? `Both panels before the gap show ${value(a)}` : `Before the gap come ${value(a)} and ${value(b)}`;
    frames.push({
      caption: `The last ${lines === 'rows' ? 'row' : 'column'}: ${given}, so the missing panel’s ${x.def.label} is ${value(8)}.`
        .replace(': Both', ': both')
        .replace(': Use', ': use')
        .replace(': Before', ': before'),
      step: x.step,
      state: [],
    });
    lit.push({ told: k + 1, lines, final: true });
  });
  closing(p).forEach((c) => {
    frames.push({ ...c, state: [] });
    lit.push({ told: list.length, lines: null, final: false });
  });
  const figure = answerFigure(h, 8);
  const label = letterOf(p);
  return {
    frames,
    draw: ({ i, t }) => {
      const L = lit[i];
      const now = L.lines ? list[L.final ? L.told - 1 : L.told] : null;
      const end = i === frames.length - 1;
      const bands = !L.lines ? [] : L.final ? [2] : [0, 1, 2];
      return (
        <div className="sm-matrix">
          {cells.map((c, k) => {
            const line = L.lines === 'cols' ? k % 3 : Math.floor(k / 3);
            return (
              <div className="sm-cell" key={k} data-cell={k}>
                {c ? <VisualView v={c as Visual} size="md" /> : <Gap list={list.slice(0, L.final && t < 0.7 ? L.told - 1 : L.told)} at={8} figure={end ? figure : null} seen={t} />}
                {now && c && now.def.name !== 'mask' && bands.includes(line) && (
                  <span className="sm-tag">
                    <Value def={now.def} v={now.rule.values[k]} />
                  </span>
                )}
                {end && !c && <span className="sm-tag">Option {label}</span>}
              </div>
            );
          })}
          <svg viewBox="0 0 300 300" className="sm-bands" preserveAspectRatio="none">
            {bands.map((k) => {
              const len = 296 * t;
              return L.lines === 'cols' ? (
                <rect key={k} x={k * 100 + 2} y={2} width={96} height={len} rx={6} className="sm-band" data-line={`col${k}`} />
              ) : (
                <rect key={k} x={2} y={k * 100 + 2} width={len} height={96} rx={6} className="sm-band" data-line={`row${k}`} />
              );
            })}
          </svg>
        </div>
      );
    },
  };
}

export function sequenceShow(p: Puzzle): Show | null {
  const h = p.hidden as unknown as Hidden;
  const block = p.display.blocks[0];
  if (block.type !== 'sequence' || h.missing === undefined) return null;
  const items = block.items;
  const missing = h.missing;
  const list = told(p, h);
  const frames: ShowFrame[] = [{ caption: `Panel ${missing + 1} is missing. Take the rules one at a time.`, step: 0, state: [] }];
  const lit: number[] = [-1];
  list.forEach((x, k) => {
    frames.push({
      caption: `Rule ${k + 1} of ${list.length}, along the panels: ${describeSeqRule(x.rule as SeqRule, x.def)} For panel ${missing + 1} that means ${x.def.describe(x.rule.values[missing])}.`,
      step: x.step,
      state: [],
    });
    lit.push(k);
  });
  closing(p).forEach((c) => {
    frames.push({ ...c, state: [] });
    lit.push(-1);
  });
  const figure = answerFigure(h, missing);
  const label = letterOf(p);
  return {
    frames,
    draw: ({ i, t }) => {
      const now = lit[i] >= 0 ? list[lit[i]] : null;
      const end = i === frames.length - 1;
      // the light travels from panel to panel
      const reached = now ? Math.round(t * items.length) : 0;
      const known = i === 0 ? 0 : now ? lit[i] + (reached > missing ? 1 : 0) : list.length;
      return (
        <div className="sm-row">
          {items.map((c, k) => (
            <div className={`sm-cell${now && k < reached ? ' is-lit' : ''}`} key={k} data-cell={k}>
              {c ? <VisualView v={c as Visual} size="sm" /> : <Gap list={list.slice(0, known)} at={missing} figure={end ? figure : null} seen={t} />}
              {now && c && k < reached && now.def.name !== 'mask' && (
                <span className="sm-tag">
                  <Value def={now.def} v={now.rule.values[k]} />
                </span>
              )}
              {end && !c ? <span className="sm-tag">Option {label}</span> : !now || k >= reached || !c || now.def.name === 'mask' ? <span className="sm-tag is-index">{k + 1}</span> : null}
            </div>
          ))}
        </div>
      );
    },
  };
}
