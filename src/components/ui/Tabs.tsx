import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { SlideView, type SlideDirection } from './SlideView';
import { registerTabs, tabsFor } from './tabRegistry';
import { releaseSlideDrag, setSlideDrag, useSwipe } from './useSwipe';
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
    const update = () => {
      setFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
      placeIndicator(el);
    };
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

/** One underline for the row: sets `--indicator-x`/`-w` on the nav from the active tab's box. */
function placeIndicator(nav: HTMLElement) {
  const active = nav.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  if (!active) {
    nav.style.setProperty('--indicator-w', '0px');
    return;
  }
  const inset = parseFloat(getComputedStyle(active).paddingLeft) || INSET;
  nav.style.setProperty('--indicator-x', `${active.offsetLeft + inset}px`);
  nav.style.setProperty('--indicator-w', `${Math.max(0, active.offsetWidth - 2 * inset)}px`);
}

/**
 * Places the underline after layout and when the active tab or the tabs'
 * content change; resizes (a web font arriving, a count widening a tab) go
 * through `useOverflowFade`'s observer. `data-ready` turns the slide on only
 * after the first placement, so the underline doesn't grow in on load.
 */
function useIndicator(ref: RefObject<HTMLElement | null>, activeTab: string, contentKey: string) {
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    placeIndicator(nav);
    const frame = requestAnimationFrame(() => nav.setAttribute('data-ready', ''));
    return () => cancelAnimationFrame(frame);
  }, [ref, activeTab, contentKey]);
}

/** Px of the neighbouring tab kept in sight beside a revealed tab, so the row reads as scrollable. */
const PEEK = 48;

/** Scrolls the row (never the page) so the active tab is fully in view: a swipe or a link may pick one past the edge. */
function useRevealActive(
  ref: RefObject<HTMLElement | null>,
  activeTab: string,
  contentKey: string
) {
  useLayoutEffect(() => {
    const nav = ref.current;
    const active = nav?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!nav || !active) return;
    const start = active.offsetLeft;
    const end = start + active.offsetWidth;
    if (end > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = end + PEEK - nav.clientWidth;
    else if (start < nav.scrollLeft) nav.scrollLeft = Math.max(0, start - PEEK);
  }, [ref, activeTab, contentKey]);
}

export function Tabs({ tabs, activeTab, onChange, idPrefix }: TabsProps) {
  const contentKey = tabs.map(t => `${t.id}:${t.label}:${t.count ?? ''}`).join('|');
  const [ref, fade] = useOverflowFade(contentKey);
  useIndicator(ref, activeTab, contentKey);
  useRevealActive(ref, activeTab, contentKey);
  const ids = tabs.map(t => t.id).join('\u0000');
  useLayoutEffect(() => {
    if (!idPrefix) return;
    return registerTabs(idPrefix, { ids: ids.split('\u0000'), onChange });
  }, [idPrefix, ids, onChange]);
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
  /** The tab's `id`; render one `TabPanel` with the active tab's id. */
  tabId: string;
  /** Placement only. */
  className?: string;
  /** Touch swipe to the neighbouring tab (default on). */
  swipe?: boolean;
  children: ReactNode;
};

/** Past the first or last tab the panel moves this much less than the finger. */
const EDGE_RESIST = 3;

/**
 * The content region for the active tab; labelled by its tab. On a touch screen a sideways
 * swipe, on the panel or on the blank page under it, moves to the next or previous tab (no
 * wrap): the panel follows the finger and the new
 * one slides in from where it let go. Changing tabs any way slides in the direction of travel.
 * Render one `TabPanel` with the active `tabId`, so the outgoing panel keeps its state.
 */
export function TabPanel({
  idPrefix,
  tabId: id,
  className,
  swipe = true,
  children,
}: TabPanelProps) {
  const [last, setLast] = useState<{ tab: string; direction: SlideDirection }>({
    tab: id,
    direction: 'next',
  });
  if (last.tab !== id) {
    const ids = tabsFor(idPrefix)?.ids ?? [];
    setLast({ tab: id, direction: ids.indexOf(id) < ids.indexOf(last.tab) ? 'prev' : 'next' });
  }

  const track = useRef<HTMLDivElement | null>(null);
  const offset = useRef(0);
  const dragRef = useCallback((el: HTMLDivElement | null) => {
    track.current = el;
  }, []);
  const neighbour = (delta: number) => {
    const entry = tabsFor(idPrefix);
    const i = entry ? entry.ids.indexOf(id) : -1;
    return i < 0 ? undefined : entry?.ids[i + delta];
  };
  const step = (delta: number) => {
    const next = neighbour(delta);
    if (!next) return;
    releaseSlideDrag(track.current, offset.current);
    tabsFor(idPrefix)?.onChange(next);
  };
  const handlers = useSwipe({
    belowToo: true,
    onPrev: () => step(-1),
    onNext: () => step(1),
    onDrag: dx => {
      const blocked = (dx > 0 && !neighbour(-1)) || (dx < 0 && !neighbour(1));
      offset.current = Math.round(blocked ? dx / EDGE_RESIST : dx);
      if (dx === 0) offset.current = 0;
      if (!track.current?.hasAttribute('data-release')) setSlideDrag(track.current, offset.current);
    },
  });

  return (
    <div className={styles.swipe} {...(swipe ? handlers : {})}>
      <SlideView viewKey={id} direction={last.direction} dragRef={dragRef} className={styles.bleed}>
        <div
          role="tabpanel"
          id={panelId(idPrefix, id)}
          aria-labelledby={tabId(idPrefix, id)}
          tabIndex={0}
          className={className}
        >
          {children}
        </div>
      </SlideView>
    </div>
  );
}
