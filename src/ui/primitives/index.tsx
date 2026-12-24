/**
 * Reusable UI primitives (Phase 2, F6). New UI uses these instead of ad-hoc
 * markup so behaviour, keyboard support and styling stay consistent.
 * Styles: src/styles/components.css (all values from tokens.css).
 *
 * Accessibility rules every primitive follows: visible text for every state
 * (never colour alone), full keyboard operation, focus rings kept, and no
 * motion when data-motion="reduced".
 */
import { cloneElement, forwardRef, isValidElement, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, KeyboardEvent, ReactElement, ReactNode } from 'react';
import { Icon } from '../components/Icon';
import type { Category } from '../../engine/types';
import { CATEGORY_INFO } from '../../engine/types';
import { hit, useShortcutScope } from '../shortcuts';

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ */
/* Button                                                               */
/* ------------------------------------------------------------------ */

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  icon?: string;
  /** Shows a spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, loading = false, disabled, className, type = 'button', children, ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={cx('ui-btn', `ui-btn-${variant}`, size === 'lg' && 'ui-btn-lg', className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      <span className="ui-btn-label">{children}</span>
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  /** Required: the accessible name (icons are decorative). */
  label: string;
  pressed?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ icon, label, pressed, className, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} className={cx('ui-btn', 'ui-btn-icon', pressed && 'is-on', className)} aria-label={label} aria-pressed={pressed} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
});

/* ------------------------------------------------------------------ */
/* Card, Panel, Badge, Chip                                             */
/* ------------------------------------------------------------------ */

export function Card({ children, href, className, category }: { children: ReactNode; href?: string; className?: string; category?: Category }) {
  const cls = cx('ui-card', href && 'is-interactive', category && `cat-${category}`, className);
  return href ? (
    <a className={cls} href={href}>
      {children}
    </a>
  ) : (
    <div className={cls}>{children}</div>
  );
}

