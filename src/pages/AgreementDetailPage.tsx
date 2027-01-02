/**
 * @fileoverview Agreement detail view page
 * @description Detail page showing all information for a single agreement,
 * on the detail-page model (docs/features/detail-pages-ui.md): summary (party/site, period,
 * rate items, pieces at site), primary "Change rates" (active only), Edit opens
 * AgreementEditForm (period, terms, rates, opening stock) saved through the change gate, and
 * Set status under More. Fields dated in a closed financial year of the site are read only
 * (mirroring the backend's effective dates).
 */
import { useAccess } from '../access/AccessContext';
import { useReportLinks } from '../reports/useReportLinks';
import { registerLinks } from '../reports/registerLinks';
import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRecordParam } from '../components/recordCard';
import styles from './AgreementDetailPage.module.css';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useChangeGate } from '../hooks/useChangeGate';
import { useSiteLock } from '../hooks/useSiteLock';
import {
  useGetAgreementQuery,
  useGetAgreementsQuery,
  useGetAgreementRatesQuery,
  useUpdateAgreementMutation,
  useUpdateAgreementRateMutation,
  useChangeAgreementRatesMutation,
} from '../api/agreementApi';
import { useGetQuotationQuery } from '../api/quotationApi';
import { useGetInventoryQuery } from '../api/inventoryApi';
import { useGetPartyDepositsQuery } from '../api/depositApi';
import { defaultLossRates } from '../utils/lossRates';
import { getErrorMessage } from '../api/baseApi';
import { ChangeRatesForm } from '../components/forms/ChangeRatesForm';
import { useGetItemsWithPartyQuery, useGetChallansByPartyQuery } from '../api/challanApi';
import { inAgreementPeriod } from '../utils/billingPeriod';
import { effectiveEndDate } from '../utils/financialYear';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import { AgreementEditForm } from './agreement/AgreementEditForm';
import type { AgreementEditChanges } from './agreement/agreementDiff';
import {
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  FormDialog,
  Modal,
  NotAdded,
  Notice,
  StatusChip,
  TextLink,
  useToast,
  type ActionItem,
  type Column,
  type SummaryItem,
} from '../components/ui';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { useGetSiteClosureByAgreementQuery, useReopenSiteMutation } from '../api/siteClosureApi';
import { useConfirm } from '../components/bulk';
import { CloseSiteDialog } from './siteClosure/CloseSiteDialog';
import { ClosureSummary } from './siteClosure/ClosureSummary';
import { formatDate, formatMoney } from '../utils/format';
import type {
  AgreementRate,
  AgreementRateWithItem,
  ChangeAgreementRatesInput,
  Challan,
  ItemWithParty,
} from '../types';
import { NegativeStockNotice } from '../components/stock/NegativeStockNotice';
import { stockTone } from '../utils/stock';
import { isDryRunResult } from '../api/changeGate';
import { useAssistantPageContext } from '../components/assistant/pageContext';

/** Status options matching EditAgreementForm */
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'terminated', label: 'Terminated' },
];

/** Billing cycle options matching EditAgreementForm */
const BILLING_CYCLE_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'yearly', label: 'Yearly' },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** The day after an ISO date (same time of day). */
const dayAfter = (dateStr: string): Date => new Date(new Date(dateStr).getTime() + DAY_MS);

/**
 * AgreementDetailPage displays the full details of a single rental agreement.
 * Route: /agreements/:agreementId
 */
