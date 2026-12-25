/**
 * Plays one puzzle: optional memorisation phase → solving (hints, reveal,
 * skip, save) → result with the correct answer, rule, step-by-step solution,
 * why alternatives fail and the skills involved.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkResponse } from '../../engine/answers';
import type { CheckResult, CipherVisual, CodeBoardVisual, GridShadeInteraction, MappingInteraction, PersonsVisual, PlayerResponse, Puzzle, SumVisual, Visual } from '../../engine/types';
import { CATEGORY_INFO } from '../../engine/types';
import type { AttemptRecord, Outcome, RecordResult } from '../../state/progress';
import { useGame } from '../GameContext';
import { Blocks } from '../render/BlockView';
import { VisualView } from '../render/VisualView';
import { SharePuzzle } from '../components/ShareLink';
import { Icon } from '../components/Icon';
import { TierBadge } from '../components/TierBadge';
import { useReducedMotion } from '../hooks';
import { AssignInput, CellInput, ChoiceGrid, ChoiceInput, GlyphInput, InvestigationInput, MultiInput, NumberInput, OpenInput, OrderInput, SequenceInput, TextInput } from './inputs';
import { GridEntryInput } from './GridEntry';
import { GridShadeInput } from './GridShade';
import { SuspectGridInput } from './SuspectGrid';
import { SumBench } from './SumBench';
import { ExpressionInput } from './ExpressionInput';
import { LadderInput } from './LadderInput';
import { RiverInput } from './RiverInput';
import { GamePlayInput } from './GamePlayInput';
import { judgeGuesses, leftAfter } from '../../engine/games/cracker';
import { codeText, markText } from '../../engine/games/describe';
import { listJoin, plural } from '../../engine/util';
import { CodeGuessInput } from './CodeGuessInput';
import { playMines } from '../../engine/grids/mines';
import { finalField, MinesInput, MinesPath } from './MinesInput';
import { playLights } from '../../engine/curios/lights';
import { LightsInput, pressedBoard } from './LightsInput';
import { judgeTurns } from '../../engine/grids/pipes';
import { judgeLinks } from '../../engine/grids/links';
import { judgeLoop } from '../../engine/grids/slither';
import { PipesInput, turnedBoard } from './PipesInput';
import { drawnLoop, EdgesInput } from './EdgesInput';
import { drawnLinks, LinksInput } from './LinksInput';
import { MarkBoardInput, markedBoard } from './MarkBoardInput';
import { judgePlay, moveText } from '../../engine/games/play';
import { judgeMoves } from '../../engine/curios/river';
import { ScaleSandbox } from './ScaleSandbox';
import { judgeLadder } from '../../engine/codes/ladder';
import { judge } from '../../engine/curios/make24';
import { CipherBench } from './CipherBench';
import { symbolName } from '../../engine/codes/describe';
import { gridCellName, gridEntryVisual, gridWrongCells } from '../../engine/grids/entry';
import { canShow } from '../animate/available';
import { playSound } from '../sound';

const ShowMe = lazy(() => import('../animate/ShowMe'));

export interface PlayerProps {
  puzzle: Puzzle;
  hintsEnabled: boolean;
  timeLimitSec: number | null;
  replay: boolean;
  mode: AttemptRecord['mode'];
  paused?: boolean;
  onFinished?(rec: AttemptRecord, result: RecordResult): void;
  onNext(): void;
  onSkip?(): void;
  nextLabel?: string;
  headerExtra?: React.ReactNode;
  /** Vault Heist stages: only code-checked answers count (no self-assessed credit, no observation practice view). */
  strict?: boolean;
  /** Record the attempt as practice (practice heists). */
  practiceRecord?: boolean;
  /** The guided puzzle of the tour: no XP, nothing saved, no save or share button. */
  unrecorded?: boolean;
}

type Phase = 'memorize' | 'solve' | 'confirm-text' | 'assess' | 'result';

