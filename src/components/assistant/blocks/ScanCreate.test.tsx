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
import { canCreate, fixReasons, needsFix, rowFormProblem } from './scanRows';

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
    http.get(apiUrl('/businesses/biz-1/employees/transporters'), () => ok([])),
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
    expect(rowFormProblem({ ...ok, damaged: [{ itemId: '', quantity: '1' }] })).toBe(
      'Pick an item on every line.'
    );
    expect(rowFormProblem({ ...ok, cartage: '1,2' })).toBe('Enter the cartage as an amount.');
    expect(rowFormProblem({ ...ok, cartage: '250.50' })).toBeNull();
  });

  it('needsFix is a row not ready and not yet taken', () => {
    expect(needsFix(null)).toBe(false);
    expect(needsFix(scan())).toBe(false);
    expect(needsFix(scan({ ready: false }))).toBe(true);
    expect(needsFix(scan({ ready: false, createJobId: 'j' }))).toBe(false);
    expect(needsFix(scan({ ready: false, createdChallanId: 'c' }))).toBe(false);
  });

  it('fixReasons says what to check, once each', () => {
    const reasons = (over: Partial<ExtractedChallanData>, conflicts: string[] = []) =>
      fixReasons(scan({ ready: false, conflicts, draft: draft(over) }));
    expect(reasons({ partyId: null, partyName: 'Verma' })).toEqual([
      'Pick the party: the photo says Verma.',
    ]);
    expect(reasons({ partyId: null, partyName: null, date: null, items: [] })).toEqual([
      'Pick the party.',
      'Pick the date.',
      'Add the items.',
    ]);
    expect(reasons({ agreementId: null })).toEqual(['Pick the site.']);
    const site = 'Pick the site: Mehta Builders has 2 active sites.';
    const day = 'No date on the photo; pick a day in Nov 2026.';
    expect(reasons({ agreementId: null, date: null }, [site, day])).toEqual([site, day]);
    expect(
      reasons({
        damagedItems: [{ itemName: 'x', itemId: null, quantity: 1 }],
        warnings: ['Total?'],
      })
    ).toEqual(['Match every item.', 'Total?']);
    expect(reasons({ confidence: 'low' })).toEqual([
      'The photo was hard to read. Check it against the form.',
    ]);
    expect(
      fixReasons(scan({ edited: true, draft: draft({ confidence: 'low', warnings: ['Total?'] }) }))
    ).toEqual([]);
  });
});

