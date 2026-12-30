/**
 * @fileoverview The business page's section forms (one Edit per section)
 * @description Contact and address, billing settings and document text. Each is a short
 * form for a FormDialog: it takes `formId`, reports `onDirtyChange` and submits only the
 * fields it changed (`onSubmit(changes)`), so settings PATCHes never resend stale values.
 * Field rules mirror the backend `updateBusinessSchema`.
 */
import { useEffect } from 'react';
import { useForm, type DefaultValues, type FieldValues, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Business, BusinessSettings, UpdateBusinessInput } from '../../types';
import { Field, FormErrorSummary, Input, Textarea } from '../../components/ui';
import { FORM_MODE, focusFirstError } from '../../components/forms/formUx';
import { creditNoteDeadlineSchema } from '../../utils/financialYear';
import { DEFAULT_HSN, DEFAULT_SAC, hsnCodeSchema, sacCodeSchema } from '../../utils/gstCodes';
import { BILLING_CYCLES } from '../../components/forms/billingCycles';
import { FormChoice } from '../../components/forms/FormChoice';
import styles from './BusinessSectionForms.module.css';

export type SectionFormProps = {
  business: Business;
  formId: string;
  onSubmit: (changes: UpdateBusinessInput) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  isSaving?: boolean;
};

/** Keys whose value differs from the original (strings compared trimmed). */
function changed<T extends Record<string, unknown>>(next: T, prev: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    const a = next[key];
    const b = prev[key];
    const norm = (v: unknown) => (typeof v === 'string' ? v.trim() : (v ?? ''));
    if (norm(a) !== norm(b)) out[key] = (typeof a === 'string' ? a.trim() : a) as T[keyof T];
  }
  return out;
}

function useSectionForm<T extends FieldValues>(
  schema: z.ZodType<T>,
  defaults: DefaultValues<T>,
  onDirtyChange?: (dirty: boolean) => void
) {
  const form = useForm<T>({
    ...FORM_MODE,
    // zod 3/4 resolver generics do not line up with a generic T
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(schema as any) as any,
    defaultValues: defaults,
  });
  const { isDirty } = form.formState;
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  return form;
}

// ─── Contact and address ────────────────────────────────────────────

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Enter the business name').max(100),
  address: z.string().max(500),
  phone: z.string().max(20),
  email: z.string().trim().email('Enter a valid email').or(z.literal('')),
  gst: z.string().trim().max(20),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{5}\d{4}[A-Z])?$/, 'PAN looks like ABCDE1234F'),
  stateCode: z
    .string()
    .trim()
    .regex(/^(\d{2})?$/, 'State code is 2 digits, e.g. 27'),
});
type ContactValues = z.infer<typeof contactSchema>;

const CONTACT_LABELS = {
  name: 'Business name',
  address: 'Address',
  phone: 'Phone',
  email: 'Email',
  gst: 'GST',
  pan: 'PAN',
  stateCode: 'State code',
};

export function ContactForm({
  business,
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
}: SectionFormProps) {
  const defaults: ContactValues = {
    name: business.name,
    address: business.address ?? '',
    phone: business.phone ?? '',
    email: business.email ?? '',
    gst: business.gst ?? '',
    pan: business.pan ?? '',
    stateCode: business.stateCode ?? '',
  };
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, submitCount },
  } = useSectionForm(contactSchema, defaults, onDirtyChange);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(
        v => onSubmit(changed(v, defaults)),
        e => focusFirstError(e, setFocus)
      )}
    >
      <FormErrorSummary
        errors={errors}
        labels={CONTACT_LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <Field label="Business name" required error={errors.name?.message}>
        <Input autoComplete="organization" {...register('name')} disabled={isSaving} />
      </Field>
      <Field label="Address" error={errors.address?.message}>
        <Textarea
          rows={3}
          autoComplete="street-address"
          {...register('address')}
          disabled={isSaving}
        />
      </Field>
      <div className={styles.pair}>
        <Field label="Phone" error={errors.phone?.message}>
          <Input
            mono
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            {...register('phone')}
            disabled={isSaving}
          />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input
            type="email"
            inputMode="email"
            autoComplete="email"
            {...register('email')}
            disabled={isSaving}
          />
        </Field>
      </div>
      <div className={styles.triple}>
        <Field label="GST" error={errors.gst?.message}>
          <Input mono uppercase autoComplete="off" {...register('gst')} disabled={isSaving} />
        </Field>
        <Field
          label="PAN"
          hint="Left empty, it is read from your GSTIN."
          error={errors.pan?.message}
        >
          <Input mono uppercase autoComplete="off" {...register('pan')} disabled={isSaving} />
        </Field>
        <Field label="State code" error={errors.stateCode?.message}>
          <Input
            mono
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            {...register('stateCode')}
            disabled={isSaving}
          />
        </Field>
      </div>
    </form>
  );
}

