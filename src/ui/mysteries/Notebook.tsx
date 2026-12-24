/**
 * Phase 7: the means / motive / opportunity notebook. It fills itself from
 * the evidence the player has examined (and the interviews they have held):
 * nothing is shown that the player has not found. Each cell says what is
 * known in words and with a mark — ✓ shown, ✗ ruled out, ? not yet known.
 */
import type { Fact, MysteryCase } from '../../mysteries/types';
import { toMinutes, uncovered } from '../../mysteries/verify';
import type { CaseProgress } from '../../state/stores';
import { Portrait } from './Portrait';

type Mark = 'yes' | 'no' | 'unknown';
const MARK: Record<Mark, string> = { yes: '✓', no: '✗', unknown: '?' };
const hhmm = (min: number) => `${String(Math.floor((min % 1440) / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

function Cell({ mark, children }: { mark: Mark; children: React.ReactNode }) {
  return (
    <td className={`nb-cell nb-${mark}`}>
      <span className="nb-mark" aria-hidden="true">
        {MARK[mark]}
      </span>
      <span className="sr-only">{mark === 'yes' ? 'Shown: ' : mark === 'no' ? 'Ruled out: ' : 'Not yet known: '}</span>
      {children}
    </td>
  );
}

export function Notebook({ c, prog }: { c: MysteryCase; prog: CaseProgress }) {
  const code = (id: string) => `E${c.evidence.findIndex((e) => e.id === id) + 1}`;
  const m = (t: string) => toMinutes(t, c.crossesMidnight);
  const facts = c.evidence.filter((e) => prog.inspected.includes(e.id)).flatMap((e) => e.facts.map((f) => ({ id: e.id, f })));
  const windows = facts.filter((x): x is { id: string; f: Extract<Fact, { t: 'window' }> } => x.f.t === 'window');
  const win: [number, number] | null = windows.length ? windows.reduce<[number, number]>((w, x) => [Math.max(w[0], m(x.f.from)), Math.min(w[1], m(x.f.to))], [-Infinity, Infinity]) : null;
  return (
    <section className="panel notebook" aria-labelledby="nb-h">
      <h2 id="nb-h">Means, motive and opportunity</h2>
      <p className="muted small">
        This notebook fills itself as you examine evidence and interview suspects. It shows what you have found, not what is true: an empty cell means you have not found out yet.
      </p>
      <p className="nb-window">
        <strong>The time of the crime:</strong>{' '}
        {win ? (
          <>
            between {hhmm(win[0])} and {hhmm(win[1])} <span className="muted small">({windows.map((x) => code(x.id)).join(', ')})</span>
          </>
        ) : (
          <span className="muted">not fixed yet — look for forensic evidence or a last sighting.</span>
        )}
      </p>
      <div className="nb-scroll" tabIndex={0} role="group" aria-label="Notebook table (scrolls sideways on small screens)">
        <table className="nb-table">
          <thead>
            <tr>
              <th scope="col">Suspect</th>
              <th scope="col">Means</th>
              <th scope="col">Motive</th>
              <th scope="col">Opportunity</th>
            </tr>
          </thead>
          <tbody>
            {c.suspects.map((s) => {
              const mine = facts.filter((x) => 'who' in x.f && x.f.who === s.id);
              const means = mine.filter((x): x is { id: string; f: Extract<Fact, { t: 'means' }> } => x.f.t === 'means');
              const access = mine.filter((x): x is { id: string; f: Extract<Fact, { t: 'access' }> } => x.f.t === 'access' && !x.f.value);
              const away = mine.filter((x): x is { id: string; f: Extract<Fact, { t: 'elsewhere' }> } => x.f.t === 'elsewhere');
              const seen = mine.filter((x): x is { id: string; f: Extract<Fact, { t: 'seen' }> } => x.f.t === 'seen');
              const gaps = win
                ? uncovered(
                    win,
                    away.map((x) => [m(x.f.from), m(x.f.to)] as [number, number]),
                  )
                : [];
              const meansMark: Mark = !means.length ? 'unknown' : means.every((x) => x.f.value) ? 'yes' : 'no';
              const oppMark: Mark = access.length ? 'no' : !win ? 'unknown' : gaps.length ? (seen.length ? 'yes' : 'unknown') : 'no';
              return (
                <tr key={s.id}>
                  <th scope="row">
                    <span className="nb-who">
                      <Portrait p={s.portrait} size={32} label="" /> {s.name}
                    </span>
                  </th>
                  <Cell mark={meansMark}>
                    {means.length ? (
                      means.map((x) => (
                        <span key={x.id} className="nb-line">
                          {x.f.value ? 'Could have' : 'Could not have'}: {x.f.note} <span className="muted small">({code(x.id)})</span>
                        </span>
                      ))
                    ) : (
                      <span className="muted">No evidence yet</span>
                    )}
                  </Cell>
                  <Cell mark={prog.interviewed.includes(s.id) ? 'yes' : 'unknown'}>{prog.interviewed.includes(s.id) ? s.motive : <span className="muted">Interview them to find out</span>}</Cell>
                  <Cell mark={oppMark}>
                    {access.map((x) => (
                      <span key={x.id} className="nb-line">
                        Could not reach the scene: {x.f.note} <span className="muted small">({code(x.id)})</span>
                      </span>
                    ))}
                    {seen.map((x) => (
                      <span key={x.id} className="nb-line">
                        Seen at {x.f.where}, {x.f.from}–{x.f.to} <span className="muted small">({code(x.id)})</span>
                      </span>
                    ))}
                    {away.map((x) => (
                      <span key={x.id} className="nb-line">
                        Verified at {x.f.where}, {x.f.from}–{x.f.to} <span className="muted small">({code(x.id)})</span>
                      </span>
                    ))}
                    {win && !access.length && (
                      <span className="nb-line">
                        {gaps.length ? <>Unaccounted for: {gaps.map(([a, b]) => `${hhmm(a)}–${hhmm(b)}`).join(', ')}</> : <>Accounted for throughout the time of the crime</>}
                      </span>
                    )}
                    {!win && !mine.length && <span className="muted">Nothing yet</span>}
                  </Cell>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
