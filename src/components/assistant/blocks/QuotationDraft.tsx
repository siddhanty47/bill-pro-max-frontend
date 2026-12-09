import { useState, type FormEvent } from 'react';
import { Card, Field, IconButton, Input, Select, Textarea } from '../../ui';
import { DraftFooter, type DraftFormProps } from './draftParts';
import { draftText as text } from './draftValues';
import styles from './DisplayBlocks.module.css';

const MONEY_ERROR = 'Enter 0 or more';
const isMoney = (s: string): boolean =>
  s.trim() === '' || (Number.isFinite(Number(s)) && Number(s) >= 0);
const numText = (v: unknown): string => (typeof v === 'number' ? String(v) : '');

interface QuoteLine {
  itemId: string;
  itemName: string;
  rate: string;
  damage: string;
  short: string;
}

const TERM_MONEY = [
  ['securityDeposit', 'Security deposit'],
  ['deliveryCartage', 'Delivery cartage'],
  ['returnCartage', 'Return cartage'],
] as const;
type MoneyKey = (typeof TERM_MONEY)[number][0];

/**
 * `create_quotation` / `update_quotation` as a form ("Edit quotation" when `quotationId` is
 * set). Party and site are read-only; start, validity, terms and each line's daily, damage and
 * short rate are editable, and a line can be removed. Save sends the full line list with
 * `replaceRates` so a removed line is dropped.
 */
