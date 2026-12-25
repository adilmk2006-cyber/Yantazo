/**
 * Investigation interface for one authored case (Phase 6c: the detective
 * archive): a briefing that opens like a case file, suspect files with large
 * procedural portraits, an evidence room with a treatment per kind of
 * evidence, the investigation board (a corkboard: pick a statement and a
 * piece of evidence, a string joins them, test the pair), a timeline rail,
 * a three-step accusation and — only after solving or giving up — the case
 * completion. Spoiler rule: nothing before the solution names the culprit,
 * the method or the key evidence.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { caseById, CASES } from '../../mysteries/cases';
import type { Evidence, Fact, MysteryCase, Suspect } from '../../mysteries/types';
import { toMinutes } from '../../mysteries/verify';
import { DIFFICULTY_NAMES } from '../../engine/types';
import type { Accusation, CaseProgress } from '../../state/stores';
import { emptyCaseProgress } from '../../state/stores';
import { useGame } from '../GameContext';
import { playSound } from '../sound';
import { href } from '../router';
import { Icon } from '../components/Icon';
import { TierBadge } from '../components/TierBadge';
import { Dialog } from '../primitives';
import { CaseCover } from '../art/CaseCover';
import { NARROW, useMediaQuery, useReducedMotion } from '../hooks';
import { Portrait } from './Portrait';
import { caseStatus } from './caseStatus';
import { useMysteryLook } from './look';
import { FORMAT_INFO, culpritCorrect, culpritGiven, culpritLabel, formatOf, foundEvidence, heardStatements } from './format';
import { Notebook } from './Notebook';
import { FloorPlanView } from './FloorPlanView';

type Tab = 'briefing' | 'suspects' | 'evidence' | 'board' | 'notebook' | 'plan' | 'timeline' | 'accuse' | 'solution';
type Update = (fn: (p: CaseProgress) => CaseProgress) => void;

const KIND_LABEL: Record<Evidence['kind'], string> = {
  physical: 'Physical',
  document: 'Document',
  forensic: 'Forensic',
  testimony: 'Testimony',
  record: 'Record',
  photo: 'Photo / video',
};
const KIND_ICON: Record<Evidence['kind'], string> = {
  physical: 'pin',
  document: 'note',
  forensic: 'eye',
  testimony: 'user',
  record: 'history',
  photo: 'star',
};

const evCode = (c: MysteryCase, id: string) => `E${c.evidence.findIndex((e) => e.id === id) + 1}`;

/** Says what has just been found: an item examined for the first time, or one that turned up because of something heard. */
function EvidenceNews({ c, prog }: { c: MysteryCase; prog: CaseProgress }) {
  const found = [...foundEvidence(c, prog)];
  const before = useRef({ found, seen: prog.inspected });
  const [news, setNews] = useState('');
  useEffect(() => {
    const was = before.current;
    before.current = { found, seen: prog.inspected };
    const name = (id: string) => `${evCode(c, id)}, ${c.evidence.find((e) => e.id === id)?.title}`;
    const turnedUp = found.filter((id) => !was.found.includes(id));
    const examined = prog.inspected.filter((id) => !was.seen.includes(id));
    if (!turnedUp.length && !examined.length) return;
    playSound('evidence');
    setNews(
      [
        ...examined.map((id) => `Examined ${name(id)}. ${prog.inspected.length} of ${found.length} items examined.`),
        ...turnedUp.map((id) => `New evidence has turned up: ${name(id)}. It is on the Evidence tab.`),
      ].join(' '),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what is found or examined matters
  }, [found.join(), prog.inspected.join()]);
  return (
    <span className="sr-only" aria-live="polite">
      {news}
    </span>
  );
}

export default function CaseScreen({ caseId }: { caseId: string }) {
  const c = caseById(caseId);
  const game = useGame();
  const [tab, setTab] = useState<Tab>('briefing');
  const look = useMysteryLook();
  if (!c)
    return (
      <div className={`screen narrow${look}`}>
        <h1>Case not found</h1>
        <a href={href('/mysteries')}>Back to the case files</a>
      </div>
    );
  const prog = game.cases[c.id] ?? emptyCaseProgress();
  const update: Update = (fn) => game.updateCase(c.id, fn);
  const closed = prog.solved || prog.revealed;
  const tabs: { id: Tab; label: string; icon: string; badge?: string }[] = [
    { id: 'briefing', label: 'Briefing', icon: 'note' },
    { id: 'suspects', label: 'Suspects', icon: 'user', badge: `${prog.interviewed.length}/${c.suspects.length}` },
    { id: 'evidence', label: 'Evidence', icon: 'pin', badge: `${prog.inspected.length}/${c.evidence.length}` },
    { id: 'board', label: 'Board', icon: 'link', badge: `${prog.contradictions.length}` },
    { id: 'notebook', label: 'Notebook', icon: 'note' },
    ...(c.floorPlan ? [{ id: 'plan' as Tab, label: 'Floor plan', icon: 'home' }] : []),
    { id: 'timeline', label: 'Timeline', icon: 'clock' },
    { id: 'accuse', label: 'Accuse', icon: 'scale' },
    ...(closed && !prog.replaying ? [{ id: 'solution' as Tab, label: 'Solution', icon: 'unlock' }] : []),
  ];
  const st = caseStatus(prog);
  const number = CASES.findIndex((x) => x.id === c.id) + 1;

  return (
    <div className={`screen case-screen${look}`}>
      <EvidenceNews key={c.id} c={c} prog={prog} />
      <a className="back-link" href={href('/mysteries')}>
        <Icon name="back" /> All cases
      </a>
      <header className="case-header">
        <div>
          <p className="eyebrow">
            Case file {String(number).padStart(2, '0')} · {c.setting}
          </p>
          <h1>{c.title}</h1>
          <p className="case-subtitle">{c.subtitle}</p>
        </div>
        <div className="case-closed">
          <TierBadge d={c.difficulty} />
          <span className={`case-status-tag tag-${st.key}`}>
            <Icon name={st.icon} size={14} /> {st.label}
          </span>
          {closed && !prog.replaying && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                update((p) => ({ ...p, inspected: [], interviewed: [], contradictions: [], board: [], timelinePlaced: {}, replaying: true, replays: p.replays + 1 }));
                setTab('briefing');
              }}
            >
              <Icon name="restart" /> Replay case
            </button>
          )}
        </div>
      </header>
      {prog.replaying && <p className="banner banner-info">Replay: your original first-accusation result is kept; this run is recorded separately.</p>}

      <div className="tabs case-tabs" role="tablist" aria-label="Investigation">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`tab${tab === t.id ? ' is-on' : ''}`} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={16} /> {t.label}
            {t.badge && <span className="tab-badge">{t.badge}</span>}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="case-panel">
        {tab === 'briefing' && <Briefing c={c} number={number} onStart={() => setTab('suspects')} />}
        {tab === 'suspects' && <Suspects c={c} prog={prog} update={update} />}
        {tab === 'evidence' && <EvidenceRoom c={c} prog={prog} update={update} />}
        {tab === 'board' && <Board c={c} prog={prog} update={update} />}
        {tab === 'notebook' && <Notebook c={c} prog={prog} />}
        {tab === 'plan' && c.floorPlan && <FloorPlanView c={c} prog={prog} />}
        {tab === 'timeline' && <Timeline c={c} prog={prog} />}
        {tab === 'accuse' && <Accuse c={c} prog={prog} update={update} onSolution={() => setTab('solution')} />}
        {tab === 'solution' && <Solution c={c} prog={prog} />}
      </div>
    </div>
  );
}

