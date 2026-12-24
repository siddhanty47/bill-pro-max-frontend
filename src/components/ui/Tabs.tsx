import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import styles from './Tabs.module.css';

export interface Tab {
  id: string;
  label: string;
  /** Optional count shown after the label (e.g. number of bills). */
  count?: number;
}

export interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (id: string) => void;
  /**
   * Unique per page (e.g. "party"). When set, each tab gets `id="{prefix}-tab-{id}"`
   * and `aria-controls="{prefix}-panel-{id}"`; render the content in a matching `TabPanel`.
   */
  idPrefix?: string;
}

const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
const panelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/**
 * True while the row overflows and is not scrolled to its end. Re-measures when
 * the row resizes and when its content grows: each tab is observed too (a count
 * arriving after mount widens a tab, not the row), and `contentKey` re-runs the
 * effect when tabs or their labels/counts change.
 */
function useOverflowFade(contentKey: string) {
  const ref = useRef<HTMLElement>(null);
  const [fade, setFade] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (observer) {
      observer.observe(el);
      el.querySelectorAll('[role="tab"]').forEach(tab => observer.observe(tab));
    }
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [contentKey]);
  return [ref, fade] as const;
}

/** Fallback inset (px) of the underline from each tab edge; the CSS padding wins when set. */
const INSET = 12;

/**
 * One underline for the row that slides to the active tab: sets `--indicator-x`
 * and `--indicator-w` on the nav after layout, on resize and when the active
 * tab or the tabs' content change. `data-ready` turns the slide on only after
 * the first placement, so the underline doesn't grow in on load.
 */
function useIndicator(ref: RefObject<HTMLElement | null>, activeTab: string, contentKey: string) {
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const place = () => {
      const tabs = Array.from(nav.querySelectorAll<HTMLElement>('[role="tab"]'));
      const active = tabs.find(t => t.getAttribute('aria-selected') === 'true');
      if (!active) {
        nav.style.setProperty('--indicator-w', '0px');
        return;
      }
      const inset = parseFloat(getComputedStyle(active).paddingLeft) || INSET;
      nav.style.setProperty('--indicator-x', `${active.offsetLeft + inset}px`);
      nav.style.setProperty('--indicator-w', `${Math.max(0, active.offsetWidth - 2 * inset)}px`);
    };
    place();
    const frame = requestAnimationFrame(() => nav.setAttribute('data-ready', ''));
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
    };
  }, [ref, activeTab, contentKey]);
}

export function Tabs({ tabs, activeTab, onChange, idPrefix }: TabsProps) {
  const contentKey = tabs.map(t => `${t.id}:${t.label}:${t.count ?? ''}`).join('|');
  const [ref, fade] = useOverflowFade(contentKey);
  useIndicator(ref, activeTab, contentKey);
  // If activeTab matches nothing, the first tab stays reachable.
  const tabbableId = tabs.some(t => t.id === activeTab) ? activeTab : tabs[0]?.id;
  // Roving tabindex: only the active tab is in the Tab order; arrows move and activate.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key) || tabs.length === 0) return;
    const current = tabs.findIndex(t => t.id === activeTab);
    let next: number;
    if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else if (e.key === 'ArrowRight') next = (current + 1) % tabs.length;
    else next = (current - 1 + tabs.length) % tabs.length;
    e.preventDefault();
    onChange(tabs[next].id);
    ref.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <nav
      ref={ref}
      className={`${styles.tabs} ${fade ? styles.scrollable : ''}`}
      role="tablist"
      onKeyDown={onKeyDown}
    >
      {tabs.map(tab => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={idPrefix ? tabId(idPrefix, tab.id) : undefined}
          aria-controls={idPrefix ? panelId(idPrefix, tab.id) : undefined}
          aria-selected={activeTab === tab.id}
          tabIndex={tab.id === tabbableId ? 0 : -1}
          className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined && (
            <>
              {' '}
              <span className={styles.count}>{tab.count}</span>
            </>
          )}
        </button>
      ))}
      <span className={styles.indicator} aria-hidden="true" />
    </nav>
  );
}

export type TabPanelProps = {
  /** Same `idPrefix` as the `Tabs` it belongs to. */
  idPrefix: string;
  /** The tab's `id`; render only the active tab's panel. */
  tabId: string;
  /** Placement only. */
  className?: string;
  children: ReactNode;
};

/** The content region for the active tab; labelled by its tab. */
export function TabPanel({ idPrefix, tabId: id, className, children }: TabPanelProps) {
  return (
    <div
      role="tabpanel"
      id={panelId(idPrefix, id)}
      aria-labelledby={tabId(idPrefix, id)}
      tabIndex={0}
      className={className}
    >
      {children}
    </div>
  );
}
