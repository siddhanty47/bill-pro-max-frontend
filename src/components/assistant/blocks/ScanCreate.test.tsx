import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../../test/msw/server';
import { apiUrl, ok, pagedOk } from '../../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../../test/render';
import type {
  AssistantJob,
  AssistantScanResult,
  ExtractedChallanData,
  Inventory,
  Party,
} from '../../../types';
import { DisplayBlocks } from '.';
import { canCreate, rowFormProblem } from './scanRows';

const draft = (over: Partial<ExtractedChallanData> = {}): ExtractedChallanData => ({
  type: 'delivery',
  challanNumber: null,
  date: '2026-11-12',
  partyName: 'Mehta Builders',
  partyId: 'p1',
  partyGstin: null,
  siteAddress: null,
  agreementId: 'AG-A',
  items: [{ itemName: 'Prop 2x2', itemId: 'i1', quantity: 4 }],
  transporterName: null,
  vehicleNumber: null,
  cartageAmount: null,
  damagedItems: [],
  confidence: 'high',
  warnings: [],
  ...over,
});

const scan = (over: Partial<AssistantScanResult> = {}): AssistantScanResult => ({
  draft: draft(),
  conflicts: [],
  ready: true,
  challanNumber: null,
  partyName: 'Mehta Builders',
  siteCode: 'A',
  siteAddress: 'Site A Road',
  ...over,
});

const row = (key: string, result: AssistantScanResult) => ({
  key,
  label: `Photo ${key.slice(1)}`,
  status: 'done' as const,
  result: result as never,
});

const scanJob = (items: AssistantJob['items'], over: Partial<AssistantJob> = {}): AssistantJob => ({
  jobId: 'scan-1',
  kind: 'challanScan',
  title: 'Challan photos',
  status: 'done',
  total: items.length,
  done: items.length,
  failed: 0,
  items,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...over,
});

const parties = [
  {
    _id: 'p1',
    name: 'Mehta Builders',
    sites: [
      { code: 'A', address: 'Site A Road' },
      { code: 'B', address: 'Site B Road' },
    ],
    agreements: [
      { agreementId: 'AG-A', siteCode: 'A', status: 'active' },
      { agreementId: 'AG-B', siteCode: 'B', status: 'active' },
      { agreementId: 'AG-OLD', siteCode: 'B', status: 'expired' },
    ],
  },
] as unknown as Party[];
const inventory = [
  { _id: 'i1', code: 'P22', name: 'Prop 2x2' },
  { _id: 'i2', code: 'JK', name: 'Jack' },
] as unknown as Inventory[];

function render(job: AssistantJob) {
  const state = signedIn('biz-1');
  return renderWithProviders(
    <DisplayBlocks
      blocks={[
        {
          type: 'progress',
          jobId: job.jobId,
          kind: 'challanScan',
          title: job.title,
          total: job.total,
        },
      ]}
      onAction={vi.fn()}
      disabled={false}
    />,
    { preloadedState: { ...state, auth: { ...state.auth!, isAuthenticated: false } } }
  );
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:photo');
  server.use(
    http.get(apiUrl('/businesses/biz-1/assistant/jobs/:jobId/photos/:key'), () =>
      HttpResponse.json({ error: { message: 'gone' } }, { status: 404 })
    ),
    http.get(apiUrl('/businesses/biz-1/parties'), ({ request }) => pagedOk(parties, request)),
    http.get(apiUrl('/businesses/biz-1/inventory'), ({ request }) => pagedOk(inventory, request))
  );
});

