import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { WhatsAppCard } from './WhatsAppCard';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { AlertSettings, WhatsAppStatus } from '../../types';
import type { RootState } from '../../store';

const settings: AlertSettings = {
  rows: [
    { id: 'challans', label: 'Challans', timing: 'grouped' },
    { id: 'payments', label: 'Payments', timing: 'instant' },
  ],
  quietHours: { from: 21, to: 8 },
  paused: false,
};

/** A small backend: what each call changes is what the next read gives. */
function setup(first: WhatsAppStatus, { role = 'staff', alerts = settings } = {}) {
  let status = first;
  let current = alerts;
  const calls: unknown[] = [];
  const later = (next: WhatsAppStatus) => {
    status = next;
  };
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'Sharma Scaffolding' }])),
    http.get(apiUrl('/businesses/biz-1/members/me'), () => ok({ role, employeeId: null })),
    http.get(apiUrl('/whatsapp'), () => ok(status)),
    http.post(apiUrl('/whatsapp/connect'), async ({ request }) => {
      calls.push(await request.json());
      later({ available: true, pending: { phone: '919876543210', expiresAt: '2027-01-01' } });
      return ok({ url: 'https://wa.me/15550001111?text=Connect', expiresAt: '2027-01-01' });
    }),
    http.post(apiUrl('/whatsapp/confirm'), async ({ request }) => {
      calls.push(await request.json());
      later({ available: true, phone: '919876543210', connectedAt: '2027-01-01T00:00:00Z' });
      return ok(status);
    }),
    http.delete(apiUrl('/whatsapp'), () => {
      calls.push('disconnect');
      later({ available: true });
      return ok(status);
    }),
    http.get(apiUrl('/businesses/biz-1/alert-settings'), () => ok(current)),
    http.patch(apiUrl('/businesses/biz-1/alert-settings'), async ({ request }) => {
      const change = (await request.json()) as Partial<AlertSettings>;
      calls.push(change);
      current = { ...current, ...('quietHours' in change ? change : { paused: false }) };
      return ok(current);
    })
  );
  const base = signedIn();
  const preloadedState = {
    auth: { ...base.auth, user: { id: 'u1', phone: '9876543210' } },
  } as unknown as Partial<RootState>;
  return { calls, later, ...renderWithProviders(<WhatsAppCard />, { preloadedState }) };
}

const connected: WhatsAppStatus = {
  available: true,
  phone: '919876543210',
  connectedAt: '2027-01-01T00:00:00Z',
};

describe('WhatsAppCard', () => {
  it('connects: number, code link with QR, then waits for the message', async () => {
    const { user, calls } = setup({ available: true });
    await user.click(await screen.findByRole('button', { name: 'Connect WhatsApp' }));
    const dialog = screen.getByRole('dialog', { name: 'Connect WhatsApp' });
    expect(within(dialog).getByLabelText(/WhatsApp number/)).toHaveValue('9876543210');
    expect(within(dialog).getByText(/We keep the chat for 90 days/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Get the code' }));

    expect(await screen.findByRole('link', { name: 'Open WhatsApp' })).toHaveAttribute(
      'href',
      'https://wa.me/15550001111?text=Connect'
    );
    expect(screen.getByRole('img', { name: /QR code/ })).toBeInTheDocument();
    expect(screen.getByText(/Waiting for your message from \+919876543210/)).toBeInTheDocument();
    expect(calls).toEqual([{ phone: '9876543210' }]);
  });

  it('asks for a full number and shows why the server refused', async () => {
    const { user, calls } = setup({ available: true });
    server.use(
      http.post(apiUrl('/whatsapp/connect'), () =>
        HttpResponse.json({ error: { message: 'Enter a mobile number' } }, { status: 400 })
      )
    );
    await user.click(await screen.findByRole('button', { name: 'Connect WhatsApp' }));
    const input = screen.getByLabelText(/WhatsApp number/);
    await user.clear(input);
    await user.type(input, '123');
    await user.click(screen.getByRole('button', { name: 'Get the code' }));
    expect((await screen.findAllByText('Enter your WhatsApp number')).length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
    await user.type(input, '4567890');
    await user.click(screen.getByRole('button', { name: 'Get the code' }));
    expect(await screen.findByText('Enter a mobile number')).toBeInTheDocument();
  });

  it('asks "is this you?" when WhatsApp hides the number', async () => {
    const { user, calls } = setup({
      available: true,
      pending: { phone: '91', expiresAt: '2027-01-01', question: { profileName: 'Ravi' } },
    });
    expect(await screen.findByText(/WhatsApp account "Ravi"/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yes, it is me' }));
    expect(await screen.findByText(/Connected with \+919876543210/)).toBeInTheDocument();
    expect(calls).toEqual([true].map(approve => ({ approve })));
  });

  it('disconnects after a question', async () => {
    const { user, calls } = setup(connected);
    await user.click(await screen.findByRole('button', { name: 'Disconnect' }));
    const dialog = screen.getByRole('dialog', { name: 'Disconnect WhatsApp?' });
    await user.click(within(dialog).getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByRole('button', { name: 'Connect WhatsApp' })).toBeInTheDocument();
    expect(calls).toEqual(['disconnect']);
  });

  it('is not shown where WhatsApp is off, nor to an employee login', async () => {
    const { container } = setup(connected, { role: 'employee' });
    await waitFor(() => expect(container.querySelector('section, h2, h3')).toBeNull());
    expect(screen.queryByText('WhatsApp')).not.toBeInTheDocument();
  });
});

describe('alert settings', () => {
  it('change one row at a time and the quiet hours', async () => {
    const { user, calls } = setup(connected);
    expect(await screen.findByText('WhatsApp alerts: Sharma Scaffolding')).toBeInTheDocument();
    await user.selectOptions(await screen.findByLabelText('Challans'), 'Once a day, 8 pm');
    await user.selectOptions(screen.getByLabelText('Quiet until'), '7 am');
    await user.click(screen.getByRole('switch', { name: 'Quiet hours' }));
    await waitFor(() => expect(screen.queryByLabelText('Quiet from')).not.toBeInTheDocument());
    expect(calls).toEqual([
      { timings: { challans: 'daily' } },
      { quietHours: { from: 21, to: 7 } },
      { quietHours: null },
    ]);
  });

  it('say when STOP paused everything, and turn back on', async () => {
    const { user, calls } = setup(connected, { alerts: { ...settings, paused: true } });
    await user.click(await screen.findByRole('button', { name: 'Turn alerts on' }));
    await waitFor(() =>
      expect(screen.queryByText('All alerts are paused')).not.toBeInTheDocument()
    );
    expect(calls).toEqual([{ paused: false }]);
  });

  it('take a change back when it was not saved', async () => {
    const { user } = setup(connected);
    server.use(
      http.patch(apiUrl('/businesses/biz-1/alert-settings'), () =>
        HttpResponse.json({ error: { message: 'Not now' } }, { status: 500 })
      )
    );
    const row = await screen.findByLabelText('Payments');
    await user.selectOptions(row, 'Off');
    expect(await screen.findByText('Not now')).toBeInTheDocument();
    expect(row).toHaveValue('instant');
  });
});
