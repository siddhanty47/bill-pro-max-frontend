/**
 * @fileoverview Records of a list as a stack of cards (phones)
 * @description Wraps a detail page's route. Sliding the top of the page (`RecordSwipeZone`)
 * moves the open record with the finger and uncovers the next (or previous) one behind it, which
 * grows and clears from its blur the further the finger goes. Let go far enough and the card
 * leaves; the page behind, already loaded, becomes the open one without mounting again. Both
 * neighbours load shortly after the open record, so they are ready to be uncovered. Past the
 * first or last record the card uncovers a note that the list ends there, waits a moment and
 * springs back. The pager's arrows use the same slide. The pager and the bottom action bar stay
 * still. This is the one "2 of 100" component: a page only renders its content inside.
 * Elsewhere (desktop, reduced motion, a record not opened from a list) it only remounts the page
 * per record, so per-record state never leaks. Docs: docs/features/detail-pages-ui.md.
 */
import {
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useParams } from 'react-router-dom';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { useRecordStep, type StepDir, type StepTarget } from '../hooks/useRecordStep';
import { navPosition, type RecordNav } from '../utils/recordNav';
import {
  ActionBarSlotContext,
  DeckContext,
  RecordCardContext,
  type SwipeSteps,
} from './recordCard';
import { RecordPager } from './RecordPager';
import { RecordSwipeZone } from './RecordSwipeZone';
import { Icon } from './ui';
import styles from './RecordDeck.module.css';

/** `--transition-slide` plus slack: when the card that left is dropped */
const SLIDE_MS = 320;
/** Springing back, the card covers all but a few pixels of the one behind after this long */
const COVERED_MS = 110;
/** Past the first or last record the card stretches at most this far, uncovering the end note */
const END_REACH_PX = 170;
/** Where it waits after letting go there, and for how long, so the note can be read */
const END_HOLD_PX = 150;
const END_HOLD_MS = 900;
/** The open record's own requests go first; then its neighbours load */
const PRELOAD_MS = 400;
/** Blur of the card behind before the finger has moved */
const MAX_BLUR_PX = 8;

type Side = 'prev' | 'next';
const sideOf = (dir: StepDir): Side => (dir === 1 ? 'next' : 'prev');

/** Like a rubber band: follows the finger at first, then less and less. */
const stretch = (dx: number) =>
  Math.sign(dx) * END_REACH_PX * (1 - Math.exp(-Math.abs(dx) / END_REACH_PX));

interface View {
  id: string;
  at: number | null;
  nav: RecordNav | null;
  /** Neighbours found so far; null while its list page loads */
  near: { prev?: StepTarget | null; next?: StepTarget | null };
  leaving: { id: string; side: Side } | null;
}

interface DeckCard {
  key: string;
  /** Missing for the end note, and while the neighbour's list page loads */
  id?: string;
  side?: Side;
  role: 'open' | 'behind' | 'leaving' | 'end';
}

const idOf = (path: string) => decodeURIComponent(path.slice(path.lastIndexOf('/') + 1));

