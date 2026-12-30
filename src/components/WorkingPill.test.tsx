import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { WorkingPill } from './WorkingPill';
import { baseApi } from '../api/baseApi';
import { renderWithProviders, signedIn } from '../test/render';

let finish: () => void;
const wait = () =>
  new Promise<{ data: null }>(resolve => {
    finish = () => resolve({ data: null });
  });
const api = baseApi.injectEndpoints({
  endpoints: b => ({
    duplicateTestThing: b.mutation<null, void>({ queryFn: wait }),
    deleteTestThing: b.mutation<null, void>({ queryFn: wait }),
    markAsReadTest: b.mutation<null, void>({ queryFn: wait }),
    downloadTestPdf: b.query<null, void>({ queryFn: wait }),
    getTestThing: b.query<null, void>({ queryFn: wait }),
  }),
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(ui = <WorkingPill />) {
  const { store } = renderWithProviders(ui, { preloadedState: signedIn() });
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const start = (action: unknown) => {
    act(() => void store.dispatch(action as never));
    pass(20); // the store tells its listeners a frame later
  };
  return { start, pass };
}

describe('WorkingPill', () => {
  it('shows work that nothing else shows, after a moment, until it is done', async () => {
    const { start, pass } = setup();
    start(api.endpoints.duplicateTestThing.initiate());
    pass(300);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    pass(200);
    expect(screen.getByRole('status')).toHaveTextContent('Saving…');
    await act(async () => finish());
    pass(20);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says what is happening', () => {
    const first = setup();
    first.start(api.endpoints.deleteTestThing.initiate());
    first.pass(500);
    expect(screen.getByRole('status')).toHaveTextContent('Deleting…');
  });

  it('covers file downloads, but not data that a page loads for itself', () => {
    const { start, pass } = setup();
    start(api.endpoints.getTestThing.initiate());
    pass(500);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    start(api.endpoints.downloadTestPdf.initiate());
    pass(500);
    expect(screen.getByRole('status')).toHaveTextContent('Preparing file…');
  });

  it('stays away when a button shows it, or nobody is waiting', () => {
    const { start, pass } = setup(
      <>
        <button aria-busy="true">Save</button>
        <WorkingPill />
      </>
    );
    start(api.endpoints.duplicateTestThing.initiate());
    pass(500);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('ignores background requests', () => {
    const { start, pass } = setup();
    start(api.endpoints.markAsReadTest.initiate());
    pass(500);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
