/**
 * Parties management page. Selected rows (on the visible page) export to CSV or are deleted
 * one by one over the party delete endpoint; a server refusal is listed with its message.
 */
import { useAccess } from '../access/AccessContext';
import { useReportLinks } from '../reports/useReportLinks';
import { fyStartIso, todayIso } from '../reports/params';
import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useChangeGate } from '../hooks/useChangeGate';
import { useHotkey } from '../hooks/useHotkey';
import { useNewParam } from '../hooks/useNewParam';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
import {
  amountSorts,
  dateSorts,
  nameSorts,
  numberSorts,
  updatedSort,
  useListSort,
} from '../hooks/useListSort';
import { shortcutLabel } from '../hooks/usePlatform';
import {
  useGetOutstandingSummaryQuery,
  useGetPartiesQuery,
  useCreatePartyMutation,
  useDeletePartyMutation,
  useCreateAgreementMutation,
} from '../api/partyApi';
import { useGetInventoryQuery } from '../api/inventoryApi';
import {
  BulkActionBar,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  ListToolbar,
  Skeleton,
  FormDialog,
  RowActions,
  StatusChip,
  type Column,
  useToast,
} from '../components/ui';
import { ListPage } from '../components/ListPage';
import { PartiesFigures } from './party/PartiesFigures';
import { PartyForm } from '../components/forms/PartyForm';
import { AgreementForm } from '../components/forms/AgreementForm';
import { AddSiteModal } from '../components/AddSiteModal';
import { getErrorMessage } from '../api/baseApi';
import { formatMoney } from '../utils/format';
import { csvFileName, downloadCsv } from '../utils/csv';
import {
  ExportCsvButton,
  MessageDialog,
  useBulkDelete,
  useBulkSelection,
  useConfirm,
} from '../components/bulk';
import { activeAgreements, partiesCsv, roleLabel, siteCount } from './party/partiesCsv';
import type { Party, CreatePartyInput, CreateAgreementInput } from '../types';
import styles from './PartiesPage.module.css';
import { matchesSearch } from '../utils/search';
import { useAssistantPageContext } from '../components/assistant/pageContext';

const NOUN = { one: 'party', many: 'parties' };

const byCode = (p: Party) => p.code;
const byName = (p: Party) => p.name;

