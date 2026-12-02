import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('renders title, subtitle and actions', () => {
    render(<PageHeader title="Dashboard" subtitle="Overview" actions={<button>New</button>} />);
    expect(screen.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInTheDocument();
    const subtitle = screen.getByText('Overview');
    expect(subtitle.tagName).toBe('P');
    // Subtitle sits under the title, not above it.
    expect(
      screen.getByRole('heading', { name: 'Dashboard' }).compareDocumentPosition(subtitle) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument();
  });

  it('renders just the title, with no context line', () => {
    const { container } = render(<PageHeader title="Bills" />);
    expect(screen.getByRole('heading', { name: 'Bills' })).toBeInTheDocument();
    expect(container.querySelector('p')).toBeNull();
  });

  it('renders a badge next to the title', () => {
    render(<PageHeader title="Mehta Builders" badge={<span>Active</span>} />);
    const heading = screen.getByRole('heading', { name: 'Mehta Builders' });
    expect(heading.parentElement).toHaveTextContent('Active');
  });

  describe('primary', () => {
    const setPhone = (phone: boolean) =>
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: phone, addEventListener: () => {}, removeEventListener: () => {} }))
      );
    afterEach(() => vi.unstubAllGlobals());

    it('puts the primary last in the header on desktop', () => {
      setPhone(false);
      render(
        <PageHeader
          title="Bills"
          actions={<button>More</button>}
          primary={<button>Generate bill</button>}
        />
      );
      const buttons = screen.getAllByRole('button').map(b => b.textContent);
      expect(buttons).toEqual(['More', 'Generate bill']);
      expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
    });

    it('moves the primary to the bottom bar on phones and marks the body', () => {
      setPhone(true);
      const { unmount } = render(
        <PageHeader
          title="Bills"
          actions={<button>More</button>}
          primary={<button>Generate bill</button>}
        />
      );
      const bar = screen.getByRole('toolbar', { name: 'Actions' });
      expect(bar).toHaveTextContent('Generate bill');
      expect(screen.getByRole('banner')).not.toHaveTextContent('Generate bill');
      expect(screen.getByRole('banner')).toHaveTextContent('More');
      expect(document.body.hasAttribute('data-action-bar')).toBe(true);
      unmount();
      expect(document.body.hasAttribute('data-action-bar')).toBe(false);
    });
  });
});
