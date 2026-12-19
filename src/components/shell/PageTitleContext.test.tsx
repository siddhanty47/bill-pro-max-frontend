import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageTitleProvider } from './PageTitleContext';
import { usePageTitle, useSetPageTitle } from './pageTitle';

function Shown() {
  return <output>{usePageTitle() ?? 'none'}</output>;
}
function Setter({ title }: { title: string }) {
  const shown = useSetPageTitle(title);
  return <span>{shown ? 'in-bar' : 'not-in-bar'}</span>;
}

describe('PageTitleContext', () => {
  it('passes the page title up to the shell and clears it on unmount', () => {
    const { rerender } = render(
      <PageTitleProvider>
        <Shown />
        <Setter title="Bills" />
      </PageTitleProvider>
    );
    expect(screen.getByRole('status')).toHaveTextContent('Bills');
    expect(screen.getByText('in-bar')).toBeInTheDocument();

    rerender(
      <PageTitleProvider>
        <Shown />
        <Setter title="Payments" />
      </PageTitleProvider>
    );
    expect(screen.getByRole('status')).toHaveTextContent('Payments');

    rerender(
      <PageTitleProvider>
        <Shown />
      </PageTitleProvider>
    );
    expect(screen.getByRole('status')).toHaveTextContent('none');
  });

  it('is a no-op without a provider', () => {
    render(
      <>
        <Shown />
        <Setter title="Bills" />
      </>
    );
    expect(screen.getByRole('status')).toHaveTextContent('none');
    expect(screen.getByText('not-in-bar')).toBeInTheDocument();
  });
});
