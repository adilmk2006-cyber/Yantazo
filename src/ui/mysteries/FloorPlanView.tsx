/**
 * Phase 7: a floor plan for cases built on where people were. Rooms are
 * drawn to scale; the scene is marked; people are placed by what the
 * examined evidence establishes (filled tokens) and by what they claim
 * (hollow tokens), at a moment the player picks. A list gives the same
 * information in words.
 */
import { useMemo, useState } from 'react';
import type { MysteryCase } from '../../mysteries/types';
import { toMinutes } from '../../mysteries/verify';
import type { CaseProgress } from '../../state/stores';
import { heardStatements } from './format';

interface Placement {
  who: string;
  room: string;
  from: string;
  to: string;
  kind: 'established' | 'claimed';
  source: string;
}

/** A room's name in lines that fit its width (about 6.5 units a letter), clear of the SCENE mark. */
export function roomLines(name: string, width: number, scene: boolean): string[] {
  const fits = Math.max(6, Math.floor((width - 12 - (scene ? 46 : 0)) / 6.5));
  const lines: string[] = [];
  for (const word of name.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= fits) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

export function FloorPlanView({ c, prog }: { c: MysteryCase; prog: CaseProgress }) {
  const plan = c.floorPlan!;
  const m = (t: string) => toMinutes(t, c.crossesMidnight);
  const heard = heardStatements(c, prog);
  const placements = useMemo<Placement[]>(() => {
    const out: Placement[] = [];
    for (const e of c.evidence) {
      if (!prog.inspected.includes(e.id)) continue;
      const code = `E${c.evidence.indexOf(e) + 1}`;
      for (const f of e.facts)
        if ((f.t === 'elsewhere' || f.t === 'seen') && plan.places[f.where]) out.push({ who: f.who, room: plan.places[f.where], from: f.from, to: f.to, kind: 'established', source: code });
    }
    for (const s of c.suspects)
      for (const x of s.statements)
        if (heard.has(x.id) && x.claim?.t === 'whereabouts' && plan.places[x.claim.where])
          out.push({ who: x.claim.who, room: plan.places[x.claim.where], from: x.claim.from, to: x.claim.to, kind: 'claimed', source: `${s.name.split(' ')[0]}’s word` });
    return out;
  }, [c, prog.inspected, heard, plan.places]);
  const times = [...new Set(placements.flatMap((p) => [p.from, p.to]))].sort((a, b) => m(a) - m(b));
  const [at, setAt] = useState<string>('');
  const shown = at ? placements.filter((p) => m(p.from) <= m(at) && m(at) <= m(p.to)) : placements;
  const name = (id: string) => c.suspects.find((s) => s.id === id)?.name ?? id;
  const initials = (id: string) =>
    name(id)
      .split(' ')
      .filter((w) => /^[A-Z]/.test(w) && !/^(Dr|Mr|Mrs|Ms|Sir|Lady)$/.test(w))
      .map((w) => w[0])
      .join('')
      .slice(0, 2);
  return (
    <section className="panel floor-plan" aria-labelledby="fp-h">
      <h2 id="fp-h">Floor plan</h2>
      <p className="muted small">Filled markers are where examined evidence places someone; hollow markers are where people say they were. Pick a moment to see who was where.</p>
      <label className="field fp-time">
        <span className="field-label">At</span>
        <select value={at} onChange={(e) => setAt(e.target.value)}>
          <option value="">Any time</option>
          {times.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <div className="fp-scroll" tabIndex={0} role="group" aria-label="Floor plan drawing (scrolls sideways on small screens)">
        <svg
          className="fp-svg"
          viewBox={`-4 -4 ${plan.width + 8} ${plan.height + 8}`}
          role="img"
          aria-label={`Plan of ${c.setting}: ${plan.rooms.map((r) => r.name).join(', ')}. The scene is the ${plan.rooms.find((r) => r.id === plan.scene)?.name}.`}
        >
          {plan.rooms.map((r) => {
            const here = shown.filter((p) => p.room === r.id);
            const label = roomLines(r.name, r.w, r.id === plan.scene);
            const drop = (label.length - 1) * 13;
            return (
              <g key={r.id} className={`fp-room${r.id === plan.scene ? ' is-scene' : ''}`}>
                <rect x={r.x} y={r.y} width={r.w} height={r.h} />
                <text className="fp-name">
                  {label.map((line, i) => (
                    <tspan key={line} x={r.x + 6} y={r.y + 14 + i * 13}>
                      {i < label.length - 1 ? `${line} ` : line}
                    </tspan>
                  ))}
                </text>
                {r.id === plan.scene && (
                  <text x={r.x + r.w - 6} y={r.y + 14} textAnchor="end" className="fp-scene">
                    SCENE
                  </text>
                )}
                {here.map((p, i) => {
                  const per = Math.max(1, Math.floor((r.w - 12) / 26));
                  const cx = r.x + 18 + (i % per) * 26;
                  const cy = r.y + 34 + drop + Math.floor(i / per) * 26;
                  return (
                    <g key={`${p.who}-${p.source}-${i}`} className={`fp-token is-${p.kind}`}>
                      <circle cx={cx} cy={cy} r="10" />
                      <text x={cx} y={cy + 3.5} textAnchor="middle">
                        {initials(p.who)}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <h3>Who was where{at ? ` at ${at}` : ''}</h3>
      {shown.length === 0 ? (
        <p className="muted">{placements.length ? 'Nobody is placed at that moment by what you have found.' : 'Examine evidence and interview suspects to place people on the plan.'}</p>
      ) : (
        <ul className="fp-list">
          {plan.rooms
            .filter((r) => shown.some((p) => p.room === r.id))
            .map((r) => (
              <li key={r.id}>
                <strong>{r.name}:</strong>{' '}
                {shown
                  .filter((p) => p.room === r.id)
                  .map((p) => `${name(p.who)} ${p.from}–${p.to} (${p.kind === 'established' ? p.source : p.source})`)
                  .join('; ')}
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
