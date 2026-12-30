/**
 * Employee detail page: Overview, Attendance, Salary and History tabs on the detail-page
 * model (docs/features/detail-pages-ui.md). Edit opens EmployeeForm in a FormDialog; Delete
 * (deactivate) is under More.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useRecordParam } from '../components/recordCard';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import {
  useGetEmployeeByIdQuery,
  useUpdateEmployeeMutation,
  useDeleteEmployeeMutation,
} from '../api/employeeApi';
import { useGetSalaryBreakdownQuery } from '../api/attendanceApi';
import { useGetPayPoliciesQuery } from '../api/payPolicyApi';
import { policySummary } from './team/policySummary';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import { MonthNav } from '../components/MonthNav';
import { EmployeeForm } from '../components/forms/EmployeeForm';
import { useGetMembersQuery } from '../api/memberApi';
import { useConfirm } from '../components/bulk';
import { EmptyState, FormDialog, SkeletonRows, useToast, type SummaryItem } from '../components/ui';
import type { CreateEmployeeInput, Employee, PayPolicy, PolicyRules } from '../types';
import { formatDate, formatMoney, formatMonth } from '../utils/format';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { SalaryBreakdownLines } from '../components/attendance/SalaryBreakdownLines';
import { EmployeeMonth } from '../components/attendance/EmployeeMonth';
import { SalaryPayments } from './employee/SalaryPayments';
import { getErrorMessage } from '../api/baseApi';
import styles from './EmployeeDetailPage.module.css';

function formatEmployeeType(type: string): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

/** An amount in mono with its unit in the text font. */
const perUnit = (amount: number, unit: string): ReactNode => (
  <>
    <span className="mono">{formatMoney(amount)}</span> {unit}
  </>
);

/** The policy's rules with this employee's overrides applied (numbers only) */
function effectiveRules(policy: PayPolicy, e: Employee): PolicyRules {
  const o = e.overrides ?? {};
  return {
    ...policy,
    overtime: { ...policy.overtime, value: o.overtimeValue ?? policy.overtime.value },
    offDayWork: { ...policy.offDayWork, value: o.offDayValue ?? policy.offDayWork.value },
    paidLeave: { ...policy.paidLeave, days: o.paidLeaveDays ?? policy.paidLeave.days },
  };
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'salary', label: 'Salary' },
  { id: 'history', label: 'History' },
];

/** `YYYY-MM` from a link, or null when absent or malformed */
function linkedMonth(value: string | null): { year: number; month: number } | null {
  const m = value?.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return m ? { year: Number(m[1]), month: Number(m[2]) } : null;
}

/** Text fields an edit can clear: send '' when the form leaves one out but it was set. */
const CLEARABLE = ['phone', 'designation', 'address', 'notes'] as const;

function editPayload(employee: Employee, data: CreateEmployeeInput): Partial<CreateEmployeeInput> {
  const out: Record<string, unknown> = { ...data };
  for (const f of CLEARABLE) {
    if (data[f] === undefined && employee[f]) out[f] = '';
  }
  return out as Partial<CreateEmployeeInput>;
}

/** "₹30,000 / month" or "₹800 / day" for the summary. */
function salaryOf(employee: Employee): ReactNode {
  if (employee.salaryType === 'monthly' && employee.monthlySalary != null) {
    return perUnit(employee.monthlySalary, '/ month');
  }
  if (employee.salaryType === 'daily' && employee.dailyRate != null) {
    return perUnit(employee.dailyRate, '/ day');
  }
  return undefined;
}

