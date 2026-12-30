import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthLayout } from './AuthLayout';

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
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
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

  it('follows the app theme, with the drawn app pinned to light', () => {
    const { container } = render(<AuthLayout title="Sign in" />);
    expect(container.firstElementChild).not.toHaveAttribute('data-theme');
    expect(container.querySelectorAll('[data-theme="light"]')).toHaveLength(1);
  });
});