export function QuotationDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const isEdit = typeof values.quotationId === 'string';
  const [form, setForm] = useState({
    startDate: text(values.startDate),
    validUntil: text(values.validUntil),
    billingCycle: text(values.billingCycle) || 'monthly',
    paymentDueDays: numText(values.paymentDueDays),
    securityDeposit: numText(values.securityDeposit),
    deliveryCartage: numText(values.deliveryCartage),
    returnCartage: numText(values.returnCartage),
    notes: text(values.notes),
  });
  const [lines, setLines] = useState<QuoteLine[]>(() =>
    (Array.isArray(values.rates) ? (values.rates as Record<string, unknown>[]) : []).map(r => ({
      itemId: text(r.itemId),
      itemName: text(r.itemName) || 'Item',
      rate: numText(r.ratePerDay),
      damage: numText(r.damageRate),
      short: numText(r.shortRate),
    }))
  );
  const [submitted, setSubmitted] = useState(false);
  const set = (key: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [key]: v }));
  const setLine = (index: number, key: 'rate' | 'damage' | 'short', v: string) =>
    setLines(ls => ls.map((l, i) => (i === index ? { ...l, [key]: v } : l)));
  const remove = (index: number) => setLines(ls => ls.filter((_, i) => i !== index));

  const days = Number(form.paymentDueDays);
  const errors = {
    startDate: form.startDate ? undefined : 'Pick a date',
    validUntil: !isEdit || form.validUntil ? undefined : 'Pick a date',
    paymentDueDays:
      form.paymentDueDays.trim() && Number.isInteger(days) && days >= 0 && days <= 365
        ? undefined
        : 'Enter 0 to 365 days',
    ...Object.fromEntries(TERM_MONEY.map(([k]) => [k, isMoney(form[k]) ? undefined : MONEY_ERROR])),
  } as Record<string, string | undefined>;
  const lineError = (l: QuoteLine, key: 'rate' | 'damage' | 'short'): string | undefined => {
    if (key === 'rate' && !l.rate.trim()) return MONEY_ERROR;
    return isMoney(l[key]) ? undefined : MONEY_ERROR;
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const lineBad = lines.some(l =>
      (['rate', 'damage', 'short'] as const).some(k => lineError(l, k))
    );
    if (Object.values(errors).some(Boolean) || lineBad) return;
    const out: Record<string, unknown> = {
      ...values,
      startDate: form.startDate,
      billingCycle: form.billingCycle,
      paymentDueDays: days,
      rates: lines.map(l => ({
        itemId: l.itemId,
        itemName: l.itemName,
        ratePerDay: Number(l.rate),
        ...(l.damage.trim() ? { damageRate: Number(l.damage) } : {}),
        ...(l.short.trim() ? { shortRate: Number(l.short) } : {}),
      })),
      replaceRates: true,
    };
    if (form.validUntil) out.validUntil = form.validUntil;
    else delete out.validUntil;
    for (const [k] of TERM_MONEY) {
      const v: string = form[k as MoneyKey];
      if (v.trim()) out[k] = Number(v);
      else delete out[k];
    }
    // An emptied note the draft had is sent as '' so it is cleared
    if (form.notes.trim()) out.notes = form.notes.trim();
    else if (text(values.notes)) out.notes = '';
    else delete out.notes;
    onSave(out);
  };

  const subtitle = [text(values.quotationNumber), text(values.partyName), text(values.siteCode)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card title={isEdit ? 'Edit quotation' : 'New quotation'} subtitle={subtitle || undefined}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <div className={styles.draftRow}>
          <Field label="Start" required error={show(errors.startDate)}>
            <Input
              type="date"
              value={form.startDate}
              onChange={e => set('startDate')(e.target.value)}
            />
          </Field>
          <Field
            label="Valid until"
            required={isEdit}
            hint={isEdit ? undefined : '30 days when empty'}
            error={show(errors.validUntil)}
          >
            <Input
              type="date"
              value={form.validUntil}
              onChange={e => set('validUntil')(e.target.value)}
            />
          </Field>
        </div>
        <div className={styles.draftRow}>
          <Field label="Billing" required>
            <Select value={form.billingCycle} onChange={e => set('billingCycle')(e.target.value)}>
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
              <option value="yearly">Yearly</option>
            </Select>
          </Field>
          <Field label="Payment due days" required error={show(errors.paymentDueDays)}>
            <Input
              mono
              inputMode="numeric"
              value={form.paymentDueDays}
              onChange={e => set('paymentDueDays')(e.target.value)}
            />
          </Field>
        </div>
        <div className={styles.draftRow}>
          {TERM_MONEY.map(([k, label]) => (
            <Field key={k} label={label} error={show(errors[k])}>
              <Input
                mono
                inputMode="decimal"
                value={form[k]}
                onChange={e => set(k)(e.target.value)}
              />
            </Field>
          ))}
        </div>
        {lines.map((line, i) => (
          <div key={line.itemId || i} className={styles.draftRow}>
            <Field
              label={line.itemName}
              required
              error={show(lineError(line, 'rate'))}
              labelAction={
                <IconButton
                  icon="close"
                  size="sm"
                  label={`Remove ${line.itemName}`}
                  onClick={() => remove(i)}
                  disabled={disabled || lines.length === 1}
                />
              }
            >
              <Input
                mono
                inputMode="decimal"
                aria-label={`Rate a day for ${line.itemName}`}
                value={line.rate}
                onChange={e => setLine(i, 'rate', e.target.value)}
              />
            </Field>
            <Field label="Damage" error={show(lineError(line, 'damage'))}>
              <Input
                mono
                inputMode="decimal"
                aria-label={`Damage rate for ${line.itemName}`}
                value={line.damage}
                onChange={e => setLine(i, 'damage', e.target.value)}
              />
            </Field>
            <Field label="Short" error={show(lineError(line, 'short'))}>
              <Input
                mono
                inputMode="decimal"
                aria-label={`Short rate for ${line.itemName}`}
                value={line.short}
                onChange={e => setLine(i, 'short', e.target.value)}
              />
            </Field>
          </div>
        ))}
        <Field label="Notes">
          <Textarea
            rows={2}
            value={form.notes}
            maxLength={1000}
            onChange={e => set('notes')(e.target.value)}
          />
        </Field>
        <DraftFooter saveLabel="Save quotation" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}
