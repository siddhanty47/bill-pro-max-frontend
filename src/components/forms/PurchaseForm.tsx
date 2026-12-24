/**
 * @fileoverview Purchase form, new and edit: a supplier's bill with its items
 * @description Supplier, bill date and number, item rows (quantity × rate), then other charges,
 * one GST %, round off and the live total (`purchaseTotals`, as the backend works it out). A new
 * purchase can also record what was paid now; an edit never touches payments.
 */
import { useEffect, useMemo, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Business, CreatePurchaseInput, Inventory, Party, Purchase } from '../../types';
import { todayIso } from '../../reports/params';
import { formatMoney } from '../../utils/format';
import { purchaseTotals } from '../../utils/purchaseTotals';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import {
  Button,
  Checkbox,
  Field,
  Fieldset,
  FormErrorSummary,
  IconButton,
  Input,
  Select,
  Textarea,
} from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { ItemPicker } from './ItemPicker';
import { MoreDetails } from './MoreDetails';
import styles from './PurchaseForm.module.css';
import { FormDateInput } from './FormDateInput';

const blankAsZero = (v: unknown): unknown => (v === '' ? 0 : v);
const ROUND_OFF = 'Enter a number between −10 and 10';

const schema = z
  .object({
    supplierPartyId: z.string().min(1, 'Select a supplier'),
    date: z
      .string()
      .min(1, 'Enter the bill date')
      .refine(d => d <= todayIso(), "The bill date can't be in the future"),
    invoiceNumber: z.string().max(50, 'Keep it under 50 characters'),
    items: z.array(
      z.object({
        itemId: z.string().min(1, 'Pick an item'),
        itemName: z.string(),
        quantity: z.coerce
          .number({ message: 'Enter a quantity' })
          .int('Whole pieces only')
          .min(1, 'Enter 1 or more'),
        costPerUnit: z
          .string()
          .min(1, 'Enter the rate')
          .transform(Number)
          .pipe(z.number('Enter the rate').min(0, 'Enter 0 or more')),
      })
    ),
    otherCharges: z.preprocess(blankAsZero, z.coerce.number().min(0, 'Enter 0 or more')),
    gstRate: z.preprocess(
      blankAsZero,
      z.coerce.number().min(0, 'Enter 0 or more').max(100, 'Enter 100 or less')
    ),
    taxMode: z.enum(['intra', 'inter']),
    roundOff: z.preprocess(blankAsZero, z.coerce.number().min(-10, ROUND_OFF).max(10, ROUND_OFF)),
    addToStock: z.boolean(),
    notes: z.string().max(1000, 'Keep it under 1000 characters'),
    payNow: z.boolean(),
    paidAmount: z.string(),
    paidMethod: z.enum(['cash', 'bank_transfer', 'upi', 'cheque', 'other']),
    paidReference: z.string().max(100, 'Keep it under 100 characters'),
  })
  .superRefine((v, ctx) => {
    if (!v.payNow) return;
    const amount = Number(v.paidAmount);
    const message = !(amount > 0)
      ? 'Enter the amount paid'
      : amount > purchaseTotals(v).totalCost
        ? 'More than the total'
        : undefined;
    if (message) ctx.addIssue({ code: 'custom', path: ['paidAmount'], message });
  });

type Values = Omit<z.input<typeof schema>, 'items' | 'otherCharges' | 'gstRate' | 'roundOff'> & {
  items: Array<{ itemId: string; itemName: string; quantity: string; costPerUnit: string }>;
  otherCharges: string;
  gstRate: string;
  roundOff: string;
};
type Parsed = z.output<typeof schema>;

const LABELS: Record<string, string> = {
  supplierPartyId: 'Supplier',
  date: 'Bill date',
  invoiceNumber: 'Bill no.',
  items: 'Items',
  otherCharges: 'Other charges',
  gstRate: 'GST %',
  roundOff: 'Round off',
  paidAmount: 'Amount paid',
  paidReference: 'Payment reference',
  notes: 'Notes',
};
const ORDER = Object.keys(LABELS);

