/**
 * Agreement form component
 *
 * Items are added via category checkboxes: selecting a category bulk-adds
 * every inventory item in that category with its default rate. Users can
 * then fine-tune individual rates in the preview table before submitting.
 */
import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { CreateAgreementInput, Inventory, Site, Agreement } from '../../types';
import {
  Button,
  Checkbox,
  Field,
  Fieldset,
  Input,
  Select,
  Table,
  TBody,
  THead,
  Td,
  Th,
  Tr,
} from '../ui';
import { RateRowFields, type RateField } from './RateRowFields';
import { defaultLossRates } from '../../utils/lossRates';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { AccountSelect } from '../accounts/AccountSelect';
import { useAccountChoice } from '../accounts/useAccountChoice';
import { BLANK_IS_ZERO } from './formUx';
import { BILLING_CYCLES } from './billingCycles';
import { FormChoice } from './FormChoice';
import styles from './AgreementForm.module.css';
import { FormDateInput } from './FormDateInput';
import { todayKey } from '../../utils/istDay';

const METHODS = ['cash', 'bank_transfer', 'upi', 'cheque', 'other'] as const;

const agreementSchema = z
  .object({
    siteCode: z.string().min(1, 'Select a site'),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().optional(),
    billingCycle: z.enum(['monthly', 'weekly', 'yearly']),
    paymentDueDays: z.number().int().min(0).max(365),
    securityDeposit: z.number().min(0).optional(),
    deliveryCartage: z.number().min(0).optional(),
    returnCartage: z.number().min(0).optional(),
    loadingCharge: z.number().min(0).optional(),
    unloadingCharge: z.number().min(0).optional(),
    rates: z
      .array(
        z.object({
          itemId: z.string().min(1, 'Select an item'),
          ratePerDay: z.number().min(0, 'Rate must be positive'),
          damageRate: z.number().min(0, 'Damage rate must be positive'),
          shortRate: z.number().min(0, 'Short rate must be positive'),
          openingBalance: z.number().min(0, 'Opening stock must be non-negative'),
        })
      )
      .min(1, 'Add at least one item rate'),
    /** "Received now": the security deposit handed over with the agreement */
    receivedNow: z.boolean(),
    receivedAmount: z.number().optional(),
    receivedDate: z.string().optional(),
    receivedMethod: z.enum(METHODS),
  })
  .superRefine((v, ctx) => {
    if (!v.receivedNow) return;
    if (!(typeof v.receivedAmount === 'number' && v.receivedAmount > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['receivedAmount'],
        message: 'Amount must be positive',
      });
    }
    if (!v.receivedDate) {
      ctx.addIssue({ code: 'custom', path: ['receivedDate'], message: 'Date is required' });
    }
  });

type FormData = z.infer<typeof agreementSchema>;

/** Every item at its usual rates, by category as the form lists them */
const usualRates = (items: Inventory[]): FormData['rates'] =>
  [...items]
    .sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0))
    .map(item => ({
      itemId: item._id,
      ratePerDay: item.defaultRatePerDay ?? 0,
      ...defaultLossRates(item),
      openingBalance: 0,
    }));

interface AgreementFormProps {
  inventoryItems: Inventory[];
  /** Sites available for the party */
  sites: Site[];
  /** Existing agreements for the party (to filter out sites with active agreements) */
  existingAgreements: Agreement[];
  onSubmit: (data: CreateAgreementInput) => Promise<void>;
  /** Only used when the form renders its own actions (no `formId`) */
  onCancel?: () => void;
  isLoading?: boolean;
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  /** Opened for one site: it is chosen, with every item at its usual rate */
  startWith?: { siteCode: string; startDate: string };
}

