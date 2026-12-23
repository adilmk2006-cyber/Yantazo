/**
 * A balance to experiment with after a counterfeit-coin puzzle (W19): put
 * each coin on the left pan, the right pan or off the scale, choose which
 * coin is fake and whether it is heavy or light, and see the result. Every
 * control is a button or a select; the result is announced politely.
 */
import { useState } from 'react';
import { ScaleView } from '../render/ScaleView';

type Place = 'off' | 'left' | 'right';

export function ScaleSandbox({ coins, fake, known }: { coins: number; fake: { coin: number; heavy: boolean }; known?: 'heavy' | 'light' }) {
  const [place, setPlace] = useState<Place[]>(() => Array(coins).fill('off'));
  const [fakeCoin, setFakeCoin] = useState(fake.coin);
  const [heavy, setHeavy] = useState(fake.heavy);
  const left = place.map((p, i) => (p === 'left' ? i + 1 : 0)).filter(Boolean);
  const right = place.map((p, i) => (p === 'right' ? i + 1 : 0)).filter(Boolean);
  const weight = (cs: number[]) => cs.reduce((s, c) => s + (c === fakeCoin ? (heavy ? 11 : 9) : 10), 0);
  const diff = weight(left) - weight(right);
  const tilt = diff > 0 ? 'left' : diff < 0 ? 'right' : 'level';
  const cycle = (i: number) => setPlace((ps) => ps.map((p, k) => (k === i ? (p === 'off' ? 'left' : p === 'left' ? 'right' : 'off') : p)));
  const said = tilt === 'level' ? 'The pans balance.' : tilt === 'left' ? 'The left pan goes down.' : 'The right pan goes down.';
  return (
    <section className="scale-sandbox" aria-labelledby="sandbox-h">
      <h4 id="sandbox-h">Try it on the scale</h4>
      <p className="field-help">Tap a coin to move it: off → left pan → right pan → off. Then choose the fake coin to test any idea.</p>
      <div className="sb-controls">
        <label>
          Fake coin{' '}
          <select value={fakeCoin} onChange={(e) => setFakeCoin(Number(e.target.value))}>
            {Array.from({ length: coins }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
        <label>
          It is{' '}
          <select value={heavy ? 'heavy' : 'light'} onChange={(e) => setHeavy(e.target.value === 'heavy')} disabled={!!known}>
            <option value="heavy">heavier</option>
            <option value="light">lighter</option>
          </select>
        </label>
      </div>
      <div className="sb-coins" role="group" aria-label="Coins">
        {place.map((p, i) => (
          <button key={i} type="button" className={`btn sb-coin is-${p}`} aria-label={`Coin ${i + 1}: ${p === 'off' ? 'off the scale' : `on the ${p} pan`}`} onClick={() => cycle(i)}>
            {i + 1}
            <span className="sb-where" aria-hidden="true">
              {p === 'off' ? '·' : p === 'left' ? 'L' : 'R'}
            </span>
          </button>
        ))}
        <button type="button" className="btn btn-ghost" onClick={() => setPlace(Array(coins).fill('off'))}>
          Clear the pans
        </button>
      </div>
      <ScaleView v={{ kind: 'scale', left, right, tilt }} />
      <p className="sb-result" aria-live="polite">
        {left.length !== right.length && (left.length || right.length) ? `${left.length} against ${right.length} coins — unequal numbers. ` : ''}
        {said}
      </p>
    </section>
  );
}
