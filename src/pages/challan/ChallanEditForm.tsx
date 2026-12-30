/**
 * @fileoverview Edit a challan in one form (challan page "Edit")
 * @description Date, the item list (change item, quantity, add, remove), loss lines on returns,
 * and transport + notes under "More details". Submit hands the page the PUT body
 * (`buildChallanUpdate`): items whole, everything else only when it changed.
 */
import { useEffect, useMemo } from 'react';
import { useFieldArray, useForm, useWatch, type UseFormSetValue } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Challan, Inventory, UpdateChallanInput } from '../../types';
import {
  Button,
  Field,
  Fieldset,
  FormErrorSummary,
  IconButton,
  Input,
  Select,
  Textarea,
} from '../../components/ui';
import type { AutocompleteItem } from '../../components/CodeAutocomplete';
import { ItemPicker } from '../../components/forms/ItemPicker';
import { FORM_MODE, focusFirstError } from '../../components/forms/formUx';
import { MoreDetails } from '../../components/forms/MoreDetails';
import { QuantityTotal } from '../../components/forms/QuantityTotal';
import { TransporterPicker } from '../../components/forms/TransporterPicker';
import { sumQuantities } from '../../utils/inventoryUtils';
import { useStockLevels } from '../../hooks/useStockLevels';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { buildChallanUpdate, challanDefaults, type ChallanEditValues } from './challanDiff';
import { otherChargeRefine } from '../../components/forms/otherCharge';
import { formatMoney } from '../../utils/format';
import styles from './ChallanEditForm.module.css';
import { FormDateInput } from '../../components/forms/FormDateInput';

export type ChallanEditFormProps = {
  challan: Challan;
  inventory: Inventory[];
  formId: string;
  onSubmit: (data: UpdateChallanInput) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  isSaving?: boolean;
};

const money = z.union([z.literal(''), z.coerce.number().min(0, 'Enter 0 or more')]);
const pieces = z.coerce
  .number({ message: 'Enter a quantity' })
  .int('Whole pieces only')
  .min(1, 'Enter 1 or more');

const schema = z
  .object({
    date: z.string().min(1, 'Enter the date'),
    items: z
      .array(
        z.object({
          itemId: z.string().min(1, 'Pick an item'),
          itemName: z.string(),
          quantity: pieces,
        })
      )
      .min(1, 'Add at least one item')
      .refine(rows => new Set(rows.map(r => r.itemId)).size === rows.length, {
        message: 'An item is listed twice; combine its quantities',
      }),
    damagedItems: z.array(
      z.object({
        itemId: z.string().min(1, 'Pick an item'),
        itemName: z.string(),
        lossType: z.enum(['damage', 'short', 'need_repair']),
        quantity: pieces,
        damageRate: z.coerce.number({ message: 'Enter a rate' }).min(0, 'Enter 0 or more'),
        note: z.string().max(500, 'Keep it under 500 characters'),
      })
    ),
    transporterName: z.string().max(100, 'Keep it under 100 characters'),
    vehicleNumber: z.string().max(20, 'Keep it under 20 characters'),
    cartageCharge: money,
    loadingCharge: money,
    unloadingCharge: money,
    otherCharge: money,
    otherChargeNote: z.string().max(100, 'Keep it under 100 characters'),
    notes: z.string().max(1000, 'Keep it under 1000 characters'),
  })
  .superRefine((v, ctx) =>
    otherChargeRefine(
      {
        otherCharge: v.otherCharge === '' ? undefined : v.otherCharge,
        otherChargeNote: v.otherChargeNote,
      },
      ctx
    )
  );

type Values = z.input<typeof schema>;
type Parsed = z.output<typeof schema>;

const LABELS: Record<string, string> = {
  date: 'Date',
  items: 'Items',
  damagedItems: 'Loss items',
  transporterName: 'Transporter',
  vehicleNumber: 'Vehicle number',
  cartageCharge: 'Cartage charge',
  loadingCharge: 'Loading charge',
  unloadingCharge: 'Unloading charge',
  otherCharge: 'Other charges',
  otherChargeNote: 'Charge note',
  notes: 'Notes',
};

