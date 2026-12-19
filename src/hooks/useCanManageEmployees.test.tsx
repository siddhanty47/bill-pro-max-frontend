import { describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { setupStore } from '../store';
import { signedIn } from '../test/render';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import type { RootState } from '../store';
import { useCanManageEmployees } from './useCanManageEmployees';

function run(role: string) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/members'), () =>
      ok([{ _id: 'm1', businessId: 'biz-1', userId: 'u1', email: 'a@x.in', role }])
    )
  );
  const base = signedIn('biz-1');
  const store = setupStore({
    ...base,
    auth: { ...(base.auth as RootState['auth']), user: { id: 'u1' } as never },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  return renderHook(() => useCanManageEmployees(), { wrapper });
}

describe('useCanManageEmployees', () => {
  it.each([
    ['owner', true],
    ['manager', true],
    ['staff', false],
  ])('%s → %s', async (role, expected) => {
    const { result } = run(role);
    if (expected) await waitFor(() => expect(result.current).toBe(true));
    else {
      await new Promise(r => setTimeout(r, 50));
      expect(result.current).toBe(false);
    }
  });
});
