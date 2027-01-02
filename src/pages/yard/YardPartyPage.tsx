/**
 * @file A party as the yard needs it: who to call, its sites, what is at each site and its latest
 * challans. Shown by `PartyDetailPage` to a role that sees no money.
 */
import { useState } from 'react';
import { useGetChallansByPartyQuery, useGetItemsWithPartyQuery } from '../../api/challanApi';
import { useGetPartyQuery } from '../../api/partyApi';
import { DetailField, DetailPageShell, DetailSection } from '../../components/DetailPageShell';
import { NegativeStockNotice } from '../../components/stock/NegativeStockNotice';
import {
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  Select,
  type Column,
  type SummaryItem,
} from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useRecordParam } from '../../components/recordCard';
import type { ItemWithParty, Site } from '../../types';
import { siteLabel } from '../../utils/sites';
import { stockTone } from '../../utils/stock';
import { YardChallans } from './YardChallans';
import styles from './Yard.module.css';

const SHOWN = 10;

const siteColumns: Column<Site>[] = [
  { key: 'code', header: 'Code', mono: true, nowrap: true },
  { key: 'address', header: 'Address' },
];

const itemColumns: Column<ItemWithParty>[] = [
  { key: 'itemName', header: 'Item' },
  {
    key: 'quantity',
    header: 'Pieces',
    mono: true,
    align: 'right',
    tone: i => stockTone(i.quantity),
  },
];

export function YardPartyPage() {
  const partyId = useRecordParam('partyId') ?? '';
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const skip = !businessId || !partyId;
  const party = useGetPartyQuery({ businessId, partyId }, { skip });
  const [agreementId, setAgreementId] = useState('');
  const items = useGetItemsWithPartyQuery(
    { businessId, partyId, agreementId: agreementId || undefined },
    { skip }
  );
  const challans = useGetChallansByPartyQuery({ businessId, partyId }, { skip });
  const latest = [...(challans.data ?? [])]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, SHOWN);

  const p = party.data;
  const phone = p?.contact.phone;
  const sites = p?.sites ?? [];
  const atSite = items.currentData?.filter(i => i.quantity !== 0) ?? [];
  const pieces = atSite.reduce((sum, i) => sum + i.quantity, 0);
  const active = (p?.agreements ?? []).filter(a => a.status === 'active');

  const summary: SummaryItem[] | undefined = p && [
    { label: 'Contact', value: p.contact.person },
    {
      label: 'Phone',
      value: phone,
      mono: true,
      href: phone ? `tel:${phone.replace(/\s+/g, '')}` : undefined,
    },
    { label: 'Sites', value: `${sites.length}`, mono: true },
  ];

  return (
    <DetailPageShell
      recordNoun="party"
      title={p?.name || 'Party'}
      status={p ? (p.isActive ? 'active' : 'inactive') : undefined}
      backTo="/parties"
      backLabel="Parties"
      isLoading={party.isLoading && !p}
      loadingLabel="Loading party…"
      error={party.error}
      onRetry={party.refetch}
      idPrefix="party"
      summary={summary}
      actions={p ? { call: phone } : undefined}
    >
      {p && (
        <>
          <Card
            title="At site"
            count={items.currentData && pieces}
            padded={false}
            actions={
              active.length > 1 && (
                <div className={styles.site}>
                  <Select
                    aria-label="Site"
                    value={agreementId}
                    onChange={e => setAgreementId(e.target.value)}
                  >
                    <option value="">All sites</option>
                    {active.map(a => (
                      <option key={a.agreementId} value={a.agreementId}>
                        {siteLabel(a.siteCode, sites)}
                      </option>
                    ))}
                  </Select>
                </div>
              )
            }
          >
            {items.error ? (
              <ErrorMessage error={items.error} onRetry={items.refetch} />
            ) : (
              <>
                <NegativeStockNotice quantities={atSite.map(i => i.quantity)} />
                <DataTable
                  aria-label="Items at site"
                  loading={items.isFetching && !items.currentData && 'Loading items…'}
                  columns={itemColumns}
                  rows={atSite}
                  rowKey={i => i.itemId}
                  empty={<EmptyState title="Nothing at site" />}
                  mobile={{
                    title: i => i.itemName,
                    value: i => <span className="mono">{i.quantity}</span>,
                  }}
                />
              </>
            )}
          </Card>

          <Card title="Sites" count={sites.length} padded={false}>
            <DataTable
              aria-label="Sites"
              columns={siteColumns}
              rows={sites}
              rowKey={s => s.code}
              empty={<EmptyState title="No sites yet" />}
              mobile={{
                title: s => <span className="mono">{s.code}</span>,
                subtitle: s => s.address,
              }}
            />
          </Card>

          <YardChallans
            businessId={businessId}
            title="Latest challans"
            rows={latest}
            loading={challans.isLoading}
            empty="No challans yet"
            hideParty
          />

          <DetailSection title="Contact">
            <DetailField label="Contact person" value={p.contact.person} />
            <DetailField label="Phone" value={phone} mono />
            <DetailField label="Address" value={p.contact.address} />
            <DetailField label="Notes" value={p.notes || undefined} />
          </DetailSection>
        </>
      )}
    </DetailPageShell>
  );
}
