import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { AccessGate } from './AccessGate';
import { readLastRole } from './lastRole';
import { NOT_YOURS, RoleOutlet } from './RoleOutlet';
import { renderWithProviders, signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';

const ME = apiUrl('/businesses/biz-1/members/me');

const signedInAs = (id: string) => {
  const base = signedIn();
  return { ...base, auth: { ...base.auth!, user: { id } as never } };
};
const open = (route: string, userId = 'u1') =>
  renderWithProviders(
    <AccessGate>
      <Routes>
        <Route element={<RoleOutlet />}>
          <Route path="/" element={<div>home</div>} />
          <Route path="/bills" element={<div>bills</div>} />
          <Route path="/challans" element={<div>challans</div>} />
        </Route>
      </Routes>
    </AccessGate>,
    { preloadedState: signedInAs(userId), route }
  );

describe('RoleOutlet', () => {
  it('opens a page of the role', async () => {
    server.use(http.get(ME, () => ok({ role: 'staff', userId: 'u1', employeeId: null })));
    open('/challans');
    expect(await screen.findByText('challans')).toBeInTheDocument();
  });

  it('sends an old link to another page Home and says why', async () => {
    server.use(http.get(ME, () => ok({ role: 'staff', userId: 'u1', employeeId: null })));
    open('/bills');
    expect(await screen.findByText('home')).toBeInTheDocument();
    expect(await screen.findByText(NOT_YOURS)).toBeInTheDocument();
    expect(screen.queryByText('bills')).not.toBeInTheDocument();
  });

  it('shows no page until the role loads, and can try again', async () => {
    server.use(http.get(ME, () => new HttpResponse(null, { status: 500 }), { once: true }));
    const { user } = open('/bills');
    const again = await screen.findByRole('button', { name: /try again|retry/i });
    expect(screen.queryByText('bills')).not.toBeInTheDocument();
    server.use(http.get(ME, () => ok({ role: 'viewer', userId: 'u1', employeeId: null })));
    await user.click(again);
    expect(await screen.findByText('bills')).toBeInTheDocument();
  });

  describe('with a role remembered from last time', () => {
    const remember = (role: string) =>
      localStorage.setItem('bpm.role.u1.biz-1', JSON.stringify({ role, employeeId: null }));
    const slow = (role: string) =>
      http.get(ME, async () => {
        await delay(150);
        return ok({ role, userId: 'u1', employeeId: null });
      });

    it('opens its page at once, then follows the server', async () => {
      remember('viewer');
      server.use(slow('staff'));
      open('/bills');
      expect(screen.getByText('bills')).toBeInTheDocument();
      expect(await screen.findByText('home')).toBeInTheDocument();
      expect(localStorage.getItem('bpm.role.u1.biz-1')).toContain('staff');
    });

    it('waits before turning someone away: they may have a new role', async () => {
      remember('staff');
      server.use(slow('accountant'));
      open('/bills');
      expect(screen.queryByText('home')).not.toBeInTheDocument();
      expect(await screen.findByText('bills')).toBeInTheDocument();
    });

    it('is not used for another person, and broken data is ignored', async () => {
      remember('owner');
      server.use(slow('staff'));
      open('/challans', 'u2');
      expect(screen.queryByText('challans')).not.toBeInTheDocument();
      expect(await screen.findByText('challans')).toBeInTheDocument();
      localStorage.setItem('bpm.role.u1.biz-1', '{');
      expect(readLastRole('u1', 'biz-1')).toBeUndefined();
    });
  });
});
