import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import AssistantChatProvider from './AssistantChatProvider';
import AssistantPanel from './AssistantPanel';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

const FEEDBACK = apiUrl('/businesses/biz-1/assistant/feedback');
let sent: unknown[];

beforeEach(() => {
  sent = [];
  server.use(
    http.get(apiUrl('/businesses'), () => ok([])),
    http.post(FEEDBACK, async ({ request }) => {
      sent.push(await request.json());
      return ok({});
    })
  );
});

/** The panel after one question; `answerId` as the backend names the answer. */
async function answered(answerId?: string) {
  server.use(
    http.post(apiUrl('/businesses/biz-1/assistant/chat'), () =>
      ok({ status: 'completed', conversationId: 'c1', message: 'You have 4.', answerId })
    )
  );
  const utils = renderWithProviders(
    <AssistantChatProvider>
      <AssistantPanel open onClose={vi.fn()} />
    </AssistantChatProvider>,
    { preloadedState: signedIn() }
  );
  await utils.user.type(screen.getByLabelText('Message the assistant'), 'how many?');
  await utils.user.click(screen.getByRole('button', { name: 'Send' }));
  await screen.findByText('You have 4.');
  return utils;
}

const thumb = (name: string) => screen.getByRole('button', { name });
const ids = { conversationId: 'c1', answerId: 'a1' };

describe('AnswerFeedback', () => {
  it('shows no thumbs under an answer that cannot be rated', async () => {
    await answered();
    expect(screen.queryByRole('button', { name: 'Good answer' })).toBeNull();
  });

  it('saves a thumbs up, and takes it back on a second tap', async () => {
    const { user } = await answered('a1');
    await user.click(thumb('Good answer'));
    await waitFor(() => expect(sent).toEqual([{ ...ids, rating: 'up' }]));
    expect(thumb('Good answer')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('form', { name: 'What went wrong' })).toBeNull();

    await waitFor(async () => {
      await user.click(thumb('Good answer'));
      expect(sent[1]).toEqual({ ...ids, rating: null });
    });
    expect(thumb('Good answer')).toHaveAttribute('aria-pressed', 'false');
  });

  it('a thumbs down shares no text until the form is sent', async () => {
    const { user } = await answered('a1');
    await user.click(thumb('Bad answer'));
    const form = screen.getByRole('form', { name: 'What went wrong' });
    await waitFor(() => expect(sent).toEqual([{ ...ids, rating: 'down' }]));
    expect(form).toHaveTextContent('Send shares your question, this answer');

    await user.click(thumb('Wrong answer'));
    await user.click(thumb('Too slow'));
    await user.click(thumb('Too slow'));
    await user.type(screen.getByLabelText('What went wrong?'), ' It is 5 ');
    const send = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await waitFor(() => expect(send).toBeEnabled());
    await user.click(send);

    expect(await screen.findByText('Feedback sent')).toBeInTheDocument();
    expect(sent[1]).toEqual({
      ...ids,
      rating: 'down',
      details: { reasons: ['wrong_answer'], comment: 'It is 5' },
    });
    expect(screen.queryByRole('form', { name: 'What went wrong' })).toBeNull();
    expect(thumb('Bad answer')).toHaveAttribute('aria-pressed', 'true');
    expect(thumb('Bad answer')).toHaveFocus();
  });

  it('Close keeps the rating and sends nothing more', async () => {
    const { user } = await answered('a1');
    await user.click(thumb('Bad answer'));
    const form = screen.getByRole('form', { name: 'What went wrong' });
    await user.click(
      [...form.querySelectorAll('button')].find(b => b.textContent === 'Close') as HTMLElement
    );
    expect(screen.queryByRole('form', { name: 'What went wrong' })).toBeNull();
    expect(sent).toHaveLength(1);
    expect(thumb('Bad answer')).toHaveAttribute('aria-pressed', 'true');
  });

  it('puts the thumb back and says why when saving fails', async () => {
    server.use(
      http.post(FEEDBACK, () =>
        HttpResponse.json({ error: { message: 'Answer not found' } }, { status: 404 })
      )
    );
    const { user } = await answered('a1');
    await user.click(thumb('Good answer'));
    expect(await screen.findByText('Answer not found')).toBeInTheDocument();
    expect(thumb('Good answer')).toHaveAttribute('aria-pressed', 'false');
  });
});