describe('scan review rules', () => {
  it('canCreate needs every id, a date and items, and a row not yet taken', () => {
    expect(canCreate(null)).toBe(false);
    expect(canCreate(scan())).toBe(true);
    expect(canCreate(scan({ createJobId: 'j' }))).toBe(false);
    expect(canCreate(scan({ createdChallanId: 'c' }))).toBe(false);
    expect(canCreate(scan({ draft: draft({ agreementId: null }) }))).toBe(false);
    expect(
      canCreate(
        scan({ draft: draft({ damagedItems: [{ itemName: 'x', itemId: null, quantity: 1 }] }) })
      )
    ).toBe(false);
  });

  it('rowFormProblem names the first thing missing', () => {
    const ok = {
      partyId: 'p',
      agreementId: 'a',
      date: '2026-11-01',
      lines: [{ itemId: 'i', quantity: '2' }],
    };
    expect(rowFormProblem(ok)).toBeNull();
    expect(rowFormProblem({ ...ok, partyId: '' })).toBe('Pick the party.');
    expect(rowFormProblem({ ...ok, agreementId: '' })).toBe('Pick the site.');
    expect(rowFormProblem({ ...ok, date: '' })).toBe('Pick the date.');
    expect(rowFormProblem({ ...ok, lines: [] })).toBe('Add at least one item.');
    expect(rowFormProblem({ ...ok, lines: [{ itemId: '', quantity: '1' }] })).toBe(
      'Pick an item on every line.'
    );
    expect(rowFormProblem({ ...ok, lines: [{ itemId: 'i', quantity: '0' }] })).toBe(
      'Quantities must be whole numbers of 1 or more.'
    );
  });
});

