/**
 * @fileoverview Credit/debit note detail page
 * @description One note: reason, lines, tax summary, causes (auto notes), linked bill and party,
 * history, on the detail-page model (docs/features/detail-pages-ui.md). Drafts: primary Issue
 * (confirm; gets its number and freezes), Edit opens BillNoteForm in a FormDialog (manual: lines
 * + reason; auto: reason only), Download and Cancel under More. Issued: primary Send email,
 * Download under More, Locked. Amounts on a credit note read negative.
 */
import { useAccess } from '../access/AccessContext';
import { useState, type ReactNode } from 'react';
import { useRecordParam } from '../components/recordCard';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useListedRecord } from '../hooks/useListedRecord';
import {
  useCancelBillNoteMutation,
  useGetBillNoteQuery,
  useIssueBillNoteMutation,
  useLazyDownloadBillNotePdfQuery,
  useSendBillNoteMutation,
  useUpdateBillNoteMutation,
} from '../api/billNoteApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useGetBillQuery } from '../api/billApi';
import { getErrorMessage } from '../api/baseApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import {
  Button,
  Card,
  DataTable,
  DocNumber,
  EmptyState,
  FormDialog,
  Modal,
  NotAdded,
  Notice,
  Table,
  TBody,
  Td,
  TextLink,
  Tr,
  useToast,
  type ActionItem,
  type Column,
  type SummaryItem,
} from '../components/ui';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { BillNoteForm, type BillNoteFormValues } from '../components/forms/BillNoteForm';
import { getApiError, hasApiErrorCode } from '../utils/apiError';
import { noteSign, signedMoney } from '../utils/billMoney';
import {
  NOTE_LINE_KIND_LABEL,
  NOTE_SOURCE_LABEL,
  NOTE_TYPE_LABEL,
  noteFileName,
} from '../utils/billNoteLabels';
import { formatDate } from '../utils/format';
import { creditClosedMessage } from '../utils/financialYear';
import type { BillChangeCause, BillNoteLine } from '../types';
import styles from './BillNoteDetailPage.module.css';
import { useAssistantPageContext } from '../components/assistant/pageContext';

const CAUSE_KIND_LABEL: Record<BillChangeCause['kind'], string> = {
  challan: 'Challan',
  agreement: 'Agreement',
  system: 'System',
};

const OUT_OF_DATE = 'The amount changed since you opened this note. Review it again.';

type LineRow = BillNoteLine & { idx: number };
type CauseRow = BillChangeCause & { idx: number };
type Banner = { tone: 'success' | 'warning' | 'danger'; text: string };

/** The server's message for a failed note action (typed errors carry a readable message). */
const messageOf = (err: unknown) => getApiError(err).message ?? getErrorMessage(err);

function causeLink(c: BillChangeCause): ReactNode {
  if (c.kind === 'challan') return <TextLink to={`/challans/${c.id}`}>{c.label}</TextLink>;
  if (c.kind === 'agreement') return <TextLink to={`/agreements/${c.id}`}>{c.label}</TextLink>;
  return c.label;
}

/**
 * Route: /bill-notes/:noteId
 */
