/**
 * The case archive (Phase 6c): six case-file cards, each with its own cover,
 * the setting, difficulty, a short synopsis, progress (evidence examined,
 * contradictions confirmed) and status. Nothing here names a culprit, a
 * method or a key piece of evidence.
 */
import { CASES } from '../../mysteries/cases';
import { useGame } from '../GameContext';
import { href } from '../router';
import { Icon } from '../components/Icon';
import { TierBadge } from '../components/TierBadge';
import { CaseCover } from '../art/CaseCover';
import { caseStatus } from './caseStatus';
import { useMysteryLook } from './look';

export default function MysteryList() {
  const { cases } = useGame();
  const look = useMysteryLook();
  const solved = CASES.filter((c) => cases[c.id]?.solved).length;
  return (
    <div className={`screen mysteries${look}`}>
      <header className="archive-head">
        <p className="eyebrow">The detective archive</p>
        <h1>
          <Icon name="mystery" size={26} /> Murder mysteries
        </h1>
        <p className="lead">
          A finite campaign of {CASES.length} hand-crafted investigations, separate from endless play. Every case has been checked so that the complete evidence points to exactly one culprit.
          Interview suspects, inspect evidence, link contradictions on the board and name the killer.
        </p>
        <p className="muted">
          {solved} of {CASES.length} solved. Your first accusation in each case is recorded separately from replays.
        </p>
      </header>
      <div className="case-grid">
        {CASES.map((c, i) => {
          const prog = cases[c.id];
          const st = caseStatus(prog);
          const found = prog?.inspected.length ?? 0;
          const confirmed = prog?.contradictions.length ?? 0;
          return (
            <a key={c.id} className={`case-card case-file status-${st.key}`} href={href(`/mysteries/${c.id}`)}>
              <div className="case-cover-wrap">
                <CaseCover id={c.id} />
                <span className="case-number">Case file {String(i + 1).padStart(2, '0')}</span>
                <span className={`case-status-tag tag-${st.key}`}>
                  <Icon name={st.icon} size={14} /> {st.label}
                </span>
              </div>
              <div className="case-card-body">
                <h2>{c.title}</h2>
                <p className="case-setting">{c.setting}</p>
                <p className="case-subtitle">{c.subtitle}</p>
                <div className="case-meta">
                  <TierBadge d={c.difficulty} />
                  <span className="meta-pill">{c.suspects.length} suspects</span>
                </div>
                <div
                  className="case-progress"
                  aria-label={`Progress: ${found} of ${c.evidence.length} pieces of evidence examined, ${confirmed} of ${c.contradictions.length} contradictions confirmed`}
                >
                  <span>
                    <span className="cp-label">Evidence</span>
                    <span className="cp-bar" aria-hidden="true">
                      <span style={{ width: `${(found / c.evidence.length) * 100}%` }} />
                    </span>
                    <span className="small">
                      {found}/{c.evidence.length}
                    </span>
                  </span>
                  <span>
                    <span className="cp-label">Contradictions</span>
                    <span className="cp-bar" aria-hidden="true">
                      <span style={{ width: `${(confirmed / Math.max(1, c.contradictions.length)) * 100}%` }} />
                    </span>
                    <span className="small">
                      {confirmed}/{c.contradictions.length}
                    </span>
                  </span>
                </div>
                {prog?.replays ? (
                  <p className="muted small">
                    Replays: {prog.replayCorrect} solved of {prog.replays}
                  </p>
                ) : null}
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
