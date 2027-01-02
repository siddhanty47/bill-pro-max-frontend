/**
 * @fileoverview Quotation detail page (docs/features/quotations-ui.md)
 * @description One quote on the detail-page model: summary (party/site, valid until, proposed
 * start, items, agreement once active), actions by state, Overview (party and site, dates,
 * charges and terms, items and rates, T&C, record info) and History. Open quotes: Mark active
 * (ConvertQuotationDialog), Edit (the edit page), Download PDF, Duplicate, Decline, Delete.
 * Expired: Extend validity (PATCH `validUntil` only), PDF, Duplicate, Decline, Delete.
 * Declined and converted (shown "Active"): PDF and Duplicate only.
 */
import { useAccess } from '../access/AccessContext';
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRecordParam } from '../components/recordCard';
import { useBack } from '../navigation/navHistory';
import {
  useGetQuotationQuery,
  useUpdateQuotationMutation,
  useDuplicateQuotationMutation,
  useDeclineQuotationMutation,
  useDeleteQuotationMutation,
  useLazyDownloadQuotationPdfQuery,
} from '../api/quotationApi';
import { useGetInventoryQuery } from '../api/inventoryApi';
import { getErrorMessage } from '../api/baseApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { useConfirm } from '../components/bulk';
import {
  DateInput,
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  Field,
  FormDialog,
  NotAdded,
  Notice,
  TextLink,
  Textarea,
  useToast,
  type ActionItem,
  type Column,
  type SummaryItem,
} from '../components/ui';
import { quotationChip, quotationFileName } from '../utils/quotationLabels';
import { ConvertQuotationDialog } from './quotation/ConvertQuotationDialog';
import { formatDate, formatMoney } from '../utils/format';
import { todayIso } from '../reports/params';
import { addDaysIso, QUOTE_VALID_DAYS } from '../utils/quotationTerms';
import type { AgreementTerms, Inventory, QuotationRate } from '../types';
import styles from './QuotationDetailPage.module.css';
import { useAssistantPageContext } from '../components/assistant/pageContext';

const BILLING_CYCLE_LABEL: Record<AgreementTerms['billingCycle'], string> = {
  monthly: 'Monthly',
  weekly: 'Weekly',
  yearly: 'Yearly',
};

const LIST_PATH = '/agreements?tab=quotations';
const EXTEND_FORM = 'quotation-extend-form';
const DECLINE_FORM = 'quotation-decline-form';
const DECLINE_REASON_MAX = 500;

type RateRow = QuotationRate & { item?: Inventory };

/**
 * Route: /quotations/:id
 */
