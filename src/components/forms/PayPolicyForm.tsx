/**
 * @file Pay policy form (inside a FormDialog): pay type, shift, weekly offs, overtime rule,
 * off-day rule and paid leave, with a live plain-language preview.
 */
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Button,
  Checkbox,
  Field,
  Fieldset,
  FormErrorSummary,
  Input,
  SegmentedControl,
  Select,
} from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { policySummary, WEEKDAYS } from '../../pages/team/policySummary';
import type {
  CreatePayPolicyInput,
  OffDayKind,
  OvertimeKind,
  PayPolicy,
  PolicyRules,
} from '../../types';
import styles from './PayPolicyForm.module.css';

/** Day wage used for the worked example in the preview */
const SAMPLE_DAY_WAGE = 600;
const MULTIPLIER_CHIPS = ['1', '1.5', '2'];

const OVERTIME_OPTIONS: { value: OvertimeKind; label: string }[] = [
  { value: 'none', label: 'No overtime pay' },
  { value: 'hour_amount', label: '₹ per hour' },
  { value: 'hour_multiplier', label: '× hourly wage' },
  { value: 'shift_amount', label: '₹ per extra shift' },
  { value: 'shift_multiplier', label: '× day wage per extra shift' },
];

const OFF_DAY_OPTIONS: { value: OffDayKind; label: string }[] = [
  { value: 'day_multiplier', label: '× day wage' },
  { value: 'day_amount', label: '₹ per day' },
];

const isMultiplier = (kind: string): boolean => kind.endsWith('multiplier');

const num = (s: string): number => Number(s);
const isNum = (s: string): boolean => s.trim() !== '' && Number.isFinite(Number(s));

const schema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(60, 'At most 60 characters'),
    payType: z.enum(['monthly', 'daily']),
    shiftHours: z
      .string()
      .refine(s => isNum(s) && num(s) >= 1 && num(s) <= 24, 'Shift must be 1 to 24 hours'),
    weeklyOffs: z.array(z.number()),
    overtimeKind: z.enum([
      'none',
      'hour_amount',
      'hour_multiplier',
      'shift_amount',
      'shift_multiplier',
    ]),
    overtimeValue: z.string(),
    offDayKind: z.enum(['day_amount', 'day_multiplier']),
    offDayValue: z.string(),
    leavePer: z.enum(['month', 'year']),
    leaveDays: z
      .string()
      .refine(s => isNum(s) && num(s) >= 0 && num(s) <= 366, 'Enter 0 to 366 days'),
    carryForward: z.boolean(),
    carryCap: z.string(),
  })
  .superRefine((v, ctx) => {
    const checkValue = (kind: string, value: string, path: 'overtimeValue' | 'offDayValue') => {
      if (kind === 'none') return;
      if (!isNum(value) || num(value) < 0) {
        ctx.addIssue({ code: 'custom', path: [path], message: 'Enter a number, 0 or more' });
      } else if (isMultiplier(kind) && num(value) > 5) {
        ctx.addIssue({ code: 'custom', path: [path], message: 'A multiplier can be at most 5' });
      }
    };
    checkValue(v.overtimeKind, v.overtimeValue, 'overtimeValue');
    checkValue(v.offDayKind, v.offDayValue, 'offDayValue');
    if (v.carryForward && !(isNum(v.carryCap) && num(v.carryCap) >= 0 && num(v.carryCap) <= 366)) {
      ctx.addIssue({ code: 'custom', path: ['carryCap'], message: 'Enter 0 to 366 days' });
    }
  });

type FormData = z.infer<typeof schema>;

const LABELS: Record<string, string> = {
  name: 'Policy name',
  shiftHours: 'Shift hours',
  overtimeValue: 'Overtime value',
  offDayValue: 'Off-day value',
  leaveDays: 'Paid leave days',
  carryCap: 'Carry up to',
};

function toRules(v: FormData): PolicyRules {
  return {
    payType: v.payType,
    shiftHours: isNum(v.shiftHours) ? num(v.shiftHours) : 0,
    weeklyOffs: [...v.weeklyOffs].sort((a, b) => a - b),
    overtime: {
      kind: v.overtimeKind,
      value: v.overtimeKind === 'none' || !isNum(v.overtimeValue) ? 0 : num(v.overtimeValue),
    },
    offDayWork: { kind: v.offDayKind, value: isNum(v.offDayValue) ? num(v.offDayValue) : 0 },
    paidLeave: {
      per: v.leavePer,
      days: isNum(v.leaveDays) ? num(v.leaveDays) : 0,
      carryForward: v.carryForward,
      carryCap: v.carryForward && isNum(v.carryCap) ? num(v.carryCap) : 0,
    },
  };
}

function defaults(p?: PayPolicy): FormData {
  return {
    name: p?.name ?? '',
    payType: p?.payType ?? 'monthly',
    shiftHours: String(p?.shiftHours ?? 9),
    weeklyOffs: p?.weeklyOffs ?? [0],
    overtimeKind: p?.overtime.kind ?? 'none',
    overtimeValue: String(p?.overtime.value ?? 0),
    offDayKind: p?.offDayWork.kind ?? 'day_multiplier',
    offDayValue: String(p?.offDayWork.value ?? 1),
    leavePer: p?.paidLeave.per ?? 'year',
    leaveDays: String(p?.paidLeave.days ?? 0),
    carryForward: p?.paidLeave.carryForward ?? false,
    carryCap: String(p?.paidLeave.carryCap ?? 0),
  };
}

