import { vi } from 'vitest';

/** Make `useMediaQuery` answer as a phone (or not). Pair with `vi.unstubAllGlobals()`. */
export function stubPhone(phone = true) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: phone, addEventListener: () => {}, removeEventListener: () => {} }))
  );
}
