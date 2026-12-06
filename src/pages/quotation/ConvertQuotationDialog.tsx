/**
 * @fileoverview "Mark active" dialog for an open quotation: pick the agreement start date and
 * convert through the change gate (dry run → impact dialog when billed months are touched →
 * real save). On a site with a live agreement it says which agreement is replaced, and it lists
 * the other open quotes on the site (they stay open). On success it opens the new agreement.
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConvertQuotationMutation } from '../../api/quotationApi';
import { useGetPartyQuery } from '../../api/partyApi';
import { isDryRunResult } from '../../api/changeGate';
import { getErrorMessage } from '../../api/baseApi';
import { useChangeGate } from '../../hooks/useChangeGate';
import { Field, FormDialog, Input, Notice, useToast } from '../../components/ui';
import { formatDate } from '../../utils/format';
import type { Quotation } from '../../types';
import styles from './ConvertQuotationDialog.module.css';

const FORM_ID = 'quotation-convert-form';

export interface ConvertQuotationDialogProps {
  businessId: string;
  quotation: Quotation;
  isOpen: boolean;
  onClose: () => void;
}

const sameCode = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function ConvertQuotationDialog({
  businessId,
  quotation,
  isOpen,
  onClose,
}: ConvertQuotationDialogProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const initialStart = quotation.startDate.slice(0, 10);
  const [startDate, setStartDate] = useState(initialStart);
  const [dateError, setDateError] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [convert] = useConvertQuotationMutation();
  const { run, dialog: gateDialog } = useChangeGate();

  // The live agreement the conversion hands over (only fetched when the site has one)
  const { data: party } = useGetPartyQuery(
    { businessId, partyId: quotation.partyId },
    { skip: !isOpen || !quotation.siteHasActiveAgreement }
  );
  const replaced = quotation.siteHasActiveAgreement
    ? party?.agreements.find(a => a.status === 'active' && sameCode(a.siteCode, quotation.siteCode))
    : undefined;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!startDate) {
      setDateError('Pick a start date');
      return;
    }
    setDateError(undefined);
    setError(undefined);
    setSaving(true);
    try {
      let agreementId: string | undefined;
      const saved = await run(async gate => {
        const result = await convert({
          businessId,
          id: quotation._id,
          data: { startDate },
          ...gate,
        }).unwrap();
        if (!isDryRunResult(result)) agreementId = result.agreementId;
        return result;
      });
      if (!saved) return;
      toast.show('Quotation marked active');
      onClose();
      if (agreementId) navigate(`/agreements/${agreementId}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const others = quotation.otherOpenQuotesOnSite;
  const replacedName = replaced
    ? `agreement ${replaced.agreementId}`
    : "the site's active agreement";
  const replaceText = `Replaces ${replacedName}${startDate ? ` from ${formatDate(startDate)}` : ''}`;

  return (
    <>
      <FormDialog
        isOpen={isOpen}
        onClose={onClose}
        title="Mark active"
        formId={FORM_ID}
        submitLabel="Mark active"
        isSaving={saving}
        isDirty={startDate !== initialStart}
        error={error}
      >
        <form id={FORM_ID} onSubmit={handleSubmit} noValidate className={styles.form}>
          <Field label="Start date" required error={dateError}>
            <Input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              disabled={saving}
            />
          </Field>
          {quotation.siteHasActiveAgreement && <Notice tone="warning">{replaceText}</Notice>}
          {others.length > 0 && (
            <Notice tone="info">
              {`Other open quotations on this site stay open: ${others.join(', ')}`}
            </Notice>
          )}
        </form>
      </FormDialog>
      {gateDialog}
    </>
  );
}
