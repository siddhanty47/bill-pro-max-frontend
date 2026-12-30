/**
 * Inventory form component
 */
import { useState, useCallback, useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { Inventory, CreateInventoryInput } from '../../types';
import {
  useLazyCheckInventoryCodeExistsQuery,
  useLazyGenerateInventoryCodeQuery,
  useGetInventoryCategoriesQuery,
} from '../../api/inventoryApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import { Button, Field, Fieldset, FormErrorSummary, Input, Select, Textarea } from '../ui';
import { BLANK_IS_ZERO, FORM_MODE, focusFirstError, openSectionOf } from './formUx';
import { MoreDetails } from './MoreDetails';
import { optionalNumber } from './optionalNumber';
import { formatMoney } from '../../utils/format';
import { DEFAULT_HSN, itemHsnSchema } from '../../utils/gstCodes';
import styles from './InventoryForm.module.css';

const inventorySchema = z.object({
  code: z.string().min(1, 'Code is required').max(20),
  name: z.string().min(1, 'Name is required').max(100),
  category: z.string().min(1, 'Category is required').max(50),
  totalQuantity: z.number().int().min(0, 'Quantity must be positive'),
  unit: z.string().min(1, 'Unit is required').max(20),
  description: z.string().max(500).optional(),
  defaultRatePerDay: z.number().min(0).optional(),
  damageRate: z.number().min(0).optional(),
  costPrice: z.number().min(0).optional(),
  hsnCode: itemHsnSchema.optional(),
});

type FormData = z.infer<typeof inventorySchema>;

interface InventoryFormProps {
  initialData?: Inventory;
  onSubmit: (data: CreateInventoryInput) => Promise<void>;
  /** Only used when the form renders its own actions (no `formId`) */
  onCancel?: () => void;
  isLoading?: boolean;
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
}

const MONEY_FIELDS = ['defaultRatePerDay', 'damageRate', 'costPrice'] as const;

const FIELD_ORDER = ['name', 'code', 'category', 'unit', 'totalQuantity'];

const LABELS: Record<string, string> = {
  name: 'Item name',
  code: 'Item code',
  category: 'Category',
  unit: 'Unit',
  totalQuantity: 'Total quantity',
  defaultRatePerDay: 'Daily rate',
  damageRate: 'Damage charge',
  costPrice: 'Cost price',
  hsnCode: 'HSN code',
  description: 'Description',
};

export function InventoryForm({
  initialData,
  onSubmit,
  onCancel,
  isLoading,
  formId,
  onDirtyChange,
}: InventoryFormProps) {
  const { currentBusinessId, currentBusiness } = useCurrentBusiness();
  const [codeError, setCodeError] = useState<string | null>(null);
  const [checkCodeExists] = useLazyCheckInventoryCodeExistsQuery();
  const [generateCode] = useLazyGenerateInventoryCodeQuery();

  const { data: existingCategories } = useGetInventoryCategoriesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  /** Map category strings to AutocompleteItem format for CodeAutocomplete */
  const categoryAutocompleteItems: AutocompleteItem[] = useMemo(() => {
    if (!existingCategories) return [];
    return existingCategories.map(cat => ({
      code: cat,
      label: cat,
      id: cat,
    }));
  }, [existingCategories]);

  const [categoryValue, setCategoryValue] = useState(initialData?.category || '');

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isDirty, submitCount },
    getValues,
    setValue,
    setFocus,
    setError,
  } = useForm<FormData>({
    ...FORM_MODE,
    resolver: zodResolver(inventorySchema),
    defaultValues: initialData
      ? {
          code: initialData.code,
          name: initialData.name,
          category: initialData.category,
          totalQuantity: initialData.totalQuantity,
          unit: initialData.unit,
          description: initialData.description || '',
          defaultRatePerDay: initialData.defaultRatePerDay,
          damageRate: initialData.damageRate,
          costPrice: initialData.costPrice,
          hsnCode: initialData.hsnCode ?? '',
        }
      : {
          code: '',
          unit: 'pcs',
          hsnCode: '',
        },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const [unit, costPrice, hsnCode, description] = useWatch({
    control,
    name: ['unit', 'costPrice', 'hsnCode', 'description'],
  });

  /** Sync local category state with react-hook-form */
  const handleCategoryChange = useCallback(
    (value: string) => {
      setCategoryValue(value);
      setValue('category', value, { shouldValidate: true, shouldDirty: true });
    },
    [setValue]
  );

  /**
   * Handle code change to validate uniqueness
   */
  const handleCodeBlur = useCallback(async () => {
    const code = getValues('code');

    if (!code || !currentBusinessId) return;

    // Skip check if editing and code hasn't changed
    if (initialData && initialData.code === code) {
      setCodeError(null);
      return;
    }

    try {
      const exists = await checkCodeExists({ businessId: currentBusinessId, code }).unwrap();
      if (exists) {
        setCodeError('This code already exists');
      } else {
        setCodeError(null);
      }
    } catch {
      // Silently fail
    }
  }, [currentBusinessId, checkCodeExists, getValues, initialData]);

  /**
   * Suggest a free code from the item name when the code is still empty
   */
  const handleNameBlur = useCallback(async () => {
    const name = getValues('name')?.trim();
    if (!name || getValues('code') || !currentBusinessId) return;

    try {
      const code = await generateCode({ businessId: currentBusinessId, name }).unwrap();
      if (!getValues('code')) {
        setValue('code', code, { shouldValidate: true });
        setCodeError(null);
      }
    } catch {
      // Leave the code for the user to type
    }
  }, [currentBusinessId, generateCode, getValues, setValue]);

  const handleFormSubmit = async (data: FormData) => {
    if (codeError) return;
    // The server keeps a stored rate when the field is left out, so an emptied rate would
    // look saved but stay. Ask for 0 instead.
    const emptied = MONEY_FIELDS.filter(f => initialData?.[f] != null && data[f] === undefined);
    if (emptied.length) {
      emptied.forEach(f =>
        setError(f, { type: 'manual', message: "This can't be left empty; enter 0 instead" })
      );
      emptied.forEach(openSectionOf);
      setFocus(emptied[0]);
      return;
    }

    await onSubmit({
      code: data.code.toUpperCase(),
      name: data.name,
      category: data.category,
      totalQuantity: data.totalQuantity,
      unit: data.unit,
      description: data.description,
      defaultRatePerDay: data.defaultRatePerDay,
      damageRate: data.damageRate,
      costPrice: data.costPrice,
      hsnCode: data.hsnCode,
    });
  };

  const onFormSubmit = handleSubmit(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    handleFormSubmit as any,
    e => focusFirstError(e, setFocus, FIELD_ORDER)
  );

  const money = (
    field: 'defaultRatePerDay' | 'damageRate' | 'costPrice',
    label: string,
    suffix?: string
  ) => (
    <Field label={`${label}`} error={errors[field]?.message}>
      <Input
        money
        suffix={suffix}
        {...register(field, { setValueAs: optionalNumber })}
        disabled={isLoading}
      />
    </Field>
  );

  return (
    <form id={formId} onSubmit={onFormSubmit} noValidate className={styles.form}>
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
        order={FIELD_ORDER}
      />
      <Fieldset legend="Item">
        <div className={styles.row}>
          <div className={styles.nameGroup}>
            <Field label="Item name" required error={errors.name?.message}>
              <Input
                autoComplete="off"
                {...register('name')}
                onBlur={e => {
                  register('name').onBlur(e);
                  handleNameBlur();
                }}
                disabled={isLoading}
              />
            </Field>
          </div>
          <div className={styles.codeGroup}>
            <Field
              label="Item code"
              required
              error={errors.code?.message ?? codeError ?? undefined}
            >
              <Input
                mono
                autoComplete="off"
                {...register('code')}
                onBlur={e => {
                  register('code').onBlur(e);
                  handleCodeBlur();
                }}
                disabled={isLoading}
                uppercase
                placeholder="Filled from the name"
              />
            </Field>
          </div>
        </div>

        <CodeAutocomplete
          label="Category"
          placeholder="Select or type a new category..."
          value={categoryValue}
          onChange={handleCategoryChange}
          items={categoryAutocompleteItems}
          onSelect={item => handleCategoryChange(item.label)}
          disabled={isLoading}
          error={errors.category?.message}
          required
        />
      </Fieldset>

      <Fieldset legend="Stock">
        <div className={styles.row}>
          {!initialData && (
            <div className={styles.group}>
              <Field label="Total quantity" error={errors.totalQuantity?.message}>
                <Input
                  mono
                  grouped
                  type="number"
                  inputMode="numeric"
                  placeholder="0"
                  suffix={unit}
                  {...register('totalQuantity', BLANK_IS_ZERO)}
                  disabled={isLoading}
                />
              </Field>
            </div>
          )}
          <div className={styles.group}>
            <Field label="Unit" required error={errors.unit?.message}>
              <Select {...register('unit')} disabled={isLoading}>
                <option value="pcs">Pieces</option>
                <option value="meters">Meters</option>
                <option value="kg">Kilograms</option>
                <option value="tons">Tons</option>
                <option value="sets">Sets</option>
              </Select>
            </Field>
          </div>
        </div>
      </Fieldset>

      <Fieldset legend="Rates">
        <div className={styles.row}>
          <div className={styles.group}>{money('defaultRatePerDay', 'Daily rate', '/ day')}</div>
          <div className={styles.group}>{money('damageRate', 'Damage charge')}</div>
        </div>
      </Fieldset>

      <MoreDetails
        items={[
          { label: 'Cost price', value: costPrice != null && formatMoney(costPrice) },
          { label: 'HSN code', value: hsnCode },
          { label: 'Description', value: description },
        ]}
      >
        {money('costPrice', 'Cost price')}
        <Field
          label="HSN code"
          hint="Printed on challans. Leave blank to use the business default."
          error={errors.hsnCode?.message}
        >
          <Input
            mono
            inputMode="numeric"
            maxLength={8}
            placeholder={currentBusiness?.settings?.defaultHsnCode ?? DEFAULT_HSN}
            {...register('hsnCode')}
            disabled={isLoading}
          />
        </Field>
        <Field label="Description" error={errors.description?.message}>
          <Textarea {...register('description')} rows={3} disabled={isLoading} />
        </Field>
      </MoreDetails>

      {!formId && (
        <div className={styles.actions}>
          <Button onClick={onCancel} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={isLoading}>
            {initialData ? 'Update item' : 'Add item'}
          </Button>
        </div>
      )}
    </form>
  );
}
