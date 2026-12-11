import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import AssistantPageContextProvider from './AssistantPageContextProvider';
import {
  pageContextLabel,
  useAssistantPageContext,
  useCurrentPageContext,
  type PageContextPart,
} from './pageContext';

function Page({ part }: { part: PageContextPart | null }) {
  useAssistantPageContext(part);
  return null;
}

function Show() {
  return <pre data-testid="ctx">{JSON.stringify(useCurrentPageContext())}</pre>;
}

function renderAt(path: string, part: PageContextPart | null) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AssistantPageContextProvider>
        <Page part={part} />
        <Show />
      </AssistantPageContextProvider>
    </MemoryRouter>
  );
}

const ctx = () => JSON.parse(screen.getByTestId('ctx').textContent ?? 'null');

describe('assistant page context', () => {
  it('is the path alone when the page registers nothing', () => {
    renderAt('/bills', null);
    expect(ctx()).toEqual({ path: '/bills' });
  });

  it('adds what the page registers', () => {
    renderAt('/bills/b1', {
      tab: 'Payments',
      record: { type: 'bill', id: 'b1', label: 'INV/1' },
    });
    expect(ctx()).toEqual({
      path: '/bills/b1',
      tab: 'Payments',
      record: { type: 'bill', id: 'b1', label: 'INV/1' },
    });
  });

  it('clips values to the backend limits and drops empty parts', () => {
    renderAt('/bills', {
      record: { type: 'bill', id: 'b1', label: 'x'.repeat(200) },
      list: { entity: 'bills', filters: { status: 'overdue', party: '' }, search: '  ' },
      selected: {
        entity: 'bills',
        items: Array.from({ length: 60 }, (_, i) => ({ id: `b${i}`, label: `INV/${i}` })),
      },
    });
    const c = ctx();
    expect(c.record.label).toHaveLength(120);
    expect(c.list).toEqual({ entity: 'bills', filters: { status: 'overdue' } });
    expect(c.selected.items).toHaveLength(50);
  });

  it('leaves out a selection with no rows', () => {
    renderAt('/bills', { selected: { entity: 'bills', items: [] } });
    expect(ctx()).toEqual({ path: '/bills' });
  });

  it('clears the page part when the page unmounts', () => {
    function Toggle() {
      const [on, setOn] = useState(true);
      return (
        <>
          {on && <Page part={{ record: { type: 'party', id: 'p1', label: 'Mehta' } }} />}
          <button onClick={() => setOn(false)}>leave</button>
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={['/parties/p1']}>
        <AssistantPageContextProvider>
          <Toggle />
          <Show />
        </AssistantPageContextProvider>
      </MemoryRouter>
    );
    expect(ctx().record).toBeDefined();
    screen.getByText('leave').click();
    return screen.findByText('{"path":"/parties/p1"}');
  });

  it('is undefined outside the provider', () => {
    function Bare() {
      return <span>{String(useCurrentPageContext())}</span>;
    }
    render(
      <MemoryRouter>
        <Bare />
      </MemoryRouter>
    );
    expect(screen.getByText('undefined')).toBeTruthy();
  });
});

describe('pageContextLabel', () => {
  it.each([
    [{ path: '/bills/b1', record: { type: 'bill', id: 'b1', label: 'INV/1' } }, 'Bill INV/1'],
    [
      {
        path: '/bills/b1',
        tab: 'Payments',
        record: { type: 'bill', id: 'b1', label: 'INV/1' },
      },
      'Bill INV/1 · Payments',
    ],
    [
      { path: '/inventory/i1', record: { type: 'item', id: 'i1', label: 'Prop 2x2' } },
      'Item Prop 2x2',
    ],
    [
      {
        path: '/bills',
        list: { entity: 'bills' },
        selected: {
          entity: 'bills',
          items: [
            { id: 'a', label: 'A' },
            { id: 'b', label: 'B' },
          ],
        },
      },
      '2 bills selected',
    ],
    [
      {
        path: '/bills',
        list: { entity: 'bills', filters: { status: 'overdue' }, search: 'mehta' },
      },
      'Bills · overdue · “mehta”',
    ],
    [{ path: '/bills' }, 'Bills'],
    [{ path: '/year-close' }, 'Year close'],
    [{ path: '/' }, 'Dashboard'],
  ] as const)('%j → %s', (c, label) => {
    expect(pageContextLabel(c as never)).toBe(label);
  });
});
