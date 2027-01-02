/**
 * Credit/debit notes list. Type, status and source filter on the server; the notes endpoint has
 * no text search, so search (note number, bill number, party) runs over the loaded notes.
 */
import { useMemo, useRef, useState } from 'react';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { useHotkey } from '../hooks/useHotkey';
import { LIST_PAGE_SIZE, useListPage } from '../hooks/useListPage';
import {
  amountSorts,
  dateSorts,
  numberSorts,
  updatedSort,
  useListSort,
} from '../hooks/useListSort';
import { useGetAllBillNotesQuery } from '../api/billNoteApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { BulkActionBar, Card, EmptyState, ErrorMessage, ListToolbar } from '../components/ui';
import { ListPage } from '../components/ListPage';
import { BillNotesTable } from '../components/billing/BillNotesTable';
import { noteSign } from '../utils/billMoney';
import type { BillNote, BillNoteSource, BillNoteStatus, BillNoteType } from '../types';
import { useBulkSelection, useConfirm } from '../components/bulk';
import { noteLabel, useBillNoteBulkActions } from './billNotes/useBillNoteBulkActions';
import { matchesSearch } from '../utils/search';
import { useAssistantPageContext } from '../components/assistant/pageContext';

const NOUN = { one: 'note', many: 'notes' };

const byNumber = (n: BillNote) => n.noteNumber;
/** As shown: credits below zero */
const byAmount = (n: BillNote) => noteSign(n.type) * n.totalAmount;

const SORTS = [
  ...dateSorts<BillNote>(n => n.createdAt, { ownOrder: true }),
  ...numberSorts('Note no.', byNumber),
  ...amountSorts('Amount', byAmount),
  updatedSort<BillNote>(n => n.updatedAt),
];

export function BillNotesPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const [searchTerm, setSearchTerm] = useState('');
  const [type, setType] = useState<BillNoteType | ''>('');
  const [status, setStatus] = useState<BillNoteStatus | ''>('');
  const [source, setSource] = useState<BillNoteSource | ''>('');
  const searchRef = useRef<HTMLInputElement>(null);
  useHotkey('/', () => searchRef.current?.focus());

  const {
    data: notes,
    currentData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useGetAllBillNotesQuery(
    {
      businessId: currentBusinessId || '',
      type: type || undefined,
      status: status || undefined,
      source: source || undefined,
    },
    { skip: !currentBusinessId }
  );
  const { data: parties } = useGetPartiesQuery(currentBusinessId || '', {
    skip: !currentBusinessId,
  });

  const partyById = useMemo(() => new Map((parties ?? []).map(p => [p._id, p])), [parties]);
  const partyName = (n: BillNote) => partyById.get(n.partyId)?.name ?? '';

  const search = searchTerm.trim().toLowerCase();
  const sort = useListSort(SORTS, {
    noteNumber: byNumber,
    type: n => n.type,
    billNumber: n => n.billNumber,
    partyId: partyName,
    noteDate: n => n.noteDate,
    totalAmount: byAmount,
    status: n => n.status,
    source: n => n.source,
  });
  const matching = (notes ?? []).filter(n =>
    matchesSearch(searchTerm, [
      n.noteNumber,
      n.billNumber,
      partyName(n),
      partyById.get(n.partyId)?.code,
    ])
  );
  const rows = sort.apply(matching);
  const hasFilters = Boolean(search || type || status || source);

  // The table pages the whole list (so Prev/Next covers every note) on a page held here, so
  // the selection (and phone "Select all on this page") only ever covers the notes on screen.
  // It clears on page, filter, search or business change.
  const filtersKey = `${currentBusinessId}|${search}|${type}|${status}|${source}|${sort.value}`;
  const [page, setPage] = useListPage(filtersKey, rows.length);
  const pageRows = rows.slice((page - 1) * LIST_PAGE_SIZE, page * LIST_PAGE_SIZE);
  const selection = useBulkSelection({
    rows: pageRows,
    rowKey: n => n._id,
    resetKey: `${filtersKey}|${page}`,
    label: n => `Select ${noteLabel(n)}`,
  });
  const selectedNotes = selection.selectedRows;
  useAssistantPageContext({
    list: { entity: 'notes', filters: { type, status, source }, search: searchTerm },
    selected: {
      entity: 'notes',
      items: selectedNotes.map(n => ({ id: n._id, label: noteLabel(n) })),
    },
  });
  const confirm = useConfirm();
  const bulk = useBillNoteBulkActions({
    businessId: currentBusinessId || '',
    notes: selectedNotes,
    ask: confirm.ask,
    onSucceeded: selection.remove,
  });

  if (!currentBusinessId) {
    return <ErrorMessage error={{ message: 'Please select a business' }} />;
  }

  return (
    <>
      <ListPage idPrefix="notes" title="Notes">
        <ListToolbar
          searchRef={searchRef}
          noun={NOUN}
          count={notes ? rows.length : undefined}
          search={{
            label: 'Search notes',
            hint: '/',
            placeholder: 'Note no., bill no., party or code',
            value: searchTerm,
            onChange: setSearchTerm,
          }}
          filters={[
            {
              id: 'type',
              label: 'Type',
              value: type,
              onChange: v => setType(v as BillNoteType | ''),
              options: [
                { value: '', label: 'All types' },
                { value: 'credit', label: 'Credit' },
                { value: 'debit', label: 'Debit' },
              ],
            },
            {
              id: 'status',
              label: 'Status',
              quick: true,
              value: status,
              onChange: v => setStatus(v as BillNoteStatus | ''),
              options: [
                { value: '', label: 'All statuses' },
                { value: 'draft', label: 'Draft' },
                { value: 'issued', label: 'Issued' },
                { value: 'cancelled', label: 'Cancelled' },
              ],
            },
            {
              id: 'source',
              label: 'Source',
              value: source,
              onChange: v => setSource(v as BillNoteSource | ''),
              options: [
                { value: '', label: 'All sources' },
                { value: 'auto', label: 'Auto' },
                { value: 'manual', label: 'Manual' },
              ],
            },
            sort.filter,
          ]}
        />

        {error ? (
          <ErrorMessage error={error} onRetry={refetch} />
        ) : (
          <Card padded={false} flush>
            <BillNotesTable
              aria-label="Notes"
              noun={NOUN}
              loading={isLoading && 'Loading notes…'}
              refreshing={isFetching && !currentData}
              notes={rows}
              sort={sort.header}
              partyName={partyName}
              selection={selection.selectionProp}
              page={page}
              onPageChange={setPage}
              empty={
                hasFilters ? (
                  <EmptyState title="No notes match these filters" />
                ) : (
                  <EmptyState
                    title="No notes yet"
                    hint="Credit and debit notes change a bill after it is sent. Make one from the bill."
                  />
                )
              }
            />
          </Card>
        )}

        <BulkActionBar
          count={selectedNotes.length}
          noun={selectedNotes.length === 1 ? 'note' : 'notes'}
          onClear={selection.clear}
        >
          {bulk.actions}
        </BulkActionBar>
      </ListPage>

      {confirm.dialog}
      {bulk.dialog}
    </>
  );
}
