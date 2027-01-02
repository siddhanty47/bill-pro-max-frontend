/**
 * Agreements list page
 * Lists all agreements across all parties; editing happens on the detail page.
 */
import { useAccess } from '../access/AccessContext';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useHotkey } from '../hooks/useHotkey';
import { dateSorts, nameSorts, numberSorts, useListSort } from '../hooks/useListSort';
import { useGetAgreementsQuery } from '../api/agreementApi';
import {
  Button,
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  StatusChip,
  type Column,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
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

const NOUN = { one: 'agreement', many: 'agreements' };

const COLUMNS = {
  agreementId: (a: AgreementWithParty) => a.agreementId,
  partyName: (a: AgreementWithParty) => a.partyName,
  siteCode: (a: AgreementWithParty) => a.siteCode,
  startDate: (a: AgreementWithParty) => a.startDate,
  endDate: (a: AgreementWithParty) => a.endDate,
  billingCycle: (a: AgreementWithParty) => a.terms.billingCycle,
  paymentDueDays: (a: AgreementWithParty) => a.terms.paymentDueDays,
  rates: (a: AgreementWithParty) => a.rates.length,
  status: (a: AgreementWithParty) => a.status,
};

const SORTS = [
  ...dateSorts(COLUMNS.startDate),
  ...nameSorts('Party', COLUMNS.partyName),
  ...numberSorts('Agreement no.', COLUMNS.agreementId),
];

function AgreementsList({ currentBusinessId }: { currentBusinessId: string }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: agreements, isLoading, error, refetch } = useGetAgreementsQuery(currentBusinessId);

  useHotkey('/', () => searchRef.current?.focus());

  const sort = useListSort(SORTS, COLUMNS);
  const matchingAgreements = (agreements || []).filter(agreement => {
    const matchesText = matchesSearch(searchTerm, [
      agreement.partyName,
      agreement.agreementId,
      agreement.siteCode,
      agreement.siteAddress,
    ]);
    const matchesStatus = !statusFilter || agreement.status === statusFilter;
    return matchesText && matchesStatus;
  });
  const filteredAgreements = sort.apply(matchingAgreements);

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

  return (
    <>
      <ListToolbar
        searchRef={searchRef}
        noun={NOUN}
        count={agreements ? filteredAgreements.length : undefined}
        search={{
          label: 'Search agreements',
          hint: '/',
          placeholder: 'Party, agreement, site or address',
          value: searchTerm,
          onChange: setSearchTerm,
        }}
        filters={[
          {
            id: 'status',
            label: 'Status',
            quick: true,
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: '', label: 'All statuses' },
              { value: 'active', label: 'Active' },
              { value: 'expired', label: 'Expired' },
              { value: 'terminated', label: 'Terminated' },
            ],
          },
          sort.filter,
        ]}
      />

      {error ? (
        <ErrorMessage error={error} onRetry={refetch} />
      ) : (
        <Card padded={false} flush>
          <DataTable
            aria-label="Agreements"
            noun={NOUN}
            loading={isLoading && 'Loading agreements…'}
            columns={columns}
            sort={sort.header}
            rows={filteredAgreements}
            rowKey={a => a.agreementId}
            rowLink={a => `/agreements/${a.agreementId}`}
            empty={
              (agreements || []).length === 0 ? (
                <EmptyState
                  picture="agreement"
                  title="No agreements yet"
                  hint="Rates and terms for one site of a party. Open a party to make one."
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
              title: a => a.partyName,
              badge: a => <StatusChip status={a.status} />,
              subtitle: a => siteOf(a) || '',
              meta: a => [
                <DocNumber key="no" value={a.agreementId} to={`/agreements/${a.agreementId}`} />,
                a.startDate && `Since ${dateOf(a.startDate)}`,
              ],
            }}
          />
        </Card>
      )}
    </>
  );
}

const TABS = [
  { id: 'agreements', label: 'Agreements' },
  { id: 'quotations', label: 'Quotations' },
];

export function AgreementsPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const canCreate = useAccess().can('create', 'party');
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'quotations' ? 'quotations' : 'agreements';

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  return (
    <ListPage
      idPrefix="agreements"
      title="Agreements"
      create={canCreate ? { label: 'New quotation', to: '/quotations/new' } : undefined}
      primary={
        canCreate && tab === 'quotations' ? (
          <Button variant="primary" icon="plus" to="/quotations/new">
            New quotation
          </Button>
        ) : undefined
      }
      tabs={TABS}
      activeTab={tab}
      onTabChange={id =>
        setSearchParams(id === 'quotations' ? { tab: 'quotations' } : {}, { replace: true })
      }
    >
      {tab === 'quotations' ? (
        <QuotationsList businessId={currentBusinessId} />
      ) : (
        <AgreementsList currentBusinessId={currentBusinessId} />
      )}
    </ListPage>
  );
}
