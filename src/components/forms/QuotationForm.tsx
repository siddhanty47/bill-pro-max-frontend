/**
 * @fileoverview Quotation form (create / edit)
 * @description Party + site (an existing site, a new site for the party, or on create a brand
 * new party with its site), dates, commercial terms, quoted items (category ticks + per-row
 * remove, rate/damage/short via `RateRowFields`), printed T&C and internal notes. Validation
 * mirrors backend `createQuotationSchema` / `updateQuotationSchema`. On edit only the changed
 * fields are sent; an edit with no changes submits `{}` (the caller skips the request).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  BusinessSettings,
  CreateQuotationInput,
  Inventory,
  Party,
  Quotation,
  QuotationRate,
  UpdateQuotationInput,
} from '../../types';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import {
  Button,
  Checkbox,
  Field,
  Fieldset,
  FormErrorSummary,
  IconButton,
  Input,
  Notice,
  Select,
  Table,
  TBody,
  THead,
  Td,
  Textarea,
  Th,
  Tr,
} from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { RateRowFields } from './RateRowFields';
import { defaultLossRates } from '../../utils/lossRates';
import { QUOTE_VALID_DAYS, addDaysIso, defaultQuotationTerms } from '../../utils/quotationTerms';
import { todayIso } from '../../reports/params';
import styles from './QuotationForm.module.css';
import { FormDateInput } from './FormDateInput';

/** Site select value that reveals the new-site fields */
const NEW_SITE = '__new__';
const STATE_CODE = /^[0-9]{2}$/;

const money = z.number('Enter a number').min(0, 'Cannot be negative');

const quotationSchema = z
  .object({
    partyMode: z.enum(['existing', 'new']),
    partyId: z.string(),
    siteCode: z.string(),
    newSiteAddress: z.string().max(500),
    newSiteStateCode: z.string(),
    partyName: z.string().max(100),
    contactPerson: z.string().max(100),
    phone: z.string().max(20),
    email: z.string(),
    gst: z.string().max(20),
    address: z.string().max(500),
    stateCode: z.string(),
    quoteDate: z.string(),
    validUntil: z.string(),
    startDate: z.string().min(1, 'Proposed start date is required'),
    billingCycle: z.enum(['monthly', 'weekly', 'yearly']),
    paymentDueDays: z.number('Enter a number').int().min(0).max(365),
    securityDeposit: money,
    deliveryCartage: money,
    returnCartage: money,
    loadingCharge: money,
    unloadingCharge: money,
    rates: z
      .array(
        z.object({
          itemId: z.string().min(1),
          ratePerDay: z.number('Enter a rate').min(0, 'Rate must be positive'),
          damageRate: money,
          shortRate: money,
        })
      )
      .max(200, 'A quote can have at most 200 items'),
    termsText: z.string().max(2000, 'Keep the terms under 2000 characters'),
    notes: z.string().max(1000, 'Keep the notes under 1000 characters'),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.partyMode === 'existing') {
      if (!v.partyId) issue('partyId', 'Select a party');
      else if (!v.siteCode) issue('siteCode', 'Select a site');
      if (v.siteCode === NEW_SITE) {
        if (!v.newSiteAddress.trim()) issue('newSiteAddress', 'Site address is required');
        if (v.newSiteStateCode && !STATE_CODE.test(v.newSiteStateCode))
          issue('newSiteStateCode', 'State code must be 2 digits');
      }
    } else {
      if (!v.partyName.trim()) issue('partyName', 'Party name is required');
      if (!v.contactPerson.trim()) issue('contactPerson', 'Contact person is required');
      if (!v.phone.trim()) issue('phone', 'Phone is required');
      if (v.email && !z.email().safeParse(v.email).success) issue('email', 'Enter a valid email');
      if (!v.newSiteAddress.trim()) issue('newSiteAddress', 'Site address is required');
      if (v.stateCode && !STATE_CODE.test(v.stateCode))
        issue('stateCode', 'State code must be 2 digits');
    }
    if (v.rates.length === 0) issue('rates', 'Add at least one item');
    if (v.quoteDate && v.validUntil && v.validUntil < v.quoteDate)
      issue('validUntil', 'Valid until cannot be before the quote date');
  });

