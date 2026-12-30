/**
 * Bill generation form component
 */
import { useEffect, useState, useMemo, useCallback } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import { DocumentNumberBadge } from '../DocumentNumberBadge';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Party, GenerateBillInput } from '../../types';
import { isBillableAgreement, monthEndOf, periodProblem } from '../../utils/billingPeriod';
import { formatDate } from '../../utils/format';
import { siteLabel } from '../../utils/sites';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useGetNextBillNumberQuery } from '../../api/billApi';
import { Button, Field, Input, Notice, Select, Textarea } from '../ui';
import { FormChoice } from './FormChoice';
import styles from './BillForm.module.css';
import { useBillDateFollowsPeriodEnd } from '../../hooks/useBillDateFollowsPeriodEnd';
import { FormDateInput } from './FormDateInput';
import { todayKey } from '../../utils/istDay';

const billSchema = z
  .object({
    billDate: z.string().min(1, 'Bill date is required'),
    partyId: z.string().min(1, 'Select a party'),
    agreementId: z.string().min(1, 'Select an agreement'),
    periodStart: z.string().min(1, 'Start date is required'),
    periodEnd: z.string().min(1, 'End date is required'),
    billSequence: z.number().int().min(1).max(9999).optional(),
    taxMode: z.enum(['intra', 'inter']),
    taxRate: z.number().min(0).max(100).optional(),
    sgstRate: z.number().min(0).max(100).optional(),
    cgstRate: z.number().min(0).max(100).optional(),
    igstRate: z.number().min(0).max(100).optional(),
    discountRate: z.number().min(0).max(100).optional(),
    notes: z.string().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    const problem = periodProblem(data.periodStart, data.periodEnd);
    if (problem?.level === 'error') {
      ctx.addIssue({ code: 'custom', path: ['periodEnd'], message: problem.message });
    }
  });

type FormData = z.infer<typeof billSchema>;

interface BillFormProps {
  parties: Party[];
  onSubmit: (data: GenerateBillInput) => Promise<void>;
  /** Only used when the form renders its own actions (no `formId`) */
  onCancel?: () => void;
  isLoading?: boolean;
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
}

const TAX_MODES = [
  { value: 'intra', label: 'SGST + CGST' },
  { value: 'inter', label: 'IGST' },
];

