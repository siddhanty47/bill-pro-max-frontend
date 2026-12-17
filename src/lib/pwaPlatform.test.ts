import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIosSafari, isStandalone } from './pwaPlatform';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1',
  iphoneFirefox:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15',
  ipadOsDesktop:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
  desktopChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
};

describe('isIosSafari', () => {
  it('is true for iPhone Safari', () => {
    expect(isIosSafari(UA.iphoneSafari, 5)).toBe(true);
  });
  it('is true for iPadOS Safari (desktop UA with touch)', () => {
    expect(isIosSafari(UA.ipadOsDesktop, 5)).toBe(true);
  });
  it('is false for Mac Safari without touch', () => {
    expect(isIosSafari(UA.ipadOsDesktop, 0)).toBe(false);
  });
  it('is false for other iOS browsers and non-iOS', () => {
    expect(isIosSafari(UA.iphoneChrome, 5)).toBe(false);
    expect(isIosSafari(UA.iphoneFirefox, 5)).toBe(false);
    expect(isIosSafari(UA.androidChrome, 5)).toBe(false);
    expect(isIosSafari(UA.desktopChrome, 0)).toBe(false);
  });
});

describe('isStandalone', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubMatchMedia(matches: boolean) {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((q: string) => ({ matches: matches && q === '(display-mode: standalone)' }))
    );
  }

  it('is true when display-mode standalone matches', () => {
    stubMatchMedia(true);
    expect(isStandalone()).toBe(true);
  });
  it('is true when navigator.standalone (iOS)', () => {
    stubMatchMedia(false);
    vi.stubGlobal('navigator', { ...navigator, standalone: true });
    expect(isStandalone()).toBe(true);
  });
  it('is false in a browser tab', () => {
    stubMatchMedia(false);
    expect(isStandalone()).toBe(false);
  });
});