type FormValues = z.infer<typeof quotationSchema>;

const LABELS: Record<string, string> = {
  partyId: 'Party',
  siteCode: 'Site',
  newSiteAddress: 'Site address',
  newSiteStateCode: 'Site state code',
  partyName: 'Party name',
  contactPerson: 'Contact person',
  phone: 'Phone',
  email: 'Email',
  gst: 'GSTIN',
  address: 'Office address',
  stateCode: 'State code',
  quoteDate: 'Quote date',
  validUntil: 'Valid until',
  startDate: 'Proposed start',
  paymentDueDays: 'Payment due (days)',
  securityDeposit: 'Security deposit',
  deliveryCartage: 'Delivery cartage',
  returnCartage: 'Return cartage',
  loadingCharge: 'Loading charge',
  unloadingCharge: 'Unloading charge',
  rates: 'Items',
  termsText: 'Terms and conditions',
  notes: 'Internal notes',
};

export interface QuotationFormProps {
  mode: 'create' | 'edit';
  parties: Party[];
  inventoryItems: Inventory[];
  businessSettings?: BusinessSettings;
  /** Numbers of the open quotes on a party's site (the edited quote is left out here) */
  openQuotesBySite?: (partyId: string, siteCode: string) => string[];
  initial?: Quotation;
  onSubmit: (data: CreateQuotationInput | UpdateQuotationInput) => Promise<void>;
  /** Only used when the form renders its own actions (no `formId`) */
  onCancel?: () => void;
  isLoading?: boolean;
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
}

type RateRow = FormValues['rates'][number];

/** `YYYY-MM-DD` of a stored date (IST days are stored as UTC midnight) */
const day = (d?: string) => (d ? d.slice(0, 10) : '');
const opt = (s: string) => (s.trim() ? s.trim() : undefined);

function rateRow(item: Inventory | undefined, rate?: Partial<QuotationRate>): RateRow {
  const loss = item ? defaultLossRates(item) : { damageRate: 0, shortRate: 0 };
  return {
    itemId: rate?.itemId ?? item?._id ?? '',
    ratePerDay: rate?.ratePerDay ?? item?.defaultRatePerDay ?? 0,
    damageRate: rate?.damageRate ?? loss.damageRate,
    shortRate: rate?.shortRate ?? loss.shortRate,
  };
}

function initialValues(
  initial: Quotation | undefined,
  settings: BusinessSettings | undefined,
  inventoryById: Map<string, Inventory>
): FormValues {
  const quoteDate = initial ? day(initial.quoteDate) : todayIso();
  const validUntil = initial ? day(initial.validUntil) : addDaysIso(quoteDate, QUOTE_VALID_DAYS);
  const terms = initial?.terms;
  const paymentDueDays = terms?.paymentDueDays ?? settings?.defaultPaymentDueDays ?? 15;
  return {
    partyMode: 'existing',
    partyId: initial?.partyId ?? '',
    siteCode: initial?.siteCode ?? '',
    newSiteAddress: '',
    newSiteStateCode: '',
    partyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    gst: '',
    address: '',
    stateCode: '',
    quoteDate,
    validUntil,
    startDate: initial ? day(initial.startDate) : quoteDate,
    billingCycle: terms?.billingCycle ?? settings?.billingCycle ?? 'monthly',
    paymentDueDays,
    securityDeposit: terms?.securityDeposit ?? 0,
    deliveryCartage: terms?.deliveryCartage ?? 0,
    returnCartage: terms?.returnCartage ?? 0,
    loadingCharge: terms?.loadingCharge ?? 0,
    unloadingCharge: terms?.unloadingCharge ?? 0,
    rates: (initial?.rates ?? []).map(r => rateRow(inventoryById.get(r.itemId), r)),
    termsText: initial
      ? (initial.termsText ?? '')
      : settings?.quotationTerms || defaultQuotationTerms({ paymentDueDays }),
    notes: initial?.notes ?? '',
  };
}

