/**
 * @file ResizeHandle
 * @description A draggable vertical bar that resizes the panel beside it. Controlled:
 * the owner keeps the width (usually via `usePanelWidth`) and applies it. Pointer drag
 * (captured, so moves over an iframe are not lost), arrow keys (16px, Shift 64px),
 * Home/End for min/max, Enter or double-click for the default. Hidden on phones.
 */
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import styles from './ResizeHandle.module.css';

export interface ResizeHandleProps {
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  onChange: (px: number) => void;
  /** Side of the resized panel the bar sits on: 'left' means dragging left grows it. */
  edge: 'left' | 'right';
  /** Accessible name, e.g. "Resize assistant". */
  label: string;
  className?: string;
}

const STEP = 16;
const BIG_STEP = 64;

export function ResizeHandle({
  value,
  min,
  max,
  defaultValue,
  onChange,
  edge,
  label,
  className,
}: ResizeHandleProps) {
  const drag = useRef<{ startX: number; startValue: number } | null>(null);
  const clamp = (px: number) => Math.min(max, Math.max(min, Math.round(px)));
  // Growing direction on the x axis: a bar on the panel's left grows it when moved left.
  const sign = edge === 'left' ? -1 : 1;

  const stop = () => {
    drag.current = null;
    delete document.body.dataset.resizing;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { startX: e.clientX, startValue: value };
    document.body.dataset.resizing = 'true';
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onChange(clamp(drag.current.startValue + sign * (e.clientX - drag.current.startX)));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? BIG_STEP : STEP;
    let next: number | null = null;
    if (e.key === 'ArrowLeft') next = value - sign * step;
    else if (e.key === 'ArrowRight') next = value + sign * step;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    else if (e.key === 'Enter') next = defaultValue;
    if (next === null) return;
    e.preventDefault();
    onChange(clamp(next));
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      className={`${styles.handle} ${className ?? ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={onKeyDown}
      onDoubleClick={() => onChange(clamp(defaultValue))}
    />
  );
}