export function Panel({ title, actions, children, className, headingLevel = 2 }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; headingLevel?: 2 | 3 }) {
  const id = useId();
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section className={cx('ui-panel', className)} aria-labelledby={title ? id : undefined}>
      {(title || actions) && (
        <div className="ui-panel-head">
          {title && <H id={id}>{title}</H>}
          {actions && <div className="ui-row">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
const TONE_ICON: Record<Tone, string | null> = { neutral: null, info: 'bulb', success: 'check', warning: 'flame', danger: 'cross' };

/** A short status label. The text carries the meaning; the icon and colour only reinforce it. */
export function Badge({ tone = 'neutral', icon, children }: { tone?: Tone; icon?: string | null; children: ReactNode }) {
  const name = icon === undefined ? TONE_ICON[tone] : icon;
  return (
    <span className={cx('ui-badge', `ui-badge-${tone}`)}>
      {name && <Icon name={name} size={14} />}
      {children}
    </span>
  );
}

/** Category chip (icon + name), or a selectable filter chip when onToggle is given. */
export function Chip({ category, children, selected, onToggle }: { category?: Category; children?: ReactNode; selected?: boolean; onToggle?: () => void }) {
  const info = category ? CATEGORY_INFO[category] : null;
  const body = (
    <>
      {info && <Icon name={info.icon} size={14} />}
      {children ?? info?.short}
    </>
  );
  const cls = cx('ui-chip', category && `cat-${category}`, selected && 'is-on');
  return onToggle ? (
    <button type="button" className={cls} aria-pressed={!!selected} onClick={onToggle}>
      {body}
      {selected && <span className="sr-only"> (selected)</span>}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  );
}

/* ------------------------------------------------------------------ */
/* Roving focus helper                                                  */
/* ------------------------------------------------------------------ */

/** Arrow/Home/End navigation for a row of items; returns the new index or null. */
function rovingIndex(e: KeyboardEvent, index: number, count: number): number | null {
  if (hit(e, 'options.next')) return (index + 1) % count;
  if (hit(e, 'options.previous')) return (index - 1 + count) % count;
  if (hit(e, 'options.first')) return 0;
  if (hit(e, 'options.last')) return count - 1;
  return null;
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                 */
/* ------------------------------------------------------------------ */

export interface TabItem {
  id: string;
  label: ReactNode;
  badge?: ReactNode;
}

/** Accessible tablist: one Tab stop, arrows/Home/End move and activate. Pair with <TabPanel>. */
export function Tabs({ label, tabs, active, onChange, idPrefix }: { label: string; tabs: TabItem[]; active: string; onChange(id: string): void; idPrefix: string }) {
  useShortcutScope('options');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div className="ui-tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => {
        const on = t.id === active;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${t.id}`}
            aria-selected={on}
            aria-controls={`${idPrefix}-panel-${t.id}`}
            tabIndex={on ? 0 : -1}
            className={cx('ui-tab', on && 'is-on')}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => {
              const n = rovingIndex(e, i, tabs.length);
              if (n === null) return;
              e.preventDefault();
              onChange(tabs[n].id);
              refs.current[n]?.focus();
            }}
          >
            {t.label}
            {t.badge !== undefined && <span className="ui-tab-badge">{t.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idPrefix, id, active, children }: { idPrefix: string; id: string; active: string; children: ReactNode }) {
  if (id !== active) return null;
  return (
    <div role="tabpanel" id={`${idPrefix}-panel-${id}`} aria-labelledby={`${idPrefix}-tab-${id}`} tabIndex={0} className="ui-tabpanel">
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toggle and SegmentedControl                                          */
/* ------------------------------------------------------------------ */

/** On/off switch. The state is written out ("On"/"Off"), not only coloured. */
export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange(next: boolean): void; label: string; description?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="ui-toggle-row">
      <span className="ui-toggle-text">
        <span id={`${id}-label`} className="ui-toggle-label">
          {label}
        </span>
        {description && (
          <span id={`${id}-desc`} className="ui-toggle-desc">
            {description}
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        className={cx('ui-toggle', checked && 'is-on')}
        onClick={() => onChange(!checked)}
      >
        <span className="ui-toggle-track" aria-hidden="true">
          <span className="ui-toggle-thumb" />
        </span>
        <span className="ui-toggle-state">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

export interface SegmentOption<T extends string | number | null> {
  value: T;
  label: ReactNode;
}

/** Single choice from a few options: a radio group with one Tab stop and arrow-key movement. */
export function SegmentedControl<T extends string | number | null>({ label, options, value, onChange }: { label: string; options: SegmentOption<T>[]; value: T; onChange(v: T): void }) {
  useShortcutScope('options');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div className="ui-segmented" role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={i === current ? 0 : -1}
            className={cx('ui-segment', on && 'is-on')}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const n = rovingIndex(e, i, options.length);
              if (n === null) return;
              e.preventDefault();
              onChange(options[n].value);
              refs.current[n]?.focus();
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dialog                                                               */
/* ------------------------------------------------------------------ */

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal dialog: focus moves inside on open, Tab and Shift+Tab stay inside,
 * Esc closes, and focus returns to whatever had it before opening.
 */
export function Dialog({ open, title, onClose, children, actions, describedBy }: { open: boolean; title: string; onClose(): void; children: ReactNode; actions?: ReactNode; describedBy?: string }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? box.current)?.focus();
    return () => {
      returnTo.current?.focus?.();
    };
  }, [open]);

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (hit(e, 'global.close')) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    },
    [onClose],
  );

  if (!open) return null;
  return (
    <div className="ui-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="ui-dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={describedBy} tabIndex={-1} onKeyDown={onKeyDown}>
        <h2 id={`${id}-title`} className="ui-dialog-title">
          {title}
        </h2>
        <div className="ui-dialog-body">{children}</div>
        {actions && <div className="ui-dialog-actions">{actions}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                               */
/* ------------------------------------------------------------------ */

export interface ToastItem {
  id: number;
  title: string;
  body?: string;
  tone?: 'success' | 'info' | 'warning';
}

/** Polite live region holding the current toasts. */
export function ToastRegion({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss(id: number): void }) {
  return (
    <div className="ui-toasts" role="status" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div key={t.id} className={cx('ui-toast', `ui-toast-${t.tone ?? 'info'}`)}>
          <Icon name={t.tone === 'success' ? 'check' : t.tone === 'warning' ? 'flame' : 'bulb'} />
          <div className="ui-toast-text">
            <strong>{t.title}</strong>
            {t.body && <p>{t.body}</p>}
          </div>
          <button type="button" className="ui-btn ui-btn-icon" onClick={() => onDismiss(t.id)} aria-label={`Dismiss: ${t.title}`}>
            <Icon name="cross" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ProgressBar, EmptyState, Tooltip                                     */
/* ------------------------------------------------------------------ */

export function ProgressBar({ value, max = 100, label, valueText, showValue }: { value: number; max?: number; label: string; valueText?: string; showValue?: boolean }) {
  const clamped = Math.max(0, Math.min(max, value));
  const text = valueText ?? `${Math.round((clamped / Math.max(1, max)) * 100)}%`;
  return (
    <div className="ui-progress-row">
      <div className="ui-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={clamped} aria-valuetext={text}>
        <span style={{ width: `${(clamped / Math.max(1, max)) * 100}%` }} />
      </div>
      {showValue && <span className="ui-progress-value">{text}</span>}
    </div>
  );
}

export function EmptyState({ icon = 'vault', title, children, action }: { icon?: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      <span className="ui-empty-art" aria-hidden="true">
        <Icon name={icon} size={40} />
      </span>
      <h3>{title}</h3>
      {children && <div className="ui-empty-body">{children}</div>}
      {action}
    </div>
  );
}

/**
 * Tooltip that also works from the keyboard: it opens when the trigger gets
 * focus or the pointer, closes on blur, pointer leave or Esc, and is linked
 * to the trigger with aria-describedby.
 */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactElement }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  if (!isValidElement(children)) return children;
  const child = children as ReactElement<Record<string, unknown>>;
  const chain = (name: string, fn: () => void) => (e: unknown) => {
    (child.props[name] as ((e: unknown) => void) | undefined)?.(e);
    fn();
  };
  return (
    <span className="ui-tooltip-wrap">
      {cloneElement(child, {
        'aria-describedby': open ? id : undefined,
        onFocus: chain('onFocus', () => setOpen(true)),
        onBlur: chain('onBlur', () => setOpen(false)),
        onMouseEnter: chain('onMouseEnter', () => setOpen(true)),
        onMouseLeave: chain('onMouseLeave', () => setOpen(false)),
        onKeyDown: (e: KeyboardEvent) => {
          (child.props.onKeyDown as ((e: KeyboardEvent) => void) | undefined)?.(e);
          if (hit(e, 'global.close')) setOpen(false);
        },
      })}
      {open && (
        <span role="tooltip" id={id} className="ui-tooltip">
          {content}
        </span>
      )}
    </span>
  );
}