/** Everything but the party target, shaped for the API */
function quoteFields(v: FormValues) {
  return {
    quoteDate: v.quoteDate || undefined,
    validUntil: v.validUntil || undefined,
    startDate: v.startDate,
    terms: {
      billingCycle: v.billingCycle,
      paymentDueDays: v.paymentDueDays,
      securityDeposit: v.securityDeposit,
      deliveryCartage: v.deliveryCartage,
      returnCartage: v.returnCartage,
      loadingCharge: v.loadingCharge,
      unloadingCharge: v.unloadingCharge,
    },
    rates: v.rates.map(r => ({
      itemId: r.itemId,
      ratePerDay: r.ratePerDay,
      damageRate: r.damageRate,
      shortRate: r.shortRate,
    })),
    termsText: v.termsText,
  };
}

function siteTarget(v: FormValues): Pick<CreateQuotationInput, 'siteCode' | 'newSite'> {
  return v.siteCode === NEW_SITE
    ? { newSite: { address: v.newSiteAddress.trim(), stateCode: opt(v.newSiteStateCode) } }
    : { siteCode: v.siteCode };
}

function createPayload(v: FormValues): CreateQuotationInput {
  const target: Partial<CreateQuotationInput> =
    v.partyMode === 'new'
      ? {
          newParty: {
            name: v.partyName.trim(),
            contact: {
              person: v.contactPerson.trim(),
              phone: v.phone.trim(),
              email: opt(v.email),
              gst: opt(v.gst),
              address: opt(v.address),
              stateCode: opt(v.stateCode),
            },
            site: { address: v.newSiteAddress.trim(), stateCode: opt(v.stateCode) },
          },
        }
      : { partyId: v.partyId, ...siteTarget(v) };
  return { ...target, ...quoteFields(v), notes: opt(v.notes) };
}

/** Only the fields that differ from the quote as loaded */
function updatePayload(v: FormValues, base: FormValues): UpdateQuotationInput {
  const now = { ...quoteFields(v), notes: v.notes };
  const was = { ...quoteFields(base), notes: base.notes };
  const out: UpdateQuotationInput = {};
  if (v.partyId !== base.partyId || v.siteCode !== base.siteCode) {
    Object.assign(out, { partyId: v.partyId, ...siteTarget(v) });
  }
  for (const key of Object.keys(now) as (keyof typeof now)[]) {
    if (JSON.stringify(now[key]) !== JSON.stringify(was[key])) {
      Object.assign(out, { [key]: now[key] });
    }
  }
  return out;
}