export function AgreementDetailPage() {
  const agreementId = useRecordParam('agreementId');
  const { currentBusinessId } = useCurrentBusiness();

  const {
    data: agreement,
    isLoading,
    error,
    refetch,
  } = useGetAgreementQuery(
    { businessId: currentBusinessId!, agreementId: agreementId! },
    { skip: !currentBusinessId || !agreementId }
  );
  const reportLinks = useReportLinks(
    agreement ? registerLinks({ partyId: agreement.partyId, siteCode: agreement.siteCode }) : []
  );

  const { data: quotation } = useGetQuotationQuery(
    { businessId: currentBusinessId!, id: agreement?.quotationId ?? '' },
    { skip: !currentBusinessId || !agreement?.quotationId }
  );

  const { data: rates } = useGetAgreementRatesQuery(
    { businessId: currentBusinessId!, agreementId: agreementId! },
    { skip: !currentBusinessId || !agreementId }
  );

  // Lines saved without damage/short show (and bill at) the item's own rates
  const { data: inventory } = useGetInventoryQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });
  const inventoryById = useMemo(() => new Map((inventory ?? []).map(i => [i._id, i])), [inventory]);

  // Security deposit position of the agreement's site (required comes from its current agreement)
  const { data: deposits } = useGetPartyDepositsQuery(
    { businessId: currentBusinessId!, partyId: agreement?.partyId ?? '' },
    { skip: !currentBusinessId || !agreement?.partyId }
  );
  const deposit = useMemo(() => {
    if (!agreement) return null;
    const row = deposits?.summary.sites.find(
      s => s.siteCode === agreement.siteCode && (s.purpose ?? 'security') === 'security'
    );
    const required = row?.agreed ?? agreement.terms.securityDeposit ?? 0;
    const received = row?.received ?? 0;
    if (!required && !received) return null;
    return {
      required,
      received,
      refunded: row?.refunded ?? 0,
      held: row?.held ?? 0,
      pending: row?.short ?? Math.max(0, required - received),
    };
  }, [agreement, deposits]);

  const { data: itemsAtSite, isLoading: siteItemsLoading } = useGetItemsWithPartyQuery(
    {
      businessId: currentBusinessId!,
      partyId: agreement?.partyId ?? '',
      agreementId: agreementId!,
    },
    { skip: !currentBusinessId || !agreementId || !agreement?.partyId }
  );

  // Stock is counted per site, so the tab lists the site's challans (every agreement on it)
  // that fall in this agreement's days: a rate change splits a site at its date.
  const { data: allAgreements, isLoading: agreementsLoading } = useGetAgreementsQuery(
    currentBusinessId!,
    {
      skip: !currentBusinessId,
    }
  );
  const { data: partyChallans, isLoading: challansLoading } = useGetChallansByPartyQuery(
    { businessId: currentBusinessId!, partyId: agreement?.partyId ?? '' },
    { skip: !currentBusinessId || !agreement?.partyId }
  );
  const challans = useMemo(() => {
    if (!agreement || !partyChallans || !allAgreements) return undefined;
    const siteIds = new Set([
      agreement.agreementId,
      ...allAgreements
        .filter(a => a.partyId === agreement.partyId && a.siteCode === agreement.siteCode)
        .map(a => a.agreementId),
    ]);
    return partyChallans.filter(
      c => siteIds.has(c.agreementId) && inAgreementPeriod(c.date, agreement)
    );
  }, [agreement, partyChallans, allAgreements]);

  // Closed-year lock, by the date each edit takes effect from (backend `agreementEditDate`):
  // rates bill from the agreement start, opening stock sits at the site start, and a change of
  // the effective end (an end counts only once the agreement is closed) changes billing from the
  // day after the earlier end. Typing the end of an active agreement changes no billing, and a
  // status change that leaves the effective end alone dates today.
  const siteLock = useSiteLock(currentBusinessId, agreement?.partyId, agreement?.agreementId);
  const siteStart = useMemo(() => {
    if (!agreement) return undefined;
    const starts = (allAgreements ?? [])
      .filter(a => a.partyId === agreement.partyId && a.siteCode === agreement.siteCode)
      .map(a => a.startDate);
    return [agreement.startDate, ...starts].reduce((a, b) =>
      new Date(b).getTime() < new Date(a).getTime() ? b : a
    );
  }, [agreement, allAgreements]);
  const startLocked = siteLock.isLocked(agreement?.startDate);
  const openingLocked = siteLock.isLocked(siteStart);
  const effectiveEnd = agreement && effectiveEndDate(agreement);
  // Moving the end of a closed agreement, or resuming it
  const endLocked = !!effectiveEnd && siteLock.isLocked(dayAfter(effectiveEnd));
  // Closing an open agreement at the end typed on it
  const closeLocked =
    !effectiveEnd && !!agreement?.endDate && siteLock.isLocked(dayAfter(agreement.endDate));

  const [updateAgreement, { isLoading: isSaving }] = useUpdateAgreementMutation();
  const [updateRate] = useUpdateAgreementRateMutation();
  const [changeRates, { isLoading: isChangingRates }] = useChangeAgreementRatesMutation();
  const navigate = useNavigate();
  const { run: runGated, dialog: changeDialog } = useChangeGate();
  const [isChangeRatesOpen, setChangeRatesOpen] = useState(false);
  const [changeRatesError, setChangeRatesError] = useState<string | undefined>();

  /** Close this agreement and open its successor with the new rates, then go there. */
  const handleChangeRates = async (data: ChangeAgreementRatesInput) => {
    setChangeRatesError(undefined);
    try {
      let created: string | undefined;
      const saved = await runGated(async gate => {
        const result = await changeRates({
          businessId: currentBusinessId!,
          agreementId: agreementId!,
          data,
          ...gate,
        }).unwrap();
        if (!isDryRunResult(result)) created = result.agreement.agreementId;
        return result;
      });
      if (!saved) return;
      setChangeRatesOpen(false);
      if (created) navigate(`/agreements/${created}`);
    } catch (err) {
      setChangeRatesError(getErrorMessage(err));
    }
  };

  const [activeTab, setActiveTab] = useState('overview');
  useAssistantPageContext(
    agreement
      ? {
          tab: activeTab,
          record: { type: 'agreement', id: agreement.agreementId, label: agreement.agreementId },
        }
      : null
  );
  const toast = useToast();
  // Site closing (owner and manager): close from More, or show the closure and reopen it
  const { manages: canClose, can } = useAccess();
  const canChange = can('update', 'party');
  const { data: closure } = useGetSiteClosureByAgreementQuery(
    { businessId: currentBusinessId ?? '', agreementId: agreementId ?? '' },
    { skip: !currentBusinessId || !agreementId }
  );
  const [reopenSite] = useReopenSiteMutation();
  const [closingSite, setClosingSite] = useState(false);
  const { ask, dialog: confirmDialog } = useConfirm();
  const askReopen = () => {
    if (!closure || !currentBusinessId) return;
    ask({
      title: 'Reopen site?',
      body: 'The closure, its challan and the end date are undone. Refunds and adjustments stay. Undo them from Deposits.',
      confirmLabel: 'Reopen site',
      onConfirm: async () => {
        try {
          await reopenSite({ businessId: currentBusinessId, closureId: closure._id }).unwrap();
          toast.show('Site reopened');
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });
  };
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [editError, setEditError] = useState<string>();
  /** True for the whole save: the agreement update and every rate update after it */
  const [editSaving, setEditSaving] = useState(false);

  /** Status change from More (gated like any agreement update). */
  const handleStatus = async (status: 'active' | 'expired' | 'terminated') => {
    try {
      const saved = await runGated(gate =>
        updateAgreement({
          businessId: currentBusinessId!,
          agreementId: agreementId!,
          data: { status },
          ...gate,
        }).unwrap()
      );
      if (saved) toast.show('Status changed');
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  /**
   * Save the edit form: one gated agreement update for period/terms, then one gated rate
   * update per changed row. Stops at the first refusal (the dialog stays open).
   */
  const handleEdit = async (changes: AgreementEditChanges) => {
    if (editSaving) return;
    setEditError(undefined);
    setEditSaving(true);
    try {
      if (Object.keys(changes.agreement).length) {
        const saved = await runGated(gate =>
          updateAgreement({
            businessId: currentBusinessId!,
            agreementId: agreementId!,
            data: changes.agreement,
            ...gate,
          }).unwrap()
        );
        if (!saved) return;
      }
      for (const row of changes.rates) {
        const saved = await runGated(gate =>
          updateRate({
            businessId: currentBusinessId!,
            agreementId: agreementId!,
            itemId: row.itemId,
            data: row.data,
            ...gate,
          }).unwrap()
        );
        if (!saved) return;
      }
      setEditing(false);
      if (Object.keys(changes.agreement).length || changes.rates.length) {
        toast.show('Agreement saved');
      }
    } catch (err) {
      setEditError(getErrorMessage(err));
    } finally {
      setEditSaving(false);
    }
  };

  const tabs = agreement
    ? [
        { id: 'overview', label: 'Overview' },
        { id: 'site-items', label: 'Site items', count: itemsAtSite?.length },
        { id: 'challans', label: 'Challans', count: challans?.length },
        { id: 'history', label: 'History' },
      ]
    : undefined;

  const optionLabel = (options: { value: string; label: string }[], value: string) =>
    options.find(o => o.value === value)?.label ?? value;

  const recordInfo = agreement ? (
    <DetailSection title="Record info">
      <DetailField label="Agreement ID" value={agreement.agreementId} mono />
      <DetailField
        label="Party"
        value={<TextLink to={`/parties/${agreement.partyId}`}>{agreement.partyName}</TextLink>}
      />
      <DetailField label="Site code" value={agreement.siteCode} mono />
      <DetailField label="Site address" value={agreement.siteAddress} />
      <DetailField label="Created" value={formatDate(agreement.createdAt)} />
      {agreement.quotationId && (
        <DetailField
          label="Created from"
          value={
            <TextLink to={`/quotations/${agreement.quotationId}`}>
              {quotation?.quotationNumber ?? 'Quotation'}
            </TextLink>
          }
        />
      )}
    </DetailSection>
  ) : null;

  /** A money term (security deposit, cartage, loading charges). */
  const chargeField = (
    label: string,
    field:
      'securityDeposit' | 'deliveryCartage' | 'returnCartage' | 'loadingCharge' | 'unloadingCharge'
  ) => {
    const amount = agreement?.terms[field];
    return (
      <DetailField label={label} value={amount != null ? formatMoney(amount) : undefined} mono />
    );
  };

  // ─── Rates ────────────────────────────────────────────────────────

  const rateCell = (ratePerDay: number) => <span className="mono">{formatMoney(ratePerDay)}</span>;
  const openingCell = (openingBalance: number) => <span className="mono">{openingBalance}</span>;

  /**
   * Damage/short charge: the line's own, else (lines saved before these were stored) the item's
   * inventory rate, which is what billing falls back to; else Not added.
   */
  const lossCell = (
    r: { itemId: string; damageRate?: number; shortRate?: number },
    kind: 'damage' | 'short'
  ) => {
    const own = kind === 'damage' ? r.damageRate : r.shortRate;
    const item = inventoryById.get(r.itemId);
    const fallback = item
      ? defaultLossRates(item)[kind === 'damage' ? 'damageRate' : 'shortRate']
      : undefined;
    const value = own ?? fallback;
    return value === undefined ? <NotAdded /> : <span className="mono">{formatMoney(value)}</span>;
  };

  const rateColumns: Column<AgreementRateWithItem>[] = [
    { key: 'itemCode', header: 'Code', mono: true, nowrap: true },
    { key: 'itemName', header: 'Item' },
    { key: 'itemCategory', header: 'Category', hideOnMobile: true },
    {
      key: 'ratePerDay',
      header: 'Rate per day',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => rateCell(r.ratePerDay),
    },
    {
      key: 'damageRate',
      header: 'Damage rate',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => lossCell(r, 'damage'),
    },
    {
      key: 'shortRate',
      header: 'Short rate',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => lossCell(r, 'short'),
    },
    {
      key: 'openingBalance',
      header: 'Opening stock',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => openingCell(r.openingBalance),
    },
  ];

  const baseRateColumns: Column<AgreementRate>[] = [
    { key: 'itemId', header: 'Item ID', mono: true, nowrap: true },
    {
      key: 'ratePerDay',
      header: 'Rate per day',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => rateCell(r.ratePerDay),
    },
    {
      key: 'damageRate',
      header: 'Damage rate',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => lossCell(r, 'damage'),
    },
    {
      key: 'shortRate',
      header: 'Short rate',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => lossCell(r, 'short'),
    },
    {
      key: 'openingBalance',
      header: 'Opening stock',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => openingCell(r.openingBalance ?? 0),
    },
  ];

  const rateMeta = (ratePerDay: number, openingBalance: number) => [
    <span key="rate">Rate {rateCell(ratePerDay)}</span>,
    <span key="opening">Opening stock {openingCell(openingBalance)}</span>,
  ];

  const emptyRates = <EmptyState title="No items or rates yet" />;
  const rateCount = (rates?.length ? rates : agreement?.rates)?.length ?? 0;

  // ─── Site items ───────────────────────────────────────────────────

  const siteItemColumns: Column<ItemWithParty>[] = [
    { key: 'itemName', header: 'Item' },
    {
      key: 'quantity',
      header: 'Quantity at site',
      mono: true,
      align: 'right',
      nowrap: true,
      tone: i => stockTone(i.quantity),
    },
  ];

  // ─── Challans ─────────────────────────────────────────────────────

  const challanLink = (c: Challan) => (
    <DocNumber value={c.challanNumber} to={`/challans/${c._id}`} />
  );

  const challanColumns: Column<Challan>[] = [
    { key: 'challanNumber', header: 'Challan', nowrap: true, render: challanLink },
    { key: 'type', header: 'Type', nowrap: true, render: c => <StatusChip status={c.type} /> },
    { key: 'date', header: 'Date', nowrap: true, render: c => formatDate(c.date) },
    {
      key: 'items',
      header: 'Items',
      mono: true,
      align: 'right',
      nowrap: true,
      render: c => c.items.length,
    },
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: c => <StatusChip status={c.status} />,
    },
  ];

  const lockedReason = 'The year is closed for this site';
  // A closed site's agreement changes only by reopening the site
  const statusActions: ActionItem[] =
    agreement && !closure
      ? STATUS_OPTIONS.filter(o => o.value !== agreement.status).map(o => {
          const locked = o.value === 'active' ? endLocked : closeLocked;
          return {
            id: `status-${o.value}`,
            label: `Mark ${o.label.toLowerCase()}`,
            icon: o.value === 'terminated' ? ('ban' as const) : ('check' as const),
            onSelect: () => handleStatus(o.value as 'active' | 'expired' | 'terminated'),
            tone: o.value === 'terminated' ? ('danger' as const) : undefined,
            disabled: locked,
            disabledReason: locked ? lockedReason : undefined,
          };
        })
      : [];

  const piecesAtSite = (itemsAtSite ?? []).reduce((n, i) => n + i.quantity, 0);
  const summary: SummaryItem[] | undefined = agreement
    ? [
        {
          label: 'Party',
          value: agreement.partyName,
          to: `/parties/${agreement.partyId}`,
          hint: agreement.siteAddress || agreement.siteCode,
        },
        {
          label: 'Period',
          value: agreement.endDate
            ? `${formatDate(agreement.startDate)} – ${formatDate(agreement.endDate)}`
            : `From ${formatDate(agreement.startDate)}`,
        },
        { label: 'Rate items', value: `${rateCount}`, mono: true },
        ...(itemsAtSite ? [{ label: 'Pieces at site', value: `${piecesAtSite}`, mono: true }] : []),
      ]
    : undefined;

  return (
    <DetailPageShell
      recordNoun="agreement"
      title={agreement?.agreementId || 'Agreement'}
      status={closure ? 'closed' : agreement?.status}
      locked={closure ? 'Site closed: reopen the site to change it' : undefined}
      backTo="/agreements"
      backLabel="Agreements"
      isLoading={isLoading}
      loadingLabel="Loading agreement…"
      error={error}
      onRetry={refetch}
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="agreement"
      summary={summary}
      actions={
        agreement
          ? {
              primary:
                canChange && agreement.status === 'active' && !closure
                  ? {
                      label: 'Change rates',
                      onClick: () => {
                        setChangeRatesError(undefined);
                        setChangeRatesOpen(true);
                      },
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
              more: [
                ...(canChange ? statusActions : []),
                ...reportLinks,
                ...(canClose && closure
                  ? [
                      {
                        id: 'reopen-site',
                        label: 'Reopen site',
                        icon: 'refresh' as const,
                        onSelect: askReopen,
                      },
                    ]
                  : []),
                ...(canClose &&
                closure === null &&
                (agreement.status === 'active' || !agreement.nextAgreementId)
                  ? [
                      {
                        id: 'close-site',
                        label: 'Close site',
                        icon: 'lock' as const,
                        tone: 'danger' as const,
                        onSelect: () => setClosingSite(true),
                      },
                    ]
                  : []),
              ],
            }
          : undefined
      }
    >
      {agreement && (
        <>
          {openingLocked && <Notice tone="warning">{siteLock.message}</Notice>}
          {activeTab === 'overview' && (
            <>
              {closure && (
                <ClosureSummary
                  closure={closure}
                  challanNumber={
                    partyChallans?.find(c => c._id === closure.returnChallanId)?.challanNumber
                  }
                />
              )}
              <DetailSection title="Period">
                <DetailField label="Start date" value={formatDate(agreement.startDate)} />
                <DetailField label="End date" value={formatDate(agreement.endDate)} />
                {agreement.previousAgreementId && (
                  <DetailField
                    label="Previous agreement"
                    value={
                      <DocNumber
                        value={agreement.previousAgreementId}
                        to={`/agreements/${agreement.previousAgreementId}`}
                        wrap
                      />
                    }
                  />
                )}
                {agreement.nextAgreementId && (
                  <DetailField
                    label="Next agreement"
                    value={
                      <DocNumber
                        value={agreement.nextAgreementId}
                        to={`/agreements/${agreement.nextAgreementId}`}
                        wrap
                      />
                    }
                  />
                )}
              </DetailSection>

              <DetailSection title="Terms">
                <DetailField
                  label="Billing cycle"
                  value={optionLabel(BILLING_CYCLE_OPTIONS, agreement.terms.billingCycle)}
                />
                <DetailField
                  label="Payment due"
                  value={
                    <>
                      <span className="mono">{agreement.terms.paymentDueDays}</span> days
                    </>
                  }
                />
                {chargeField('Delivery cartage', 'deliveryCartage')}
                {chargeField('Return cartage', 'returnCartage')}
                {chargeField('Loading charge', 'loadingCharge')}
                {chargeField('Unloading charge', 'unloadingCharge')}
              </DetailSection>

              {deposit && (
                <DetailSection
                  title="Security deposit"
                  actions={<TextLink to={`/parties/${agreement.partyId}`}>Party deposits</TextLink>}
                >
                  <DetailField label="Required" value={formatMoney(deposit.required)} mono />
                  <DetailField label="Received" value={formatMoney(deposit.received)} mono />
                  <DetailField label="Refunded" value={formatMoney(deposit.refunded)} mono />
                  <DetailField label="Held" value={formatMoney(deposit.held)} mono />
                  <DetailField label="Pending" value={formatMoney(deposit.pending)} mono />
                </DetailSection>
              )}

              <Card title="Items and rates" count={rateCount} padded={false}>
                {rates && rates.length > 0 ? (
                  <DataTable
                    aria-label="Items and rates"
                    columns={rateColumns}
                    rows={rates}
                    rowKey={r => r.itemId}
                    empty={emptyRates}
                    mobile={{
                      title: r => r.itemName,
                      subtitle: r => r.itemCode,
                      meta: r => rateMeta(r.ratePerDay, r.openingBalance),
                    }}
                  />
                ) : (
                  <DataTable
                    aria-label="Items and rates"
                    columns={baseRateColumns}
                    rows={agreement.rates ?? []}
                    rowKey={r => r.itemId}
                    empty={emptyRates}
                    mobile={{
                      title: r => r.itemId,
                      meta: r => rateMeta(r.ratePerDay, r.openingBalance ?? 0),
                    }}
                  />
                )}
              </Card>
              {recordInfo}
            </>
          )}

          {activeTab === 'site-items' && (
            <Card title="Items at site" count={itemsAtSite?.length} padded={false}>
              <NegativeStockNotice
                quantities={(itemsAtSite ?? []).map(i => i.quantity)}
                className={styles.stockNotice}
              />
              <DataTable
                aria-label="Items at site"
                loading={siteItemsLoading && 'Loading items at site…'}
                columns={siteItemColumns}
                rows={itemsAtSite ?? []}
                rowKey={i => i.itemId}
                empty={<EmptyState title="No items at this site" />}
                mobile={{
                  title: i => i.itemName,
                  meta: i => [
                    <span key="qty">
                      Qty <span className="mono">{i.quantity}</span>
                    </span>,
                  ],
                }}
              />
            </Card>
          )}

          {activeTab === 'challans' && (
            <Card title="Challans" count={challans?.length} padded={false}>
              <DataTable
                aria-label="Challans"
                loading={(challansLoading || agreementsLoading) && 'Loading challans…'}
                columns={challanColumns}
                rows={challans ?? []}
                rowKey={c => c._id}
                rowLink={c => `/challans/${c._id}`}
                empty={<EmptyState title="No challans yet" />}
                mobile={{
                  title: challanLink,
                  badge: c => <StatusChip status={c.status} />,
                  subtitle: c => (c.type === 'delivery' ? 'Delivery' : 'Return'),
                  meta: c => [
                    formatDate(c.date),
                    <span key="items">
                      <span className="mono">{c.items.length}</span> items
                    </span>,
                  ],
                }}
              />
            </Card>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="agreement" documentId={agreementId!} />
          )}
        </>
      )}
      {agreement && (
        <Modal
          isOpen={isChangeRatesOpen}
          onClose={() => setChangeRatesOpen(false)}
          title="Change rates"
          size="form"
        >
          <ChangeRatesForm
            agreementId={agreement.agreementId}
            startDate={agreement.startDate}
            inventory={inventory}
            rates={
              rates ??
              agreement.rates.map(r => ({
                itemId: r.itemId,
                itemCode: '',
                itemName: r.itemId,
                itemCategory: '',
                ratePerDay: r.ratePerDay,
                openingBalance: r.openingBalance ?? 0,
                damageRate: r.damageRate,
                shortRate: r.shortRate,
              }))
            }
            onSubmit={handleChangeRates}
            onCancel={() => setChangeRatesOpen(false)}
            isLoading={isChangingRates}
            error={changeRatesError}
            siteLock={siteLock}
          />
        </Modal>
      )}
      {agreement && (
        <FormDialog
          isOpen={editing}
          onClose={() => setEditing(false)}
          title="Edit agreement"
          formId="agreement-edit-form"
          submitLabel="Save agreement"
          isSaving={isSaving || editSaving}
          isDirty={editDirty}
          error={editError}
        >
          <AgreementEditForm
            formId="agreement-edit-form"
            agreement={agreement}
            rates={(rates?.length
              ? rates
              : agreement.rates.map(r => ({ ...r, itemName: r.itemId }))
            ).map(r => ({
              itemId: r.itemId,
              itemName: r.itemName,
              ratePerDay: r.ratePerDay,
              openingBalance: r.openingBalance ?? 0,
              damageRate: r.damageRate,
              shortRate: r.shortRate,
            }))}
            onSubmit={handleEdit}
            onDirtyChange={setEditDirty}
            isSaving={isSaving || editSaving}
            locks={{ start: startLocked, end: endLocked, opening: openingLocked }}
          />
        </FormDialog>
      )}
      {changeDialog}
      {confirmDialog}
      {agreement && closingSite && (
        <CloseSiteDialog
          isOpen
          onClose={() => setClosingSite(false)}
          agreementId={agreement.agreementId}
          partyName={agreement.partyName}
          siteCode={agreement.siteCode}
        />
      )}
    </DetailPageShell>
  );
}
