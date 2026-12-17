/**
 * Installed app (PWA) on iPhone: content runs under the status bar, and iOS softens
 * whatever sits right below it. `--safe-top` = notch + a small gap in standalone mode only,
 * and every top-edge chrome uses it instead of the raw inset.
 */
import { describe, expect, it } from 'vitest';
import { readCss } from '../test/readCss';

const CHROME = [
  'src/components/Layout.module.css',
  'src/components/assistant/AssistantPanel.module.css',
  'src/components/ui/Modal.module.css',
  'src/components/pwa/PwaNotices.module.css',
  'src/components/GlobalSearch/GlobalSearch.module.css',
];

describe('--safe-top', () => {
  it('is the raw inset in a browser and inset + gap when installed', async () => {
    const css = await readCss('src/globals.css');
    expect(css).toMatch(/--safe-top:\s*env\(safe-area-inset-top,\s*0px\);/);
    expect(css).toMatch(
      /@media \(display-mode: standalone\)\s*\{\s*:root\s*\{\s*--safe-top:\s*calc\(env\(safe-area-inset-top,\s*0px\)\s*\+\s*var\(--space-2\)\);/
    );
  });

  it.each(CHROME)('%s uses --safe-top, not the raw inset', async file => {
    const css = await readCss(file);
    expect(css).not.toContain('safe-area-inset-top');
    expect(css).toContain('var(--safe-top)');
  });
});