// ─── Billing settings ───────────────────────────────────────────────

const percent = z.coerce
  .number({ message: 'Enter a number' })
  .min(0, 'Enter 0 to 100')
  .max(100, 'Enter 0 to 100');

const billingSchema = z.object({
  billingCycle: z.enum(['monthly', 'weekly', 'yearly']),
  currency: z.string().trim().length(3, 'Use a 3-letter code, e.g. INR'),
  defaultSgstRate: percent,
  defaultCgstRate: percent,
  defaultIgstRate: percent,
  defaultPaymentDueDays: z.coerce
    .number({ message: 'Enter a number' })
    .int('Whole days only')
    .min(0, 'Enter 0 to 365')
    .max(365, 'Enter 0 to 365'),
  creditNoteDeadline: creditNoteDeadlineSchema,
  sacCode: sacCodeSchema,
  defaultHsnCode: hsnCodeSchema,
});
type BillingValues = z.infer<typeof billingSchema>;

const BILLING_LABELS = {
  billingCycle: 'Billing cycle',
  currency: 'Currency',
  defaultSgstRate: 'Default SGST',
  defaultCgstRate: 'Default CGST',
  defaultIgstRate: 'Default IGST',
  defaultPaymentDueDays: 'Payment due days',
  creditNoteDeadline: 'Credit note deadline',
  sacCode: 'SAC (rental service)',
  defaultHsnCode: 'Default HSN (goods)',
};

export function BillingSettingsForm({
  business,
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
}: SectionFormProps) {
  const s = business.settings;
  const defaults: BillingValues = {
    billingCycle: s.billingCycle,
    currency: s.currency,
    defaultSgstRate: s.defaultSgstRate ?? 0,
    defaultCgstRate: s.defaultCgstRate ?? 0,
    defaultIgstRate: s.defaultIgstRate ?? 0,
    defaultPaymentDueDays: s.defaultPaymentDueDays ?? 15,
    creditNoteDeadline: s.creditNoteDeadline ?? '11-30',
    sacCode: s.sacCode ?? DEFAULT_SAC,
    defaultHsnCode: s.defaultHsnCode ?? DEFAULT_HSN,
  };
  const {
    control,
    register,
    handleSubmit,
    setFocus,
    formState: { errors, submitCount },
  } = useSectionForm(billingSchema, defaults, onDirtyChange);

  const percent = (name: Path<BillingValues>, label: string) => (
    <Field label={label} error={errors[name as keyof BillingValues]?.message}>
      <Input
        mono
        type="number"
        inputMode="decimal"
        step="any"
        suffix="%"
        {...register(name)}
        disabled={isSaving}
      />
    </Field>
  );

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(
        v => {
          const settings = changed(v, defaults) as Partial<BusinessSettings>;
          return onSubmit(Object.keys(settings).length ? { settings } : {});
        },
        e => focusFirstError(e, setFocus)
      )}
    >
      <FormErrorSummary
        errors={errors}
        labels={BILLING_LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <div className={styles.pair}>
        <Field label="Billing cycle">
          <FormChoice
            control={control}
            name="billingCycle"
            options={BILLING_CYCLES}
            disabled={isSaving}
          />
        </Field>
        <Field label="Currency" error={errors.currency?.message}>
          <Input mono uppercase maxLength={3} {...register('currency')} disabled={isSaving} />
        </Field>
      </div>
      <div className={styles.triple}>
        {percent('defaultSgstRate', 'Default SGST')}
        {percent('defaultCgstRate', 'Default CGST')}
        {percent('defaultIgstRate', 'Default IGST')}
      </div>
      <div className={styles.pair}>
        <Field label="Payment due" error={errors.defaultPaymentDueDays?.message}>
          <Input stepper suffix="days" {...register('defaultPaymentDueDays')} disabled={isSaving} />
        </Field>
        <Field
          label="Credit note deadline"
          hint="MM-DD after the year's end; credit notes are refused after it. Default 11-30."
          error={errors.creditNoteDeadline?.message}
        >
          <Input
            mono
            inputMode="numeric"
            placeholder="11-30"
            {...register('creditNoteDeadline')}
            disabled={isSaving}
          />
        </Field>
      </div>
      <div className={styles.pair}>
        <Field
          label="SAC (rental service)"
          hint="Printed on new bills. Bills already issued keep their code."
          error={errors.sacCode?.message}
        >
          <Input
            mono
            inputMode="numeric"
            maxLength={6}
            {...register('sacCode')}
            disabled={isSaving}
          />
        </Field>
        <Field
          label="Default HSN (goods)"
          hint="Printed on challans for items without their own HSN."
          error={errors.defaultHsnCode?.message}
        >
          <Input
            mono
            inputMode="numeric"
            maxLength={8}
            {...register('defaultHsnCode')}
            disabled={isSaving}
          />
        </Field>
      </div>
    </form>
  );
}