const blankItem = { itemId: '', itemName: '', quantity: '1', costPerUnit: '' };
const text = (n: number | undefined): string => (n ? String(n) : '');

const stateOf = (stateCode?: string, gst?: string): string | undefined =>
  stateCode || (gst?.length === 15 ? gst.slice(0, 2) : undefined);

/** CGST + SGST unless the two states are known and differ (as on the backend) */
function taxModeFor(business: Business | undefined, supplier?: Party): 'intra' | 'inter' {
  const ours = stateOf(business?.stateCode, business?.gst);
  const theirs = stateOf(supplier?.contact?.stateCode, supplier?.contact?.gst);
  return ours && theirs && ours !== theirs ? 'inter' : 'intra';
}

interface PurchaseFormProps {
  parties: Party[];
  /** Live inventory items; rows of a saved purchase keep theirs even when deleted since */
  items: Inventory[];
  business?: Business;
  /** The purchase to edit; leave out for a new one */
  initial?: Purchase;
  /** Start with this supplier (party page) */
  defaultSupplierId?: string;
  onSubmit: (data: CreatePurchaseInput) => Promise<void>;
  formId: string;
  onDirtyChange?: (dirty: boolean) => void;
  isLoading?: boolean;
}

export function PurchaseForm({
  parties,
  items: inventory,
  business,
  initial,
  defaultSupplierId = '',
  onSubmit,
  formId,
  onDirtyChange,
  isLoading,
}: PurchaseFormProps) {
  const partyOf = (id: string) => parties.find(p => p._id === id);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<Values, unknown, Parsed>({
    ...FORM_MODE,
    // The inputs hold text; the schema turns it into numbers
    resolver: zodResolver(schema) as never,
    defaultValues: {
      supplierPartyId: initial?.supplierPartyId ?? defaultSupplierId,
      date: initial ? initial.date.slice(0, 10) : todayIso(),
      invoiceNumber: initial?.invoiceNumber ?? '',
      items: initial?.items.map(i => ({
        itemId: i.itemId,
        itemName: i.itemName,
        quantity: String(i.quantity),
        costPerUnit: String(i.costPerUnit),
      })) ?? [blankItem],
      otherCharges: text(initial?.otherCharges),
      gstRate: text(initial?.gstRate),
      taxMode: initial?.taxMode ?? taxModeFor(business, partyOf(defaultSupplierId)),
      roundOff: text(initial?.roundOff),
      addToStock: initial?.addToStock ?? true,
      notes: initial?.notes ?? '',
      payNow: false,
      paidAmount: '',
      paidMethod: 'bank_transfer',
      paidReference: '',
    },
  });
  const rows = useFieldArray({ control, name: 'items' });
  const values = useWatch({ control }) as Values;
  const dirty = { shouldDirty: true, shouldValidate: submitCount > 0 };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const [supplierSearch, setSupplierSearch] = useState(
    initial?.supplierName ?? partyOf(defaultSupplierId)?.name ?? ''
  );
  // The GST type follows the supplier's state until it is chosen by hand
  const [taxModeChosen, setTaxModeChosen] = useState(false);

  const supplierOptions: AutocompleteItem[] = useMemo(
    () =>
      [...parties]
        .sort((a, b) => Number(b.roles.includes('supplier')) - Number(a.roles.includes('supplier')))
        .map(p => ({
          code: p.code || p.name.substring(0, 4).toUpperCase(),
          label: p.name,
          sublabel: p.contact?.person,
          id: p._id,
        })),
    [parties]
  );
  const itemOptions: AutocompleteItem[] = useMemo(
    () =>
      inventory.map(i => ({
        code: i.code || i.name.substring(0, 4).toUpperCase(),
        label: i.name,
        id: i._id,
      })),
    [inventory]
  );

  const num = (v: string): number => Number(v) || 0;
  const totals = purchaseTotals({
    items: values.items.map(r => ({
      quantity: num(r.quantity),
      costPerUnit: num(r.costPerUnit),
    })),
    otherCharges: num(values.otherCharges),
    gstRate: num(values.gstRate),
    taxMode: values.taxMode,
    roundOff: num(values.roundOff),
  });
  // The amount paid follows the total until it is typed
  const [paidTyped, setPaidTyped] = useState(false);
  const paidInFull = values.payNow && !paidTyped ? String(totals.totalCost) : null;
  useEffect(() => {
    if (paidInFull !== null) setValue('paidAmount', paidInFull, { shouldDirty: true });
  }, [paidInFull, setValue]);
  const lines: Array<[string, number]> = [
    ['Items', totals.itemsTotal],
    ...(num(values.otherCharges)
      ? [['Other charges', num(values.otherCharges)] as [string, number]]
      : []),
    ...(num(values.gstRate)
      ? values.taxMode === 'inter'
        ? [['IGST', totals.igst] as [string, number]]
        : [['CGST', totals.cgst] as [string, number], ['SGST', totals.sgst] as [string, number]]
      : []),
    ...(num(values.roundOff) ? [['Round off', num(values.roundOff)] as [string, number]] : []),
  ];

  const submit = async (v: Parsed) => {
    const { payNow, paidAmount, paidMethod, paidReference, items, ...rest } = v;
    await onSubmit({
      ...rest,
      invoiceNumber: rest.invoiceNumber.trim(),
      items: items.map(({ itemId, quantity, costPerUnit }) => ({ itemId, quantity, costPerUnit })),
      ...(payNow && {
        paidNow: {
          amount: Number(paidAmount),
          method: paidMethod,
          reference: paidReference.trim() || undefined,
        },
      }),
    });
  };

  return (
    <form
      id={formId}
      className={styles.form}
      onSubmit={handleSubmit(submit, e => focusFirstError(e, setFocus, ORDER))}
      noValidate
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
        order={ORDER}
      />

      <div className={styles.trio}>
        <div>
          <CodeAutocomplete
            label="Supplier"
            placeholder="Party code or name"
            value={supplierSearch}
            onChange={v => {
              setSupplierSearch(v);
              setValue('supplierPartyId', '', dirty);
            }}
            items={supplierOptions}
            onSelect={item => {
              setSupplierSearch(item.label);
              setValue('supplierPartyId', item.id, dirty);
              if (!taxModeChosen) setValue('taxMode', taxModeFor(business, partyOf(item.id)));
            }}
            disabled={isLoading}
            error={errors.supplierPartyId?.message}
            required
          />
          <input type="hidden" {...register('supplierPartyId')} />
        </div>
        <Field label="Bill date" required error={errors.date?.message}>
          <FormDateInput
            control={control}
            name="date"
            max={todayIso()}
            disabled={isLoading}
            clearable
          />
        </Field>
        <Field label="Bill no." error={errors.invoiceNumber?.message}>
          <Input mono autoComplete="off" {...register('invoiceNumber')} disabled={isLoading} />
        </Field>
      </div>

      <Fieldset legend="Items">
        <div className={styles.rows}>
          <div className={styles.head} aria-hidden="true">
            <span>Item</span>
            <span>Quantity</span>
            <span>Rate (₹)</span>
            <span className={styles.amount}>Amount</span>
          </div>
          {rows.fields.map((f, i) => {
            const rowError = errors.items?.[i];
            const message = rowError?.quantity?.message ?? rowError?.costPerUnit?.message;
            return (
              <div key={f.id} className={styles.itemRow}>
                <div className={styles.item}>
                  <ItemPicker
                    label={`Item ${i + 1}`}
                    name={f.itemName}
                    items={itemOptions}
                    error={rowError?.itemId?.message}
                    disabled={isLoading}
                    onPick={item => {
                      setValue(`items.${i}.itemId`, item.id, dirty);
                      setValue(`items.${i}.itemName`, item.label, dirty);
                    }}
                    onClear={() => setValue(`items.${i}.itemId`, '', dirty)}
                  />
                </div>
                <Input
                  mono
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder="Quantity"
                  aria-label={`Item ${i + 1} quantity`}
                  aria-invalid={rowError?.quantity ? true : undefined}
                  {...register(`items.${i}.quantity`)}
                  disabled={isLoading}
                />
                <Input
                  mono
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="Rate ₹"
                  aria-label={`Item ${i + 1} rate`}
                  aria-invalid={rowError?.costPerUnit ? true : undefined}
                  {...register(`items.${i}.costPerUnit`)}
                  disabled={isLoading}
                />
                <span className={`mono ${styles.amount}`}>{formatMoney(totals.itemTotals[i])}</span>
                <IconButton
                  icon="close"
                  label={`Remove item ${i + 1}`}
                  className={styles.remove}
                  onClick={() => rows.remove(i)}
                  disabled={isLoading || rows.fields.length === 1}
                />
                {message && <p className={styles.rowError}>{message}</p>}
              </div>
            );
          })}
        </div>
        <Button icon="plus" size="sm" onClick={() => rows.append(blankItem)} disabled={isLoading}>
          Add item
        </Button>
      </Fieldset>

      <div className={styles.quad}>
        <Field label="Other charges (₹)" error={errors.otherCharges?.message}>
          <Input
            mono
            type="number"
            inputMode="decimal"
            step="0.01"
            min={0}
            {...register('otherCharges')}
            disabled={isLoading}
          />
        </Field>
        <Field label="GST %" error={errors.gstRate?.message}>
          <Input
            mono
            type="number"
            inputMode="decimal"
            step="0.01"
            min={0}
            {...register('gstRate')}
            disabled={isLoading}
          />
        </Field>
        <Field label="GST type">
          <Select
            {...register('taxMode', { onChange: () => setTaxModeChosen(true) })}
            disabled={isLoading}
          >
            <option value="intra">CGST + SGST</option>
            <option value="inter">IGST</option>
          </Select>
        </Field>
        <Field label="Round off (₹)" error={errors.roundOff?.message}>
          <Input
            mono
            type="number"
            inputMode="decimal"
            step="0.01"
            {...register('roundOff')}
            disabled={isLoading}
          />
        </Field>
      </div>

      <div className={styles.totals} role="group" aria-label="Total">
        {lines.map(([label, amount]) => (
          <div key={label} className={styles.line}>
            <span>{label}</span>
            <span className="mono">{formatMoney(amount)}</span>
          </div>
        ))}
        <div className={styles.line}>
          <strong>Total</strong>
          <strong className="mono">{formatMoney(totals.totalCost)}</strong>
        </div>
      </div>

      <div className={styles.stack}>
        <Checkbox
          label="Add these pieces to stock"
          aria-describedby={`${formId}-stock-hint`}
          {...register('addToStock')}
          disabled={isLoading}
        />
        <p id={`${formId}-stock-hint`} className={styles.hint}>
          Turn off if these pieces are already in your stock count.
        </p>
        {!initial && (
          <Checkbox
            label="Paid now"
            {...register('payNow', { onChange: () => setPaidTyped(false) })}
            disabled={isLoading}
          />
        )}
        {values.payNow && (
          <div className={styles.trio}>
            <Field label="Amount paid (₹)" required error={errors.paidAmount?.message}>
              <Input
                mono
                type="number"
                inputMode="decimal"
                step="0.01"
                {...register('paidAmount', { onChange: () => setPaidTyped(true) })}
                disabled={isLoading}
              />
            </Field>
            <Field label="Payment method">
              <Select {...register('paidMethod')} disabled={isLoading}>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="upi">UPI</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Payment reference" error={errors.paidReference?.message}>
              <Input mono autoComplete="off" {...register('paidReference')} disabled={isLoading} />
            </Field>
          </div>
        )}
      </div>

      <MoreDetails>
        <Field label="Notes" error={errors.notes?.message}>
          <Textarea rows={2} {...register('notes')} disabled={isLoading} />
        </Field>
      </MoreDetails>
    </form>
  );
}
