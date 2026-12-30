import { API_BASE_URL } from '../api/baseApi';

/** URL of a stored picture (`/images/…`, relative to the API); an outside URL stays as it is. */
export function imageUrl(path: string | undefined): string | undefined {
  if (!path) return undefined;
  return path.startsWith('/') ? `${API_BASE_URL}${path}` : path;
}
