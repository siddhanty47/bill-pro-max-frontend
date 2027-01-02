/**
 * FormDialog: the one wrapper for every create/edit form.
 *
 * A `size="form"` Modal (full screen on phones) whose footer is pinned: Cancel and a
 * specific Save ("Save party"). Save is a `type="submit"` button bound to the form by
 * `formId`, so the form itself renders no actions. Any close request (Cancel, ✕,
 * Escape, backdrop) on a dirty form asks "Discard changes?" in a window of its own first;
 * while saving, closing is ignored.
 */
import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Modal, type ModalVariant } from './Modal';
import { Notice } from './Notice';
import styles from './FormDialog.module.css';

export type FormDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  /** `id` of the `<form>` inside */
  formId: string;
  /** Specific verb + noun: "Save party", "Create challan" */
  submitLabel: string;
  isSaving?: boolean;
  /** Usually React Hook Form's `formState.isDirty` */
  isDirty?: boolean;
  /** Error for the whole form; pinned above the buttons, so it shows wherever the form is scrolled */
  error?: string;
  /** Colour-coded header, e.g. delivery / return challans */
  variant?: ModalVariant;
  /** In a run of forms: adds "Skip", which leaves this one unsaved (a dirty form asks first) */
  onSkip?: () => void;
  children: ReactNode;
};

export function FormDialog({
  isOpen,
  onClose,
  title,
  formId,
  submitLabel,
  isSaving = false,
  isDirty = false,
  error,
  variant,
  onSkip,
  children,
}: FormDialogProps) {
  // What "Discard" goes on to do (close or skip), while it is being asked
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [wasOpen, setWasOpen] = useState(isOpen);
  // Closing (from anywhere) drops a pending "Discard changes?" for the next open.
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (!isOpen) setPending(null);
  }

  const leave = (go: () => void) => {
    if (isSaving) return;
    if (isDirty) setPending(() => go);
    else go();
  };
  const requestClose = () => leave(onClose);

  const actions = (
    <>
      <Button onClick={requestClose} disabled={isSaving}>
        Cancel
      </Button>
      {onSkip && (
        <Button onClick={() => leave(onSkip)} disabled={isSaving}>
          Skip
        </Button>
      )}
      <Button
        variant="primary"
        type="submit"
        form={formId}
        loading={isSaving}
        aria-busy={isSaving || undefined}
      >
        {submitLabel}
      </Button>
    </>
  );

  const footer = (
    <>
      {error && (
        <Notice tone="danger" className={styles.error}>
          {error}
        </Notice>
      )}
      {actions}
    </>
  );

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={requestClose}
        title={title}
        size="form"
        variant={variant}
        footer={footer}
      >
        {children}
      </Modal>
      <Modal
        isOpen={isOpen && pending !== null}
        onClose={() => setPending(null)}
        title="Discard changes?"
        size="ask"
        footer={
          <>
            <Button onClick={() => setPending(null)}>Keep editing</Button>
            <Button
              variant="danger"
              onClick={() => {
                setPending(null);
                pending?.();
              }}
            >
              Discard
            </Button>
          </>
        }
      >
        <p className={styles.question}>What you filled in will be lost.</p>
      </Modal>
    </>
  );
}
