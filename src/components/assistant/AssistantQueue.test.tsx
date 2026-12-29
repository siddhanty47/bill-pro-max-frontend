import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import AssistantChat from './AssistantChat';
import AssistantChatProvider from './AssistantChatProvider';
import { useAssistantChat } from './assistantChatContext';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

/** Every chat request waits here until the test answers it. */
interface Sent {
  message: string;
  answers: string | null;
  turnId: string;
  reply: (result: Record<string, unknown>) => void;
}
let sent: Sent[] = [];
let stops: Record<string, unknown>[] = [];
let confirms: Record<string, unknown>[] = [];

const done = (message: string) => ({ status: 'completed', conversationId: 'c1', message });
const question = (over: Record<string, unknown> = {}, action: Record<string, unknown> = {}) => ({
  status: 'awaiting_confirmation',
  conversationId: 'c1',
  action: {
    summary: 'x',
    calls: [],
    confirm: {
      type: 'confirm',
      title: 'Update challan',
      fields: [],
      toolCallIds: ['t1'],
      run: {
        runId: 'r1',
        ready: 1,
        records: [{ label: 'D-1' }],
        leftOut: [],
        needsReason: 0,
        ...over,
      },
    },
    ...action,
  },
});

beforeEach(() => {
  sent = [];
  stops = [];
  confirms = [];
  server.use(
    http.post(apiUrl('/businesses/biz-1/assistant/chat'), async ({ request }) => {
      const form = await request.formData();
      const result = await new Promise<Record<string, unknown>>(reply =>
        sent.push({
          message: String(form.get('message')),
          answers: form.get('answers') as string | null,
          turnId: String(form.get('turnId')),
          reply,
        })
      );
      return ok(result);
    }),
    http.post(apiUrl('/businesses/biz-1/assistant/stop'), async ({ request }) => {
      stops.push((await request.json()) as Record<string, unknown>);
      return ok({ stopping: true });
    }),
    http.post(apiUrl('/businesses/biz-1/assistant/confirm'), async ({ request }) => {
      confirms.push((await request.json()) as Record<string, unknown>);
      return ok(done('Saved.'));
    })
  );
});

function NewChat() {
  const { newChat } = useAssistantChat();
  return (
    <button type="button" onClick={newChat}>
      New chat
    </button>
  );
}

function setup(variant: 'panel' | 'phone' = 'panel') {
  renderWithProviders(
    <AssistantChatProvider>
      <NewChat />
      <AssistantChat variant={variant} />
    </AssistantChatProvider>,
    { preloadedState: signedIn() }
  );
}

