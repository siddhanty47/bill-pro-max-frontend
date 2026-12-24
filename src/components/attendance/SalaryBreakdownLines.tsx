/**
 * @file SalaryBreakdownLines: the "Breakdown" card of a month's pay (base, off days worked,
 * overtime, total), shared by the employee's Attendance and Salary tabs.
 */
import { Card, Table, TBody, Td, Tr } from '../ui';
import type { SalaryBreakdown } from '../../types';
import { formatMoney } from '../../utils/format';

/** Breakdown row labels; older responses (no `workedDays`) keep the original wording */
function breakdownLabels(s: SalaryBreakdown): { base: string; offDay?: string; overtime: string } {
  if (s.workedDays == null) {
    return {
      base:
        s.salaryType === 'monthly'
          ? `Base salary (${s.effectiveDays}/${s.workingDays} × ${formatMoney(s.monthlySalary ?? 0)})`
          : `Base salary (${s.effectiveDays} × ${formatMoney(s.dailyRate ?? 0)})`,
      overtime: `Overtime (${s.overtimeHours}h × ${formatMoney(s.overtimeRatePerHour ?? 0)})`,
    };
  }
  const paid = s.paidLeaveDays ?? 0;
  const days = `${s.workedDays} days worked${paid > 0 ? ` + ${paid} paid leave` : ''}`;
  const base =
    s.salaryType === 'monthly'
      ? `Base (${days} of ${s.workingDays})`
      : `Base (${days} × ${formatMoney(s.dailyRate ?? 0)})`;
  const perOffDay =
    s.offDayKind === 'day_amount' ? (s.offDayValue ?? 0) : (s.dayWage ?? 0) * (s.offDayValue ?? 0);
  const offDay = s.offDaysWorked
    ? `Off days worked (${s.offDaysWorked} × ${formatMoney(Math.round(perOffDay * 100) / 100)})`
    : undefined;
  const overtime =
    s.overtimeRatePerHour > 0
      ? `Overtime (${s.overtimeHours}h × ${formatMoney(s.overtimeRatePerHour)})`
      : `Overtime (${s.overtimeHours}h)`;
  return { base, offDay, overtime };
}

function Row({
  label,
  amount,
  strong = false,
}: {
  label: string;
  amount: number;
  strong?: boolean;
}) {
  const value = <span className="mono">{formatMoney(amount)}</span>;
  return (
    <Tr>
      <Td>{strong ? <strong>{label}</strong> : label}</Td>
      <Td align="right" nowrap>
        {strong ? <strong>{value}</strong> : value}
      </Td>
    </Tr>
  );
}

export function SalaryBreakdownLines({ breakdown: s }: { breakdown: SalaryBreakdown }) {
  const labels = breakdownLabels(s);
  return (
    <Card title="Breakdown" padded={false}>
      <Table aria-label="Salary breakdown">
        <TBody>
          <Row label={labels.base} amount={s.baseSalary} />
          {labels.offDay && <Row label={labels.offDay} amount={s.offDayPay ?? 0} />}
          <Row label={labels.overtime} amount={s.overtimePay} />
          <Row label="Total pay" amount={s.totalPay} strong />
        </TBody>
      </Table>
    </Card>
  );
}
