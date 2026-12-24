import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { RequestsList } from './RequestsList';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { AttendanceRequestView } from '../../types';

const request = (over: Partial<AttendanceRequestView> = {}): AttendanceRequestView => ({
  _id: 'r1',
  businessId: 'biz-1',
  employeeId: 'e1',
  employeeName: 'Ravi',
  requestedBy: 'u2',
  requesterName: 'Ravi K',
  requesterRole: 'staff',
  from: '2026-12-26',
  to: '2026-12-28',
  status: 'leave',
  reason: 'Sister wedding',
  state: 'pending',
  createdAt: '2026-12-24T05:00:00.000Z',
  updatedAt: '2026-12-24T05:00:00.000Z',
  canDecide: true,
  canCancel: false,
  ...over,
});

function useApi(list: AttendanceRequestView[], decide?: () => Response) {
  const calls: { url: string; body: unknown }[] = [];
  let rows = list;
  server.use(
    http.get(apiUrl('/businesses/biz-1/attendance-requests'), ({ request: req }) => {
      const state = new URL(req.url).searchParams.get('state');
      return ok(state ? rows.filter(r => r.state === state) : rows);
    }),
    http.post(
      apiUrl('/businesses/biz-1/attendance-requests/:id/:action'),
      async ({ request: req, params }) => {
        calls.push({
          url: `${String(params.id)}/${String(params.action)}`,
          body: await req.json(),
        });
        if (decide) return decide();
        rows = rows.map(r =>
          r._id === params.id
            ? {
                ...r,
                state: params.action === 'approve' ? 'approved' : 'rejected',
                canDecide: false,
              }
            : r
        );
        return ok(rows.find(r => r._id === params.id));
      }
    )
  );
  return calls;
}

const render = () =>
  renderWithProviders(<RequestsList businessId="biz-1" />, { preloadedState: signedIn() });

describe('RequestsList', () => {
  it('approve sends the request and it leaves the pending list', async () => {
    const calls = useApi([request()]);
    const { user } = render();
    const item = await screen.findByRole('article', { name: /ravi/i });
    expect(within(item).getByText('26–28 Dec')).toBeInTheDocument();
    expect(within(item).getByText('Sister wedding')).toBeInTheDocument();
    await user.click(within(item).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(calls).toEqual([{ url: 'r1/approve', body: {} }]));
    expect(await screen.findByText('No pending requests')).toBeInTheDocument();
  });

  it('reject with a note', async () => {
    const calls = useApi([request()]);
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Reason for rejecting'), 'Busy week');
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }));
    await waitFor(() => expect(calls).toEqual([{ url: 'r1/reject', body: { note: 'Busy week' } }]));
  });

  it("no buttons on a request the user can't decide", async () => {
    useApi([request({ canDecide: false })]);
    render();
    const item = await screen.findByRole('article', { name: /ravi/i });
    expect(within(item).queryByRole('button')).toBeNull();
  });

  it('All shows decided requests with who decided', async () => {
    useApi([
      request({ state: 'approved', canDecide: false, decidedByName: 'Asha', decisionNote: 'OK' }),
    ]);
    const { user } = render();
    expect(await screen.findByText('No pending requests')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'All' }));
    const item = await screen.findByRole('article', { name: /ravi/i });
    expect(within(item).getByText('Approved')).toBeInTheDocument();
    expect(within(item).getByText(/Approved by Asha: OK/)).toBeInTheDocument();
  });

  it('a 409 shows "Someone already decided this request"', async () => {
    useApi([request()], () =>
      HttpResponse.json(
        {
          success: false,
          error: { code: 'REQUEST_NOT_PENDING', message: 'Someone already decided this request' },
        },
        { status: 409 }
      )
    );
    const { user } = render();
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Someone already decided this request')).toBeInTheDocument();
  });
});
