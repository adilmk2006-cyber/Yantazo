/**
 * Visual regression check (Phase 6b): every visual kind and every block type
 * is rendered from fixed fixtures (`__fixtures__/visuals.json`, collected once
 * from generated puzzles and stored) and its SVG / HTML markup is compared
 * with the stored snapshot, so a later refactor cannot silently change a
 * diagram. A deliberate change is reviewed and accepted with `vitest -u`.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fixtures from './__fixtures__/visuals.json';
import type { Block, Visual } from '../../engine/types';
import { VisualView } from './VisualView';
import { Blocks } from './BlockView';

const data = fixtures as unknown as { visuals: Record<string, { from: string; v: Visual }[]>; blocks: Record<string, { from: string; b: Block }[]> };

/** Pretty-print the markup one tag per line so a snapshot diff points at the changed element. */
const lines = (html: string) => html.replace(/></g, '>\n<');

describe('visual regression: every visual kind', () => {
  it('covers every visual kind the engine can produce', () => {
    expect(Object.keys(data.visuals).sort()).toEqual(
      [
        'ballots',
        'bids',
        'board',
        'bridges',
        'calendar',
        'cells',
        'chance',
        'cipher',
        'clock',
        'code-board',
        'cube',
        'duel',
        'figure',
        'game-tree',
        'gears',
        'graph',
        'hats',
        'heaps',
        'icon-array',
        'illusion',
        'lattice',
        'lights',
        'links',
        'loop',
        'magic',
        'marked',
        'matchsticks',
        'minefield',
        'net',
        'num-triangle',
        'numgrid',
        'obs',
        'paper',
        'path-grid',
        'payoff',
        'persons',
        'pipes',
        'pixels',
        'rankings',
        'roads',
        'scale',
        'stack',
        'sum',
        'text',
        'tokens',
        'venn',
      ].sort(),
    );
  });
  for (const [kind, list] of Object.entries(data.visuals).sort()) {
    list.forEach((f, i) => {
      it(`${kind} #${i + 1} (${f.from})`, () => {
        for (const size of ['sm', 'md'] as const) expect(lines(renderToStaticMarkup(<VisualView v={f.v} size={size} />))).toMatchSnapshot(`${kind}-${i + 1}-${size}`);
      });
    });
  }
});

describe('visual regression: every block type', () => {
  for (const [type, list] of Object.entries(data.blocks).sort()) {
    list.forEach((f, i) => {
      it(`${type} #${i + 1} (${f.from})`, () => {
        expect(lines(renderToStaticMarkup(<Blocks blocks={[f.b]} />))).toMatchSnapshot(`${type}-${i + 1}`);
      });
    });
  }
});
