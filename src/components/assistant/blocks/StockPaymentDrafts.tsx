import { useState, type FormEvent } from 'react';
import { Card, Field, Input, Select, Textarea } from '../../ui';
import { DraftFooter, type DraftFormProps } from './draftParts';
import { draftText as text, setOptional } from './draftValues';
import { itemHsnSchema } from '../../../utils/gstCodes';
import styles from './DisplayBlocks.module.css';

const numText = (v: unknown): string => (typeof v === 'number' ? String(v) : '');
const isAmount = (s: string): boolean => s.trim() !== '' && Number.isFinite(Number(s));

/** Put a number on `out` when the field is filled, else drop the key. */
function setNumber(out: Record<string, unknown>, key: string, value: string): void {
  if (value.trim()) out[key] = Number(value);
  else delete out[key];
}

/**
 * `create_inventory_item` / `update_inventory_item` as a form. A new item takes a starting
 * quantity; an edit has none (stock moves go through adjust_stock) and keeps its item id.
 */
export function InventoryItemDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const isEdit = typeof values.itemId === 'string';
  const [form, setForm] = useState({
    code: text(values.code),
    name: text(values.name),
    category: text(values.category),
    unit: text(values.unit) || 'pcs',
    totalQuantity: numText(values.totalQuantity),
    defaultRatePerDay: numText(values.defaultRatePerDay),
    damageRate: numText(values.damageRate),
    hsnCode: text(values.hsnCode),
    description: text(values.description),
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (key: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [key]: v }));

  const rateError = (s: string) =>
    !s.trim() || (isAmount(s) && Number(s) >= 0) ? undefined : 'Enter 0 or more';
  const errors = {
    code: form.code.trim() ? undefined : 'Enter a code',
    name: form.name.trim() ? undefined : 'Enter a name',
    category: form.category.trim() ? undefined : 'Enter a category',
    unit: form.unit.trim() ? undefined : 'Enter a unit',
    totalQuantity:
      isEdit || /^\d+$/.test(form.totalQuantity.trim())
        ? undefined
        : 'Enter a whole number of 0 or more',
    defaultRatePerDay: rateError(form.defaultRatePerDay),
    damageRate: rateError(form.damageRate),
    hsnCode: itemHsnSchema.safeParse(form.hsnCode).error?.issues[0].message,
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const out: Record<string, unknown> = {
      ...values,
      code: form.code.trim(),
      name: form.name.trim(),
      category: form.category.trim(),
      unit: form.unit.trim(),
    };
    if (!isEdit) out.totalQuantity = Number(form.totalQuantity);
    setNumber(out, 'defaultRatePerDay', form.defaultRatePerDay);
    setNumber(out, 'damageRate', form.damageRate);
    setOptional(out, 'hsnCode', form.hsnCode);
    // Cleared here or by the assistant: send '', or the save would keep the item's old code
    if (isEdit && 'hsnCode' in values && !out.hsnCode) out.hsnCode = '';
    setOptional(out, 'description', form.description);
    onSave(out);
  };

  return (
    <Card title={isEdit ? 'Edit item' : 'New item'}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <div className={styles.draftRow}>
          <Field label="Code" required error={show(errors.code)}>
            <Input
              mono
              value={form.code}
              maxLength={20}
              onChange={e => set('code')(e.target.value)}
            />
          </Field>
          <Field label="Name" required error={show(errors.name)}>
            <Input value={form.name} maxLength={100} onChange={e => set('name')(e.target.value)} />
          </Field>
        </div>
        <div className={styles.draftRow}>
          <Field label="Category" required error={show(errors.category)}>
            <Input
              value={form.category}
              maxLength={50}
              onChange={e => set('category')(e.target.value)}
            />
          </Field>
          <Field label="Unit" required error={show(errors.unit)}>
            <Input value={form.unit} maxLength={20} onChange={e => set('unit')(e.target.value)} />
          </Field>
        </div>
        {!isEdit && (
          <Field label="Quantity" required error={show(errors.totalQuantity)}>
            <Input
              mono
              inputMode="numeric"
              value={form.totalQuantity}
              onChange={e => set('totalQuantity')(e.target.value)}
            />
          </Field>
        )}
        <div className={styles.draftRow}>
          <Field label="Rate/day" error={show(errors.defaultRatePerDay)}>
            <Input
              mono
              inputMode="decimal"
              value={form.defaultRatePerDay}
              onChange={e => set('defaultRatePerDay')(e.target.value)}
            />
          </Field>
          <Field label="Damage rate" error={show(errors.damageRate)}>
            <Input
              mono
              inputMode="decimal"
              value={form.damageRate}
              onChange={e => set('damageRate')(e.target.value)}
            />
          </Field>
        </div>
        <Field
          label="HSN code"
          hint="Blank uses the business default."
          error={show(errors.hsnCode)}
        >
          <Input
            mono
            inputMode="numeric"
            maxLength={8}
            value={form.hsnCode}
            onChange={e => set('hsnCode')(e.target.value)}
          />
        </Field>
        <Field label="Description">
          <Textarea
            rows={2}
            value={form.description}
            maxLength={500}
            onChange={e => set('description')(e.target.value)}
          />
        </Field>
        <DraftFooter saveLabel="Save item" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}

