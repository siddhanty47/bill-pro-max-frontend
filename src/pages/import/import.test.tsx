import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { renderWithProviders, signedIn } from '../../test/render';
import type {
  AddImportInput,
  ImportCheck,
  ImportRow,
  ImportSummary,
  ImportTable,
} from '../../types';
import { ImportPage } from './ImportPage';
import { columnLabel, toRows } from './importText';

const table: ImportTable = {
  fileName: 'customers.xlsx',
  sheet: 'List',
  sheets: ['List', 'Old'],
  columns: [
    { header: 'Party', samples: ['Ravi'] },
    { header: 'Mobile', samples: ['98765'] },
    { header: 'Due', samples: ['1200'] },
  ],
  rows: [
    ['Ravi', '98765', '1200'],
    ['Mohan', '', 'paid'],
    ['Total', '', '1200'],
  ],
  match: { name: 0, phone: 1, balance: 2 },
  ratePer: 'day',
  readByAi: false,
};
/** As the server does: an amount that is no number is an error */
const answer = (rows: ImportRow[]): ImportCheck => {
  const wrong = (r: ImportRow) => !!r.balance && Number.isNaN(Number(r.balance));
  const list = rows.map((r, row) => ({
    row,
    label: r.name ?? '',
    action: r.name === 'Total' || wrong(r) ? ('skip' as const) : ('add' as const),
    problems: wrong(r)
      ? [
          {
            level: 'error' as const,
            field: 'balance' as const,
            text: `"${r.balance}" is not an amount`,
          },
        ]
      : [],
  }));
  const added = list.filter(r => r.action === 'add');
  return {
    rows: list,
    totals: { records: added.length, sites: added.length, owed: 1200, advance: 0 },
  };
};

function Where() {
  const { pathname, search } = useLocation();
  return <div data-testid="where">{pathname + search}</div>;
}

function open(route = '/import/parties', earlier: ImportSummary[] = []) {
  const added: AddImportInput[] = [];
  const append = vi.spyOn(FormData.prototype, 'append');
  const base = '/businesses/biz-1/imports/:kind';
  server.use(
    http.get(apiUrl(base), () => ok(earlier)),
    // The body is not read: a jsdom FormData hangs in MSW. The sheet is seen as it is appended
    http.post(apiUrl(`${base}/read`), () => {
      const sheet = append.mock.calls
        .filter(c => c[0] === 'sheet')
        .at(-1)?.[1] as unknown as string;
      return ok(sheet ? { ...table, sheet, rows: table.rows.slice(0, 1) } : table);
    }),
    http.post(apiUrl(`${base}/check`), async ({ request }) =>
      ok(answer(((await request.json()) as { rows: ImportRow[] }).rows))
    ),
    http.post(apiUrl(base), async ({ request }) => {
      added.push((await request.json()) as AddImportInput);
      return ok({ importId: 'i1', added: 1, skipped: 2 });
    }),
    http.post(apiUrl(`${base}/i1/undo`), () =>
      ok({ removed: 0, kept: [{ id: 'p1', name: 'Ravi' }] })
    )
  );
  const utils = renderWithProviders(
    <>
      <Where />
      <Routes>
        <Route path="/import/parties" element={<ImportPage kind="parties" />} />
        <Route path="/import/items" element={<ImportPage kind="items" />} />
        <Route path="*" element={null} />
      </Routes>
    </>,
    { preloadedState: signedIn(), route }
  );
  const choose = (name = 'customers.xlsx') =>
    utils.user.upload(screen.getByLabelText('File'), new File(['x'], name));
  return { ...utils, added, append, choose };
}

afterEach(() => vi.restoreAllMocks());

