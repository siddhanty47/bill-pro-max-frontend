import { Field, Input, Select } from '../components/ui';
import { useGetPartiesQuery, useGetPartyQuery } from '../api/partyApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { DEFAULT_SITE_LABEL, DEFAULT_SITE_PARAM } from '../utils/sites';
import { scopeValue, withScope } from './params';
import type { ReportFieldsProps } from './types';
import styles from './PartyScopeFields.module.css';

/** Party, period and site/agreement scope: the filters of every party statement */
export function PartyScopeFields({ params, onChange, lockedPartyId }: ReportFieldsProps) {
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const partyId = lockedPartyId ?? params.partyId ?? '';

  const { data: parties = [] } = useGetPartiesQuery(businessId, {
    skip: !businessId || Boolean(lockedPartyId),
  });
  const { data: party } = useGetPartyQuery(
    { businessId, partyId },
    { skip: !businessId || !partyId }
  );
  const sites = party?.sites ?? [];
  const agreements = party?.agreements ?? [];

  const set = (key: string, value: string) => onChange({ ...params, [key]: value });

  return (
    <div className={styles.fields}>
      {!lockedPartyId && (
        <Field label="Party" required>
          <Select
            value={partyId}
            onChange={e => onChange(withScope({ ...params, partyId: e.target.value }, ''))}
          >
            <option value="">Choose a party</option>
            {parties.map(p => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.code})
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="From" required>
        <Input type="date" value={params.from ?? ''} onChange={e => set('from', e.target.value)} />
      </Field>
      <Field label="To" required>
        <Input type="date" value={params.to ?? ''} onChange={e => set('to', e.target.value)} />
      </Field>
      <Field label="Site or agreement">
        <Select
          value={scopeValue(params)}
          onChange={e => onChange(withScope(params, e.target.value))}
          disabled={!partyId}
        >
          <option value="">Whole party</option>
          <optgroup label="Sites">
            <option value={`site:${DEFAULT_SITE_PARAM}`}>{DEFAULT_SITE_LABEL}</option>
            {sites.map(s => (
              <option key={s.code} value={`site:${s.code}`}>
                {s.code}
              </option>
            ))}
          </optgroup>
          {agreements.length > 0 && (
            <optgroup label="Agreements">
              {agreements.map(a => (
                <option key={a.agreementId} value={`agreement:${a.agreementId}`}>
                  {a.agreementId} ({a.siteCode})
                </option>
              ))}
            </optgroup>
          )}
        </Select>
      </Field>
    </div>
  );
}
