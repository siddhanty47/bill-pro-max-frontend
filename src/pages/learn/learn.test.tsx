import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import type { HelpIndex } from '../../types';
import { HelpTopicPage } from './HelpTopicPage';
import { LearnPage } from './LearnPage';

const index: HelpIndex = {
  areas: [
    { id: 'bills', title: 'Bills' },
    { id: 'stock', title: 'Items and stock' },
  ],
  topics: [
    { id: 'bills/generate-a-bill', area: 'bills', title: 'Generate a bill', words: 'make rent' },
    { id: 'bills/delete', area: 'bills', title: 'Cancel or delete a bill', words: 'remove' },
    { id: 'stock/add-items', area: 'stock', title: 'Add items', words: 'new make bill' },
  ],
};

function open(route = '/learn') {
  server.use(
    http.get(apiUrl('/help'), () => ok(index)),
    http.get(apiUrl('/help/bills/delete'), () =>
      ok({
        id: 'bills/delete',
        area: 'bills',
        areaTitle: 'Bills',
        title: 'Cancel or delete a bill',
        body: 'Open [Bills](/bills) and click **Delete**. See [this](https://evil.example).',
        link: '/bills',
        guideUrl: 'https://billpromax.com/docs/bills/generate-a-bill/',
      })
    ),
    http.get(apiUrl('/help/bills/nothing'), () =>
      HttpResponse.json({ success: false, message: 'Help topic not found' }, { status: 404 })
    ),
    http.get(apiUrl('/help/bills/broken'), () =>
      HttpResponse.json({ success: false, message: 'Server is down' }, { status: 500 })
    )
  );
  return renderWithProviders(
    <Routes>
      <Route path="/learn" element={<LearnPage />} />
      <Route path="/learn/:area/:name" element={<HelpTopicPage />} />
    </Routes>,
    { preloadedState: signedIn(), route }
  );
}
const links = (list: string) =>
  within(screen.getByRole('list', { name: list }))
    .getAllByRole('link')
    .map(l => l.textContent);

describe('LearnPage', () => {
  it('starts with the way to a first bill, then the areas', async () => {
    const { user } = open();
    await screen.findByRole('list', { name: 'Start here' });
    const way = screen.getByRole('list', { name: 'How it works' });
    expect(
      [...way.querySelectorAll('[data-picture]')].map(p => p.getAttribute('data-picture'))
    ).toEqual(['items', 'parties', 'agreement', 'challan', 'bill']);
    expect(links('Start here')).toEqual(['Add items', 'Generate a bill']);
    expect(screen.getByRole('link', { name: 'Look around' })).toHaveAttribute('href', '/?look=1');
    await user.click(screen.getByRole('link', { name: 'Bills' }));
    expect(links('Bills')).toEqual(['Generate a bill', 'Cancel or delete a bill']);
    await user.click(screen.getByRole('button', { name: 'All guides' }));
    expect(links('All guides')).toEqual(['Bills', 'Items and stock']);
  });

  it('finds guides by any word people use, titles first', async () => {
    const { user } = open();
    const box = await screen.findByRole('searchbox', { name: 'Search guides' });
    await user.type(box, 'make bill');
    expect(links('Found')).toEqual(['Generate a bill', 'Add items']);
    await user.type(box, ' zzz');
    expect(screen.getByText('No guide found')).toBeInTheDocument();
  });

  it('opens a guide with its page; only app links work in the text', async () => {
    const { user } = open('/learn?area=bills');
    await user.click(await screen.findByRole('link', { name: 'Cancel or delete a bill' }));
    expect(await screen.findByRole('link', { name: 'Open this page' })).toHaveAttribute(
      'href',
      '/bills'
    );
    expect(await screen.findByRole('link', { name: 'Bills' })).toHaveAttribute('href', '/bills');
    expect(document.querySelector('[data-picture="bill"]')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'this' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Full guide on the website' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'More: Bills' })).toHaveAttribute(
      'href',
      '/learn?area=bills'
    );
  });

  it('says so when a guide is not there or cannot be loaded', async () => {
    const { unmount } = open('/learn/bills/nothing');
    expect(await screen.findByText('This guide is not here')).toBeInTheDocument();
    unmount();
    open('/learn/bills/broken');
    expect(await screen.findByText(/Server is down/)).toBeInTheDocument();
  });
});