export function EmployeeDetailPage() {
  const employeeId = useRecordParam('employeeId');
  const { currentBusinessId } = useCurrentBusiness();
  const navigate = useNavigate();

  const {
    data: response,
    isLoading,
    error,
    refetch,
  } = useGetEmployeeByIdQuery(
    { businessId: currentBusinessId!, employeeId: employeeId! },
    { skip: !currentBusinessId || !employeeId }
  );

  const { data: members } = useGetMembersQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId || !response?.data?.memberUserId,
  });
  const employee = useListedRecord(response?.data, employeeId, ['getEmployees']);
  const linkedMember = members?.data?.find(m => m.userId === employee?.memberUserId);
  const linkedLogin = employee?.memberUserId
    ? (linkedMember?.name ?? linkedMember?.email ?? 'A former member')
    : undefined;
  const { data: policies } = useGetPayPoliciesQuery(
    { businessId: currentBusinessId!, includeArchived: true },
    { skip: !currentBusinessId || !employee?.payPolicyId }
  );
  const policy = policies?.find(p => p._id === employee?.payPolicyId);
  const rules = policy && employee ? effectiveRules(policy, employee) : undefined;

  const [updateEmployee, { isLoading: isSaving }] = useUpdateEmployeeMutation();
  const [deleteEmployee] = useDeleteEmployeeMutation();
  const toast = useToast();
  const { ask, dialog: confirmDialog } = useConfirm();

  // A salary row on Transactions links here with ?tab=salary&month=YYYY-MM
  const [searchParams] = useSearchParams();
  const linked = linkedMonth(searchParams.get('month'));
  const [activeTab, setActiveTab] = useState(() => {
    const tab = searchParams.get('tab');
    return TABS.some(t => t.id === tab) ? tab! : 'overview';
  });
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();

  // Salary tab state
  const today = useMemo(() => new Date(), []);
  const [salaryMonth, setSalaryMonth] = useState(linked?.month ?? today.getMonth() + 1);
  const [salaryYear, setSalaryYear] = useState(linked?.year ?? today.getFullYear());

  const { data: salaryResponse, isLoading: isSalaryLoading } = useGetSalaryBreakdownQuery(
    {
      businessId: currentBusinessId!,
      employeeId: employeeId!,
      month: salaryMonth,
      year: salaryYear,
    },
    { skip: !currentBusinessId || !employeeId || activeTab !== 'salary' }
  );
  const salary = salaryResponse?.data;

  // This month's attendance for the summary strip (the breakdown needs a salary type)
  const { data: thisMonthResponse } = useGetSalaryBreakdownQuery(
    {
      businessId: currentBusinessId!,
      employeeId: employeeId!,
      month: today.getMonth() + 1,
      year: today.getFullYear(),
    },
    { skip: !currentBusinessId || !employeeId || !employee?.salaryType }
  );
  const daysThisMonth = thisMonthResponse?.data?.effectiveDays;

  const salaryMonthLabel = formatMonth(salaryYear, salaryMonth);

  const isSalaryFutureMonth =
    salaryYear > today.getFullYear() ||
    (salaryYear === today.getFullYear() && salaryMonth > today.getMonth() + 1);

  const handleSalaryPrevMonth = () => {
    if (salaryMonth === 1) {
      setSalaryMonth(12);
      setSalaryYear(salaryYear - 1);
    } else {
      setSalaryMonth(salaryMonth - 1);
    }
  };

  const handleSalaryNextMonth = () => {
    if (salaryMonth === 12) {
      setSalaryMonth(1);
      setSalaryYear(salaryYear + 1);
    } else {
      setSalaryMonth(salaryMonth + 1);
    }
  };

  const handleEdit = async (data: CreateEmployeeInput) => {
    if (!employee) return;
    setEditError(undefined);
    try {
      await updateEmployee({
        businessId: currentBusinessId!,
        employeeId: employeeId!,
        data: editPayload(employee, data),
      }).unwrap();
      setEditing(false);
      toast.show('Employee saved');
    } catch (err) {
      setEditError(getErrorMessage(err));
    }
  };

  const handleDelete = () =>
    ask({
      title: 'Delete employee?',
      body: `${employee?.name} will be deactivated.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteEmployee({
            businessId: currentBusinessId!,
            employeeId: employeeId!,
          }).unwrap();
          toast.show('Employee deleted');
          navigate('/team/employees');
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  const summary: SummaryItem[] | undefined = employee
    ? [
        { label: 'Designation', value: employee.designation },
        {
          label: 'Phone',
          value: employee.phone,
          mono: true,
          href: employee.phone ? `tel:${employee.phone.replace(/\s+/g, '')}` : undefined,
        },
        { label: 'Salary', value: salaryOf(employee) },
        ...(daysThisMonth != null
          ? [
              {
                label: `Days present (${formatMonth(today.getFullYear(), today.getMonth() + 1).split(' ')[0]})`,
                value: daysThisMonth,
                mono: true,
              },
            ]
          : []),
      ]
    : undefined;

  return (
    <DetailPageShell
      recordNoun="employee"
      title={employee?.name || 'Employee'}
      status={employee ? (employee.isActive ? 'active' : 'inactive') : undefined}
      backTo="/team"
      backLabel="Employees"
      isLoading={isLoading && !employee}
      loadingLabel="Loading employee…"
      error={error}
      onRetry={refetch}
      tabs={employee ? TABS : undefined}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="employee"
      summary={summary}
      actions={
        employee
          ? {
              edit: {
                onClick: () => {
                  setEditError(undefined);
                  setEditDirty(false);
                  setEditing(true);
                },
              },
              call: employee.phone,
              more: employee.isActive
                ? [
                    {
                      id: 'delete',
                      label: 'Delete employee',
                      icon: 'trash' as const,
                      short: 'Delete',
                      tone: 'danger',
                      onSelect: handleDelete,
                    },
                  ]
                : [],
            }
          : undefined
      }
    >
      {employee && (
        <>
          {activeTab === 'overview' && (
            <>
              <DetailSection title="Basic information">
                <DetailField label="Name" value={employee.name} />
                <DetailField label="Phone" mono value={employee.phone || undefined} />
                <DetailField label="Designation" value={employee.designation || undefined} />
                <DetailField
                  label="Joining date"
                  value={employee.joiningDate ? formatDate(employee.joiningDate) : undefined}
                />
                <DetailField label="Linked login" value={linkedLogin} />
              </DetailSection>

              <DetailSection title="Address">
                <DetailField label="" value={employee.address || undefined} />
              </DetailSection>

              <DetailSection title="Salary details">
                {employee.payPolicyId && <DetailField label="Pay policy" value={policy?.name} />}
                <DetailField
                  label="Salary type"
                  value={employee.salaryType ? formatEmployeeType(employee.salaryType) : undefined}
                />
                {employee.salaryType === 'monthly' && (
                  <DetailField
                    label="Monthly salary"
                    value={
                      employee.monthlySalary != null
                        ? perUnit(employee.monthlySalary, '/ month')
                        : undefined
                    }
                  />
                )}
                {employee.salaryType === 'daily' && (
                  <DetailField
                    label="Daily rate"
                    value={
                      employee.dailyRate != null ? perUnit(employee.dailyRate, '/ day') : undefined
                    }
                  />
                )}
                {rules && (
                  <>
                    <DetailField label="Weekly off" value={policySummary(rules).offs} />
                    <DetailField label="Overtime" value={policySummary(rules).overtime} />
                    <DetailField label="Paid leave" value={policySummary(rules).leave} />
                  </>
                )}
                {employee.salaryType && !employee.payPolicyId && (
                  <DetailField
                    label="Overtime rate per hour"
                    value={
                      employee.overtimeRatePerHour != null
                        ? perUnit(employee.overtimeRatePerHour, '/ hour')
                        : undefined
                    }
                  />
                )}
              </DetailSection>

              {employee.type === 'transporter' && (
                <DetailSection title="Vehicle details">
                  <DetailField
                    label="Vehicle number"
                    mono
                    value={employee.details?.vehicleNumber || undefined}
                  />
                </DetailSection>
              )}

              <DetailSection title="Emergency contact">
                <DetailField label="Name" value={employee.emergencyContact?.name || undefined} />
                <DetailField
                  label="Phone"
                  mono
                  value={employee.emergencyContact?.phone || undefined}
                />
              </DetailSection>

              <DetailSection title="Notes">
                <DetailField label="" value={employee.notes || undefined} />
              </DetailSection>

              <DetailSection title="Record info">
                <DetailField label="Type" value={formatEmployeeType(employee.type)} />
                <DetailField label="Created" value={formatDate(employee.createdAt)} />
                <DetailField label="Updated" value={formatDate(employee.updatedAt)} />
              </DetailSection>
            </>
          )}

          {activeTab === 'attendance' && (
            <EmployeeMonth
              employeeId={employeeId!}
              employeeName={employee.name}
              onPay={(m, y) => {
                setSalaryMonth(m);
                setSalaryYear(y);
                setActiveTab('salary');
              }}
            />
          )}

          {activeTab === 'salary' && (
            <div className={styles.salaryTab}>
              <MonthNav
                label={salaryMonthLabel}
                onPrev={handleSalaryPrevMonth}
                onNext={handleSalaryNextMonth}
                nextDisabled={isSalaryFutureMonth}
              />

              {isSalaryLoading && <SkeletonRows message="Loading salary breakdown…" />}

              {!isSalaryLoading && !employee.salaryType && (
                <EmptyState title="Set a salary type with Edit to see the breakdown" />
              )}

              {!isSalaryLoading && salary && employee.salaryType && (
                <>
                  <DetailSection title="Attendance">
                    <DetailField label="Working days" value={salary.workingDays} mono />
                    <DetailField label="Effective days" value={salary.effectiveDays} mono />
                    <DetailField
                      label="Overtime hours"
                      value={
                        <>
                          <span className="mono">{salary.overtimeHours}</span> h
                        </>
                      }
                    />
                    <DetailField
                      label="Off days worked"
                      value={salary.offDaysWorked ?? salary.sundaysWorked}
                      mono
                    />
                    {salary.workedDays != null && (
                      <>
                        <DetailField label="Paid leave" value={salary.paidLeaveDays ?? 0} mono />
                        <DetailField
                          label="Unpaid leave"
                          value={salary.unpaidLeaveDays ?? 0}
                          mono
                        />
                        <DetailField label="Absent" value={salary.absentDays ?? 0} mono />
                      </>
                    )}
                    {salary.leaveBalance && salary.leaveBalance.allowance > 0 && (
                      <DetailField
                        label=""
                        value={`Leave left: ${salary.leaveBalance.left} of ${salary.leaveBalance.allowance}`}
                      />
                    )}
                  </DetailSection>

                  <SalaryBreakdownLines breakdown={salary} />
                </>
              )}

              {/* Outside the salary-type guard: payments already made stay correctable */}
              {!isSalaryLoading && (
                <SalaryPayments
                  employeeId={employeeId!}
                  month={`${salaryYear}-${String(salaryMonth).padStart(2, '0')}`}
                  monthLabel={salaryMonthLabel}
                  canPay={employee.isActive && !!employee.salaryType}
                />
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="employee" documentId={employeeId!} />
          )}

          <FormDialog
            isOpen={editing}
            onClose={() => setEditing(false)}
            title="Edit employee"
            formId="employee-edit-form"
            submitLabel="Save employee"
            isSaving={isSaving}
            isDirty={editDirty}
            error={editError}
          >
            <EmployeeForm
              formId="employee-edit-form"
              initialData={employee}
              onSubmit={handleEdit}
              onDirtyChange={setEditDirty}
              isLoading={isSaving}
            />
          </FormDialog>
        </>
      )}
      {confirmDialog}
    </DetailPageShell>
  );
}
