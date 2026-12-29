/**
 * @file postWithProgress
 * @description POSTs a form with XMLHttpRequest so the caller can show upload progress
 * (fetch can't report it). Returns the same `{ data } | { error }` shape as RTK Query's
 * base query, and logs out on a 401 like it does.
 */
import type { BaseQueryApi, FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { API_BASE_URL, authToken } from './baseApi';

export interface PostWithProgressArgs {
  /** Path under the API base, e.g. `/businesses/b1/assistant/chat`. */
  url: string;
  body: FormData;
  headers?: Record<string, string>;
  /** Called as the body goes up, with the share sent so far (0–1). */
  onUploadProgress: (fraction: number) => void;
}

export type PostResult<T> =
  { data: T; error?: undefined } | { data?: undefined; error: FetchBaseQueryError };

const parse = (text: string): unknown => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
};

export async function postWithProgress<T>(
  { url, body, headers = {}, onUploadProgress }: PostWithProgressArgs,
  api: Pick<BaseQueryApi, 'getState' | 'dispatch'> & { signal?: AbortSignal }
): Promise<PostResult<T>> {
  const token = await authToken(api.getState);
  return new Promise(resolve => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}${url}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = e => {
      if (e.lengthComputable && e.total > 0) onUploadProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      const data = parse(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ data: data as T });
        return;
      }
      if (xhr.status === 401) api.dispatch({ type: 'auth/logout' });
      resolve({ error: { status: xhr.status, data } });
    };
    xhr.onerror = () =>
      resolve({ error: { status: 'FETCH_ERROR', error: 'Could not reach the server' } });
    const stopped = { error: { status: 'CUSTOM_ERROR' as const, error: 'Stopped' } };
    if (api.signal?.aborted) return resolve(stopped);
    xhr.onabort = () => resolve(stopped);
    api.signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(body);
  });
}
