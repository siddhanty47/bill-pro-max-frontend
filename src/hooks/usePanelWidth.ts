/**
 * @fileoverview Panel width kept in localStorage
 * @description `usePanelWidth(key, { defaultValue, min, max })` reads the saved width once,
 * clamps it (a non-number falls back to the default) and saves every change. A key like
 * `bpm.aiMode.widths#history` stores the width as one field of a shared JSON object, so a
 * layout's widths live together. `useCssVarWidth` applies a width as a CSS custom property
 * on an element, because inline `style={}` is not allowed in components.
 */
import { useCallback, useLayoutEffect, useState, type RefObject } from 'react';

export interface PanelWidthOptions {
  defaultValue: number;
  min: number;
  max: number;
}

function split(key: string): [string, string | null] {
  const i = key.indexOf('#');
  return i === -1 ? [key, null] : [key.slice(0, i), key.slice(i + 1)];
}

function readObject(storageKey: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function readStored(key: string): unknown {
  const [storageKey, field] = split(key);
  try {
    if (field) return readObject(storageKey)[field];
    const raw = localStorage.getItem(storageKey);
    return raw === null ? undefined : Number(raw);
  } catch {
    return undefined;
  }
}

function writeStored(key: string, px: number): void {
  const [storageKey, field] = split(key);
  try {
    if (field) {
      localStorage.setItem(storageKey, JSON.stringify({ ...readObject(storageKey), [field]: px }));
    } else {
      localStorage.setItem(storageKey, String(px));
    }
  } catch {
    /* storage full or blocked: the width still applies for this session */
  }
}

export function usePanelWidth(
  key: string,
  { defaultValue, min, max }: PanelWidthOptions
): [number, (px: number) => void] {
  const clamp = useCallback(
    (px: number) => Math.min(max, Math.max(min, Math.round(px))),
    [min, max]
  );
  const [width, setWidth] = useState(() => {
    const stored = readStored(key);
    return typeof stored === 'number' && Number.isFinite(stored) ? clamp(stored) : defaultValue;
  });
  const update = useCallback(
    (px: number) => {
      const next = clamp(px);
      setWidth(next);
      writeStored(key, next);
    },
    [clamp, key]
  );
  return [width, update];
}

/** Sets `name` (e.g. `--assistant-panel-w`) to `px` on the element. */
export function useCssVarWidth(ref: RefObject<HTMLElement | null>, name: string, px: number): void {
  useLayoutEffect(() => {
    ref.current?.style.setProperty(name, `${px}px`);
  }, [ref, name, px]);
}
