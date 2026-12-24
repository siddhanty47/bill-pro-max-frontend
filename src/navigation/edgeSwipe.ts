/** When and how far an edge swipe goes back (EdgeSwipeBack). */
import { isStandalone } from '../lib/pwaPlatform';

/** A touch must start this close to the left edge */
export const EDGE_PX = 24;
/** Horizontal travel that goes back on release */
export const TRIGGER_PX = 72;

/** iPhone or iPad running the installed (home-screen) app */
export function needsEdgeSwipe(ua: string = navigator.userAgent): boolean {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios && isStandalone();
}

/** Parent of a path: "/parties/p1" → "/parties", "/parties" → "/" */
export const parentPath = (pathname: string): string => pathname.replace(/\/[^/]+\/?$/, '') || '/';
