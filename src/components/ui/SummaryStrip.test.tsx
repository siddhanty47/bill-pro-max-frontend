import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SummaryStrip } from './SummaryStrip';
import { TrendLabel } from './TrendLabel';

function renderStrip(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

describe('SummaryStrip', () => {
  it('renders one term/value pair per item, in order', () => {
    renderStrip(
      <SummaryStrip
        aria-label="Bill summary"
        items={[
          { label: 'Total', value: '₹48,200', mono: true },
          { label: 'Balance due', value: '₹12,000', mono: true, tone: 'negative' },
          { label: 'Due date', value: '30 Nov' },
        ]}
      />
    );
    const strip = screen.getByLabelText('Bill summary');
    const terms = within(strip)
      .getAllByRole('term')
      .map(t => t.textContent);
    expect(terms).toEqual(['Total', 'Balance due', 'Due date']);
    const values = within(strip).getAllByRole('definition');
    expect(values[1]).toHaveTextContent('₹12,000');
    expect(values[1].className).toMatch(/mono/);
    expect(values[1].className).toMatch(/tone-negative/);
    expect(values[2].className).not.toMatch(/mono/);
  });

  it('shows Not added for an empty value', () => {
    renderStrip(
      <SummaryStrip
        items={[
          { label: 'Phone', value: '' },
          { label: 'GSTIN', value: null },
        ]}
      />
    );
    expect(screen.getAllByText('Not added')).toHaveLength(2);
  });

  it('links a value with `to` and `href`', () => {
    renderStrip(
      <SummaryStrip
        items={[
          { label: 'Party', value: 'Acme', to: '/parties/p1' },
          { label: 'Phone', value: '98765 43210', href: 'tel:9876543210' },
        ]}
      />
    );
    expect(screen.getByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/parties/p1');
    expect(screen.getByRole('link', { name: '98765 43210' })).toHaveAttribute(
      'href',
      'tel:9876543210'
    );
  });

  it('takes a trend as the hint', () => {
    renderStrip(
      <SummaryStrip
        items={[
          {
            label: 'Billed last month',
            value: '₹90,000',
            hint: <TrendLabel direction="up">13% vs Oct</TrendLabel>,
          },
        ]}
      />
    );
    expect(screen.getByText('Billed last month').nextElementSibling).toHaveTextContent(
      '₹90,000▲ up 13% vs Oct'
    );
  });

  it('shows a hint under the value', () => {
    renderStrip(<SummaryStrip items={[{ label: 'Score', value: '82', hint: 'Good' }]} />);
    expect(screen.getByText('Good')).toBeInTheDocument();
  });

  it('renders nothing without items', () => {
    const { container } = renderStrip(<SummaryStrip items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