export function BillForm({
  parties,
  onSubmit,
  onCancel,
  isLoading,
  formId,
  onDirtyChange,
}: BillFormProps) {
  const { currentBusiness } = useCurrentBusiness();
  const [partySearchValue, setPartySearchValue] = useState('');
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm<FormData>({
    resolver: zodResolver(billSchema),
    defaultValues: {
      billDate: todayKey(),
      periodStart: `${todayKey().slice(0, 7)}-01`,
      periodEnd: todayKey(),
      taxMode: 'intra',
      sgstRate: 9,
      cgstRate: 9,
      igstRate: 18,
      taxRate: 18, // legacy compatibility field
      discountRate: 0,
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const selectedPartyId = useWatch({ control, name: 'partyId' });
  const agreementId = useWatch({ control, name: 'agreementId' });
  const periodStart = useWatch({ control, name: 'periodStart' });
  const periodEnd = useWatch({ control, name: 'periodEnd' });
  const setBillDate = useCallback(
    (date: string) => setValue('billDate', date, { shouldValidate: true }),
    [setValue]
  );
  const billDate = useBillDateFollowsPeriodEnd(periodEnd, setBillDate);
  const periodWarning = periodProblem(periodStart ?? '', periodEnd ?? '');
  const taxMode = useWatch({ control, name: 'taxMode' });
  const selectedParty = parties.find(p => p._id === selectedPartyId);
  const activeAgreements = selectedParty?.agreements?.filter(isBillableAgreement) || [];
  const selectedAgreement = activeAgreements.find(a => a.agreementId === agreementId);

  // Fetch predicted next bill number
  const canFetchBillNumber = !!(
    currentBusiness?._id &&
    selectedPartyId &&
    agreementId &&
    periodStart
  );
  const { data: predictedBillNumber, isFetching: isBillNumberLoading } = useGetNextBillNumberQuery(
    {
      businessId: currentBusiness?._id ?? '',
      partyId: selectedPartyId,
      agreementId,
      periodStart,
    },
    { skip: !canFetchBillNumber }
  );

  // Parse predicted number into prefix + default sequence
  const billPrefix = useMemo(() => {
    if (!predictedBillNumber) return '';
    const parts = predictedBillNumber.split('-');
    return parts.slice(0, -1).join('-') + '-';
  }, [predictedBillNumber]);

  const defaultBillSequence = useMemo(() => {
    if (!predictedBillNumber) return undefined;
    const parts = predictedBillNumber.split('-');
    const seq = parseInt(parts[parts.length - 1], 10);
    return isNaN(seq) ? undefined : seq;
  }, [predictedBillNumber]);

  // Set default bill sequence when predicted number loads
  useEffect(() => {
    if (defaultBillSequence != null) {
      setValue('billSequence', defaultBillSequence);
    }
  }, [defaultBillSequence, setValue]);

  // Auto-select tax mode based on business and site state codes
  useEffect(() => {
    if (!currentBusiness || !selectedParty || !selectedAgreement) return;
    const businessStateCode =
      currentBusiness.stateCode ??
      (currentBusiness.gst?.length === 15 ? currentBusiness.gst.substring(0, 2) : undefined);
    const site = selectedParty.sites?.find(s => s.code === selectedAgreement.siteCode);
    const siteStateCode =
      site?.stateCode ??
      (selectedParty.contact?.gst?.length === 15
        ? selectedParty.contact.gst.substring(0, 2)
        : undefined);
    if (businessStateCode && siteStateCode) {
      setValue('taxMode', businessStateCode === siteStateCode ? 'intra' : 'inter');
    }
  }, [currentBusiness, selectedParty, selectedAgreement, setValue]);

  useEffect(() => {
    if (!currentBusiness) return;
    const settings = currentBusiness.settings;
    const legacyRate = settings.defaultTaxRate ?? 0;
    const sgst = settings.defaultSgstRate ?? legacyRate / 2;
    const cgst = settings.defaultCgstRate ?? legacyRate / 2;
    const igst = settings.defaultIgstRate ?? legacyRate;
    setValue('sgstRate', sgst);
    setValue('cgstRate', cgst);
    setValue('igstRate', igst);
    setValue('taxRate', sgst + cgst);
  }, [currentBusiness, setValue]);

  const handleFormSubmit = async (data: FormData) => {
    const sanitize = (value: number | undefined): number | undefined =>
      value === undefined || Number.isNaN(value) ? undefined : value;
    const sgstRate = sanitize(data.sgstRate);
    const cgstRate = sanitize(data.cgstRate);
    const igstRate = sanitize(data.igstRate);
    const taxRate =
      data.taxMode === 'intra' ? sanitize((sgstRate ?? 0) + (cgstRate ?? 0)) : sanitize(igstRate);

    await onSubmit({
      billDate: data.billDate,
      partyId: data.partyId,
      agreementId: data.agreementId,
      billingPeriod: {
        start: data.periodStart,
        end: data.periodEnd,
      },
      billSequence: data.billSequence,
      taxMode: data.taxMode,
      taxRate,
      sgstRate: data.taxMode === 'intra' ? sgstRate : undefined,
      cgstRate: data.taxMode === 'intra' ? cgstRate : undefined,
      igstRate: data.taxMode === 'inter' ? igstRate : undefined,
      discountRate: sanitize(data.discountRate),
      notes: data.notes || undefined,
    });
  };

  const partiesWithAgreements = useMemo(
    () => parties.filter(p => p.agreements && p.agreements.some(a => a.status === 'active')),
    [parties]
  );

  const partyAutocompleteItems: AutocompleteItem[] = useMemo(
    () =>
      partiesWithAgreements.map(party => ({
        code: party.code || party.name.substring(0, 4).toUpperCase(),
        label: party.name,
        sublabel: party.contact.person,
        id: party._id,
      })),
    [partiesWithAgreements]
  );

  const handlePartySelect = useCallback(
    (item: AutocompleteItem) => {
      setValue('partyId', item.id);
      setValue('agreementId', '');
      setPartySearchValue(item.code);
    },
    [setValue]
  );

  // Sync the party search box with the selected party (adjust state during render).
  // undefined = selected party not loaded yet (leave the box alone); null = never synced.
  const selectedPartyLabel = (() => {
    if (!selectedPartyId) return '';
    const party = partiesWithAgreements.find(p => p._id === selectedPartyId);
    return party ? party.code || party.name.substring(0, 4).toUpperCase() : undefined;
  })();
  const [syncedPartyLabel, setSyncedPartyLabel] = useState<string | undefined | null>(null);
  if (selectedPartyLabel !== syncedPartyLabel) {
    setSyncedPartyLabel(selectedPartyLabel);
    if (selectedPartyLabel !== undefined) setPartySearchValue(selectedPartyLabel);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onFormSubmit = handleSubmit(handleFormSubmit as any);

  return (
    <form id={formId} onSubmit={onFormSubmit} noValidate>
      {canFetchBillNumber && (
        <DocumentNumberBadge
          label="Bill #"
          prefix={billPrefix}
          isLoading={isBillNumberLoading}
          disabled={isLoading || isBillNumberLoading}
          variant="bill"
          register={register('billSequence', { valueAsNumber: true })}
          error={errors.billSequence?.message}
        />
      )}
      <div className={styles.columns}>
        <div className={styles.column}>
          <Field
            label="Bill date"
            required
            error={errors.billDate?.message}
            hint="Follows the period end, so a month's bill is dated its last day"
          >
            <FormDateInput
              control={control}
              name="billDate"
              onValueChange={billDate.markEdited}
              disabled={isLoading}
              clearable
            />
          </Field>
          <div className={styles.pair}>
            <div>
              <CodeAutocomplete
                label="Party"
                placeholder="Party code or name"
                value={partySearchValue}
                onChange={setPartySearchValue}
                items={partyAutocompleteItems}
                onSelect={handlePartySelect}
                disabled={isLoading}
                error={errors.partyId?.message}
                required
              />
              <input type="hidden" {...register('partyId')} />
            </div>
            <Field label="Agreement" required error={errors.agreementId?.message}>
              <Select {...register('agreementId')} disabled={isLoading || !selectedPartyId}>
                <option value="">Select agreement…</option>
                {activeAgreements.map(agreement => (
                  <option key={agreement.agreementId} value={agreement.agreementId}>
                    {siteLabel(agreement.siteCode, selectedParty?.sites)} (
                    {agreement.terms.billingCycle}
                    {agreement.status !== 'active' && agreement.endDate
                      ? `, until ${formatDate(agreement.endDate, { year: 'always' })}`
                      : ''}
                    )
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className={styles.pair}>
            <Field label="Period start" required error={errors.periodStart?.message}>
              <FormDateInput
                control={control}
                name="periodStart"
                onValueChange={start => {
                  const end = monthEndOf(start);
                  if (end) setValue('periodEnd', end, { shouldValidate: true });
                }}
                disabled={isLoading}
                clearable
              />
            </Field>
            <Field label="Period end" required error={errors.periodEnd?.message}>
              <FormDateInput control={control} name="periodEnd" disabled={isLoading} clearable />
            </Field>
          </div>
          {periodWarning?.level === 'warning' && (
            <Notice tone="warning">{periodWarning.message}</Notice>
          )}
        </div>

        <div className={styles.column}>
          <Field label="Tax mode" required>
            <FormChoice control={control} name="taxMode" options={TAX_MODES} disabled={isLoading} />
          </Field>

          {taxMode === 'intra' ? (
            <>
              <div className={styles.pair}>
                <Field label="SGST rate">
                  <Input
                    suffix="%"
                    inputMode="decimal"
                    mono
                    type="number"
                    step="0.01"
                    {...register('sgstRate', { valueAsNumber: true })}
                    disabled={isLoading}
                  />
                </Field>
                <Field label="CGST rate">
                  <Input
                    suffix="%"
                    inputMode="decimal"
                    mono
                    type="number"
                    step="0.01"
                    {...register('cgstRate', { valueAsNumber: true })}
                    disabled={isLoading}
                  />
                </Field>
              </div>
              <div className={styles.pair}>
                <Field label="Discount rate">
                  <Input
                    suffix="%"
                    inputMode="decimal"
                    mono
                    type="number"
                    step="0.01"
                    {...register('discountRate', { valueAsNumber: true })}
                    disabled={isLoading}
                  />
                </Field>
              </div>
            </>
          ) : (
            <div className={styles.pair}>
              <Field label="IGST rate">
                <Input
                  suffix="%"
                  inputMode="decimal"
                  mono
                  type="number"
                  step="0.01"
                  {...register('igstRate', { valueAsNumber: true })}
                  disabled={isLoading}
                />
              </Field>
              <Field label="Discount rate">
                <Input
                  suffix="%"
                  inputMode="decimal"
                  mono
                  type="number"
                  step="0.01"
                  {...register('discountRate', { valueAsNumber: true })}
                  disabled={isLoading}
                />
              </Field>
            </div>
          )}

          <Field label="Notes" error={errors.notes?.message}>
            <Textarea {...register('notes')} rows={2} disabled={isLoading} />
          </Field>
        </div>
      </div>

      {!formId && (
        <div className={styles.actions}>
          <Button onClick={onCancel} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={isLoading}>
            Generate bill
          </Button>
        </div>
      )}
    </form>
  );
}
