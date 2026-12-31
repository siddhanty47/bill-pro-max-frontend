import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupStore } from '../store';
import { syncUser } from './syncUser';

const answer = (status: number, body: unknown = {}) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => new Response(JSON.stringify(body), { status }));
const user = { _id: 'u1', name: 'Ravi' };

describe('syncUser', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks once when called twice at the same moment, and again later', async () => {
    const fetchSpy = answer(200, { data: { user } });
    const { dispatch, getState } = setupStore();
    await Promise.all([syncUser(dispatch, 'tok'), syncUser(dispatch, 'tok')]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(getState().auth.user).toEqual(user);
    await syncUser(dispatch, 'tok');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('marks a refused, empty or unreachable answer as failed, until one works', async () => {
    const { dispatch, getState } = setupStore();
    answer(409);
    expect(await syncUser(dispatch, 'a')).toBe(false);
    expect(getState().auth.syncFailed).toBe(true);
    answer(200);
    expect(await syncUser(dispatch, 'b')).toBe(false);
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await syncUser(dispatch, 'c')).toBe(false);
    answer(200, { data: { user } });
    expect(await syncUser(dispatch, 'd')).toBe(true);
    expect(getState().auth.syncFailed).toBe(false);
  });
});