/* ---------------- briefing: a case file ---------------- */

function Briefing({ c, number, onStart }: { c: MysteryCase; number: number; onStart(): void }) {
  return (
    <div className="briefing case-folder">
      <div className="folder-tab" aria-hidden="true">
        File {String(number).padStart(2, '0')}
      </div>
      <div className="folder-sheet">
        <div className="file-stamp" aria-hidden="true">
          Case file · Open
        </div>
        <div className="briefing-grid">
          <figure className="scene-plate">
            <CaseCover id={c.id} />
            <figcaption>{c.setting}</figcaption>
          </figure>
          <section className="victim-card" aria-labelledby="victim-h">
            <h2 id="victim-h">The victim</h2>
            <p className="victim-name">{c.victim.name}</p>
            <p>{c.victim.description}</p>
            <p className="muted">{c.victim.found}</p>
          </section>
        </div>
        <p className="lead">{c.synopsis}</p>
        <section aria-labelledby="facts-h">
          <h2 id="facts-h">Initial facts</h2>
          <dl className="kv">
            <dt>Setting</dt>
            <dd>{c.setting}</dd>
            <dt>The scene</dt>
            <dd>{c.scene}</dd>
            <dt>Suspects</dt>
            <dd>{c.suspects.map((s) => `${s.name} (${s.role})`).join(', ')}</dd>
            <dt>Evidence on file</dt>
            <dd>{c.evidence.length} items</dd>
            <dt>Difficulty</dt>
            <dd>{DIFFICULTY_NAMES[c.difficulty]}</dd>
            <dt>Investigative angle</dt>
            <dd>{c.structure}</dd>
            <dt>Format</dt>
            <dd>
              {FORMAT_INFO[formatOf(c)].label} — {FORMAT_INFO[formatOf(c)].ask}
            </dd>
            {culpritGiven(c) && (
              <>
                <dt>{formatOf(c) === 'columbo' ? 'The killer' : 'Who did it'}</dt>
                <dd>{culpritLabel(c, c.truth.culprit)} — the question is how you prove it.</dd>
              </>
            )}
          </dl>
        </section>
        <section aria-labelledby="obj-h">
          <h2 id="obj-h">Objectives</h2>
          <ol className="objectives">
            <li>Interview every suspect and examine the evidence — new timeline entries appear as you go.</li>
            <li>On the board, pair a statement with a piece of evidence to test whether it exposes a lie. Not every lie is about the murder.</li>
            <li>{FORMAT_INFO[formatOf(c)].ask}</li>
          </ol>
          <button type="button" className="btn btn-primary" onClick={onStart}>
            Begin the investigation <Icon name="arrow" />
          </button>
        </section>
      </div>
    </div>
  );
}

function toggle<T>(list: T[], x: T): T[] {
  return list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
}

/* ---------------- suspects ---------------- */

function Suspects({ c, prog, update }: { c: MysteryCase; prog: CaseProgress; update: Update }) {
  const [open, setOpen] = useState<string | null>(null);
  const s = c.suspects.find((x) => x.id === open);
  return (
    <div className="suspects-layout">
      <ul className="suspect-list">
        {c.suspects.map((x) => (
          <li key={x.id}>
            <button
              type="button"
              className={`suspect-btn${open === x.id ? ' is-on' : ''}`}
              onClick={() => {
                setOpen(x.id);
                if (!prog.interviewed.includes(x.id)) update((p) => ({ ...p, interviewed: [...p.interviewed, x.id] }));
              }}
              aria-expanded={open === x.id}
            >
              <Portrait p={x.portrait} size={64} label={`Portrait of ${x.name}`} />
              <span>
                <strong>{x.name}</strong>
                <span className="muted small">{x.role}</span>
                <span className="small">{prog.interviewed.includes(x.id) ? 'Interviewed' : 'Not yet interviewed'}</span>
              </span>
              {prog.interviewed.includes(x.id) && <Icon name="check" className="done-mark" />}
            </button>
          </li>
        ))}
      </ul>
      <div className="suspect-detail">{!s ? <p className="muted">Choose a suspect to read their file and interview them.</p> : <SuspectFile c={c} s={s} prog={prog} update={update} />}</div>
    </div>
  );
}

