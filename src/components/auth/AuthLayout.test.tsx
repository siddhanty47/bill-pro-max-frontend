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
    expect(screen.getByText('Bill Pro Max')).toBeInTheDocument();
    expect(screen.getByText('Bill Pro Max').parentElement).toHaveClass('brand', 'md');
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

  it('shows the desk photo as decoration, hidden from assistive tech', () => {
    const { container } = render(
      <AuthLayout title="Sign in">
        <p>x</p>
      </AuthLayout>
    );
    const img = container.querySelector('[aria-hidden="true"] img');
    expect(img).toHaveAttribute('src', '/img/signin-desk-2000.jpg');
    expect(img).toHaveAttribute('alt', '');
    expect(container.querySelector('source[type="image/webp"]')).toHaveAttribute(
      'srcset',
      '/img/signin-desk-1000.webp 1000w, /img/signin-desk-2000.webp 2000w'
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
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
