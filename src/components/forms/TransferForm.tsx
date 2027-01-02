/**
 * @fileoverview Site-to-site transfer form, new and edit (docs/features/site-transfer-ui.md)
 * @description From and To site, date, items with what the sending site holds, who pays rent for
 * the day, then charges, transport and notes under "More details". Editing keeps the sites. Asking
 * for more than the site holds is flagged, not blocked: a draft may, and confirming asks first.
 */
import { useAccess } from '../../access/AccessContext';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  ChallanTransfer,
  CreateTransferInput,
  Inventory,
  Party,
  UpdateTransferInput,
} from '../../types';
import { useGetItemsWithPartyQuery } from '../../api/challanApi';
import { useGetTransportersQuery } from '../../api/employeeApi';
import { useSiteLock } from '../../hooks/useSiteLock';
import { formatDate } from '../../utils/format';
import { sumQuantities } from '../../utils/inventoryUtils';
import { agreementSite, siteLabel } from '../../utils/sites';
import { rentDayText } from '../../utils/transferRent';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import {
  Button,
  Field,
  Fieldset,
  FormErrorSummary,
  IconButton,
  Input,
  SegmentedControl,
  Select,
  StatusChip,
  Textarea,
} from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { ItemPicker } from './ItemPicker';
import { MoreDetails } from './MoreDetails';
import { QuantityTotal } from './QuantityTotal';
import { formatMoney } from '../../utils/format';
import styles from './TransferForm.module.css';
import { FormDateInput } from './FormDateInput';
import { todayKey } from '../../utils/istDay';

const CHARGES = [
  ['cartageCharge', 'Cartage'],
  ['loadingCharge', 'Loading'],
  ['unloadingCharge', 'Unloading'],
] as const;

const RENT_OPTIONS = [
  { value: 'receiving' as const, label: 'Receiving site' },
  { value: 'sending' as const, label: 'Sending site' },
  { value: 'both' as const, label: 'Both' },
];
const CHARGE_OPTIONS = RENT_OPTIONS.slice(0, 2) as Array<{
  value: 'receiving' | 'sending';
  label: string;
}>;

const site = z.object({
  partyId: z.string().min(1, 'Select a party'),
  agreementId: z.string().min(1, 'Select a site'),
});
const money = z.union([z.literal(''), z.coerce.number().min(0, 'Enter 0 or more')]);

const schema = z.object({
  from: site,
  to: site,
  date: z.string().min(1, 'Enter the date'),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1, 'Pick an item'),
        itemName: z.string(),
        quantity: z.coerce
          .number({ message: 'Enter a quantity' })
          .int('Whole pieces only')
          .min(1, 'Enter 1 or more'),
      })
    )
    .min(1, 'Add at least one item')
    .refine(rows => new Set(rows.map(r => r.itemId)).size === rows.length, {
      message: 'An item is listed twice; combine its quantities',
    }),
  rentDay: z.enum(['receiving', 'sending', 'both']),
  chargeTo: z.enum(['receiving', 'sending']),
  cartageCharge: money,
  loadingCharge: money,
  unloadingCharge: money,
  transporterName: z.string().max(100, 'Keep it under 100 characters'),
  vehicleNumber: z.string().max(20, 'Keep it under 20 characters'),
  notes: z.string().max(1000, 'Keep it under 1000 characters'),
});

type Values = z.input<typeof schema>;
type Parsed = z.output<typeof schema>;

const LABELS: Record<string, string> = {
  'from.partyId': 'From party',
  'from.agreementId': 'From site',
  'to.partyId': 'To party',
  'to.agreementId': 'To site',
  date: 'Date',
  items: 'Items',
  cartageCharge: 'Cartage',
  loadingCharge: 'Loading',
  unloadingCharge: 'Unloading',
  transporterName: 'Transporter',
  vehicleNumber: 'Vehicle number',
  notes: 'Notes',
};

const blankItem = { itemId: '', itemName: '', quantity: 1 };

