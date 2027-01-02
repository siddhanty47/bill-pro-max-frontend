/**
 * @fileoverview Party detail view page
 * @description Detail page for a single party on the detail-page model
 * (docs/features/detail-pages-ui.md): summary (outstanding, credit score, active sites, phone),
 * primary "Record payment", Edit opens PartyForm in a FormDialog, More holds new site / new
 * agreement / statement / share link. Tabs: Overview, Sites & agreements, Bills & notes,
 * Payments, Statements & share links, History.
 */
import { useAccess } from '../access/AccessContext';
import { YardPartyPage } from './yard/YardPartyPage';
import { registerLinks } from '../reports/registerLinks';
import { rentCheckLink } from '../reports/rentCheckLink';
import { useCallback, useMemo, useState } from 'react';
import { useRecordParam } from '../components/recordCard';
import styles from './PartyDetailPage.module.css';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import { useChangeGate } from '../hooks/useChangeGate';
import {
  useGetPartyQuery,
  useGetOutstandingSummaryQuery,
  useGetPartyOutstandingBySiteQuery,
  useUpdatePartyMutation,
  useCreateAgreementMutation,
  useUpdateSiteMutation,
  useGetPartyCreditScoreQuery,
} from '../api/partyApi';
import { useGetBillsByPartyQuery } from '../api/billApi';
import { useGetAllBillNotesQuery } from '../api/billNoteApi';
import { BillNotesTable } from '../components/billing/BillNotesTable';
import { effectiveAmount } from '../utils/billMoney';
import { useRecordDepositMutation } from '../api/depositApi';
import {
  useCreatePaymentMutation,
  useGetOpenDuesQuery,
  useGetPaymentsByPartyQuery,
} from '../api/paymentApi';
import { useGetInventoryQuery } from '../api/inventoryApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import {
  Button,
  Card,
  CoinLoader,
  DataTable,
  DocNumber,
  EmptyState,
  Field,
  FormDialog,
  Input,
  Modal,
  RowActions,
  Select,
  StatusChip,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
  useToast,
  type Column,
  type SummaryItem,
} from '../components/ui';
import { DEFAULT_SITE_LABEL } from '../utils/sites';
import { AddSiteModal } from '../components/AddSiteModal';
import { AgreementForm } from '../components/forms/AgreementForm';
import { PartyForm } from '../components/forms/PartyForm';
import { PaymentForm } from '../components/forms/PaymentForm';
import { typeLabel } from './payments/paymentsCsv';
import { getErrorMessage } from '../api/baseApi';
import { PartyStatementsTab } from './party/PartyStatementsTab';
import { useReportLinks } from '../reports/useReportLinks';
import { todayIso } from '../reports/params';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { PartyStockSection } from './party/PartyStockSection';
import { PartyDepositsSection } from './party/PartyDepositsSection';
import { PartyPurchasesSection } from './party/PartyPurchasesSection';
import { PurchaseDialog } from './purchases/PurchaseDialog';
import { PartyCreditScoreSection } from './party/PartyCreditScoreSection';
import { formatDate, formatMoney } from '../utils/format';
import type {
  Agreement,
  Bill,
  CreateAgreementInput,
  CreatePartyInput,
  CreatePaymentInput,
  RecordDepositInput,
  Payment,
  Site,
} from '../types';
import { useAssistantPageContext } from '../components/assistant/pageContext';

