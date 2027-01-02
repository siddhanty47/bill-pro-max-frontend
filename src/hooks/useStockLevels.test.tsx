import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { setupStore } from '../store';
import { signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { useStockLevels } from './useStockLevels';

const item = {
  _id: 'i1',
  totalQuantity: 100,
  quantityHistory: [
    { type: 'challan_delivery', quantity: 30, rentedDelta: 30, date: '2026-04-02' },
  ] as never,
};

function render(businessId: string | null) {
  const store = setupStore(signedIn('biz-1'));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  return renderHook(() => useStockLevels(businessId), { wrapper });
}

describe('useStockLevels', () => {
  it('counts opening stock at parties as rented, so available + rented = total', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/inventory/opening-balances'), () => ok({ i1: 10 }))
    );
    const { result } = render('biz-1');

    await waitFor(() => expect(result.current.rentedOf(item)).toBe(40));
    expect(result.current.availableOf(item)).toBe(60);
    expect(result.current.rentedPctOf(item)).toBe(40);
    expect(result.current.rentedPctOf({ ...item, totalQuantity: 0 })).toBe(0);
    expect(result.current.rentedPctOf({ ...item, totalQuantity: 300 })).toBe(13);
    expect(result.current.openingOf('other')).toBe(0);
  });

  it('says when the counts are loading, known, or could not load', async () => {
    const OPENING = apiUrl('/businesses/biz-1/inventory/opening-balances');
    server.use(http.get(OPENING, () => ok({ i1: 10 })));
    const { result } = render('biz-1');
    const piece = { ...item, unit: 'pcs' };
    expect(result.current).toMatchObject({ known: false, loading: true });
    expect(result.current.availableLabelOf(piece)).toBe('Checking stock…');
    expect(result.current.deleteBlockOf(piece)).toBe('Checking stock…');
    await waitFor(() => expect(result.current).toMatchObject({ known: true, loading: false }));
    expect(result.current.availableLabelOf(piece)).toBe('Avail: 60 pcs');
    expect(result.current.deleteBlockOf(piece)).toBe('Items are currently rented');
    expect(result.current.deleteBlockOf({ ...piece, _id: 'i2', quantityHistory: [] })).toBe(
      undefined
    );

    server.use(http.get(OPENING, () => new HttpResponse(null, { status: 500 })));
    const failed = render('biz-1');
    await waitFor(() =>
      expect(failed.result.current).toMatchObject({ known: false, loading: false })
    );
    expect(failed.result.current.availableLabelOf(piece)).toBeUndefined();
    expect(failed.result.current.deleteBlockOf(piece)).toBe("Couldn't check the stock");
  });

  it('shows available below 0 when more is out than owned, and has no opening stock without a business', () => {
    const { result } = render(null);

    expect(result.current.rentedOf(item)).toBe(30);
    expect(result.current.availableOf({ ...item, totalQuantity: 20 })).toBe(-10);
  });
});
