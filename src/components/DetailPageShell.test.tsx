import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { renderWithProviders } from '../test/render';
import { DetailField, DetailPageShell, DetailSection } from './DetailPageShell';

const renderInRouter = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

const TABS = [
  { id: 'about', label: 'About' },
  { id: 'bills', label: 'Bills', count: 12 },
];

describe('DetailPageShell', () => {
  it('renders the back link, title and actions with no context line above the title', () => {
    renderInRouter(
      <DetailPageShell
        title="Mehta Builders"
        backTo="/parties"
        backLabel="Parties"
        headerActions={<button type="button">New bill</button>}
      >
        body
      </DetailPageShell>
    );

    const back = screen.getByRole('link', { name: 'Back to Parties' });
    expect(back).toHaveAttribute('href', '/parties');
    expect(back).toHaveTextContent('Parties');
    expect(screen.getByRole('banner')).not.toHaveTextContent(/·/);
    expect(screen.getByRole('heading', { level: 1, name: 'Mehta Builders' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New bill' })).toBeInTheDocument();
  });

  it('shows the status once as a status chip', () => {
    renderInRouter(
      <DetailPageShell title="Mehta Builders" status="Active" backTo="/parties" backLabel="Parties">
        body
      </DetailPageShell>
    );
    expect(screen.getAllByText('Active')).toHaveLength(1);
  });

  it('renders a spinner while loading and an error with retry', async () => {
    const onRetry = vi.fn();
    const { rerender } = renderInRouter(
      <DetailPageShell title="X" backTo="/x" backLabel="Items" isLoading>
        body
      </DetailPageShell>
    );
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('body')).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <DetailPageShell
          title="X"
          backTo="/x"
          backLabel="Items"
          error={{ status: 500, data: { error: { message: 'Server down' } } }}
          onRetry={onRetry}
        >
          body
        </DetailPageShell>
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: /try again|retry/i }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('renders tabs with counts wired to a panel that wraps the children', async () => {
    const onTabChange = vi.fn();
    renderInRouter(
      <DetailPageShell
        title="Mehta Builders"
        backTo="/parties"
        backLabel="Parties"
        tabs={TABS}
        activeTab="about"
        onTabChange={onTabChange}
        idPrefix="party"
      >
        About content
      </DetailPageShell>
    );

    const about = screen.getByRole('tab', { name: 'About' });
    expect(about).toHaveAttribute('aria-selected', 'true');
    expect(about).toHaveAttribute('aria-controls', 'party-panel-about');
    const bills = screen.getByRole('tab', { name: /Bills/ });
    expect(within(bills).getByText('12')).toBeInTheDocument();

    const panel = screen.getByRole('tabpanel', { name: 'About' });
    expect(panel).toHaveAttribute('id', 'party-panel-about');
    expect(panel).toHaveTextContent('About content');

    await userEvent.click(bills);
    expect(onTabChange).toHaveBeenCalledWith('bills');
  });

  it('runs uncontrolled tabs without activeTab, starting on the first', async () => {
    const onTabChange = vi.fn();
    renderInRouter(
      <DetailPageShell
        title="T"
        backTo="/t"
        backLabel="Things"
        tabs={TABS}
        onTabChange={onTabChange}
      >
        content
      </DetailPageShell>
    );
    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'About' })).toHaveAttribute(
      'id',
      'detail-panel-about'
    );

    await userEvent.click(screen.getByRole('tab', { name: /Bills/ }));
    expect(screen.getByRole('tab', { name: /Bills/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'detail-panel-bills');
    expect(onTabChange).toHaveBeenCalledWith('bills');
  });

  it('shows a custom loading label', () => {
    renderInRouter(
      <DetailPageShell
        title="X"
        backTo="/x"
        backLabel="Items"
        isLoading
        loadingLabel="Loading item"
      >
        body
      </DetailPageShell>
    );
    expect(screen.getByRole('status')).toHaveTextContent('Loading item');
  });

  it('places the sidebar in a complementary region after the main column', () => {
    renderInRouter(
      <DetailPageShell
        title="T"
        backTo="/t"
        backLabel="Things"
        sidebar={<DetailSection title="Details">side</DetailSection>}
      >
        <p>main</p>
      </DetailPageShell>
    );
    const aside = screen.getByRole('complementary');
    expect(aside).toHaveTextContent('side');
    expect(aside).not.toHaveTextContent('main');
    const main = screen.getByText('main');
    expect(main.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('DetailSection', () => {
  it('renders a card with title, count and actions', () => {
    render(
      <DetailSection title="Sites" count={3} actions={<button type="button">Add site</button>}>
        rows
      </DetailSection>
    );
    const heading = screen.getByRole('heading', { name: /Sites/ });
    expect(heading).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: 'Add site' })).toBeInTheDocument();
    expect(screen.getByText('rows')).toBeInTheDocument();
  });
});

describe('DetailField', () => {
  it('renders a label/value row in a description list', () => {
    render(<DetailField label="Phone" value="98200 41275" mono />);
    const term = screen.getByRole('term');
    expect(term).toHaveTextContent('Phone');
    const value = screen.getByRole('definition');
    expect(value).toHaveTextContent('98200 41275');
    expect(value).toHaveClass('mono');
  });

  it('shows "Not added" for empty values', () => {
    render(
      <>
        <DetailField label="Email" value="" />
        <DetailField label="GST" value={undefined} />
        <DetailField label="Notes" value={null} emptyText="No notes" />
      </>
    );
    expect(screen.getAllByText('Not added')).toHaveLength(2);
    expect(screen.getByText('No notes')).toBeInTheDocument();
  });

  it('keeps the empty placeholder in the text font on a mono field', async () => {
    render(<DetailField label="GST" value={undefined} mono />);
    expect(screen.getByText('Not added')).toHaveClass('notAdded');
  });

  it('shows a hint under the value', () => {
    render(<DetailField label="Deadline" value="30 Nov" hint="Default 30 Nov." />);
    expect(screen.getByRole('definition')).toHaveTextContent('30 NovDefault 30 Nov.');
    expect(screen.getByText('Default 30 Nov.')).toHaveClass('hint');
  });

  it('renders a bare value without a label row', () => {
    render(<DetailField label="" value="Pays by cheque" />);
    expect(screen.queryByRole('term')).not.toBeInTheDocument();
    expect(screen.getByText('Pays by cheque')).toBeInTheDocument();
  });

  it('saves an inline edit through the editable config', async () => {
    const onSave = vi.fn(async () => {});
    const user = userEvent.setup();
    render(
      <DetailField
        label="Name"
        value="Mehta Builders"
        editable={{ rawValue: 'Mehta Builders', inputType: 'text', onSave }}
      />
    );

    expect(screen.getByRole('term')).toHaveTextContent('Name');
    await user.click(screen.getByRole('button', { name: /Mehta Builders/ }));
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(input);
    await user.type(input, 'Mehta & Sons{Enter}');

    expect(onSave).toHaveBeenCalledWith('Mehta & Sons');
  });

  it('shows "Not added" for an empty editable value', () => {
    render(
      <DetailField
        label="Email"
        value={undefined}
        editable={{ rawValue: '', inputType: 'text', onSave: vi.fn(async () => {}) }}
      />
    );
    expect(screen.getByRole('button', { name: /Not added/ })).toBeInTheDocument();
  });

  it('renders a section of labelled fields as one <dl> of row groups', () => {
    const { container } = render(
      <DetailSection title="Contact">
        <DetailField label="Name" value="Mehta" />
        <>
          <DetailField label="Phone" value="98200" mono />
          {false}
        </>
        <DetailField label="Email" value="" />
      </DetailSection>
    );
    const lists = container.querySelectorAll('dl');
    expect(lists).toHaveLength(1);
    const rows = Array.from(lists[0].children);
    expect(rows).toHaveLength(3);
    rows.forEach(row => {
      expect(row.tagName).toBe('DIV');
      expect(row.querySelector('dt')).not.toBeNull();
      expect(row.querySelector('dd')).not.toBeNull();
    });
    expect(screen.getAllByRole('term')).toHaveLength(3);
  });

  it('keeps each field its own <dl> when the section mixes other content', () => {
    const { container } = render(
      <DetailSection title="Notes">
        <DetailField label="Name" value="Mehta" />
        <p>Free text</p>
      </DetailSection>
    );
    const lists = container.querySelectorAll('dl');
    expect(lists).toHaveLength(1);
    expect(lists[0].parentElement?.tagName).toBe('DIV');
    expect(screen.getByText('Free text').closest('dl')).toBeNull();
  });
});

describe('DetailField list context nesting', () => {
  it('gives a DetailField nested in a row value its own <dl>', () => {
    renderInRouter(
      <DetailSection title="Outer">
        <DetailField label="Address" value={<DetailField label="City" value="Pune" />} />
      </DetailSection>
    );
    const outerRow = screen.getByText('Address').closest('div');
    expect(outerRow?.parentElement?.tagName).toBe('DL');
    // The inner field is not a row of the outer list: it is a <dl> of its own.
    expect(screen.getByText('City').parentElement?.tagName).toBe('DL');
  });

  it('resets the context inside non-list and unpadded sections nested in a list', () => {
    renderInRouter(
      <DetailSection title="Outer">
        <DetailField
          label="Nested"
          value={
            <>
              <DetailSection title="Mixed">
                <p>text</p>
                <DetailField label="A" value="1" />
              </DetailSection>
              <DetailSection title="Bare" padded={false}>
                <DetailField label="B" value="2" />
              </DetailSection>
            </>
          }
        />
      </DetailSection>
    );
    expect(screen.getByText('A').parentElement?.tagName).toBe('DL');
    expect(screen.getByText('B').parentElement?.tagName).toBe('DL');
  });
});

describe('DetailPageShell record pager', () => {
  const nav = { recordNav: { paths: ['/x/1', '/x/2'], index: 0 } };

  it('keeps the back link and pager beside the spinner while loading', () => {
    renderWithProviders(
      <DetailPageShell title="T" backTo="/x" backLabel="X" recordNoun="thing" isLoading>
        body
      </DetailPageShell>,
      { route: '/x/1', routeState: nav }
    );
    expect(screen.getByRole('link', { name: 'Back to X' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Browse things' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next thing' })).toBeEnabled();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('keeps the back link and pager beside an error', () => {
    renderWithProviders(
      <DetailPageShell
        title="T"
        backTo="/x"
        backLabel="X"
        recordNoun="thing"
        error={new Error('x')}
      >
        body
      </DetailPageShell>,
      { route: '/x/1', routeState: nav }
    );
    expect(screen.getByRole('link', { name: 'Back to X' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next thing' })).toBeEnabled();
  });

  it('shows the back link and no pager without recordNoun while loading or on error', () => {
    const { unmount } = renderWithProviders(
      <DetailPageShell title="T" backTo="/x" backLabel="X" isLoading>
        body
      </DetailPageShell>
    );
    expect(screen.getByRole('link', { name: 'Back to X' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Browse/ })).not.toBeInTheDocument();
    unmount();
    renderWithProviders(
      <DetailPageShell title="T" backTo="/x" backLabel="X" error={new Error('x')}>
        body
      </DetailPageShell>
    );
    expect(screen.getByRole('link', { name: 'Back to X' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Browse/ })).not.toBeInTheDocument();
  });

  it('renders no pager without recordNoun', () => {
    renderWithProviders(
      <DetailPageShell title="T" backTo="/x" backLabel="X">
        body
      </DetailPageShell>
    );
    expect(screen.queryByRole('navigation', { name: /Browse/ })).not.toBeInTheDocument();
  });
});

describe('DetailPageShell action model', () => {
  function setPhone(phone: boolean) {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: phone, addEventListener: () => {}, removeEventListener: () => {} }))
    );
  }

  const actions = () => ({
    primary: { label: 'Mark paid', onClick: vi.fn() },
    edit: { onClick: vi.fn() },
    more: [{ id: 'delete', label: 'Delete', tone: 'danger' as const, onSelect: vi.fn() }],
  });

  it('renders the summary strip under the header', () => {
    setPhone(false);
    renderInRouter(
      <DetailPageShell
        title="BILL-0042"
        backTo="/bills"
        backLabel="Bills"
        summary={[{ label: 'Balance due', value: '₹12,000', mono: true }]}
      >
        body
      </DetailPageShell>
    );
    expect(screen.getByRole('term')).toHaveTextContent('Balance due');
    expect(screen.getByRole('definition')).toHaveTextContent('₹12,000');
    vi.unstubAllGlobals();
  });

  it('desktop: primary, Edit and More in the header, in that order', async () => {
    setPhone(false);
    const user = userEvent.setup();
    const a = actions();
    renderInRouter(
      <DetailPageShell title="BILL-0042" backTo="/bills" backLabel="Bills" actions={a}>
        body
      </DetailPageShell>
    );
    const header = screen.getByRole('banner');
    const buttons = within(header)
      .getAllByRole('button')
      .map(b => b.getAttribute('aria-label') ?? b.textContent);
    expect(buttons).toEqual(['Mark paid', 'Edit', 'More actions']);
    expect(screen.queryByRole('toolbar', { name: 'Actions' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(a.edit.onClick).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Mark paid' }));
    expect(a.primary.onClick).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('phone: Edit and primary in a bottom bar, only More in the header', () => {
    setPhone(true);
    renderInRouter(
      <DetailPageShell title="BILL-0042" backTo="/bills" backLabel="Bills" actions={actions()}>
        body
      </DetailPageShell>
    );
    const header = screen.getByRole('banner');
    expect(
      within(header)
        .getAllByRole('button')
        .map(b => b.getAttribute('aria-label'))
    ).toEqual(['More actions']);
    expect(document.body).toHaveAttribute('data-action-bar');
    const bar = screen.getByRole('toolbar', { name: 'Actions' });
    expect(
      within(bar)
        .getAllByRole('button')
        .map(b => b.textContent)
    ).toEqual(['Edit', 'Mark paid']);
    vi.unstubAllGlobals();
  });

  it('locked: no Edit, a Locked chip and the reason', () => {
    setPhone(false);
    renderInRouter(
      <DetailPageShell
        title="BILL-0042"
        backTo="/bills"
        backLabel="Bills"
        actions={actions()}
        locked="Issued bills change only through notes"
      >
        body
      </DetailPageShell>
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.getByText('Locked')).toHaveAttribute(
      'title',
      'Issued bills change only through notes'
    );
    expect(screen.getByText('Issued bills change only through notes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark paid' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('a disabled primary stays focusable and explains why', async () => {
    setPhone(false);
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderInRouter(
      <DetailPageShell
        title="Note"
        backTo="/bill-notes"
        backLabel="Notes"
        actions={{
          primary: {
            label: 'Issue',
            onClick,
            disabled: true,
            disabledReason: 'Credit note deadline passed',
          },
        }}
      >
        body
      </DetailPageShell>
    );
    const issue = screen.getByRole('button', { name: 'Issue' });
    expect(issue).toHaveAttribute('aria-disabled', 'true');
    expect(issue).toHaveAttribute('title', 'Credit note deadline passed');
    await user.click(issue);
    expect(onClick).not.toHaveBeenCalled();
    expect(issue).toHaveAccessibleDescription('Credit note deadline passed');
    vi.unstubAllGlobals();
  });

  it('phone: a disabled primary shows its reason as text in the bar', () => {
    setPhone(true);
    renderInRouter(
      <DetailPageShell
        title="Note"
        backTo="/bill-notes"
        backLabel="Notes"
        actions={{
          primary: {
            label: 'Issue',
            onClick: vi.fn(),
            disabled: true,
            disabledReason: 'Deadline passed',
          },
        }}
      >
        body
      </DetailPageShell>
    );
    const bar = screen.getByRole('toolbar', { name: 'Actions' });
    expect(within(bar).getByText('Deadline passed')).toBeVisible();
    vi.unstubAllGlobals();
  });

  it('styles an aria-disabled button as disabled (CSS)', async () => {
    const { readCss } = await import('../test/readCss');
    const css = await readCss('src/components/ui/Button.module.css');
    expect(css).toMatch(/\.btn\[aria-disabled='true'\]\s*\{[^}]*opacity/);
  });

  it('keeps legacy headerActions when no action model is given', () => {
    setPhone(false);
    renderInRouter(
      <DetailPageShell title="X" backTo="/" backLabel="Home" headerActions={<button>Old</button>}>
        body
      </DetailPageShell>
    );
    expect(screen.getByRole('button', { name: 'Old' })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('hides the phone bar while a dialog is open (CSS)', async () => {
    const { readCss } = await import('../test/readCss');
    const css = await readCss('src/components/DetailPageShell.module.css');
    expect(css).toMatch(
      /:global\(body\[data-modal-open\]\)\s+\.actionBar\s*\{[^}]*display:\s*none/
    );
  });
});
