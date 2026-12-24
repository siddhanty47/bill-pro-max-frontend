/**
 * @fileoverview Tabs whose panel slides and follows a touch swipe
 * @description `Tabs` plus the active tab's `TabPanel` inside a `SlideView`.
 * A touch swipe on the panel moves to the next or previous tab (no wrap); the
 * panel slides in the direction of travel. Only the active panel is mounted;
 * during a slide the outgoing one is the same instance, so its state survives.
 */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { SlideView, type SlideDirection } from './SlideView';
import { TabPanel, Tabs, type TabsProps } from './Tabs';
import { setSlideDrag, useSwipe } from './useSwipe';
import styles from './SwipeTabs.module.css';

export type SwipeTabsProps = TabsProps & {
  /** Unique per page (e.g. "party"): ties each tab to its panel. */
  idPrefix: string;
  /** Placement of the panel only. */
  panelClassName?: string;
  /** The active tab's content. */
  children: ReactNode;
};

/** The panel follows the finger up to this share of its width. */
const MAX_DRAG = 0.4;
/** Past the first or last tab the panel moves this much less than the finger. */
const EDGE_RESIST = 3;

export function SwipeTabs({
  tabs,
  activeTab,
  onChange,
  idPrefix,
  panelClassName,
  children,
}: SwipeTabsProps) {
  const index = tabs.findIndex(t => t.id === activeTab);
  const [last, setLast] = useState<{ tab: string; direction: SlideDirection }>({
    tab: activeTab,
    direction: 'next',
  });
  if (last.tab !== activeTab) {
    const before = tabs.findIndex(t => t.id === last.tab);
    setLast({ tab: activeTab, direction: index < before ? 'prev' : 'next' });
  }

  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement | null>(null);
  const dragRef = useCallback((el: HTMLDivElement | null) => {
    track.current = el;
  }, []);

  const hasPrev = index > 0;
  const hasNext = index >= 0 && index < tabs.length - 1;
  const swipe = useSwipe({
    onPrev: () => hasPrev && onChange(tabs[index - 1].id),
    onNext: () => hasNext && onChange(tabs[index + 1].id),
    onDrag: dx => {
      const blocked = (dx > 0 && !hasPrev) || (dx < 0 && !hasNext);
      const cap = (root.current?.clientWidth ?? 0) * MAX_DRAG;
      let offset = blocked ? dx / EDGE_RESIST : dx;
      if (cap > 0) offset = Math.max(-cap, Math.min(cap, offset));
      setSlideDrag(track.current, Math.round(offset));
    },
  });

  return (
    <>
      <Tabs idPrefix={idPrefix} tabs={tabs} activeTab={activeTab} onChange={onChange} />
      <div ref={root} className={styles.swipe} {...swipe}>
        <SlideView viewKey={activeTab} direction={last.direction} dragRef={dragRef}>
          <TabPanel idPrefix={idPrefix} tabId={activeTab} className={panelClassName}>
            {children}
          </TabPanel>
        </SlideView>
      </div>
    </>
  );
}
