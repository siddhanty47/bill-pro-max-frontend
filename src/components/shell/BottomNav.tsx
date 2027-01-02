/**
 * @file Phone bottom bar: Home (our logo, rolling once when tapped) · Search · New · Assistant · Menu, without the ones the role can't
 * use. Home is a link (and closes any
 * open panel); the others toggle their panel through the `?panel=` marker.
 */
import { useState, type MouseEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { holdKeyboard } from '../../lib/holdKeyboard';
import { CoinMark, Icon, type IconName } from '../ui';
import { usePhonePanel, type PhonePanel } from './usePhonePanel';
import { useAccess } from '../../access/AccessContext';
import { createActionsFor } from './createActions';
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
  const access = useAccess();
  const has: Partial<Record<PhonePanel, boolean>> = {
    search: access.can('read', 'challan'),
    new: createActionsFor(access).length > 0,
    assistant: access.can('read', 'business'),
    menu: true,
  };
  const tabs = TABS.filter(t => has[t.panel]);

  const [rolls, setRolls] = useState(0);

  const onHome = (e: MouseEvent) => {
    setRolls(n => n + 1);
    if (!panel) return;
    e.preventDefault();
    goFromPanel('/');
  };

  return (
    <nav aria-label="Primary" className={styles.nav}>
      <Link
        to="/"
        data-look="home"
        onClick={onHome}
        aria-current={homeCurrent ? 'page' : undefined}
        className={`${styles.tab} ${homeCurrent ? styles.active : ''}`}
      >
        <span className={styles.icon}>
          <CoinMark rolls={rolls} size={24} />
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
            data-look={t.panel}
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
