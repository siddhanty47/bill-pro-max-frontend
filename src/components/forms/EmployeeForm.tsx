/**
 * @file Employee form component (general-purpose)
 * @description Form for creating/editing employees of all types.
 * Supports conditional fields based on employee type and salary type. When the business has
 * pay policies, a policy picker replaces the salary type and overtime rate, with optional
 * per-employee overrides of the policy's numbers.
 */
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  Employee,
  CreateEmployeeInput,
  PayPolicy,
  PayOverridesInput,
  UpdateEmployeeInput,
} from '../../types';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useGetPayPoliciesQuery } from '../../api/payPolicyApi';
import { useGetMembersQuery } from '../../api/memberApi';
import { useGetEmployeesQuery } from '../../api/employeeApi';
import { policySummary } from '../../pages/team/policySummary';
import { Button, Field, Fieldset, FormErrorSummary, Input, Select, Textarea } from '../ui';
import { FORM_MODE, focusFirstError } from './formUx';
import { FormChoice } from './FormChoice';
import { MoreDetails } from './MoreDetails';
import styles from './EmployeeForm.module.css';
import { FormDateInput } from './FormDateInput';

const EMPLOYEE_TYPES = [
  { value: 'general', label: 'General' },
  { value: 'transporter', label: 'Transporter' },
  { value: 'worker', label: 'Worker' },
  { value: 'operator', label: 'Operator' },
  { value: 'supervisor', label: 'Supervisor' },
] as const;

const SALARY_TYPES = [
  { value: '', label: 'Not set' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'daily', label: 'Daily' },
];

const amount = z.string().optional().or(z.literal(''));

const NEGATIVE_MESSAGE = 'Enter 0 or more';
const MAX_MULTIPLIER = 5;
const isNegative = (v: string | undefined) => !!v && Number(v) < 0;

const employeeFields = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  phone: z.string().max(20).optional().or(z.literal('')),
  type: z.enum(['general', 'transporter', 'worker', 'operator', 'supervisor']),
  designation: z.string().max(100).optional().or(z.literal('')),
  address: z.string().max(500).optional().or(z.literal('')),
  joiningDate: z.string().optional().or(z.literal('')),
  salaryType: z.enum(['monthly', 'daily']).optional().or(z.literal('')),
  monthlySalary: amount,
  dailyRate: amount,
  overtimeRatePerHour: amount,
  vehicleNumber: z.string().max(20).optional().or(z.literal('')),
  emergencyContactName: z.string().max(100).optional().or(z.literal('')),
  emergencyContactPhone: z.string().max(20).optional().or(z.literal('')),
  notes: z.string().max(1000).optional().or(z.literal('')),
  payPolicyId: z.string().optional(),
  memberUserId: z.string().optional(),
  ovOvertime: amount,
  ovOffDay: amount,
  ovLeave: amount,
});

/**
 * Salary amounts must be 0 or more, but only the ones on screen for the chosen salary
 * type: a value left in a field hidden by a type switch is never submitted, so it must
 * not block the submit either.
 */
const employeeSchema = employeeFields.superRefine((data, ctx) => {
  const visible: (keyof typeof data)[] = [];
  if (data.salaryType === 'monthly') visible.push('monthlySalary');
  if (data.salaryType === 'daily') visible.push('dailyRate');
  if (data.salaryType) visible.push('overtimeRatePerHour');
  visible.push('ovOvertime', 'ovOffDay', 'ovLeave');
  for (const key of visible) {
    if (isNegative(data[key])) {
      ctx.addIssue({ code: 'custom', path: [key], message: NEGATIVE_MESSAGE });
    }
  }
});

type FormData = z.infer<typeof employeeSchema>;

interface EmployeeFormProps {
  initialData?: Employee;
  onSubmit: (data: CreateEmployeeInput) => Promise<void>;
  /** Only used when the form renders its own actions (no `formId`) */
  onCancel?: () => void;
  isLoading?: boolean;
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
}