describe('ImportPage', () => {
  it('goes from a file to added parties, and takes them back', async () => {
    const { user, added, choose } = open();
    await choose();
    expect(await screen.findByLabelText(/Party name/)).toHaveDisplayValue('A: Party (Ravi)');
    await user.click(screen.getByRole('button', { name: 'Check the rows' }));

    // The problem comes first, and can be corrected in place
    expect(await screen.findByText('"paid" is not an amount')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add 1 party' })).toBeEnabled();
    const cell = screen.getByRole('textbox', { name: 'Balance they owe, row 2' });
    await user.clear(cell);
    await user.type(cell, '300{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Add 2 parties' }));

    expect(await screen.findByText('1 party added')).toBeInTheDocument();
    expect(added[0]).toMatchObject({
      fileName: 'customers.xlsx',
      rows: [
        { name: 'Ravi', phone: '98765', balance: '1200' },
        { name: 'Mohan', balance: '300' },
        { name: 'Total', balance: '1200' },
      ],
    });
    expect(added[0].balanceDate).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(screen.getByRole('link', { name: 'Open parties' })).toHaveAttribute('href', '/parties');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await user.click(await screen.findByRole('button', { name: 'Take back' }));
    expect(await screen.findByRole('link', { name: 'Ravi' })).toHaveAttribute(
      'href',
      '/parties/p1'
    );
  });

  it('a retry after a lost answer sends the same request id', async () => {
    const { user, added, choose } = open();
    await choose();
    await user.click(await screen.findByRole('button', { name: 'Check the rows' }));
    const ids: string[] = [];
    server.use(
      http.post(
        apiUrl('/businesses/biz-1/imports/parties'),
        async ({ request }) => {
          ids.push(((await request.json()) as AddImportInput).requestId);
          return HttpResponse.json({ success: false, message: 'Lost' }, { status: 500 });
        },
        { once: true }
      )
    );
    await user.click(await screen.findByRole('button', { name: 'Add 1 party' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add 1 party' }));
    await waitFor(() => expect(added).toHaveLength(1));
    expect(added[0].requestId).toBe(ids[0]);
  });

  it('a column is used once, the name is needed, and another sheet can be read', async () => {
    const { user, append, choose } = open();
    await choose();
    await user.selectOptions(await screen.findByLabelText(/^Phone/), '0');
    expect(screen.getByLabelText(/Party name/)).toHaveDisplayValue('Not in the file');
    expect(screen.getByRole('button', { name: 'Check the rows' })).toBeDisabled();
    await user.selectOptions(screen.getByLabelText('Sheet'), 'Old');
    expect(await screen.findByText('1 row')).toBeInTheDocument();
    expect(append).toHaveBeenCalledWith('sheet', 'Old');
    await user.click(screen.getByRole('button', { name: 'Another file' }));
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();
  });

  it('a page read by AI says so; a row can be edited or left out', async () => {
    const { user, added } = open();
    server.use(
      http.post(apiUrl('/businesses/biz-1/imports/parties/read'), () =>
        ok({ ...table, readByAi: true })
      )
    );
    await user.upload(
      screen.getByLabelText('File'),
      new File(['x'], 'page.jpg', { type: 'image/jpeg' })
    );
    await user.click(await screen.findByRole('button', { name: 'Check the rows' }));
    expect(await screen.findByText('Read by AI')).toBeInTheDocument();

    // The values are shown under the headings of the file
    expect(screen.getByText('Due paid')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Mohan' }));
    await user.click(screen.getByRole('button', { name: 'Leave out' }));
    expect(await screen.findByText('Mobile 98765 · Due 1200')).toBeInTheDocument();
    expect(screen.queryByText('Mohan')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit Ravi' }));
    const phone = screen.getByLabelText('Phone');
    await user.clear(phone);
    await user.type(phone, '91234');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Mobile 91234 · Due 1200')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add 1 party' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Add 1 party' }));
    await waitFor(() => expect(added).toHaveLength(1));
    expect(added[0].rows).toEqual([
      { name: 'Ravi', phone: '91234', balance: '1200' },
      { name: 'Total', balance: '1200' },
    ]);
  });

  it('leaving out the only row goes back to the columns', async () => {
    const { user, choose } = open();
    server.use(
      http.post(apiUrl('/businesses/biz-1/imports/parties/read'), () =>
        ok({ ...table, rows: table.rows.slice(0, 1) })
      )
    );
    await choose();
    await user.click(await screen.findByRole('button', { name: 'Check the rows' }));
    await user.click(await screen.findByRole('button', { name: 'Edit Ravi' }));
    await user.click(screen.getByRole('button', { name: 'Leave out' }));
    expect(screen.getByRole('button', { name: 'Check the rows' })).toBeInTheDocument();
  });

  it('says why a file cannot be read', async () => {
    const { choose } = open();
    server.use(
      http.post(apiUrl('/businesses/biz-1/imports/parties/read'), () =>
        HttpResponse.json({ success: false, message: 'This file is empty.' }, { status: 400 })
      )
    );
    await choose();
    expect(await screen.findByRole('alert')).toHaveTextContent('This file is empty.');
  });

  it('asks if the rate of items is for a day or a month', async () => {
    const { user, added, choose } = open('/import/items?from=setup');
    server.use(
      http.post(apiUrl('/businesses/biz-1/imports/items/read'), () =>
        ok({ ...table, sheets: [], match: { name: 0, rate: 1 }, ratePer: 'month' })
      )
    );
    await choose();
    expect(await screen.findByRole('radio', { name: 'One month' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'One day' }));
    await user.click(screen.getByRole('button', { name: 'Check the rows' }));
    await user.click(await screen.findByRole('button', { name: /^Add 2 items/ }));
    expect(await screen.findByRole('link', { name: 'Continue' })).toHaveAttribute(
      'href',
      '/setup/parties'
    );
    expect(added[0]).toMatchObject({ ratePer: 'day' });
    expect(added[0]).not.toHaveProperty('balanceDate');
  });

  it('lists earlier imports, with Undo for those still there', async () => {
    const one = { importId: 'i1', fileName: 'a.csv', added: 3, skipped: 0, createdAt: '2026-12-01T00:00:00Z', undone: false }; // prettier-ignore
    open('/import/parties', [one, { ...one, importId: 'i2', fileName: 'b.csv', undone: true }]);
    const row = (await screen.findByText('a.csv')).closest('li')!;
    expect(within(row).getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    const gone = screen.getByText('b.csv').closest('li')!;
    expect(within(gone).getByText('Taken back')).toBeInTheDocument();
  });
});

describe('import text', () => {
  it('names columns past Z and without a heading', () => {
    const columns = Array.from({ length: 28 }, () => ({ header: '', samples: [] as string[] }));
    expect(columnLabel({ ...table, columns }, 27)).toBe('AB: No heading');
  });
  it('leaves empty cells out of the rows', () => {
    expect(toRows(table, { name: 0, phone: 1 })[1]).toEqual({ name: 'Mohan' });
  });
});
