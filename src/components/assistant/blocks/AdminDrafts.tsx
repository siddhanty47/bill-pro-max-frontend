import { useState, type FormEvent } from 'react';
import { Card, Field, Input, Select, Textarea } from '../../ui';
import { creditNoteDeadlineSchema } from '../../../utils/financialYear';
import { hsnCodeSchema, sacCodeSchema } from '../../../utils/gstCodes';
import { DraftFooter, type DraftFormProps } from './draftParts';
import { draftText as text } from './draftValues';
import styles from './DisplayBlocks.module.css';

const numText = (v: unknown): string => (typeof v === 'number' ? String(v) : '');
const isMoney = (s: string): boolean =>
  s.trim() === '' || (Number.isFinite(Number(s)) && Number(s) >= 0);

const EMPLOYEE_TYPES: [string, string][] = [
  ['general', 'General'],
  ['worker', 'Worker'],
  ['operator', 'Operator'],
  ['supervisor', 'Supervisor'],
  ['transporter', 'Transporter'],
];

/** Put a trimmed text on `out` when filled, else drop the key */
function putText(out: Record<string, unknown>, key: string, value: string): void {
  if (value.trim()) out[key] = value.trim();
  else delete out[key];
}
/** Put a number on `out` when filled, else drop the key */
function putNumber(out: Record<string, unknown>, key: string, value: string): void {
  if (value.trim()) out[key] = Number(value);
  else delete out[key];
}

/**
 * `create_employee` / `update_employee` as a form ("Edit employee" when `employeeId` is set).
 * A transporter needs a vehicle number; the salary field follows the salary type.
 */