/** The rate a loss line starts at: cost price for short, damage rate otherwise. */
const lossRate = (inv: Inventory | undefined, type: string, fallback: number) =>
  inv ? (type === 'short' ? (inv.costPrice ?? 0) : (inv.damageRate ?? 0)) : fallback;

export function ChallanEditForm({
  challan,
  inventory,
  formId,
  onSubmit,
  onDirtyChange,
  isSaving,
}: ChallanEditFormProps) {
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
    defaultValues: challanDefaults(challan),
  });
  const items = useFieldArray({ control, name: 'items' });
  const losses = useFieldArray({ control, name: 'damagedItems' });
  const lossValues = useWatch({ control, name: 'damagedItems' });
  const itemValues = useWatch({ control, name: 'items' });
  const [transporterName, vehicleNumber, notes] = useWatch({
    control,
    name: ['transporterName', 'vehicleNumber', 'notes'],
  });
  const chargeTotal = useWatch({
    control,
    name: ['cartageCharge', 'loadingCharge', 'unloadingCharge', 'otherCharge'],
  }).reduce((sum: number, charge) => sum + (Number(charge) || 0), 0);
  const set = setValue as UseFormSetValue<Values>;
  const dirty = { shouldDirty: true, shouldValidate: submitCount > 0 };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const { currentBusinessId } = useCurrentBusiness();
  const { availableOf } = useStockLevels(currentBusinessId);
  const options: AutocompleteItem[] = useMemo(
    () =>
      inventory.map(item => {
        const avail = availableOf(item);
        return {
          code: item.code || item.name.substring(0, 4).toUpperCase(),
          label: item.name,
          sublabel: `Avail: ${avail} ${item.unit}`,
          id: item._id,
        };
      }),
    [inventory, availableOf]
  );
  const byId = (id: string) => inventory.find(i => i._id === id);
  const isReturn = challan.type === 'return';

  return (
    <form
      id={formId}
      noValidate
      className={styles.form}
      onSubmit={handleSubmit(
        v => onSubmit(buildChallanUpdate(challan, v as ChallanEditValues)),
        e => focusFirstError(e, setFocus)
      )}
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />

      <div className={styles.pair}>
        <Field label="Date" required error={errors.date?.message}>
          <FormDateInput control={control} name="date" disabled={isSaving} clearable />
        </Field>
      </div>

      <Fieldset legend="Items">
        {errors.items?.root?.message || errors.items?.message ? (
          <p className={styles.error} role="alert">
            {errors.items?.root?.message ?? errors.items?.message}
          </p>
        ) : null}
        <div className={styles.rows}>
          {items.fields.map((f, i) => (
            <div key={f.id} className={styles.itemRow}>
              <ItemPicker
                label={`Item ${i + 1}`}
                name={f.itemName}
                items={options}
                error={errors.items?.[i]?.itemId?.message}
                disabled={isSaving}
                onPick={item => {
                  set(`items.${i}.itemId`, item.id, dirty);
                  set(`items.${i}.itemName`, item.label, dirty);
                }}
                onClear={() => set(`items.${i}.itemId`, '', dirty)}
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
                disabled={isSaving}
              />
              <IconButton
                icon="close"
                label={`Remove item ${i + 1}`}
                onClick={() => items.remove(i)}
                disabled={isSaving || items.fields.length === 1}
              />
              {errors.items?.[i]?.quantity?.message && (
                <p className={styles.rowError}>{errors.items[i]?.quantity?.message}</p>
              )}
            </div>
          ))}
        </div>
        <div className={styles.addRow}>
          <Button
            icon="plus"
            size="sm"
            onClick={() => items.append({ itemId: '', itemName: '', quantity: 1 })}
            disabled={isSaving}
          >
            Add item
          </Button>
          <QuantityTotal label="Items total" quantity={sumQuantities(itemValues)} />
        </div>
      </Fieldset>

      {isReturn && (
        <Fieldset legend="Loss items">
          <div className={styles.rows}>
            {losses.fields.map((f, i) => (
              <div key={f.id} className={styles.lossRow}>
                <ItemPicker
                  label={`Loss item ${i + 1}`}
                  name={f.itemName}
                  items={options}
                  error={errors.damagedItems?.[i]?.itemId?.message}
                  disabled={isSaving}
                  onPick={item => {
                    const type = lossValues?.[i]?.lossType ?? 'damage';
                    set(`damagedItems.${i}.itemId`, item.id, dirty);
                    set(`damagedItems.${i}.itemName`, item.label, dirty);
                    set(`damagedItems.${i}.damageRate`, lossRate(byId(item.id), type, 0), dirty);
                  }}
                  onClear={() => set(`damagedItems.${i}.itemId`, '', dirty)}
                />
                <Select
                  aria-label={`Loss item ${i + 1} type`}
                  {...register(`damagedItems.${i}.lossType`, {
                    onChange: e => {
                      const row = lossValues?.[i];
                      set(
                        `damagedItems.${i}.damageRate`,
                        lossRate(
                          byId(row?.itemId ?? ''),
                          e.target.value,
                          Number(row?.damageRate ?? 0)
                        ),
                        dirty
                      );
                    },
                  })}
                  disabled={isSaving}
                >
                  <option value="damage">Damaged</option>
                  <option value="short">Short</option>
                  <option value="need_repair">Need repair</option>
                </Select>
                <Input
                  mono
                  grouped
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-label={`Loss item ${i + 1} quantity`}
                  {...register(`damagedItems.${i}.quantity`)}
                  disabled={isSaving}
                />
                <Input
                  money
                  min={0}
                  aria-label={`Loss item ${i + 1} rate`}
                  {...register(`damagedItems.${i}.damageRate`)}
                  disabled={isSaving}
                />
                <Input
                  aria-label={`Loss item ${i + 1} note`}
                  placeholder="Note"
                  {...register(`damagedItems.${i}.note`)}
                  disabled={isSaving}
                />
                <IconButton
                  icon="close"
                  label={`Remove loss item ${i + 1}`}
                  onClick={() => losses.remove(i)}
                  disabled={isSaving}
                />
              </div>
            ))}
          </div>
          <div className={styles.addRow}>
            <Button
              icon="plus"
              size="sm"
              onClick={() =>
                losses.append({
                  itemId: '',
                  itemName: '',
                  lossType: 'damage',
                  quantity: 1,
                  damageRate: 0,
                  note: '',
                })
              }
              disabled={isSaving}
            >
              Add loss item
            </Button>
            {losses.fields.length > 0 && (
              <QuantityTotal label="Loss total" quantity={sumQuantities(lossValues)} />
            )}
          </div>
        </Fieldset>
      )}

      <MoreDetails
        label="Transport and notes"
        items={[
          { label: 'Transporter', value: transporterName },
          { label: 'Vehicle number', value: vehicleNumber },
          { label: 'Charges', value: chargeTotal > 0 && formatMoney(chargeTotal) },
          { label: 'Notes', value: notes },
        ]}
      >
        <TransporterPicker
          name={transporterName}
          vehicle={vehicleNumber}
          disabled={isSaving}
          onPick={(name, vehicle) => {
            set('transporterName', name, dirty);
            set('vehicleNumber', vehicle, dirty);
          }}
        />
        <div className={styles.pair}>
          <Field label="Transporter" error={errors.transporterName?.message}>
            <Input {...register('transporterName')} disabled={isSaving} />
          </Field>
          <Field label="Vehicle number" error={errors.vehicleNumber?.message}>
            <Input mono {...register('vehicleNumber')} disabled={isSaving} />
          </Field>
        </div>
        <div className={styles.charges}>
          {(
            [
              ['cartageCharge', 'Cartage charge'],
              ['loadingCharge', 'Loading charge'],
              ['unloadingCharge', 'Unloading charge'],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={`${label}`} error={errors[key]?.message}>
              <Input money {...register(key)} disabled={isSaving} />
            </Field>
          ))}
        </div>
        <div className={styles.otherCharge}>
          <Field label="Other charges" error={errors.otherCharge?.message}>
            <Input money {...register('otherCharge')} disabled={isSaving} />
          </Field>
          <Field label="Charge note" error={errors.otherChargeNote?.message}>
            <Input
              maxLength={100}
              {...register('otherChargeNote')}
              disabled={isSaving}
              placeholder="What it is for"
            />
          </Field>
        </div>
        <Field label="Notes" error={errors.notes?.message}>
          <Textarea rows={3} {...register('notes')} disabled={isSaving} />
        </Field>
      </MoreDetails>
    </form>
  );
}
