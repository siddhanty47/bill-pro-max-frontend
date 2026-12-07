import { useState, type FormEvent } from 'react';
import { Card, Field, Input, Textarea } from '../../ui';
import { DraftFooter, type DraftFormProps } from './draftParts';
import { draftText, setOptional } from './draftValues';
import styles from './DisplayBlocks.module.css';

/** "5", "" or a bad value as typed in the discount field. */
const discountError = (v: string): string | undefined => {
  if (!v.trim()) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? undefined : 'Enter 0 to 100';
};

/**
 * `generate_bill` as an editable form: party and agreement read-only; period, bill date,
 * discount and notes editable. Rules match the tool schema (end on or after start, 0-100%).
 */
export function BillDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const [start, setStart] = useState(draftText(values.periodStart));
  const [end, setEnd] = useState(draftText(values.periodEnd));
  const [billDate, setBillDate] = useState(draftText(values.billDate));
  const [discount, setDiscount] = useState(
    values.discountRate === undefined ? '' : String(values.discountRate)
  );
  const [notes, setNotes] = useState(draftText(values.notes));
  const [submitted, setSubmitted] = useState(false);

  const endError = !end
    ? 'Pick a date'
    : start && end < start
      ? 'End on or after the start'
      : undefined;
  const errors = {
    start: start ? undefined : 'Pick a date',
    end: endError,
    billDate: billDate ? undefined : 'Pick a date',
    discount: discountError(discount),
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const out: Record<string, unknown> = {
      ...values,
      periodStart: start,
      periodEnd: end,
      billDate,
    };
    if (discount.trim()) out.discountRate = Number(discount);
    else delete out.discountRate;
    setOptional(out, 'notes', notes);
    onSave(out);
  };

  const subtitle = [draftText(values.partyName), draftText(values.agreementId)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card title="New bill" subtitle={subtitle || undefined}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <div className={styles.draftRow}>
          <Field label="From" required error={show(errors.start)}>
            <Input type="date" value={start} onChange={e => setStart(e.target.value)} />
          </Field>
          <Field label="To" required error={show(errors.end)}>
            <Input type="date" value={end} onChange={e => setEnd(e.target.value)} />
          </Field>
        </div>
        <div className={styles.draftRow}>
          <Field label="Bill date" required error={show(errors.billDate)}>
            <Input type="date" value={billDate} onChange={e => setBillDate(e.target.value)} />
          </Field>
          <Field label="Discount %" error={show(errors.discount)}>
            <Input
              mono
              inputMode="decimal"
              value={discount}
              onChange={e => setDiscount(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea
            rows={2}
            value={notes}
            maxLength={1000}
            onChange={e => setNotes(e.target.value)}
          />
        </Field>
        <DraftFooter saveLabel="Generate bill" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}
