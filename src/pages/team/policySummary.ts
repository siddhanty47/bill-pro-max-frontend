/**
 * @file Plain-language lines describing a pay policy's rules (list rows, form preview,
 * employee page). Copy rules: docs/features/attendance-ui.md.
 */
import { formatDate, formatMoney, FULL_DATE } from '../../utils/format';
import type { PolicyRules } from '../../types';

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface PolicySummary {
  offs: string;
  overtime: string;
  offDay: string;
  leave: string;
}

/** `sample.dayWage` adds a worked example to multiplier overtime, e.g. "(₹100/h)" */
export function policySummary(rules: PolicyRules, sample?: { dayWage: number }): PolicySummary {
  const offs =
    rules.weeklyOffs.length === 0
      ? 'No weekly off'
      : `${[...rules.weeklyOffs]
          .sort((a, b) => a - b)
          .map(d => WEEKDAYS[d])
          .join(', ')} off`;

  const { kind, value } = rules.overtime;
  let overtime: string;
  switch (kind) {
    case 'none':
      overtime = 'No overtime pay';
      break;
    case 'hour_amount':
      overtime = `${formatMoney(value)} / hour`;
      break;
    case 'hour_multiplier':
      overtime = `${value} × hourly wage`;
      if (sample && rules.shiftHours > 0) {
        overtime += ` (${formatMoney(Math.round((sample.dayWage / rules.shiftHours) * value * 100) / 100)}/h)`;
      }
      break;
    case 'shift_amount':
      overtime = `${formatMoney(value)} per extra shift`;
      break;
    case 'shift_multiplier':
      overtime = `${value} × day wage per extra shift`;
      if (sample) overtime += ` (${formatMoney(sample.dayWage * value)}/shift)`;
      break;
  }

  const offDay =
    rules.offDayWork.kind === 'day_amount'
      ? `Off day worked: ${formatMoney(rules.offDayWork.value)} / day`
      : `Off day worked: ${rules.offDayWork.value} × day wage`;

  const pl = rules.paidLeave;
  const leave =
    pl.days <= 0
      ? 'No paid leave'
      : `${pl.days} paid leave / ${pl.per}${pl.carryForward ? `, carry up to ${pl.carryCap}` : ''}`;

  return { offs, overtime, offDay, leave };
}

/** "Fri, 25 Dec 2026" for a YYYY-MM-DD day */
export function holidayDate(day: string): string {
  return `${WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]}, ${formatDate(day, FULL_DATE)}`;
}