function SuspectFile({ c, s, prog, update }: { c: MysteryCase; s: Suspect; prog: CaseProgress; update: Update }) {
  const heard = heardStatements(c, prog);
  const shown = s.statements.filter((x) => heard.has(x.id));
  const locked = s.statements.length - shown.length;
  const presentable = c.evidence.filter((e) => prog.inspected.includes(e.id) && !(prog.presented ?? []).includes(`${s.id}:${e.id}`));
  const [choice, setChoice] = useState('');
  const [reply, setReply] = useState<string | null>(null);
  const present = () => {
    if (!choice) return;
    const key = `${s.id}:${choice}`;
    const opens = s.statements.filter((x) => x.unlock?.evidence === choice);
    update((p) => ({ ...p, presented: [...(p.presented ?? []), key] }));
    const ev = c.evidence.find((e) => e.id === choice)!;
    setReply(opens.length ? `Shown the ${ev.title.toLowerCase()}, ${s.name} has more to say — see the new answer below.` : `${s.name} looks at the ${ev.title.toLowerCase()} and has nothing to add.`);
    setChoice('');
  };
  return (
    <article className="panel suspect-file">
      <header className="suspect-head">
        <span className="portrait-frame">
          <Portrait p={s.portrait} size={128} label={`Portrait of ${s.name}`} />
        </span>
        <div>
          <h2>{s.name}</h2>
          <p className="muted">{s.role}</p>
          <p>{s.bio}</p>
        </div>
      </header>
      <dl className="kv suspect-facts">
        <dt>Relationship</dt>
        <dd>{s.relationship}</dd>
        <dt>Possible motive</dt>
        <dd>{s.motive}</dd>
        <dt>Alibi given</dt>
        <dd>{s.alibi}</dd>
      </dl>
      <h3>Interview</h3>
      <ul className="interview">
        {shown.map((st) => (
          <li key={st.id} className={st.unlock ? 'is-unlocked' : undefined}>
            {st.unlock && (
              <span className="unlock-tag">
                <Icon name="unlock" size={12} /> After seeing the {c.evidence.find((e) => e.id === st.unlock!.evidence)?.title.toLowerCase()}
              </span>
            )}
            <p className="q">Q: {st.question}</p>
            <blockquote className="a">“{st.answer}”</blockquote>
            <button
              type="button"
              className={`pin-btn${prog.board.includes(st.id) ? ' is-on' : ''}`}
              onClick={() => update((p) => ({ ...p, board: toggle(p.board, st.id) }))}
              aria-pressed={prog.board.includes(st.id)}
            >
              <Icon name="pin" size={14} /> {prog.board.includes(st.id) ? 'Pinned to the board' : 'Pin to board'}
            </button>
          </li>
        ))}
      </ul>
      <section className="present-box" aria-labelledby={`present-${s.id}`}>
        <h3 id={`present-${s.id}`}>Present evidence</h3>
        <p className="muted small">
          Show {s.name} something you have examined — it may change their story.{locked > 0 ? ` (${s.name} has not told you everything yet.)` : ''}
        </p>
        <div className="present-row">
          <label className="field">
            <span className="field-label">Evidence to show</span>
            <select value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="">— choose examined evidence —</option>
              {presentable.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-secondary" disabled={!choice} onClick={present}>
            Show it to {s.name.split(' ')[0]}
          </button>
        </div>
        {reply && (
          <p className="present-reply" role="status">
            {reply}
          </p>
        )}
      </section>
      <label className="field">
        <span className="field-label">Your notes on {s.name}</span>
        <textarea rows={3} value={prog.notes[s.id] ?? ''} onChange={(e) => update((p) => ({ ...p, notes: { ...p.notes, [s.id]: e.target.value } }))} />
      </label>
    </article>
  );
}

/* ---------------- evidence room ---------------- */

function factText(c: MysteryCase, f: Fact): string {
  const name = (id: string) => c.suspects.find((s) => s.id === id)?.name ?? id;
  switch (f.t) {
    case 'window':
      return `Fixes the time of the crime: between ${f.from} and ${f.to}.`;
    case 'elsewhere':
      return `${name(f.who)} was at ${f.where} from ${f.from} to ${f.to} (verified).`;
    case 'seen':
      return `${name(f.who)} was seen at ${f.where}, ${f.from}–${f.to}.`;
    case 'means':
      return `${name(f.who)}: ${f.value ? 'had the means' : 'did not have the means'} — ${f.note}.`;
    case 'access':
      return `${name(f.who)}: ${f.value ? 'could reach the scene' : 'could not reach the scene'} — ${f.note}.`;
    case 'record':
      return 'A documented record — useful for testing what someone said.';
    case 'method':
      return `${c.methods.find((m) => m.id === f.method)?.text ?? f.method}: ${f.value ? 'what the evidence shows' : 'ruled out'} — ${f.note}.`;
  }
}

function EvidenceRoom({ c, prog, update }: { c: MysteryCase; prog: CaseProgress; update: Update }) {
  const [open, setOpen] = useState<string | null>(null);
  const found = foundEvidence(c, prog);
  const hidden = c.evidence.length - found.size;
  return (
    <div className="evidence-room">
      <p className="muted small">
        {prog.inspected.length} of {found.size} items examined. Opening an item examines it and adds what it shows to the timeline.
        {hidden > 0 ? ` ${hidden} more item${hidden === 1 ? '' : 's'} may turn up as people tell you more.` : ''}
      </p>
      <div className="evidence-grid">
        {c.evidence
          .filter((e) => found.has(e.id))
          .map((e) => {
            const seen = prog.inspected.includes(e.id);
            const isOpen = open === e.id;
            return (
              <article key={e.id} className={`evidence-card ev-${e.kind}${seen ? ' is-seen' : ' is-new'}${isOpen ? ' is-open' : ''}`}>
                <button
                  type="button"
                  className="evidence-head"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setOpen(isOpen ? null : e.id);
                    if (!seen) update((p) => ({ ...p, inspected: [...p.inspected, e.id] }));
                  }}
                >
                  <span className="ev-topline">
                    <span className="ev-id">{evCode(c, e.id)}</span>
                    <span className="evidence-kind">
                      <Icon name={KIND_ICON[e.kind]} size={13} /> {KIND_LABEL[e.kind]}
                    </span>
                    <span className={`ev-status${seen ? ' is-seen' : ''}`}>{seen ? 'Examined' : 'Not yet examined'}</span>
                  </span>
                  <strong className="ev-title">{e.title}</strong>
                  <span className="ev-loc">
                    <Icon name="pin" size={12} /> {e.location}
                  </span>
                  <span className="ev-summary">{e.summary}</span>
                </button>
                {isOpen && (
                  <div className="evidence-body">
                    <p>{e.details}</p>
                    {e.facts.length > 0 && (
                      <>
                        <h4>What it establishes</h4>
                        <ul className="ev-facts">
                          {e.facts.map((f, i) => (
                            <li key={i}>{factText(c, f)}</li>
                          ))}
                        </ul>
                      </>
                    )}
                    <button
                      type="button"
                      className={`pin-btn${prog.board.includes(e.id) ? ' is-on' : ''}`}
                      onClick={() => update((p) => ({ ...p, board: toggle(p.board, e.id) }))}
                      aria-pressed={prog.board.includes(e.id)}
                    >
                      <Icon name="pin" size={14} /> {prog.board.includes(e.id) ? 'Pinned to the board' : 'Pin to board'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
      </div>
    </div>
  );
}

/* ---------------- the investigation board ---------------- */

function Board({ c, prog, update }: { c: MysteryCase; prog: CaseProgress; update: Update }) {
  const narrow = useMediaQuery(NARROW);
  const reduced = useReducedMotion();
  const pinnedFirst = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => Number(prog.board.includes(b.id)) - Number(prog.board.includes(a.id)));
  const heard = heardStatements(c, prog);
  const statements = c.suspects.filter((s) => prog.interviewed.includes(s.id)).flatMap((s) => pinnedFirst(s.statements.filter((st) => heard.has(st.id))).map((st) => ({ s, st })));
  const evidence = pinnedFirst(c.evidence.filter((e) => prog.inspected.includes(e.id)));
  const [stId, setStId] = useState('');
  const [evId, setEvId] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; herring?: boolean; text: string } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const [line, setLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const found = c.contradictions.filter((k) => prog.contradictions.includes(k.id));
  const markers = (id: string) => {
    const mine = found.filter((k) => k.statementId === id || k.evidenceId === id);
    return { real: mine.some((k) => !k.redHerring), herring: mine.some((k) => k.redHerring) };
  };

  // the string between the chosen statement and the chosen evidence
  useLayoutEffect(() => {
    const measure = () => {
      const b = boardRef.current?.getBoundingClientRect();
      const a = cards.current.get(`s:${stId}`)?.getBoundingClientRect();
      const e = cards.current.get(`e:${evId}`)?.getBoundingClientRect();
      if (narrow || !b || !a || !e || !stId || !evId) return setLine(null);
      setLine({ x1: a.right - b.left, y1: a.top + a.height / 2 - b.top, x2: e.left - b.left, y2: e.top + e.height / 2 - b.top });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [stId, evId, narrow, statements.length, evidence.length]);

  const test = () => {
    const k = c.contradictions.find((x) => x.statementId === stId && x.evidenceId === evId);
    if (k) {
      if (!prog.contradictions.includes(k.id)) update((p) => ({ ...p, contradictions: [...p.contradictions, k.id] }));
      setFeedback({ ok: true, herring: k.redHerring, text: k.explanation });
      playSound('contradiction');
    } else setFeedback({ ok: false, text: 'These two do not contradict each other. Look for a statement about where someone was, or what they knew, that a record or witness proves false.' });
  };
  const stChosen = statements.find((x) => x.st.id === stId);
  const evChosen = evidence.find((e) => e.id === evId);

  if (!statements.length || !evidence.length)
    return (
      <section className="panel">
        <h2>The investigation board</h2>
        <p className="muted">Interview at least one suspect and examine at least one piece of evidence: they appear here as cards to test against each other.</p>
      </section>
    );

  return (
    <div className="board">
      <p className="muted small">
        Choose a statement, then a piece of evidence, then test the pair. Pinned items come first. A confirmed contradiction gets a “contradiction” tag; a lie that hides something other than the murder gets a
        “not the murder” marker.
      </p>
      <div className={`corkboard${narrow ? ' is-stacked' : ''}`} ref={boardRef}>
        {line && (
          <svg className="cork-string" aria-hidden="true" focusable="false">
            <path
              key={`${stId}-${evId}`}
              d={`M${line.x1} ${line.y1} C${(line.x1 + line.x2) / 2} ${line.y1 + 30} ${(line.x1 + line.x2) / 2} ${line.y2 + 30} ${line.x2} ${line.y2}`}
              pathLength={1}
              className={reduced ? '' : 'is-drawn'}
            />
            <circle cx={line.x1} cy={line.y1} r="5" />
            <circle cx={line.x2} cy={line.y2} r="5" />
          </svg>
        )}
        <section className="cork-col" aria-labelledby="col-st">
          <h3 id="col-st">Statements ({statements.length})</h3>
          <ul>
            {statements.map(({ s, st }) => {
              const m = markers(st.id);
              return (
                <li key={st.id}>
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) cards.current.set(`s:${st.id}`, el);
                    }}
                    className={`cork-card card-statement${stId === st.id ? ' is-chosen' : ''}`}
                    aria-pressed={stId === st.id}
                    onClick={() => {
                      setStId(stId === st.id ? '' : st.id);
                      setFeedback(null);
                    }}
                  >
                    <span className="cork-pin" aria-hidden="true" />
                    <span className="cork-who">
                      <Portrait p={s.portrait} size={28} label="" /> {s.name}
                      {prog.board.includes(st.id) && <Icon name="pin" size={12} className="pinned-mark" />}
                    </span>
                    <span className="cork-text">“{st.answer}”</span>
                    <Markers m={m} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="cork-col" aria-labelledby="col-ev">
          <h3 id="col-ev">Evidence ({evidence.length})</h3>
          <ul>
            {evidence.map((e) => {
              const m = markers(e.id);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) cards.current.set(`e:${e.id}`, el);
                    }}
                    className={`cork-card card-evidence ev-${e.kind}${evId === e.id ? ' is-chosen' : ''}`}
                    aria-pressed={evId === e.id}
                    onClick={() => {
                      setEvId(evId === e.id ? '' : e.id);
                      setFeedback(null);
                    }}
                  >
                    <span className="cork-pin" aria-hidden="true" />
                    <span className="cork-who">
                      <span className="ev-id">{evCode(c, e.id)}</span> {KIND_LABEL[e.kind]}
                      {prog.board.includes(e.id) && <Icon name="pin" size={12} className="pinned-mark" />}
                    </span>
                    <span className="cork-text">
                      <strong>{e.title}</strong> — {e.summary}
                    </span>
                    <Markers m={m} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <div className={`test-bar${narrow ? ' is-sticky' : ''}`} role="region" aria-label="Test a pair">
        <span className="test-pair">
          <span>
            <span className="muted small">Statement</span> {stChosen ? `${stChosen.s.name}: “${stChosen.st.answer.slice(0, 48)}${stChosen.st.answer.length > 48 ? '…' : ''}”` : 'none chosen'}
          </span>
          <span>
            <span className="muted small">Evidence</span> {evChosen ? `${evCode(c, evChosen.id)} ${evChosen.title}` : 'none chosen'}
          </span>
        </span>
        <button type="button" className="btn btn-primary" disabled={!stId || !evId} onClick={test}>
          <Icon name="link" /> Test pair
        </button>
      </div>
      {/* always there, so that a screen reader notices the text arriving */}
      <div role="status">
        {feedback && (
          <p className={`board-feedback ${feedback.ok ? (feedback.herring ? 'is-herring' : 'is-found') : 'is-none'}`}>
            <strong>{feedback.ok ? (feedback.herring ? 'A lie — but not about the murder: ' : 'Contradiction confirmed: ') : 'No contradiction: '}</strong>
            {feedback.text}
          </p>
        )}
      </div>
      <section className="panel" aria-labelledby="found-h">
        <h2 id="found-h">
          Contradictions confirmed ({found.length} of {c.contradictions.length})
        </h2>
        {found.length === 0 ? (
          <p className="muted">None yet.</p>
        ) : (
          <ul className="found-list">
            {found.map((k) => (
              <li key={k.id} className={k.redHerring ? 'is-herring' : 'is-found'}>
                <Markers m={{ real: !k.redHerring, herring: k.redHerring }} /> {k.explanation}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Markers({ m }: { m: { real: boolean; herring: boolean } }) {
  return (
    <>
      {m.real && (
        <span className="cork-marker marker-real">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2 4 h9 l3 4 l-3 4 h-9 z" />
          </svg>
          Contradiction
        </span>
      )}
      {m.herring && (
        <span className="cork-marker marker-herring">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 1 l7 7 l-7 7 l-7 -7 z" />
          </svg>
          Not the murder
        </span>
      )}
    </>
  );
}

/* ---------------- timeline rail ---------------- */

function Timeline({ c, prog }: { c: MysteryCase; prog: CaseProgress }) {
  const known = new Set([...prog.inspected, ...heardStatements(c, prog)]);
  const all = [...c.timeline].sort((a, b) => toMinutes(a.time, c.crossesMidnight) - toMinutes(b.time, c.crossesMidnight));
  const open = all.filter((t) => t.sources.some((src) => known.has(src)));
  const people = (sources: string[]) => [...new Set(sources.filter((src) => known.has(src)).flatMap((src) => c.suspects.filter((s) => s.statements.some((st) => st.id === src)).map((s) => s.name)))];
  const refs = (sources: string[]) => sources.filter((src) => known.has(src) && c.evidence.some((e) => e.id === src));
  let midnightShown = false;
  return (
    <section className="panel">
      <h2>Reconstructed timeline</h2>
      <p className="muted small">
        Established facts (filled markers) come from records and independent witnesses; claims (hollow markers) come from suspects. {open.length} of {c.timeline.length} entries unlocked.
      </p>
      <ol className="tl-rail">
        {all.map((t) => {
          const after = c.crossesMidnight && toMinutes(t.time, true) >= 24 * 60;
          const divider = after && !midnightShown;
          if (divider) midnightShown = true;
          const isOpen = open.includes(t);
          return (
            <li key={t.id} className="tl-row">
              {divider && (
                <div className="tl-midnight" role="separator" aria-label="Midnight: the following entries are on the next day">
                  <span>Midnight — the next day</span>
                </div>
              )}
              {isOpen ? (
                <div className={`tl-entry tl-${t.kind}`}>
                  <time className="tl-time">
                    {t.time}
                    {after && <span className="tl-day"> +1 day</span>}
                  </time>
                  <span className="tl-dot" aria-hidden="true" />
                  <div className="tl-body">
                    <span className="tl-kind">{t.kind === 'established' ? 'Established' : 'Claim'}</span>
                    <p>{t.text}</p>
                    <span className="tl-chips">
                      {people(t.sources).map((n) => (
                        <span key={n} className="chip-person">
                          <Icon name="user" size={12} /> {n}
                        </span>
                      ))}
                      {refs(t.sources).map((id) => (
                        <span key={id} className="chip-evidence">
                          {evCode(c, id)} {c.evidence.find((e) => e.id === id)?.title}
                        </span>
                      ))}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="tl-entry tl-locked">
                  <span className="tl-time" aria-hidden="true">
                    – – : – –
                  </span>
                  <span className="tl-dot" aria-hidden="true" />
                  <div className="tl-body">
                    <span className="tl-kind">
                      <Icon name="lock" size={12} /> Locked entry
                    </span>
                    <p className="muted small">Interview suspects and examine evidence to reveal it.</p>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ---------------- accusation: three steps ---------------- */

function Accuse({ c, prog, update, onSolution }: { c: MysteryCase; prog: CaseProgress; update: Update; onSolution(): void }) {
  const game = useGame();
  const reduced = useReducedMotion();
  const format = formatOf(c);
  const given = culpritGiven(c);
  const [culprit, setCulprit] = useState(given ? c.truth.culprit : '');
  const [pair, setPair] = useState<string[]>([]);
  const [method, setMethod] = useState('');
  const [evidence, setEvidence] = useState('');
  const [confirmThin, setConfirmThin] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmReveal, setConfirmReveal] = useState(false);
  // An accusation made in this visit keeps its verdict on screen even though a correct one closes the case.
  const [accusedHere, setAccusedHere] = useState(false);
  const verdictRef = useRef<HTMLElement>(null);
  const last = prog.accusations[prog.accusations.length - 1];
  const thin = prog.inspected.length < Math.ceil(c.evidence.length * 0.6) || prog.interviewed.length < c.suspects.length;
  const inspected = c.evidence.filter((e) => prog.inspected.includes(e.id));
  const closedFirst = (prog.solved || prog.revealed) && !prog.replaying;
  const result = useMemo(() => last, [last]);
  const firstEver = prog.firstResult === null;
  const [nobody, setNobody] = useState(false);
  const choice = format === 'two-culprits' ? [...pair].sort().join('+') : nobody ? '' : culprit;
  const chosen = format === 'two-culprits' ? pair.length === 2 : format === 'accident' ? culprit !== '' || nobody : !!culprit;
  const step = !chosen ? 1 : !method ? 2 : 3;
  const name = (id: string) => culpritLabel(c, id);

  const ask = () => {
    if (thin && !confirmThin) {
      setConfirmThin(true);
      return;
    }
    setConfirmOpen(true);
  };
  const submit = () => {
    setConfirmOpen(false);
    const acc: Accusation = {
      culprit: choice,
      method: method || null,
      evidence: evidence || null,
      correct: culpritCorrect(c, choice) && (format === 'howdunit' || format === 'columbo' || (format === 'accident' && !c.truth.culprit) ? method === c.truth.method : true),
      methodCorrect: method === c.truth.method,
      evidenceCorrect: c.truth.keyEvidence.includes(evidence),
      at: Date.now(),
    };
    const wasSolved = prog.solved;
    update((p) => ({
      ...p,
      accusations: [...p.accusations, acc].slice(-20),
      solved: p.solved || acc.correct,
      firstResult: p.firstResult ?? (acc.correct ? 'correct' : 'incorrect'),
      replayCorrect: p.replaying && acc.correct ? p.replayCorrect + 1 : p.replayCorrect,
      replaying: acc.correct ? false : p.replaying,
    }));
    playSound(acc.correct ? 'correct' : 'wrong');
    if (acc.correct) game.mysterySolved(firstEver && acc.methodCorrect && acc.evidenceCorrect, !wasSolved);
    setConfirmThin(false);
    setAccusedHere(true);
  };

  // bring the verdict into view once it is given
  useEffect(() => {
    if (accusedHere) verdictRef.current?.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [accusedHere, prog.accusations.length, reduced]);

  const verdict = result && accusedHere && (
    <section ref={verdictRef} className={`panel accusation-result ${result.correct ? 'is-correct' : 'is-wrong'}`} aria-live="polite">
      <div className={`verdict-stamp${reduced ? '' : ' is-animated'}`} aria-hidden="true">
        {result.correct ? 'Case closed' : 'Not proven'}
      </div>
      {result.correct ? (
        <>
          <h2>
            <Icon name="check" /> Case solved
          </h2>
          <p>
            {result.culprit === '' ? 'It was not murder.' : result.culprit.includes('+') ? `${name(result.culprit)} are both guilty.` : `${name(result.culprit)} is the culprit.`}{' '}
            {result.methodCorrect ? 'You identified the method correctly.' : 'Your method was not quite right.'}{' '}
            {result.evidenceCorrect ? 'Your key evidence is decisive.' : 'Your chosen evidence is not the decisive piece, but the conclusion is right.'}
          </p>
          <button type="button" className="btn btn-primary" onClick={onSolution}>
            Read the full solution
          </button>
        </>
      ) : (
        <>
          <h2>
            <Icon name="cross" /> The case collapses
          </h2>
          <p>
            {result.culprit === ''
              ? 'The evidence does not support calling this an accident — or your explanation of what happened does not fit it.'
              : format === 'howdunit' || format === 'columbo'
                ? 'Your account of how it was done does not stand up to the evidence. Look again at what each record rules out.'
                : `The evidence does not support charging ${name(result.culprit)}. Re-examine the alibis against the murder window, and who could really reach the scene.`}
          </p>
        </>
      )}
    </section>
  );

  if (closedFirst)
    return accusedHere && verdict ? (
      <div className="accuse">{verdict}</div>
    ) : (
      <section className="panel">
        <p>This case is closed. Read the solution, or replay the case to investigate it again.</p>
        <button type="button" className="btn btn-primary" onClick={onSolution}>
          Read the solution
        </button>
      </section>
    );

  return (
    <div className="accuse">
      <ol className="accuse-steps" aria-label="Accusation steps">
        {[format === 'two-culprits' ? 'The culprits' : given ? 'The killer (known)' : format === 'accident' ? 'Murder or not' : 'The culprit', 'The method', 'The key evidence'].map((l, i) => (
          <li key={l} className={i + 1 < step ? 'is-done' : i + 1 === step ? 'is-current' : 'is-todo'} aria-current={i + 1 === step ? 'step' : undefined}>
            <span className="step-num">{i + 1 < step ? <Icon name="check" size={14} /> : i + 1}</span> {l}
          </li>
        ))}
      </ol>
      <section className="panel accuse-step" aria-labelledby="acc-1">
        <h2 id="acc-1">
          1.{' '}
          {format === 'two-culprits' ? 'Which two did it?' : given ? (format === 'columbo' ? 'The killer' : 'Who did it') : format === 'accident' ? 'Was it murder — and if so, who?' : 'Who did it?'}
        </h2>
        {given ? (
          <p className="given-culprit">
            {(() => {
              const s = c.suspects.find((x) => x.id === c.truth.culprit)!;
              return (
                <>
                  <Portrait p={s.portrait} size={56} label="" /> <strong>{s.name}</strong> <span className="muted">— {format === 'columbo' ? 'now prove it.' : 'now show how it was done.'}</span>
                </>
              );
            })()}
          </p>
        ) : format === 'two-culprits' ? (
          <div className="accuse-suspects" role="group" aria-label="Culprits (choose two)">
            {c.suspects.map((s) => {
              const on = pair.includes(s.id);
              return (
                <label key={s.id} className={`accuse-card${on ? ' is-on' : ''}`}>
                  <input
                    type="checkbox"
                    value={s.id}
                    checked={on}
                    disabled={!on && pair.length >= 2}
                    onChange={() => setPair(on ? pair.filter((x) => x !== s.id) : [...pair, s.id])}
                    className="sr-only"
                  />
                  <Portrait p={s.portrait} size={72} label="" />
                  <strong>{s.name}</strong>
                  <span className="muted small">{s.role}</span>
                  <span className="accuse-tag" aria-hidden="true">
                    {on ? '✓ Accused' : pair.length >= 2 ? 'Two chosen' : 'Choose'}
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="accuse-suspects" role="radiogroup" aria-label="Culprit">
            {format === 'accident' && (
              <label className={`accuse-card is-nobody${nobody ? ' is-on' : ''}`}>
                <input
                  type="radio"
                  name="culprit"
                  value=""
                  checked={nobody}
                  onChange={() => {
                    setNobody(true);
                    setCulprit('');
                  }}
                  className="sr-only"
                />
                <span className="nobody-mark" aria-hidden="true">
                  <Icon name="cross" size={28} />
                </span>
                <strong>Nobody</strong>
                <span className="muted small">It was not murder</span>
                <span className="accuse-tag" aria-hidden="true">
                  {nobody ? '✓ Chosen' : 'Choose'}
                </span>
              </label>
            )}
            {c.suspects.map((s) => (
              <label key={s.id} className={`accuse-card${culprit === s.id && !nobody ? ' is-on' : ''}`}>
                <input
                  type="radio"
                  name="culprit"
                  value={s.id}
                  checked={culprit === s.id && !nobody}
                  onChange={() => {
                    setNobody(false);
                    setCulprit(s.id);
                  }}
                  className="sr-only"
                />
                <Portrait p={s.portrait} size={72} label="" />
                <strong>{s.name}</strong>
                <span className="muted small">{s.role}</span>
                <span className="accuse-tag" aria-hidden="true">
                  {culprit === s.id && !nobody ? '✓ Accused' : 'Choose'}
                </span>
              </label>
            ))}
          </div>
        )}
      </section>
      <section className={`panel accuse-step${step < 2 ? ' is-waiting' : ''}`} aria-labelledby="acc-2">
        <h2 id="acc-2">2. How was it done?</h2>
        {step < 2 && <p className="muted small">{format === 'two-culprits' ? 'Choose both culprits first.' : 'Choose the culprit first.'}</p>}
        <fieldset className="field" disabled={step < 2}>
          <legend className="sr-only">How was it done?</legend>
          {c.methods.map((m) => (
            <label key={m.id} className={`radio-line method-line${method === m.id ? ' is-on' : ''}`}>
              <input type="radio" name="method" value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} /> {m.text}
            </label>
          ))}
        </fieldset>
      </section>
      <section className={`panel accuse-step${step < 3 ? ' is-waiting' : ''}`} aria-labelledby="acc-3">
        <h2 id="acc-3">3. Your key piece of evidence</h2>
        {step < 3 && <p className="muted small">Choose the method first.</p>}
        <label className="field">
          <span className="field-label">Chosen from the evidence you have examined (optional, but it counts towards a perfect solve)</span>
          <select value={evidence} disabled={step < 3} onChange={(e) => setEvidence(e.target.value)}>
            <option value="">— choose from examined evidence —</option>
            {inspected.map((e) => (
              <option key={e.id} value={e.id}>
                {evCode(c, e.id)} {e.title}
              </option>
            ))}
          </select>
        </label>
        {confirmThin && (
          <p className="warn" role="alert">
            Thin evidence: you have interviewed {prog.interviewed.length} of {c.suspects.length} suspects and inspected {prog.inspected.length} of {c.evidence.length} pieces of evidence. Press “Make
            the accusation” again to accuse anyway.
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn btn-primary" disabled={!chosen || !method} onClick={ask}>
            Make the accusation
          </button>
          {!confirmReveal ? (
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReveal(true)}>
              Give up and reveal the solution
            </button>
          ) : (
            <span className="confirm">
              Revealing ends this investigation.
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  update((p) => ({ ...p, revealed: true, replaying: false, firstResult: p.firstResult ?? 'revealed' }));
                  onSolution();
                }}
              >
                Reveal
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmReveal(false)}>
                Keep investigating
              </button>
            </span>
          )}
        </div>
      </section>
      <Dialog
        open={confirmOpen}
        title={firstEver ? 'Your first accusation' : 'Accuse again?'}
        onClose={() => setConfirmOpen(false)}
        actions={
          <>
            <button type="button" className="btn btn-danger" onClick={submit}>
              {choice === '' ? 'Rule it not murder' : `Accuse ${name(choice)}`}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>
              Not yet
            </button>
          </>
        }
      >
        <p>
          {firstEver
            ? 'This is your first accusation in this case. It is recorded as your result for the case, whatever happens after it.'
            : prog.replaying
              ? 'This replay is recorded separately; your first result stays as it is.'
              : 'Your first accusation is already recorded; this one counts as a later attempt.'}
        </p>
        <p>
          {choice === '' ? 'You are ruling that ' : 'You are accusing '}
          <strong>{name(choice)}</strong>
          {method ? <>: {c.methods.find((m) => m.id === method)?.text.toLowerCase()}</> : null}
          {evidence ? <>, citing {c.evidence.find((e) => e.id === evidence)?.title}</> : null}.
        </p>
      </Dialog>
      {verdict}
    </div>
  );
}

/* ---------------- case completion ---------------- */

function Solution({ c, prog }: { c: MysteryCase; prog: CaseProgress }) {
  const name = (id: string) => c.suspects.find((s) => s.id === id)?.name ?? id;
  const ev = (id: string) => c.evidence.find((e) => e.id === id)?.title ?? c.suspects.flatMap((s) => s.statements).find((st) => st.id === id)?.question ?? id;
  const culprit = c.suspects.find((s) => s.id === c.truth.culprit);
  const partner = c.format === 'two-culprits' ? c.suspects.find((s) => s.id !== c.truth.culprit && (c.truth.culprits ?? []).includes(s.id)) : undefined;
  const method = c.methods.find((m) => m.id === c.truth.method)?.text.toLowerCase();
  const st = caseStatus(prog);
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced);
  useEffect(() => {
    const t = window.setTimeout(() => setShown(true), 50);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="solution">
      <section className={`panel culprit-reveal${shown ? ' is-shown' : ''}`} aria-labelledby="culprit-h">
        <span className={`portrait-frame${culprit ? ' is-culprit' : ' is-nobody'}`}>
          {culprit ? <Portrait p={culprit.portrait} size={128} label={`Portrait of ${culprit.name}`} /> : <Icon name="cross" size={64} />}
        </span>
        <div>
          <p className="eyebrow">{culprit ? (partner ? 'The culprits' : 'The culprit') : 'The verdict'}</p>
          <h2 id="culprit-h">{culprit ? `${culprit.name}${partner ? ` and ${partner.name}` : ''}, ${method}` : `Not murder: ${method}`}</h2>
          <p className="lead">{c.solution.summary}</p>
          <p>
            <strong>Motive:</strong> {c.truth.motive}
          </p>
        </div>
        <div className={`completion-badge badge-${st.key}`}>
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="28" />
            <circle cx="32" cy="32" r="22" className="inner" />
            {st.key === 'revealed' ? <path d="M22 30 h20 v14 h-20 z M26 30 v-5 a6 6 0 0 1 12 -2" /> : <path d="M21 33 l7 7 l15 -16" />}
          </svg>
          <span>{st.label}</span>
          {prog.firstResult && (
            <span className="muted small">
              First accusation: {prog.firstResult}. Accusations: {prog.accusations.length}.
            </span>
          )}
        </div>
      </section>
      <div className="two-col">
        <section className="panel">
          <h3>What really happened</h3>
          <ol className="tl-rail is-truth">
            {c.truth.narrative.map((n, i) => (
              <li key={i} className="tl-row">
                <div className="tl-entry tl-established">
                  <time className="tl-time">{n.time}</time>
                  <span className="tl-dot" aria-hidden="true" />
                  <div className="tl-body">
                    <p>{n.text}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="panel">
          <h3>Decisive evidence</h3>
          <ul className="found-list">
            {c.solution.decisive.map((d) => (
              <li key={d.evidenceId}>
                <span className="chip-evidence">
                  {evCode(c, d.evidenceId)} {ev(d.evidenceId)}
                </span>{' '}
                {d.why}
              </li>
            ))}
          </ul>
          <h3>Why the others are innocent</h3>
          <ul className="found-list eliminations">
            {c.solution.eliminations.map((e) => (
              <li key={e.suspectId}>
                <strong>{name(e.suspectId)}:</strong> {e.reason}{' '}
                <span className="tl-chips">
                  {e.evidence.map((id) => (
                    <span key={id} className="chip-evidence">
                      {c.evidence.some((x) => x.id === id) ? `${evCode(c, id)} ` : ''}
                      {ev(id)}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className="panel">
        <h3>Red herrings explained</h3>
        <ul className="found-list">
          {c.solution.redHerrings.map((r) => (
            <li key={r.ref}>
              <strong>{ev(r.ref)}:</strong> {r.explanation}
            </li>
          ))}
        </ul>
        <h3>Every contradiction in the case</h3>
        <ul className="found-list">
          {c.contradictions.map((k) => (
            <li key={k.id}>
              <Markers m={{ real: !k.redHerring, herring: k.redHerring }} /> {k.explanation}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