/**
 * `record_payment` as a form: party and bill are fixed (named in the subtitle); amount, type,
 * method, date, reference and notes are editable.
 */
export function PaymentDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const [form, setForm] = useState({
    amount: numText(values.amount),
    type: text(values.type) || 'receivable',
    method: text(values.method) || 'cash',
    date: text(values.date),
    reference: text(values.reference),
    notes: text(values.notes),
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (key: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [key]: v }));

  const isPayout = form.type === 'payable';
  const errors = {
    amount:
      isAmount(form.amount) && Number(form.amount) > 0 ? undefined : 'Enter an amount above 0',
    date: form.date ? undefined : 'Pick a date',
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const out: Record<string, unknown> = {
      ...values,
      amount: Number(form.amount),
      method: form.method,
      type: form.type,
      date: form.date,
    };
    // A payout never links to a bill (the backend refuses one)
    if (isPayout) {
      delete out.billId;
      delete out.billNumber;
    }
    setOptional(out, 'reference', form.reference);
    setOptional(out, 'notes', form.notes);
    onSave(out);
  };

  const subtitle = [text(values.partyName), isPayout ? '' : text(values.billNumber)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card title="Record payment" subtitle={subtitle || undefined}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <div className={styles.draftRow}>
          <Field label="Amount" required error={show(errors.amount)}>
            <Input
              mono
              inputMode="decimal"
              value={form.amount}
              onChange={e => set('amount')(e.target.value)}
            />
          </Field>
          <Field label="Date" required error={show(errors.date)}>
            <Input type="date" value={form.date} onChange={e => set('date')(e.target.value)} />
          </Field>
        </div>
        <div className={styles.draftRow}>
          <Field label="Type" required>
            <Select value={form.type} onChange={e => set('type')(e.target.value)}>
              <option value="receivable">Received (from party)</option>
              <option value="payable">Paid out (to party)</option>
            </Select>
          </Field>
          <Field label="Method" required>
            <Select value={form.method} onChange={e => set('method')(e.target.value)}>
              <option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="upi">UPI</option>
              <option value="cheque">Cheque</option>
              <option value="other">Other</option>
            </Select>
          </Field>
        </div>
        <Field label="Reference">
          <Input
            mono
            value={form.reference}
            maxLength={100}
            onChange={e => set('reference')(e.target.value)}
          />
        </Field>
        <Field label="Notes">
          <Textarea
            rows={2}
            value={form.notes}
            maxLength={1000}
            onChange={e => set('notes')(e.target.value)}
          />
        </Field>
        <DraftFooter saveLabel="Save payment" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}
