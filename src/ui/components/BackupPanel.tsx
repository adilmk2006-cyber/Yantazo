/**
 * Phase 9.1 — export and import of all progress, and the reminder to make a
 * backup. An import is checked, previewed and confirmed before it replaces
 * anything. All text from the file is shown as plain text.
 */
import { useRef, useState } from 'react';
import type { BackupResult, ProgressSummary } from '../../state/backup';
import { MAX_BACKUP_BYTES, TOO_BIG, backupDue, backupFileName, makeBackup, readBackup, summarize } from '../../state/backup';
import { useGame } from '../GameContext';
import { downloadBlob, readTextFile } from '../download';
import { Dialog, Toggle } from '../primitives';
import { Icon } from './Icon';

type Good = Extract<BackupResult, { ok: true }>;
type Step = { at: 'error'; message: string } | { at: 'changed' | 'preview' | 'confirm'; backup: Good };

function useExport() {
  const game = useGame();
  return () => {
    const now = new Date();
    try {
      downloadBlob(backupFileName(now), new Blob([makeBackup(game.snapshot(), now)], { type: 'application/json' }));
    } catch {
      game.pushToast({ title: 'The backup could not be saved', body: 'Your browser refused the download.', tone: 'warning' });
      return;
    }
    game.noteBackup('saved');
    game.pushToast({ title: 'Backup file created', body: `${backupFileName(now)} — keep it somewhere safe.`, tone: 'success' });
  };
}

const niceDate = (d: string | null) => {
  if (!d) return 'unknown';
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

const ROWS: { label: string; show(s: ProgressSummary): string }[] = [
  { label: 'Level', show: (s) => String(s.level) },
  { label: 'XP', show: (s) => s.xp.toLocaleString('en-GB') },
  { label: 'Puzzles solved', show: (s) => s.solved.toLocaleString('en-GB') },
  { label: 'Cases solved', show: (s) => `${s.casesSolved} of ${s.caseCount}` },
  { label: 'Daily streak', show: (s) => `${s.dailyStreak} day${s.dailyStreak === 1 ? '' : 's'}` },
];

export function BackupPanel() {
  const game = useGame();
  const exportNow = useExport();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step | null>(null);
  const close = () => setStep(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) return setStep({ at: 'error', message: TOO_BIG });
    let text: string;
    try {
      text = await readTextFile(file);
    } catch {
      return setStep({ at: 'error', message: 'This file could not be opened.' });
    }
    const r = readBackup(text);
    setStep(r.ok ? { at: r.checksumOk ? 'preview' : 'changed', backup: r } : { at: 'error', message: r.error });
  };

  const cancel = (
    <button type="button" className="btn btn-ghost" onClick={close}>
      Cancel
    </button>
  );
  const backup = step && step.at !== 'error' ? step.backup : null;
  const now = summarize(game);

  return (
    <div className="backup-panel">
      <div className="danger-row">
        <div>
          <strong>Back up your progress</strong>
          <span className="muted small">
            Clearing your browser data or changing device loses everything unless you have a backup file.{' '}
            {game.meta.backupDay === null ? 'You have not made one yet.' : `Last one: ${niceDate(new Date(Date.UTC(2000, 0, 1 + game.meta.backupDay)).toISOString().slice(0, 10))}.`}
          </span>
        </div>
        <button type="button" className="btn btn-primary" onClick={exportNow}>
          Export progress
        </button>
      </div>
      <div className="danger-row">
        <div>
          <strong>Restore a backup</strong>
          <span className="muted small">Choose a backup file. You see what is in it before anything changes.</span>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => input.current?.click()}>
          Import progress…
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Backup file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ''; // so choosing the same file again works
            void pick(file);
          }}
        />
      </div>
      <Toggle
        checked={game.settings.backupReminder}
        onChange={(v) => game.setSettings({ backupReminder: v })}
        label="Remind me to back up"
        description="Shows a message on the Home page after every 30 days."
      />

      <Dialog
        open={step?.at === 'error'}
        title="This file can’t be imported"
        onClose={close}
        actions={
          <button type="button" className="btn btn-primary" onClick={close}>
            Close
          </button>
        }
      >
        <p>{step?.at === 'error' ? step.message : ''}</p>
        <p>Your progress has not changed.</p>
      </Dialog>

      <Dialog
        open={step?.at === 'changed'}
        title="This file was edited or damaged"
        onClose={close}
        actions={
          <>
            {cancel}
            <button type="button" className="btn btn-secondary" onClick={() => backup && setStep({ at: 'preview', backup })}>
              Import anyway…
            </button>
          </>
        }
      >
        <p>This file was edited or damaged after it was exported, so some of it may be wrong or missing. Import anyway? You will see what it contains first.</p>
      </Dialog>

      <Dialog
        open={step?.at === 'preview'}
        title="Restore this backup?"
        onClose={close}
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={exportNow}>
              Save a copy of my current progress first
            </button>
            <button type="button" className="btn btn-primary" onClick={() => backup && setStep({ at: 'confirm', backup })}>
              Continue
            </button>
            {cancel}
          </>
        }
      >
        {backup && (
          <>
            <p>
              Backup made on <strong>{niceDate(backup.date)}</strong> with MINDVAULT {backup.app}.
            </p>
            <table className="ui-table backup-table">
              <caption className="sr-only">The backup compared with this device</caption>
              <thead>
                <tr>
                  <td />
                  <th scope="col">Backup</th>
                  <th scope="col">On this device</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td>{r.show(backup.summary)}</td>
                    <td>{r.show(now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {backup.ignored.length > 0 && <p className="muted small">Ignored, because this version does not use it: {backup.ignored.slice(0, 6).join(', ')}.</p>}
          </>
        )}
      </Dialog>

      <Dialog
        open={step?.at === 'confirm'}
        title="Replace all progress on this device?"
        onClose={close}
        actions={
          <>
            {cancel}
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (!backup) return;
                game.replaceAll(backup.data);
                close();
                game.pushToast({ title: 'Backup restored', body: `Level ${backup.summary.level}, ${backup.summary.solved} puzzles solved.`, tone: 'success' });
              }}
            >
              Replace everything
            </button>
          </>
        }
      >
        <p>
          Your statistics, achievements, saved puzzles, daily and heist records, mystery progress and settings on this device are replaced by the ones in the backup. Without a copy of your current
          progress, this cannot be undone.
        </p>
      </Dialog>
    </div>
  );
}

/** Home: suggests a backup after every 30 days, until it is saved or dismissed. */
export function BackupReminder() {
  const game = useGame();
  const exportNow = useExport();
  if (!backupDue(game)) return null;
  return (
    <aside className="card reminder-card" aria-labelledby="backup-reminder-h">
      <Icon name="vault" size={26} />
      <div>
        <h2 id="backup-reminder-h">Back up your progress?</h2>
        <p className="muted small">Your progress lives only in this browser. A backup file keeps it safe if the browser’s data is cleared or you change device.</p>
      </div>
      <div className="reminder-actions">
        <button type="button" className="btn btn-primary" onClick={exportNow}>
          Export progress
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => game.noteBackup('dismissed')}>
          Not now
        </button>
      </div>
    </aside>
  );
}
