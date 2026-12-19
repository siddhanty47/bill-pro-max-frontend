/**
 * Filters of the business-wide reports: stock summary (category), material on rent (as of,
 * group by item / party / party × item matrix, item, party, site), receivables aging (as of), outstanding summary (period) and
 * the registers (period, party, site, plus group by or challan type).
 */
import { useMemo } from 'react';
import { Checkbox, Field, Input, Select } from '../components/ui';
import { useGetInventoryQuery } from '../api/inventoryApi';
import { useGetPartiesQuery, useGetPartyQuery } from '../api/partyApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import type { ReportFieldsProps } from './types';
import type { ReportParams } from '../types';
import styles from './PartyScopeFields.module.css';

const GROUP_OPTIONS = [
  { value: 'item' as const, label: 'Item' },
  { value: 'party' as const, label: 'Party & site' },
  { value: 'matrix' as const, label: 'Party × item' },
];

/**
 * "Group by" as a labelled select, so it sits in the filter grid like every other field
 * (a segmented control overflowed its grid cell and had no visible label).
 */
function GroupByField<V extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: V; label: string }>;
  value: V;
  onChange(next: V): void;
}) {
  return (
    <Field label="Group by">
      <Select value={value} onChange={e => onChange(e.target.value as V)}>
        {options.map(o => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Set or clear one filter (empty values are dropped from the URL) */
const withValue = (params: ReportParams, key: string, value: string): ReportParams => {
  const next = { ...params, [key]: value };
  if (!value) delete next[key];
  return next;
};

function DateField({
  label,
  name,
  params,
  onChange,
}: ReportFieldsProps & { label: string; name: string }) {
  return (
    <Field label={label} required>
      <Input
        type="date"
        value={params[name] ?? ''}
        onChange={e => onChange(withValue(params, name, e.target.value))}
      />
    </Field>
  );
}

export function StockSummaryFields({ params, onChange }: ReportFieldsProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const { data: items = [] } = useGetInventoryQuery(currentBusinessId ?? '', {
    skip: !currentBusinessId,
  });
  const categories = useMemo(
    () => [...new Set(items.map(i => i.category).filter(Boolean))].sort(),
    [items]
  );
  return (
    <div className={styles.fields}>
      <Field label="Category">
        <Select
          value={params.category ?? ''}
          onChange={e => onChange(withValue(params, 'category', e.target.value))}
        >
          <option value="">All categories</option>
          {categories.map(c => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

export function MaterialOnRentFields(props: ReportFieldsProps) {
  const { params, onChange } = props;
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const { data: items = [] } = useGetInventoryQuery(businessId, { skip: !businessId });
  return (
    <div className={styles.fields}>
      <DateField {...props} label="As of" name="asOf" />
      <GroupByField
        value={GROUP_OPTIONS.find(o => o.value === params.groupBy)?.value ?? 'item'}
        onChange={value => onChange({ ...params, groupBy: value })}
        options={GROUP_OPTIONS}
      />
      <Field label="Item">
        <Select
          value={params.itemId ?? ''}
          onChange={e => onChange(withValue(params, 'itemId', e.target.value))}
        >
          <option value="">All items</option>
          {items.map(i => (
            <option key={i._id} value={i._id}>
              {i.name} ({i.code})
            </option>
          ))}
        </Select>
      </Field>
      <PartySiteFields {...props} />
    </div>
  );
}

/** Deposits held: today's position; optionally the sites whose deposit was fully given back */
export function DepositsHeldFields({ params, onChange }: ReportFieldsProps) {
  return (
    <div className={styles.fields}>
      <Checkbox
        label="Include sites with nothing held"
        checked={params.all === 'true'}
        onChange={e => onChange(withValue(params, 'all', e.target.checked ? 'true' : ''))}
      />
    </div>
  );
}

export function AsOfFields(props: ReportFieldsProps) {
  return (
    <div className={styles.fields}>
      <DateField {...props} label="As of" name="asOf" />
    </div>
  );
}

export function PeriodFields(props: ReportFieldsProps) {
  return (
    <div className={styles.fields}>
      <DateField {...props} label="From" name="from" />
      <DateField {...props} label="To" name="to" />
    </div>
  );
}

/** Party, then its site (cleared when the party changes); the party is hidden when locked */
function PartySiteFields({
  params,
  onChange,
  lockedPartyId,
  partyRequired = false,
}: ReportFieldsProps & { partyRequired?: boolean }) {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const partyId = params.partyId ?? '';
  const { data: parties = [] } = useGetPartiesQuery(businessId, {
    skip: !businessId || Boolean(lockedPartyId),
  });
  const { data: party } = useGetPartyQuery(
    { businessId, partyId },
    { skip: !businessId || !partyId }
  );
  return (
    <>
      {!lockedPartyId && (
        <Field label="Party" required={partyRequired}>
          <Select
            value={partyId}
            onChange={e =>
              onChange(withValue(withValue(params, 'siteCode', ''), 'partyId', e.target.value))
            }
          >
            <option value="">{partyRequired ? 'Choose a party' : 'All parties'}</option>
            {parties.map(p => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.code})
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Site">
        <Select
          value={params.siteCode ?? ''}
          onChange={e => onChange(withValue(params, 'siteCode', e.target.value))}
          disabled={!partyId}
        >
          <option value="">{partyId ? 'All sites' : 'Pick a party first'}</option>
          {(party?.sites ?? []).map(s => (
            <option key={s.code} value={s.code}>
              {s.code}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
}

/** Rent check: one party, its dates, optionally one site */
export function RentCheckFields(props: ReportFieldsProps) {
  return (
    <div className={styles.fields}>
      <PartySiteFields {...props} partyRequired />
      <DateField {...props} label="From" name="from" />
      <DateField {...props} label="To" name="to" />
    </div>
  );
}

/** Period + party / site: sales and collections registers */
export function RegisterFields(props: ReportFieldsProps) {
  return (
    <div className={styles.fields}>
      <DateField {...props} label="From" name="from" />
      <DateField {...props} label="To" name="to" />
      <PartySiteFields {...props} />
    </div>
  );
}

const groupField =
  <V extends string>(options: Array<{ value: V; label: string }>, fallback: V) =>
  (props: ReportFieldsProps) => {
    const { params, onChange } = props;
    const value = options.some(o => o.value === params.groupBy) ? (params.groupBy as V) : fallback;
    return (
      <div className={styles.fields}>
        <DateField {...props} label="From" name="from" />
        <DateField {...props} label="To" name="to" />
        <GroupByField
          value={value}
          onChange={next => onChange({ ...params, groupBy: next })}
          options={options}
        />
        <PartySiteFields {...props} />
      </div>
    );
  };

export const RevenueFields = groupField(
  [
    { value: 'month', label: 'Month' },
    { value: 'party', label: 'Party' },
    { value: 'item', label: 'Item' },
  ],
  'month'
);

export const CartageFields = groupField(
  [
    { value: 'party', label: 'Party' },
    { value: 'site', label: 'Site' },
    { value: 'transporter', label: 'Transporter' },
    { value: 'vehicle', label: 'Vehicle' },
  ],
  'party'
);

export function ChallanRegisterFields(props: ReportFieldsProps) {
  const { params, onChange } = props;
  return (
    <div className={styles.fields}>
      <DateField {...props} label="From" name="from" />
      <DateField {...props} label="To" name="to" />
      <Field label="Type">
        <Select
          value={params.challanType ?? ''}
          onChange={e => onChange(withValue(params, 'challanType', e.target.value))}
        >
          <option value="">Deliveries and returns</option>
          <option value="delivery">Deliveries</option>
          <option value="return">Returns</option>
        </Select>
      </Field>
      <PartySiteFields {...props} />
    </div>
  );
}