export function QuotationDetailPage() {
  const id = useRecordParam('id') ?? '';
  const { currentBusinessId } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const ids = { businessId, id };
  const navigate = useNavigate();
  // After a delete: back to where the user came from (the list, a party…), else the list
  const { back: leaveDeleted } = useBack(LIST_PATH);
  const toast = useToast();
  const { ask, dialog: confirmDialog } = useConfirm();

  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetQuotationQuery(ids, { skip: !currentBusinessId || !id });
  const quote = useListedRecord(loaded, id, ['getQuotations']);
  const { data: inventory } = useGetInventoryQuery(businessId, { skip: !currentBusinessId });

  const [updateQuotation] = useUpdateQuotationMutation();
  const [duplicateQuotation] = useDuplicateQuotationMutation();
  const [declineQuotation] = useDeclineQuotationMutation();
  const [deleteQuotation] = useDeleteQuotationMutation();
  const [downloadPdf] = useLazyDownloadQuotationPdfQuery();

  const [activeTab, setActiveTab] = useState('overview');
  useAssistantPageContext(
    quote
      ? {
          tab: activeTab,
          record: { type: 'quotation', id: quote._id, label: quote.quotationNumber },
        }
      : null
  );
  const [actionError, setActionError] = useState<string>();
  const [converting, setConverting] = useState(false);

  const [extending, setExtending] = useState(false);
  const [extendUntil, setExtendUntil] = useState('');
  const [extendFieldError, setExtendFieldError] = useState<string>();
  const [extendError, setExtendError] = useState<string>();
  const [extendSaving, setExtendSaving] = useState(false);

  const [declining, setDeclining] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [declineError, setDeclineError] = useState<string>();
  const [declineSaving, setDeclineSaving] = useState(false);

  const inventoryById = useMemo(
    () => new Map((inventory ?? []).map(i => [i._id, i] as const)),
    [inventory]
  );
  const rateRows: RateRow[] = useMemo(
    () => (quote?.rates ?? []).map(r => ({ ...r, item: inventoryById.get(r.itemId) })),
    [quote, inventoryById]
  );

  // ─── Actions ──────────────────────────────────────────────────────

  const handleDownload = async () => {
    if (!quote) return;
    setActionError(undefined);
    try {
      await downloadPdf({ ...ids, fileName: quotationFileName(quote.quotationNumber) }).unwrap();
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  };

  const handleDuplicate = async () => {
    setActionError(undefined);
    try {
      const copy = await duplicateQuotation(ids).unwrap();
      toast.show('Quotation duplicated');
      navigate(`/quotations/${copy._id}`);
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  };

  const openExtend = () => {
    const today = todayIso();
    setExtendUntil(addDaysIso(today, QUOTE_VALID_DAYS));
    setExtendFieldError(undefined);
    setExtendError(undefined);
    setExtending(true);
  };

  const handleExtend = async (e: FormEvent) => {
    e.preventDefault();
    if (extendSaving) return;
    if (!extendUntil) return setExtendFieldError('Pick a date');
    if (extendUntil < todayIso()) return setExtendFieldError('Pick today or a later date');
    setExtendFieldError(undefined);
    setExtendError(undefined);
    setExtendSaving(true);
    try {
      await updateQuotation({ ...ids, data: { validUntil: extendUntil } }).unwrap();
      setExtending(false);
      toast.show('Validity extended');
    } catch (err) {
      setExtendError(getErrorMessage(err));
    } finally {
      setExtendSaving(false);
    }
  };

  const openDecline = () => {
    setDeclineReason('');
    setDeclineError(undefined);
    setDeclining(true);
  };

  const handleDecline = async (e: FormEvent) => {
    e.preventDefault();
    if (declineSaving) return;
    setDeclineError(undefined);
    setDeclineSaving(true);
    try {
      await declineQuotation({ ...ids, reason: declineReason.trim() || undefined }).unwrap();
      setDeclining(false);
      toast.show('Quotation declined');
    } catch (err) {
      setDeclineError(getErrorMessage(err));
    } finally {
      setDeclineSaving(false);
    }
  };

  const confirmDelete = () =>
    ask({
      title: 'Delete quotation?',
      body: `${quote?.quotationNumber ?? 'This quotation'} will be removed.`,
      confirmLabel: 'Delete quotation',
      danger: true,
      onConfirm: async () => {
        setActionError(undefined);
        try {
          await deleteQuotation(ids).unwrap();
          toast.show('Quotation deleted');
          leaveDeleted();
        } catch (err) {
          setActionError(getErrorMessage(err));
        }
      },
    });

  const canChange = useAccess().can('update', 'party');
  const state = quote?.displayStatus;
  const isOpen = state === 'quotation';
  const canClose = state === 'quotation' || state === 'expired';

  const more: ActionItem[] = [
    {
      id: 'pdf',
      label: 'Download PDF',
      icon: 'download' as const,
      short: 'Download',
      onSelect: handleDownload,
    },
    ...(canChange
      ? [{ id: 'duplicate', label: 'Duplicate', icon: 'copy' as const, onSelect: handleDuplicate }]
      : []),
    ...(canChange && canClose
      ? [
          { id: 'decline', label: 'Decline', icon: 'ban' as const, onSelect: openDecline },
          {
            id: 'delete',
            label: 'Delete',
            icon: 'trash' as const,
            onSelect: confirmDelete,
            tone: 'danger' as const,
          },
        ]
      : []),
  ];

  const primary = !canChange
    ? undefined
    : isOpen
      ? { label: 'Mark active', onClick: () => setConverting(true) }
      : state === 'expired'
        ? { label: 'Extend validity', onClick: openExtend }
        : undefined;

  const locked =
    state === 'declined'
      ? "Declined quotations can't change"
      : state === 'converted'
        ? 'Now an agreement: change the agreement instead'
        : undefined;

  // ─── Sections ─────────────────────────────────────────────────────

  const agreementLink = (agreementId: string) => (
    <DocNumber value={agreementId} to={`/agreements/${agreementId}`} wrap />
  );

  const summary: SummaryItem[] | undefined = quote
    ? [
        {
          label: 'Party / site',
          value: (
            <>
              <TextLink to={`/parties/${quote.partyId}`}>{quote.partyName}</TextLink>{' '}
              <span className="mono">{quote.siteCode}</span>
            </>
          ),
        },
        { label: 'Valid until', value: formatDate(quote.validUntil) },
        { label: 'Proposed start', value: formatDate(quote.startDate) },
        { label: 'Items', value: `${quote.rates.length}`, mono: true },
        ...(quote.agreementId
          ? [{ label: 'Agreement', value: agreementLink(quote.agreementId) }]
          : []),
      ]
    : undefined;

  const money = (amount?: number) => (amount ? formatMoney(amount) : undefined);
  const lossCell = (value?: number) =>
    value === undefined ? <NotAdded /> : <span className="mono">{formatMoney(value)}</span>;

  const rateColumns: Column<RateRow>[] = [
    {
      key: 'code',
      header: 'Code',
      mono: true,
      nowrap: true,
      hideOnMobile: true,
      render: r => r.item?.code ?? <NotAdded />,
    },
    { key: 'name', header: 'Item', render: r => r.item?.name ?? r.itemId },
    {
      key: 'ratePerDay',
      header: 'Rate per day',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => formatMoney(r.ratePerDay),
    },
    {
      key: 'damageRate',
      header: 'Damage rate',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => lossCell(r.damageRate),
    },
    {
      key: 'shortRate',
      header: 'Short rate',
      mono: true,
      align: 'right',
      nowrap: true,
      render: r => lossCell(r.shortRate),
    },
  ];

  const termLines = (quote?.termsText ?? '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const title = quote
    ? `${quote.quotationNumber}${quote.revision > 1 ? ` · Rev ${quote.revision}` : ''}`
    : 'Quotation';
  const chip = state ? quotationChip(state) : undefined;

  return (
    <DetailPageShell
      recordNoun="quotation"
      title={title}
      status={chip?.status}
      statusTone={chip?.tone}
      backTo={LIST_PATH}
      backLabel="Quotations"
      isLoading={isLoading && !quote}
      loadingLabel="Loading quotation…"
      error={error}
      onRetry={refetch}
      locked={locked}
      summary={summary}
      tabs={[
        { id: 'overview', label: 'Overview' },
        { id: 'history', label: 'History' },
      ]}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="quotation"
      actions={
        quote
          ? {
              primary,
              edit:
                canChange && isOpen
                  ? { onClick: () => navigate(`/quotations/${id}/edit`) }
                  : undefined,
              more,
            }
          : undefined
      }
    >
      {quote && (
        <>
          {actionError && <Notice tone="danger">{actionError}</Notice>}
          {activeTab === 'overview' && (
            <>
              <DetailSection title="Party and site">
                <DetailField
                  label="Party"
                  value={<TextLink to={`/parties/${quote.partyId}`}>{quote.partyName}</TextLink>}
                />
                <DetailField label="Site code" value={quote.siteCode} mono />
                <DetailField label="Site address" value={quote.siteAddress} />
              </DetailSection>

              <DetailSection title="Dates">
                <DetailField label="Quote date" value={formatDate(quote.quoteDate)} />
                <DetailField label="Valid until" value={formatDate(quote.validUntil)} />
                <DetailField label="Proposed start" value={formatDate(quote.startDate)} />
                {quote.declinedAt && (
                  <DetailField label="Declined on" value={formatDate(quote.declinedAt)} />
                )}
                {state === 'declined' && (
                  <DetailField label="Decline reason" value={quote.declineReason} />
                )}
                {quote.convertedAt && (
                  <DetailField label="Marked active on" value={formatDate(quote.convertedAt)} />
                )}
                {quote.agreementId && (
                  <DetailField label="Agreement" value={agreementLink(quote.agreementId)} />
                )}
                {quote.replacedAgreementId && (
                  <DetailField
                    label="Replaced agreement"
                    value={agreementLink(quote.replacedAgreementId)}
                  />
                )}
              </DetailSection>

              <DetailSection title="Charges and terms">
                <DetailField
                  label="Billing cycle"
                  value={BILLING_CYCLE_LABEL[quote.terms.billingCycle]}
                />
                <DetailField
                  label="Payment due"
                  value={
                    <>
                      <span className="mono">{quote.terms.paymentDueDays}</span> days
                    </>
                  }
                />
                <DetailField
                  label="Security deposit"
                  value={money(quote.terms.securityDeposit)}
                  mono
                />
                <DetailField
                  label="Delivery cartage"
                  value={money(quote.terms.deliveryCartage)}
                  mono
                />
                <DetailField label="Return cartage" value={money(quote.terms.returnCartage)} mono />
                <DetailField label="Loading charge" value={money(quote.terms.loadingCharge)} mono />
                <DetailField
                  label="Unloading charge"
                  value={money(quote.terms.unloadingCharge)}
                  mono
                />
              </DetailSection>

              <Card title="Items and rates" count={rateRows.length} padded={false}>
                <DataTable
                  aria-label="Items and rates"
                  columns={rateColumns}
                  rows={rateRows}
                  rowKey={r => r.itemId}
                  empty={<EmptyState title="No items quoted" />}
                  mobile={{
                    title: r => r.item?.name ?? r.itemId,
                    subtitle: r => r.item?.code,
                    meta: r => [
                      <span key="rate">
                        Rate <span className="mono">{formatMoney(r.ratePerDay)}</span>
                      </span>,
                      r.damageRate !== undefined && (
                        <span key="damage">
                          Damage <span className="mono">{formatMoney(r.damageRate)}</span>
                        </span>
                      ),
                      r.shortRate !== undefined && (
                        <span key="short">
                          Short <span className="mono">{formatMoney(r.shortRate)}</span>
                        </span>
                      ),
                    ],
                  }}
                />
              </Card>

              <DetailSection title="Terms and conditions">
                <DetailField
                  label=""
                  value={
                    termLines.length ? (
                      <ol className={styles.terms}>
                        {termLines.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ol>
                    ) : undefined
                  }
                />
              </DetailSection>

              <DetailSection title="Record info">
                <DetailField label="Quotation number" value={quote.quotationNumber} mono />
                <DetailField label="Revision" value={`${quote.revision}`} mono />
                <DetailField label="Internal notes" value={quote.notes} />
                <DetailField label="Created" value={formatDate(quote.createdAt)} />
              </DetailSection>
            </>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="quotation" documentId={id} />
          )}
        </>
      )}

      {quote && isOpen && (
        <ConvertQuotationDialog
          businessId={businessId}
          quotation={quote}
          isOpen={converting}
          onClose={() => setConverting(false)}
        />
      )}

      <FormDialog
        isOpen={extending}
        onClose={() => setExtending(false)}
        title="Extend validity"
        formId={EXTEND_FORM}
        submitLabel="Extend validity"
        isSaving={extendSaving}
        error={extendError}
      >
        <form id={EXTEND_FORM} onSubmit={handleExtend} noValidate>
          <Field label="Valid until" required error={extendFieldError}>
            <DateInput
              value={extendUntil}
              onChange={setExtendUntil}
              min={todayIso()}
              disabled={extendSaving}
              clearable
            />
          </Field>
        </form>
      </FormDialog>

      <FormDialog
        isOpen={declining}
        onClose={() => setDeclining(false)}
        title="Decline quotation"
        formId={DECLINE_FORM}
        submitLabel="Decline quotation"
        isSaving={declineSaving}
        isDirty={declineReason.trim() !== ''}
        error={declineError}
      >
        <form id={DECLINE_FORM} onSubmit={handleDecline} noValidate>
          <Field label="Reason">
            <Textarea
              rows={3}
              maxLength={DECLINE_REASON_MAX}
              value={declineReason}
              onChange={e => setDeclineReason(e.target.value)}
              disabled={declineSaving}
            />
          </Field>
        </form>
      </FormDialog>

      {confirmDialog}
    </DetailPageShell>
  );
}
