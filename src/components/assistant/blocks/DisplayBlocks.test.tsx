import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactElement } from 'react';
import type { AssistantActionRef, AssistantDisplayBlock } from '../../../types';
import { ConfirmBlock, DisplayBlocks, ValueText } from '.';

function renderInRouter(ui: ReactElement) {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={ui} />
        <Route path="/challans/:challanId" element={<p>Challan page</p>} />
        <Route path="/challans" element={<p>Challans list</p>} />
        <Route path="/bills/:billId" element={<p>Bill page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

const challanTable = (rows: number, total?: number): AssistantDisplayBlock => ({
  type: 'table',
  title: 'Challans',
  columns: [
    { key: 'number', label: 'Challan', kind: 'docNumber' },
    { key: 'party', label: 'Party', kind: 'text' },
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'items', label: 'Items', kind: 'qty', align: 'end' },
  ],
  rows: Array.from({ length: rows }, (_, i) => ({
    cells: { number: `CH-${i + 1}`, party: 'Mehta Builders', date: '2025-03-04', items: 1200 },
    link: { label: `Open CH-${i + 1}`, to: `/challans/c${i + 1}` },
  })),
  ...(total !== undefined && { total: { label: 'Total', value: { kind: 'qty', value: total } } }),
  moreLink: { label: 'View all', to: '/challans' },
});

const ledgerAction: AssistantActionRef = {
  kind: 'tool',
  label: 'Ledger',
  tool: 'get_party_ledger',
  input: { partyId: 'p1' },
};
const pdfAction: AssistantActionRef = {
  kind: 'download',
  label: 'Download PDF',
  entity: 'bill',
  id: 'b1',
  fileName: 'INV-1.pdf',
};

const billCard: AssistantDisplayBlock = {
  type: 'card',
  title: 'INV-0012',
  subtitle: 'Mehta Builders',
  status: { entity: 'bill', value: 'partially_paid' },
  fields: [
    { label: 'Total', value: { kind: 'money', value: 184200 } },
    { label: 'Paid', value: { kind: 'money', value: 99.5 } },
    { label: 'Notes', value: { kind: 'text', value: null } },
    { label: 'Due', value: { kind: 'date', value: '2025-03-04' } },
  ],
  link: { label: 'Open bill', to: '/bills/b1' },
  actions: [ledgerAction, pdfAction],
};

describe('ValueText', () => {
  it('money values use formatMoney and null shows Not added', () => {
    render(
      <>
        <ValueText value={{ kind: 'money', value: 184200 }} />
        <ValueText value={{ kind: 'money', value: ' 99.5 ' }} />
        <ValueText value={{ kind: 'money', value: null }} />
      </>
    );
    expect(screen.getByText('₹1,84,200')).toHaveClass('mono');
    expect(screen.getByText('₹99.50')).toBeInTheDocument();
    expect(screen.getByText('Not added')).toBeInTheDocument();
  });

  it('formats dates in the text font and keeps codes, doc numbers and quantities mono', () => {
    render(
      <>
        <ValueText value={{ kind: 'date', value: '2025-03-04' }} />
        <ValueText value={{ kind: 'qty', value: 120000 }} />
        <ValueText value={{ kind: 'code', value: 'SC-01' }} />
        <ValueText value={{ kind: 'docNumber', value: 'CH-7' }} />
        <ValueText value={{ kind: 'text', value: 'Mehta' }} />
      </>
    );
    expect(screen.getByText('4 Mar 2025')).not.toHaveClass('mono');
    expect(screen.getByText('1,20,000')).toHaveClass('mono');
    expect(screen.getByText('SC-01')).toHaveClass('mono');
    expect(screen.getByText('CH-7')).toHaveClass('docno', 'wrap');
    expect(screen.getByText('Mehta')).not.toHaveClass('mono');
  });

  it('shows Not added for an invalid date and the raw text for a non-numeric amount', () => {
    render(
      <>
        <ValueText value={{ kind: 'date', value: 'not a date' }} />
        <ValueText value={{ kind: 'money', value: 'n/a' }} />
      </>
    );
    expect(screen.getByText('Not added')).toBeInTheDocument();
    expect(screen.getByText('n/a')).toBeInTheDocument();
  });
});

describe('empty values', () => {
  const EMPTY = [null, '', '   '] as const;

  it.each(EMPTY)('ValueText shows Not added for %j in every kind', raw => {
    const kinds = ['money', 'qty', 'date', 'text', 'code', 'docNumber'] as const;
    render(
      <>
        {kinds.map(kind => (
          <ValueText key={kind} value={{ kind, value: raw }} />
        ))}
      </>
    );
    expect(screen.getAllByText('Not added')).toHaveLength(kinds.length);
  });

  it.each(EMPTY)('a linked empty first cell (%j) shows the link label', raw => {
    renderInRouter(
      <DisplayBlocks
        blocks={[
          {
            type: 'table',
            columns: [{ key: 'number', label: 'Challan', kind: 'docNumber' }],
            rows: [{ cells: { number: raw }, link: { label: 'Open challan', to: '/challans/c9' } }],
          },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByRole('link', { name: 'Open challan' })).toHaveAttribute(
      'href',
      '/challans/c9'
    );
  });
});

describe('DisplayBlocks', () => {
  it('table row link navigates to /challans/<id>', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    renderInRouter(
      <DisplayBlocks
        blocks={[challanTable(2)]}
        onAction={vi.fn()}
        disabled={false}
        onNavigate={onNavigate}
      />
    );
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Items' })).toBeInTheDocument();
    expect(within(table).getAllByText('1,200')[0]).toHaveClass('mono');
    const docLink = screen.getByRole('link', { name: 'CH-2' });
    expect(docLink).toHaveClass('docno');
    await user.click(docLink);
    expect(screen.getByText('Challan page')).toBeInTheDocument();
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('shows "Showing 10 of 42" and View all link', async () => {
    const user = userEvent.setup();
    renderInRouter(
      <DisplayBlocks blocks={[challanTable(10, 42)]} onAction={vi.fn()} disabled={false} />
    );
    expect(screen.getByText(/Showing/)).toHaveTextContent('Showing 10 of 42');
    await user.click(screen.getByRole('link', { name: 'View all' }));
    expect(screen.getByText('Challans list')).toBeInTheDocument();
  });

  it('right-aligns money and qty columns without an explicit align', () => {
    renderInRouter(
      <DisplayBlocks
        blocks={[
          {
            type: 'table',
            columns: [
              { key: 'name', label: 'Name', kind: 'text' },
              { key: 'amt', label: 'Amount', kind: 'money' },
              { key: 'qty', label: 'Qty', kind: 'qty' },
            ],
            rows: [
              { cells: { name: 'A', amt: 100, qty: 2 } },
              { cells: { name: 'B', amt: 200, qty: 3 } },
            ],
          },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveClass('right');
    expect(screen.getByRole('columnheader', { name: 'Amount' })).toHaveClass('right');
    expect(screen.getByRole('columnheader', { name: 'Qty' })).toHaveClass('right');
    expect(screen.getByText('₹200').closest('td')).toHaveClass('right');
    expect(screen.getByRole('table').className).toMatch(/dense/);
  });

  it('hides the count when every row is shown', () => {
    renderInRouter(
      <DisplayBlocks blocks={[challanTable(3, 3)]} onAction={vi.fn()} disabled={false} />
    );
    expect(screen.queryByText(/Showing/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all' })).toBeInTheDocument();
  });

  it('renders an empty table and a row action column', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const block: AssistantDisplayBlock = {
      type: 'table',
      columns: [{ key: 'name', label: 'Name', kind: 'text' }],
      rows: [
        {
          cells: { name: null },
          link: { label: 'Open party', to: '/challans/x' },
          actions: [ledgerAction],
        },
      ],
    };
    const { unmount } = renderInRouter(
      <DisplayBlocks blocks={[block]} onAction={onAction} disabled={false} />
    );
    expect(screen.getByRole('table', { name: 'Results' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open party' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ledger' }));
    expect(onAction).toHaveBeenCalledWith(ledgerAction);
    unmount();

    renderInRouter(
      <DisplayBlocks
        blocks={[{ type: 'table', columns: [{ key: 'a', label: 'A', kind: 'text' }], rows: [] }]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByText('Nothing found')).toBeInTheDocument();
  });

  it('tool action button calls onAction and is disabled while busy', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const { unmount } = renderInRouter(
      <DisplayBlocks blocks={[billCard]} onAction={onAction} disabled={false} />
    );
    await user.click(screen.getByRole('button', { name: 'Ledger' }));
    expect(onAction).toHaveBeenCalledWith(ledgerAction);
    unmount();

    renderInRouter(<DisplayBlocks blocks={[billCard]} onAction={onAction} disabled />);
    expect(screen.getByRole('button', { name: 'Ledger' })).toBeDisabled();
  });

  it('download button stays enabled while busy', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    renderInRouter(<DisplayBlocks blocks={[billCard]} onAction={onAction} disabled />);
    const download = screen.getByRole('button', { name: 'Download PDF' });
    expect(download).toBeEnabled();
    await user.click(download);
    expect(onAction).toHaveBeenCalledWith(pdfAction);
  });

  it('renders a card with status, fields and an open link', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    renderInRouter(
      <DisplayBlocks
        blocks={[billCard]}
        onAction={vi.fn()}
        disabled={false}
        onNavigate={onNavigate}
      />
    );
    expect(screen.getByRole('heading', { name: 'INV-0012' })).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders')).toBeInTheDocument();
    expect(screen.getByText('Partially paid')).toBeInTheDocument();
    expect(screen.getByText('₹1,84,200')).toBeInTheDocument();
    expect(screen.getByText('Not added')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Open bill' }));
    expect(screen.getByText('Bill page')).toBeInTheDocument();
    expect(onNavigate).toHaveBeenCalled();
  });

  it('a report card links the report page with its filters', () => {
    renderInRouter(
      <DisplayBlocks
        blocks={[
          {
            type: 'card',
            title: 'Stock summary',
            subtitle: 'Category Props',
            fields: [],
            link: { label: 'Open report', to: '/reports/stock-summary?category=Props&run=1' },
          },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByRole('link', { name: 'Open report' })).toHaveAttribute(
      'href',
      '/reports/stock-summary?category=Props&run=1'
    );
  });

  it('renders a card without actions or link', () => {
    renderInRouter(
      <DisplayBlocks
        blocks={[{ type: 'card', title: 'Challan from photo', fields: [] }]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByRole('heading', { name: 'Challan from photo' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders stats and a guide that opens in a new tab, and skips confirm blocks', () => {
    renderInRouter(
      <DisplayBlocks
        blocks={[
          {
            type: 'stats',
            items: [
              { label: 'Opening', value: { kind: 'money', value: 5000 } },
              { label: 'Closing', value: { kind: 'money', value: -2500 } },
            ],
          },
          {
            type: 'guide',
            title: 'Record a payment',
            description: 'Step by step',
            url: 'https://billpromax.com/docs/payments',
          },
          { type: 'confirm', title: 'Create party', fields: [], toolCallIds: ['t1'] },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByText('Opening')).toBeInTheDocument();
    expect(screen.getByText('₹5,000')).toBeInTheDocument();
    expect(screen.getByText('-₹2,500')).toBeInTheDocument();
    const guide = screen.getByRole('link', { name: 'Open guide' });
    expect(guide).toHaveAttribute('href', 'https://billpromax.com/docs/payments');
    expect(guide).toHaveAttribute('target', '_blank');
    expect(guide).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Step by step')).toBeInTheDocument();
    expect(screen.queryByText('Create party')).not.toBeInTheDocument();
  });
});

describe('block link policy', () => {
  it('card link outside the app renders as plain text', () => {
    renderInRouter(
      <DisplayBlocks
        blocks={[
          {
            type: 'card',
            title: 'X',
            fields: [],
            link: { label: 'Open X', to: 'https://evil.com' },
          },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Open X')).toBeInTheDocument();
  });

  it('table row links and moreLink outside the app render as plain text', () => {
    renderInRouter(
      <DisplayBlocks
        blocks={[
          {
            type: 'table',
            columns: [
              { key: 'number', label: 'Challan', kind: 'docNumber' },
              { key: 'party', label: 'Party', kind: 'text' },
            ],
            rows: [
              { cells: { number: 'CH-1', party: 'A' }, link: { label: 'Open', to: '//evil.com' } },
            ],
            moreLink: { label: 'View all', to: 'https://evil.com/all' },
          },
          {
            type: 'table',
            columns: [{ key: 'party', label: 'Party', kind: 'text' }],
            rows: [{ cells: { party: 'Acme' }, link: { label: 'Open', to: 'javascript:x' } }],
          },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('CH-1')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('View all')).toBeInTheDocument();
  });

  it('guide url outside billpromax.com/docs renders as plain text', () => {
    renderInRouter(
      <DisplayBlocks
        blocks={[
          { type: 'guide', title: 'Phish', description: 'x', url: 'https://evil.com/docs/' },
        ]}
        onAction={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Open guide')).toBeInTheDocument();
  });
});

describe('ConfirmBlock', () => {
  const block: Extract<AssistantDisplayBlock, { type: 'confirm' }> = {
    type: 'confirm',
    title: 'Record payment',
    fields: [
      { label: 'Party', value: { kind: 'text', value: 'Mehta Builders' } },
      { label: 'Amount', value: { kind: 'money', value: 25000 } },
    ],
    toolCallIds: ['t1'],
  };

  it('a resolved confirm block shows only its title and outcome', () => {
    render(
      <ConfirmBlock
        block={block}
        outcome="cancelled"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
      />
    );

    expect(screen.getByText('Record payment')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByText('Mehta Builders')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('a failed confirm shows a Failed chip', () => {
    render(
      <ConfirmBlock
        block={block}
        outcome="failed"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        disabled={false}
      />
    );
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.queryByText('Confirmed')).not.toBeInTheDocument();
  });

  it('confirm block renders fields and fires confirm/cancel', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmBlock block={block} onConfirm={onConfirm} onCancel={onCancel} disabled={false} />
    );
    expect(screen.getByRole('heading', { name: 'Record payment' })).toBeInTheDocument();
    expect(screen.getByText('Party')).toBeInTheDocument();
    expect(screen.getByText('Mehta Builders')).toBeInTheDocument();
    expect(screen.getByText('₹25,000')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('disables both buttons while busy', () => {
    render(
      <ConfirmBlock
        block={{ ...block, fields: [] }}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        disabled
      />
    );
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
