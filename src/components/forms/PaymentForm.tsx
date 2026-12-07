/**
 * Payment form component
 */
import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import { Button, Field, FormErrorSummary, Input, Select, Textarea } from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { formatMoney } from '../../utils/format';
import { balanceDue } from '../../utils/billMoney';
import { DEFAULT_SITE_LABEL } from '../../utils/sites';
import styles from './PaymentForm.module.css';
import type { Party, Bill, CreatePaymentInput } from '../../types';

const paymentSchema = z.object({
  type: z.enum(['receivable', 'payable']),
  partyId: z.string().min(1, 'Select a party'),
  billId: z.string().optional(),
  /** '' = the default site (party address) */
  siteCode: z.string().optional(),
  amount: z.number({ error: 'Enter an amount' }).min(0.01, 'Amount must be positive'),
  method: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
  reference: z.string().max(100).optional(),
  date: z.string().min(1, 'Date is required'),
  notes: z.string().max(1000).optional(),
});

type FormData = z.infer<typeof paymentSchema>;

/**
 * Site an on-account payment starts on: the only site of a one-site party with no default-site
 * opening, else the default site ('').
 */
function defaultSiteFor(party?: Party): string {
  const sites = party?.sites ?? [];
  const rows = party?.openingBalanceSites ?? [];
  // A legacy total with no rows sits on the default site
  const hasDefaultOpening = rows.length
    ? rows.some(r => r.siteCode === null)
    : !!party?.openingBalance;
  return sites.length === 1 && !hasDefaultOpening ? sites[0].code : '';
}

interface PaymentFormProps {
  parties: Party[];
  bills: Bill[];
  onSubmit: (data: CreatePaymentInput) => Promise<void>;
  /** Only used when the form renders its own actions (no `formId`) */
  onCancel?: () => void;
  isLoading?: boolean;
  /** Start with this party (and payment type) chosen, e.g. "Record payment" on a party page */
  defaultPartyId?: string;
  defaultType?: 'receivable' | 'payable';
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
}

const LABELS: Record<string, string> = {
  partyId: 'Party',
  amount: 'Amount',
  date: 'Date',
  reference: 'Reference',
  notes: 'Notes',
};

const FIELD_ORDER = ['partyId', 'amount', 'date'];