/** "client" → "Client"; "bank_transfer" → "Bank transfer". */
const sentence = (s: string) => {
  const words = s.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The date a bill is listed and sorted by (legacy bills have no billDate). */
const billSortDate = (b: Bill) => b.billDate ?? b.billingPeriod?.start ?? b.createdAt ?? '';
const billShownDate = (b: Bill) => b.billDate ?? b.billingPeriod?.end ?? b.createdAt;

/** Route: /parties/:partyId. The yard gets its own short page; the full one is mostly money. */
export function PartyDetailPage() {
  return useAccess().seesMoney ? <PartyRecord /> : <YardPartyPage />;
}

/** The full details of a single party (customer/supplier). */
function PartyRecord() {
  const { can, manages } = useAccess();
  const canChange = can('update', 'party');
  const canPay = can('create', 'payment');
  const partyId = useRecordParam('partyId');
  const { currentBusinessId } = useCurrentBusiness();
  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetPartyQuery(
    { businessId: currentBusinessId!, partyId: partyId! },
    { skip: !currentBusinessId || !partyId }
  );
  const party = useListedRecord(loaded, partyId, ['getParties']);

  // Receipts pay the old balance first: show how much of it they have paid
  const { data: openDues } = useGetOpenDuesQuery(
    { businessId: currentBusinessId!, partyId: partyId! },
    { skip: !currentBusinessId || !partyId || !party?.openingBalance }
  );
  const openingRows = openDues?.filter(d => d.kind === 'opening') ?? [];
  const openingPaid = openingRows.reduce((sum, d) => sum + (d.amount - d.left), 0);

  const [updateParty, { isLoading: isSaving }] = useUpdatePartyMutation();
  const [createAgreement, { isLoading: isCreatingAgreement }] = useCreateAgreementMutation();
  const { run: runGated, dialog: changeDialog } = useChangeGate();
  const [updateSite, { isLoading: isUpdatingSite }] = useUpdateSiteMutation();
  const [createPayment, { isLoading: isPaying }] = useCreatePaymentMutation();
  const [recordDeposit, { isLoading: isHolding }] = useRecordDepositMutation();
  const isRecording = isPaying || isHolding;
  const toast = useToast();
  const { data: credit } = useGetPartyCreditScoreQuery(
    { businessId: currentBusinessId || '', partyId: partyId || '' },
    { skip: !currentBusinessId || !partyId }
  );

  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();
  /** Open payment dialog: money in from the party, or paid out to it */
  const [paying, setPaying] = useState<'receivable' | 'payable' | null>(null);
  const [payDirty, setPayDirty] = useState(false);
  const [payError, setPayError] = useState<string>();
  const [siteEdit, setSiteEdit] = useState<Site | null>(null);
  const [siteAddressDraft, setSiteAddressDraft] = useState('');
  const [siteStateDraft, setSiteStateDraft] = useState('');
  const [siteError, setSiteError] = useState<string>();

  const { data: inventory } = useGetInventoryQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
  const [isAgreementModalOpen, setIsAgreementModalOpen] = useState(false);
  const [billSiteFilter, setBillSiteFilter] = useState('');

  const { data: bills, isLoading: billsLoading } = useGetBillsByPartyQuery(
    { businessId: currentBusinessId!, partyId: partyId! },
    { skip: !currentBusinessId || !partyId }
  );

  const reportLinks = useReportLinks([
    // Its dates start after the last bill, so it waits for the bills
    ...(party && bills
      ? [
          rentCheckLink({
            partyId: party._id,
            bills,
            agreements: party.agreements ?? [],
            today: todayIso(),
          }),
        ]
      : []),
    {
      type: 'material-on-rent',
      label: 'Material on rent report',
      params: { asOf: todayIso(), groupBy: 'party', partyId: partyId ?? '' },
    },
    ...registerLinks({ partyId: partyId ?? '' }),
  ]);

  const { data: notes, isLoading: notesLoading } = useGetAllBillNotesQuery(
    { businessId: currentBusinessId || '', partyId: partyId || '' },
    { skip: !currentBusinessId || !partyId }
  );

  const { data: payments, isLoading: paymentsLoading } = useGetPaymentsByPartyQuery(
    { businessId: currentBusinessId!, partyId: partyId! },
    { skip: !currentBusinessId || !partyId }
  );

  // Ledger-style outstanding (opening balance + bills - payments) for this party
  const { data: bySite } = useGetPartyOutstandingBySiteQuery(
    { businessId: currentBusinessId || '', partyId: partyId || '' },
    { skip: !currentBusinessId || !partyId }
  );
  const { data: outstandingSummary, isLoading: outstandingLoading } = useGetOutstandingSummaryQuery(
    currentBusinessId || '',
    { skip: !currentBusinessId }
  );
  // The "Paid out" column shows only for a party that has payouts
  const showPaidOut = Boolean(bySite?.total.paidOut);
  const showPurchases = Boolean(bySite?.total.purchases);
  // A site's receipt that paid another site's dues: shown as money moved between the two
  const showMoved = Boolean(bySite?.sites.some(s => s.transferred));
  const outstanding = outstandingSummary
    ? (outstandingSummary.parties.find(p => p.partyId === partyId)?.outstanding ?? 0)
    : undefined;

  const [activeTab, setActiveTab] = useState('overview');
  const [recordingDeposit, setRecordingDeposit] = useState(false);
  const [addingPurchase, setAddingPurchase] = useState(false);
  // What the party owes per site ('' = default site), for adjusting a deposit against dues
  const duesBySite = useMemo(
    () => Object.fromEntries((bySite?.sites ?? []).map(s => [s.siteCode ?? '', s.outstanding])),
    [bySite]
  );
  useAssistantPageContext(
    party ? { tab: activeTab, record: { type: 'party', id: party._id, label: party.name } } : null
  );

  /** Edit form: send the form's payload (the server keeps what is unchanged). */
  const handleEdit = async (data: CreatePartyInput) => {
    setEditError(undefined);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { initialSite, ...changes } = data;
    try {
      await updateParty({
        businessId: currentBusinessId!,
        partyId: partyId!,
        data: changes,
      }).unwrap();
      setEditing(false);
      toast.show('Party saved');
    } catch (err) {
      setEditError(getErrorMessage(err));
    }
  };

  const openPayment = (type: 'receivable' | 'payable') => {
    setPayError(undefined);
    setPayDirty(false);
    setPaying(type);
  };

  const handleRecordPayment = async (data: CreatePaymentInput) => {
    setPayError(undefined);
    try {
      await createPayment({ businessId: currentBusinessId!, data }).unwrap();
      setPaying(null);
      toast.show(data.type === 'payable' ? 'Payout recorded' : 'Payment recorded');
    } catch (err) {
      setPayError(getErrorMessage(err));
    }
  };

  /** Money marked as an advance is held in the party's deposits, apart from billing */
  const handleRecordAdvance = async ({ data }: { partyId: string; data: RecordDepositInput }) => {
    setPayError(undefined);
    try {
      await recordDeposit({ businessId: currentBusinessId!, partyId: partyId!, data }).unwrap();
      setPaying(null);
      toast.show('Advance recorded');
    } catch (err) {
      setPayError(getErrorMessage(err));
    }
  };

  const openSiteEdit = (site: Site) => {
    setSiteError(undefined);
    setSiteAddressDraft(site.address);
    setSiteStateDraft(site.stateCode ?? '');
    setSiteEdit(site);
  };

  /** Save one site's address and state code (only what changed) */
  const handleSiteSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteEdit) return;
    setSiteError(undefined);
    const address = siteAddressDraft.trim();
    const stateCode = siteStateDraft.trim();
    if (!address) {
      setSiteError('Enter the site address');
      return;
    }
    if (stateCode && !/^\d{2}$/.test(stateCode)) {
      setSiteError('State code is 2 digits, e.g. 27');
      return;
    }
    const data: { address?: string; stateCode?: string } = {};
    if (address !== siteEdit.address) data.address = address;
    if (stateCode !== (siteEdit.stateCode ?? '')) data.stateCode = stateCode || undefined;
    try {
      if (Object.keys(data).length) {
        await updateSite({
          businessId: currentBusinessId!,
          partyId: partyId!,
          siteCode: siteEdit.code,
          data,
        }).unwrap();
        toast.show('Site saved');
      }
      setSiteEdit(null);
    } catch (err) {
      setSiteError(getErrorMessage(err));
    }
  };

  /** Submit handler for the agreement creation modal */
  const handleAgreementSubmit = useCallback(
    async (data: CreateAgreementInput) => {
      try {
        const saved = await runGated(gate =>
          createAgreement({
            businessId: currentBusinessId!,
            partyId: partyId!,
            data,
            ...gate,
          }).unwrap()
        );
        if (!saved) return;
        setIsAgreementModalOpen(false);
        toast.show('Agreement added');
      } catch (err) {
        toast.show(getErrorMessage(err), 'danger');
      }
    },
    [createAgreement, currentBusinessId, partyId, runGated, toast]
  );

  const sites = useMemo(() => party?.sites ?? [], [party]);
  const agreements = useMemo(() => party?.agreements ?? [], [party]);

  const agreementSite = useMemo(
    () => Object.fromEntries(agreements.map(a => [a.agreementId, a.siteCode])),
    [agreements]
  );

  /** Bills for the chosen site, newest first */
  const shownBills = useMemo(
    () =>
      (bills ?? [])
        .filter(b => billSiteFilter === '' || agreementSite[b.agreementId] === billSiteFilter)
        .sort((a, b) => new Date(billSortDate(b)).getTime() - new Date(billSortDate(a)).getTime()),
    [bills, billSiteFilter, agreementSite]
  );

  /** Payments, newest first */
  const shownPayments = useMemo(
    () =>
      [...(payments ?? [])].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [payments]
  );

  // ─── Sites & agreements ───────────────────────────────────────────

  const siteActions = (site: Site) => (
    <RowActions
      items={[{ label: 'Edit site', icon: 'edit' as const, onClick: () => openSiteEdit(site) }]}
    />
  );

  const siteColumns: Column<Site>[] = [
    { key: 'code', header: 'Code', mono: true, nowrap: true },
    { key: 'address', header: 'Address' },
    { key: 'stateCode', header: 'State code', mono: true, nowrap: true },
    ...(canChange
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right',
            render: siteActions,
          } satisfies Column<Site>,
        ]
      : []),
  ];

  const agreementLink = (a: Agreement) => (
    <DocNumber value={a.agreementId} to={`/agreements/${a.agreementId}`} />
  );

  const agreementColumns: Column<Agreement>[] = [
    { key: 'agreementId', header: 'Agreement', nowrap: true, render: agreementLink },
    { key: 'siteCode', header: 'Site', mono: true, nowrap: true },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: a => <StatusChip status={a.status} />,
    },
    { key: 'start', header: 'Start', nowrap: true, render: a => formatDate(a.startDate) },
    { key: 'end', header: 'End', nowrap: true, render: a => formatDate(a.endDate) },
  ];

  // ─── Bills ────────────────────────────────────────────────────────

  const billLink = (b: Bill) => <DocNumber value={b.billNumber} to={`/bills/${b._id}`} />;
  const billAgreement = (b: Bill) =>
    agreementSite[b.agreementId]
      ? `${b.agreementId} / ${agreementSite[b.agreementId]}`
      : b.agreementId;
  const billPeriod = (b: Bill) =>
    b.billingPeriod
      ? `${formatDate(b.billingPeriod.start)} – ${formatDate(b.billingPeriod.end)}`
      : '';

  const billColumns: Column<Bill>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: b => formatDate(billShownDate(b)) },
    { key: 'billNumber', header: 'Bill', nowrap: true, render: billLink },
    {
      key: 'agreement',
      header: 'Agreement / site',
      mono: true,
      nowrap: true,
      render: billAgreement,
    },
    {
      key: 'period',
      header: 'Period',
      nowrap: true,
      hideOnMobile: true,
      render: billPeriod,
    },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      nowrap: true,
      render: b => formatMoney(effectiveAmount(b)),
    },
  ];

  // ─── Payments ─────────────────────────────────────────────────────

  /** The bills a payment paid: its split rows, or the bill of an older payment */
  const paidBillIds = (p: Payment): string[] => {
    const ids = (p.allocations ?? []).flatMap(r => (r.billId ? [r.billId] : []));
    return ids.length ? [...new Set(ids)] : p.billId ? [p.billId] : [];
  };

  const paymentBill = (p: Payment) => {
    const ids = paidBillIds(p);
    if (ids.length > 1) return `${ids.length} bills`;
    return ids.length ? (
      <Button size="sm" variant="ghost" to={`/bills/${ids[0]}`}>
        View bill
      </Button>
    ) : null;
  };

  const billById = useMemo(() => new Map((bills ?? []).map(b => [b._id, b])), [bills]);
  /** A payment's site: its own, else its first bill's, else the default site */
  const paymentSite = (p: Payment) => {
    const [firstBill] = paidBillIds(p);
    const billAgreement = firstBill ? billById.get(firstBill)?.agreementId : undefined;
    const code = p.siteCode ?? (billAgreement ? agreementSite[billAgreement] : undefined);
    return code ? <span className="mono">{code}</span> : DEFAULT_SITE_LABEL;
  };

  const paymentColumns: Column<Payment>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: p => formatDate(p.date) },
    { key: 'type', header: 'Type', nowrap: true, render: typeLabel },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      nowrap: true,
      tone: p => (p.type === 'payable' ? 'negative' : undefined),
      render: p => formatMoney(p.amount),
    },
    { key: 'method', header: 'Method', nowrap: true, render: p => sentence(p.method) },
    { key: 'bill', header: 'Bill', nowrap: true, render: paymentBill },
    { key: 'site', header: 'Site', nowrap: true, hideOnMobile: true, render: paymentSite },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: p => <StatusChip status={p.status} />,
    },
    { key: 'reference', header: 'Reference', mono: true, hideOnMobile: true },
  ];

  // ─── Shell ────────────────────────────────────────────────────────

  const tabs = party
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'sites-agreements', label: 'Sites & agreements', count: sites.length },
        {
          id: 'bills-notes',
          label: 'Bills & notes',
          count: bills || notes ? (bills?.length ?? 0) + (notes?.length ?? 0) : undefined,
        },
        { id: 'payments', label: 'Payments', count: payments?.length },
        ...(party.roles.includes('supplier') ? [{ id: 'purchases', label: 'Purchases' }] : []),
        { id: 'statements', label: manages ? 'Statements & share links' : 'Statements' },
        { id: 'history', label: 'History' },
      ]
    : undefined;

  /** Sites with an active agreement */
  const activeSites = new Set(agreements.filter(a => a.status === 'active').map(a => a.siteCode))
    .size;
  const phone = party?.contact.phone;
  /** Below zero after buying from the party, the balance is what we owe it */
  const weOwe = outstanding != null && outstanding < 0 && showPurchases;
  const balance = {
    label: weOwe ? 'We owe' : 'Outstanding',
    value: outstandingLoading ? (
      <CoinLoader size="sm" />
    ) : outstanding != null ? (
      formatMoney(weOwe ? -outstanding : outstanding)
    ) : undefined,
    mono: true,
  };
  const summary: SummaryItem[] | undefined = party
    ? [
        {
          ...balance,
          tone: outstanding != null && outstanding > 0 ? 'negative' : undefined,
        },
        ...(credit
          ? [
              {
                label: 'Credit score',
                value: credit.score != null ? `${credit.score}` : undefined,
                mono: true,
                hint: credit.band ? sentence(credit.band) : undefined,
              },
            ]
          : []),
        { label: 'Active sites', value: `${activeSites}`, mono: true },
        {
          label: 'Phone',
          value: phone,
          mono: true,
          href: phone ? `tel:${phone.replace(/\s+/g, '')}` : undefined,
        },
      ]
    : undefined;

  const contactField = (
    label: string,
    field: 'person' | 'phone' | 'email' | 'address' | 'gst' | 'stateCode',
    mono = false
  ) => party && <DetailField label={label} value={party.contact[field]} mono={mono} />;

  return (
    <DetailPageShell
      recordNoun="party"
      title={party?.name || 'Party'}
      status={party ? (party.isActive ? 'active' : 'inactive') : undefined}
      backTo="/parties"
      backLabel="Parties"
      isLoading={isLoading && !party}
      loadingLabel="Loading party…"
      error={error}
      onRetry={refetch}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="party"
      summary={summary}
      actions={
        party
          ? {
              primary: canPay
                ? {
                    label: 'Record payment',
                    onClick: () =>
                      openPayment(party.roles.includes('client') ? 'receivable' : 'payable'),
                  }
                : undefined,
              edit: canChange
                ? {
                    onClick: () => {
                      setEditError(undefined);
                      setEditDirty(false);
                      setEditing(true);
                    },
                  }
                : undefined,
              call: phone,
              more: [
                {
                  id: 'statement',
                  label: 'Download statement',
                  icon: 'reports' as const,
                  short: 'Statement',
                  onSelect: () => setActiveTab('statements'),
                },
                ...(canPay
                  ? [
                      {
                        id: 'payout',
                        label: 'Pay out',
                        icon: 'arrow-up' as const,
                        onSelect: () => openPayment('payable'),
                      },
                    ]
                  : []),
                ...(canPay && party.roles.includes('supplier')
                  ? [
                      {
                        id: 'purchase',
                        label: 'Add purchase',
                        icon: 'purchases' as const,
                        onSelect: () => setAddingPurchase(true),
                      },
                    ]
                  : []),
                ...(canPay
                  ? [
                      {
                        id: 'deposit',
                        label: 'Record deposit',
                        icon: 'lock' as const,
                        short: 'Deposit',
                        // The deposit form lives in the overview's Deposits section
                        onSelect: () => {
                          setActiveTab('overview');
                          setRecordingDeposit(true);
                        },
                      },
                    ]
                  : []),
                ...(canChange
                  ? [
                      {
                        id: 'site',
                        label: 'New site',
                        icon: 'site' as const,
                        onSelect: () => setIsSiteModalOpen(true),
                      },
                      {
                        id: 'agreement',
                        label: 'New agreement',
                        icon: 'agreements' as const,
                        onSelect: () => setIsAgreementModalOpen(true),
                      },
                      {
                        id: 'share',
                        label: 'Share link',
                        icon: 'share' as const,
                        onSelect: () => setActiveTab('statements'),
                      },
                    ]
                  : []),
                ...reportLinks,
              ],
            }
          : undefined
      }
    >
      {party && (
        <>
          {activeTab === 'overview' && (
            <>
              <DetailSection title="Contact">
                <DetailField label="Name" value={party.name} />
                {contactField('Contact person', 'person')}
                {contactField('Phone', 'phone', true)}
                {contactField('Email', 'email')}
                {contactField('Address', 'address')}
                {contactField('GST', 'gst', true)}
                {contactField('State code', 'stateCode', true)}
              </DetailSection>

              <PartyCreditScoreSection
                businessId={currentBusinessId || ''}
                partyId={partyId || ''}
              />

              <PartyStockSection businessId={currentBusinessId || ''} partyId={partyId || ''} />

              <DetailSection title="Balance">
                <DetailField {...balance} />
                <DetailField
                  label="Opening balance"
                  value={party.openingBalance ? formatMoney(party.openingBalance) : undefined}
                  hint={
                    openingRows.length > 0
                      ? `${formatMoney(Math.round(openingPaid * 100) / 100)} paid`
                      : undefined
                  }
                  mono
                />
                <DetailField
                  label="Opening balance as of"
                  value={
                    party.openingBalanceDate ? formatDate(party.openingBalanceDate) : undefined
                  }
                />
              </DetailSection>

              {bySite && bySite.sites.length > 0 && (
                <Card title="Outstanding by site" padded={false}>
                  <Table aria-label="Outstanding by site">
                    <THead>
                      <Tr>
                        <Th>Site</Th>
                        <Th align="right" hideOnMobile>
                          Opening
                        </Th>
                        <Th align="right" hideOnMobile>
                          Billed
                        </Th>
                        <Th align="right" hideOnMobile>
                          Received
                        </Th>
                        {showPaidOut && (
                          <Th align="right" hideOnMobile>
                            Paid out
                          </Th>
                        )}
                        {showPurchases && (
                          <Th align="right" hideOnMobile>
                            Purchases
                          </Th>
                        )}
                        {showMoved && (
                          <Th align="right" hideOnMobile>
                            Moved between sites
                          </Th>
                        )}
                        <Th align="right">Outstanding</Th>
                      </Tr>
                    </THead>
                    <TBody>
                      {bySite.sites.map(row => (
                        <Tr key={row.siteCode ?? '@default'}>
                          <Td>
                            {row.isDefault ? (
                              DEFAULT_SITE_LABEL
                            ) : (
                              <>
                                <span className="mono">{row.siteCode}</span> {row.address}
                              </>
                            )}
                          </Td>
                          <Td align="right" mono nowrap hideOnMobile>
                            {formatMoney(row.opening)}
                          </Td>
                          <Td align="right" mono nowrap hideOnMobile>
                            {formatMoney(row.billed)}
                          </Td>
                          <Td align="right" mono nowrap hideOnMobile>
                            {formatMoney(row.received)}
                          </Td>
                          {showPaidOut && (
                            <Td align="right" mono nowrap hideOnMobile>
                              {formatMoney(row.paidOut)}
                            </Td>
                          )}
                          {showPurchases && (
                            <Td align="right" mono nowrap hideOnMobile>
                              {formatMoney(row.purchases ?? 0)}
                            </Td>
                          )}
                          {showMoved && (
                            <Td align="right" mono nowrap hideOnMobile>
                              {formatMoney(row.transferred ?? 0)}
                            </Td>
                          )}
                          <Td align="right" mono nowrap>
                            {formatMoney(row.outstanding)}
                          </Td>
                        </Tr>
                      ))}
                      <Tr variant="total">
                        <Td>Total</Td>
                        <Td align="right" mono nowrap hideOnMobile>
                          {formatMoney(bySite.total.opening)}
                        </Td>
                        <Td align="right" mono nowrap hideOnMobile>
                          {formatMoney(bySite.total.billed)}
                        </Td>
                        <Td align="right" mono nowrap hideOnMobile>
                          {formatMoney(bySite.total.received)}
                        </Td>
                        {showPaidOut && (
                          <Td align="right" mono nowrap hideOnMobile>
                            {formatMoney(bySite.total.paidOut)}
                          </Td>
                        )}
                        {showPurchases && (
                          <Td align="right" mono nowrap hideOnMobile>
                            {formatMoney(bySite.total.purchases ?? 0)}
                          </Td>
                        )}
                        {showMoved && <Td hideOnMobile />}
                        <Td align="right" mono nowrap>
                          {formatMoney(bySite.total.outstanding)}
                        </Td>
                      </Tr>
                    </TBody>
                  </Table>
                </Card>
              )}

              <PartyDepositsSection
                businessId={currentBusinessId || ''}
                party={party}
                duesBySite={duesBySite}
                recordOpen={recordingDeposit}
                onRecordOpenChange={setRecordingDeposit}
              />

              <DetailSection title="Notes">
                <DetailField label="" value={party.notes || undefined} />
              </DetailSection>

              <DetailSection title="Record info">
                <DetailField label="Code" value={party.code} mono />
                <DetailField label="Roles" value={party.roles.map(sentence).join(', ')} />
                <DetailField label="Created" value={formatDate(party.createdAt)} />
                <DetailField label="Updated" value={formatDate(party.updatedAt)} />
              </DetailSection>
            </>
          )}

          {activeTab === 'sites-agreements' && (
            <>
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
                    meta: s => [s.stateCode ? `State code ${s.stateCode}` : undefined],
                    actions: canChange ? siteActions : undefined,
                  }}
                />
              </Card>

              <Card title="Agreements" count={agreements.length} padded={false}>
                <DataTable
                  aria-label="Agreements"
                  columns={agreementColumns}
                  rows={agreements}
                  rowKey={a => a.agreementId}
                  rowLink={a => `/agreements/${a.agreementId}`}
                  empty={<EmptyState title="No agreements yet" />}
                  mobile={{
                    title: agreementLink,
                    badge: a => <StatusChip status={a.status} />,
                    meta: a => [
                      <span key="site" className="mono">
                        {a.siteCode}
                      </span>,
                      a.endDate
                        ? `${formatDate(a.startDate)} – ${formatDate(a.endDate)}`
                        : `From ${formatDate(a.startDate)}`,
                    ],
                  }}
                />
              </Card>
            </>
          )}

          {activeTab === 'bills-notes' && (
            <>
              <Card
                title="Bills"
                count={bills && shownBills.length}
                padded={false}
                actions={
                  sites.length > 0 && (
                    <div className={styles.siteFilter}>
                      <Select
                        aria-label="Site"
                        value={billSiteFilter}
                        onChange={e => setBillSiteFilter(e.target.value)}
                      >
                        <option value="">All sites</option>
                        {sites.map(s => (
                          <option key={s.code} value={s.code}>
                            {s.code}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )
                }
              >
                <DataTable
                  aria-label="Bills"
                  loading={billsLoading && 'Loading bills…'}
                  columns={billColumns}
                  rows={shownBills}
                  rowKey={b => b._id}
                  rowLink={b => `/bills/${b._id}`}
                  empty={<EmptyState title="No bills yet" />}
                  mobile={{
                    title: billLink,
                    subtitle: billAgreement,
                    meta: b => [
                      formatDate(billShownDate(b)),
                      <span key="amount" className="mono">
                        {formatMoney(effectiveAmount(b))}
                      </span>,
                    ],
                  }}
                />
              </Card>
              <Card title="Notes" count={notes?.length} padded={false}>
                <BillNotesTable
                  aria-label="Party notes"
                  loading={notesLoading && 'Loading notes…'}
                  notes={notes ?? []}
                  empty={<EmptyState title="No notes yet" />}
                />
              </Card>
            </>
          )}

          {activeTab === 'payments' && (
            <Card title="Payments" count={payments && shownPayments.length} padded={false}>
              <DataTable
                aria-label="Payments"
                loading={paymentsLoading && 'Loading payments…'}
                columns={paymentColumns}
                rows={shownPayments}
                rowKey={p => p._id}
                rowLink={p => `/transactions/${p._id}`}
                empty={<EmptyState title="No payments yet" />}
                mobile={{
                  title: p => <span className="mono">{formatMoney(p.amount)}</span>,
                  badge: p => <StatusChip status={p.status} />,
                  meta: p => [
                    typeLabel(p),
                    formatDate(p.date),
                    sentence(p.method),
                    p.reference && (
                      <span key="ref" className="mono">
                        {p.reference}
                      </span>
                    ),
                  ],
                  actions: paymentBill,
                }}
              />
            </Card>
          )}

          {activeTab === 'purchases' && (
            <PartyPurchasesSection businessId={currentBusinessId || ''} partyId={party._id} />
          )}

          <PurchaseDialog
            isOpen={addingPurchase}
            onClose={() => setAddingPurchase(false)}
            defaultSupplierId={party._id}
          />

          {activeTab === 'statements' && <PartyStatementsTab partyId={partyId!} sites={sites} />}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="party" documentId={partyId!} />
          )}

          {currentBusinessId && (
            <AddSiteModal
              isOpen={isSiteModalOpen}
              onClose={() => setIsSiteModalOpen(false)}
              businessId={currentBusinessId}
              party={party}
            />
          )}

          <Modal
            isOpen={isAgreementModalOpen}
            onClose={() => setIsAgreementModalOpen(false)}
            title={`Add agreement for ${party.name}`}
            size="form"
          >
            <AgreementForm
              inventoryItems={inventory || []}
              sites={sites}
              existingAgreements={agreements}
              onSubmit={handleAgreementSubmit}
              onCancel={() => setIsAgreementModalOpen(false)}
              isLoading={isCreatingAgreement}
            />
          </Modal>

          <FormDialog
            isOpen={editing}
            onClose={() => setEditing(false)}
            title="Edit party"
            formId="party-edit-form"
            submitLabel="Save party"
            isSaving={isSaving}
            isDirty={editDirty}
            error={editError}
          >
            <PartyForm
              formId="party-edit-form"
              initialData={party}
              onSubmit={handleEdit}
              onDirtyChange={setEditDirty}
              isLoading={isSaving}
            />
          </FormDialog>

          <FormDialog
            isOpen={paying !== null}
            onClose={() => setPaying(null)}
            title={
              paying === 'payable'
                ? `Pay out to ${party.name}`
                : `Record payment from ${party.name}`
            }
            formId="party-payment-form"
            submitLabel={paying === 'payable' ? 'Record payout' : 'Record payment'}
            isSaving={isRecording}
            isDirty={payDirty}
            error={payError}
          >
            <PaymentForm
              key={paying ?? 'closed'}
              formId="party-payment-form"
              parties={[party]}
              bills={bills ?? []}
              defaultPartyId={party._id}
              defaultType={paying ?? 'receivable'}
              onSubmit={handleRecordPayment}
              onSubmitAdvance={handleRecordAdvance}
              onDirtyChange={setPayDirty}
              isLoading={isRecording}
            />
          </FormDialog>

          <FormDialog
            isOpen={!!siteEdit}
            onClose={() => setSiteEdit(null)}
            title={siteEdit ? `Edit site ${siteEdit.code}` : 'Edit site'}
            formId="party-site-form"
            submitLabel="Save site"
            isSaving={isUpdatingSite}
            isDirty={
              !!siteEdit &&
              (siteAddressDraft !== siteEdit.address ||
                siteStateDraft !== (siteEdit.stateCode ?? ''))
            }
            error={siteError}
          >
            <form
              id="party-site-form"
              noValidate
              onSubmit={handleSiteSave}
              className={styles.siteForm}
            >
              <Field label="Site address" required>
                <Input
                  autoComplete="street-address"
                  value={siteAddressDraft}
                  onChange={e => setSiteAddressDraft(e.target.value)}
                />
              </Field>
              <Field label="State code">
                <Input
                  mono
                  inputMode="numeric"
                  maxLength={2}
                  value={siteStateDraft}
                  onChange={e => setSiteStateDraft(e.target.value)}
                />
              </Field>
            </form>
          </FormDialog>
        </>
      )}
      {changeDialog}
    </DetailPageShell>
  );
}
