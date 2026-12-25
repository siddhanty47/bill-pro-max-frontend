import { useSelector } from 'react-redux';
import { baseApi } from '../api/baseApi';
import type { RootState } from '../store';

type WithId = { _id: string };
type Listed = WithId[] | { rows?: WithId[]; data?: WithId[] } | undefined;

/**
 * A record for a detail page, without waiting when a list that holds it is already loaded: the
 * list's row until the record's own request answers, then that. `lists`: names of the RTK Query
 * list endpoints whose rows are the full record.
 */
export function useListedRecord<T extends WithId>(
  loaded: T | undefined,
  id: string | undefined,
  lists: string[]
): T | undefined {
  const listed = useSelector((state: RootState) => {
    if (loaded || !id) return undefined;
    for (const query of Object.values(state[baseApi.reducerPath].queries)) {
      if (!query?.endpointName || !lists.includes(query.endpointName)) continue;
      const data = query.data as Listed;
      const rows = Array.isArray(data) ? data : (data?.rows ?? data?.data);
      const row = rows?.find(r => r._id === id);
      if (row) return row as T;
    }
    return undefined;
  });
  return loaded ?? listed;
}
