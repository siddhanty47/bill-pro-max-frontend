/**
 * @file What is at each site today, for a business that starts using the app with items already out.
 * Saving a site makes its agreement with opening stock; a site with an agreement is changed there.
 */
import { useAccess } from '../../access/AccessContext';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useGetInventoryQuery } from '../../api/inventoryApi';
import { useGetPartiesQuery } from '../../api/partyApi';
import { useGetSetupQuery, useUpdateSetupMutation } from '../../api/setupApi';
import {
  Button,
  Card,
  EmptyState,
  ErrorMessage,
  PageHeader,
  SearchInput,
  Spinner,
  TextLink,
  useToast,
} from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { Business, Party, Site } from '../../types';
import { todayKey } from '../../utils/istDay';
import { matchesSearch } from '../../utils/search';
import { SiteStockForm } from './SiteStockForm';
import { piecesText } from './siteStockText';
import styles from './SiteStock.module.css';

/** Lists longer than this get a search box */
const SEARCH_FROM = 8;

type SiteRow = { party: Party; site: Site; agreementId?: string; pieces: number };

export function SiteStockPage() {
  const { currentBusiness, isLoading } = useCurrentBusiness();
  const { manages: canChange } = useAccess();
  if (isLoading) return <Spinner message="Loading the sites…" />;
  if (!currentBusiness) return <ErrorMessage error={{ message: 'Please select a business' }} />;
  return <SiteStock key={currentBusiness._id} business={currentBusiness} canChange={canChange} />;
}

function SiteStock({ business, canChange }: { business: Business; canChange: boolean }) {
  const businessId = business._id;
  const navigate = useNavigate();
  const toast = useToast();
  const parties = useGetPartiesQuery(businessId);
  const inventory = useGetInventoryQuery(businessId);
  const { data: setup } = useGetSetupQuery(businessId);
  const [update, { isLoading: finishing }] = useUpdateSetupMutation();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<SiteRow>();
  // The day after the last bill is often the same for every site
  const [from, setFrom] = useState(() => todayKey());

  const rows = useMemo(() => sitesOf(parties.data ?? []), [parties.data]);
  const items = (inventory.data ?? []).filter(i => i.isActive);

  const error = parties.error ?? inventory.error;
  if (error) return <ErrorMessage error={error} />;
  if (parties.isLoading || inventory.isLoading) return <Spinner message="Loading the sites…" />;

  const finish = async () => {
    try {
      await update({ businessId, input: { siteStockDone: true } }).unwrap();
      navigate('/');
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const shown = rows.filter(r =>
    matchesSearch(search, [r.party.name, r.site.address, r.site.code])
  );
  const pending = setup?.steps.some(s => s.id === 'siteStock' && !s.done);

  return (
    <div className={styles.page}>
      <PageHeader title="What is at each site today" />
      {items.length === 0 ? (
        <EmptyState
          title="Add your items first"
          hint="Then you can say how many of each are at a site."
          action={
            <Button variant="primary" to="/setup/items?from=home">
              Add items
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No sites yet"
          hint="Add the parties that have your items now, with their sites."
          action={
            <Button variant="primary" to="/parties?new=party">
              Add party
            </Button>
          }
        />
      ) : (
        <>
          <p className={styles.muted}>Rent is counted for these pieces from the day you choose.</p>
          {rows.length > SEARCH_FROM && (
            <SearchInput
              label="Search sites"
              placeholder="Search party or site"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          )}
          <Card padded={false}>
            <ul className={styles.list} aria-label="Sites">
              {shown.map(r => (
                <li key={`${r.party._id}|${r.site.code}`} className={styles.row}>
                  <span className={styles.text}>
                    <span className={styles.title}>{r.party.name}</span>
                    <span className={styles.muted}>{r.site.address || r.site.code}</span>
                  </span>
                  {r.agreementId ? (
                    <TextLink to={`/agreements/${r.agreementId}`}>
                      {r.pieces > 0 ? piecesText(r.pieces) : 'Open agreement'}
                    </TextLink>
                  ) : (
                    canChange && (
                      <Button size="sm" onClick={() => setOpen(r)}>
                        Add pieces
                      </Button>
                    )
                  )}
                </li>
              ))}
              {shown.length === 0 && <li className={styles.row}>No site found</li>}
            </ul>
          </Card>
          {canChange && pending && (
            <div>
              <Button variant="primary" size="lg" loading={finishing} onClick={() => void finish()}>
                That is all
              </Button>
            </div>
          )}
        </>
      )}
      {open && (
        <SiteStockForm
          businessId={businessId}
          party={open.party}
          site={open.site}
          items={items}
          settings={business.settings}
          from={from}
          onClose={() => setOpen(undefined)}
          onSaved={(pieces, date) => {
            setFrom(date);
            setOpen(undefined);
            toast.show(`${piecesText(pieces)} saved`);
          }}
        />
      )}
    </div>
  );
}

/** Every site of the active customers: those still to fill first, then by party name */
function sitesOf(parties: Party[]): SiteRow[] {
  return parties
    .filter(p => p.isActive && p.roles.includes('client'))
    .flatMap(party =>
      party.sites.map(site => {
        const active = party.agreements.find(
          a => a.status === 'active' && a.siteCode === site.code
        );
        return {
          party,
          site,
          agreementId: active?.agreementId,
          pieces: active?.rates.reduce((n, r) => n + (r.openingBalance ?? 0), 0) ?? 0,
        };
      })
    )
    .sort(
      (a, b) =>
        Number(!!a.agreementId) - Number(!!b.agreementId) ||
        a.party.name.localeCompare(b.party.name)
    );
}
