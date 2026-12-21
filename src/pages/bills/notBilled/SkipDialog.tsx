/**
 * @file Skip dialog
 * @description Set a site aside from the Not billed list for one month, with a reason.
 */

import { useState, type FormEvent } from 'react';
import { useSkipNotBilledMutation } from '../../../api/billApi';
import { getErrorMessage } from '../../../api/baseApi';
import { Field, FormDialog, Textarea } from '../../../components/ui';
import type { NotBilledRow } from '../../../types';
import { monthLabel } from './notBilledFormat';

const FORM_ID = 'not-billed-skip-form';

export function SkipDialog({
  businessId,
  month,
  row,
  onClose,
}: {
  businessId: string;
  month: string;
  /** The row being skipped; null keeps the dialog closed */
  row: NotBilledRow | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | undefined>();
  const [skip, { isLoading }] = useSkipNotBilledMutation();
  const [openFor, setOpenFor] = useState<NotBilledRow | null>(null);
  // A new row starts with a blank form
  if (row !== openFor) {
    setOpenFor(row);
    setReason('');
    setError(undefined);
    setServerError(undefined);
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!row) return;
    const text = reason.trim();
    if (!text) {
      setError('Give a reason');
      return;
    }
    try {
      await skip({
        businessId,
        data: { partyId: row.partyId, agreementId: row.agreementId, month, reason: text },
      }).unwrap();
      onClose();
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      isOpen={row !== null}
      onClose={onClose}
      title={row ? `Skip ${row.partyName} · ${row.siteCode} for ${monthLabel(month)}` : ''}
      formId={FORM_ID}
      submitLabel="Skip"
      isSaving={isLoading}
      isDirty={reason.trim() !== ''}
      error={serverError}
    >
      <form id={FORM_ID} onSubmit={submit} noValidate>
        <Field label="Reason" required error={error}>
          <Textarea
            rows={3}
            maxLength={200}
            value={reason}
            onChange={e => {
              setReason(e.target.value);
              setError(undefined);
            }}
            placeholder="Billed by hand, site idle…"
          />
        </Field>
      </form>
    </FormDialog>
  );
}