describe('ScanReview create', () => {
  it('ticks ready rows, creates the picked ones and shows the create progress', async () => {
    let current = scanJob([
      row('p1', scan()),
      row(
        'p2',
        scan({ ready: false, conflicts: ['Pick the site.'], draft: draft({ agreementId: null }) })
      ),
      row('p3', scan({ ready: false })),
    ]);
    const posted: unknown[] = [];
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/jobs/scan-1'), () => ok(current)),
      http.post(apiUrl('/businesses/biz-1/assistant/jobs/scan-1/create'), async ({ request }) => {
        posted.push(await request.json());
        current = {
          ...current,
          followUpJobId: 'create-1',
          items: current.items.map(i =>
            i.key === 'p1' ? { ...i, result: { ...i.result, createJobId: 'create-1' } } : i
          ),
        };
        return ok(scanJob([], { jobId: 'create-1', kind: 'challanCreate', status: 'running' }));
      }),
      http.get(apiUrl('/businesses/biz-1/assistant/jobs/create-1'), () =>
        ok(
          scanJob(
            [
              {
                key: 'p1',
                label: 'Photo 1 · Mehta Builders',
                status: 'done',
                result: { challanId: 'c1', challanNumber: 'D-2026-27-0101' },
              },
              { key: 'p3', label: 'Photo 3', status: 'failed', error: 'Reason required' },
            ],
            { jobId: 'create-1', kind: 'challanCreate', done: 1, failed: 1 }
          )
        )
      )
    );
    const { user } = render(current);

    const list = await screen.findByRole('list', { name: 'Scanned challans' });
    const boxes = within(list).getAllByRole('checkbox');
    expect(boxes.map(b => (b as HTMLInputElement).checked)).toEqual([true, false, false]);
    expect(boxes[1]).toBeDisabled();
    await user.click(boxes[2]);
    await user.click(boxes[2]);
    await user.click(boxes[2]);
    await user.click(screen.getByRole('button', { name: 'Create 2 challans' }));

    await waitFor(() => expect(posted).toEqual([{ keys: ['p1', 'p3'] }]));
    expect(await screen.findByRole('table', { name: 'Challans made' })).toHaveTextContent(
      'D-2026-27-0101'
    );
    expect(screen.getByRole('link', { name: 'D-2026-27-0101' })).toHaveAttribute(
      'href',
      '/challans/c1'
    );
    expect(screen.getByText('Photo 3: Reason required')).toBeInTheDocument();
    expect(within(list).getByText('Creating')).toBeInTheDocument();
  });

  it('shows a refused create and a row already created', async () => {
    const job = scanJob([
      row('p1', scan()),
      row('p2', scan({ createdChallanId: 'c9', createdChallanNumber: 'D-2026-27-0009' })),
    ]);
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/jobs/scan-1'), () => ok(job)),
      http.post(apiUrl('/businesses/biz-1/assistant/jobs/scan-1/create'), () =>
        HttpResponse.json(
          { error: { message: "Can't create yet: Photo 1 (pick the site)." } },
          { status: 400 }
        )
      )
    );
    const { user } = render(job);

    const list = await screen.findByRole('list', { name: 'Scanned challans' });
    expect(within(list).getAllByText(/^Created/)).toHaveLength(2);
    expect(within(list).getByRole('link', { name: 'D-2026-27-0009' })).toHaveAttribute(
      'href',
      '/challans/c9'
    );
    expect(within(list).getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Create 1 challan' }));
    expect(
      await screen.findByText("Can't create yet: Photo 1 (pick the site).")
    ).toBeInTheDocument();
  });

  it('edits a row: picks the site and items, saves, and ticks it once ready', async () => {
    let current = scanJob([
      row(
        'p1',
        scan({
          ready: false,
          draft: draft({
            agreementId: null,
            items: [{ itemName: 'Jak', itemId: null, quantity: 2, readAs: 'Jak' }],
          }),
        })
      ),
    ]);
    const patched: unknown[] = [];
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/jobs/scan-1'), () => ok(current)),
      http.patch(
        apiUrl('/businesses/biz-1/assistant/jobs/scan-1/items/p1'),
        async ({ request }) => {
          patched.push(await request.json());
          current = scanJob([
            row('p1', scan({ edited: true, draft: draft({ agreementId: 'AG-B' }) })),
          ]);
          return ok(current);
        }
      )
    );
    const { user } = render(current);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Photo 1' });
    // Nothing picked for the line yet
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findByText('Pick the site.')).toBeInTheDocument();

    const site = within(dialog).getByRole('combobox', { name: /Site/ });
    await waitFor(() => expect(within(site).getAllByRole('option')).toHaveLength(3));
    await user.selectOptions(site, 'AG-B');
    expect(
      within(dialog).getByRole('option', { name: 'Pick an item (photo says Jak)' })
    ).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Item 1' }), 'i2');
    await user.click(within(dialog).getByRole('button', { name: 'Add item' }));
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Item 2' }), 'i1');
    await user.clear(within(dialog).getByRole('textbox', { name: 'Quantity 2' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Quantity 2' }), '5');
    await user.click(within(dialog).getByRole('button', { name: 'Add item' }));
    await user.click(within(dialog).getByRole('button', { name: 'Remove item 3' }));
    await user.click(within(dialog).getByRole('radio', { name: 'Return' }));
    await user.type(within(dialog).getByRole('textbox', { name: /Challan number/ }), '61');
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));

    await waitFor(() =>
      expect(patched).toEqual([
        {
          type: 'return',
          partyId: 'p1',
          agreementId: 'AG-B',
          date: '2026-11-12',
          challanNumber: '61',
          items: [
            { itemId: 'i2', quantity: 2 },
            { itemId: 'i1', quantity: 5 },
          ],
        },
      ])
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: 'Create 1 challan' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Create Photo 1' })).toBeChecked();
  });

  it('a refused edit stays open with the reason; changing the party clears the site', async () => {
    const job = scanJob([row('p1', scan())]);
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/jobs/scan-1'), () => ok(job)),
      http.patch(apiUrl('/businesses/biz-1/assistant/jobs/scan-1/items/p1'), () =>
        HttpResponse.json({ error: { message: 'That party was not found.' } }, { status: 400 })
      )
    );
    const { user } = render(job);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Photo 1' });
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findByText('That party was not found.')).toBeInTheDocument();

    const party = within(dialog).getByRole('combobox', { name: /Party/ });
    await user.selectOptions(party, '');
    expect(
      (within(dialog).getByRole('combobox', { name: /Site/ }) as HTMLSelectElement).value
    ).toBe('');
  });
});
