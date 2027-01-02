import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { baseApi } from '../../api/baseApi';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import { endFlight, waitingFlight } from '../../components/flight/flight';
import type {
  AddImportInput,
  Business,
  SaveSetupStockInput,
  Setup,
  SetupChallan,
  SetupChallans,
  SetupFile,
  SetupList,
  SetupSaid,
  SetupSayInput,
  SetupStockProgress,
} from '../../types';
import { keepTalk, readTalk, startState, type TalkState } from './talkState';
import { TalkPage } from './TalkPage';

const settings = { billingCycle: 'weekly', defaultTaxRate: 18, defaultPaymentDueDays: 30 };
const business = { _id: 'biz-1', name: 'Kumar Scaffolding', settings } as unknown as Business;
const groups = [
  {
    id: 'props',
    name: 'Props',
    description: '',
    itemCount: 2,
    items: ['Prop 2x2', 'Prop 3x3'].map(name => ({ name, code: name, category: '', unit: 'pcs' })),
  },
];
const file = (id: string, part: Partial<SetupFile> = {}): SetupFile => ({
  id,
  name: `${id}.xlsx`,
  size: 1000,
  status: 'waiting',
  found: {},
  ...part,
});
const list = (rows: SetupList['rows'], warnings: string[] = []): SetupList => ({
  rows,
  joined: 1,
  warnings,
});
const challan: SetupChallan = {
  key: 'c1',
  fileId: 'f1',
  fileName: 'challan.jpg',
  type: 'delivery',
  number: '415',
  date: '2026-11-02',
  partyName: 'Kashyap',
  partyGstin: null,
  siteAddress: 'Aliganj',
  items: [{ name: 'Prop 3x3', quantity: 18, unsure: true, couldBe: 78 }],
  damaged: [],
  transporterName: null,
  vehicleNumber: null,
  cartage: null,
  warnings: ['The total on the page is different'],
};
const found = (challans: SetupChallan[]): SetupChallans => ({
  challans,
  items: [{ written: 'Prop 3x3', id: 'i1', ask: [] }],
  parties: [{ written: 'Kashyap', ask: [{ id: 'p2', name: 'Kashyap Erectors' }] }],
  records: {
    items: [{ id: 'i1', name: 'Prop 3x3' }],
    parties: [
      { id: 'p1', name: 'Gupta Builders' },
      { id: 'p2', name: 'Kashyap Erectors' },
    ],
  },
});

/** What the server has and what it was sent */
type Fake = {
  businesses: Business[];
  setup: Setup;
  files: SetupFile[];
  /** What reading makes of the files */
  read: SetupFile[];
  lists: { items: SetupList; parties: SetupList };
  challans: SetupChallans;
  said: SetupSaid;
  stock: SetupStockProgress | null;
  zeroRent: boolean;
  created: Record<string, unknown>[];
  added: (AddImportInput & { kind: string })[];
  undone: string[];
  asked: SetupSayInput[];
  saved: SaveSetupStockInput[];
};