export function RecordDeck({
  param,
  noun,
  children,
}: {
  /** Route param holding the record id */
  param: string;
  /** Singular noun for the pager, e.g. "challan" */
  noun: string;
  children: ReactNode;
}) {
  const id = useParams()[param] ?? '';
  const phone = useMediaQuery(PHONE_QUERY);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { nav, hasPrev, hasNext, find, go, step } = useRecordStep();
  const slides = phone && !!nav;
  const at = nav ? navPosition(nav).current : null;

  // One state, so the open record, the one leaving and the neighbours always change together
  const [view, setView] = useState<View>({ id, at, nav, near: {}, leaving: null });
  if (view.id !== id) {
    const from = view.nav;
    const moved = at !== null && view.at !== null ? at - view.at : 0;
    const stepped = slides && !!from && Math.abs(moved) === 1;
    setView({
      id,
      at,
      nav,
      leaving: stepped && !reduced ? { id: view.id, side: moved === 1 ? 'next' : 'prev' } : null,
      // The record just left is the neighbour on the other side: keep its page
      near: stepped
        ? { [moved === 1 ? 'prev' : 'next']: { to: from.paths[from.index], nav: from } }
        : {},
    });
  } else if (view.at !== at) {
    setView({ ...view, at, nav });
  }
  const { near, leaving } = view;
  const dropLeaving = useCallback(
    () => setView(v => (v.leaving ? { ...v, leaving: null } : v)),
    []
  );

  const deckRef = useRef<HTMLDivElement>(null);
  const committed = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const covered = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Resting on the end note */
  const holding = useRef(false);
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);

  /** Sizes for the cards laid over the open one: the screen left under the pager, and how far down the page is. */
  const measure = useCallback(() => {
    const deck = deckRef.current;
    if (!deck) return;
    const area = deck.closest('main') ?? document.documentElement;
    const scrolled = area.scrollTop;
    const top = deck.getBoundingClientRect().top - area.getBoundingClientRect().top + scrolled;
    deck.style.setProperty('--deck-h', `${Math.max(0, area.clientHeight - top)}px`);
    deck.style.setProperty('--deck-scroll', `${scrolled}px`);
    deck.setAttribute('data-moving', '');
    clearTimeout(settle.current);
  }, []);

  const place = useCallback((x: number) => {
    const deck = deckRef.current;
    if (!deck) return;
    const done = Math.min(1, Math.abs(x) / (deck.clientWidth || window.innerWidth));
    // Half-pixel steps: the browser repaints the blur less often
    const blur = Math.round(MAX_BLUR_PX * (1 - done) * 2) / 2;
    deck.style.setProperty('--deck-x', `${Math.round(x)}px`);
    deck.style.setProperty('--deck-done', done.toFixed(3));
    deck.style.setProperty('--deck-blur', `${blur}px`);
  }, []);

  const rest = useCallback(() => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      deckRef.current?.removeAttribute('data-moving');
      dropLeaving();
    }, SLIDE_MS);
  }, [dropLeaving]);
  useEffect(
    () => () => {
      clearTimeout(settle.current);
      clearTimeout(covered.current);
    },
    []
  );

  // The record changed: the slide starts from where the finger let go (or from rest, for the arrows).
  useLayoutEffect(() => {
    committed.current = false;
    clearTimeout(covered.current);
    deckRef.current?.removeAttribute('data-drag');
    deckRef.current?.removeAttribute('data-shown');
  }, [id]);
  useEffect(() => {
    if (leaving) rest();
    else if (!deckRef.current?.hasAttribute('data-drag')) {
      deckRef.current?.removeAttribute('data-moving');
    }
  }, [leaving, id, rest]);

  /** Draws the neighbour behind the open record, once per record and side. */
  const uncover = (dir: StepDir) => {
    const side = sideOf(dir);
    if (near[side] !== undefined) return;
    const found = find(dir);
    const put = (target: StepTarget | null | undefined) =>
      startTransition(() =>
        setView(v => (v.id === id ? { ...v, near: { ...v.near, [side]: target } } : v))
      );
    if (found instanceof Promise) {
      put(null);
      // Not found: forget it, so the next slide tries again
      void found.then(target => put(target ?? undefined));
    } else {
      put(found);
    }
  };

  const has = (dir: StepDir) => (dir === 1 ? hasNext : hasPrev);

  const springBack = () => {
    holding.current = false;
    const deck = deckRef.current;
    deck?.removeAttribute('data-drag');
    deck?.removeAttribute('data-held');
    // Only the open card moves; the one behind stays as it is until it is covered
    deck?.style.setProperty('--deck-x', '0px');
    // Its layers go while the card still moves: at rest their end shows as a jitter in the text
    clearTimeout(covered.current);
    covered.current = setTimeout(() => deck?.removeAttribute('data-shown'), COVERED_MS);
    rest();
  };

  const commit = (dir: StepDir) => {
    if (!has(dir)) {
      holding.current = true;
      deckRef.current?.setAttribute('data-held', '');
      place(-dir * END_HOLD_PX);
      clearTimeout(settle.current);
      settle.current = setTimeout(springBack, END_HOLD_MS);
      return;
    }
    const found = find(dir);
    const target = near[sideOf(dir)] || found;
    if (target && !(target instanceof Promise)) {
      committed.current = true;
      go(target);
      return;
    }
    // Its list page is still loading: spring back, and slide over when it arrives
    void step(dir, () => {
      measure();
      place(0);
    });
  };

  const onDrag = (dx: number) => {
    const deck = deckRef.current;
    if (!deck || committed.current) return;
    if (dx === 0) {
      if (!holding.current) springBack();
      return;
    }
    if (!deck.hasAttribute('data-drag') || holding.current) {
      holding.current = false;
      deck.removeAttribute('data-held');
      dropLeaving();
      measure();
    }
    const dir: StepDir = dx < 0 ? 1 : -1;
    const open = has(dir);
    clearTimeout(covered.current);
    deck.setAttribute('data-drag', sideOf(dir));
    deck.setAttribute('data-shown', sideOf(dir));
    place(open ? dx : stretch(dx));
    if (open) uncover(dir);
  };

  // Stable callbacks over the latest render, so the pages below do not re-render with each step
  const latest = useRef({ commit, onDrag, uncover });
  useLayoutEffect(() => {
    latest.current = { commit, onDrag, uncover };
  });

  // Next and previous load with the open record, a moment after it
  useEffect(() => {
    if (!slides) return;
    const timer = setTimeout(() => {
      latest.current.uncover(1);
      latest.current.uncover(-1);
    }, PRELOAD_MS);
    return () => clearTimeout(timer);
  }, [slides, id]);

  const swipe = useMemo<SwipeSteps>(
    () => ({
      onPrev: () => latest.current.commit(-1),
      onNext: () => latest.current.commit(1),
      onDrag: dx => latest.current.onDrag(dx),
    }),
    []
  );
  const deck = useMemo(
    () => ({ swipe: slides ? swipe : null, ownsPager: phone }),
    [slides, phone, swipe]
  );

  // In list order, so React never moves a page in the DOM (that would restart its slide)
  const cardsAt = (side: Side): DeckCard[] => {
    if (!slides) return [];
    // A record that left forwards is now the previous one, and the other way round
    if (leaving && leaving.side !== side) {
      return [{ key: `id:${leaving.id}`, id: leaving.id, side: leaving.side, role: 'leaving' }];
    }
    if (!(side === 'next' ? hasNext : hasPrev)) return [{ key: `end:${side}`, side, role: 'end' }];
    const target = near[side];
    if (target === undefined) return [];
    if (target === null) return [{ key: `loading:${side}`, side, role: 'behind' }];
    const nearId = idOf(target.to);
    return [{ key: `id:${nearId}`, id: nearId, side, role: 'behind' }];
  };
  const cards: DeckCard[] = [
    ...cardsAt('prev'),
    { key: `id:${id}`, id, side: leaving?.side, role: 'open' },
    ...cardsAt('next'),
  ];

  return (
    <DeckContext.Provider value={deck}>
      <ActionBarSlotContext.Provider value={barSlot}>
        {slides && (
          <RecordSwipeZone>
            <RecordPager
              noun={noun}
              className={styles.pager}
              beforeGo={() => {
                measure();
                place(0);
              }}
            />
          </RecordSwipeZone>
        )}
        <div ref={deckRef} data-deck className={slides ? styles.deck : undefined}>
          {cards.map(card => {
            const open = card.role === 'open';
            return (
              <div
                key={card.key}
                data-card={card.role}
                data-side={card.side}
                className={slides ? styles.card : undefined}
                aria-hidden={open ? undefined : true}
                inert={!open}
              >
                {card.role === 'end' && (
                  <p className={styles.end}>
                    <Icon name="check" size={20} />
                    {card.side === 'next' ? `That’s the last ${noun}` : `That’s the first ${noun}`}
                  </p>
                )}
                {card.id !== undefined && (
                  <Card param={param} id={card.id} active={open}>
                    {children}
                  </Card>
                )}
              </div>
            );
          })}
        </div>
        <div ref={setBarSlot} />
      </ActionBarSlotContext.Provider>
    </DeckContext.Provider>
  );
}

function Card({
  param,
  id,
  active,
  children,
}: {
  param: string;
  id: string;
  active: boolean;
  children: ReactNode;
}) {
  const card = useMemo(() => ({ param, id, active }), [param, id, active]);
  return <RecordCardContext.Provider value={card}>{children}</RecordCardContext.Provider>;
}
