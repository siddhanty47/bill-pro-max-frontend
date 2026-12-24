/**
 * @fileoverview Desktop popover for the date and month pickers
 * @description Portalled, placed under the field with `placePanel` (flipped
 * above when there is no room), closed by Escape (focus back to the field), a
 * press outside the field and the panel, or focus moving outside both. Escape is marked handled so a
 * Modal underneath stays open.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { placePanel } from '../placePanel';
import styles from './PickerPopover.module.css';

export type PickerPopoverProps = {
  /** The field the panel drops from. */
  anchor: RefObject<HTMLElement | null>;
  label: string;
  /** `refocus` is true for Escape: focus goes back to the field. */
  onClose: (refocus: boolean) => void;
  children: ReactNode;
};

export function PickerPopover({ anchor, label, onClose, children }: PickerPopoverProps) {
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useLayoutEffect(() => {
    const place = () => {
      if (panel.current && anchor.current) placePanel(panel.current, anchor.current, 'start');
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor]);

  useEffect(() => {
    const onPress = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) {
        onCloseRef.current(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onCloseRef.current(true);
    };
    const onFocus = (e: FocusEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) {
        onCloseRef.current(false);
      }
    };
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [anchor]);

  return createPortal(
    <div ref={panel} role="dialog" aria-label={label} className={styles.popover}>
      {children}
    </div>,
    document.body
  );
}
