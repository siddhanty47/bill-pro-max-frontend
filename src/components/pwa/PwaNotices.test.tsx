import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isEmbedded } from '../../lib/embed';
import { PwaNotices } from './PwaNotices';

vi.mock('../../lib/embed', () => ({ isEmbedded: vi.fn(() => false) }));

describe('PwaNotices', () => {
  beforeEach(() => {
    vi.mocked(useRegisterSW).mockReturnValue({
      needRefresh: [true, vi.fn()],
      offlineReady: [false, vi.fn()],
      updateServiceWorker: vi.fn(async () => {}),
    });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the update and offline toasts', () => {
    vi.mocked(isEmbedded).mockReturnValue(false);
    render(<PwaNotices />);
    expect(screen.getByText('New version available')).toBeInTheDocument();
    expect(screen.getByText(/You're offline/)).toBeInTheDocument();
  });

  it("shows nothing inside AI mode's app frame (the top window shows them)", () => {
    vi.mocked(isEmbedded).mockReturnValue(true);
    const { container } = render(<PwaNotices />);
    expect(container).toBeEmptyDOMElement();
  });
});
