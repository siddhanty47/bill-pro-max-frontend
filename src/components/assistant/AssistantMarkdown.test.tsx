import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import AssistantMarkdown from './AssistantMarkdown';
import { renderWithProviders } from '../../test/render';

describe('AssistantMarkdown', () => {
  it('renders bold and lists', () => {
    const { container } = renderWithProviders(
      <AssistantMarkdown text={'**Total** due\n\n- one\n- two'} />
    );
    expect(container.querySelector('strong')?.textContent).toBe('Total');
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });

  it('in-app path becomes a router link', () => {
    const onNavigate = vi.fn();
    renderWithProviders(
      <AssistantMarkdown text="See [bill](/bills/abc)" onNavigate={onNavigate} />
    );
    const link = screen.getByRole('link', { name: 'bill' });
    expect(link.getAttribute('href')).toBe('/bills/abc');
    expect(link.getAttribute('target')).toBeNull();
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('billpromax docs link opens in new tab', () => {
    renderWithProviders(<AssistantMarkdown text="[docs](https://billpromax.com/docs/bills)" />);
    const link = screen.getByRole('link', { name: 'docs' });
    expect(link.getAttribute('href')).toBe('https://billpromax.com/docs/bills');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('other external URL renders as plain text', () => {
    renderWithProviders(
      <AssistantMarkdown text="[evil](https://evil.com) [proto](//evil.com) [js](javascript:alert(1))" />
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/evil/)).toBeTruthy();
  });

  it('raw HTML is not rendered', () => {
    const { container } = renderWithProviders(
      <AssistantMarkdown
        text={'hello <script>alert(1)</script><img src=x onerror=alert(1)> <b>bold</b>'}
      />
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
  });

  it('renders GFM tables inside a scroll wrapper', () => {
    const { container } = renderWithProviders(
      <AssistantMarkdown text={'| a | b |\n| - | - |\n| 1 | 2 |'} />
    );
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.querySelector('table')?.parentElement?.className).toContain('tableWrap');
  });

  it('blocks images and shows the alt text', () => {
    const { container } = renderWithProviders(
      <AssistantMarkdown text="![chart alt](https://evil.com/t.png)" />
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('chart alt')).toBeTruthy();
  });

  it.each([
    'http://evil.com',
    'www.evil.com',
    '[x](https://billpromax.com.evil.com/docs/)',
    '[x](https://billpromax.com/docs.evil.com)',
  ])('renders no anchor for %s', text => {
    renderWithProviders(<AssistantMarkdown text={text} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('docs link is the kit TextLink', () => {
    renderWithProviders(<AssistantMarkdown text="[docs](https://billpromax.com/docs/bills)" />);
    expect(screen.getByRole('link', { name: 'docs' }).className).toMatch(/link/);
    expect(screen.getByRole('link', { name: 'docs' }).className).not.toMatch(/docLink/);
  });

  it('shows a backslash path as plain text', () => {
    renderWithProviders(<AssistantMarkdown text={'[x](/\\evil.com)'} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('x')).toBeTruthy();
  });

  it('links an entity name inline when its path is an app route', () => {
    renderWithProviders(
      <AssistantMarkdown text="[Prop 2x2](/inventory/i1) has 40 at sites and 60 in the yard." />
    );
    expect(screen.getByRole('link', { name: 'Prop 2x2' }).getAttribute('href')).toBe(
      '/inventory/i1'
    );
  });

  it('shows an in-app path that is not an app route as plain text', () => {
    renderWithProviders(<AssistantMarkdown text="[admin](/admin/users) and [bad](/bills/b1/x)" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/admin and bad/)).toBeTruthy();
  });
});
