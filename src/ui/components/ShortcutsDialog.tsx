/** Phase 9.2 — the "?" dialog, built from the shortcut registry. */
import { Fragment, useEffect } from 'react';
import { Dialog } from '../primitives';
import type { Shortcut } from '../shortcuts';
import { currentShortcuts, hit, isTyping, keyParts, setShortcutsOpen, useShortcutsOpen } from '../shortcuts';

function Keys({ s }: { s: Shortcut }) {
  if (s.typed) return <kbd>{s.typed}</kbd>;
  return (
    <>
      <span aria-hidden="true">
        {s.keys.map((k, i) => (
          <Fragment key={k}>
            {i > 0 && ' or '}
            {keyParts(k).map((p, j) => (
              <Fragment key={p.show}>
                {j > 0 && ' + '}
                <kbd>{p.show}</kbd>
              </Fragment>
            ))}
          </Fragment>
        ))}
      </span>
      <span className="sr-only">
        {s.keys
          .map((k) =>
            keyParts(k)
              .map((p) => p.say)
              .join(' + '),
          )
          .join(' or ')}
      </span>
    </>
  );
}

export function ShortcutsDialog() {
  const open = useShortcutsOpen();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !hit(e, 'global.help') || isTyping(e.target)) return;
      // never on top of another dialog
      if (!open && document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      setShortcutsOpen(!open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  // leaving the page closes the list, which was built for the old one
  useEffect(() => {
    const close = () => setShortcutsOpen(false);
    window.addEventListener('hashchange', close);
    return () => {
      window.removeEventListener('hashchange', close);
      close();
    };
  }, []);
  return (
    <Dialog
      open={open}
      title="Keyboard shortcuts"
      onClose={() => setShortcutsOpen(false)}
      actions={
        <button type="button" className="btn btn-primary" onClick={() => setShortcutsOpen(false)}>
          Close
        </button>
      }
    >
      {open && (
        <div className="shortcuts" tabIndex={0} role="group" aria-label="List of shortcuts">
          {currentShortcuts().map((g) => (
            <section key={g.scope} aria-label={g.title}>
              <h3>{g.title}</h3>
              <dl>
                {g.items.map((s) => (
                  <div key={s.id} data-shortcut={s.id}>
                    <dt>
                      <Keys s={s} />
                    </dt>
                    <dd>{s.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <p className="muted small">Shortcuts pause while you are typing in a field or a letter box.</p>
        </div>
      )}
    </Dialog>
  );
}
