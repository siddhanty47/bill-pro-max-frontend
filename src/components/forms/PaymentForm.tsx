/**
 * Payment form: money received (applied to dues automatically, or split by hand) or paid out.
 * With `onSubmitAdvance`, money received can be recorded as an advance instead: held apart from
 * billing as a deposit entry (`purpose: 'advance'`), never applied to bills.
 */
import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import { Button, Field, FormErrorSummary, Input, SegmentedControl, Select, Textarea } from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { DEFAULT_SITE_LABEL } from '../../utils/sites';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useGetOpenDuesQuery, usePreviewAllocationMutation } from '../../api/paymentApi';
import { AllocationPreview } from '../payments/AllocationPreview';
import { AllocationEditor } from '../payments/AllocationEditor';
import { dueKey, splitTotal, type SplitDraft } from '../payments/allocationLabels';
import { AccountSelect } from '../accounts/AccountSelect';
import { useAccountChoice } from '../accounts/useAccountChoice';
import styles from './PaymentForm.module.css';
import type {
  Party,
  Bill,
  CreatePaymentInput,
  AllocationPreview as Preview,
  PaymentAllocationInput,
  RecordDepositInput,
} from '../../types';
import { FormDateInput } from './FormDateInput';
import { todayKey } from '../../utils/istDay';