describe('ScanReview fix step', () => {
  const noSite = (over: Partial<AssistantScanResult> = {}) =>
    scan({ ready: false, draft: draft({ agreementId: null }), ...over });

  function serve(items: AssistantJob['items'], onPatch: (key: string) => AssistantScanResult) {
    const state = { job: scanJob(items) };
    const patched: { key: string; body: Record<string, unknown> }[] = [];
    server.use(
      http.get(apiUrl('/businesses/biz-1/assistant/jobs/scan-1'), () => ok(state.job)),
      http.get(apiUrl('/businesses/biz-1/employees/transporters'), () =>
        ok([{ _id: 't1', name: 'Subash Chand', details: { vehicleNumber: 'HR55AB1234' } }])
      ),
      http.patch(
        apiUrl('/businesses/biz-1/assistant/jobs/scan-1/items/:key'),
        async ({ request, params }) => {
          const key = String(params.key);
          patched.push({ key, body: (await request.json()) as Record<string, unknown> });
          const next = onPatch(key);
          state.job = {
            ...state.job,
            items: state.job.items.map(i => (i.key === key ? row(key, next) : i)),
          };
          return ok(state.job);
        }
      )
    );
    return { state, patched };
  }

  it('goes through only the challans with problems, then shows the list to create', async () => {
    const { state, patched } = serve(
      [row('p1', scan()), row('p2', noSite()), row('p3', noSite()), row('p4', noSite())],
      () => scan({ edited: true })
    );
    const { user } = render(state.job);

    await user.click(await screen.findByRole('button', { name: 'Fix 3 challans' }));
    expect(screen.queryByRole('list', { name: 'Scanned challans' })).not.toBeInTheDocument();

    const first = await screen.findByRole('dialog', { name: 'Fix 1 of 3: Photo 2' });
    expect(within(first).getByText('Pick the site.')).toBeInTheDocument();
    const site = within(first).getByRole('combobox', { name: /Site/ });
    await waitFor(() => expect(within(site).getAllByRole('option')).toHaveLength(3));
    await user.selectOptions(site, 'AG-A');
    await user.selectOptions(
      await within(first).findByRole('combobox', { name: 'Pick transporter' }),
      't1'
    );
    await user.type(within(first).getByRole('textbox', { name: /Cartage/ }), '250');
    await user.click(within(first).getByRole('button', { name: 'Save and next' }));

    const second = await screen.findByRole('dialog', { name: 'Fix 2 of 3: Photo 3' });
    await user.click(within(second).getByRole('button', { name: 'Skip' }));
    const third = await screen.findByRole('dialog', { name: 'Fix 3 of 3: Photo 4' });
    await user.selectOptions(within(third).getByRole('combobox', { name: /Site/ }), 'AG-A');
    await user.click(within(third).getByRole('button', { name: 'Save challan' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(patched.map(p => p.key)).toEqual(['p2', 'p4']);
    expect(patched[0].body).toMatchObject({
      agreementId: 'AG-A',
      transporterName: 'Subash Chand',
      vehicleNumber: 'HR55AB1234',
      cartageAmount: 250,
    });
    expect(screen.getByText('Step 2 of 2: create the challans')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox').map(b => (b as HTMLInputElement).checked)).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(screen.getByRole('button', { name: 'Create 3 challans' })).toBeEnabled();

    // The skipped one can be picked up again, and closing leaves it
    await user.click(screen.getByRole('button', { name: 'Fix 1 left' }));
    const again = await screen.findByRole('dialog', { name: 'Fix 1 of 1: Photo 3' });
    await user.click(within(again).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('fixing one of two photos with the same number settles both', async () => {
    const same = (key: string) => row(key, scan({ ready: false, conflicts: ['Same number.'] }));
    const { state } = serve([same('p1'), same('p2')], () => {
      state.job = scanJob([row('p1', scan()), row('p2', scan())]);
      return scan({ edited: true });
    });
    const { user } = render(state.job);

    await user.click(await screen.findByRole('button', { name: 'Fix 2 challans' }));
    const dialog = await screen.findByRole('dialog', { name: 'Fix 1 of 2: Photo 1' });
    await user.click(within(dialog).getByRole('button', { name: 'Save and next' }));
    expect(await screen.findByRole('button', { name: 'Create 2 challans' })).toBeEnabled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a save that still has a problem stays open and says why', async () => {
    const taken = 'Challan D-2026-27-0061 already exists.';
    const { state } = serve([row('p1', scan({ ready: false, conflicts: ['Check it.'] }))], () =>
      scan({ ready: false, edited: true, conflicts: [taken] })
    );
    const { user } = render(state.job);

    await user.click(await screen.findByRole('button', { name: 'Fix 1 challan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Fix 1 of 1: Photo 1' });
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(taken);
    expect(within(dialog).queryByText('Check it.')).not.toBeInTheDocument();
  });

  it('a ready row whose edit breaks it is no longer ticked', async () => {
    const { state } = serve([row('p1', scan())], () =>
      scan({ ready: false, edited: true, conflicts: ['Taken.'] })
    );
    const { user } = render(state.job);

    const box = await screen.findByRole('checkbox', { name: 'Create Photo 1' });
    expect(box).toBeChecked();
    await user.click(screen.getByText('Photo 1'));
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Photo 1' });
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Taken.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(box).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Fix 1 left' })).toBeInTheDocument();
  });

  it('a return can fix its damaged items; one site is picked with the party', async () => {
    const damagedItems = [{ itemName: 'Jak', itemId: null, quantity: 1, readAs: 'Jak' }];
    server.use(
      http.get(apiUrl('/businesses/biz-1/parties'), ({ request }) =>
        pagedOk([{ ...parties[0], agreements: parties[0].agreements.slice(0, 1) }], request)
      )
    );
    const { state, patched } = serve(
      [
        row(
          'p1',
          scan({
            ready: false,
            draft: draft({ type: 'return', partyId: null, agreementId: null, damagedItems }),
          })
        ),
      ],
      () => scan({ edited: true })
    );
    const { user } = render(state.job);

    await user.click(await screen.findByRole('button', { name: 'Fix 1 challan' }));
    const dialog = await screen.findByRole('dialog');
    const party = within(dialog).getByRole('combobox', { name: /Party/ });
    await waitFor(() => expect(within(party).getAllByRole('option')).toHaveLength(2));
    await user.selectOptions(party, 'p1');
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'Damaged item 1' }),
      'i2'
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    await waitFor(() => expect(patched).toHaveLength(1));
    expect(patched[0].body).toMatchObject({
      partyId: 'p1',
      agreementId: 'AG-A',
      damagedItems: [{ itemId: 'i2', quantity: 1 }],
      cartageAmount: null,
    });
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

    await user.click(await screen.findByRole('button', { name: 'Go to list' }));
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
    expect(within(list).getAllByText('Created')).toHaveLength(1);
    expect(within(list).getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      '/challans/c9'
    );
    // A created row has no Edit
    await user.click(within(list).getByText('D-2026-27-0009'));
    expect(await within(list).findByText(/Delivery/)).toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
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

    await user.click(await screen.findByRole('button', { name: 'Go to list' }));
    await user.click(screen.getByText('Photo 1'));
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Photo 1' });
    // Nothing picked for the line yet
    await user.click(within(dialog).getByRole('button', { name: 'Save challan' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Pick the site.');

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
          damagedItems: [],
          transporterName: null,
          vehicleNumber: null,
          cartageAmount: null,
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

    await user.click(await screen.findByText('Photo 1'));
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
