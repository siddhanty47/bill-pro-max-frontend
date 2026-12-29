import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupStore } from '../store';
import { postWithProgress } from './postWithProgress';

/** A stand-in XMLHttpRequest the test drives by hand (MSW's hangs on FormData in jsdom). */
class FakeXhr {
  static last: FakeXhr;
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown;
  status = 0;
  responseText = '';
  upload: { onprogress: ((e: Partial<ProgressEvent>) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  abort() {
    this.onabort?.();
  }
  constructor() {
    FakeXhr.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(k: string, v: string) {
    this.headers[k] = v;
  }
  send(body: unknown) {
    this.body = body;
  }
  respond(status: number, text: string) {
    this.status = status;
    this.responseText = text;
    this.onload?.();
  }
}

const signedInStore = () =>
  setupStore({
    auth: {
      token: 'tok-1',
      user: null,
      isAuthenticated: true,
      currentBusinessId: 'b1',
    } as never,
  });

/** Starts a post and waits until it reaches `send`. */
async function start(store = signedInStore(), onUploadProgress = vi.fn()) {
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  const body = new FormData();
  const pending = postWithProgress<{ ok: number }>(
    { url: '/x', body, headers: { 'X-Assistant-Debug': '1' }, onUploadProgress },
    store
  );
  await vi.waitFor(() => expect(FakeXhr.last?.body).toBe(body));
  return { xhr: FakeXhr.last, pending, onUploadProgress, store };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('postWithProgress', () => {
  it('posts with the token and headers, reports upload progress and returns the body', async () => {
    const { xhr, pending, onUploadProgress } = await start();

    expect(xhr.method).toBe('POST');
    expect(xhr.url).toBe('http://api.test/api/v1/x');
    expect(xhr.headers).toEqual({ Authorization: 'Bearer tok-1', 'X-Assistant-Debug': '1' });
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 25, total: 100 });
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 1, total: 0 });
    expect(onUploadProgress.mock.calls).toEqual([[0.25]]);

    xhr.respond(200, '{"ok":1}');
    expect(await pending).toEqual({ data: { ok: 1 } });
  });

  it('returns the error body, and logs out on a 401', async () => {
    const first = await start();
    first.xhr.respond(400, '{"error":{"message":"Too many photos"}}');
    expect(await first.pending).toEqual({
      error: { status: 400, data: { error: { message: 'Too many photos' } } },
    });

    const second = await start();
    const dispatch = vi.spyOn(second.store, 'dispatch');
    second.xhr.respond(401, 'not json');
    expect(await second.pending).toEqual({ error: { status: 401, data: 'not json' } });
    expect(dispatch).toHaveBeenCalledWith({ type: 'auth/logout' });
  });

  it('reports a network failure, and sends no token when signed out', async () => {
    const store = setupStore({ auth: { token: null } as never });
    const { xhr, pending } = await start(store);
    expect(xhr.headers.Authorization).toBeUndefined();
    xhr.onerror?.();
    expect(await pending).toEqual({
      error: { status: 'FETCH_ERROR', error: 'Could not reach the server' },
    });
  });

  it('reads an empty success body as null', async () => {
    const { xhr, pending } = await start();
    xhr.respond(204, '');
    expect(await pending).toEqual({ data: null });
  });
});

describe('postWithProgress: stopped', () => {
  const store = signedInStore();
  const post = (signal: AbortSignal) => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    return postWithProgress(
      { url: '/x', body: new FormData(), onUploadProgress: vi.fn() },
      { getState: store.getState, dispatch: store.dispatch, signal }
    );
  };
  const stopped = { error: { status: 'CUSTOM_ERROR', error: 'Stopped' } };

  it('ends an upload under way', async () => {
    const controller = new AbortController();
    const pending = post(controller.signal);
    await vi.waitFor(() => expect(FakeXhr.last?.onabort).toBeTruthy());
    controller.abort();
    await expect(pending).resolves.toEqual(stopped);
  });

  it('never sends one stopped before it began', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(post(controller.signal)).resolves.toEqual(stopped);
    expect(FakeXhr.last.body).toBeUndefined();
  });
});
