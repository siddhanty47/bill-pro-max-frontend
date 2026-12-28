import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/msw/server';
import { apiUrl, ok } from '../../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../../test/render';
import type { AssistantJob, AssistantScanResult, ExtractedChallanData } from '../../../types';
import { DisplayBlocks } from '.';

const draft = (over: Partial<ExtractedChallanData> = {}): ExtractedChallanData => ({
  type: 'delivery',
  challanNumber: '57',
  date: '2026-11-12',
  partyName: 'Mehta Builders',
  partyId: 'p1',
  partyGstin: null,
  siteAddress: 'Site A Road',
  agreementId: 'AG-A',
  items: [
    { itemName: 'Prop 2x2', itemId: 'i1', quantity: 4 },
    { itemName: 'Jack', itemId: null, quantity: 2, readAs: 'Jak' },
  ],
  transporterName: null,
  vehicleNumber: null,
  cartageAmount: null,
  damagedItems: [],
  confidence: 'high',
  warnings: [],
  ...over,
});

const result = (over: Partial<AssistantScanResult> = {}): AssistantScanResult => ({
  draft: draft(),
  conflicts: [],
  ready: true,
  challanNumber: 'D-2026-27-0057',
  partyName: 'Mehta Builders',
  siteCode: 'A',
  siteAddress: 'Site A Road',
  ...over,
});

const job: AssistantJob = {
  jobId: 'job-9',
  kind: 'challanScan',
  title: 'Challan photos (3)',
  status: 'done',
  total: 3,
  done: 2,
  failed: 1,
  items: [
    { key: 'p1', label: 'Photo 1', status: 'done', result: result() as never },
    {
      key: 'p2',
      label: 'Photo 2',
      status: 'done',
      result: result({
        ready: false,
        challanNumber: null,
        partyName: null,
        siteCode: null,
        conflicts: ['The photo says Verma, not Mehta Builders.'],
        draft: draft({ type: 'return', date: null, partyName: null, siteAddress: null, items: [] }),
      }) as never,
    },
    { key: 'p3', label: 'Photo 3', status: 'failed', error: 'Rate limited' },
  ],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  server.use(
    http.get(apiUrl('/businesses/biz-1/assistant/jobs/job-9'), () => ok(job)),
    http.get(apiUrl('/businesses/biz-1/assistant/jobs/job-9/photos/p1'), () =>
      HttpResponse.arrayBuffer(new Uint8Array([1, 2, 3]).buffer, {
        headers: { 'Content-Type': 'image/jpeg' },
      })
    ),
    http.get(apiUrl('/businesses/biz-1/assistant/jobs/job-9/photos/p2'), () =>
      HttpResponse.json({ error: { message: 'Photo not found' } }, { status: 404 })
    )
  );
});

describe('ScanReview', () => {
  it('lists each scanned photo on a line that opens to its details, and the photos that failed', async () => {
    const state = signedIn('biz-1');
    const { user } = renderWithProviders(
      <DisplayBlocks
        blocks={[
          { type: 'progress', jobId: 'job-9', kind: 'challanScan', title: job.title, total: 3 },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />,
      { preloadedState: { ...state, auth: { ...state.auth!, isAuthenticated: false } } }
    );

    expect(await screen.findByText('Step 1 of 2: fix what needs a check')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go to list' }));
    const list = screen.getByRole('list', { name: 'Scanned challans' });
    expect(screen.getByText(/photos scanned/).textContent).toBe(
      '2 photos scanned: 1 ready, 1 to check, 1 failed'
    );
    const [first, second] = within(list).getAllByRole('listitem');
    expect(within(first).getByText('D-2026-27-0057')).toBeInTheDocument();
    expect(within(first).getByText('Ready')).toBeInTheDocument();
    expect(first).toHaveTextContent('Mehta Builders');
    expect(first).not.toHaveTextContent('Prop 2x2');
    await user.click(within(first).getByText('Mehta Builders'));
    await waitFor(() => expect(first).toHaveTextContent(/A · 12 Nov( 2026)? · Delivery/));
    expect(first).toHaveTextContent('Prop 2x2 × 4, Jak? × 2');
    expect(await within(first).findByRole('img', { name: 'Photo 1' })).toHaveAttribute(
      'src',
      'blob:photo'
    );

    expect(within(second).getByText('Photo 2')).toBeInTheDocument();
    expect(within(second).getByText('Check')).toBeInTheDocument();
    expect(second).toHaveTextContent('No party');
    await user.click(within(second).getByText('No party'));
    await waitFor(() => expect(second).toHaveTextContent('No date · Return'));
    expect(
      within(second).getByText('The photo says Verma, not Mehta Builders.')
    ).toBeInTheDocument();
    expect(within(second).queryByRole('img')).not.toBeInTheDocument();

    expect(screen.getByText('Photo 3: Rate limited')).toBeInTheDocument();
  });
});
