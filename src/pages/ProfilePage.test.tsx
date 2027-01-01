import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ProfilePage } from './ProfilePage';
import { getSession, signOut, updatePassword } from '../api/authApi';
import { preparePicture } from '../utils/preparePicture';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { RootState } from '../store';
import type { User } from '../types';

vi.mock('../api/authApi', async original => ({
  ...(await original<typeof import('../api/authApi')>()),
  getSession: vi.fn(),
  updatePassword: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('../utils/preparePicture', () => ({ preparePicture: vi.fn() }));
vi.mock('../hooks/useInstallPrompt', () => ({ useInstallPrompt: vi.fn() }));

const asha: User = {
  id: 'u1',
  username: 'asha',
  email: 'asha@example.com',
  name: 'Asha Patil',
  firstName: 'Asha',
  lastName: 'Patil',
  roles: [],
  businessIds: [],
};

const install = vi.fn();
const providers = (list: string[]) =>
  vi.mocked(getSession).mockResolvedValue({ user: { app_metadata: { providers: list } } } as never);

function setup(over: Partial<User> = {}) {
  const base = signedIn();
  const preloadedState: Partial<RootState> = {
    auth: { ...(base.auth as RootState['auth']), user: { ...asha, ...over } },
  };
  return renderWithProviders(<ProfilePage />, { preloadedState, route: '/profile' });
}

beforeEach(() => {
  vi.clearAllMocks();
  providers(['email']);
  vi.mocked(useInstallPrompt).mockReturnValue({ mode: 'none', install } as never);
});

describe('ProfilePage', () => {
  it('shows who is signed in and how they sign in', async () => {
    providers(['email', 'google']);
    setup({ phone: '9876543210' });
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByText('Asha Patil')).toBeInTheDocument();
    expect(screen.getByText('asha@example.com')).toBeInTheDocument();
    expect(screen.getByText('9876543210')).toBeInTheDocument();
    expect(await screen.findByText('Email and password, Google')).toBeInTheDocument();
  });

  it('saves only what changed and updates the user everywhere', async () => {
    let body: unknown;
    server.use(
      http.patch(apiUrl('/auth/profile'), async ({ request }) => {
        body = await request.json();
        return ok({ ...asha, phone: '12345' });
      })
    );
    const { user, store } = setup();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit your details' });
    await user.type(within(dialog).getByLabelText('Phone'), '12345');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(body).toEqual({ phone: '12345' });
    expect(store.getState().auth.user?.phone).toBe('12345');
    expect(screen.getByText('Profile saved')).toBeInTheDocument();
  });

  it('asks for a name, and shows why a save failed', async () => {
    server.use(
      http.patch(apiUrl('/auth/profile'), () =>
        HttpResponse.json(
          { success: false, error: { code: 'X', message: 'Server is resting' } },
          { status: 500 }
        )
      )
    );
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const name = screen.getByRole('textbox', { name: /Name/ });
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findAllByText('Enter your name')).length).toBeGreaterThan(0);
    await user.type(name, 'Asha P');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Server is resting')).toBeInTheDocument();
  });

  it('changes the password when both match', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Change password' }));
    const dialog = screen.getByRole('dialog', { name: 'Change password' });
    await user.type(within(dialog).getByLabelText(/^New password(?! again)/), 'secret1');
    await user.type(within(dialog).getByLabelText(/^New password again/), 'secret2');
    await user.click(within(dialog).getByRole('button', { name: 'Save password' }));
    expect(
      (await within(dialog).findAllByText('The two passwords are not the same')).length
    ).toBeGreaterThan(0);
    expect(updatePassword).not.toHaveBeenCalled();

    const again = within(dialog).getByLabelText(/^New password again/);
    await user.clear(again);
    await user.type(again, 'secret1');
    await user.click(within(dialog).getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('Password saved')).toBeInTheDocument();
    expect(updatePassword).toHaveBeenCalledWith('secret1');
  });

  it('a Google login can set a password; a refusal is shown', async () => {
    providers(['google']);
    vi.mocked(updatePassword).mockRejectedValueOnce(new Error('Password is too common'));
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Set a password' }));
    await user.type(screen.getByLabelText(/^New password(?! again)/), 'secret1');
    await user.type(screen.getByLabelText(/^New password again/), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('Password is too common')).toBeInTheDocument();
  });

  it('adds, replaces and removes the photo', async () => {
    const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    vi.mocked(preparePicture).mockResolvedValue(photo);
    server.use(
      http.put(apiUrl('/auth/photo'), () => ok({ ...asha, photo: '/images/a1' })),
      http.delete(apiUrl('/auth/photo'), () => ok(asha))
    );
    const { user, store } = setup();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
    await user.upload(
      screen.getByLabelText('Choose a photo'),
      new File(['raw'], 'me.png', { type: 'image/png' })
    );
    expect(await screen.findByText('New photo saved')).toBeInTheDocument();
    expect(store.getState().auth.user?.photo).toBe('/images/a1');
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(store.getState().auth.user?.photo).toBeUndefined());
  });

  it('says why a picture cannot be used', async () => {
    vi.mocked(preparePicture).mockRejectedValue(new Error('This file is not a picture.'));
    const { user } = setup();
    await user.upload(
      screen.getByLabelText('Choose a photo'),
      new File(['raw'], 'me.png', { type: 'image/png' })
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('This file is not a picture.');
  });

  it('theme, install and log out', async () => {
    vi.mocked(useInstallPrompt).mockReturnValue({ mode: 'prompt', install } as never);
    server.use(http.patch(apiUrl('/auth/preferences'), () => ok({ theme: 'light' })));
    const { user, store } = setup();
    await user.click(screen.getByRole('radio', { name: 'Light' }));
    expect(store.getState().auth.user?.theme).toBe('light');
    await user.click(screen.getByRole('button', { name: 'Install app' }));
    expect(install).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(signOut).toHaveBeenCalled();
    await waitFor(() => expect(store.getState().auth.token).toBeNull());
  });

  it('works when the sign-in method cannot be read', async () => {
    vi.mocked(getSession).mockRejectedValue(new Error('offline'));
    setup();
    expect(await screen.findByRole('button', { name: 'Set a password' })).toBeInTheDocument();
  });
});

describe('ProfilePage: deleted businesses', () => {
  const gone = {
    _id: 'biz-9',
    name: 'Shree',
    deletedAt: '2027-01-01T05:00:00.000Z',
    eraseAt: '2027-01-31T05:00:00.000Z',
  };

  it('restores one', async () => {
    let restored = false;
    server.use(
      http.get(apiUrl('/businesses/deleted'), () => ok(restored ? [] : [gone])),
      http.post(apiUrl('/businesses/biz-9/restore'), () => {
        restored = true;
        return ok({});
      })
    );
    const { user } = setup();
    expect(await screen.findByText(/Will be deleted for good on 31 Jan/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Restore Shree' }));
    expect(await screen.findByText('Shree is restored')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Deleted businesses')).not.toBeInTheDocument());
  });

  it('says why it could not', async () => {
    server.use(
      http.get(apiUrl('/businesses/deleted'), () => ok([gone])),
      http.post(apiUrl('/businesses/biz-9/restore'), () =>
        HttpResponse.json({ success: false, error: { message: 'Too late' } }, { status: 404 })
      )
    );
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Restore Shree' }));
    expect(await screen.findByText('Too late')).toBeInTheDocument();
  });
});
