/** The items or parties of the talk: changing them, telling changes, and saving them as records. */
import { useCallback, useRef, useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import {
  useAddImportMutation,
  useCheckImportMutation,
  useUndoImportMutation,
} from '../../api/importApi';
import type { ImportKind, SetupEdit } from '../../types';
import { todayKey } from '../../utils/istDay';
import type { Change } from './EditTable';
import { applyEdits, filled, newId } from './lists';
import { useBusinessTalk } from './talkContext';
import type { ListRow } from './talkState';

const NONE: ListRow[] = [];

export function useList(kind: ImportKind) {
  const { businessId, state, set } = useBusinessTalk();
  const rows = state.lists[kind] ?? NONE;
  const [check] = useCheckImportMutation();
  const [add] = useAddImportMutation();
  const [undo] = useUndoImportMutation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  /** One per list that is saved: a second try after a lost answer adds nothing twice */
  const request = useRef({ sign: '', id: '' });

  const change = useCallback<Change>(
    make => set(s => ({ ...s, lists: { ...s.lists, [kind]: make(s.lists[kind] ?? NONE) } })),
    [set, kind]
  );

  const tell = (edits: SetupEdit[]) => {
    change(now => applyEdits(now, edits));
    return () => change(() => rows);
  };

  /** True when it is saved and the talk can go on */
  const save = async (): Promise<boolean> => {
    const own = filled(rows);
    const list = own.map(r => r.row);
    const sign = JSON.stringify(list);
    const before = state.saved[kind];
    if (before?.sign === sign) return true;
    setSaving(true);
    setError(undefined);
    try {
      const wrong = new Map<string, string>();
      if (list.length) {
        const checked = await check({
          businessId,
          kind,
          input: { rows: list, ratePer: 'day' },
        }).unwrap();
        for (const { row, problems } of checked.rows) {
          const problem = problems.find(p => p.level === 'error');
          if (problem) wrong.set(own[row].id, problem.text);
        }
      }
      if (wrong.size) {
        change(now => now.map(r => ({ ...r, error: wrong.get(r.id) })));
        setError('Some rows need a change first. They are at the top.');
        return false;
      }
      // The list as it was saved before is taken back, then saved as it is now
      if (before?.importId) {
        await undo({ businessId, kind, importId: before.importId }).unwrap();
        set(s => ({ ...s, saved: { ...s.saved, [kind]: { sign: '', count: 0 } } }));
      }
      if (request.current.sign !== sign) request.current = { sign, id: newId() };
      const result = list.length
        ? await add({
            businessId,
            kind,
            input: {
              requestId: request.current.id,
              fileName: 'Setup',
              ratePer: 'day',
              rows: list,
              ...(kind === 'parties' && { balanceDate: todayKey() }),
            },
          }).unwrap()
        : undefined;
      // A party with several sites is several rows and one record
      const count = new Set(list.map(r => r.name?.trim().toLowerCase())).size;
      set(s => ({
        ...s,
        lists: { ...s.lists, [kind]: own },
        saved: { ...s.saved, [kind]: { importId: result?.importId, sign, count } },
      }));
      return true;
    } catch (err) {
      setError(getErrorMessage(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { rows, change, tell, save, saving, error };
}
