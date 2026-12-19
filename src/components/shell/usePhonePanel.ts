/**
 * Phone overlays (Search, Menu, +, Assistant and the header sheets) tied to the URL with a
 * `?panel=` marker, so the page underneath stays mounted (scroll and filters kept) and the
 * phone back gesture closes the overlay instead of leaving the page.
 *
 * - `open` pushes a history entry (or replaces it when another panel is already open).
 * - `close` goes back when we pushed the entry; a panel loaded straight from a link has
 *   nothing to go back to inside the app, so the marker is removed in place. The back step is
 *   deferred one tick and skipped if a link already navigated away (assistant links and
 *   notifications close the panel and then push), and it runs once per entry, so a double tap
 *   never steps back past the page.
 * - `goFromPanel` leaves for another page by replacing the panel entry, so back from that page
 *   returns to the page that was under the panel, not to the panel.
 */
import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export const PHONE_PANELS = [
  'search',
  'menu',
  'new',
  'assistant',
  'business',
  'profile',
  'notifications',
] as const;
export type PhonePanel = (typeof PHONE_PANELS)[number];

type PanelState = { panelPushed?: boolean } | null;

/** Entry (location key) whose back step is already scheduled; shared by every hook instance. */
let closingKey: string | null = null;

const isPanel = (v: string | null): v is PhonePanel =>
  !!v && (PHONE_PANELS as readonly string[]).includes(v);

export function usePhonePanel() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const raw = params.get('panel');
  const panel = isPanel(raw) ? raw : null;
  const pushed = !!(location.state as PanelState)?.panelPushed;

  const withPanel = useCallback(
    (p: PhonePanel | null) => {
      const next = new URLSearchParams(location.search);
      if (p) next.set('panel', p);
      else next.delete('panel');
      const search = next.toString();
      return { pathname: location.pathname, search: search ? `?${search}` : '' };
    },
    [location.pathname, location.search]
  );

  const open = useCallback(
    (p: PhonePanel) => {
      if (panel === p) return;
      if (panel) navigate(withPanel(p), { replace: true, state: location.state });
      else {
        const prev = location.state && typeof location.state === 'object' ? location.state : {};
        navigate(withPanel(p), { state: { ...prev, panelPushed: true } });
      }
    },
    [panel, navigate, withPanel, location.state]
  );

  const close = useCallback(() => {
    if (!panel) return;
    if (!pushed) {
      navigate(withPanel(null), { replace: true });
      return;
    }
    if (closingKey === location.key) return;
    closingKey = location.key;
    const href = window.location.href;
    setTimeout(() => {
      closingKey = null;
      // A link followed from the panel already left this entry: keep it as history.
      if (window.location.href === href) navigate(-1);
    }, 0);
  }, [panel, pushed, navigate, withPanel, location.key]);

  const toggle = useCallback(
    (p: PhonePanel) => (panel === p ? close() : open(p)),
    [panel, close, open]
  );

  const goFromPanel = useCallback(
    (to: string) => navigate(to, { replace: !!panel && pushed }),
    [navigate, panel, pushed]
  );

  return { panel, open, close, toggle, goFromPanel };
}
