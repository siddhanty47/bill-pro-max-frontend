import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthLayout } from './AuthLayout';
import { FloatingPapers } from './FloatingPapers';

describe('AuthLayout', () => {
  it('renders the title as the page heading', () => {
    render(
      <AuthLayout title="Sign in">
        <p>form body</p>
      </AuthLayout>
    );
    expect(screen.getByRole('heading', { name: 'Sign in', level: 1 })).toBeInTheDocument();
    // The first brand is the page's; the others are drawn inside the decorative app screens
    expect(screen.getAllByText('Bill Pro Max')[0].parentElement).toHaveClass('brand', 'md');
  });

  it('links the logo and name back to billpromax.com', () => {
    render(<AuthLayout title="Sign in" />);
    const home = screen.getByRole('link', { name: 'Bill Pro Max home' });
    expect(home).toHaveAttribute('href', 'https://billpromax.com');
    expect(home).toContainElement(screen.getAllByText('Bill Pro Max')[0]);
  });

  it('renders children and footer', () => {
    render(
      <AuthLayout title="Sign in" footer={<a href="/register">Create account</a>}>
        <p>form body</p>
      </AuthLayout>
    );
    expect(screen.getByText('form body')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create account' })).toBeInTheDocument();
  });

  it('renders without a footer', () => {
    render(
      <AuthLayout title="Reset password">
        <p>form body</p>
      </AuthLayout>
    );
    expect(screen.queryByRole('link', { name: 'Create account' })).not.toBeInTheDocument();
  });

  it('renders with only a title', () => {
    render(<AuthLayout title="Done. Redirecting…" />);
    expect(screen.getByRole('heading', { name: 'Done. Redirecting…' })).toBeInTheDocument();
  });

  it('shows the phone-to-desktop animation as decoration, hidden from assistive tech', () => {
    render(
      <AuthLayout title="Sign in">
        <p>x</p>
      </AuthLayout>
    );
    expect(screen.getByTestId('device-morph')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });

  it('stays dark whatever the app theme', () => {
    const { container } = render(<AuthLayout title="Sign in" />);
    expect(container.firstElementChild).toHaveAttribute('data-theme', 'dark');
  });

  it('draws the floating papers behind the form', () => {
    const { container } = render(<AuthLayout title="Sign in" />);
    expect(container.querySelectorAll('[data-paper]')).toHaveLength(8);
  });
});

describe('FloatingPapers', () => {
  it('is aria-hidden with five challans and three bills', () => {
    const { container } = render(<FloatingPapers />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('[data-paper="challan"]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-paper="bill"]')).toHaveLength(3);
  });

  it('adds a placement class', () => {
    const { container } = render(<FloatingPapers className="extra" />);
    expect(container.firstElementChild).toHaveClass('extra');
  });
});
