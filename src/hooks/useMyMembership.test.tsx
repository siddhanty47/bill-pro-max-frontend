import { describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { setupStore } from '../store';
import { signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { useMyMembership } from './useMyMembership';

describe('useMyMembership', () => {
  it('reads the role from members/me', async () => {
    server.use(
      http.get(apiUrl('/businesses/biz-1/members/me'), () =>
        ok({ role: 'employee', userId: 'u1', employeeId: 'e1' })
      )
    );
    const store = setupStore(signedIn('biz-1'));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );
    const { result } = renderHook(() => useMyMembership(), { wrapper });
    expect(result.current.employeeId).toBeNull();
    await waitFor(() => expect(result.current.role).toBe('employee'));
    expect(result.current).toMatchObject({ employeeId: 'e1', isLoading: false });
  });
});
