import { useState, type FormEvent } from 'react';
import { Card, Field, IconButton, Input, Textarea } from '../../ui';
import { DraftFooter, type DraftFormProps } from './draftParts';
import { draftText as text, setOptional } from './draftValues';
import styles from './DisplayBlocks.module.css';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * `update_party` as a form: code read-only; name, contact person and phone required; email,
 * GSTIN and notes optional (an empty one is sent as '' so a value can be cleared).
 */
export function PartyDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const [form, setForm] = useState({
    name: text(values.name),
    contactPerson: text(values.contactPerson),
    phone: text(values.phone),
    email: text(values.email),
    gstin: text(values.gstin),
    notes: text(values.notes),
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (key: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [key]: v }));

  const errors = {
    name: form.name.trim() ? undefined : 'Enter a name',
    contactPerson: form.contactPerson.trim() ? undefined : 'Enter a contact person',
    phone: form.phone.trim() ? undefined : 'Enter a phone number',
    email: !form.email.trim() || EMAIL.test(form.email.trim()) ? undefined : 'Enter a valid email',
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const out: Record<string, unknown> = { ...values };
    (Object.keys(form) as (keyof typeof form)[]).forEach(k => {
      const v = form[k].trim();
      // Keep a key the draft had (an emptied one clears it); add a new one only when filled
      if (v || k in values) out[k] = v;
    });
    onSave(out);
  };

  return (
    <Card title="Edit party" subtitle={text(values.code) || undefined}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <Field label="Name" required error={show(errors.name)}>
          <Input value={form.name} maxLength={100} onChange={e => set('name')(e.target.value)} />
        </Field>
        <div className={styles.draftRow}>
          <Field label="Contact person" required error={show(errors.contactPerson)}>
            <Input
              value={form.contactPerson}
              maxLength={100}
              onChange={e => set('contactPerson')(e.target.value)}
            />
          </Field>
          <Field label="Phone" required error={show(errors.phone)}>
            <Input
              mono
              inputMode="tel"
              value={form.phone}
              maxLength={20}
              onChange={e => set('phone')(e.target.value)}
            />
          </Field>
        </div>
        <div className={styles.draftRow}>
          <Field label="Email" error={show(errors.email)}>
            <Input type="email" value={form.email} onChange={e => set('email')(e.target.value)} />
          </Field>
          <Field label="GSTIN">
            <Input
              mono
              value={form.gstin}
              maxLength={20}
              onChange={e => set('gstin')(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea
            rows={2}
            value={form.notes}
            maxLength={1000}
            onChange={e => set('notes')(e.target.value)}
          />
        </Field>
        <DraftFooter saveLabel="Save party" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}

/** `add_site` as a form: address required; 2-digit state code and site code optional. */
export function SiteDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const [address, setAddress] = useState(text(values.address));
  const [stateCode, setStateCode] = useState(text(values.stateCode));
  const [code, setCode] = useState(text(values.code));
  const [submitted, setSubmitted] = useState(false);

  const errors = {
    address: address.trim() ? undefined : 'Enter the site address',
    stateCode: !stateCode.trim() || /^\d{2}$/.test(stateCode.trim()) ? undefined : 'Enter 2 digits',
  };
  const show = (e: string | undefined) => (submitted ? e : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    const out: Record<string, unknown> = { ...values, address: address.trim() };
    setOptional(out, 'stateCode', stateCode);
    setOptional(out, 'code', code);
    onSave(out);
  };

  return (
    <Card title="New site" subtitle={text(values.partyName) || undefined}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <Field label="Address" required error={show(errors.address)}>
          <Textarea
            rows={2}
            value={address}
            maxLength={500}
            onChange={e => setAddress(e.target.value)}
          />
        </Field>
        <div className={styles.draftRow}>
          <Field label="State code" error={show(errors.stateCode)}>
            <Input
              mono
              inputMode="numeric"
              value={stateCode}
              maxLength={2}
              onChange={e => setStateCode(e.target.value)}
            />
          </Field>
          <Field label="Site code">
            <Input mono value={code} maxLength={20} onChange={e => setCode(e.target.value)} />
          </Field>
        </div>
        <DraftFooter saveLabel="Add site" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}

interface RateLine {
  /** Every key the backend sent for the line (damage/short rates pass through). */
  raw: Record<string, unknown>;
  itemName: string;
  currentRate?: number;
  rate: string;
}

const RATE_ERROR = 'Enter 0 or more';
const validRate = (r: string): boolean =>
  r.trim() !== '' && Number.isFinite(Number(r)) && Number(r) >= 0;

/**
 * `change_agreement_rates` as a form: the effective date and one line per item with its
 * current rate (as a hint) and the new one; lines can be removed (the last one stays).
 */
export function RatesDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const [date, setDate] = useState(text(values.effectiveDate));
  const [lines, setLines] = useState<RateLine[]>(() =>
    (Array.isArray(values.rates) ? (values.rates as Record<string, unknown>[]) : []).map(r => ({
      raw: r,
      itemName: text(r.itemName) || 'Item',
      currentRate: typeof r.currentRate === 'number' ? r.currentRate : undefined,
      rate: r.ratePerDay === undefined ? '' : String(r.ratePerDay),
    }))
  );
  const [reason, setReason] = useState(text(values.reason));
  const [submitted, setSubmitted] = useState(false);

  const setRate = (index: number, rate: string) =>
    setLines(ls => ls.map((l, i) => (i === index ? { ...l, rate } : l)));
  const remove = (index: number) => setLines(ls => ls.filter((_, i) => i !== index));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!date || lines.some(l => !validRate(l.rate))) return;
    const out: Record<string, unknown> = {
      ...values,
      effectiveDate: date,
      rates: lines.map(l => ({ ...l.raw, ratePerDay: Number(l.rate) })),
    };
    setOptional(out, 'reason', reason);
    onSave(out);
  };

  const subtitle = [text(values.partyName), text(values.agreementId)].filter(Boolean).join(' · ');

  return (
    <Card title="Change rates" subtitle={subtitle || undefined}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        <Field label="From" required error={submitted && !date ? 'Pick a date' : undefined}>
          <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
        </Field>
        {lines.map((line, i) => (
          <Field
            key={text(line.raw.itemId) || i}
            label={line.itemName}
            hint={line.currentRate === undefined ? undefined : `Now ₹${line.currentRate} a day`}
            error={submitted && !validRate(line.rate) ? RATE_ERROR : undefined}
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
              aria-label={`New rate for ${line.itemName}`}
              value={line.rate}
              onChange={e => setRate(i, e.target.value)}
            />
          </Field>
        ))}
        <Field label="Reason">
          <Textarea
            rows={2}
            value={reason}
            maxLength={500}
            onChange={e => setReason(e.target.value)}
          />
        </Field>
        <DraftFooter saveLabel="Save rates" onCancel={onCancel} disabled={disabled} />
      </form>
    </Card>
  );
}
