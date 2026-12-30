/**
 * @fileoverview Prev/Next pager for record detail pages
 * @description Steps through the list the record was opened from (hooks/useRecordStep).
 * Hotkeys: `[` previous, `]` next. On phones `RecordDeck` draws it above the sliding cards,
 * where it stays put; on desktop `DetailPageShell` draws it beside the back link.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useHotkey } from '../hooks/useHotkey';
import { useRecordStep } from '../hooks/useRecordStep';
import { navPosition } from '../utils/recordNav';
import { CoinLoader, IconButton } from './ui';
import styles from './RecordPager.module.css';

// On desktop the page (and this pager) remounts per record, so focus is handed over via module state.
let pendingFocus: 'prev' | 'next' | null = null;

export function RecordPager({
  noun,
  hideWithoutList = false,
  className,
  beforeGo,
}: {
  noun: string;
  /** Phones: draw nothing when the record was not opened from a list */
  hideWithoutList?: boolean;
  /** Placement only */
  className?: string;
  /** Runs just before the record changes */
  beforeGo?: () => void;
}) {
  const { pathname } = useLocation();
  const { nav, hasPrev, hasNext, busy, step } = useRecordStep();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!pendingFocus) return;
    const [prevBtn, nextBtn] = Array.from(navRef.current?.querySelectorAll('button') ?? []);
    const wanted = pendingFocus === 'prev' ? prevBtn : nextBtn;
    const other = pendingFocus === 'prev' ? nextBtn : prevBtn;
    pendingFocus = null;
    (wanted && !wanted.disabled ? wanted : other)?.focus();
  }, [pathname]);

  const guarded = (dir: -1 | 1) => () => {
    if (document.querySelector('[role="dialog"]')) return;
    void step(dir, () => {
      pendingFocus = dir === 1 ? 'next' : 'prev';
      beforeGo?.();
    });
  };
  useHotkey('[', guarded(-1), !!nav);
  useHotkey(']', guarded(1), !!nav);

  if (hideWithoutList && !nav) return null;

  const position = nav ? navPosition(nav) : null;
  const title = nav ? undefined : 'Open from a table to browse';

  return (
    <nav
      ref={navRef}
      className={[styles.pager, className].filter(Boolean).join(' ')}
      aria-label={`Browse ${noun}s`}
    >
      <IconButton
        size="sm"
        icon="arrow-left"
        label={`Previous ${noun}`}
        title={title}
        disabled={!hasPrev || busy}
        onClick={guarded(-1)}
      />
      {busy ? (
        <CoinLoader size="sm" />
      ) : (
        position && (
          <span className={styles.count} aria-live="polite">
            {position.current} of {position.total}
          </span>
        )
      )}
      <IconButton
        size="sm"
        icon="arrow-right"
        label={`Next ${noun}`}
        title={title}
        disabled={!hasNext || busy}
        onClick={guarded(1)}
      />
    </nav>
  );
}