interface PayPolicyFormProps {
  initialData?: PayPolicy;
  onSubmit: (data: CreatePayPolicyInput) => void | Promise<void>;
  /** The FormDialog's form id: the dialog owns Cancel and Save */
  formId: string;
  onDirtyChange?: (dirty: boolean) => void;
}

export function PayPolicyForm({
  initialData,
  onSubmit,
  formId,
  onDirtyChange,
}: PayPolicyFormProps) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setFocus,
    formState: { errors, isDirty, submitCount },
  } = useForm<FormData>({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: defaults(initialData),
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const values = useWatch({ control }) as FormData;
  const rules = toRules({ ...defaults(initialData), ...values });
  const summary = policySummary(rules, { dayWage: SAMPLE_DAY_WAGE });

  const toggleOff = (day: number) => {
    const offs = values.weeklyOffs ?? [];
    const next = offs.includes(day) ? offs.filter(d => d !== day) : [...offs, day];
    setValue('weeklyOffs', next, { shouldDirty: true });
  };

  const unitOf = (kind: string) => (isMultiplier(kind) ? '×' : '₹');

  const multiplierChips = (field: 'overtimeValue' | 'offDayValue', label: string) => (
    <div role="group" aria-label={label} className={styles.chips}>
      {MULTIPLIER_CHIPS.map(c => (
        <Button
          key={c}
          size="sm"
          aria-pressed={values[field] === c}
          onClick={() => setValue(field, c, { shouldDirty: true, shouldValidate: true })}
        >
          {`${c}×`}
        </Button>
      ))}
    </div>
  );

  return (
    <form
      id={formId}
      className={styles.form}
      noValidate
      onSubmit={handleSubmit(
        v => onSubmit({ name: v.name.trim(), ...toRules(v) }),
        e => focusFirstError(e, setFocus)
      )}
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />

      <Field label="Policy name" required error={errors.name?.message}>
        <Input autoComplete="off" placeholder="Site labour" {...register('name')} />
      </Field>

      <div className={styles.row}>
        <Field label="Pay">
          <SegmentedControl
            label="Pay"
            value={values.payType ?? 'monthly'}
            onChange={v => setValue('payType', v, { shouldDirty: true })}
            options={[
              { value: 'monthly', label: 'Monthly' },
              { value: 'daily', label: 'Daily' },
            ]}
          />
        </Field>
        <Field label="Shift length" error={errors.shiftHours?.message}>
          <Input
            stepper
            step="0.5"
            inputMode="decimal"
            suffix="hours"
            {...register('shiftHours')}
          />
        </Field>
      </div>

      <Fieldset legend="Weekly off">
        <div className={styles.chips}>
          {WEEKDAYS.map((d, i) => (
            <Button
              key={d}
              size="sm"
              aria-pressed={(values.weeklyOffs ?? []).includes(i)}
              onClick={() => toggleOff(i)}
            >
              {d}
            </Button>
          ))}
        </div>
      </Fieldset>

      <Fieldset legend="Overtime">
        <div className={styles.stack}>
          <Field label="Overtime pay">
            <Select {...register('overtimeKind')}>
              {OVERTIME_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          {values.overtimeKind !== 'none' && (
            <>
              <Field label="Overtime value" error={errors.overtimeValue?.message}>
                <Input
                  mono
                  grouped
                  prefix={unitOf(values.overtimeKind)}
                  inputMode="decimal"
                  {...register('overtimeValue')}
                />
              </Field>
              {isMultiplier(values.overtimeKind) &&
                multiplierChips('overtimeValue', 'Overtime multiplier')}
            </>
          )}
        </div>
      </Fieldset>

      <Fieldset legend="Off day or holiday worked">
        <div className={styles.stack}>
          <div className={styles.row}>
            <Field label="Pay as">
              <Select {...register('offDayKind')}>
                {OFF_DAY_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Off-day value" error={errors.offDayValue?.message}>
              <Input
                mono
                grouped
                prefix={unitOf(values.offDayKind)}
                inputMode="decimal"
                {...register('offDayValue')}
              />
            </Field>
          </div>
          {isMultiplier(values.offDayKind) && multiplierChips('offDayValue', 'Off-day multiplier')}
        </div>
      </Fieldset>

      <Fieldset legend="Paid leave">
        <div className={styles.stack}>
          <div className={styles.row}>
            <Field label="Paid leave" error={errors.leaveDays?.message}>
              <Input
                stepper
                step="0.5"
                inputMode="decimal"
                suffix="days"
                {...register('leaveDays')}
              />
            </Field>
            <Field label="Per">
              <SegmentedControl
                label="Paid leave per"
                value={values.leavePer ?? 'year'}
                onChange={v => setValue('leavePer', v, { shouldDirty: true })}
                options={[
                  { value: 'year', label: 'Year' },
                  { value: 'month', label: 'Month' },
                ]}
              />
            </Field>
          </div>
          <Checkbox label="Carry unused leave into next year" {...register('carryForward')} />
          {values.carryForward && (
            <Field label="Carry up to" error={errors.carryCap?.message}>
              <Input
                stepper
                step="0.5"
                inputMode="decimal"
                suffix="days"
                {...register('carryCap')}
              />
            </Field>
          )}
        </div>
      </Fieldset>

      <Fieldset legend="Preview">
        <ul className={styles.stack} aria-label="Policy preview">
          <li>{summary.offs}</li>
          <li>Overtime: {summary.overtime}</li>
          <li>{summary.offDay}</li>
          <li>{summary.leave}</li>
        </ul>
      </Fieldset>
    </form>
  );
}