const LABELS: Record<string, string> = {
  name: 'Name',
  phone: 'Phone',
  monthlySalary: 'Monthly salary',
  dailyRate: 'Daily rate',
  overtimeRatePerHour: 'Overtime rate',
  emergencyContactName: 'Emergency contact name',
  emergencyContactPhone: 'Emergency contact phone',
  ovOvertime: 'Overtime override',
  ovOffDay: 'Off-day override',
  ovLeave: 'Paid leave override',
};

const OVERTIME_OVERRIDE_LABEL: Record<string, string> = {
  hour_amount: 'Overtime per hour',
  hour_multiplier: 'Overtime (× hourly wage)',
  shift_amount: 'Overtime per extra shift',
  shift_multiplier: 'Overtime (× day wage per shift)',
};

const OFF_DAY_OVERRIDE_LABEL: Record<string, string> = {
  day_amount: 'Off day worked, per day',
  day_multiplier: 'Off day worked (× day wage)',
};

const str = (n: number | undefined): string => (n == null ? '' : String(n));

/** Override numbers for the payload: blanks become null on edit (clears), omitted on create */
function overridesPayload(
  data: { ovOvertime?: string; ovOffDay?: string; ovLeave?: string },
  isEdit: boolean
): PayOverridesInput | undefined {
  const pick = (v?: string) => (v ? parseFloat(v) : isEdit ? null : undefined);
  const out: PayOverridesInput = {
    overtimeValue: pick(data.ovOvertime),
    offDayValue: pick(data.ovOffDay),
    paidLeaveDays: pick(data.ovLeave),
  };
  for (const k of Object.keys(out) as (keyof PayOverridesInput)[]) {
    if (out[k] === undefined) delete out[k];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function EmployeeForm({
  initialData,
  onSubmit,
  onCancel,
  isLoading,
  formId,
  onDirtyChange,
}: EmployeeFormProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const { data: allPolicies } = useGetPayPoliciesQuery(
    { businessId: currentBusinessId ?? '', includeArchived: true },
    { skip: !currentBusinessId }
  );
  // Active policies, plus an archived one the employee is still on
  const policies: PayPolicy[] = (allPolicies ?? []).filter(
    p => !p.isArchived || p._id === initialData?.payPolicyId
  );
  const policyMode = policies.length > 0;
  // Logins to link: members of the business that no other employee holds
  const businessId = currentBusinessId ?? '';
  const { data: members } = useGetMembersQuery(businessId, { skip: !businessId });
  const { data: others } = useGetEmployeesQuery({ businessId }, { skip: !businessId });
  const taken = new Set(
    (others?.data ?? [])
      .filter(e => e._id !== initialData?._id && e.memberUserId)
      .map(e => e.memberUserId)
  );
  const logins: { userId: string; label: string }[] = (members?.data ?? [])
    .filter(m => !taken.has(m.userId))
    .map(m => ({ userId: m.userId, label: `${m.name ?? m.email} (${m.email})` }));
  // The current link has an option from the first render, so the select keeps its value
  const current = initialData?.memberUserId;
  if (current && !logins.some(l => l.userId === current)) {
    logins.unshift({ userId: current, label: members ? 'A former member' : 'Current login' });
  }
  const offerStandard = !!initialData && !initialData.payPolicyId;

  const {
    control,
    register,
    handleSubmit,
    setFocus,
    setValue,
    getValues,
    setError,
    formState: { errors, isDirty, submitCount },
  } = useForm<FormData>({
    ...FORM_MODE,
    resolver: zodResolver(employeeSchema),
    defaultValues: initialData
      ? {
          name: initialData.name,
          phone: initialData.phone || '',
          type: initialData.type,
          designation: initialData.designation || '',
          address: initialData.address || '',
          joiningDate: initialData.joiningDate
            ? new Date(initialData.joiningDate).toISOString().split('T')[0]
            : '',
          salaryType: initialData.salaryType || '',
          monthlySalary: initialData.monthlySalary?.toString() || '',
          dailyRate: initialData.dailyRate?.toString() || '',
          overtimeRatePerHour: initialData.overtimeRatePerHour?.toString() || '',
          vehicleNumber: initialData.details?.vehicleNumber || '',
          emergencyContactName: initialData.emergencyContact?.name || '',
          emergencyContactPhone: initialData.emergencyContact?.phone || '',
          notes: initialData.notes || '',
          payPolicyId: initialData.payPolicyId ?? '',
          memberUserId: initialData.memberUserId ?? '',
          ovOvertime: str(initialData.overrides?.overtimeValue),
          ovOffDay: str(initialData.overrides?.offDayValue),
          ovLeave: str(initialData.overrides?.paidLeaveDays),
        }
      : {
          name: '',
          phone: '',
          type: 'general',
          designation: '',
          address: '',
          joiningDate: '',
          salaryType: '',
          monthlySalary: '',
          dailyRate: '',
          overtimeRatePerHour: '',
          vehicleNumber: '',
          emergencyContactName: '',
          emergencyContactPhone: '',
          notes: '',
          payPolicyId: '',
          memberUserId: '',
          ovOvertime: '',
          ovOffDay: '',
          ovLeave: '',
        },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const [ovOvertime, ovOffDay, ovLeave, address, ecName, ecPhone, notes] = useWatch({
    control,
    name: [
      'ovOvertime',
      'ovOffDay',
      'ovLeave',
      'address',
      'emergencyContactName',
      'emergencyContactPhone',
      'notes',
    ],
  });
  const employeeType = useWatch({ control, name: 'type' });
  const salaryType = useWatch({ control, name: 'salaryType' });
  const payPolicyId = useWatch({ control, name: 'payPolicyId' });
  const policy = policies.find(p => p._id === payPolicyId);

  // A new employee starts on the business default policy once policies load
  const defaultPolicyId = policies.find(p => p.isDefault)?._id ?? policies[0]?._id;
  useEffect(() => {
    if (!initialData && defaultPolicyId && !getValues('payPolicyId')) {
      setValue('payPolicyId', defaultPolicyId);
    }
  }, [initialData, defaultPolicyId, getValues, setValue]);

  // The policy decides the pay type, so the right salary field shows and validates
  useEffect(() => {
    if (policy && getValues('salaryType') !== policy.payType) {
      setValue('salaryType', policy.payType);
    }
  }, [policy, getValues, setValue]);

  const handleFormSubmit = async (data: FormData) => {
    const payload: CreateEmployeeInput = {
      name: data.name,
      phone: data.phone || undefined,
      type: data.type,
      designation: data.designation || undefined,
      address: data.address || undefined,
      joiningDate: data.joiningDate || undefined,
      notes: data.notes || undefined,
    };

    const chosen = policyMode ? policies.find(p => p._id === data.payPolicyId) : undefined;
    if (chosen) {
      // Overrides of a multiplier kind follow the policy's own 0–5 cap
      const over = (
        [
          ['ovOvertime', chosen.overtime.kind],
          ['ovOffDay', chosen.offDayWork.kind],
        ] as const
      ).find(([key, kind]) => kind.endsWith('multiplier') && Number(data[key]) > MAX_MULTIPLIER);
      if (over) {
        setError(
          over[0],
          { message: `A multiplier can be at most ${MAX_MULTIPLIER}` },
          { shouldFocus: true }
        );
        return;
      }
      payload.payPolicyId = chosen._id;
      if (chosen.payType === 'monthly' && data.monthlySalary) {
        payload.monthlySalary = parseFloat(data.monthlySalary);
      }
      if (chosen.payType === 'daily' && data.dailyRate) {
        payload.dailyRate = parseFloat(data.dailyRate);
      }
      const overrides = overridesPayload(data, !!initialData);
      if (overrides) payload.overrides = overrides;
    } else {
      // Built-in Standard (no policy): salary type and ₹/hour overtime set here
      if (data.salaryType === 'monthly' || data.salaryType === 'daily') {
        payload.salaryType = data.salaryType;
      }
      if (data.salaryType === 'monthly' && data.monthlySalary) {
        payload.monthlySalary = parseFloat(data.monthlySalary);
      }
      if (data.salaryType === 'daily' && data.dailyRate) {
        payload.dailyRate = parseFloat(data.dailyRate);
      }
      if (data.overtimeRatePerHour) {
        payload.overtimeRatePerHour = parseFloat(data.overtimeRatePerHour);
      }
    }

    // Transporter details
    if (data.type === 'transporter' && data.vehicleNumber) {
      payload.details = { vehicleNumber: data.vehicleNumber };
    }

    // Emergency contact
    if (data.emergencyContactName || data.emergencyContactPhone) {
      payload.emergencyContact = {
        name: data.emergencyContactName || '',
        phone: data.emergencyContactPhone || '',
      };
    }

    // Linked login: omitted when none on create; null unlinks on edit
    if (data.memberUserId) payload.memberUserId = data.memberUserId;
    else if (initialData?.memberUserId) (payload as UpdateEmployeeInput).memberUserId = null;

    await onSubmit(payload);
  };

  const money = (
    name: 'monthlySalary' | 'dailyRate' | 'overtimeRatePerHour',
    label: string,
    id: string,
    suffix: string
  ) => (
    <Field label={label} error={errors[name]?.message}>
      <Input
        id={id}
        money
        min="0"
        suffix={suffix}
        {...register(name)}
        disabled={isLoading}
        placeholder="0.00"
      />
    </Field>
  );

  return (
    <form
      id={formId}
      onSubmit={handleSubmit(handleFormSubmit, e => focusFirstError(e, setFocus))}
      noValidate
      className={styles.form}
    >
      <FormErrorSummary
        errors={errors}
        labels={LABELS}
        show={submitCount > 0}
        setFocus={setFocus}
      />
      <Fieldset legend="Person and work">
        <Field label="Name" required error={errors.name?.message}>
          <Input id="emp-name" autoComplete="name" {...register('name')} disabled={isLoading} />
        </Field>

        <div className={styles.pair}>
          <Field label="Phone" error={errors.phone?.message}>
            <Input
              id="emp-phone"
              mono
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              {...register('phone')}
              disabled={isLoading}
            />
          </Field>
          <Field label="Type">
            <Select id="emp-type" {...register('type')} disabled={isLoading || !!initialData}>
              {EMPLOYEE_TYPES.map(t => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className={styles.pair}>
          <Field label="Designation" error={errors.designation?.message}>
            <Input
              id="emp-designation"
              autoComplete="organization-title"
              {...register('designation')}
              disabled={isLoading}
              placeholder="e.g. Crane operator"
            />
          </Field>
          <Field label="Joining date" error={errors.joiningDate?.message}>
            <FormDateInput
              control={control}
              name="joiningDate"
              id="emp-joining"
              disabled={isLoading}
              clearable
            />
          </Field>
          <Field label="Linked login" hint="They see their own attendance and can ask for changes">
            <Select id="emp-login" {...register('memberUserId')} disabled={isLoading}>
              <option value="">None</option>
              {logins.map(l => (
                <option key={l.userId} value={l.userId}>
                  {l.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {employeeType === 'transporter' && (
          <Field label="Vehicle number" error={errors.vehicleNumber?.message}>
            <Input
              id="emp-vehicle"
              mono
              autoComplete="off"
              {...register('vehicleNumber')}
              disabled={isLoading}
              uppercase
              placeholder="e.g. MH12AB1234"
            />
          </Field>
        )}
      </Fieldset>

      <Fieldset legend="Pay">
        {policyMode && (
          <Field label="Pay policy">
            <Select id="emp-pay-policy" {...register('payPolicyId')} disabled={isLoading}>
              {offerStandard && <option value="">Standard (built-in)</option>}
              {policies.map(p => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {policy ? (
          <>
            {policy.payType === 'monthly'
              ? money('monthlySalary', 'Monthly salary', 'emp-monthly-salary', '/ month')
              : money('dailyRate', 'Daily wage', 'emp-daily-rate', '/ day')}
            <ul className={styles.policySummary} aria-label="Pay rules">
              {Object.values(policySummary(policy)).map(line => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <MoreDetails
              label="Override for this employee"
              items={[
                { label: 'Overtime', value: ovOvertime },
                { label: 'Off day worked', value: ovOffDay },
                { label: 'Paid leave', value: ovLeave && `${ovLeave} days` },
              ]}
            >
              {policy.overtime.kind !== 'none' && (
                <Field
                  label={OVERTIME_OVERRIDE_LABEL[policy.overtime.kind]}
                  error={errors.ovOvertime?.message}
                >
                  <Input
                    id="emp-ov-overtime"
                    prefix={policy.overtime.kind.endsWith('amount') ? '₹' : undefined}
                    mono
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder={String(policy.overtime.value)}
                    {...register('ovOvertime')}
                    disabled={isLoading}
                  />
                </Field>
              )}
              <div className={styles.pair}>
                <Field
                  label={OFF_DAY_OVERRIDE_LABEL[policy.offDayWork.kind]}
                  error={errors.ovOffDay?.message}
                >
                  <Input
                    id="emp-ov-offday"
                    prefix={policy.offDayWork.kind.endsWith('amount') ? '₹' : undefined}
                    mono
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    placeholder={String(policy.offDayWork.value)}
                    {...register('ovOffDay')}
                    disabled={isLoading}
                  />
                </Field>
                <Field
                  label={`Paid leave a ${policy.paidLeave.per}`}
                  error={errors.ovLeave?.message}
                >
                  <Input
                    id="emp-ov-leave"
                    stepper
                    suffix="days"
                    step="0.5"
                    inputMode="decimal"
                    placeholder={String(policy.paidLeave.days)}
                    {...register('ovLeave')}
                    disabled={isLoading}
                  />
                </Field>
              </div>
            </MoreDetails>
          </>
        ) : (
          <>
            <div className={styles.pair}>
              <Field label="Salary type">
                <FormChoice
                  control={control}
                  name="salaryType"
                  options={SALARY_TYPES}
                  disabled={isLoading}
                />
              </Field>
              {salaryType === 'monthly' &&
                money('monthlySalary', 'Monthly salary', 'emp-monthly-salary', '/ month')}
              {salaryType === 'daily' &&
                money('dailyRate', 'Daily rate', 'emp-daily-rate', '/ day')}
            </div>
            {salaryType && money('overtimeRatePerHour', 'Overtime rate', 'emp-ot-rate', '/ hour')}
          </>
        )}
      </Fieldset>

      <MoreDetails
        items={[
          { label: 'Address', value: address },
          { label: 'Emergency contact', value: ecName || ecPhone },
          { label: 'Notes', value: notes },
        ]}
      >
        <Field label="Address" error={errors.address?.message}>
          <Textarea
            id="emp-address"
            autoComplete="street-address"
            {...register('address')}
            rows={2}
            disabled={isLoading}
          />
        </Field>

        <Fieldset legend="Emergency contact">
          <div className={styles.pair}>
            <Field label="Name" error={errors.emergencyContactName?.message}>
              <Input id="emp-ec-name" {...register('emergencyContactName')} disabled={isLoading} />
            </Field>
            <Field label="Phone" error={errors.emergencyContactPhone?.message}>
              <Input
                id="emp-ec-phone"
                mono
                type="tel"
                inputMode="tel"
                {...register('emergencyContactPhone')}
                disabled={isLoading}
              />
            </Field>
          </div>
        </Fieldset>

        <Field label="Notes" error={errors.notes?.message}>
          <Textarea id="emp-notes" {...register('notes')} rows={2} disabled={isLoading} />
        </Field>
      </MoreDetails>

      {!formId && (
        <div className={styles.actions}>
          <Button onClick={onCancel} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={isLoading}>
            {initialData ? 'Update employee' : 'Add employee'}
          </Button>
        </div>
      )}
    </form>
  );
}
