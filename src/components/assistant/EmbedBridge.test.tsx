import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import EmbedBridge from './EmbedBridge';
import AssistantPageContextProvider from './AssistantPageContextProvider';
import { useAssistantPageContext } from './pageContext';
import { renderWithProviders, signedIn } from '../../test/render';
import { baseApi } from '../../api/baseApi';

const own = window.location.origin;

function Where() {
  const loc = useLocation();
  return <p>at {loc.pathname + loc.search}</p>;
}

function BillPage() {
  useAssistantPageContext({ record: { type: 'bill', id: 'b1', label: 'INV/1' } });
  return <Where />;
}

function setup(route = '/bills') {
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  const utils = renderWithProviders(
    <AssistantPageContextProvider>
      <EmbedBridge />
      <Routes>
        <Route path="/" element={<Where />} />
        <Route path="/bills" element={<Where />} />
        <Route path="/bills/:id" element={<BillPage />} />
      </Routes>
    </AssistantPageContextProvider>,
    { preloadedState: signedIn('biz-1'), route }
  );
  const sent = () => post.mock.calls.map(c => c[0] as { type: string });
  return { ...utils, post, sent };
}

const fromParent = (data: unknown, origin = own) =>
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source: window.parent }));
  });

afterEach(() => vi.restoreAllMocks());

describe('EmbedBridge', () => {
  it('posts ready and location', () => {
    const { sent } = setup('/bills?status=overdue');
    expect(sent()).toContainEqual({ type: 'bpm:ready' });
    expect(sent()).toContainEqual({ type: 'bpm:location', path: '/bills?status=overdue' });
  });

  it('location from the frame never carries embed', () => {
    const { sent } = setup('/bills?embed=1&status=overdue');
    const paths = sent()
      .filter(m => m.type === 'bpm:location')
      .map(m => (m as unknown as { path: string }).path);
    expect(paths).toEqual(['/bills?status=overdue']);
  });

  it('location without other params drops the question mark', () => {
    const { sent } = setup('/bills?embed=1');
    expect(sent()).toContainEqual({ type: 'bpm:location', path: '/bills' });
  });

  it('navigates on bpm:navigate', async () => {
    const { sent } = setup();
    fromParent({ type: 'bpm:navigate', to: '/bills/b1' });
    expect(await screen.findByText('at /bills/b1')).toBeInTheDocument();
    expect(sent()).toContainEqual({ type: 'bpm:location', path: '/bills/b1' });
  });

  it('ignores a message from another origin', async () => {
    setup();
    fromParent({ type: 'bpm:navigate', to: '/bills/b1' }, 'https://evil.example');
    expect(screen.getByText('at /bills')).toBeInTheDocument();
  });

  it('posts page context changes', async () => {
    const { sent } = setup();
    expect(sent()).toContainEqual({ type: 'bpm:pageContext', context: { path: '/bills' } });
    fromParent({ type: 'bpm:navigate', to: '/bills/b1' });
    await waitFor(() =>
      expect(sent()).toContainEqual({
        type: 'bpm:pageContext',
        context: { path: '/bills/b1', record: { type: 'bill', id: 'b1', label: 'INV/1' } },
      })
    );
  });

  it('invalidates only known tags', () => {
    const { store } = setup();
    const spy = vi.spyOn(baseApi.util, 'invalidateTags');
    fromParent({ type: 'bpm:invalidate', tags: ['Bill', 'Nope', 'Payment'] });
    expect(spy).toHaveBeenCalledWith(['Bill', 'Payment']);
    expect(store).toBeDefined();
  });

  it('switches business and goes home', async () => {
    const { store } = setup('/bills');
    fromParent({ type: 'bpm:business', businessId: 'biz-2' });
    expect(await screen.findByText('at /')).toBeInTheDocument();
    expect(store.getState().auth.currentBusinessId).toBe('biz-2');
  });
});