function open(part: Partial<Fake> = {}, route = '/setup', state?: Partial<TalkState>) {
  const fake: Fake = {
    businesses: [business],
    setup: { steps: [], hidden: false, talkOpen: true },
    files: [],
    read: [],
    lists: { items: list([]), parties: list([]) },
    challans: found([]),
    said: { reply: 'Done.', edits: [] },
    stock: null,
    zeroRent: true,
    created: [],
    added: [],
    undone: [],
    asked: [],
    saved: [],
    ...part,
  };
  if (state) keepTalk('biz-1', { ...startState(), ...state });
  const base = '/businesses/:id';
  server.use(
    http.get(apiUrl('/businesses'), () => ok(fake.businesses)),
    http.post(apiUrl('/businesses'), async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      fake.created.push(body);
      const made = { _id: 'biz-new', settings, ...body } as unknown as Business;
      fake.businesses = [...fake.businesses, made];
      return ok(made);
    }),
    http.patch(apiUrl(base), async ({ request }) => {
      fake.created.push((await request.json()) as Record<string, unknown>);
      return ok(business);
    }),
    http.get(apiUrl(`${base}/setup`), () => ok(fake.setup)),
    http.patch(apiUrl(`${base}/setup`), () => {
      fake.setup = { steps: [], hidden: false };
      return ok(fake.setup);
    }),
    http.get(apiUrl('/presets/starter'), () => ok(groups)),
    http.get(apiUrl(`${base}/setup/files`), () => ok(fake.files)),
    http.post(apiUrl(`${base}/setup/files`), () => {
      const one = file(`f${fake.files.length + 1}`);
      fake.files = [...fake.files, one];
      return ok(one);
    }),
    http.post(apiUrl(`${base}/setup/files/read`), () => {
      fake.files = fake.read;
      return ok(fake.files);
    }),
    http.delete(apiUrl(`${base}/setup/files/:fileId`), ({ params }) => {
      fake.files = fake.files.filter(f => f.id !== params.fileId);
      return ok(null);
    }),
    http.get(apiUrl(`${base}/setup/files/:fileId/page`), () =>
      HttpResponse.json({ success: false }, { status: 404 })
    ),
    http.get(apiUrl(`${base}/setup/lists/items`), () => ok(fake.lists.items)),
    http.get(apiUrl(`${base}/setup/lists/parties`), () => ok(fake.lists.parties)),
    http.post(apiUrl(`${base}/imports/:kind/check`), async ({ request }) => {
      const { rows } = (await request.json()) as AddImportInput;
      return ok({
        totals: { records: rows.length },
        rows: rows.map((r, row) => ({
          row,
          action: 'add',
          label: r.name ?? '',
          problems: Number.isNaN(Number(r.quantity ?? 0))
            ? [{ level: 'error', text: `"${r.quantity}" is not a number` }]
            : [],
        })),
      });
    }),
    http.post(apiUrl(`${base}/imports/:kind`), async ({ request, params }) => {
      const body = (await request.json()) as AddImportInput;
      fake.added.push({ ...body, kind: String(params.kind) });
      return ok({ importId: `imp${fake.added.length}`, added: body.rows.length, skipped: 0 });
    }),
    http.post(apiUrl(`${base}/imports/:kind/:importId/undo`), ({ params }) => {
      fake.undone.push(String(params.importId));
      return ok({ removed: 1, kept: [] });
    }),
    http.get(apiUrl(`${base}/setup/challans`), () => ok(fake.challans)),
    http.post(apiUrl(`${base}/setup/agreements/draft`), () =>
      ok({
        startDate: '2026-04-01',
        notes: ['The signed paper of Verma has no challan.'],
        agreements: [
          {
            key: 'a1',
            partyId: 'p2',
            partyName: 'Kashyap Erectors',
            site: { address: 'Aliganj' },
            fromPaper: false,
            lines: [
              {
                itemId: 'i1',
                name: 'Prop 3x3',
                ratePerDay: fake.zeroRent ? 0 : 2,
                source: fake.zeroRent ? 'none' : 'inventory',
              },
            ],
            challans: ['c1'],
          },
        ],
      })
    ),
    http.get(apiUrl(`${base}/setup/stock`), () => ok(fake.stock)),
    http.post(apiUrl(`${base}/setup/stock`), async ({ request }) => {
      fake.saved.push((await request.json()) as SaveSetupStockInput);
      fake.stock = {
        status: 'done',
        total: 2,
        done: 2,
        agreements: 1,
        challans: 1,
        problems: [],
      };
      return ok({ ...fake.stock, status: 'saving', done: 0 });
    }),
    http.post(apiUrl('/setup-talk/say'), async ({ request }) => {
      fake.asked.push((await request.json()) as SetupSayInput);
      return ok(fake.said);
    })
  );
  const utils = renderWithProviders(
    <>
      <Where />
      <Routes>
        <Route path="/setup" element={<TalkPage />} />
        <Route path="*" element={<p>Somewhere else</p>} />
      </Routes>
    </>,
    { preloadedState: signedIn(fake.businesses[0]?._id ?? ''), route }
  );
  const click = (name: string | RegExp) =>
    screen.findByRole('button', { name }).then(b => utils.user.click(b));
  const heading = (name: string | RegExp) => screen.findByRole('heading', { name, level: 1 });
  return { ...utils, fake, click, heading };
}

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}
const where = () => screen.getByTestId('where').textContent;

beforeEach(() => localStorage.clear());
afterEach(() => {
  endFlight();
  vi.restoreAllMocks();
});

