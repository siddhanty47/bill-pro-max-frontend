/**
 * Opens a page's create form from a `?new=<value>` link (home-screen shortcuts, docs/features/pwa.md).
 * Calls `onNew(value)` once, then removes `new` from the URL (replace, other params kept), so going
 * back or closing the dialog never reopens it. With `enabled: false` (a form is already open) the
 * param is dropped without calling `onNew`, so typed data is never replaced.
 */
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useNewParam(
  onNew: (value: string) => void,
  { enabled = true }: { enabled?: boolean } = {}
): void {
  const [params, setParams] = useSearchParams();
  const onNewRef = useRef(onNew);
  const enabledRef = useRef(enabled);
  useEffect(() => {
    onNewRef.current = onNew;
    enabledRef.current = enabled;
  });

  const value = params.get('new');
  useEffect(() => {
    if (!value) return;
    if (enabledRef.current) onNewRef.current(value);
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
