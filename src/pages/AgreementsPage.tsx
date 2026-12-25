/**
 * Agreements list page
 * Lists all agreements across all parties; editing happens on the detail page.
 */
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useHotkey } from '../hooks/useHotkey';
import { useGetAgreementsQuery } from '../api/agreementApi';
import {
  Button,
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  ErrorMessage,
  FilterBar,
  PageHeader,
  SearchInput,
  Select,
  Spinner,
  StatusChip,
  TabPanel,
  Tabs,
  type Column,
} from '../components/ui';
import { formatDate } from '../utils/format';
import type { AgreementWithParty } from '../types';
import { matchesSearch } from '../utils/search';
import { QuotationsList } from './agreement/QuotationsList';
import styles from './AgreementsPage.module.css';

const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dateOf = (d: string | undefined) => (d ? formatDate(d) || '—' : '—');
/** The site's address, else its code */
const siteOf = (a: AgreementWithParty) => a.siteAddress || a.siteCode;

/** Party name with the site's address as a quiet byline */
const partyCell = (a: AgreementWithParty) => {
  const siteText = siteOf(a);
  return (
    <span className={styles.party}>
      {a.partyName}
      {siteText && <span className={styles.byline}>{siteText}</span>}
    </span>
  );
};

function AgreementsList({ currentBusinessId }: { currentBusinessId: string }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: agreements, isLoading, error, refetch } = useGetAgreementsQuery(currentBusinessId);

  useHotkey('/', () => searchRef.current?.focus());

  const filteredAgreements = (agreements || []).filter(agreement => {
    const matchesText = matchesSearch(searchTerm, [
      agreement.partyName,
      agreement.agreementId,
      agreement.siteCode,
      agreement.siteAddress,
    ]);
    const matchesStatus = !statusFilter || agreement.status === statusFilter;
    return matchesText && matchesStatus;
  });

  const columns: Column<AgreementWithParty>[] = [
    {
      key: 'agreementId',
      header: 'Agreement',
      nowrap: true,
      render: a => <DocNumber value={a.agreementId} to={`/agreements/${a.agreementId}`} />,
    },
    { key: 'partyName', header: 'Party', render: partyCell },
    { key: 'siteCode', header: 'Site', nowrap: true, render: a => a.siteCode || '—' },
    { key: 'startDate', header: 'Start', nowrap: true, render: a => dateOf(a.startDate) },
    {
      key: 'endDate',
      header: 'End',
      nowrap: true,
      hideOnMobile: true,
      render: a => dateOf(a.endDate),
    },
    {
      key: 'billingCycle',
      header: 'Billing cycle',
      hideOnMobile: true,
      nowrap: true,
      render: a => sentenceCase(a.terms.billingCycle),
    },
    {
      key: 'paymentDueDays',
      header: 'Payment due',
      hideOnMobile: true,
      nowrap: true,
      render: a => `${a.terms.paymentDueDays} days`,
    },
    {
      key: 'rates',
      header: 'Items',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: a => a.rates.length,
    },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: a => <StatusChip status={a.status} />,
    },
  ];

  if (isLoading) {
    return <Spinner message="Loading agreements…" />;
  }

  if (error) {
    return <ErrorMessage error={error} onRetry={refetch} />;
  }

  return (
    <>
      <FilterBar>
        <SearchInput
          ref={searchRef}
          label="Search agreements"
          hint="/"
          placeholder="Party, agreement, site or address"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />
        <Select
          aria-label="Status"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="terminated">Terminated</option>
        </Select>
      </FilterBar>

      <Card padded={false}>
        <DataTable
          aria-label="Agreements"
          columns={columns}
          rows={filteredAgreements}
          rowKey={a => a.agreementId}
          rowLink={a => `/agreements/${a.agreementId}`}
          empty={
            (agreements || []).length === 0 ? (
              <EmptyState
                title="No agreements yet"
                action={
                  <Button size="sm" to="/parties">
                    Go to parties
                  </Button>
                }
              />
            ) : (
              <EmptyState title="No agreements match these filters" />
            )
          }
          mobile={{
            title: a => <DocNumber value={a.agreementId} to={`/agreements/${a.agreementId}`} />,
            badge: a => <StatusChip status={a.status} />,
            subtitle: a => a.partyName,
            meta: a => [siteOf(a) || '', dateOf(a.startDate)],
          }}
        />
      </Card>
    </>
  );
}

const TABS = [
  { id: 'agreements', label: 'Agreements' },
  { id: 'quotations', label: 'Quotations' },
];

export function AgreementsPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'quotations' ? 'quotations' : 'agreements';

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  return (
    <div>
      <PageHeader
        title="Agreements"
        fab={{ label: 'New quotation', to: '/quotations/new' }}
        primary={
          tab === 'quotations' ? (
            <Button variant="primary" icon="plus" to="/quotations/new">
              New quotation
            </Button>
          ) : undefined
        }
      />
      <>
        <Tabs
          idPrefix="agreements"
          tabs={TABS}
          activeTab={tab}
          onChange={id => setSearchParams(id === 'quotations' ? { tab: 'quotations' } : {})}
        />
        <TabPanel idPrefix="agreements" tabId={tab}>
          {tab === 'quotations' ? (
            <QuotationsList businessId={currentBusinessId} />
          ) : (
            <AgreementsList currentBusinessId={currentBusinessId} />
          )}
        </TabPanel>
      </>
    </div>
  );
}