export function QuotationForm({
  mode,
  parties,
  inventoryItems,
  businessSettings,
  openQuotesBySite,
  initial,
  onSubmit,
  onCancel,
  isLoading,
  formId,
  onDirtyChange,
}: QuotationFormProps) {
  const isEdit = mode === 'edit';

  /** Only active items can be quoted */
  const activeItems = useMemo(
    () => inventoryItems.filter(i => i.isActive !== false),
    [inventoryItems]
  );
  const inventoryById = useMemo(
    () => new Map(inventoryItems.map(i => [i._id, i] as const)),
    [inventoryItems]
  );
  const categorizedItems = useMemo(() => {
    const map = new Map<string, Inventory[]>();
    for (const item of activeItems)
      map.set(item.category, [...(map.get(item.category) ?? []), item]);
    return map;
  }, [activeItems]);
  const allCategories = useMemo(
    () => Array.from(categorizedItems.keys()).sort(),
    [categorizedItems]
  );

  const defaults = useMemo(
    () => initialValues(initial, businessSettings, inventoryById),
    // Settings and inventory only seed a new form; reset below follows the edited record
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initial]
  );

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    reset,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<FormValues>({
    ...FORM_MODE,
    resolver: zodResolver(quotationSchema),
    defaultValues: defaults,
  });
  const { fields, append, remove, replace } = useFieldArray({ control, name: 'rates' });

  // Valid until follows the quote date, and default T&C follow payment days, until the user edits them
  const validUntilEdited = useRef(isEdit);
  const termsEdited = useRef(isEdit);
  const [partySearch, setPartySearch] = useState(initial?.partyCode ?? '');

  useEffect(() => {
    reset(defaults);
    validUntilEdited.current = isEdit;
    termsEdited.current = isEdit;
    setPartySearch(initial?.partyCode ?? '');
  }, [defaults, reset, isEdit, initial?.partyCode]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const partyMode = useWatch({ control, name: 'partyMode' });
  const partyId = useWatch({ control, name: 'partyId' });
  const siteCode = useWatch({ control, name: 'siteCode' });
  const quoteDate = useWatch({ control, name: 'quoteDate' });
  const paymentDueDays = useWatch({ control, name: 'paymentDueDays' });
  const rates = useWatch({ control, name: 'rates' }) ?? [];

  useEffect(() => {
    if (validUntilEdited.current || !quoteDate) return;
    const next = addDaysIso(quoteDate, QUOTE_VALID_DAYS);
    if (next && next !== getValues('validUntil')) setValue('validUntil', next);
  }, [quoteDate, getValues, setValue]);

  useEffect(() => {
    if (termsEdited.current) return;
    // The business's own terms when set (they may load after the form), else the built-in default
    const next =
      businessSettings?.quotationTerms ||
      defaultQuotationTerms({
        paymentDueDays: Number.isFinite(paymentDueDays) ? paymentDueDays : 0,
      });
    if (next !== getValues('termsText')) setValue('termsText', next);
  }, [paymentDueDays, businessSettings?.quotationTerms, getValues, setValue]);

  /** Quotes go to clients only (same rule as agreements) */
  const partyItems: AutocompleteItem[] = useMemo(
    () =>
      parties
        .filter(p => p.roles.includes('client') && p.isActive !== false)
        .map(p => ({ code: p.code, label: p.name, sublabel: p.contact?.person, id: p._id })),
    [parties]
  );
  const selectedParty = parties.find(p => p._id === partyId);
  const sites = selectedParty?.sites ?? [];
  const existingSite = partyMode === 'existing' && siteCode && siteCode !== NEW_SITE;
  const siteHasActiveAgreement =
    existingSite &&
    (selectedParty?.agreements ?? []).some(a => a.siteCode === siteCode && a.status === 'active');
  const otherQuotes =
    existingSite && openQuotesBySite
      ? openQuotesBySite(partyId, siteCode).filter(n => n !== initial?.quotationNumber)
      : [];

  const handlePartySelect = useCallback(
    (item: AutocompleteItem) => {
      setValue('partyId', item.id, { shouldDirty: true, shouldValidate: submitCount > 0 });
      setValue('siteCode', '', { shouldDirty: true });
    },
    [setValue, submitCount]
  );
  const handlePartySearch = (value: string, picked?: AutocompleteItem) => {
    setPartySearch(value);
    if (!picked && getValues('partyId')) {
      setValue('partyId', '', { shouldDirty: true });
      setValue('siteCode', '', { shouldDirty: true });
    }
  };
  const togglePartyMode = () => {
    setValue('partyMode', partyMode === 'new' ? 'existing' : 'new', { shouldDirty: true });
  };

  /** Remembers edits so an item removed and added back keeps its rates */
  const rowMemory = useRef<Record<string, RateRow>>({});
  const remember = (index: number) => {
    const row = getValues(`rates.${index}`);
    if (row?.itemId) rowMemory.current[row.itemId] = row;
  };
  const selectedIds = new Set(rates.map(r => r.itemId));

  const toggleCategory = (category: string) => {
    const items = categorizedItems.get(category) ?? [];
    const current = getValues('rates');
    current.forEach(r => (rowMemory.current[r.itemId] = r));
    const allIn = items.every(i => selectedIds.has(i._id));
    if (allIn) {
      const ids = new Set(items.map(i => i._id));
      replace(current.filter(r => !ids.has(r.itemId)));
    } else {
      append(
        items.filter(i => !selectedIds.has(i._id)).map(i => rowMemory.current[i._id] ?? rateRow(i))
      );
    }
  };
  const removeRow = (index: number) => {
    remember(index);
    remove(index);
  };

  const onFormSubmit = handleSubmit(
    async values => {
      await onSubmit(isEdit ? updatePayload(values, defaults) : createPayload(values));
    },
    e => focusFirstError(e, setFocus)
  );

  const termsField = register('termsText', { onChange: () => (termsEdited.current = true) });
  const num = { valueAsNumber: true } as const;

  return (
    <form id={formId} onSubmit={onFormSubmit} noValidate className={styles.form}>
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />

      <Fieldset legend="Party and site">
        <div className={styles.group}>
          {partyMode === 'existing' ? (
            <div className={styles.pair}>
              <div>
                <CodeAutocomplete
                  label="Party"
                  placeholder="Party code or name"
                  value={partySearch}
                  onChange={handlePartySearch}
                  items={partyItems}
                  onSelect={handlePartySelect}
                  disabled={isLoading}
                  error={errors.partyId?.message}
                  required
                />
                <input type="hidden" {...register('partyId')} />
              </div>
              <Field label="Site" required error={errors.siteCode?.message}>
                <Select {...register('siteCode')} disabled={isLoading || !partyId}>
                  <option value="">Select a site</option>
                  {sites.map(site => (
                    <option key={site.code} value={site.code}>
                      {site.code} – {site.address}
                    </option>
                  ))}
                  <option value={NEW_SITE}>+ New site</option>
                </Select>
              </Field>
            </div>
          ) : (
            <>
              <div className={styles.pair}>
                <Field label="Party name" required error={errors.partyName?.message}>
                  <Input
                    autoComplete="organization"
                    {...register('partyName')}
                    disabled={isLoading}
                  />
                </Field>
                <Field label="GSTIN" error={errors.gst?.message}>
                  <Input mono uppercase maxLength={15} {...register('gst')} disabled={isLoading} />
                </Field>
              </div>
              <div className={styles.pair}>
                <Field label="Contact person" required error={errors.contactPerson?.message}>
                  <Input autoComplete="name" {...register('contactPerson')} disabled={isLoading} />
                </Field>
                <Field label="Phone" required error={errors.phone?.message}>
                  <Input
                    mono
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    {...register('phone')}
                    disabled={isLoading}
                  />
                </Field>
              </div>
              <Field label="Email" error={errors.email?.message}>
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  {...register('email')}
                  disabled={isLoading}
                />
              </Field>
              <Field label="Office address" error={errors.address?.message}>
                <Textarea rows={2} {...register('address')} disabled={isLoading} />
              </Field>
              <div className={styles.siteRow}>
                <Field label="Site address" required error={errors.newSiteAddress?.message}>
                  <Textarea rows={2} {...register('newSiteAddress')} disabled={isLoading} />
                </Field>
                <Field label="State code" error={errors.stateCode?.message}>
                  <Input
                    mono
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="e.g. 27"
                    {...register('stateCode')}
                    disabled={isLoading}
                  />
                </Field>
              </div>
            </>
          )}

          {partyMode === 'existing' && siteCode === NEW_SITE && (
            <div className={styles.siteRow}>
              <Field label="New site address" required error={errors.newSiteAddress?.message}>
                <Textarea rows={2} {...register('newSiteAddress')} disabled={isLoading} />
              </Field>
              <Field label="Site state code" error={errors.newSiteStateCode?.message}>
                <Input
                  mono
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="e.g. 27"
                  {...register('newSiteStateCode')}
                  disabled={isLoading}
                />
              </Field>
            </div>
          )}

          {!isEdit && (
            <div>
              <Button
                size="sm"
                variant="ghost"
                icon={partyMode === 'new' ? undefined : 'plus'}
                onClick={togglePartyMode}
                disabled={isLoading}
              >
                {partyMode === 'new' ? 'Choose an existing party' : 'New party'}
              </Button>
            </div>
          )}

          {siteHasActiveAgreement && (
            <Notice tone="warning">
              This site has an active agreement. Marking this quote active will replace it from the
              start date.
            </Notice>
          )}
          {otherQuotes.length > 0 && (
            <Notice tone="info">
              Other open quotes on this site: <span className="mono">{otherQuotes.join(', ')}</span>
            </Notice>
          )}
        </div>
      </Fieldset>

      <div className={styles.trio}>
        <Field label="Quote date" error={errors.quoteDate?.message}>
          <FormDateInput control={control} name="quoteDate" disabled={isLoading} clearable />
        </Field>
        <Field label="Valid until" error={errors.validUntil?.message}>
          <FormDateInput
            control={control}
            name="validUntil"
            onValueChange={() => (validUntilEdited.current = true)}
            disabled={isLoading}
            clearable
          />
        </Field>
        <Field label="Proposed start" required error={errors.startDate?.message}>
          <FormDateInput control={control} name="startDate" disabled={isLoading} clearable />
        </Field>
      </div>

      <Fieldset legend="Charges">
        <div className={styles.group}>
          <div className={styles.trio}>
            <Field label="Billing cycle" required>
              <Select {...register('billingCycle')} disabled={isLoading}>
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </Field>
            <Field label="Payment due (days)" required error={errors.paymentDueDays?.message}>
              <Input
                mono
                type="number"
                inputMode="numeric"
                {...register('paymentDueDays', num)}
                disabled={isLoading}
              />
            </Field>
            <Field label="Security deposit (₹)" error={errors.securityDeposit?.message}>
              <Input
                mono
                type="number"
                inputMode="decimal"
                {...register('securityDeposit', num)}
                disabled={isLoading}
              />
            </Field>
          </div>
          <div className={styles.quad}>
            {(
              [
                ['deliveryCartage', 'Delivery cartage (₹)'],
                ['returnCartage', 'Return cartage (₹)'],
                ['loadingCharge', 'Loading charge (₹)'],
                ['unloadingCharge', 'Unloading charge (₹)'],
              ] as const
            ).map(([name, label]) => (
              <Field key={name} label={label} error={errors[name]?.message}>
                <Input
                  mono
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0"
                  {...register(name, num)}
                  disabled={isLoading}
                />
              </Field>
            ))}
          </div>
        </div>
      </Fieldset>

      <Field
        label="Items"
        required
        role="group"
        aria-label="Items"
        error={errors.rates?.message ?? errors.rates?.root?.message}
        hint={allCategories.length === 0 ? 'No inventory items available.' : undefined}
      >
        {allCategories.length > 0 && (
          <div className={styles.categories}>
            {allCategories.map(category => {
              const items = categorizedItems.get(category) ?? [];
              const count = items.filter(i => selectedIds.has(i._id)).length;
              return (
                <Checkbox
                  key={category}
                  label={`${category} (${items.length} ${items.length === 1 ? 'item' : 'items'})`}
                  checked={count === items.length}
                  ref={el => {
                    if (el) el.indeterminate = count > 0 && count < items.length;
                  }}
                  onChange={() => toggleCategory(category)}
                  disabled={isLoading}
                />
              );
            })}
          </div>
        )}
      </Field>

      {fields.length > 0 && (
        <div className={styles.gridScroll}>
          <Table aria-label="Quoted items">
            <THead>
              <Tr>
                <Th>Code</Th>
                <Th>Name</Th>
                <Th align="right">Rate/day (₹)</Th>
                <Th align="right">Damage rate (₹)</Th>
                <Th align="right">Short rate (₹)</Th>
                <Th aria-label="Actions" />
              </Tr>
            </THead>
            <TBody>
              {fields.map((field, index) => {
                const item = inventoryById.get(field.itemId);
                const name = item?.name ?? 'item';
                return (
                  <Tr key={field.id}>
                    <Td mono nowrap>
                      {item?.code ?? field.itemId}
                    </Td>
                    <Td>{item?.name ?? 'Unknown item'}</Td>
                    <RateRowFields
                      index={index}
                      register={register}
                      errors={errors}
                      namePrefix="rates"
                      itemName={name}
                      disabled={isLoading}
                    />
                    <Td align="right">
                      <input type="hidden" {...register(`rates.${index}.itemId`)} />
                      <IconButton
                        icon="close"
                        label={`Remove ${name}`}
                        onClick={() => removeRow(index)}
                        disabled={isLoading}
                      />
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}

      <Field label="Terms and conditions" hint="One per line" error={errors.termsText?.message}>
        <Textarea rows={6} {...termsField} disabled={isLoading} />
      </Field>
      <Field label="Internal notes" hint="Not printed" error={errors.notes?.message}>
        <Textarea rows={2} {...register('notes')} disabled={isLoading} />
      </Field>

      {!formId && (
        <div className={styles.actions}>
          <Button onClick={onCancel} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={isLoading}>
            {isEdit ? 'Save quotation' : 'Create quotation'}
          </Button>
        </div>
      )}
    </form>
  );
}
