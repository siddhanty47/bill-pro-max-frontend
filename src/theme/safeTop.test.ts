/**
 * Installed app (PWA) on iPhone: content runs under the status bar, and iOS softens
 * whatever sits right below it. `--safe-top` = notch + a small gap when installed on iOS only,
 * and every top-edge chrome uses it instead of the raw inset.
 */
import { describe, expect, it } from 'vitest';
import { readCss } from '../test/readCss';

const CHROME = [
  'src/components/Layout.module.css',
  'src/components/assistant/PhoneAssistant.module.css',
  'src/components/ui/Modal.module.css',
  'src/components/pwa/PwaNotices.module.css',
  'src/components/shell/PhoneTopBar.module.css',
  'src/components/shell/FullScreenPanel.module.css',
];

describe('--safe-top', () => {
  it('is the raw inset in a browser and inset + gap when installed', async () => {
    const css = await readCss('src/globals.css');
    expect(css).toMatch(/--safe-top:\s*env\(safe-area-inset-top,\s*0px\);/);
    // iOS only (-webkit-touch-callout is supported by iOS Safari alone): installed Android and
    // desktop apps have no status bar over the content, so no extra strip there.
    expect(css).toMatch(
      /@media \(display-mode: standalone\)\s*\{\s*@supports \(-webkit-touch-callout: none\)\s*\{\s*:root\s*\{\s*--safe-top:\s*calc\(env\(safe-area-inset-top,\s*0px\)\s*\+\s*var\(--space-2\)\);/
    );
  });

  it.each(CHROME)('%s uses --safe-top, not the raw inset', async file => {
    const css = await readCss(file);
    expect(css).not.toContain('safe-area-inset-top');
    expect(css).toContain('var(--safe-top)');
  });
});

describe('installed iOS app height', () => {
  // WebKit 301108: the viewport is short by the top inset while the page is shorter than the
  // screen. The phone shell is position: fixed, so without this rule the page has no height.
  it('keeps the page as tall as the screen, on installed iOS only', async () => {
    const css = await readCss('src/globals.css');
    const installedIos = css.slice(css.indexOf('@supports (-webkit-touch-callout: none)'));
    const rule =
      /html\s*\{\s*min-height:\s*min\(100lvh,\s*calc\(100% \+ env\(safe-area-inset-top,\s*0px\)\)\);/;
    expect(installedIos).toMatch(rule);
    expect(css.slice(0, css.indexOf('@media (display-mode: standalone)'))).not.toMatch(rule);
  });
});
