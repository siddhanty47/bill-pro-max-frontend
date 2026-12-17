/**
 * Opens a page's create form from a `?new=<value>` link (home-screen shortcuts, docs/features/pwa.md).
 * Calls `onNew(value)` once, then removes `new` from the URL (replace, other params kept), so going
 * back or closing the dialog never reopens it.
 */
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useNewParam(onNew: (value: string) => void): void {
  const [params, setParams] = useSearchParams();
  const onNewRef = useRef(onNew);
  useEffect(() => {
    onNewRef.current = onNew;
  });

  const value = params.get('new');
  useEffect(() => {
    if (!value) return;
    onNewRef.current(value);
    setParams(
      prev => {
        const next = new URLSearchParams(prev);
        next.delete('new');
        return next;
      },
      { replace: true }
    );
  }, [value, setParams]);
}