describe('A new owner', () => {
  it('starts with hello, names the business and goes on to the papers', async () => {
    const { user, fake, click, heading } = open({ businesses: [] });
    await heading('Namaste');
    await click('Let us start');
    await click('Continue');
    expect(await screen.findByText('Type the name of your business')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Business name/), 'Patel Scaffold');
    await user.type(screen.getByLabelText(/GST number/), '27abcde1234f1z5');
    expect(screen.getByText('State: Maharashtra. PAN: ABCDE1234F.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Coming soon');
    await user.click(screen.getByRole('radio', { name: '5%' }));
    await user.dblClick(screen.getByRole('button', { name: 'Continue' }));
    await heading('Now give me all your papers');
    expect(fake.created).toMatchObject([
      {
        name: 'Patel Scaffold',
        gst: '27ABCDE1234F1Z5',
        stateCode: '27',
        settings: { defaultTaxRate: 5, defaultCgstRate: 2.5 },
      },
    ]);
  });

  it('can fill it in by saying it, and take that back', async () => {
    const said: SetupSaid = {
      reply: 'I filled it in.',
      edits: [
        { do: 'set', rows: [], field: 'name', value: 'Verma Rentals' },
        { do: 'set', rows: [], field: 'gstPercent', value: '12' },
      ],
    };
    const { user, fake, click } = open({ said }, '/setup?new=1');
    await user.type(await screen.findByLabelText('Tell me or ask me'), 'Verma Rentals, 12%{Enter}');
    expect(await screen.findByText('I filled it in.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Business name/)).toHaveValue('Verma Rentals');
    expect(screen.getByLabelText('GST rate')).toHaveValue('12');
    await click('Undo');
    expect(screen.getByLabelText(/Business name/)).toHaveValue('');
    expect(screen.getByText('Undone.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Business name/), 'Verma');
    await click('Continue');
    // Bills like the business that was open
    await waitFor(() => expect(where()).toBe('/setup'));
    expect(fake.created[0]).toMatchObject({
      settings: { billingCycle: 'weekly', defaultPaymentDueDays: 30, defaultTaxRate: 18 },
    });
  });

  it('a finished setup does not open again', async () => {
    open({ setup: { steps: [], hidden: false } });
    expect(await screen.findByText('Somewhere else')).toBeInTheDocument();
  });

  it('sends what was asked with a short answer to it', async () => {
    const { user, fake } = open({ said: { reply: 'Swivel or fixed clamp?', edits: [] } });
    const box = await screen.findByLabelText('Tell me or ask me');
    await user.type(box, 'clamps are 20 paise{Enter}');
    await screen.findByText('Swivel or fixed clamp?');
    await user.type(box, 'both{Enter}');
    await waitFor(() => expect(fake.asked).toHaveLength(2));
    expect(fake.asked[1].text).toBe(
      'clamps are 20 paise\n(You asked: Swivel or fixed clamp?)\nboth'
    );
  });
});

describe('Papers', () => {
  it('brings files in, refuses what is too large, and reads them into the lists', async () => {
    const { user, fake, heading } = open({
      read: [file('f1', { status: 'read', found: { items: 2 } })],
      lists: {
        items: list(
          [
            {
              row: { name: 'Prop 2x2', quantity: '78', rate: '2' },
              from: [],
              asks: [{ field: 'quantity', text: '78 or 18?', use: '18' }],
            },
            { row: { name: 'Clamp', quantity: '1500' }, from: [], asks: [] },
          ],
          ['stock.xlsx: the rows add up to less than its total.']
        ),
        parties: list([]),
      },
    });
    await heading('Now give me all your papers');
    const big = new File([new Uint8Array(11 * 1024 * 1024)], 'old.pdf', {
      type: 'application/pdf',
    });
    const input = await screen.findByLabelText('Choose files');
    await user.upload(input, [big, new File(['a,b'], 'stock.csv', { type: 'text/csv' })]);
    expect(await screen.findByText(/It is 11.0 MB. One file can be up to 10 MB/)).toBeVisible();
    await user.click(await screen.findByRole('button', { name: 'Read my 1 file' }));
    await heading('Reading your files');
    await waitFor(() => expect(fake.files[0].status).toBe('read'));
    await screen.findByRole(
      'heading',
      { name: 'I found 2 items. Is this right?' },
      { timeout: 4000 }
    );
    expect(screen.getByText(/rows add up to less/)).toBeInTheDocument();
    expect(screen.getByText('1 item without a rent', { exact: false })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Use 18' }));
    await user.click(screen.getByRole('button', { name: 'No rent 1' }));
    expect(screen.queryByLabelText('Pieces of Prop 2x2')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Pieces of Clamp')).toHaveValue('1,500');
    await user.type(screen.getByLabelText('Rent a day of Clamp'), '0.20');
    await user.click(screen.getByRole('button', { name: 'Inventory is right' }));
    await heading('Who do you rent to?');
    expect(fake.added).toMatchObject([
      {
        kind: 'items',
        ratePer: 'day',
        rows: [
          { name: 'Prop 2x2', quantity: '18', rate: '2' },
          { name: 'Clamp', quantity: '1500', rate: '0.20' },
        ],
      },
    ]);
  });

  it('a file that could not be read can be tried again or left', async () => {
    const failed = file('f1', { status: 'failed', error: 'The photo is too dark.' });
    const { fake, click } = open({ files: [file('f1')], read: [failed] }, '/setup', {
      step: 'reading',
    });
    expect(await screen.findByText('The photo is too dark.')).toBeInTheDocument();
    expect(screen.getByText('1 file could not be read.')).toBeInTheDocument();
    fake.read = [{ ...failed, error: 'Still too dark.' }];
    await click('Try again');
    expect(await screen.findByText('Still too dark.')).toBeInTheDocument();
    await click('Go on without them');
    expect(
      await screen.findByRole('heading', { name: 'Let us fill your inventory' })
    ).toBeVisible();
  });

  it('can take a file out again', async () => {
    const { click } = open({ files: [file('f1')] });
    await click('Remove f1.xlsx');
    expect(await screen.findByRole('button', { name: 'Choose files' })).toBeInTheDocument();
  });
});

describe('Without files', () => {
  it('goes through ready lists and typed parties to the end, and the assistant flies', async () => {
    const { user, fake, click, heading } = open();
    await click('I have no files');
    await heading('Let us fill your inventory');
    await click('Add these 2 items');
    await click('Done, show my 2 items');
    await heading('You have 2 items');
    await user.type(screen.getByLabelText('Pieces of Prop 2x2'), 'gaddi');
    await click('Inventory is right');
    expect(await screen.findByText('"gaddi" is not a number')).toBeInTheDocument();
    expect(fake.added).toEqual([]);
    await click('Leave it empty');
    await click('Inventory is right');

    await heading('Who do you rent to?');
    await click('Add a party');
    await user.type(screen.getByLabelText('Party of this row'), 'Gupta');
    await user.type(screen.getByLabelText('Site of Gupta'), 'Aliganj');
    await click('These are my parties');
    await heading('Any material out at sites now?');
    expect(fake.added[1]).toMatchObject({
      kind: 'parties',
      rows: [{ name: 'Gupta', site: 'Aliganj' }],
      balanceDate: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
    });

    // Back to the inventory: what was saved is taken back and saved anew
    await click('Change your inventory');
    await click('Remove Prop 3x3');
    await click('Inventory is right');
    await heading(/You rent to 1 party/);
    expect(fake.undone).toEqual(['imp1']);
    await click('These are my parties');
    await click('Nothing is out');
    await heading('Congratulations! Kumar Scaffolding is ready');
    const got = screen.getByRole('list', { name: 'What is in the app now' });
    expect(
      within(got)
        .getAllByRole('listitem')
        .map(l => l.textContent)
    ).toEqual(['1item', '1party']);
    await click('Take me to the app');
    expect(await screen.findByText('Somewhere else')).toBeInTheDocument();
    expect(waitingFlight()).not.toBeNull();
    expect(readTalk('biz-1').step).toBe('files');
  });

  it('can be finished later, at the same place', async () => {
    const { click } = open({}, '/setup', { step: 'parties' });
    await click('Finish later');
    expect(await screen.findByText('Somewhere else')).toBeInTheDocument();
    expect(readTalk('biz-1').step).toBe('parties');
  });
});

describe('Challans and agreements', () => {
  const at = (step: TalkState['step']) => ({ step });

  it('asks only what is not clear, sets a missing rent once and saves', async () => {
    const { user, fake, click, heading } = open(
      { challans: found([challan]) },
      '/setup',
      at('challans')
    );
    await heading('I read 1 challan. 1 needs you');
    await click('Kashyap Erectors');
    expect(await screen.findByText(/Prop 3x3 is hard to read. Is it 18 or 78/)).toBeVisible();
    await click('78');
    await heading('I read 1 challan');
    await click(/Delivery 415/);
    expect(screen.getByText('The total on the page is different')).toBeInTheDocument();
    await click('Challans are right');

    await heading('I made 1 agreement for you');
    expect(screen.getByText('Your files have no rent at all.')).toBeInTheDocument();
    expect(screen.getByText('The signed paper of Verma has no challan.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Rent a day for Prop 3x3'), '1.5');
    await click('Set rent');
    expect(await screen.findByText(/Every item has a rent/)).toBeInTheDocument();
    await click('Save agreements');
    await screen.findByRole('heading', { name: /Congratulations/ }, { timeout: 5000 });
    expect(fake.saved).toMatchObject([
      {
        challans: [{ partyId: 'p2', items: [{ itemId: 'i1', quantity: 78 }] }],
        agreements: [{ startDate: '2026-04-01', lines: [{ itemId: 'i1', ratePerDay: 1.5 }] }],
        rents: [{ itemId: 'i1', ratePerDay: 1.5 }],
      },
    ]);
  }, 15000);

  it('a challan can be left out and put back, and told who it is for', async () => {
    const said: SetupSaid = {
      reply: '415 is for Gupta Builders now.',
      edits: [{ do: 'set', rows: [0], field: 'party', value: 'Gupta Builders' }],
    };
    const { user, click, heading } = open(
      { challans: found([challan]), said },
      '/setup',
      at('challans')
    );
    await heading('I read 1 challan. 1 needs you');
    await user.type(screen.getByLabelText('Tell me or ask me'), '415 is Gupta{Enter}');
    const row = await screen.findByRole('button', { name: /Gupta Builders.*415/ });
    await user.click(row);
    await click('Leave this challan out');
    await heading('No challan is left');
    expect(screen.getByRole('button', { name: 'Continue without challans' })).toBeInTheDocument();
    await click('Put back');
    await heading('I read 1 challan. 1 needs you');
  });

  it('a name that is not known is added as a new party', async () => {
    const unknown = found([{ ...challan, partyName: 'Sharma', partyGstin: '09ABCDE1234F1Z5' }]);
    unknown.parties = [{ written: 'Sharma', ask: [] }];
    const { fake, click } = open({ challans: unknown }, '/setup', at('challans'));
    await click('Add as new party');
    await waitFor(() => expect(fake.added).toHaveLength(1));
    expect(fake.added[0]).toMatchObject({
      kind: 'parties',
      rows: [{ name: 'Sharma', gst: '09ABCDE1234F1Z5', site: 'Aliganj' }],
    });
  });

  it('says what could not be saved, also when it was started before', async () => {
    const stock: SetupStockProgress = {
      status: 'done',
      total: 3,
      done: 3,
      agreements: 1,
      challans: 1,
      problems: [{ key: 'c2', text: 'Challan 416 has no item.' }],
    };
    const refreshed = vi.spyOn(baseApi.util, 'invalidateTags');
    const { fake, click, heading } = open(
      { challans: found([challan]), stock },
      '/setup',
      at('agreements')
    );
    await heading('1 challan saved');
    expect(screen.getByText('Challan 416 has no item.')).toBeInTheDocument();
    // Lists loaded before the save are asked for again
    expect(refreshed).toHaveBeenCalledWith(expect.arrayContaining(['Challan', 'Agreement']));
    expect(screen.queryByRole('button', { name: /^Change/ })).not.toBeInTheDocument();
    await click('Continue');
    await heading(/Congratulations/);
    expect(fake.saved).toEqual([]);
  });

  it('a rent and a start day can be set for one agreement', async () => {
    const clear = { ...challan, partyName: 'Kashyap', items: [{ name: 'Prop 3x3', quantity: 5 }] };
    const { user, fake, click } = open({ challans: found([clear]), zeroRent: false }, '/setup', {
      ...at('agreements'),
      picks: { items: {}, parties: { Kashyap: 'p2' } },
    });
    await click(/Kashyap Erectors/);
    expect(screen.getByText('From your inventory')).toBeInTheDocument();
    const rent = screen.getByLabelText('Rent a day for Prop 3x3, Kashyap Erectors');
    await user.clear(rent);
    await user.type(rent, '3');
    expect(await screen.findByText(/Changed from/)).toBeInTheDocument();
    await click('Save agreements');
    await waitFor(() => expect(fake.saved).toHaveLength(1));
    expect(fake.saved[0]).toMatchObject({
      rents: [],
      agreements: [{ lines: [{ ratePerDay: 3 }] }],
    });
  });
});
