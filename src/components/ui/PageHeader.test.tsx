import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageHeader } from './PageHeader';
import { renderWithProviders } from '../../test/render';
import { PageTitleProvider } from '../shell/PageTitleContext';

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
  describe('phone top bar title', () => {
    const setPhone = (phone: boolean) =>
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: phone, addEventListener: () => {}, removeEventListener: () => {} }))
      );
    afterEach(() => vi.unstubAllGlobals());

    it('hides its own title visually on phones inside the shell (kept for screen readers)', () => {
      setPhone(true);
      render(
        <PageTitleProvider>
          <PageHeader title="Bills" />
        </PageTitleProvider>
      );
      const heading = screen.getByRole('heading', { name: 'Bills', level: 1 });
      expect(heading.className).toMatch(/srOnly/);
    });

    it('keeps the title visible on desktop', () => {
      setPhone(false);
      render(
        <PageTitleProvider>
          <PageHeader title="Bills" />
        </PageTitleProvider>
      );
      expect(screen.getByRole('heading', { name: 'Bills' }).className).not.toMatch(/srOnly/);
    });

    it('shows titleContent in the header, but only the plain title in the phone top bar', () => {
      setPhone(false);
      const { unmount } = render(
        <PageHeader title="Patel Co." titleContent={<button>Patel Co. ▾</button>} />
      );
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toContainElement(screen.getByRole('button', { name: 'Patel Co. ▾' }));
      unmount();

      setPhone(true);
      render(
        <PageTitleProvider>
          <PageHeader title="Patel Co." titleContent={<button>Patel Co. ▾</button>} />
        </PageTitleProvider>
      );
      expect(screen.getByRole('heading', { level: 1, name: 'Patel Co.' })).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('keeps the title visible on phones outside the shell', () => {
      setPhone(true);
      render(<PageHeader title="Bills" />);
      expect(screen.getByRole('heading', { name: 'Bills' }).className).not.toMatch(/srOnly/);
    });
  });

  describe('create', () => {
    const setPhone = (phone: boolean) =>
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({ matches: phone, addEventListener: () => {}, removeEventListener: () => {} }))
      );
    afterEach(() => vi.unstubAllGlobals());

    it('on phones shows the New button instead of the bottom action bar', () => {
      setPhone(true);
      renderWithProviders(
        <PageHeader
          title="Inventory"
          primary={<button>Add item (header)</button>}
          create={{ label: 'Add item', onClick: () => {} }}
        />
      );
      expect(screen.getByRole('button', { name: 'Add item' })).toBeInTheDocument();
      expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add item (header)' })).not.toBeInTheDocument();
    });

    it('is ignored on desktop', () => {
      setPhone(false);
      renderWithProviders(
        <PageHeader
          title="Inventory"
          primary={<button>Add item (header)</button>}
          create={{ label: 'Add item', onClick: () => {} }}
        />
      );
      expect(screen.getByRole('button', { name: 'Add item (header)' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Add item' })).not.toBeInTheDocument();
    });
  });
});