export function BillNoteDetailPage() {
  const noteId = useRecordParam('noteId');
  const { currentBusinessId, currentBusiness } = useCurrentBusiness();
  const ids = { businessId: currentBusinessId!, noteId: noteId! };

  const {
    data: loaded,
    isLoading,
    error,
    refetch,
  } = useGetBillNoteQuery(ids, { skip: !currentBusinessId || !noteId });
  const note = useListedRecord(loaded, noteId, ['getAllBillNotes']);
  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  // GST: a draft credit note can't be issued past the deadline of its bill's FY (as on the bill)
  const creditDraft = note?.type === 'credit' && note.status === 'draft';
  const { data: bill } = useGetBillQuery(
    { businessId: currentBusinessId!, billId: note?.billId ?? '' },
    { skip: !currentBusinessId || !creditDraft }
  );
  const creditClosedLine =
    creditDraft && bill
      ? creditClosedMessage(
          bill.billingPeriod.end,
          currentBusiness?.settings?.creditNoteDeadline,
          new Date()
        )
      : null;

  const [updateNote, { isLoading: isSaving }] = useUpdateBillNoteMutation();
  const [issueNote, { isLoading: isIssuing }] = useIssueBillNoteMutation();
  const [cancelNote, { isLoading: isCancelling }] = useCancelBillNoteMutation();
  const [sendNote, { isLoading: isSending }] = useSendBillNoteMutation();
  const [downloadPdf] = useLazyDownloadBillNotePdfQuery();

  const [activeTab, setActiveTab] = useState('overview');
  useAssistantPageContext(
    note
      ? {
          tab: activeTab,
          record: { type: 'billNote', id: note._id, label: note.noteNumber ?? 'Draft note' },
        }
      : null
  );
  const [editDirty, setEditDirty] = useState(false);
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<'issue' | 'cancel' | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);

  const sign = note ? noteSign(note.type) : 1;
  const signed = (n: number) => signedMoney(sign * n);
  const partyName = parties?.find(p => p._id === note?.partyId)?.name ?? '';
  const typeLabel = note ? NOTE_TYPE_LABEL[note.type] : '';

  const handleIssue = async () => {
    setConfirming(null);
    setBanner(null);
    try {
      await issueNote(ids).unwrap();
    } catch (err) {
      if (hasApiErrorCode(err, 'NOTE_OUT_OF_DATE')) {
        setBanner({ tone: 'warning', text: OUT_OF_DATE });
        refetch();
      } else {
        setBanner({ tone: 'danger', text: messageOf(err) });
      }
    }
  };

  const handleCancel = async () => {
    setConfirming(null);
    setBanner(null);
    try {
      await cancelNote(ids).unwrap();
    } catch (err) {
      setBanner({ tone: 'danger', text: messageOf(err) });
    }
  };

  const handleSave = async (values: BillNoteFormValues) => {
    setEditError(null);
    try {
      await updateNote({ ...ids, data: values }).unwrap();
      setEditing(false);
      toast.show('Note saved');
    } catch (err) {
      setEditError(messageOf(err));
    }
  };

  const handleSend = async () => {
    setBanner(null);
    try {
      await sendNote(ids).unwrap();
      toast.show('Note sent');
    } catch (err) {
      setBanner({ tone: 'danger', text: messageOf(err) });
    }
  };

  const handleDownload = async () => {
    if (!note) return;
    setBanner(null);
    try {
      await downloadPdf({
        ...ids,
        fileName: noteFileName(note.noteNumber),
      }).unwrap();
    } catch (err) {
      setBanner({ tone: 'danger', text: messageOf(err) });
    }
  };

  // ─── Tables ───────────────────────────────────────────────────────

  const lineColumns: Column<LineRow>[] = [
    { key: 'kind', header: 'Kind', nowrap: true, render: l => NOTE_LINE_KIND_LABEL[l.kind] },
    { key: 'description', header: 'Description' },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      nowrap: true,
      render: l => signed(l.amount),
    },
  ];
  const lineRows: LineRow[] = (note?.lines ?? []).map((l, idx) => ({ ...l, idx }));

  const causeColumns: Column<CauseRow>[] = [
    { key: 'label', header: 'Change', render: causeLink },
    {
      key: 'kind',
      header: 'Type',
      nowrap: true,
      hideOnMobile: true,
      render: c => CAUSE_KIND_LABEL[c.kind],
    },
    { key: 'reason', header: 'Reason', render: c => c.reason || <NotAdded /> },
    { key: 'at', header: 'Date', nowrap: true, render: c => formatDate(c.at) },
  ];
  const causeRows: CauseRow[] = (note?.causes ?? []).map((c, idx) => ({ ...c, idx }));

  const summaryRow = (
    label: string,
    amount: number,
    strong = false,
    pct?: number,
    shown: string = signed(amount)
  ) => (
    <Tr key={label} variant={strong ? 'total' : undefined}>
      <Td>{label}</Td>
      <Td align="right" nowrap>
        <span className="mono">{shown}</span>
        {pct !== undefined && <span> ({pct}%)</span>}
      </Td>
    </Tr>
  );

  // ─── Shell ────────────────────────────────────────────────────────

  const recordInfo = note ? (
    <DetailSection title="Record info">
      <DetailField
        label="Number"
        value={note.noteNumber ? <DocNumber wrap value={note.noteNumber} /> : 'Draft'}
      />
      <DetailField label="Type" value={typeLabel} />
      <DetailField label="Source" value={NOTE_SOURCE_LABEL[note.source]} />
      <DetailField label="Note date" value={formatDate(note.noteDate ?? '')} />
      <DetailField
        label="Bill"
        value={<DocNumber wrap value={note.billNumber} to={`/bills/${note.billId}`} />}
      />
      <DetailField
        label="Party"
        value={
          partyName ? <TextLink to={`/parties/${note.partyId}`}>{partyName}</TextLink> : undefined
        }
      />
      <DetailField
        label="Agreement"
        value={<DocNumber wrap value={note.agreementId} to={`/agreements/${note.agreementId}`} />}
      />
      <DetailField label="Site" value={note.siteCode} mono />
      <DetailField label="Created by" value={note.createdBy?.name} />
      <DetailField label="Created" value={formatDate(note.createdAt ?? '')} />
    </DetailSection>
  ) : null;

  /** An issue or cancel is in flight: the draft must not be edited or cancelled meanwhile */
  const busy = isIssuing || isCancelling;

  const openEdit = () => {
    setEditError(null);
    setEditDirty(false);
    setEditing(true);
  };
  const downloadItem: ActionItem = {
    id: 'download',
    label: 'Download PDF',
    icon: 'download' as const,
    short: 'Download',
    onSelect: handleDownload,
  };
  const canChange = useAccess().can('update', 'bill');
  const draft = note?.status === 'draft';
  const actions = note
    ? !canChange
      ? { more: [downloadItem] }
      : draft
        ? {
            primary: {
              label: 'Issue',
              onClick: () => setConfirming('issue'),
              loading: isIssuing,
              disabled: creditClosedLine !== null || busy,
              disabledReason: creditClosedLine ?? undefined,
            },
            edit: busy ? undefined : { onClick: openEdit },
            more: [
              downloadItem,
              {
                id: 'cancel',
                label: 'Cancel note',
                icon: 'ban' as const,
                short: 'Cancel',
                tone: 'danger' as const,
                onSelect: () => setConfirming('cancel'),
                disabled: busy,
              },
            ],
          }
        : note.status === 'issued'
          ? {
              primary: { label: 'Send email', onClick: handleSend, loading: isSending },
              more: [downloadItem],
            }
          : { more: [downloadItem] }
    : undefined;

  const summary: SummaryItem[] | undefined = note
    ? [
        { label: 'Amount', value: signed(note.totalAmount), mono: true },
        {
          label: 'Bill',
          value: <DocNumber wrap value={note.billNumber} to={`/bills/${note.billId}`} />,
        },
        { label: 'Type', value: typeLabel, hint: NOTE_SOURCE_LABEL[note.source] },
        { label: 'Note date', value: formatDate(note.noteDate ?? '') },
      ]
    : undefined;

  const locked =
    note?.status === 'issued'
      ? "Issued notes can't change"
      : note?.status === 'cancelled'
        ? "Cancelled notes can't change"
        : undefined;

  const intra = note?.taxMode === 'intra';

  return (
    <DetailPageShell
      recordNoun="note"
      title={note ? (note.noteNumber ?? `${typeLabel} note`) : 'Note'}
      status={note?.status}
      backTo="/bill-notes"
      backLabel="Notes"
      isLoading={isLoading && !note}
      loadingLabel="Loading note…"
      error={error}
      onRetry={refetch}
      tabs={
        note
          ? [
              { id: 'overview', label: 'Overview' },
              { id: 'history', label: 'History' },
            ]
          : undefined
      }
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="note"
      summary={summary}
      actions={actions}
      locked={locked}
    >
      {note && (
        <>
          {banner && <Notice tone={banner.tone}>{banner.text}</Notice>}
          {creditClosedLine && <Notice tone="info">{creditClosedLine}</Notice>}

          {activeTab === 'overview' && (
            <>
              <DetailSection title="Reason">
                <DetailField label="" value={note.reason || undefined} />
              </DetailSection>

              <Card title="Lines" count={lineRows.length} padded={false}>
                <DataTable
                  aria-label="Lines"
                  columns={lineColumns}
                  rows={lineRows}
                  rowKey={l => `${l.kind}-${l.itemId ?? ''}-${l.idx}`}
                  empty={<EmptyState title="No lines" />}
                  mobile={{
                    title: l => l.description,
                    badge: l => <span className="mono">{signed(l.amount)}</span>,
                    meta: l => [NOTE_LINE_KIND_LABEL[l.kind]],
                  }}
                />
              </Card>

              <Card title="Summary" padded={false}>
                <Table aria-label="Summary" detail>
                  <TBody>
                    {summaryRow('Subtotal', note.subtotal)}
                    {note.discountAmount !== 0 &&
                      // A deduction from the note's subtotal
                      summaryRow(
                        'Discount',
                        note.discountAmount,
                        false,
                        undefined,
                        signedMoney(-Math.abs(note.discountAmount))
                      )}
                    {intra ? (
                      <>
                        {summaryRow('SGST', note.sgstAmount, false, note.sgstRate)}
                        {summaryRow('CGST', note.cgstAmount, false, note.cgstRate)}
                      </>
                    ) : (
                      summaryRow('IGST', note.igstAmount, false, note.igstRate)
                    )}
                    {summaryRow('Total', note.totalAmount, true)}
                  </TBody>
                </Table>
              </Card>

              {causeRows.length > 0 && (
                <Card title="Causes" count={causeRows.length} padded={false}>
                  <DataTable
                    aria-label="Causes"
                    columns={causeColumns}
                    rows={causeRows}
                    rowKey={c => `${c.kind}-${c.id}-${c.idx}`}
                    mobile={{
                      title: causeLink,
                      subtitle: c => c.reason,
                      meta: c => [CAUSE_KIND_LABEL[c.kind], formatDate(c.at)],
                    }}
                  />
                </Card>
              )}
              {recordInfo}
            </>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="BillNote" documentId={noteId!} />
          )}

          <FormDialog
            isOpen={editing}
            onClose={() => setEditing(false)}
            title="Edit note"
            formId="note-edit-form"
            submitLabel="Save note"
            isSaving={isSaving}
            isDirty={editDirty}
            error={editError ?? undefined}
          >
            <BillNoteForm
              formId="note-edit-form"
              onDirtyChange={setEditDirty}
              mode="edit"
              source={note.source}
              type={note.type}
              initial={{ reason: note.reason, lines: note.lines }}
              amountsFixed={note.fullValue === true}
              bill={note}
              onSubmit={handleSave}
              isLoading={isSaving}
            />
          </FormDialog>

          <Modal
            isOpen={confirming === 'issue'}
            onClose={() => setConfirming(null)}
            title="Issue note"
          >
            <p className={styles.text}>
              Issue this note? It gets the next number and can&apos;t be changed after.
            </p>
            <div className={styles.actions}>
              <Button onClick={() => setConfirming(null)}>Back</Button>
              <Button variant="primary" onClick={handleIssue}>
                Issue note
              </Button>
            </div>
          </Modal>

          <Modal
            isOpen={confirming === 'cancel'}
            onClose={() => setConfirming(null)}
            title="Cancel note"
          >
            <p className={styles.text}>
              {note.source === 'auto'
                ? "This dismisses the current draft. A new one is drafted on the next change to this bill's data."
                : "Cancel this note? A cancelled note can't be issued."}
            </p>
            <div className={styles.actions}>
              <Button onClick={() => setConfirming(null)}>Keep note</Button>
              <Button variant="danger" onClick={handleCancel} loading={isCancelling}>
                Cancel note
              </Button>
            </div>
          </Modal>
        </>
      )}
    </DetailPageShell>
  );
}