export function PartiesPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const reportLinks = useReportLinks([
    { type: 'receivables-aging', label: 'Receivables aging report', params: { asOf: todayIso() } },
    {
      type: 'outstanding-summary',
      label: 'Outstanding summary report',
      params: { from: fyStartIso(), to: todayIso() },
    },
    {
      type: 'material-on-rent',
      label: 'Material on rent report',
      params: { asOf: todayIso(), groupBy: 'party' },
    },
  ]);
  const [isPartyModalOpen, setIsPartyModalOpen] = useState(false);
  const [createDirty, setCreateDirty] = useState(false);
  const [agreementDirty, setAgreementDirty] = useState(false);
  const toast = useToast();
  const [isAgreementModalOpen, setIsAgreementModalOpen] = useState(false);
  const [isSiteModalOpen, setIsSiteModalOpen] = useState(false);
  const [selectedParty, setSelectedParty] = useState<Party | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [failure, setFailure] = useState<{ title: string; message: string } | null>(null);
  const confirmDialog = useConfirm();
  const navigate = useNavigate();
  const { can, seesMoney } = useAccess();
  const canCreate = can('create', 'party');
  const canDelete = can('delete', 'party');

  const {
    data: parties,
    isLoading,
    error,
    refetch,
  } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  // Opening balance + bills - payments per party
  // (`currentData`: after a business switch the last business's amounts must not count as loaded)
  const { currentData: outstandingSummary, isFetching: outstandingFetching } =
    useGetOutstandingSummaryQuery(currentBusinessId || '', {
      skip: !currentBusinessId || !seesMoney,
    });
  const outstandingLoading = outstandingFetching && !outstandingSummary;
  const outstandingByParty = new Map(
    (outstandingSummary?.parties ?? []).map(p => [p.partyId, p.outstanding])
  );
  const outstandingAmount = (party: Party) => outstandingByParty.get(party._id) ?? 0;
  /** Never ₹0 for an amount that is not known yet */
  const outstandingOf = (party: Party) => {
    if (outstandingSummary) return formatMoney(outstandingAmount(party));
    return outstandingLoading ? <Skeleton shape="text" className={styles.owed} /> : '—';
  };

  const { data: inventory } = useGetInventoryQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const [createParty, { isLoading: isCreating }] = useCreatePartyMutation();
  const [deleteParty] = useDeletePartyMutation();
  const [createAgreement, { isLoading: isCreatingAgreement }] = useCreateAgreementMutation();
  const { run: runGated, dialog: changeDialog } = useChangeGate();

  const handleAddParty = () => {
    setSelectedParty(null);
    setIsPartyModalOpen(true);
  };

  useHotkey('alt+n', () => {
    if (canCreate && !isPartyModalOpen) handleAddParty();
  });
  useNewParam(handleAddParty, { enabled: canCreate && !isPartyModalOpen });
  useHotkey('/', () => searchRef.current?.focus());

  const handleAddAgreement = (party: Party) => {
    setSelectedParty(party);
    setIsAgreementModalOpen(true);
  };

  const handleAddSite = (party: Party) => {
    setSelectedParty(party);
    setIsSiteModalOpen(true);
  };

  const removeParty = (party: Party) =>
    deleteParty({ businessId: currentBusinessId!, partyId: party._id }).unwrap();

  const handleDeleteParty = (party: Party) =>
    confirmDialog.ask({
      title: `Delete ${party.name}?`,
      body: "This can't be undone.",
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await removeParty(party);
        } catch (err) {
          setFailure({ title: "Couldn't delete party", message: getErrorMessage(err) });
        }
      },
    });

  const handlePartySubmit = async (data: CreatePartyInput) => {
    try {
      await createParty({
        businessId: currentBusinessId!,
        data,
      }).unwrap();
      setIsPartyModalOpen(false);
      setSelectedParty(null);
      toast.show('Party added');
    } catch (err) {
      setFailure({ title: "Couldn't add party", message: getErrorMessage(err) });
    }
  };

  const handleAgreementSubmit = async (data: CreateAgreementInput) => {
    try {
      const saved = await runGated(gate =>
        createAgreement({
          businessId: currentBusinessId!,
          partyId: selectedParty!._id,
          data,
          ...gate,
        }).unwrap()
      );
      if (!saved) return;
      setIsAgreementModalOpen(false);
      setSelectedParty(null);
    } catch (err) {
      setFailure({ title: "Couldn't add agreement", message: getErrorMessage(err) });
    }
  };

  const sort = useListSort<Party>(
    [
      ...dateSorts<Party>(p => p.createdAt, { ownOrder: true }),
      ...nameSorts('Name', byName),
      ...numberSorts('Code', byCode),
      ...(seesMoney ? amountSorts('Outstanding', outstandingAmount) : []),
      updatedSort<Party>(p => p.updatedAt),
    ],
    {
      code: byCode,
      name: byName,
      roles: roleLabel,
      contact: p => p.contact.person,
      sitesAgreements: siteCount,
      outstanding: outstandingAmount,
      status: p => (p.isActive ? 'active' : 'inactive'),
    }
  );
  const matchingParties = (parties || []).filter(party => {
    const matchesText = matchesSearch(searchTerm, [
      party.name,
      party.code,
      party.contact.person,
      party.contact.phone,
      party.contact.email,
      party.contact.gst,
      ...party.sites.flatMap(s => [s.code, s.address]),
    ]);
    const matchesRole = !roleFilter || party.roles.includes(roleFilter as 'client' | 'supplier');
    return matchesText && matchesRole;
  });
  const filteredParties = sort.apply(matchingParties);

  // The table pages the whole list (so Prev/Next covers every party) on a page held here,
  // so the selection only ever covers the parties on screen. It clears on page, filter,
  // search or business change.
  const filtersKey = `${currentBusinessId}|${searchTerm}|${roleFilter}|${sort.value}`;
  const [page, setPage] = useListPage(filtersKey, filteredParties.length);
  const pageRows = filteredParties.slice((page - 1) * LIST_PAGE_SIZE, page * LIST_PAGE_SIZE);
  const selection = useBulkSelection({
    rows: pageRows,
    rowKey: party => party._id,
    resetKey: `${filtersKey}|${page}`,
    label: party => `Select ${party.name}`,
  });
  const selectedParties = selection.selectedRows;
  useAssistantPageContext({
    list: { entity: 'parties', filters: { role: roleFilter }, search: searchTerm },
    selected: {
      entity: 'parties',
      items: selectedParties.map(p => ({ id: p._id, label: p.name })),
    },
  });
  const bulkDelete = useBulkDelete({
    rows: selectedParties,
    rowKey: party => party._id,
    label: party => party.name,
    remove: removeParty,
    noun: { one: 'party', many: 'parties' },
    ask: confirmDialog.ask,
    onSucceeded: selection.remove,
  });
  const exportSelected = () =>
    downloadCsv(
      csvFileName('parties'),
      partiesCsv(selectedParties, party => (outstandingSummary ? outstandingAmount(party) : null))
    );

  const rowActions = (party: Party) => (
    <RowActions
      items={[
        { label: 'Add site', onClick: () => handleAddSite(party) },
        { label: 'Add agreement', onClick: () => handleAddAgreement(party) },
        { label: 'Delete', onClick: () => handleDeleteParty(party), tone: 'danger' },
      ]}
    />
  );

  const columns: Column<Party>[] = [
    { key: 'code', header: 'Code', mono: true, nowrap: true, render: party => party.code },
    { key: 'name', header: 'Name', render: party => party.name },
    { key: 'roles', header: 'Roles', render: roleLabel },
    {
      key: 'contact',
      header: 'Contact',
      hideOnMobile: true,
      render: party => (
        <div>
          <div>{party.contact.person}</div>
          <div className={`mono ${styles.contactPhone}`}>{party.contact.phone}</div>
        </div>
      ),
    },
    {
      key: 'sitesAgreements',
      header: 'Sites / Agreements',
      align: 'right',
      nowrap: true,
      hideOnMobile: true,
      render: party => (
        <span title={party.sites?.map(s => s.code).join(', ') || 'None'}>
          <span className="mono">{siteCount(party)}</span>{' '}
          {siteCount(party) === 1 ? 'site' : 'sites'} /{' '}
          <span className="mono">{activeAgreements(party)}</span> active
        </span>
      ),
    },
    ...(seesMoney
      ? [
          {
            key: 'outstanding',
            header: 'Outstanding',
            mono: true,
            align: 'right',
            nowrap: true,
            render: outstandingOf,
          } satisfies Column<Party>,
        ]
      : []),
    {
      key: 'status',
      header: 'Status',
      nowrap: true,
      render: party => <StatusChip status={party.isActive ? 'active' : 'inactive'} />,
    },
    ...(canCreate
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            nowrap: true,
            render: rowActions,
          } satisfies Column<Party>,
        ]
      : []),
  ];

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  return (
    <>
      <ListPage
        idPrefix="parties"
        title="Parties"
        create={canCreate ? { label: 'New party', onClick: handleAddParty } : undefined}
        menus={[
          {
            label: 'Tools',
            items: canCreate
              ? [
                  {
                    id: 'import',
                    label: 'Import a file',
                    icon: 'download',
                    onSelect: () => navigate('/import/parties'),
                  },
                ]
              : [],
          },
          { label: 'Reports', items: reportLinks },
        ]}
        figures={seesMoney && <PartiesFigures businessId={currentBusinessId} />}
        primary={
          canCreate && (
            <Button
              variant="primary"
              icon="plus"
              hint={shortcutLabel('N')}
              onClick={handleAddParty}
            >
              Add party
            </Button>
          )
        }
      >
        <ListToolbar
          searchRef={searchRef}
          noun={NOUN}
          count={parties ? filteredParties.length : undefined}
          search={{
            label: 'Search parties',
            hint: '/',
            placeholder: 'Name, code, phone, GSTIN or site',
            value: searchTerm,
            onChange: setSearchTerm,
          }}
          filters={[
            {
              id: 'role',
              label: 'Role',
              quick: true,
              value: roleFilter,
              onChange: setRoleFilter,
              options: [
                { value: '', label: 'All roles' },
                { value: 'client', label: 'Clients' },
                { value: 'supplier', label: 'Suppliers' },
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
              aria-label="Parties"
              noun={NOUN}
              loading={isLoading && 'Loading parties…'}
              columns={columns}
              sort={sort.header}
              rows={filteredParties}
              rowKey={party => party._id}
              rowLink={party => `/parties/${party._id}`}
              selection={selection.selectionProp}
              page={page}
              onPageChange={setPage}
              empty={
                (parties || []).length === 0 ? (
                  <EmptyState
                    picture="parties"
                    title="No parties yet"
                    hint={`The customers you give items to, each with their sites.${canCreate ? ' A file (Excel, PDF or photo) brings more detail than typing.' : ''}`}
                    action={
                      canCreate && (
                        <>
                          <Button variant="primary" icon="plus" onClick={handleAddParty}>
                            Add party
                          </Button>
                          <Button to="/import/parties">Import a file</Button>
                        </>
                      )
                    }
                  />
                ) : (
                  <EmptyState title="No parties match these filters" />
                )
              }
              mobile={{
                title: party => party.name,
                value: seesMoney ? party => outstandingOf(party) : undefined,
                valueTone: party =>
                  outstandingAmount(party) > 0
                    ? 'negative'
                    : outstandingAmount(party) < 0
                      ? 'positive'
                      : undefined,
                subtitle: party => party.contact.person,
                badge: party => (party.isActive ? null : <StatusChip status="inactive" />),
                meta: party => [
                  <span key="code" className="mono">
                    {party.code}
                  </span>,
                  <span key="sites">
                    <span className="mono">{siteCount(party)}</span>{' '}
                    {siteCount(party) === 1 ? 'site' : 'sites'}
                  </span>,
                  party.roles.includes('supplier') && <span key="roles">{roleLabel(party)}</span>,
                  party.contact.phone && (
                    <span key="phone" className="mono">
                      {party.contact.phone}
                    </span>
                  ),
                ],
              }}
            />
          </Card>
        )}

        <BulkActionBar
          count={selectedParties.length}
          noun={selectedParties.length === 1 ? 'party' : 'parties'}
          onClear={selection.clear}
        >
          <ExportCsvButton
            count={selectedParties.length}
            onExport={exportSelected}
            loading={outstandingLoading}
          />
          {canDelete && bulkDelete.button}
        </BulkActionBar>
      </ListPage>

      <FormDialog
        isOpen={isPartyModalOpen}
        onClose={() => setIsPartyModalOpen(false)}
        title="Add party"
        formId="party-create-form"
        submitLabel="Add party"
        isSaving={isCreating}
        isDirty={createDirty}
      >
        <PartyForm
          formId="party-create-form"
          onDirtyChange={setCreateDirty}
          onSubmit={handlePartySubmit}
          isLoading={isCreating}
        />
      </FormDialog>

      <FormDialog
        isOpen={isAgreementModalOpen}
        onClose={() => setIsAgreementModalOpen(false)}
        title={`Add agreement for ${selectedParty?.name || ''}`}
        formId="agreement-create-form"
        submitLabel="Create agreement"
        isSaving={isCreatingAgreement}
        isDirty={agreementDirty}
      >
        <AgreementForm
          formId="agreement-create-form"
          onDirtyChange={setAgreementDirty}
          inventoryItems={inventory || []}
          sites={selectedParty?.sites || []}
          existingAgreements={selectedParty?.agreements || []}
          onSubmit={handleAgreementSubmit}
          isLoading={isCreatingAgreement}
        />
      </FormDialog>

      {selectedParty && currentBusinessId && (
        <AddSiteModal
          isOpen={isSiteModalOpen}
          onClose={() => {
            setIsSiteModalOpen(false);
            setSelectedParty(null);
          }}
          businessId={currentBusinessId}
          party={selectedParty}
        />
      )}
      {changeDialog}
      {confirmDialog.dialog}
      {bulkDelete.dialog}
      <MessageDialog
        title={failure?.title ?? ''}
        message={failure?.message ?? null}
        onClose={() => setFailure(null)}
      />
    </>
  );
}