function defaultsOf(t?: ChallanTransfer): Values {
  const charge = (key: (typeof CHARGES)[number][0]) => t?.from[key] || t?.to[key] || '';
  return {
    from: { partyId: t?.from.partyId ?? '', agreementId: t?.from.agreementId ?? '' },
    to: { partyId: t?.to.partyId ?? '', agreementId: t?.to.agreementId ?? '' },
    date: t ? new Date(t.from.date).toISOString().slice(0, 10) : todayKey(),
    items: t?.from.items.map(({ itemId, itemName, quantity }) => ({
      itemId,
      itemName,
      quantity,
    })) ?? [blankItem],
    rentDay: t?.rentDay ?? 'receiving',
    chargeTo: t?.chargeTo ?? 'receiving',
    cartageCharge: charge('cartageCharge'),
    loadingCharge: charge('loadingCharge'),
    unloadingCharge: charge('unloadingCharge'),
    transporterName: t?.from.transporterName ?? '',
    vehicleNumber: t?.from.vehicleNumber ?? '',
    notes: t?.from.notes ?? '',
  };
}

type Props = {
  businessId: string;
  parties: Party[];
  inventoryItems: Inventory[];
  formId: string;
  isLoading?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
} & (
  | { initial?: undefined; onSubmit: (data: CreateTransferInput) => Promise<void> }
  | { initial?: ChallanTransfer; onSubmit: (data: UpdateTransferInput) => Promise<void> }
);

const activeSites = (party: Party | undefined) =>
  party?.agreements?.filter(a => a.status === 'active') ?? [];

