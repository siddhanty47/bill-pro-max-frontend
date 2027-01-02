import { describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import { setupStore } from '../../store';
import { signedIn } from '../../test/render';
import { AccessGate } from '../../access/AccessGate';
import { useNavGroups } from './useNavGroups';
import type { User } from '../../types';

function wrapperFor(role: string, employeeId: string | null = null, user: Partial<User> = {}) {
  server.use(
    http.get(apiUrl('/businesses'), () => ok([{ _id: 'biz-1', name: 'B' }])),
    http.get(apiUrl('/businesses/biz-1/members/me'), () => ok({ role, userId: 'u1', employeeId })),
    http.get(apiUrl('/businesses/biz-1/members'), () =>
      ok([{ _id: 'm1', businessId: 'biz-1', userId: 'u1', email: 'o@x.in', name: 'A', role }])
    )
  );
  const state = signedIn();
  const store = setupStore({
    ...state,
    auth: { ...state.auth!, user: { id: 'u1', email: 'o@x.in', name: 'A', ...user } as User },
  });
  return ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <AccessGate>{children}</AccessGate>
    </Provider>
  );
}

const paths = (groups: ReturnType<typeof useNavGroups>) =>
  groups.flatMap(g => g.items.map(i => i.path));

describe('useNavGroups', () => {
  it('shows Attendance to a manager', async () => {
    const { result } = renderHook(() => useNavGroups(), { wrapper: wrapperFor('manager') });
    await waitFor(() => expect(paths(result.current)).toContain('/attendance'));
  });

  it.each([
    ['staff', ['/', '/challans', '/inventory', '/parties', '/learn']],
    [
      'viewer',
      [
        '/',
        '/reports',
        '/bills',
        '/bill-notes',
        '/purchases',
        '/transactions',
        '/year-close',
        '/parties',
        '/agreements',
        '/challans',
        '/inventory',
        '/learn',
      ],
    ],
    [
      'accountant',
      [
        '/',
        '/bills',
        '/bill-notes',
        '/transactions',
        '/purchases',
        '/reports',
        '/year-close',
        '/parties',
        '/agreements',
        '/challans',
        '/inventory',
        '/learn',
      ],
    ],
  ])('gives %s a menu of their own', async (role, expected) => {
    const { result } = renderHook(() => useNavGroups(), { wrapper: wrapperFor(role) });
    await waitFor(() => expect(paths(result.current)).toEqual(expected));
  });

  it('shows Assistant feedback only to someone who runs BillProMax', async () => {
    const owner = renderHook(() => useNavGroups(), { wrapper: wrapperFor('owner') });
    await waitFor(() => expect(paths(owner.result.current)).toContain('/attendance'));
    expect(paths(owner.result.current)).not.toContain('/assistant-feedback');
    const admin = renderHook(() => useNavGroups(), {
      wrapper: wrapperFor('owner', null, { platformAdmin: true }),
    });
    await waitFor(() => expect(paths(admin.result.current)).toContain('/assistant-feedback'));
  });

  it('an employee sees only My attendance', async () => {
    const { result } = renderHook(() => useNavGroups(), {
      wrapper: wrapperFor('employee', 'e1'),
    });
    await waitFor(() => expect(paths(result.current)).toEqual(['/my-attendance']));
  });

  it('My attendance shows for any linked login, not for an unlinked one', async () => {
    const linked = renderHook(() => useNavGroups(), { wrapper: wrapperFor('staff', 'e1') });
    await waitFor(() => expect(paths(linked.result.current)).toContain('/my-attendance'));
    const unlinked = renderHook(() => useNavGroups(), { wrapper: wrapperFor('manager') });
    await waitFor(() => expect(paths(unlinked.result.current)).toContain('/attendance'));
    expect(paths(unlinked.result.current)).not.toContain('/my-attendance');
  });
});