const box = () => screen.getByLabelText<HTMLTextAreaElement>('Message the assistant');
const say = (text: string) => {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
};
const waitingList = () => screen.queryByRole('region', { name: 'Waiting messages' });
const requests = (n: number) => waitFor(() => expect(sent).toHaveLength(n));
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('messages sent while it works', () => {
  it('wait in order and go one at a time', async () => {
    setup();
    say('one');
    await requests(1);
    say('two');
    say('three');
    expect(within(waitingList()!).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Up next')).toBeInTheDocument();
    expect(box()).toHaveValue('');
    expect(sent).toHaveLength(1);

    sent[0].reply(done('Answer one.'));
    await requests(2);
    expect(sent[1].message).toBe('two');
    expect(within(waitingList()!).getAllByRole('listitem')).toHaveLength(1);
    sent[1].reply(done('Answer two.'));
    await requests(3);
    expect(sent[2].message).toBe('three');
    expect(waitingList()).not.toBeInTheDocument();
    sent[2].reply(done('Answer three.'));
    expect(await screen.findByText('Answer three.')).toBeInTheDocument();
  });

  it('can be edited or removed', async () => {
    setup();
    say('one');
    await requests(1);
    say('wrong');
    say('unclear');
    press('Remove: wrong');
    press('Edit: unclear');
    expect(box()).toHaveValue('unclear');
    expect(waitingList()).not.toBeInTheDocument();
    sent[0].reply(done('Answer one.'));
    expect(await screen.findByText('Answer one.')).toBeInTheDocument();
    expect(sent).toHaveLength(1);
  });

  it('wait for the answer to a question', async () => {
    setup();
    say('one');
    await requests(1);
    say('yes');
    sent[0].reply(question());
    expect(await screen.findByText('Up next, after you answer')).toBeInTheDocument();
    expect(confirms).toHaveLength(0);
    expect(sent).toHaveLength(1);
    press('Confirm');
    await requests(2);
    expect(sent[1]).toMatchObject({ message: 'yes', answers: null });
  });

  it('are held after an error, and go on after the next good turn', async () => {
    setup();
    say('one');
    await requests(1);
    say('two');
    sent[0].reply({ status: 'error', conversationId: 'c1', error: 'It broke.' });
    expect(await screen.findByText('On hold')).toBeInTheDocument();
    say('one again');
    await requests(2);
    expect(sent[1].message).toBe('one again');
    sent[1].reply(done('Fine now.'));
    await requests(3);
    expect(sent[2].message).toBe('two');
  });

  it('go back to the box when a new chat starts', async () => {
    setup();
    say('one');
    await requests(1);
    say('two');
    fireEvent.change(box(), { target: { value: 'three' } });
    press('New chat');
    expect(box()).toHaveValue('two\nthree');
    expect(waitingList()).not.toBeInTheDocument();
  });
});

describe('Stop', () => {
  it('stops the turn by its id and holds the waiting messages', async () => {
    setup();
    say('one');
    await requests(1);
    say('two');
    press('Stop');
    expect(await screen.findByText('Stopping…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
    await waitFor(() => expect(stops).toEqual([{ turnId: sent[0].turnId }]));
    sent[0].reply(done('Stopped.'));
    expect(await screen.findByText('Stopped.')).toBeInTheDocument();
    expect(screen.getByText('On hold')).toBeInTheDocument();
    expect(sent).toHaveLength(1);

    press('Send now: two');
    await requests(2);
    expect(sent[1].message).toBe('two');
  });

  it('"Send now" stops the work and sends that message next', async () => {
    setup();
    say('one');
    await requests(1);
    say('two');
    say('three');
    press('Send now: three');
    await waitFor(() => expect(stops).toHaveLength(1));
    sent[0].reply(done('Stopped.'));
    await requests(2);
    expect(sent[1].message).toBe('three');
    sent[1].reply(done('Answer three.'));
    await requests(3);
    expect(sent[2].message).toBe('two');
  });

  it('says so when it could not stop, and the turn goes on', async () => {
    server.use(
      http.post(apiUrl('/businesses/biz-1/assistant/stop'), () =>
        Response.json(
          { success: false, error: { code: 'X', message: 'No connection' } },
          { status: 500 }
        )
      )
    );
    setup();
    say('one');
    await requests(1);
    press('Stop');
    expect(await screen.findByText('No connection')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
    sent[0].reply(done('Answer one.'));
    expect(await screen.findByText('Answer one.')).toBeInTheDocument();
  });

  it('takes the place of Send on the phone until something is typed', async () => {
    setup('phone');
    say('one');
    await requests(1);
    expect(screen.queryByRole('button', { name: 'Send' })).not.toBeInTheDocument();
    fireEvent.change(box(), { target: { value: 'two' } });
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeEnabled();
  });
});

describe('answering a question by typing', () => {
  const ask = async (result = question()) => {
    setup();
    say('change it');
    await requests(1);
    sent[0].reply(result);
    await screen.findByText('Update challan');
  };

  it('yes is Confirm and no is Cancel', async () => {
    await ask();
    say('yes');
    await waitFor(() =>
      expect(confirms).toEqual([expect.objectContaining({ approve: true, runId: 'r1' })])
    );
    expect(await screen.findByText('Saved.')).toBeInTheDocument();

    say('again');
    await requests(2);
    sent[1].reply(question({ runId: 'r2' }));
    await waitFor(() => expect(screen.getAllByText('Update challan')).toHaveLength(2));
    say('nahi');
    await waitFor(() => expect(confirms).toHaveLength(2));
    expect(confirms[1]).toMatchObject({ approve: false, runId: 'r2' });
    expect(sent).toHaveLength(2);
  });

  it('yes does not skip a missing reason', async () => {
    await ask(question({ needsReason: 1, bills: ['B-1'] }));
    say('yes');
    expect(await screen.findByText('Enter a reason')).toBeInTheDocument();
    expect(confirms).toHaveLength(0);
  });

  it('yes saves a form as it stands on screen', async () => {
    const draft = {
      type: 'draft',
      form: 'challanItems',
      toolName: 'update_challan_items',
      toolCallId: 't1',
      values: { challanNumber: 'D-1', items: [{ itemId: 'i1', itemName: 'Prop', quantity: 5 }] },
    };
    setup();
    say('change it');
    await requests(1);
    sent[0].reply(question({}, { draft }));
    fireEvent.change(await screen.findByLabelText('Quantity of Prop'), { target: { value: '7' } });
    say('ok');
    await waitFor(() => expect(confirms).toHaveLength(1));
    expect(confirms[0]).toMatchObject({
      approve: true,
      overrides: { t1: { items: [{ itemId: 'i1', itemName: 'Prop', quantity: 7 }] } },
    });
  });

  it('anything else goes to the assistant, naming the question', async () => {
    await ask();
    say('make it UP14');
    await requests(2);
    expect(sent[1]).toMatchObject({ message: 'make it UP14', answers: 'r1' });
    sent[1].reply(question({ runId: 'r2' }));
    expect(await screen.findByText('Replaced')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Confirm' })).toHaveLength(1);
    expect(confirms).toHaveLength(0);
  });
});

describe('photos in the queue', () => {
  it('are named, and freed when removed', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:1');
    URL.revokeObjectURL = vi.fn();
    setup();
    say('one');
    await requests(1);
    const file = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(file, {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });
    press('Send');
    expect(within(waitingList()!).getByText('1 photo')).toBeInTheDocument();
    press('Remove: 1 photo');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });
});
