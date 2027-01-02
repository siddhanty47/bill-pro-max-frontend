/**
 * Party page "Deposits": security deposits and advances held per site (agreed, received,
 * refunded, adjusted, held, short; one row per site and kind) and the entry history, with refund /
 * adjust-against-dues per row and edit / delete per entry. Advances are recorded from the payment
 * form's Advance choice. "Record deposit" opens from the page's More menu (`recordOpen`).
 * Hidden for a party with no deposit and no agreed amount. Deposits never count in dues;
 * only an adjustment does, as a payment. Backend: docs/features/security-deposits.md.
 */
import { useAccess } from '../../access/AccessContext';
import { useState } from 'react';
import {
  Card,
  DataTable,
  FormDialog,
  RowActions,
  StatusChip,
  useToast,
  type Column,
} from '../../components/ui';
import ChangeHistoryTable from '../../components/ChangeHistoryTable';
import { useConfirm } from '../../components/bulk/useConfirm';
import { DepositForm, type DepositFormValues } from '../../components/forms/DepositForm';
import {
  useAdjustDepositMutation,
  useDeleteDepositMutation,
  useGetPartyDepositsQuery,
  useRecordDepositMutation,
  useUpdateDepositMutation,
} from '../../api/depositApi';
import { getErrorMessage } from '../../api/baseApi';
import { formatDate, formatMoney } from '../../utils/format';
import { DEFAULT_SITE_LABEL } from '../../utils/sites';
import type { Deposit, DepositKind, DepositPurpose, DepositSiteSummary, Party } from '../../types';
import styles from './PartyDepositsSection.module.css';

interface Props {
  businessId: string;
  party: Party;
  /** What the party owes per site, keyed by site code ('' = default site) */
  duesBySite: Record<string, number>;
  /** The page's More → "Record deposit" */
  recordOpen: boolean;
  onRecordOpenChange: (open: boolean) => void;
}

type Dialog =
  | { mode: 'refunded' | 'adjusted'; siteCode: string | null; purpose: DepositPurpose }
  | { mode: 'edit'; entry: Deposit };

const FORM_ID = 'party-deposit-form';
const KIND_LABEL: Record<DepositKind, string> = {
  received: 'Received',
  refunded: 'Refunded',
  adjusted: 'Adjusted',
};

const PURPOSE_LABEL: Record<DepositPurpose, string> = {
  security: 'Security deposit',
  advance: 'Advance',
};
const purposeOf = (x: { purpose?: DepositPurpose }): DepositPurpose => x.purpose ?? 'security';
/** "Received", or "Received, advance" for an advance entry */
const entryLabel = (e: Deposit): string =>
  purposeOf(e) === 'advance' ? `${KIND_LABEL[e.kind]}, advance` : KIND_LABEL[e.kind];

const siteLabel = (code: string | null): string => code ?? 'Default';
const key = (code: string | null): string => code ?? '';
const money = (n: number) => (n ? formatMoney(n) : '—');

