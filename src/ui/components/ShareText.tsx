/** A button that copies text, with a selectable text box when the browser does not allow copying. */
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useGame } from '../GameContext';
import { Dialog } from '../primitives';

/** Copies to the clipboard; false when the browser has no clipboard or refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function CopyButton({ text, children, done = 'Copied', className = 'btn btn-secondary' }: { text: string; children: ReactNode; done?: string; className?: string }) {
  const { pushToast } = useGame();
  const [manual, setManual] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={async () => {
          if (await copyText(text)) pushToast({ title: done, tone: 'success' });
          else setManual(true);
        }}
      >
        {children}
      </button>
      <Dialog
        open={manual}
        title="Copy this text"
        onClose={() => setManual(false)}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setManual(false)}>
            Close
          </button>
        }
      >
        <p>Your browser did not allow copying. Select the text and copy it yourself.</p>
        <textarea ref={box} className="copy-box" readOnly rows={Math.min(8, text.split('\n').length + 1)} value={text} aria-label="Text to copy" onFocus={(e) => e.target.select()} />
      </Dialog>
    </>
  );
}
