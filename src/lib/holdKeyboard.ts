/**
 * @fileoverview Open the phone keyboard from a tap
 * @description iOS shows the keyboard only when a text field is focused during the tap itself, and
 * a page opened by that tap renders its field a moment too late. Call this in the tap handler: it
 * focuses an invisible field at once, so the keyboard comes up, and it stays up when the real field
 * takes the focus. The stand-in removes itself then, or after a second if nothing takes over.
 */
import styles from './holdKeyboard.module.css';

const GIVE_UP_MS = 1000;

export function holdKeyboard(): void {
  const field = document.createElement('input');
  field.className = styles.field;
  field.tabIndex = -1;
  field.autocomplete = 'off';
  field.setAttribute('aria-hidden', 'true');
  // A search field, so the keyboard doesn't change its layout at the hand-over.
  field.type = 'search';
  field.enterKeyHint = 'search';
  document.body.append(field);
  field.focus({ preventScroll: true });

  const giveUp = window.setTimeout(() => field.remove(), GIVE_UP_MS);
  field.addEventListener(
    'blur',
    () => {
      window.clearTimeout(giveUp);
      // `blur` also fires while the field is being removed.
      if (field.isConnected) queueMicrotask(() => field.remove());
    },
    { once: true }
  );
}
