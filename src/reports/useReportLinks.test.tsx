import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { http } from 'msw';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useReportLinks } from './useReportLinks';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';

function Links() {
  const items = useReportLinks([
    { type: 'receivables-aging', label: 'Aging report', params: { asOf: '2026-11-30' } },
    { type: 'stock-summary', label: 'Stock report' },
  ]);
  return (
    <>
      {items.map(i => (
        <button key={i.id} type="button" onClick={i.onSelect}>
          {i.label}
        </button>
      ))}
    </>
  );
}

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

describe('useReportLinks', () => {
  it('offers only reports in the caller catalog and opens them with run=1', async () => {
    server.use(
      http.get(apiUrl('/businesses'), () => ok([])),
      http.get(apiUrl('/businesses/biz-1/reports/catalog'), () =>
        ok([{ type: 'receivables-aging', title: 'R', description: '', category: 'parties' }])
      )
    );
    const { user } = renderWithProviders(
      <Routes>
        <Route path="/" element={<Links />} />
        <Route path="/reports/:type" element={<Where />} />
      </Routes>,
      { route: '/', preloadedState: signedIn() }
    );
    await user.click(await screen.findByRole('button', { name: 'Aging report' }));
    expect(screen.queryByRole('button', { name: 'Stock report' })).not.toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/reports/receivables-aging?asOf=2026-11-30&run=1'
    );
  });
});
