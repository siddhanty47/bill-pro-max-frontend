import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AssistantFeedbackPage } from './AssistantFeedbackPage';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { AssistantFeedbackRow, User } from '../types';

const updatedAt = '2026-12-29T10:00:00.000Z';
const shared: AssistantFeedbackRow = {
  _id: 'f1',
  rating: 'down',
  businessName: 'Sharma Scaffolding',
  updatedAt,
  shared: {
    reasons: ['wrong_answer', 'too_slow'],
    comment: 'It is 5',
    prompt: 'how many parties?',
    answer: 'You have 4.',
    tools: [
      { name: 'list_parties', failed: false },
      { name: 'get_party', failed: true },
    ],
    page: '/parties',
    userName: 'Ravi',
  },
};
const tapOnly: AssistantFeedbackRow = {
  _id: 'f2',
  rating: 'up',
  businessName: 'Mehta Rentals',
  updatedAt,
};

function renderPage(user: Partial<User> | null = { platformAdmin: true }) {
  const state = signedIn();
  return renderWithProviders(<AssistantFeedbackPage />, {
    preloadedState: { ...state, auth: { ...state.auth!, user: user as User | null } },
  });
}

function serve(items: AssistantFeedbackRow[], total = items.length) {
  const asked: string[] = [];
  server.use(
    http.get(apiUrl('/assistant-feedback'), ({ request }) => {
      asked.push(new URL(request.url).search);
      return ok({
        items,
        counts: { up: 7, down: 3 },
        pagination: { page: 1, pageSize: 20, total },
      });
    })
  );
  return asked;
}

describe('AssistantFeedbackPage', () => {
  it('shows what was shared, and only the rating where nothing was', async () => {
    const asked = serve([shared, tapOnly]);
    renderPage();
    expect(await screen.findByText('Sharma Scaffolding')).toBeInTheDocument();
    expect(asked[0]).toBe('?rating=down&page=1&limit=20');
    expect(screen.getByText('Wrong answer, Too slow')).toBeInTheDocument();
    expect(screen.getByText('how many parties?')).toBeInTheDocument();
    expect(screen.getByText('You have 4.')).toBeInTheDocument();
    expect(screen.getByText('list_parties, get_party (failed)')).toBeInTheDocument();
    expect(screen.getByText(/^Ravi, /)).toBeInTheDocument();
    expect(screen.getByText('Rating only. The user did not share the chat.')).toBeInTheDocument();
  });

  it('filters by rating, with the counts', async () => {
    const asked = serve([shared]);
    const { user } = renderPage();
    await screen.findByText('Sharma Scaffolding');
    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Rating' });
    expect(within(select).getByRole('option', { name: 'Bad (3)' })).toBeInTheDocument();
    await user.selectOptions(select, 'up');
    await waitFor(() => expect(asked.at(-1)).toBe('?rating=up&page=1&limit=20'));
    await user.selectOptions(select, '');
    await waitFor(() => expect(asked.at(-1)).toBe('?page=1&limit=20'));
  });

  it('goes to the next page', async () => {
    const asked = serve([shared], 45);
    const { user } = renderPage();
    await user.click(await screen.findByRole('button', { name: /next/i }));
    await waitFor(() => expect(asked.at(-1)).toContain('page=2'));
  });

  it('says when there is none, and when it could not be loaded', async () => {
    serve([]);
    const { unmount } = renderPage();
    expect(await screen.findByText('No feedback yet')).toBeInTheDocument();
    unmount();
    server.use(
      http.get(apiUrl('/assistant-feedback'), () =>
        HttpResponse.json({ error: { message: 'Not available.' } }, { status: 403 })
      )
    );
    renderPage();
    expect(await screen.findByText(/Not available/)).toBeInTheDocument();
  });

  it('asks for nothing when the user does not run BillProMax', () => {
    const asked = serve([shared]);
    renderPage({ platformAdmin: undefined });
    expect(screen.getByText('This page is not available')).toBeInTheDocument();
    expect(asked).toHaveLength(0);
  });
});