function formatTime(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function isComplete(p: Puzzle, r: PlayerResponse | null): boolean {
  if (!r) return false;
  switch (r.type) {
    case 'order':
      return r.slots.every((x) => x !== null);
    case 'assign':
      return r.table.every((row) => row.every((x) => x !== null));
    case 'sequence':
      return p.interaction.type === 'sequence' && r.items.length === p.interaction.length;
    case 'glyphs':
      return p.interaction.type === 'glyphs' && r.indices.length === p.interaction.count;
    case 'multi':
      return r.ids.length > 0;
    case 'grid-entry':
      return p.interaction.type === 'grid-entry' && p.interaction.givens.every((g, i) => g !== null || (r.cells[i] ?? null) !== null);
    case 'grid-shade':
      // a suspect grid needs everyone marked; in a picture, undecided cells count as empty
      if (p.interaction.type === 'grid-shade' && p.interaction.people) return r.cells.every((m) => m !== null);
      // as many stars as rows, wherever they are
      if (p.interaction.type === 'grid-shade' && p.interaction.board?.kind === 'stars') return r.cells.filter((m) => m === 'on').length === p.interaction.rows;
      return r.cells.some((m) => m === 'on');
    case 'expression':
      return !!r.text.trim();
    case 'ladder':
      return r.rungs.some((x) => x.trim());
    case 'moves':
      return r.moves.length > 0;
    case 'game-play':
      return p.interaction.type === 'game-play' && judgePlay(p.interaction.spec, r.moves, p.interaction.limit).over;
    case 'code-guess': {
      const it = p.interaction;
      return (
        it.type === 'code-guess' && p.answer.type === 'code-guess' && judgeGuesses({ symbols: it.symbols.length, length: it.length, repeats: it.repeats }, it.limit, p.answer.code, r.guesses).over
      );
    }
    case 'mines':
      return p.interaction.type === 'mines' && p.answer.type === 'mines' && playMines(p.interaction, p.answer.mines, r.moves).over;
    case 'grid-press':
      return p.interaction.type === 'grid-press' && playLights(p.interaction, p.interaction.lights, r.presses).solved;
    case 'grid-rotate':
      return p.interaction.type === 'grid-rotate' && judgeTurns(p.interaction, r.rotations).done;
    case 'island-links': {
      // everything hangs together, whether or not the numbers are right
      if (p.interaction.type !== 'island-links') return false;
      return judgeLinks(p.interaction, r.links).groups === 1;
    }
    case 'grid-edges': {
      // one closed loop, whether or not it fits the numbers
      if (p.interaction.type !== 'grid-edges') return false;
      const g = judgeLoop(p.interaction, r.edges);
      return g.loops === 1 && g.loose.length === 0;
    }
    case 'mapping': {
      // a typed message, or a full table
      if (r.text?.trim()) return true;
      const it = p.interaction;
      return it.type === 'mapping' && it.from.every((s) => s in (it.given ?? {}) || !!r.map[s]);
    }
    default:
      return true;
  }
}

export function PuzzlePlayer(props: PlayerProps) {
  const { puzzle, hintsEnabled, timeLimitSec, replay, mode, paused } = props;
  const game = useGame();
  const { settings } = game;
  const memorize = puzzle.display.memorize;
  const [phase, setPhase] = useState<Phase>(memorize ? 'memorize' : 'solve');
  const [response, setResponse] = useState<PlayerResponse | null>(null);
  const [hints, setHints] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [confirmReveal, setConfirmReveal] = useState(false);
  const [practice, setPractice] = useState(false);
  const [peek, setPeek] = useState(false);
  const [result, setResult] = useState<{ outcome: Outcome; check: CheckResult | null; xp: number; timedOut?: boolean } | null>(null);
  const [memLeft, setMemLeft] = useState(0);
  const finished = useRef(false);
  /** Read out politely: the time running low, and the result. */
  const [note, setNote] = useState('');
  const nextRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Parents key this component by puzzle id, so state starts fresh for every puzzle.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const exposureMs = memorize ? Math.round(memorize.exposureMs * settings.exposureMultiplier) : 0;
  const memRemaining = useRef(exposureMs);

  // memorisation countdown (pauses with the session)
  useEffect(() => {
    if (phase !== 'memorize' || paused) return;
    const start = Date.now();
    const base = memRemaining.current;
    setMemLeft(base);
    const t = window.setInterval(() => {
      const left = base - (Date.now() - start);
      memRemaining.current = Math.max(0, left);
      setMemLeft(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(t);
        setPhase('solve');
      }
    }, 100);
    return () => window.clearInterval(t);
  }, [phase, paused]);

  // solving timer (pauses with the session or when the tab is hidden)
  useEffect(() => {
    if (phase !== 'solve' || paused) return;
    let last = Date.now();
    const t = window.setInterval(() => {
      const now = Date.now();
      // worked out here, not in the updater: React may run that later, when `last` has already moved on
      const passed = now - last;
      last = now;
      if (document.visibilityState === 'visible') setElapsed((e) => e + passed);
    }, 250);
    return () => window.clearInterval(t);
  }, [phase, paused]);

  const finish = useCallback(
    (outcome: Outcome, check: CheckResult | null, opts: { timedOut?: boolean; selfAssessed?: boolean } = {}) => {
      if (finished.current) return;
      finished.current = true;
      if (outcome === 'correct') playSound('correct');
      else if (outcome === 'incorrect') playSound('wrong');
      const rec: AttemptRecord = {
        ref: { generator: puzzle.generator, version: puzzle.version, difficulty: puzzle.difficulty, seed: puzzle.seed },
        category: puzzle.category,
        family: puzzle.family,
        title: puzzle.title,
        difficulty: puzzle.difficulty,
        outcome,
        score: check?.score ?? 0,
        hintsUsed: hints,
        timeMs: elapsed,
        selfAssessed: opts.selfAssessed || check?.selfAssessed,
        replay,
        practice: practice || !!props.practiceRecord,
        mode,
      };
      const res: RecordResult = props.unrecorded ? { profile: game.profile, xp: 0, levelUp: false, unlocked: [], adaptive: null } : game.record(rec, puzzle);
      setResult({ outcome, check, xp: res.xp, timedOut: opts.timedOut });
      setPhase('result');
      const word = { correct: 'correct', incorrect: opts.timedOut ? 'time is up' : check && check.score > 0 ? 'partly right' : 'not correct', revealed: 'answer revealed', skipped: 'skipped' }[
        outcome
      ];
      setNote(`Result: ${word}${props.unrecorded ? '' : `, ${res.xp} XP`}.`);
      props.onFinished?.(rec, res);
      window.setTimeout(() => nextRef.current?.focus(), 50);
    },
    [puzzle, hints, elapsed, replay, practice, mode, game, props],
  );

  // the last 15 seconds are announced once, politely
  const lowNow = !!timeLimitSec && phase === 'solve' && timeLimitSec * 1000 - elapsed < 15000;
  useEffect(() => {
    if (lowNow) setNote('15 seconds left.');
  }, [lowNow]);

  // timed mode
  useEffect(() => {
    if (timeLimitSec && phase === 'solve' && elapsed >= timeLimitSec * 1000) finish('incorrect', null, { timedOut: true });
  }, [elapsed, timeLimitSec, phase, finish]);

  const choose = (r: PlayerResponse | null) => {
    setResponse(r);
    // typing is quiet; choosing, marking and placing are not
    if (r && !['text', 'number', 'open', 'self'].includes(r.type)) playSound('select');
  };
  const showHint = () => {
    setHints((h) => Math.min(3, h + 1));
    playSound('hint');
  };

  const submit = () => {
    if (!response || !isComplete(puzzle, response)) return;
    if (puzzle.interaction.type === 'open') {
      setPhase('assess');
      return;
    }
    const check = checkResponse(puzzle, response);
    if (!check.correct && response.type === 'text') {
      setPhase('confirm-text');
      return;
    }
    finish(check.correct ? 'correct' : 'incorrect', check);
  };

  const reveal = () => {
    setConfirmReveal(false);
    finish('revealed', null);
  };

  const skip = () => {
    if (finished.current) return;
    finished.current = true;
    const rec: AttemptRecord = {
      ref: { generator: puzzle.generator, version: puzzle.version, difficulty: puzzle.difficulty, seed: puzzle.seed },
      category: puzzle.category,
      family: puzzle.family,
      title: puzzle.title,
      difficulty: puzzle.difficulty,
      outcome: 'skipped',
      score: 0,
      hintsUsed: hints,
      timeMs: elapsed,
      replay,
      mode,
    };
    game.record(rec, puzzle);
    props.onSkip?.();
  };

  const saved = game.isSaved({ generator: puzzle.generator, version: puzzle.version, difficulty: puzzle.difficulty, seed: puzzle.seed });
  const info = CATEGORY_INFO[puzzle.category];
  const remaining = timeLimitSec ? timeLimitSec * 1000 - elapsed : null;
  const low = remaining !== null && remaining < 15000 && phase === 'solve';

  return (
    <article className={`player cat-${puzzle.category}`} aria-labelledby={`title-${puzzle.id}`}>
      <header className="player-head">
        <div className="player-meta">
          <span className={`cat-chip chip-${puzzle.category}`}>
            <Icon name={info.icon} /> {info.short}
          </span>
          <TierBadge d={puzzle.difficulty} />
          <span className="meta-pill">{puzzle.family}</span>
          {replay && <span className="meta-pill pill-replay">Replay</span>}
          {props.headerExtra}
        </div>
        <div className="player-tools">
          {phase !== 'memorize' && (
            <span className={`timer${low ? ' is-low' : ''}`} aria-live="off" title={remaining !== null ? 'Time remaining' : 'Time spent'}>
              <Icon name="clock" /> {remaining !== null ? formatTime(remaining) : formatTime(elapsed)}
              {low && <span className="timer-note">left</span>}
            </span>
          )}
          <span className="sr-only" aria-live="polite">
            {note}
          </span>
          {!props.unrecorded && (
            <button
              type="button"
              className={`icon-btn${saved ? ' is-on' : ''}`}
              onClick={() => game.toggleSave(puzzle)}
              aria-pressed={saved}
              title={saved ? 'Remove from saved puzzles' : 'Save this puzzle to replay later'}
            >
              <Icon name="bookmark" />
              <span className="sr-only">{saved ? 'Saved' : 'Save puzzle'}</span>
            </button>
          )}
        </div>
      </header>

      <h2 id={`title-${puzzle.id}`} className="player-title" tabIndex={-1} ref={headingRef}>
        {puzzle.title}
      </h2>

      {phase === 'memorize' && memorize && (
        <section className="memorize" aria-live="polite">
          <p className="memorize-instruction">{memorize.instruction}</p>
          <div className="memorize-bar" role="progressbar" aria-valuemin={0} aria-valuemax={exposureMs} aria-valuenow={memLeft} aria-label="Time left to memorise">
            <span style={{ width: `${(memLeft / Math.max(1, exposureMs)) * 100}%` }} />
          </div>
          <Blocks blocks={memorize.blocks} />
          <button type="button" className="btn btn-secondary" onClick={() => setPhase('solve')}>
            I’m ready <Icon name="arrow" />
          </button>
        </section>
      )}

      {phase !== 'memorize' && (
        <>
          <p className="player-prompt">{puzzle.prompt}</p>
          {peek && memorize && (
            <div className="peek">
              <Blocks blocks={memorize.blocks} />
              <button type="button" className="btn btn-ghost" onClick={() => setPeek(false)}>
                Hide again
              </button>
            </div>
          )}
          <Blocks blocks={puzzle.display.blocks} />
        </>
      )}

      {phase === 'solve' && (
        <section className="answer-area" aria-label="Your answer">
          <AnswerInput puzzle={puzzle} value={response} onChange={choose} disabled={false} hintsEnabled={hintsEnabled} />
          <HintPanel hints={puzzle.hints} shown={hints} enabled={hintsEnabled} onMore={showHint} />
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={submit} disabled={!isComplete(puzzle, response)}>
              {puzzle.interaction.type === 'open' ? 'Compare with the solution' : 'Submit answer'}
            </button>
            {memorize && settings.observationPractice && !props.strict && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setPractice(true);
                  setPeek(true);
                }}
                title="Practice mode: results are recorded separately"
              >
                <Icon name="eye" /> View scene again (practice)
              </button>
            )}
            {!confirmReveal ? (
              <button type="button" className="btn btn-ghost" onClick={() => (settings.confirmReveal ? setConfirmReveal(true) : reveal())}>
                <Icon name="unlock" /> Reveal answer
              </button>
            ) : (
              <div className="confirm" role="alertdialog" aria-label="Confirm reveal">
                <span>Revealing ends this attempt and counts it as not solved.</span>
                <button type="button" className="btn btn-danger" onClick={reveal}>
                  Reveal
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirmReveal(false)}>
                  Keep trying
                </button>
              </div>
            )}
            {props.onSkip && (
              <button type="button" className="btn btn-ghost" onClick={skip} title="Skipping does not count as a wrong answer">
                <Icon name="skip" /> Skip
              </button>
            )}
          </div>
        </section>
      )}

      {phase === 'confirm-text' && puzzle.answer.type === 'text' && (
        <section className="assess" aria-live="polite">
          <h3>Not recognised as an accepted answer</h3>
          <p>
            You wrote <strong>“{response?.type === 'text' ? response.text : ''}”</strong>. The game accepts:{' '}
            <strong>{[puzzle.answer.canonical, ...(puzzle.answer.alternatives ?? [])].join(' · ')}</strong>
            {puzzle.answer.accepted.length > 1 ? ` (and variants such as ${puzzle.answer.accepted.slice(0, 4).join(', ')})` : ''}.
          </p>
          {props.strict ? (
            <p className="muted">In a heist only an accepted answer opens the door, so this counts as a wrong answer.</p>
          ) : (
            <p className="muted">A simple text comparison cannot understand every phrasing. If your answer means the same thing, you may count it — it will be marked as self-assessed.</p>
          )}
          <div className="actions">
            {!props.strict && (
              <button type="button" className="btn btn-primary" onClick={() => finish('correct', { correct: true, score: 1, selfAssessed: true }, { selfAssessed: true })}>
                My answer means the same
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => finish('incorrect', { correct: false, score: 0 })}>
              It was different — show the explanation
            </button>
          </div>
        </section>
      )}

      {phase === 'assess' && puzzle.answer.type === 'self' && (
        <section className="assess" aria-live="polite">
          <h3>Compare your explanation</h3>
          <div className="compare-grid">
            <div>
              <h4>You wrote</h4>
              <p className="quote">{response?.type === 'self' ? response.text : ''}</p>
            </div>
            <div>
              <h4>Model solution</h4>
              <p className="quote">{puzzle.answer.model}</p>
              <h4>Key points</h4>
              <ul>
                {puzzle.answer.keyPoints.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </div>
          </div>
          <p className="muted">How closely does your explanation match? Your verdict is recorded as self-assessed.</p>
          <div className="actions">
            {(['match', 'partial', 'miss'] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`btn ${v === 'match' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  const r: PlayerResponse = { type: 'self', text: response?.type === 'self' ? response.text : '', verdict: v };
                  setResponse(r);
                  const check = checkResponse(puzzle, r);
                  finish(check.correct ? 'correct' : 'incorrect', check, { selfAssessed: true });
                }}
              >
                {v === 'match' ? 'It matches' : v === 'partial' ? 'Partly' : 'I missed it'}
              </button>
            ))}
          </div>
        </section>
      )}

      {phase === 'result' && result && (
        <ResultPanel
          puzzle={puzzle}
          response={response}
          result={result}
          hintsUsed={hints}
          elapsed={elapsed}
          nextRef={nextRef}
          onNext={props.onNext}
          nextLabel={props.nextLabel}
          canShare={mode !== 'heist' && !props.unrecorded}
          recorded={!props.unrecorded}
        />
      )}
    </article>
  );
}

const HINT_NAMES = ['Nudge', 'Clue', 'Big clue'];
const HINT_BUTTONS = ['Show a hint: the nudge', 'Stronger hint: the clue', 'Stronger hint: the big clue'];

/** Three stacked hint cards; the ones not yet shown are locked slots, so the progression is visible. */
function HintPanel({ hints, shown, enabled, onMore }: { hints: string[]; shown: number; enabled: boolean; onMore(): void }) {
  if (!enabled) return <p className="muted small">Hints are switched off for this session.</p>;
  const slots = hints.slice(0, 3);
  return (
    <div className="hints">
      <ol className="hint-stack" aria-label="Hints">
        {slots.map((h, i) => (
          <li key={i} className={`hint-card${i < shown ? ' is-shown' : ' is-locked'}`} aria-live={i < shown ? 'polite' : undefined}>
            <span className="hint-tag">
              <Icon name={i < shown ? 'bulb' : 'lock'} size={14} /> {HINT_NAMES[i]}
            </span>
            {i < shown ? (
              <span className="hint-body">{h}</span>
            ) : (
              <span className="hint-body muted small">{i === shown ? 'Ready when you are.' : `Unlocks after the ${HINT_NAMES[i - 1].toLowerCase()}.`}</span>
            )}
          </li>
        ))}
      </ol>
      {shown < slots.length && (
        <button type="button" className="btn btn-ghost" onClick={onMore}>
          <Icon name="bulb" /> {HINT_BUTTONS[shown]} ({shown}/{slots.length})
        </button>
      )}
    </div>
  );
}

const NO_MINES: number[] = [];

export function AnswerInput({
  puzzle,
  value,
  onChange,
  disabled,
  hintsEnabled = true,
}: {
  puzzle: Puzzle;
  value: PlayerResponse | null;
  onChange(r: PlayerResponse | null): void;
  disabled: boolean;
  hintsEnabled?: boolean;
}) {
  const it = puzzle.interaction;
  switch (it.type) {
    case 'choice':
      return <ChoiceInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'multi':
      return <MultiInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'text':
      return <TextInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'number':
      return <NumberInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'order':
      return <OrderInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'assign':
      return <AssignInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'cell':
      return <CellInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'sequence':
      return <SequenceInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'glyphs':
      return <GlyphInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'investigation':
      return <InvestigationInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'open':
      return <OpenInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'grid-entry':
      return <GridEntryInput interaction={it} value={value} onChange={onChange} disabled={disabled} hintsEnabled={hintsEnabled} />;
    case 'grid-shade':
      if (it.people) return <SuspectGridInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
      if (it.board) return <MarkBoardInput interaction={it} value={value} onChange={onChange} disabled={disabled} hintsEnabled={hintsEnabled} />;
      return <GridShadeInput interaction={it} value={value} onChange={onChange} disabled={disabled} hintsEnabled={hintsEnabled} />;
    case 'moves':
      return <RiverInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'game-play':
      return <GamePlayInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'code-guess':
      return <CodeGuessInput interaction={it} code={puzzle.answer.type === 'code-guess' ? puzzle.answer.code : []} value={value} onChange={onChange} disabled={disabled} />;
    case 'mines':
      return <MinesInput interaction={it} mines={puzzle.answer.type === 'mines' ? puzzle.answer.mines : NO_MINES} value={value} onChange={onChange} disabled={disabled} />;
    case 'grid-press':
      return <LightsInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'grid-rotate':
      return <PipesInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'island-links':
      return <LinksInput interaction={it} value={value} onChange={onChange} disabled={disabled} hintsEnabled={hintsEnabled} />;
    case 'grid-edges':
      return <EdgesInput interaction={it} value={value} onChange={onChange} disabled={disabled} hintsEnabled={hintsEnabled} />;
    case 'ladder':
      return <LadderInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'expression':
      return <ExpressionInput interaction={it} value={value} onChange={onChange} disabled={disabled} />;
    case 'mapping':
      if (it.sum) return <SumBench interaction={it} value={value} onChange={onChange} disabled={disabled} hintsEnabled={hintsEnabled} />;
      return <CipherBench interaction={it} value={value} onChange={onChange} disabled={disabled} />;
  }
}

/** The player's digits under a cryptarithm, wrong or missing ones crossed. */
function playerSum(it: MappingInteraction, sol: Record<string, string>, map: Record<string, string | null>): SumVisual {
  const given = it.given ?? {};
  const digits: Record<string, string> = {};
  for (const L of it.from) {
    const d = given[L] ?? map[L];
    if (d) digits[L] = d;
  }
  return { kind: 'sum', ...it.sum!, digits, given: Object.keys(given), wrong: it.from.filter((L) => !(L in given) && map[L] !== sol[L]) };
}

/** The player's marks on a suspect grid, wrong ones crossed. */
function playerPersons(it: GridShadeInteraction, sol: boolean[], cells: ('on' | 'off' | null)[]): PersonsVisual {
  return {
    kind: 'persons',
    rows: it.rows,
    cols: it.cols,
    people: it.people!.map((x, i) => ({
      name: x.name,
      job: x.job,
      state: cells[i] === 'on' ? 'criminal' : cells[i] === 'off' ? 'innocent' : null,
      ...((cells[i] === 'on') !== sol[i] ? { wrong: true } : {}),
    })),
  };
}

/** The player's table as a cipher picture, wrong or empty entries crossed. */
function playerCipher(it: MappingInteraction, sol: Record<string, string>, map: Record<string, string | null>): CipherVisual {
  const bench = it.bench!;
  const given = it.given ?? {};
  const len = it.from.length;
  let pos = 0;
  return {
    kind: 'cipher',
    glyphs: bench.glyphs,
    words: bench.words.map((w) =>
      w.map((s) => {
        if (bench.keyed) {
          const p = it.from[pos++ % len];
          const k = map[p] ?? null;
          const out = k ? String.fromCharCode(65 + ((s.charCodeAt(0) - k.charCodeAt(0) + 26) % 26)) : null;
          return { sym: s, key: k ?? '?', out, wrong: k !== sol[p] || undefined };
        }
        const v = given[s] ?? map[s] ?? null;
        return { sym: s, out: v, given: s in given || undefined, wrong: (!(s in given) && v !== sol[s]) || undefined };
      }),
    ),
  };
}

/** The player's guesses at a code, each with its marks and how many codes were still possible after it. */
function guessBoard(puzzle: Puzzle, r: PlayerResponse | null): CodeBoardVisual | null {
  const it = puzzle.interaction;
  if (it.type !== 'code-guess' || puzzle.answer.type !== 'code-guess' || r?.type !== 'code-guess') return null;
  const spec = { symbols: it.symbols.length, length: it.length, repeats: it.repeats };
  const { steps } = judgeGuesses(spec, it.limit, puzzle.answer.code, r.guesses);
  if (!steps.length) return null;
  const left = leftAfter(spec, steps);
  return { kind: 'code-board', symbols: it.symbols, rows: steps.map((s, i) => ({ code: s.guess, mark: s.mark, left: left[i] })) };
}

function yourAnswer(puzzle: Puzzle, r: PlayerResponse | null): string | null {
  if (!r) return null;
  const it = puzzle.interaction;
  switch (r.type) {
    case 'choice': {
      const list = it.type === 'choice' || it.type === 'investigation' ? it.choices : it.type === 'text' || it.type === 'number' ? (it.fallback ?? []) : [];
      const c = list.find((x) => x.id === r.id);
      return c ? `Option ${c.label}${c.text ? ` — ${c.text}` : ''}` : null;
    }
    case 'multi':
      return it.type === 'multi'
        ? it.choices
            .filter((c) => r.ids.includes(c.id))
            .map((c) => c.text ?? c.label)
            .join(', ') || 'nothing selected'
        : null;
    case 'text':
      return r.text;
    case 'number':
      return String(r.value);
    case 'order':
      return it.type === 'order' ? r.slots.map((s, i) => `${it.slots[i]}: ${s === null ? '—' : it.items[s]}`).join(', ') : null;
    case 'assign':
      return it.type === 'assign' ? r.table.map((row, i) => `${it.rows[i]}: ${row.map((v, j) => (v === null ? '—' : it.columns[j].options[v])).join(', ')}`).join('; ') : null;
    case 'cell':
      return it.type === 'cell' ? `Column ${String.fromCharCode(65 + (r.index % it.cols))}, row ${Math.floor(r.index / it.cols) + 1}` : null;
    case 'sequence':
      return it.type === 'sequence' ? r.items.map((x) => it.palette.find((p) => p.id === x)?.name ?? x).join(', ') : null;
    case 'glyphs':
      return `${r.indices.length} object${r.indices.length === 1 ? '' : 's'} selected`;
    case 'self':
      return r.text;
    case 'grid-entry': {
      if (it.type !== 'grid-entry' || puzzle.answer.type !== 'grid-entry') return null;
      const open = it.givens.filter((g) => g === null).length;
      const wrong = gridWrongCells(it, puzzle.answer.solution, r.cells);
      if (!wrong.length) return `the grid below — all ${open} cells you filled are right.`;
      const names = wrong.map((i) => gridCellName(i, it.cols));
      return `the grid below — ${wrong.length} of ${open} cells are wrong or empty (${names.length > 8 ? `${names.slice(0, 8).join(', ')} …` : names.join(', ')}), each marked with a cross.`;
    }
    case 'moves': {
      if (it.type !== 'moves') return null;
      const j = judgeMoves(it.spec, r.moves, it.limit);
      const nm = (id: string) => it.spec.items.find((x) => x.id === id)?.name ?? id;
      return `${r.moves.map((g, k) => `${k % 2 ? '←' : '→'} ${g.map(nm).join(' and ')}`).join('; ')}${j.ok ? ` — everyone across in ${j.total} ${it.spec.kind === 'torch' ? 'minutes' : 'crossings'}.` : ` — ${j.reason}.`}`;
    }
    case 'game-play': {
      if (it.type !== 'game-play') return null;
      const j = judgePlay(it.spec, r.moves, it.limit);
      const line = j.steps.map((s) => moveText(it.spec, s.move, s.by)).join('; ');
      return `${line.charAt(0).toUpperCase() + line.slice(1)} — ${j.ok ? 'you won' : j.reason}; ${j.good} of ${j.yours} of your moves left the computer a losing position.`;
    }
    case 'code-guess': {
      const v = guessBoard(puzzle, r);
      if (!v || it.type !== 'code-guess') return null;
      const last = v.rows[v.rows.length - 1];
      return `the ${plural(v.rows.length, 'guess', 'guesses')} below. The last was ${codeText(it.symbols, last.code)}, which earned ${markText(last.mark!)}.`;
    }
    case 'mines': {
      if (it.type !== 'mines' || puzzle.answer.type !== 'mines') return null;
      const g = playMines(it, puzzle.answer.mines, r.moves);
      if (g.boom !== null) return `you opened ${gridCellName(g.boom, it.cols)}, which was a mine.`;
      return g.won ? 'every safe cell opened, without touching a mine.' : 'the field below, with some safe cells still closed.';
    }
    case 'grid-press': {
      if (it.type !== 'grid-press') return null;
      const g = playLights(it, it.lights, r.presses);
      const list = g.presses.flatMap((n, i) => (n ? [`${gridCellName(i, it.cols)}${n > 1 ? ` (${n} times)` : ''}`] : []));
      return `${plural(r.presses.length, 'press', 'presses')}${list.length ? `: ${listJoin(list)}` : ''}. ${g.solved ? 'Every light is off.' : `${plural(g.on, 'light is', 'lights are')} still on.`}`;
    }
    case 'grid-rotate': {
      if (it.type !== 'grid-rotate') return null;
      const g = judgeTurns(it, r.rotations);
      return g.done ? 'every tile joined to the source, without a leak.' : `${g.joined.filter(Boolean).length} of ${g.tiles} tiles joined to the source, ${plural(g.leaks.length, 'open end')}.`;
    }
    case 'island-links': {
      if (it.type !== 'island-links') return null;
      const j = judgeLinks(it, r.links);
      return `${plural(j.built, it.nouns.link)}${j.groups > 1 ? `, with the ${it.nouns.isle}s in ${j.groups} groups` : ''}. ${j.right} of ${it.islands.length} numbers are right.`;
    }
    case 'grid-edges': {
      if (it.type !== 'grid-edges') return null;
      const g = judgeLoop(it, r.edges);
      const n = it.clues.filter((k) => k !== null).length;
      const what = g.loops === 1 && !g.loose.length ? `one closed loop of ${g.lines} lines` : `${plural(g.lines, 'line')}, not one closed loop`;
      return g.done ? `${what}, with every number right.` : `${what}. ${n - g.wrong.length} of ${n} numbers have their lines.`;
    }
    case 'ladder': {
      if (it.type !== 'ladder') return null;
      const j = judgeLadder(it.from, it.to, r.rungs, it.maxSteps);
      const words = [it.from, ...r.rungs.map((x) => x.trim()).filter(Boolean), it.to].map((w) => w.toUpperCase());
      return `${words.join(' → ')}${j.ok ? ` — ${words.length - 1} steps, every rung a word.` : ` — ${j.reason}.`}`;
    }
    case 'expression': {
      if (it.type !== 'expression') return null;
      const j = judge(r.text, it.numbers, it.target, it.operators);
      const v = j.value ? (j.value.d === 1 ? String(j.value.n) : `${j.value.n}/${j.value.d}`) : null;
      return `“${r.text.trim()}”${j.ok ? ` = ${it.target}` : ` — ${j.reason}${v && !/makes/.test(j.reason) ? ` (it makes ${v})` : ''}`}`;
    }
    case 'mapping': {
      if (r.text?.trim()) return `“${r.text.trim()}”`;
      if (it.type !== 'mapping' || puzzle.answer.type !== 'mapping') return null;
      const sol = puzzle.answer.solution;
      const open = it.from.filter((s) => !(s in (it.given ?? {})));
      const wrong = open.filter((s) => r.map[s] !== sol[s]);
      const noun = it.bench?.keyed ? 'key letters' : it.bench?.glyphs ? 'symbols' : 'letters';
      if (!wrong.length) return `the ${noun} below — all ${open.length} are right.`;
      const names = wrong.map((s) => symbolName(s, it.bench?.glyphs));
      return `the ${noun} below — ${wrong.length} of ${open.length} are wrong or empty (${names.length > 8 ? `${names.slice(0, 8).join(', ')} …` : names.join(', ')}), each marked with a cross.`;
    }
    case 'grid-shade': {
      if (it.type !== 'grid-shade' || puzzle.answer.type !== 'grid-shade') return null;
      const sol = puzzle.answer.solution;
      if (it.people) {
        const open = sol.filter((_, i) => it.fixed?.[i] == null).length;
        const wrong = sol.map((c, i) => ((r.cells[i] === 'on') !== c ? i : -1)).filter((i) => i >= 0);
        if (!wrong.length) return 'the people below — everyone you marked is right.';
        return `the people below — ${wrong.length} of ${open} are marked wrongly (${wrong.map((i) => it.people![i].name).join(', ')}), each marked with a cross.`;
      }
      const wrong = sol.map((on, i) => ((r.cells[i] === 'on') !== on ? i : -1)).filter((i) => i >= 0);
      const what = it.board ? 'board' : 'picture';
      if (!wrong.length) return `the ${what} below — every cell is right.`;
      const names = wrong.map((i) => gridCellName(i, it.cols));
      return `the ${what} below — ${wrong.length} of ${sol.length} cells differ (${names.length > 8 ? `${names.slice(0, 8).join(', ')} …` : names.join(', ')}), each marked with a cross.`;
    }
  }
}

function ResultPanel({
  puzzle,
  response,
  result,
  hintsUsed,
  elapsed,
  nextRef,
  onNext,
  nextLabel,
  canShare,
  recorded,
}: {
  puzzle: Puzzle;
  response: PlayerResponse | null;
  result: { outcome: Outcome; check: CheckResult | null; xp: number; timedOut?: boolean };
  hintsUsed: number;
  elapsed: number;
  nextRef: React.RefObject<HTMLButtonElement | null>;
  onNext(): void;
  nextLabel?: string;
  /** The doors of a heist are not shared, because their answers open its lock. */
  canShare: boolean;
  recorded: boolean;
}) {
  const ex = puzzle.explanation;
  const [allSteps, setAllSteps] = useState(ex.steps.length <= 8);
  const [showing, setShowing] = useState(false);
  const [shownStep, setShownStep] = useState<number | null>(null);
  const showBtn = useRef<HTMLButtonElement>(null);
  const showUsed = useRef(false);
  // closing the player puts the focus back on its button
  useEffect(() => {
    if (!showing && showUsed.current) showBtn.current?.focus();
  }, [showing]);
  const headline =
    result.outcome === 'correct'
      ? result.check?.selfAssessed
        ? 'Counted as correct (self-assessed)'
        : 'Correct!'
      : result.outcome === 'revealed'
        ? 'Answer revealed'
        : result.timedOut
          ? 'Time’s up'
          : result.check && result.check.score > 0
            ? 'Partly right'
            : 'Not this time';
  const yours = yourAnswer(puzzle, response);
  const it = puzzle.interaction;
  const correctChoice = puzzle.answer.type === 'choice' ? puzzle.answer.correct : null;
  const choiceList = it.type === 'choice' || it.type === 'investigation' ? it.choices : null;
  const steps = useMemo(() => (allSteps ? ex.steps : ex.steps.slice(0, 6)), [allSteps, ex.steps]);
  // grid answers: the player's grid (wrong cells crossed) beside the solution
  const yourGrid: Visual | null =
    it.type === 'grid-entry' && puzzle.answer.type === 'grid-entry' && response?.type === 'grid-entry' && result.outcome !== 'revealed'
      ? gridEntryVisual(it, response.cells, gridWrongCells(it, puzzle.answer.solution, response.cells))
      : it.type === 'grid-shade' && it.people && puzzle.answer.type === 'grid-shade' && response?.type === 'grid-shade' && result.outcome !== 'revealed'
        ? playerPersons(it, puzzle.answer.solution, response.cells)
        : it.type === 'grid-shade' && it.board && puzzle.answer.type === 'grid-shade' && response?.type === 'grid-shade' && result.outcome === 'incorrect'
          ? markedBoard(it, puzzle.answer.solution, response.cells)
          : it.type === 'grid-shade' && !it.board && puzzle.answer.type === 'grid-shade' && response?.type === 'grid-shade' && result.outcome !== 'revealed'
            ? (() => {
                const sol = puzzle.answer.solution;
                const mine = response.cells.map((m) => m === 'on');
                return { kind: 'pixels', rows: it.rows, cols: it.cols, cells: mine, wrong: sol.map((on, i) => (mine[i] !== on ? i : -1)).filter((i) => i >= 0) };
              })()
            : it.type === 'mapping' && it.bench && puzzle.answer.type === 'mapping' && response?.type === 'mapping' && !response.text?.trim() && result.outcome !== 'revealed'
              ? playerCipher(it, puzzle.answer.solution, response.map)
              : it.type === 'mapping' && it.sum && puzzle.answer.type === 'mapping' && response?.type === 'mapping' && result.outcome !== 'revealed'
                ? playerSum(it, puzzle.answer.solution, response.map)
                : it.type === 'code-guess'
                  ? guessBoard(puzzle, response)
                  : it.type === 'mines' && puzzle.answer.type === 'mines' && response?.type === 'mines' && result.outcome !== 'revealed'
                    ? finalField(it, puzzle.answer.mines, response.moves)
                    : it.type === 'grid-press' && response?.type === 'grid-press' && response.presses.length > 0
                      ? pressedBoard(it, response.presses)
                      : it.type === 'grid-rotate' && response?.type === 'grid-rotate' && result.outcome === 'incorrect'
                        ? turnedBoard(it, response.rotations)
                        : it.type === 'grid-edges' && response?.type === 'grid-edges' && result.outcome === 'incorrect'
                          ? drawnLoop(it, response.edges)
                          : it.type === 'island-links' && response?.type === 'island-links' && result.outcome === 'incorrect'
                            ? drawnLinks(it, response.links)
                            : null;
  const wrongCount = yourGrid
    ? yourGrid.kind === 'cipher'
      ? yourGrid.words.flat().filter((c) => c.wrong).length
      : yourGrid.kind === 'persons'
        ? yourGrid.people.filter((x) => x.wrong).length
        : 'wrong' in yourGrid
          ? (yourGrid.wrong?.length ?? 0)
          : 0
    : 0;

  const tone = result.outcome === 'correct' ? 'correct' : result.outcome === 'revealed' ? 'revealed' : result.timedOut ? 'timeout' : result.check && result.check.score > 0 ? 'partial' : 'incorrect';
  const sub = tone === 'correct' ? null : tone === 'revealed' ? '— this attempt counts as not solved' : '— see why below';
  return (
    <section className={`result result-${result.outcome} tone-${tone}`} aria-labelledby="result-heading">
      <div className="result-head">
        <ResultMark tone={tone} />
        <h3 id="result-heading">
          <span className="result-headline">{headline}</span>
          {sub && <span className="result-sub"> {sub}</span>}
        </h3>
        <div className="result-stats">
          {recorded ? (
            <span className="result-xp">
              +<CountUp to={result.xp} /> XP
            </span>
          ) : (
            <span>Not recorded</span>
          )}
          <span>
            {hintsUsed} hint{hintsUsed === 1 ? '' : 's'}
          </span>
          <span>{formatTime(elapsed)}</span>
          {result.check?.detail && <span>{result.check.detail}</span>}
        </div>
      </div>

      {yours && result.outcome !== 'revealed' && (
        <p className="your-answer">
          <span className="label">Your answer:</span> {yours}
        </p>
      )}

      <div className="correct-answer">
        <span className="label">Correct answer</span>
        <p className="answer-text">{ex.answer}</p>
        {ex.answerVisual && !yourGrid && (
          <div className="answer-visual">
            <VisualView v={ex.answerVisual} size="md" />
          </div>
        )}
        {ex.sandbox && <ScaleSandbox coins={ex.sandbox.coins} fake={ex.sandbox.fake} known={ex.sandbox.known} />}
        {ex.table && <Blocks blocks={[{ type: 'table', headers: ex.table.headers, rows: ex.table.rows, caption: ex.table.caption, rowHeaders: true }]} />}
        {yourGrid && (
          <div className="grid-compare">
            <figure>
              <VisualView v={yourGrid} size="md" />
              <figcaption>
                {yourGrid.kind === 'pixels'
                  ? 'Your picture'
                  : yourGrid.kind === 'cipher'
                    ? 'Your decoding'
                    : yourGrid.kind === 'persons'
                      ? 'Your marks'
                      : yourGrid.kind === 'sum'
                        ? 'Your digits'
                        : yourGrid.kind === 'code-board'
                          ? 'Your guesses, and how many codes still fitted after each'
                          : yourGrid.kind === 'minefield'
                            ? 'Your field, with every mine shown'
                            : yourGrid.kind === 'lights'
                              ? 'Your presses, on the starting board'
                              : yourGrid.kind === 'pipes'
                                ? 'Your pipes'
                                : yourGrid.kind === 'loop'
                                  ? 'Your lines'
                                  : yourGrid.kind === 'marked'
                                    ? 'Your board'
                                    : yourGrid.kind === 'links'
                                      ? 'Your map'
                                      : 'Your grid'}
                {wrongCount
                  ? yourGrid.kind === 'cipher'
                    ? ' (wrong letters crossed)'
                    : yourGrid.kind === 'persons'
                      ? ' (wrong marks crossed)'
                      : yourGrid.kind === 'sum'
                        ? ' (wrong digits crossed)'
                        : ' (wrong cells crossed)'
                  : ''}
              </figcaption>
            </figure>
            {ex.answerVisual && (
              <figure>
                <VisualView v={ex.answerVisual} size="md" />
                <figcaption>{yourGrid.kind === 'code-board' ? 'One good game' : 'Solution'}</figcaption>
              </figure>
            )}
          </div>
        )}
      </div>

      {it.type === 'mines' && puzzle.answer.type === 'mines' && response?.type === 'mines' && result.outcome !== 'revealed' && (
        <MinesPath interaction={it} mines={puzzle.answer.mines} moves={response.moves} />
      )}

      {choiceList && correctChoice && (
        <ChoiceGrid
          name="review"
          choices={choiceList}
          selected={response?.type === 'choice' ? [response.id] : []}
          onSelect={() => undefined}
          disabled
          correctIds={[correctChoice]}
          columns={it.type === 'choice' ? it.columns : undefined}
        />
      )}
      {it.type === 'glyphs' && puzzle.answer.type === 'glyphs' && <GlyphInput interaction={it} value={response} onChange={() => undefined} disabled correct={puzzle.answer.indices} />}
      {it.type === 'cell' && puzzle.answer.type === 'cell' && <CellInput interaction={it} value={response} onChange={() => undefined} disabled correctIndex={puzzle.answer.index} />}

      {canShow(puzzle) &&
        (showing ? (
          <Suspense fallback={<p className="muted">Getting the pictures ready…</p>}>
            <ShowMe puzzle={puzzle} onStep={setShownStep} onClose={() => setShowing(false)} />
          </Suspense>
        ) : (
          <button
            type="button"
            className="btn btn-secondary show-me-open"
            ref={showBtn}
            onClick={() => {
              showUsed.current = true;
              setAllSteps(true);
              setShowing(true);
            }}
          >
            <Icon name="play" /> Show me
          </button>
        ))}

      <div className="explain">
        <div className="rule-box">
          <h4>Why</h4>
          <p>{ex.rule}</p>
        </div>
        <h4>Step by step</h4>
        <ol className="steps">
          {steps.map((s, i) => (
            <li key={i} className={shownStep === i ? 'is-shown' : undefined} aria-current={shownStep === i ? 'step' : undefined}>
              {s}
            </li>
          ))}
        </ol>
        {!allSteps && (
          <button type="button" className="link-btn" onClick={() => setAllSteps(true)}>
            Show all {ex.steps.length} steps
          </button>
        )}
        {ex.alternatives.length > 0 && (
          <details className="alternatives-box" open={ex.alternatives.length <= 3}>
            <summary>
              <h4>Why the alternatives fail</h4>
              <span className="muted small">
                {ex.alternatives.length} option{ex.alternatives.length === 1 ? '' : 's'}
              </span>
            </summary>
            <ul className="alternatives">
              {ex.alternatives.map((a, i) => {
                // Name the option's text too, so the list reads naturally even
                // when the player typed an answer and never saw the options.
                const text = a.choiceId ? optionText(puzzle, a.choiceId) : null;
                const vis = a.choiceId ? optionVisual(puzzle, a.choiceId) : null;
                return (
                  <li key={i} className={vis ? 'has-visual' : undefined}>
                    {vis && (
                      <span className="alt-visual">
                        <VisualView v={vis} size="sm" />
                      </span>
                    )}
                    <span>
                      <strong>
                        {a.label}
                        {text && !a.label.includes(text) ? ` (“${text}”)` : ''}:
                      </strong>{' '}
                      {a.reason}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        <h4>Skills practised</h4>
        <ul className="skills">
          {ex.skills.map((s) => (
            <li key={s} className="skill-chip">
              {s}
            </li>
          ))}
        </ul>
      </div>

      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onNext} ref={nextRef}>
          {nextLabel ?? 'Next puzzle'} <Icon name="arrow" />
        </button>
        {canShare && <SharePuzzle puzzle={puzzle} />}
      </div>
    </section>
  );
}

function optionVisual(puzzle: Puzzle, choiceId: string): Visual | null {
  const i = puzzle.interaction;
  const list = i.type === 'choice' || i.type === 'investigation' ? i.choices : undefined;
  return list?.find((x) => x.id === choiceId)?.visual ?? null;
}

/** The result's mark: a tick drawn in, a cross, an open lock, a clock or a half circle — each a different shape. */
function ResultMark({ tone }: { tone: 'correct' | 'incorrect' | 'revealed' | 'timeout' | 'partial' }) {
  return (
    <svg className={`result-mark mark-${tone}`} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="17" className="rm-ring" />
      {tone === 'correct' && <path d="M12 20.5 l5.5 5.5 l11 -12" className="rm-draw" pathLength={1} />}
      {tone === 'incorrect' && <path d="M14 14 l12 12 M26 14 l-12 12" className="rm-line" />}
      {tone === 'revealed' && <path d="M14 19 h12 v9 h-12 z M17 19 v-3 a3.5 3.5 0 0 1 7 -1" className="rm-line" />}
      {tone === 'timeout' && <path d="M20 12 v8 l5 4" className="rm-line" />}
      {tone === 'partial' && <path d="M20 3 a17 17 0 0 1 0 34 z" className="rm-fill" />}
    </svg>
  );
}

/** Counts up to a number over about 400 ms (at once with reduced motion). */
function CountUp({ to }: { to: number }) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced || to <= 0 || typeof window.requestAnimationFrame !== 'function') {
      setN(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 400);
      setN(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, reduced]);
  return (
    <>
      <span aria-hidden="true">{n}</span>
      <span className="sr-only">{to}</span>
    </>
  );
}

function optionText(puzzle: Puzzle, choiceId: string): string | null {
  const i = puzzle.interaction;
  const list = i.type === 'choice' || i.type === 'investigation' ? i.choices : i.type === 'text' || i.type === 'number' ? i.fallback : undefined;
  const c = list?.find((x) => x.id === choiceId);
  return c?.text && !c.visual ? c.text : null;
}
