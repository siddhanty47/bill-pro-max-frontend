/**
 * @file Phone bottom bar: Home · Search · New · Assistant · Menu (the employee role: Home · Menu). Home is a link (and closes any
 * open panel); the others toggle their panel through the `?panel=` marker.
 */
import type { MouseEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { holdKeyboard } from '../../lib/holdKeyboard';
import { Icon, type IconName } from '../ui';
import { usePhonePanel, type PhonePanel } from './usePhonePanel';
import { useMyMembership } from '../../hooks/useMyMembership';
import styles from './BottomNav.module.css';

const TABS: { panel: PhonePanel; label: string; icon: IconName }[] = [
  { panel: 'search', label: 'Search', icon: 'search' },
  { panel: 'new', label: 'New', icon: 'plus' },
  { panel: 'assistant', label: 'Assistant', icon: 'spark' },
  { panel: 'menu', label: 'Menu', icon: 'menu' },
];

export function BottomNav() {
  const { pathname } = useLocation();
  const { panel, open, close, goFromPanel } = usePhonePanel();
  const homeCurrent = pathname === '/' && !panel;
  // The employee role has nothing to search, create or ask about: Home and Menu only
  const { role } = useMyMembership();
  const tabs = role === 'employee' ? TABS.filter(t => t.panel === 'menu') : TABS;

  const onHome = (e: MouseEvent) => {
    if (!panel) return;
    e.preventDefault();
    goFromPanel('/');
  };

  return (
    <nav aria-label="Primary" className={styles.nav}>
      <Link
        to="/"
        onClick={onHome}
        aria-current={homeCurrent ? 'page' : undefined}
        className={`${styles.tab} ${homeCurrent ? styles.active : ''}`}
      >
        <span className={styles.icon}>
          <Icon name="dashboard" size={22} />
        </span>
        <span className={styles.label}>Home</span>
      </Link>
      {tabs.map(t => {
        // The Menu's Business screen is part of the Menu; tapping Menu there goes back to it
        const on = panel === t.panel || (t.panel === 'menu' && panel === 'businesses');
        const cls = [styles.tab, on ? styles.active : '', t.panel === 'new' ? styles.create : '']
          .filter(Boolean)
          .join(' ');
        return (
          <button
            key={t.panel}
            type="button"
            className={cls}
            aria-pressed={on}
            onClick={() => {
              if (t.panel === 'search' && !on) holdKeyboard();
              if (on) close();
              else open(t.panel);
            }}
          >
            <span className={`${styles.icon} ${t.panel === 'new' ? styles.createIcon : ''}`}>
              <Icon name={t.icon} size={22} />
            </span>
            <span className={styles.label}>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
