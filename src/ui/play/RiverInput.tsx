/**
 * The river-crossing workbench (W20). Two banks with everyone on them; pick
 * who goes (toggle buttons on the side where the boat or torch is), press
 * Cross, and the crossing is added to the list. Undo takes back the last
 * crossing. A polite live line says where things stand and names any rule
 * just broken — the rules are stated in the puzzle, so this gives nothing
 * away. Any plan that keeps the rules and gets everyone over within the
 * limit is right.
 */
import { useState } from 'react';
import type { MovesInteraction, PlayerResponse } from '../../engine/types';
import { bankProblem, boatProblem } from '../../engine/curios/river';

interface Props {
  interaction: MovesInteraction;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
}

export function RiverInput({ interaction: it, value, onChange, disabled }: Props) {
  const spec = it.spec;
  const torch = spec.kind === 'torch';
  const moves = value?.type === 'moves' ? value.moves : [];
  const [picked, setPicked] = useState<string[]>([]);
  // replay to find where everyone is
  const far = new Set<string>();
  let boatFar = false;
  let total = 0;
  let broken = '';
  moves.forEach((g, k) => {
    for (const id of g)
      if (boatFar) far.delete(id);
      else far.add(id);
    boatFar = !boatFar;
    total += torch ? Math.max(...g.map((id) => spec.items.find((x) => x.id === id)?.time ?? 0)) : 1;
    if (!broken) {
      const idx = (inFar: boolean) => spec.items.map((x, i) => (far.has(x.id) === inFar ? i : -1)).filter((i) => i >= 0);
      const p = bankProblem(spec, idx(false), 'on the near bank') || bankProblem(spec, idx(true), 'on the far bank');
      if (p) broken = `After crossing ${k + 1}, ${p}.`;
    }
  });
  const here = spec.items.filter((x) => far.has(x.id) === boatFar);
  const groupIdx = picked.map((id) => spec.items.findIndex((x) => x.id === id));
  const why = picked.length ? boatProblem(spec, groupIdx) : '';
  const cross = () => {
    if (!picked.length || why) return;
    onChange({ type: 'moves', moves: [...moves, picked] });
    setPicked([]);
  };
  const undo = () => {
    const next = moves.slice(0, -1);
    onChange(next.length ? { type: 'moves', moves: next } : null);
    setPicked([]);
  };
  const toggle = (id: string) => setPicked((ps) => (ps.includes(id) ? ps.filter((x) => x !== id) : [...ps, id]));
  const done = far.size === spec.items.length;
  const unit = torch ? 'minutes' : 'crossings';
  const bank = (isFar: boolean) => {
    const people = spec.items.filter((x) => far.has(x.id) === isFar);
    const boatHere = boatFar === isFar;
    return (
      <div className={`rv-bank${boatHere ? ' has-boat' : ''}`} role="group" aria-label={`${isFar ? 'Far' : 'Near'} bank${boatHere ? `, with the ${torch ? 'torch' : 'boat'}` : ''}`}>
        <h4>
          {isFar ? 'Far bank' : 'Near bank'}
          {boatHere ? <span className="rv-boat"> — {torch ? 'lantern' : 'boat'} here</span> : null}
        </h4>
        {people.length === 0 && <p className="field-help">Nobody here.</p>}
        <div className="rv-items">
          {people.map((x) => (
            <button
              key={x.id}
              type="button"
              className={`btn rv-item${picked.includes(x.id) ? ' is-picked' : ''}`}
              aria-pressed={picked.includes(x.id)}
              disabled={disabled || !boatHere || done}
              onClick={() => toggle(x.id)}
            >
              {x.name}
              {torch ? ` (${x.time} min)` : ''}
              {picked.includes(x.id) ? ' ✓' : ''}
            </button>
          ))}
        </div>
      </div>
    );
  };
  return (
    <div className="rv-bench">
      <div className="rv-banks">
        {bank(false)}
        <div className="rv-water" aria-hidden="true">
          {torch ? 'bridge' : 'river'}
        </div>
        {bank(true)}
      </div>
      <div className="rv-actions">
        <button type="button" className="btn btn-primary" onClick={cross} disabled={disabled || !picked.length || !!why || done}>
          {torch ? 'Cross the bridge' : 'Cross the river'}
          {picked.length ? ` (${picked.map((id) => spec.items.find((x) => x.id === id)!.name).join(' and ')})` : ''}
        </button>
        <button type="button" className="btn btn-ghost" onClick={undo} disabled={disabled || !moves.length}>
          Undo last crossing
        </button>
      </div>
      <p className="rv-status" aria-live="polite">
        {why
          ? `Not allowed: ${why}.`
          : broken
            ? `${broken} That breaks a rule — undo and try another way.`
            : done
              ? `Everyone is across: ${total} ${unit} (limit ${it.limit}).`
              : `${moves.length} crossing${moves.length === 1 ? '' : 's'} so far${torch ? `, ${total} minutes` : ''}. ${here.length ? `Choose who goes from the ${boatFar ? 'far' : 'near'} bank.` : ''}`}
      </p>
      {moves.length > 0 && (
        <ol className="rv-log" aria-label="Crossings so far">
          {moves.map((g, k) => (
            <li key={k}>
              {k % 2 === 0 ? '→ ' : '← '}
              {g.map((id) => spec.items.find((x) => x.id === id)?.name ?? id).join(' and ')}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
