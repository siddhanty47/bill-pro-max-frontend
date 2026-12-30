/**
 * @fileoverview Stepping through the list a record was opened from
 * @description Reads `location.state.recordNav` (utils/recordNav) and finds the previous or next
 * record; past the edge of a server-paged list it fetches the adjacent page. Steps `replace`
 * the history entry, so back returns to the list. Used by RecordPager and RecordDeck.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useLazyGetBillsPageQuery } from '../api/billApi';
import { useLazyGetChallansPageQuery } from '../api/challanApi';
import { useLazyGetPurchasesPageQuery } from '../api/purchaseApi';
import {
  navFromPage,
  navStep,
  readRecordNav,
  recordNavState,
  SERVER_ROW_PATH,
  type RecordNav,
} from '../utils/recordNav';

export type StepDir = -1 | 1;

export interface StepTarget {
  to: string;
  nav: RecordNav;
}

export function useRecordStep() {
  const location = useLocation();
  const navigate = useNavigate();
  const nav = useMemo(
    () => readRecordNav(location.state, location.pathname),
    [location.state, location.pathname]
  );
  const [fetchChallans] = useLazyGetChallansPageQuery();
  const [fetchBills] = useLazyGetBillsPageQuery();
  const [fetchPurchases] = useLazyGetPurchasesPageQuery();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  // Latest location key, so a fetch that outlives its page (Back, unmount) never navigates.
  const keyRef = useRef(location.key);
  useEffect(() => {
    keyRef.current = location.key;
    return () => {
      keyRef.current = '';
    };
  }, [location.key]);

  /** The neighbouring record: at once when it is on the loaded page, else after a fetch. */
  const find = useCallback(
    (dir: StepDir): StepTarget | null | Promise<StepTarget | null> => {
      const s = nav && navStep(nav, dir);
      if (!nav || !s) return null;
      if (s.kind === 'go') return { to: s.to, nav: s.nav };
      const { server } = nav;
      if (!server) return null;
      const load = async () => {
        const { source } = server;
        const result =
          source.list === 'challans'
            ? await fetchChallans({ ...source.args, page: s.page }).unwrap()
            : source.list === 'bills'
              ? await fetchBills({ ...source.args, page: s.page }).unwrap()
              : await fetchPurchases({ ...source.args, page: s.page }).unwrap();
        const paths = result.rows.map(row => SERVER_ROW_PATH[source.list](row._id));
        const next = navFromPage({ ...server, total: result.total }, s.page, paths, s.land);
        return next && { to: next.paths[next.index], nav: next };
      };
      return load().catch(() => null);
    },
    [nav, fetchChallans, fetchBills, fetchPurchases]
  );

  const go = useCallback(
    (target: StepTarget) =>
      navigate(target.to, { replace: true, state: recordNavState(target.nav) }),
    [navigate]
  );

  /** Opens the neighbouring record; `beforeGo` runs just before the change. */
  const step = async (dir: StepDir, beforeGo?: () => void) => {
    if (busyRef.current) return;
    const found = find(dir);
    if (!found) return;
    if (!(found instanceof Promise)) {
      beforeGo?.();
      go(found);
      return;
    }
    const startKey = location.key;
    busyRef.current = true;
    setBusy(true);
    try {
      const target = await found;
      // Null: stay on this record; the buttons are usable again.
      if (!target || keyRef.current !== startKey) return;
      beforeGo?.();
      go(target);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return {
    nav,
    hasPrev: !!nav && !!navStep(nav, -1),
    hasNext: !!nav && !!navStep(nav, 1),
    busy,
    find,
    go,
    step,
  };
}