export function TransferForm({
  businessId,
  parties,
  inventoryItems,
  initial,
  onSubmit,
  formId,
  isLoading,
  onDirtyChange,
}: Props) {
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    setValue,
    formState: { errors, isDirty, submitCount },
  } = useForm<Values, unknown, Parsed>({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: defaultsOf(initial),
  });
  const items = useFieldArray({ control, name: 'items' });
  const [search, setSearch] = useState({ from: '', to: '' });
  const values = useWatch({ control }) as Values;
  const dirty = { shouldDirty: true, shouldValidate: submitCount > 0 };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const partyOf = (side: 'from' | 'to') => parties.find(p => p._id === values[side].partyId);
  const siteCodeOf = (side: 'from' | 'to') =>
    agreementSite(partyOf(side), values[side].agreementId)?.code;

  const fromLock = useSiteLock(businessId, values.from.partyId, values.from.agreementId);
  const toLock = useSiteLock(businessId, values.to.partyId, values.to.agreementId);
  const lock = [fromLock, toLock].find(l => l.isLocked(values.date));

  const { data: transporters = [] } = useGetTransportersQuery(businessId, { skip: !businessId });
  const { data: held, isError: heldFailed } = useGetItemsWithPartyQuery(
    { businessId, ...values.from },
    { skip: !businessId || !values.from.partyId || !values.from.agreementId }
  );

  /** Pieces the sending site can give: what it holds, plus what this confirmed transfer took. */
  const atSite = (itemId: string): number | null => {
    if (!itemId || !held || heldFailed) return null;
    const moved =
      initial?.status === 'confirmed'
        ? (initial.from.items.find(i => i.itemId === itemId)?.quantity ?? 0)
        : 0;
    return (held.find(h => h.itemId === itemId)?.quantity ?? 0) + moved;
  };

  const partyOptions: AutocompleteItem[] = useMemo(
    () =>
      parties
        .filter(p => activeSites(p).length > 0)
        .map(p => ({
          code: p.code || p.name.substring(0, 4).toUpperCase(),
          label: p.name,
          sublabel: p.contact?.person,
          id: p._id,
        })),
    [parties]
  );

  // What the site holds comes first: only that can move.
  const itemOptions: AutocompleteItem[] = useMemo(() => {
    const count = new Map(held?.map(h => [h.itemId, h.quantity]));
    return [...inventoryItems]
      .sort((a, b) => (count.get(b._id) ?? 0) - (count.get(a._id) ?? 0))
      .map(i => ({
        code: i.code || i.name.substring(0, 4).toUpperCase(),
        label: i.name,
        sublabel: held ? `At this site: ${count.get(i._id) ?? 0} ${i.unit}` : undefined,
        id: i._id,
      }));
  }, [inventoryItems, held]);

  const { seesMoney } = useAccess();
  const submit = async (v: Parsed) => {
    if (lock) return;
    const charge = (n: number | '') => (n === '' ? (initial ? 0 : undefined) : n);
    const text = (s: string) => s.trim() || (initial ? '' : undefined);
    const body: UpdateTransferInput = {
      date: v.date,
      items: v.items,
      rentDay: v.rentDay,
      chargeTo: v.chargeTo,
      // The yard sends no charges, so an edit leaves the ones that are there alone
      ...(seesMoney
        ? {
            cartageCharge: charge(v.cartageCharge),
            loadingCharge: charge(v.loadingCharge),
            unloadingCharge: charge(v.unloadingCharge),
          }
        : {}),
      transporterName: text(v.transporterName),
      vehicleNumber: text(v.vehicleNumber),
      notes: text(v.notes),
    };
    // An edit sends no sites; the caller's `onSubmit` type follows `initial`
    await (onSubmit as (data: UpdateTransferInput | CreateTransferInput) => Promise<void>)(
      initial ? body : { ...body, from: v.from, to: v.to }
    );
  };

  const sitePicker = (side: 'from' | 'to', legend: string) => {
    const party = partyOf(side);
    const other = side === 'to' ? values.from : undefined;
    const taken = other && other.partyId === values.to.partyId ? siteCodeOf('from') : undefined;
    return (
      <Fieldset legend={legend} aria-label={legend}>
        <div className={styles.stack}>
          <CodeAutocomplete
            label="Party"
            placeholder="Party code or name"
            value={search[side]}
            onChange={v => setSearch(prev => ({ ...prev, [side]: v }))}
            items={partyOptions}
            onSelect={item => {
              setSearch(prev => ({ ...prev, [side]: item.code }));
              setValue(`${side}.partyId`, item.id, dirty);
              setValue(`${side}.agreementId`, '', { shouldDirty: true });
            }}
            disabled={isLoading}
            error={errors[side]?.partyId?.message}
            required
          />
          <Field label="Site" required error={errors[side]?.agreementId?.message}>
            <Select
              {...register(`${side}.agreementId`, {
                onChange: e => {
                  // The From site can't also be the To site
                  const code = agreementSite(party, e.target.value)?.code;
                  if (
                    side === 'from' &&
                    values.to.partyId === values.from.partyId &&
                    siteCodeOf('to') === code
                  ) {
                    setValue('to.agreementId', '', { shouldDirty: true });
                  }
                },
              })}
              disabled={isLoading || !party}
            >
              <option value="">Select site</option>
              {activeSites(party)
                .filter(a => a.siteCode !== taken)
                .map(a => (
                  <option key={a.agreementId} value={a.agreementId}>
                    {siteLabel(a.siteCode, party?.sites)} (from {formatDate(a.startDate)})
                  </option>
                ))}
            </Select>
          </Field>
        </div>
      </Fieldset>
    );
  };

  const fixedSite = (side: 'from' | 'to', label: string) => (
    <div>
      <p className={styles.label}>{label}</p>
      <p>{`${partyOf(side)?.name ?? ''} · ${siteCodeOf(side) ?? values[side].agreementId}`}</p>
    </div>
  );

  const itemsError = errors.items?.root?.message ?? errors.items?.message;
  const hasCharge = CHARGES.some(([key]) => Number(values[key]) > 0);

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(submit, e => focusFirstError(e, setFocus))}
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />

      <div className={styles.pair}>
        {initial ? (
          <>
            {fixedSite('from', 'From')}
            {fixedSite('to', 'To')}
          </>
        ) : (
          <>
            {sitePicker('from', 'From')}
            {sitePicker('to', 'To')}
          </>
        )}
        <Field label="Date" required error={errors.date?.message ?? lock?.message}>
          <FormDateInput control={control} name="date" disabled={isLoading} clearable />
        </Field>
      </div>

      <Fieldset legend="Items">
        {itemsError && (
          <p className={styles.error} role="alert">
            {itemsError}
          </p>
        )}
        <div className={styles.rows}>
          {items.fields.map((f, i) => {
            const available = atSite(values.items[i]?.itemId);
            const over = available !== null && Number(values.items[i]?.quantity) > available;
            return (
              <div key={f.id} className={styles.itemRow}>
                <ItemPicker
                  label={`Item ${i + 1}`}
                  name={f.itemName}
                  items={itemOptions}
                  error={errors.items?.[i]?.itemId?.message}
                  disabled={isLoading}
                  onPick={item => {
                    setValue(`items.${i}.itemId`, item.id, dirty);
                    setValue(`items.${i}.itemName`, item.label, dirty);
                  }}
                  onClear={() => setValue(`items.${i}.itemId`, '', dirty)}
                />
                <Input
                  mono
                  grouped
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-label={`Item ${i + 1} quantity`}
                  aria-invalid={errors.items?.[i]?.quantity ? true : undefined}
                  {...register(`items.${i}.quantity`)}
                  disabled={isLoading}
                />
                <IconButton
                  icon="close"
                  label={`Remove item ${i + 1}`}
                  onClick={() => items.remove(i)}
                  disabled={isLoading || items.fields.length === 1}
                />
                {errors.items?.[i]?.quantity?.message && (
                  <p className={styles.rowError}>{errors.items[i]?.quantity?.message}</p>
                )}
                {available !== null && (
                  <span className={styles.atSite}>
                    <StatusChip status="at-site" tone={over ? 'danger' : 'neutral'}>
                      {`${over ? 'Only ' : ''}${available} at this site`}
                    </StatusChip>
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className={styles.addRow}>
          <Button
            icon="plus"
            size="sm"
            onClick={() => items.append(blankItem)}
            disabled={isLoading}
          >
            Add item
          </Button>
          <QuantityTotal label="Items total" quantity={sumQuantities(values.items)} />
        </div>
      </Fieldset>

      <Fieldset legend="Transfer day rent">
        <div className={styles.choice}>
          <Controller
            control={control}
            name="rentDay"
            render={({ field }) => (
              <SegmentedControl
                label="Transfer day rent"
                options={RENT_OPTIONS}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <p className={styles.note} aria-live="polite">
            {rentDayText(values.date, values.rentDay)}
          </p>
        </div>
      </Fieldset>

      <MoreDetails
        items={[
          ...(seesMoney
            ? [
                {
                  label: 'Charges',
                  value:
                    hasCharge &&
                    formatMoney(
                      CHARGES.reduce((sum, [key]) => sum + (Number(values[key]) || 0), 0)
                    ),
                },
              ]
            : []),
          { label: 'Transporter', value: values.transporterName },
          { label: 'Vehicle number', value: values.vehicleNumber },
          { label: 'Notes', value: values.notes },
        ]}
      >
        {seesMoney && (
          <div className={styles.trio}>
            {CHARGES.map(([key, label]) => (
              <Field key={key} label={label} error={errors[key]?.message}>
                <Input money {...register(key)} disabled={isLoading} />
              </Field>
            ))}
          </div>
        )}
        {seesMoney && hasCharge && (
          <Fieldset legend="Charge to">
            <div className={styles.choice}>
              <Controller
                control={control}
                name="chargeTo"
                render={({ field }) => (
                  <SegmentedControl
                    label="Charge to"
                    options={CHARGE_OPTIONS}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
          </Fieldset>
        )}
        <div className={styles.pair}>
          <Field label="Transporter" error={errors.transporterName?.message}>
            <Input
              list={`${formId}-transporters`}
              {...register('transporterName', {
                onChange: e => {
                  const vehicle = transporters.find(t => t.name === e.target.value)?.details
                    ?.vehicleNumber;
                  if (vehicle) setValue('vehicleNumber', vehicle, dirty);
                },
              })}
              disabled={isLoading}
            />
          </Field>
          <Field label="Vehicle number" error={errors.vehicleNumber?.message}>
            <Input mono {...register('vehicleNumber')} disabled={isLoading} />
          </Field>
        </div>
        <datalist id={`${formId}-transporters`}>
          {transporters.map(t => (
            <option key={t._id} value={t.name} />
          ))}
        </datalist>
        <Field label="Notes" hint="Prints on both challans" error={errors.notes?.message}>
          <Textarea rows={2} {...register('notes')} disabled={isLoading} />
        </Field>
      </MoreDetails>
    </form>
  );
}
