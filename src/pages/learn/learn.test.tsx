import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import type { HelpIndex } from '../../types';
import { LearnPage } from './LearnPage';

const DOCS = 'https://billpromax.com/docs/';
const guide = (slug: string, title: string, brief: string, words = '') => ({
  slug,
  title,
  brief,
  words,
  url: `${DOCS}${slug}/`,
});

const index: HelpIndex = {
  sections: [
    {
      id: 'stock',
      title: 'Stock',
      guides: [
        guide('stock/add-items', 'Add your stock', 'Each item you rent out.', 'Make a list'),
      ],
    },
    {
      id: 'bills',
      title: 'Bills',
      guides: [
        guide('bills/year-close', 'Year close', 'Closed years make no new bill.'),
        guide('bills/generate-a-bill', 'Make a rent bill', 'For one site and period.'),
        { ...guide('bills/odd', 'Odd guide', 'Not on our website.'), url: 'https://evil.example' },
      ],
    },
  ],
};

function open() {
  server.use(http.get(apiUrl('/help'), () => ok(index)));
  return renderWithProviders(<LearnPage />, { preloadedState: signedIn() });
}
const links = (list: string) =>
  within(screen.getByRole('list', { name: list }))
    .getAllByRole('link')
    .map(l => l.textContent);

describe('LearnPage', () => {
  it('shows the way to a bill in pictures, then a line about every guide', async () => {
    open();
    const way = await screen.findByRole('list', { name: 'How it works' });
    expect(
      [...way.querySelectorAll('[data-picture]')].map(p => p.getAttribute('data-picture'))
    ).toEqual(['items', 'parties', 'agreement', 'challan', 'bill']);
    expect(screen.getByRole('link', { name: 'Look around' })).toHaveAttribute('href', '/?look=1');
    expect(links('Stock')).toEqual(['Add your stock']);
    expect(screen.getByText('Each item you rent out.')).toBeInTheDocument();
  });

  it('opens a guide on the website, and only there', async () => {
    open();
    const link = await screen.findByRole('link', { name: 'Make a rent bill' });
    expect(link).toHaveAttribute('href', `${DOCS}bills/generate-a-bill/`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByText('Odd guide')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Odd guide' })).not.toBeInTheDocument();
  });

  it('finds guides by any word of the title, brief or headings, titles first', async () => {
    const { user } = open();
    const box = await screen.findByRole('searchbox', { name: 'Search guides' });
    await user.type(box, 'make');
    expect(links('Found')).toEqual(['Make a rent bill', 'Add your stock', 'Year close']);
    expect(screen.queryByRole('list', { name: 'How it works' })).not.toBeInTheDocument();
    await user.type(box, ' zzz');
    expect(screen.getByText('No guide found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /clear/i }));
    expect(links('Bills')).toHaveLength(2);
  });

  it('says so when the guides cannot be loaded', async () => {
    server.use(
      http.get(apiUrl('/help'), () =>
        HttpResponse.json({ success: false, message: 'Server is down' }, { status: 500 })
      )
    );
    renderWithProviders(<LearnPage />, { preloadedState: signedIn() });
    expect(await screen.findByText(/Server is down/)).toBeInTheDocument();
  });
});
