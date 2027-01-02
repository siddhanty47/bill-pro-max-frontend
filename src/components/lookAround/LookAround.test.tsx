import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { Link, useLocation } from 'react-router-dom';
import { renderWithProviders } from '../../test/render';
import { LookAround } from './LookAround';

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

const open = (route = '/?look=1', phone = true) =>
  renderWithProviders(
    <>
      <LookAround phone={phone} />
      <Where />
      <Link to="/bills">Bills</Link>
      <Link to="/?panel=menu">Open menu</Link>
    </>,
    { route }
  );
const ring = () => document.body.getAttribute('data-looking-at');

afterEach(() => expect(ring()).toBeNull());

describe('LookAround', () => {
  it('never starts by itself', () => {
    open('/');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('goes through the stops of the phone, with a ring on each', async () => {
    const { user, unmount } = open();
    expect(screen.getByRole('dialog', { name: 'Look around' })).toHaveFocus();
    // Back must not start it again
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
    for (const id of ['home', 'new', 'assistant']) {
      expect(ring()).toBe(id);
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    expect(ring()).toBe('menu');
    expect(screen.getByText('4 of 4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();
  });

  it('has its own stops on a computer, and closes with Esc', async () => {
    const { user } = open('/?look=1', false);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(ring()).toBe('search');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each(['Bills', 'Open menu'])('ends when the person goes on with "%s"', async name => {
    const { user } = open();
    await user.click(screen.getByRole('link', { name }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