export function PartyDepositsSection({
  businessId,
  party,
  duesBySite,
  recordOpen,
  onRecordOpenChange,
}: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const args = { businessId, partyId: party._id };
  const { data } = useGetPartyDepositsQuery(args, { skip: !businessId });
  const [record, { isLoading: recording }] = useRecordDepositMutation();
  const [adjust, { isLoading: adjusting }] = useAdjustDepositMutation();
  const [update, { isLoading: updating }] = useUpdateDepositMutation();
  const [remove] = useDeleteDepositMutation();

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string>();

  const sites = data?.summary.sites ?? [];
  const entries = data?.entries ?? [];
  const heldOn = (code: string | null, purpose: DepositPurpose): number =>
    sites.find(s => key(s.siteCode) === key(code) && purposeOf(s) === purpose)?.held ?? 0;
  const siteOptions = [
    { code: '', label: DEFAULT_SITE_LABEL },
    ...party.sites.map(s => ({ code: s.code, label: s.code })),
  ];

  const mode = recordOpen ? 'received' : dialog?.mode;
  const close = () => {
    setError(undefined);
    setDirty(false);
    if (recordOpen) onRecordOpenChange(false);
    setDialog(null);
  };
  const open = (next: Dialog) => {
    setError(undefined);
    setDirty(false);
    setDialog(next);
  };

  const purpose: DepositPurpose =
    dialog?.mode === 'edit' ? purposeOf(dialog.entry) : (dialog?.purpose ?? 'security');
  const word = purpose === 'advance' ? 'Advance' : 'Deposit';

  const submit = async (values: DepositFormValues) => {
    setError(undefined);
    const siteCode = values.siteCode || null;
    try {
      if (mode === 'received' || mode === 'refunded') {
        await record({
          ...args,
          data: {
            kind: mode,
            ...(purpose === 'advance' && { purpose }),
            siteCode,
            amount: values.amount,
            date: values.date,
            method: values.method ?? 'cash',
            reference: values.reference,
            notes: values.notes,
            ...(values.accountId && { accountId: values.accountId }),
          },
        }).unwrap();
        toast.show(mode === 'received' ? 'Deposit recorded' : `${word} refunded`);
      } else if (mode === 'adjusted') {
        await adjust({
          ...args,
          data: {
            ...(purpose === 'advance' && { purpose }),
            siteCode,
            amount: values.amount,
            date: values.date,
            notes: values.notes,
          },
        }).unwrap();
        toast.show(`${word} adjusted against dues`);
      } else if (dialog?.mode === 'edit') {
        await update({
          ...args,
          depositId: dialog.entry._id,
          data: {
            amount: values.amount,
            date: values.date,
            notes: values.notes ?? '',
            ...(dialog.entry.kind !== 'adjusted' && {
              method: values.method,
              reference: values.reference ?? '',
            }),
            ...(dialog.entry.kind !== 'adjusted' &&
              values.accountId &&
              values.accountId !== dialog.entry.accountId && { accountId: values.accountId }),
          },
        }).unwrap();
        toast.show('Deposit entry saved');
      }
      close();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const canChange = useAccess().can('update', 'payment');
  const askDelete = (entry: Deposit) =>
    confirm.ask({
      title: 'Delete deposit entry?',
      body:
        entry.kind === 'adjusted'
          ? 'The payment made from this adjustment is deleted too.'
          : undefined,
      confirmLabel: 'Delete entry',
      danger: true,
      onConfirm: async () => {
        try {
          await remove({ ...args, depositId: entry._id }).unwrap();
          toast.show('Deposit entry deleted');
        } catch (err) {
          toast.show(getErrorMessage(err));
        }
      },
    });

  const hasDeposits = sites.length > 0 || entries.length > 0;
  /** A closed site still holding money owes it back to the client */
  const owed = (s: DepositSiteSummary) => !!s.closed && s.held > 0;

  const siteColumns: Column<DepositSiteSummary>[] = [
    {
      key: 'siteCode',
      header: 'Site',
      mono: true,
      nowrap: true,
      render: s => siteLabel(s.siteCode),
    },
    {
      key: 'purpose',
      header: 'Held as',
      nowrap: true,
      render: s => PURPOSE_LABEL[purposeOf(s)],
    },
    {
      key: 'agreed',
      header: 'Required',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: s => money(s.agreed),
    },
    {
      key: 'received',
      header: 'Received',
      mono: true,
      align: 'right',
      render: s => money(s.received),
    },
    {
      key: 'refunded',
      header: 'Refunded',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: s => money(s.refunded),
    },
    {
      key: 'adjusted',
      header: 'Adjusted',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      render: s => money(s.adjusted),
    },
    {
      key: 'held',
      header: 'Held',
      mono: true,
      align: 'right',
      render: s =>
        owed(s) ? (
          <span className={styles.owed}>
            {formatMoney(s.held)}{' '}
            <StatusChip status="owed" tone="warning">
              Owed to client
            </StatusChip>
          </span>
        ) : (
          formatMoney(s.held)
        ),
    },
    {
      key: 'short',
      header: 'Pending',
      mono: true,
      align: 'right',
      hideOnMobile: true,
      tone: s => (s.short > 0 ? 'warning' : undefined),
      render: s => money(s.short),
    },
    ...(canChange
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right',
            nowrap: true,
            render: s => siteActions(s),
          } satisfies Column<DepositSiteSummary>,
        ]
      : []),
  ];

  function siteActions(s: DepositSiteSummary) {
    if (s.held <= 0) return null;
    return (
      <RowActions
        items={[
          {
            label: 'Refund',
            onClick: () => open({ mode: 'refunded', siteCode: s.siteCode, purpose: purposeOf(s) }),
          },
          {
            label: 'Adjust against dues',
            onClick: () => open({ mode: 'adjusted', siteCode: s.siteCode, purpose: purposeOf(s) }),
          },
        ]}
      />
    );
  }

  const entryActions = (e: Deposit) => (
    <RowActions
      items={[
        { label: 'Edit', icon: 'edit', onClick: () => open({ mode: 'edit', entry: e }) },
        { label: 'Delete', tone: 'danger', onClick: () => askDelete(e) },
      ]}
    />
  );

  const entryColumns: Column<Deposit>[] = [
    { key: 'date', header: 'Date', nowrap: true, render: e => formatDate(e.date) },
    { key: 'kind', header: 'Entry', render: entryLabel },
    {
      key: 'siteCode',
      header: 'Site',
      mono: true,
      nowrap: true,
      render: e => siteLabel(e.siteCode),
    },
    {
      key: 'amount',
      header: 'Amount',
      mono: true,
      align: 'right',
      render: e => formatMoney(e.amount),
    },
    {
      key: 'method',
      header: 'Method',
      hideOnMobile: true,
      render: e => (e.kind === 'adjusted' ? 'Against dues' : (e.method ?? '').replace('_', ' ')),
    },
    {
      key: 'reference',
      header: 'Reference',
      mono: true,
      hideOnMobile: true,
      render: e => e.reference ?? '',
    },
    ...(canChange
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right',
            nowrap: true,
            render: entryActions,
          } satisfies Column<Deposit>,
        ]
      : []),
  ];

  function renderDialog() {
    if (!mode) return null;
    const editing = dialog?.mode === 'edit' ? dialog.entry : undefined;
    const siteCode = editing
      ? editing.siteCode
      : dialog && dialog.mode !== 'edit'
        ? dialog.siteCode
        : undefined;
    const titles: Record<string, string> = {
      received: `Record deposit from ${party.name}`,
      refunded: purpose === 'advance' ? 'Refund advance' : 'Refund deposit',
      adjusted:
        purpose === 'advance' ? 'Adjust advance against dues' : 'Adjust deposit against dues',
      edit: 'Edit deposit entry',
    };
    const labels: Record<string, string> = {
      received: 'Record deposit',
      refunded: 'Refund',
      adjusted: 'Adjust',
      edit: 'Save entry',
    };
    return (
      <FormDialog
        isOpen
        onClose={close}
        title={titles[mode]}
        formId={FORM_ID}
        submitLabel={labels[mode]}
        isSaving={recording || adjusting || updating}
        isDirty={dirty}
        error={error}
      >
        <DepositForm
          key={editing?._id ?? mode}
          formId={FORM_ID}
          mode={mode}
          kind={editing?.kind}
          sites={siteOptions}
          held={siteCode !== undefined ? heldOn(siteCode, purpose) : undefined}
          dues={siteCode !== undefined ? (duesBySite[key(siteCode)] ?? 0) : undefined}
          initialSite={siteCode !== undefined && !editing ? key(siteCode) : undefined}
          initial={
            editing
              ? {
                  siteCode: key(editing.siteCode),
                  amount: editing.amount,
                  date: editing.date.slice(0, 10),
                  method: editing.method,
                  reference: editing.reference,
                  notes: editing.notes,
                  accountId: editing.accountId ?? undefined,
                }
              : undefined
          }
          onSubmit={submit}
          onDirtyChange={setDirty}
        />
        {editing && (
          <div className={styles.history}>
            <ChangeHistoryTable documentType="deposit" documentId={editing._id} />
          </div>
        )}
      </FormDialog>
    );
  }

  // One stable tree: the dialog keeps its place while the list loads, so it never remounts
  return (
    <>
      {data && hasDeposits && (
        <>
          <Card
            title="Deposits"
            subtitle={`Total held ${formatMoney(data.summary.totalHeld)}${
              data.summary.advanceHeld ? ` · Advances ${formatMoney(data.summary.advanceHeld)}` : ''
            }`}
            padded={false}
          >
            <DataTable
              aria-label="Deposits"
              columns={siteColumns}
              rows={sites}
              rowKey={s => `${key(s.siteCode)}|${purposeOf(s)}`}
              mobile={{
                title: s => <span className="mono">{siteLabel(s.siteCode)}</span>,
                badge: s =>
                  owed(s) ? (
                    <StatusChip status="owed" tone="warning">
                      Owed to client
                    </StatusChip>
                  ) : undefined,
                subtitle: s => (
                  <>
                    {PURPOSE_LABEL[purposeOf(s)]} held{' '}
                    <span className="mono">{formatMoney(s.held)}</span>
                  </>
                ),
                meta: s => [
                  s.agreed ? `Agreed ${formatMoney(s.agreed)}` : undefined,
                  s.short ? `Short ${formatMoney(s.short)}` : undefined,
                ],
                actions: canChange ? siteActions : undefined,
                actionsPlacement: 'trailing',
              }}
            />
          </Card>
          {entries.length > 0 && (
            <Card title="Deposit history" count={entries.length} padded={false}>
              <DataTable
                aria-label="Deposit history"
                columns={entryColumns}
                rows={entries}
                rowKey={e => e._id}
                mobile={{
                  title: entryLabel,
                  subtitle: e => <span className="mono">{formatMoney(e.amount)}</span>,
                  meta: e => [formatDate(e.date), siteLabel(e.siteCode), e.reference],
                  actions: canChange ? entryActions : undefined,
                  actionsPlacement: 'trailing',
                }}
              />
            </Card>
          )}
        </>
      )}
      {renderDialog()}
      {confirm.dialog}
    </>
  );
}
