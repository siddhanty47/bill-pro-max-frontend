/** Install-related platform checks for the installed app (docs/features/pwa.md). */

/** Running as an installed app (home-screen icon), not in a browser tab. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
  );
}

/**
 * Safari on iPhone/iPad, where installing is "Share → Add to Home Screen" (no install prompt).
 * iPadOS Safari reports a Mac user agent, so a Mac UA with touch counts as iPad.
 * Chrome/Firefox/Edge on iOS cannot install, so they are excluded.
 */
export function isIosSafari(
  ua: string,
  maxTouchPoints: number = navigator.maxTouchPoints
): boolean {
  const iosDevice = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|Chrome\//.test(ua);
  return iosDevice && /Safari\//.test(ua) && !otherBrowser;
}
