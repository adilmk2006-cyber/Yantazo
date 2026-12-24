/**
 * Main navigation (Phase 6a). Wide screens: a top bar with the main
 * destinations and a "More" menu for History and Settings. Narrow screens:
 * a bottom tab bar with five destinations (Daily and Heist grouped under
 * "Challenges") and "More". The active destination is marked by shape (a
 * bar under or above it, a filled tile) and colour, and by aria-current.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { href } from '../router';
import { hit } from '../shortcuts';
import { Icon } from './Icon';

export interface NavItem {
  path: string;
  label: string;
  /** Shorter label for the tab bar. */
  short?: string;
  icon: string;
}

/** A button that opens a small list of links (disclosure pattern: Escape closes, focus returns). */
export function MenuButton({
  label,
  icon,
  items,
  active,
  isActive,
  placement,
  className,
}: {
  label: string;
  icon: string;
  items: NavItem[];
  active: boolean;
  isActive(p: string): boolean;
  placement: 'below' | 'above';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLAnchorElement>('a')?.focus();
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onHash = () => setOpen(false);
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('hashchange', onHash);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('hashchange', onHash);
    };
  }, [open]);
  return (
    <div
      className={`menu ${className ?? ''}${open ? ' is-open' : ''}`}
      ref={wrap}
      onKeyDown={(e) => {
        if (hit(e, 'global.close') && open) {
          e.stopPropagation();
          setOpen(false);
          btn.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={btn}
        className={`menu-btn${active ? ' is-active' : ''}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        aria-label={active ? `${label} (current section)` : label}
      >
        <Icon name={icon} />
        <span className="nav-label" aria-hidden="true">
          {label}
        </span>
        <span className="nav-short" aria-hidden="true">
          {label}
        </span>
        <Icon name="arrow" size={12} className={`menu-caret ${placement}`} />
      </button>
      <ul id={id} className={`menu-list menu-${placement}`} hidden={!open}>
        {items.map((n) => (
          <li key={n.path}>
            <a href={href(n.path)} className={isActive(n.path) ? 'is-active' : undefined} aria-current={isActive(n.path) ? 'page' : undefined} onClick={() => setOpen(false)}>
              <Icon name={n.icon} /> {n.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TopNav({ primary, more, isActive }: { primary: NavItem[]; more: NavItem[]; isActive(p: string): boolean }) {
  return (
    <nav aria-label="Main" className="topnav">
      <ul className="nav">
        {primary.map((n) => (
          <li key={n.path}>
            <a href={href(n.path)} className={isActive(n.path) ? 'is-active' : undefined} aria-current={isActive(n.path) ? 'page' : undefined} aria-label={n.label}>
              <Icon name={n.icon} />
              <span className="nav-label" aria-hidden="true">
                {n.label}
              </span>
              <span className="nav-short" aria-hidden="true">
                {n.short ?? n.label}
              </span>
            </a>
          </li>
        ))}
        <li>
          <MenuButton label="More" icon="menu" items={more} active={more.some((n) => isActive(n.path))} isActive={isActive} placement="below" />
        </li>
      </ul>
    </nav>
  );
}

export function TabBar({ tabs, challenges, more, isActive }: { tabs: NavItem[]; challenges: NavItem[]; more: NavItem[]; isActive(p: string): boolean }) {
  return (
    <nav aria-label="Main" className="tabbar">
      <ul>
        {tabs.map((n) => (
          <li key={n.path}>
            <a href={href(n.path)} className={`tab${isActive(n.path) ? ' is-active' : ''}`} aria-current={isActive(n.path) ? 'page' : undefined} aria-label={n.label}>
              <Icon name={n.icon} />
              <span className="tab-label" aria-hidden="true">
                {n.short ?? n.label}
              </span>
            </a>
          </li>
        ))}
        <li>
          <MenuButton className="tab-menu" label="Challenges" icon="star" items={challenges} active={challenges.some((n) => isActive(n.path))} isActive={isActive} placement="above" />
        </li>
        <li>
          <MenuButton className="tab-menu" label="More" icon="menu" items={more} active={more.some((n) => isActive(n.path))} isActive={isActive} placement="above" />
        </li>
      </ul>
    </nav>
  );
}