// ─── Document text ──────────────────────────────────────────────────

const docSchema = z.object({
  invoiceTerms: z.string().max(2000),
  challanTerms: z.string().max(2000),
  quotationTerms: z.string().max(2000),
  signatoryName: z.string().max(100),
  signatoryTitle: z.string().max(100),
});
type DocValues = z.infer<typeof docSchema>;

const DOC_LABELS = {
  invoiceTerms: 'Invoice terms',
  challanTerms: 'Challan terms',
  quotationTerms: 'Quotation terms',
  signatoryName: 'Signatory name',
  signatoryTitle: 'Signatory title',
};

export function DocumentTextForm({
  business,
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
}: SectionFormProps) {
  const s = business.settings;
  const defaults: DocValues = {
    invoiceTerms: s.invoiceTerms ?? '',
    challanTerms: s.challanTerms ?? '',
    quotationTerms: s.quotationTerms ?? '',
    signatoryName: s.signatoryName ?? '',
    signatoryTitle: s.signatoryTitle ?? '',
  };
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, submitCount },
  } = useSectionForm(docSchema, defaults, onDirtyChange);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(
        v => {
          const settings = changed(v, defaults) as Partial<BusinessSettings>;
          return onSubmit(Object.keys(settings).length ? { settings } : {});
        },
        e => focusFirstError(e, setFocus)
      )}
    >
      <FormErrorSummary
        errors={errors}
        labels={DOC_LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <Field
        label="Invoice terms"
        hint="One per line. Printed on invoices and credit/debit notes."
        error={errors.invoiceTerms?.message}
      >
        <Textarea rows={4} {...register('invoiceTerms')} disabled={isSaving} />
      </Field>
      <Field
        label="Challan terms"
        hint="One per line. Printed on delivery and return challans."
        error={errors.challanTerms?.message}
      >
        <Textarea rows={4} {...register('challanTerms')} disabled={isSaving} />
      </Field>
      <Field
        label="Quotation terms"
        hint="One per line. Printed on quotation PDFs."
        error={errors.quotationTerms?.message}
      >
        <Textarea rows={4} {...register('quotationTerms')} disabled={isSaving} />
      </Field>
      <div className={styles.pair}>
        <Field
          label="Signatory name"
          hint="Printed in the signature box."
          error={errors.signatoryName?.message}
        >
          <Input autoComplete="name" {...register('signatoryName')} disabled={isSaving} />
        </Field>
        <Field
          label="Signatory title"
          hint='Empty prints "Authorised Signatory".'
          error={errors.signatoryTitle?.message}
        >
          <Input {...register('signatoryTitle')} disabled={isSaving} />
        </Field>
      </div>
    </form>
  );
}