const paymentSchema = z.object({
  type: z.enum(['receivable', 'payable']),
  partyId: z.string().min(1, 'Select a party'),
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
  /** "Record payment" on a bill page: the payment pays this bill (and takes its site) */
  defaultBillId?: string;
  defaultType?: 'receivable' | 'payable';
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  /** Offers "Record as: Payment / Advance" for money received; called for an advance */
  onSubmitAdvance?: (advance: { partyId: string; data: RecordDepositInput }) => Promise<void>;
}

type RecordAs = 'payment' | 'advance';
const RECORD_AS = [
  { value: 'payment' as const, label: 'Payment' },
  { value: 'advance' as const, label: 'Advance' },
];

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
  defaultBillId,
  defaultType,
  formId,
  onDirtyChange,
  onSubmitAdvance,
}: PaymentFormProps) {
  const [recordAs, setRecordAs] = useState<RecordAs>('payment');
  const { currentBusinessId } = useCurrentBusiness();
  const [partySearchValue, setPartySearchValue] = useState('');
  /** null = automatic; otherwise the hand-set split as typed */
  const [split, setSplit] = useState<SplitDraft | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [requestPreview] = usePreviewAllocationMutation();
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
      date: todayKey(),
      partyId: defaultPartyId ?? '',
      siteCode: defaultPartyId ? defaultSiteFor(parties.find(p => p._id === defaultPartyId)) : '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const selectedPartyId = useWatch({ control, name: 'partyId' });
  const method = useWatch({ control, name: 'method' });
  const account = useAccountChoice(currentBusinessId, method);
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
      setSplit(null);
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

  // On a type change (not on mount) drop a hand-set split, and the party when the new type can't use it
  const prevPaymentTypeRef = useRef(paymentType);
  useEffect(() => {
    if (prevPaymentTypeRef.current !== paymentType) {
      prevPaymentTypeRef.current = paymentType;
      setSplit(null);
      setRecordAs('payment');
      if (!filteredParties.some(p => p._id === selectedPartyId)) setValue('partyId', '');
    }
  }, [paymentType, setValue, filteredParties, selectedPartyId]);

  const selectedParty = parties.find(p => p._id === selectedPartyId);
  // A payment from a bill belongs to the bill's site (the server decides; shown here locked)
  const billSite = (() => {
    if (!defaultBillId) return undefined;
    const linked = bills.find(b => b._id === defaultBillId);
    return (
      selectedParty?.agreements?.find(a => a.agreementId === linked?.agreementId)?.siteCode ?? ''
    );
  })();
  useEffect(() => {
    if (billSite !== undefined) setValue('siteCode', billSite);
  }, [billSite, setValue]);

  const amount = useWatch({ control, name: 'amount' });
  const siteCode = useWatch({ control, name: 'siteCode' });
  const date = useWatch({ control, name: 'date' });
  const canAdvance = paymentType === 'receivable' && !!onSubmitAdvance && !defaultBillId;
  const asAdvance = canAdvance && recordAs === 'advance';
  // An advance never pays dues: no preview and no split
  const receiving = paymentType === 'receivable' && !asAdvance;
  const validAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;

  /** The split to send: typed rows (blank boxes dropped), the bill of a bill payment, or none */
  const typedRows = useMemo((): PaymentAllocationInput[] | undefined => {
    if (!split) return undefined;
    return Object.entries(split)
      .map(([key, raw]) => ({ key, value: Number(raw) }))
      .filter(r => Number.isFinite(r.value) && r.value > 0)
      .map(({ key, value }) =>
        key.startsWith('bill:')
          ? { billId: key.slice(5), amount: value }
          : {
              openingSite: key === 'opening:@default' ? null : key.slice(8),
              amount: value,
            }
      );
  }, [split]);
  const previewRows =
    typedRows ?? (defaultBillId && validAmount ? [{ billId: defaultBillId, amount }] : undefined);

  // Where the money goes: asked again 300 ms after the amount, site, date or split change
  const previewKey = JSON.stringify([selectedPartyId, amount, siteCode, date, previewRows]);
  useEffect(() => {
    if (!receiving || !selectedPartyId || !validAmount || !currentBusinessId) return;
    let live = true;
    const timer = setTimeout(() => {
      requestPreview({
        businessId: currentBusinessId,
        data: {
          partyId: selectedPartyId,
          amount,
          siteCode: siteCode || null,
          date,
          ...(previewRows ? { allocations: previewRows } : {}),
        },
      })
        .unwrap()
        .then(result => live && setPreview(result))
        .catch(() => live && setPreview(null));
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // previewKey stands for every input of the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, receiving, currentBusinessId]);

  const editing = receiving && !!selectedPartyId && split !== null;
  const { data: dues } = useGetOpenDuesQuery(
    { businessId: currentBusinessId || '', partyId: selectedPartyId },
    { skip: !editing || !currentBusinessId }
  );
  const startSplit = () => {
    const start: SplitDraft = {};
    for (const row of preview?.rows ?? []) start[dueKey(row)] = String(row.amount);
    setSplit(start);
  };
  const splitTooBig = split !== null && validAmount && splitTotal(split) > amount + 0.005;

  const handleFormSubmit = async (data: FormData) => {
    if (asAdvance && onSubmitAdvance) {
      await onSubmitAdvance({
        partyId: data.partyId,
        data: {
          kind: 'received',
          purpose: 'advance',
          siteCode: data.siteCode || null,
          amount: data.amount,
          date: data.date,
          method: data.method,
          ...(data.reference ? { reference: data.reference } : {}),
          ...(data.notes ? { notes: data.notes } : {}),
          ...(account.available && account.accountId ? { accountId: account.accountId } : {}),
        },
      });
      if (account.available && account.accountId) account.remember(account.accountId);
      return;
    }
    // The editor already shows why
    if (splitTooBig) return;
    const manual = receiving && typedRows ? { allocations: typedRows } : {};
    const fromBill = receiving && defaultBillId && !typedRows ? { billId: defaultBillId } : {};
    const toAccount =
      account.available && account.accountId ? { accountId: account.accountId } : {};
    await onSubmit({
      type: data.type,
      partyId: data.partyId,
      ...fromBill,
      ...toAccount,
      siteCode: data.siteCode || null,
      ...manual,
      amount: data.amount,
      method: data.method,
      reference: data.reference || undefined,
      date: data.date,
      notes: data.notes || undefined,
    });
    if (toAccount.accountId) account.remember(toAccount.accountId);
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
              <FormDateInput control={control} name="date" disabled={isLoading} clearable />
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

          {canAdvance && (
            <SegmentedControl
              label="Record as"
              value={recordAs}
              onChange={next => {
                setRecordAs(next);
                setSplit(null);
              }}
              options={RECORD_AS}
            />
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

          {account.available && (
            <AccountSelect
              accounts={account.accounts}
              value={account.accountId}
              onChange={account.pick}
              disabled={isLoading}
            />
          )}

          <Field label="Reference / transaction ID" error={errors.reference?.message}>
            <Input mono autoComplete="off" {...register('reference')} disabled={isLoading} />
          </Field>

          <Field label="Notes" error={errors.notes?.message}>
            <Textarea {...register('notes')} rows={2} disabled={isLoading} />
          </Field>
        </div>
      </div>

      {receiving && selectedPartyId && validAmount && (
        <div className={styles.split}>
          {editing ? (
            <AllocationEditor
              dues={dues}
              value={split}
              onChange={setSplit}
              amount={amount}
              onAutomatic={() => setSplit(null)}
              disabled={isLoading}
            />
          ) : (
            preview && (
              <>
                <AllocationPreview rows={preview.rows} unapplied={preview.unapplied} />
                <div>
                  <Button variant="ghost" size="sm" onClick={startSplit} disabled={isLoading}>
                    Change split
                  </Button>
                </div>
              </>
            )
          )}
        </div>
      )}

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