export function EmployeeDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const isEdit = typeof values.employeeId === 'string';
  const [form, setForm] = useState({
    name: text(values.name),
    type: text(values.type) || 'general',
    phone: text(values.phone),
    designation: text(values.designation),
    vehicleNumber: text(values.vehicleNumber),
    joiningDate: text(values.joiningDate),
    salaryType: text(values.salaryType),
    monthlySalary: numText(values.monthlySalary),
    dailyRate: numText(values.dailyRate),
    notes: text(values.notes),
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (key: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [key]: v }));
  const isTransporter = form.type === 'transporter';

  const errors = {
    name: form.name.trim() ? undefined : 'Enter a name',
    vehicleNumber:
      !isTransporter || form.vehicleNumber.trim() ? undefined : 'Enter the vehicle number',
    monthlySalary: isMoney(form.monthlySalary) ? undefined : 'Enter 0 or more',
    dailyRate: isMoney(form.dailyRate) ? undefined : 'Enter 0 or more',
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const out: Record<string, unknown> = { ...values, name: form.name.trim(), type: form.type };
    putText(out, 'phone', form.phone);
    putText(out, 'designation', form.designation);
    putText(out, 'vehicleNumber', isTransporter ? form.vehicleNumber : '');
    putText(out, 'joiningDate', form.joiningDate);
    putText(out, 'salaryType', form.salaryType);
    putNumber(out, 'monthlySalary', form.salaryType === 'monthly' ? form.monthlySalary : '');
    putNumber(out, 'dailyRate', form.salaryType === 'daily' ? form.dailyRate : '');
    putText(out, 'notes', form.notes);
    onSave(out);
  };

  return (
    <Card title={isEdit ? 'Edit employee' : 'New employee'}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <div className={styles.draftRow}>
          <Field label="Name" required error={show(errors.name)}>
            <Input value={form.name} maxLength={100} onChange={e => set('name')(e.target.value)} />
          </Field>
          <Field label="Type" required>
            <Select value={form.type} onChange={e => set('type')(e.target.value)}>
              {EMPLOYEE_TYPES.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className={styles.draftRow}>
          <Field label="Phone">
            <Input
              mono
              inputMode="tel"
              value={form.phone}
              maxLength={20}
              onChange={e => set('phone')(e.target.value)}
            />
          </Field>
          <Field label="Designation">
            <Input
              value={form.designation}
              maxLength={100}
              onChange={e => set('designation')(e.target.value)}
            />
          </Field>
        </div>
        {isTransporter && (
          <Field label="Vehicle" required error={show(errors.vehicleNumber)}>
            <Input
              mono
              value={form.vehicleNumber}
              maxLength={20}
              onChange={e => set('vehicleNumber')(e.target.value)}
            />
          </Field>
        )}
        <div className={styles.draftRow}>
          <Field label="Joining date">
            <Input
              type="date"
              value={form.joiningDate}
              onChange={e => set('joiningDate')(e.target.value)}
            />
          </Field>
          <Field label="Salary type">
            <Select value={form.salaryType} onChange={e => set('salaryType')(e.target.value)}>
              <option value="">Not set</option>
              <option value="monthly">Monthly</option>
              <option value="daily">Daily</option>
            </Select>
          </Field>
        </div>
        {form.salaryType === 'monthly' && (
          <Field label="Monthly salary" error={show(errors.monthlySalary)}>
            <Input
              mono
              inputMode="decimal"
              value={form.monthlySalary}
              onChange={e => set('monthlySalary')(e.target.value)}
            />
          </Field>
        )}
        {form.salaryType === 'daily' && (
          <Field label="Daily rate" error={show(errors.dailyRate)}>
            <Input
              mono
              inputMode="decimal"
              value={form.dailyRate}
              onChange={e => set('dailyRate')(e.target.value)}
            />
          </Field>
        )}
        <Field label="Notes">
          <Textarea
            rows={2}
            value={form.notes}
            maxLength={1000}
            onChange={e => set('notes')(e.target.value)}
          />
        </Field>
        <DraftFooter saveLabel="Save employee" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}

const TEXT_SETTINGS = [
  ['signatoryName', 'Signatory', 100],
  ['signatoryTitle', 'Signatory title', 100],
] as const;
const TERM_SETTINGS = [
  ['invoiceTerms', 'Invoice terms'],
  ['challanTerms', 'Challan terms'],
  ['quotationTerms', 'Quotation terms'],
] as const;
type SettingKey =
  | (typeof TEXT_SETTINGS)[number][0]
  | (typeof TERM_SETTINGS)[number][0]
  | 'creditNoteDeadline'
  | 'sacCode'
  | 'defaultHsnCode'
  | 'defaultPaymentDueDays';

/** A code's format error; blank is fine here (it leaves the setting as it is). */
const codeError = (schema: typeof sacCodeSchema, v: string): string | undefined =>
  v.trim() ? schema.safeParse(v).error?.issues[0].message : undefined;

/**
 * `update_business_settings` as a form. A setting the draft had and the user empties is sent as
 * '' (clears it); one the draft lacked is sent only when filled.
 */
export function BusinessSettingsDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const [form, setForm] = useState<Record<SettingKey, string>>({
    signatoryName: text(values.signatoryName),
    signatoryTitle: text(values.signatoryTitle),
    invoiceTerms: text(values.invoiceTerms),
    challanTerms: text(values.challanTerms),
    quotationTerms: text(values.quotationTerms),
    creditNoteDeadline: text(values.creditNoteDeadline),
    sacCode: text(values.sacCode),
    defaultHsnCode: text(values.defaultHsnCode),
    defaultPaymentDueDays: numText(values.defaultPaymentDueDays),
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (key: SettingKey) => (v: string) => setForm(f => ({ ...f, [key]: v }));

  const days = form.defaultPaymentDueDays.trim();
  const errors = {
    creditNoteDeadline:
      !form.creditNoteDeadline.trim() ||
      creditNoteDeadlineSchema.safeParse(form.creditNoteDeadline.trim()).success
        ? undefined
        : 'Use MM-DD, a real day like 11-30',
    sacCode: codeError(sacCodeSchema, form.sacCode),
    defaultHsnCode: codeError(hsnCodeSchema, form.defaultHsnCode),
    defaultPaymentDueDays:
      !days || (/^\d+$/.test(days) && Number(days) <= 365) ? undefined : 'Enter 0 to 365 days',
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const out: Record<string, unknown> = { ...values };
    (Object.keys(form) as SettingKey[]).forEach(k => {
      const v = form[k].trim();
      if (k === 'defaultPaymentDueDays') {
        if (v) out[k] = Number(v);
        else delete out[k];
      } else if (k === 'creditNoteDeadline' || k === 'sacCode' || k === 'defaultHsnCode') {
        if (v) out[k] = v;
        else delete out[k];
      } else if (v || k in values) {
        out[k] = v;
      }
    });
    onSave(out);
  };

  return (
    <Card title="Business settings">
      <form className={styles.draft} onSubmit={submit} noValidate>
        <div className={styles.draftRow}>
          {TEXT_SETTINGS.map(([k, label, max]) => (
            <Field key={k} label={label}>
              <Input value={form[k]} maxLength={max} onChange={e => set(k)(e.target.value)} />
            </Field>
          ))}
        </div>
        <div className={styles.draftRow}>
          <Field label="Credit-note deadline" error={show(errors.creditNoteDeadline)}>
            <Input
              mono
              placeholder="11-30"
              value={form.creditNoteDeadline}
              maxLength={5}
              onChange={e => set('creditNoteDeadline')(e.target.value)}
            />
          </Field>
          <Field label="Payment due (days)" error={show(errors.defaultPaymentDueDays)}>
            <Input
              mono
              inputMode="numeric"
              value={form.defaultPaymentDueDays}
              onChange={e => set('defaultPaymentDueDays')(e.target.value)}
            />
          </Field>
        </div>
        <div className={styles.draftRow}>
          <Field label="SAC (rental service)" error={show(errors.sacCode)}>
            <Input
              mono
              inputMode="numeric"
              value={form.sacCode}
              maxLength={6}
              onChange={e => set('sacCode')(e.target.value)}
            />
          </Field>
          <Field label="Default HSN (goods)" error={show(errors.defaultHsnCode)}>
            <Input
              mono
              inputMode="numeric"
              value={form.defaultHsnCode}
              maxLength={8}
              onChange={e => set('defaultHsnCode')(e.target.value)}
            />
          </Field>
        </div>
        {TERM_SETTINGS.map(([k, label]) => (
          <Field key={k} label={label}>
            <Textarea
              rows={2}
              value={form[k]}
              maxLength={2000}
              onChange={e => set(k)(e.target.value)}
            />
          </Field>
        ))}
        <DraftFooter saveLabel="Save settings" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}