export function PaymentForm({
  parties,
  bills,
  onSubmit,
  onCancel,
  isLoading,
  defaultPartyId,
  defaultType,
  formId,
  onDirtyChange,
}: PaymentFormProps) {
  const [partySearchValue, setPartySearchValue] = useState('');
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<FormData>({
    ...FORM_MODE,
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      type: defaultType ?? 'receivable',
      method: 'bank_transfer',
      date: new Date().toISOString().split('T')[0],
      partyId: defaultPartyId ?? '',
      siteCode: defaultPartyId ? defaultSiteFor(parties.find(p => p._id === defaultPartyId)) : '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const selectedPartyId = useWatch({ control, name: 'partyId' });
  const paymentType = useWatch({ control, name: 'type' });

  // Money in comes from clients; money paid out can go to any party (a client refund or a supplier)
  const filteredParties = useMemo(
    () =>
      paymentType === 'receivable' ? parties.filter(p => p.roles.includes('client')) : parties,
    [parties, paymentType]
  );

  const partyAutocompleteItems: AutocompleteItem[] = useMemo(
    () =>
      filteredParties.map(party => ({
        code: party.code || party.name.substring(0, 4).toUpperCase(),
        label: party.name,
        sublabel: party.contact?.person,
        id: party._id,
      })),
    [filteredParties]
  );

  const handlePartySelect = useCallback(
    (item: AutocompleteItem) => {
      setValue('partyId', item.id);
      setValue('billId', '');
      setValue('siteCode', defaultSiteFor(parties.find(p => p._id === item.id)));
      setPartySearchValue(item.code);
    },
    [setValue, parties]
  );

  // Sync the party search box with the selected party (adjust state during render).
  // undefined = selected party not loaded yet (leave the box alone); null = never synced.
  const selectedPartyLabel = (() => {
    if (!selectedPartyId) return '';
    const party = filteredParties.find(p => p._id === selectedPartyId);
    return party ? party.code || party.name.substring(0, 4).toUpperCase() : undefined;
  })();
  const [syncedPartyLabel, setSyncedPartyLabel] = useState<string | undefined | null>(null);
  if (selectedPartyLabel !== syncedPartyLabel) {
    setSyncedPartyLabel(selectedPartyLabel);
    if (selectedPartyLabel !== undefined) setPartySearchValue(selectedPartyLabel);
  }

  // On a type change (not on mount) clear the bill, and the party when the new type can't use it
  const prevPaymentTypeRef = useRef(paymentType);
  useEffect(() => {
    if (prevPaymentTypeRef.current !== paymentType) {
      prevPaymentTypeRef.current = paymentType;
      setValue('billId', '');
      if (!filteredParties.some(p => p._id === selectedPartyId)) setValue('partyId', '');
    }
  }, [paymentType, setValue, filteredParties, selectedPartyId]);

  // Filter bills by party (only unpaid/partial bills for receivables)
  const partyBills = bills.filter(
    b =>
      b.partyId === selectedPartyId &&
      (b.status === 'sent' || b.status === 'partial' || b.status === 'overdue')
  );

  const selectedParty = parties.find(p => p._id === selectedPartyId);
  const selectedBillId = useWatch({ control, name: 'billId' });
  // A bill payment belongs to the bill's site (the server decides; shown here locked)
  const billSite = (() => {
    if (!selectedBillId) return undefined;
    const linked = bills.find(b => b._id === selectedBillId);
    return (
      selectedParty?.agreements?.find(a => a.agreementId === linked?.agreementId)?.siteCode ?? ''
    );
  })();
  // Unlinking the bill puts the payment back on the party's starting site
  const hadBillSite = useRef(false);
  useEffect(() => {
    if (billSite !== undefined) {
      setValue('siteCode', billSite);
      hadBillSite.current = true;
    } else if (hadBillSite.current) {
      setValue('siteCode', defaultSiteFor(selectedParty));
      hadBillSite.current = false;
    }
  }, [billSite, setValue, selectedParty]);

  const handleFormSubmit = async (data: FormData) => {
    const onAccountSite = !data.billId ? { siteCode: data.siteCode || null } : {};
    await onSubmit({
      type: data.type,
      partyId: data.partyId,
      billId: data.billId || undefined,
      ...onAccountSite,
      amount: data.amount,
      method: data.method,
      reference: data.reference || undefined,
      date: data.date,
      notes: data.notes || undefined,
    });
  };

  const onFormSubmit = handleSubmit(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handleFormSubmit as any,
    e => focusFirstError(e, setFocus, FIELD_ORDER)
  );

  return (
    <form id={formId} onSubmit={onFormSubmit} noValidate>
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
        order={FIELD_ORDER}
      />
      <div className={styles.columns}>
        <div className={styles.column}>
          <div className={styles.pair}>
            <Field label="Payment type" required>
              <Select {...register('type')} disabled={isLoading}>
                <option value="receivable">Received (from party)</option>
                <option value="payable">Paid out (to party)</option>
              </Select>
            </Field>
            <Field label="Date" required error={errors.date?.message}>
              <Input type="date" {...register('date')} disabled={isLoading} />
            </Field>
          </div>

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

          {paymentType === 'receivable' && selectedPartyId && (
            <Field label="Link to bill (optional)">
              <Select {...register('billId')} disabled={isLoading}>
                <option value="">
                  {partyBills.length > 0 ? 'No bill linked' : 'No bills available'}
                </option>
                {partyBills.map(bill => (
                  <option key={bill._id} value={bill._id}>
                    {bill.billNumber} - {formatMoney(balanceDue(bill))} due
                  </option>
                ))}
              </Select>
            </Field>
          )}

          {selectedParty && (
            <Field label="Site">
              <Select {...register('siteCode')} disabled={isLoading || billSite !== undefined}>
                <option value="">{DEFAULT_SITE_LABEL}</option>
                {(selectedParty.sites ?? []).map(site => (
                  <option key={site.code} value={site.code}>
                    {site.code} – {site.address}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        <div className={styles.column}>
          <div className={styles.pair}>
            <Field label="Amount (₹)" required error={errors.amount?.message}>
              <Input
                mono
                type="number"
                step="0.01"
                inputMode="decimal"
                {...register('amount', { valueAsNumber: true })}
                disabled={isLoading}
              />
            </Field>
            <Field label="Payment method" required>
              <Select {...register('method')} disabled={isLoading}>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="upi">UPI</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </Select>
            </Field>
          </div>

          <Field label="Reference / transaction ID" error={errors.reference?.message}>
            <Input mono autoComplete="off" {...register('reference')} disabled={isLoading} />
          </Field>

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
            Record payment
          </Button>
        </div>
      )}
    </form>
  );
}