export function AgreementForm({
  inventoryItems,
  sites,
  existingAgreements,
  onSubmit,
  onCancel,
  isLoading,
  formId,
  onDirtyChange,
  startWith,
}: AgreementFormProps) {
  /** Preserves user rate edits across category toggles (itemId -> rate) */
  const rateOverridesRef = useRef<Record<string, number>>({});
  /** Preserves user opening balance edits across category toggles (itemId -> qty) */
  const openingBalanceOverridesRef = useRef<Record<string, number>>({});
  /** Preserves user damage/short rate edits across category toggles */
  const lossOverridesRef = useRef<Record<string, { damageRate?: number; shortRate?: number }>>({});

  /** Group inventory items by category */
  const categorizedItems = useMemo(() => {
    const map = new Map<string, Inventory[]>();
    for (const item of inventoryItems) {
      const existing = map.get(item.category) || [];
      existing.push(item);
      map.set(item.category, existing);
    }
    return map;
  }, [inventoryItems]);

  const allCategories = useMemo(
    () => Array.from(categorizedItems.keys()).sort(),
    [categorizedItems]
  );

  const [selectedCategories, setSelectedCategories] = useState(
    () => new Set<string>(startWith ? allCategories : [])
  );

  /** Fast lookup from itemId to inventory details */
  const inventoryById = useMemo(() => {
    const map = new Map<string, Inventory>();
    for (const item of inventoryItems) {
      map.set(item._id, item);
    }
    return map;
  }, [inventoryItems]);

  /**
   * Filter sites to only show those without active agreements
   */
  const availableSites = useMemo(() => {
    const activeSiteCodes = existingAgreements
      .filter(a => a.status === 'active')
      .map(a => a.siteCode);
    return sites.filter(site => !activeSiteCodes.includes(site.code));
  }, [sites, existingAgreements]);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors, isDirty },
  } = useForm<FormData>({
    resolver: zodResolver(agreementSchema),
    defaultValues: {
      siteCode: startWith?.siteCode ?? '',
      startDate: startWith?.startDate ?? todayKey(),
      // Named although empty: a field missing here makes an untouched form look changed
      endDate: undefined,
      billingCycle: 'monthly',
      paymentDueDays: 15,
      securityDeposit: 0,
      deliveryCartage: 0,
      returnCartage: 0,
      loadingCharge: 0,
      unloadingCharge: 0,
      rates: startWith ? usualRates(inventoryItems) : [],
      receivedNow: false,
      receivedMethod: 'cash',
    },
  });

  const receivedNow = useWatch({ control, name: 'receivedNow' });
  const receivedMethod = useWatch({ control, name: 'receivedMethod' });
  const { currentBusinessId } = useCurrentBusiness();
  const account = useAccountChoice(receivedNow ? currentBusinessId : null, receivedMethod);
  const accountId = receivedNow && account.available ? account.accountId : '';

  /** Ticking "Received now" starts from the agreed deposit and the start date */
  const toggleReceived = (on: boolean) => {
    if (on) {
      const [deposit, start] = getValues(['securityDeposit', 'startDate']);
      if (!getValues('receivedAmount')) setValue('receivedAmount', deposit || undefined);
      if (!getValues('receivedDate')) setValue('receivedDate', start);
    }
  };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const { fields, replace } = useFieldArray({
    control,
    name: 'rates',
  });

  /** Build rates array from a set of selected categories, preserving user overrides */
  const buildRatesFromCategories = useCallback(
    (categories: Set<string>) => {
      const rates: Array<{
        itemId: string;
        ratePerDay: number;
        damageRate: number;
        shortRate: number;
        openingBalance: number;
      }> = [];
      for (const category of Array.from(categories).sort()) {
        const items = categorizedItems.get(category) || [];
        for (const item of items) {
          const loss = defaultLossRates(item);
          const edited = lossOverridesRef.current[item._id];
          rates.push({
            itemId: item._id,
            ratePerDay: rateOverridesRef.current[item._id] ?? item.defaultRatePerDay ?? 0,
            damageRate: edited?.damageRate ?? loss.damageRate,
            shortRate: edited?.shortRate ?? loss.shortRate,
            openingBalance: openingBalanceOverridesRef.current[item._id] ?? 0,
          });
        }
      }
      return rates;
    },
    [categorizedItems]
  );

  /** Toggle a single category on or off */
  const handleCategoryToggle = useCallback(
    (category: string) => {
      setSelectedCategories(prev => {
        const next = new Set(prev);
        if (next.has(category)) {
          next.delete(category);
        } else {
          next.add(category);
        }
        replace(buildRatesFromCategories(next));
        return next;
      });
    },
    [buildRatesFromCategories, replace]
  );

  /** Select all or unselect all categories */
  const handleSelectAllToggle = useCallback(() => {
    const allSelected = selectedCategories.size === allCategories.length;
    if (allSelected) {
      setSelectedCategories(new Set());
      replace([]);
    } else {
      const all = new Set(allCategories);
      setSelectedCategories(all);
      replace(buildRatesFromCategories(all));
    }
  }, [selectedCategories.size, allCategories, buildRatesFromCategories, replace]);

  /** Track user rate/damage/short edits so they survive category re-toggles */
  const handleRowValueChange = useCallback((itemId: string, field: RateField, value: number) => {
    if (field === 'ratePerDay') {
      rateOverridesRef.current[itemId] = value;
    } else {
      lossOverridesRef.current[itemId] = { ...lossOverridesRef.current[itemId], [field]: value };
    }
  }, []);

  /** Track user opening balance edits so they survive category re-toggles */
  const handleOpeningBalanceChange = useCallback(
    (index: number, itemId: string, qty: number) => {
      openingBalanceOverridesRef.current[itemId] = qty;
      setValue(`rates.${index}.openingBalance`, qty);
    },
    [setValue]
  );

  const handleFormSubmit = async (data: FormData) => {
    await onSubmit({
      siteCode: data.siteCode,
      startDate: data.startDate,
      endDate: data.endDate || undefined,
      terms: {
        billingCycle: data.billingCycle,
        paymentDueDays: data.paymentDueDays,
        securityDeposit: data.securityDeposit,
        deliveryCartage: data.deliveryCartage,
        returnCartage: data.returnCartage,
        loadingCharge: data.loadingCharge,
        unloadingCharge: data.unloadingCharge,
      },
      rates: data.rates,
      ...(data.receivedNow && {
        depositReceived: {
          amount: data.receivedAmount as number,
          date: data.receivedDate as string,
          method: data.receivedMethod,
          ...(accountId && { accountId }),
        },
      }),
    });
    if (data.receivedNow && accountId) account.remember(accountId);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onFormSubmit = handleSubmit(handleFormSubmit as any);

  const isAllSelected =
    allCategories.length > 0 && selectedCategories.size === allCategories.length;
  const isSomeSelected = selectedCategories.size > 0 && !isAllSelected;

  return (
    <form id={formId} onSubmit={onFormSubmit} noValidate>
      <div className={styles.columns}>
        <div className={styles.column}>
          <Field
            label="Site"
            required
            error={errors.siteCode?.message}
            hint={
              availableSites.length === 0
                ? 'No sites available. All sites have active agreements.'
                : undefined
            }
          >
            <Select {...register('siteCode')} disabled={isLoading}>
              <option value="">Select a site</option>
              {availableSites.map(site => (
                <option key={site.code} value={site.code}>
                  {site.code} - {site.address.substring(0, 50)}
                  {site.address.length > 50 ? '...' : ''}
                </option>
              ))}
            </Select>
          </Field>

          <div className={styles.pair}>
            <Field label="Start date" required error={errors.startDate?.message}>
              <FormDateInput control={control} name="startDate" disabled={isLoading} clearable />
            </Field>
            <Field label="End date">
              <FormDateInput control={control} name="endDate" disabled={isLoading} clearable />
            </Field>
          </div>

          <div className={styles.pair}>
            <Field label="Billing cycle" required>
              <FormChoice
                control={control}
                name="billingCycle"
                options={BILLING_CYCLES}
                disabled={isLoading}
              />
            </Field>
            <Field label="Payment due" required>
              <Input
                stepper
                suffix="days"
                {...register('paymentDueDays', { valueAsNumber: true })}
                disabled={isLoading}
              />
            </Field>
          </div>

          <div className={styles.pair}>
            <Field label="Security deposit">
              <Input money {...register('securityDeposit', BLANK_IS_ZERO)} disabled={isLoading} />
            </Field>
            <div className={styles.checkCell}>
              <Checkbox
                label="Received now"
                {...register('receivedNow', { onChange: e => toggleReceived(e.target.checked) })}
                disabled={isLoading}
              />
            </div>
          </div>

          {receivedNow && (
            <Fieldset legend="Deposit received">
              <div className={styles.fieldsetBody}>
                <div className={styles.pair}>
                  <Field label="Amount received" required error={errors.receivedAmount?.message}>
                    <Input
                      money
                      {...register('receivedAmount', {
                        // Empty → undefined, never NaN (a hidden NaN would block saving)
                        setValueAs: (v: unknown) =>
                          v === '' || v == null || Number.isNaN(Number(v)) ? undefined : Number(v),
                      })}
                      disabled={isLoading}
                    />
                  </Field>
                  <Field label="Received on" required error={errors.receivedDate?.message}>
                    <FormDateInput
                      control={control}
                      name="receivedDate"
                      disabled={isLoading}
                      clearable
                    />
                  </Field>
                </div>
                <div className={styles.pair}>
                  <Field label="Method">
                    <Select {...register('receivedMethod')} disabled={isLoading}>
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank transfer</option>
                      <option value="upi">UPI</option>
                      <option value="cheque">Cheque</option>
                      <option value="other">Other</option>
                    </Select>
                  </Field>
                  {account.available && (
                    <AccountSelect
                      accounts={account.accounts}
                      value={account.accountId}
                      onChange={account.pick}
                      disabled={isLoading}
                    />
                  )}
                </div>
              </div>
            </Fieldset>
          )}
        </div>

        <div className={styles.column}>
          <Fieldset legend="Transportation charges (optional)">
            <div className={styles.fieldsetBody}>
              <div className={styles.pair}>
                <Field label="Delivery cartage">
                  <Input
                    money
                    {...register('deliveryCartage', BLANK_IS_ZERO)}
                    disabled={isLoading}
                    placeholder="0"
                  />
                </Field>
                <Field label="Return cartage">
                  <Input
                    money
                    {...register('returnCartage', BLANK_IS_ZERO)}
                    disabled={isLoading}
                    placeholder="0"
                  />
                </Field>
              </div>
              <div className={styles.pair}>
                <Field label="Loading charge">
                  <Input
                    money
                    {...register('loadingCharge', BLANK_IS_ZERO)}
                    disabled={isLoading}
                    placeholder="0"
                  />
                </Field>
                <Field label="Unloading charge">
                  <Input
                    money
                    {...register('unloadingCharge', BLANK_IS_ZERO)}
                    disabled={isLoading}
                    placeholder="0"
                  />
                </Field>
              </div>
            </div>
          </Fieldset>
        </div>
      </div>

      <div className={styles.section}>
        <Field
          label="Categories"
          required
          role="group"
          aria-label="Categories"
          error={errors.rates?.message}
          hint={allCategories.length === 0 ? 'No inventory items available.' : undefined}
        >
          {allCategories.length > 0 && (
            <div className={styles.categoryPanel}>
              <Checkbox
                label={isAllSelected ? 'Unselect all' : 'Select all'}
                checked={isAllSelected}
                ref={el => {
                  if (el) el.indeterminate = isSomeSelected;
                }}
                onChange={handleSelectAllToggle}
                disabled={isLoading}
              />
              {allCategories.map(category => {
                const items = categorizedItems.get(category) || [];
                return (
                  <Checkbox
                    key={category}
                    label={`${category} (${items.length} ${items.length === 1 ? 'item' : 'items'})`}
                    checked={selectedCategories.has(category)}
                    onChange={() => handleCategoryToggle(category)}
                    disabled={isLoading}
                  />
                );
              })}
            </div>
          )}
        </Field>
      </div>

      {fields.length > 0 && (
        <div className={styles.section}>
          <span className={styles.gridTitle}>Selected items ({fields.length})</span>
          <div className={styles.gridScroll}>
            <Table aria-label="Selected items">
              <THead>
                <Tr>
                  <Th>Code</Th>
                  <Th>Name</Th>
                  <Th hideOnMobile>Category</Th>
                  <Th align="right">Rate/day</Th>
                  <Th align="right">Damage rate</Th>
                  <Th align="right">Short rate</Th>
                  <Th align="right">Opening stock</Th>
                </Tr>
              </THead>
              <TBody>
                {fields.map((field, index) => {
                  const item = inventoryById.get(field.itemId);
                  return (
                    <Tr key={field.id}>
                      <Td mono nowrap>
                        {item?.code || '-'}
                      </Td>
                      <Td>{item?.name || '-'}</Td>
                      <Td hideOnMobile>{item?.category || '-'}</Td>
                      <RateRowFields
                        index={index}
                        register={register}
                        errors={errors}
                        namePrefix="rates"
                        itemName={item?.name}
                        disabled={isLoading}
                        onValueChange={(rateField, value) =>
                          handleRowValueChange(field.itemId, rateField, value)
                        }
                      />
                      <Td align="right">
                        <input type="hidden" {...register(`rates.${index}.itemId`)} />
                        <Input
                          mono
                          grouped
                          type="number"
                          step="1"
                          min="0"
                          aria-label={`Opening stock for ${item?.name ?? 'item'}`}
                          {...register(`rates.${index}.openingBalance`, { valueAsNumber: true })}
                          onChange={e =>
                            handleOpeningBalanceChange(
                              index,
                              field.itemId,
                              parseFloat(e.target.value) || 0
                            )
                          }
                          disabled={isLoading}
                          className={styles.rateInput}
                          placeholder="0"
                        />
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          </div>
        </div>
      )}

      {!formId && (
        <div className={styles.actions}>
          <Button onClick={onCancel} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={isLoading}>
            Create agreement
          </Button>
        </div>
      )}
    </form>
  );
}
