/**
 * @fileoverview New / edit quotation page (`/quotations/new`, `/quotations/:id/edit`)
 * @description Wraps `QuotationForm` (its own Cancel / Save). The form builds its defaults once
 * from `initial`, so it renders only after the quote (edit), parties and inventory have loaded.
 * An edit with no changes submits `{}`: no request, straight back to the quote. Only open quotes
 * can be edited (expired ones extend validity from the detail page).
 */
import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useBack } from '../navigation/navHistory';
import {
  useCreateQuotationMutation,
  useGetQuotationQuery,
  useGetQuotationsQuery,
  useUpdateQuotationMutation,
} from '../api/quotationApi';
import { useGetPartiesQuery } from '../api/partyApi';
import { useGetInventoryQuery } from '../api/inventoryApi';
import { getErrorMessage } from '../api/baseApi';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { QuotationForm } from '../components/forms/QuotationForm';
import {
  BackLink,
  Card,
  ErrorMessage,
  Notice,
  PageHeader,
  Spinner,
  useToast,
} from '../components/ui';
import type { CreateQuotationInput, UpdateQuotationInput } from '../types';
import styles from './QuotationFormPage.module.css';

const LIST_PATH = '/agreements?tab=quotations';
/** Open quotes looked up for the "other open quotes on this site" notice (backend max page) */
const OPEN_QUOTES_LIMIT = 100;

const siteKey = (partyId: string, siteCode: string) => `${partyId}|${siteCode.toLowerCase()}`;

export function QuotationFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useToast();
  const { currentBusinessId, currentBusiness } = useCurrentBusiness();
  const businessId = currentBusinessId ?? '';
  const skip = !currentBusinessId;

  const quoteQuery = useGetQuotationQuery({ businessId, id: id ?? '' }, { skip: skip || !id });
  const partiesQuery = useGetPartiesQuery(businessId, { skip });
  const inventoryQuery = useGetInventoryQuery(businessId, { skip });
  const { data: openQuotes } = useGetQuotationsQuery(
    { businessId, status: 'quotation', limit: OPEN_QUOTES_LIMIT },
    { skip }
  );

  const [createQuotation, { isLoading: isCreating }] = useCreateQuotationMutation();
  const [updateQuotation, { isLoading: isUpdating }] = useUpdateQuotationMutation();
  const [error, setError] = useState<string>();

  const quote = quoteQuery.data;
  const backTo = isEdit ? `/quotations/${id}` : LIST_PATH;
  const backLabel = isEdit ? (quote?.quotationNumber ?? 'Quotation') : 'Quotations';
  // Save or cancel returns to the screen the form was opened from, so back never reopens it
  const { back } = useBack(backTo);

  const openQuotesBySite = useCallback(
    (partyId: string, siteCode: string) =>
      (openQuotes?.rows ?? [])
        .filter(q => q._id !== id && siteKey(q.partyId, q.siteCode) === siteKey(partyId, siteCode))
        .map(q => q.quotationNumber),
    [openQuotes, id]
  );

  const handleSubmit = async (data: CreateQuotationInput | UpdateQuotationInput) => {
    setError(undefined);
    try {
      if (isEdit) {
        if (Object.keys(data).length === 0) {
          back();
          return;
        }
        await updateQuotation({ businessId, id: id!, data }).unwrap();
        toast.show('Quotation saved');
        back();
      } else {
        const created = await createQuotation({
          businessId,
          data: data as CreateQuotationInput,
        }).unwrap();
        toast.show('Quotation saved');
        navigate(`/quotations/${created._id}`, { replace: true });
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const loadError = quoteQuery.error ?? partiesQuery.error ?? inventoryQuery.error;
  const ready = !!partiesQuery.data && !!inventoryQuery.data && (!isEdit || !!quote);

  let body;
  if (loadError) {
    body = (
      <ErrorMessage
        error={loadError}
        onRetry={() => {
          if (quoteQuery.error) quoteQuery.refetch();
          if (partiesQuery.error) partiesQuery.refetch();
          if (inventoryQuery.error) inventoryQuery.refetch();
        }}
      />
    );
  } else if (!ready) {
    body = <Spinner message={isEdit ? 'Loading quotation…' : 'Loading…'} />;
  } else if (quote && quote.displayStatus !== 'quotation') {
    body = (
      <Notice tone="warning">
        {quote.displayStatus === 'expired'
          ? 'This quotation has expired. Extend its validity from the quotation page first.'
          : 'Only open quotations can be edited.'}
      </Notice>
    );
  } else {
    body = (
      <Card>
        <QuotationForm
          mode={isEdit ? 'edit' : 'create'}
          parties={partiesQuery.data ?? []}
          inventoryItems={inventoryQuery.data ?? []}
          businessSettings={currentBusiness?.settings}
          openQuotesBySite={openQuotesBySite}
          initial={quote}
          onSubmit={handleSubmit}
          onCancel={back}
          isLoading={isCreating || isUpdating}
        />
      </Card>
    );
  }

  return (
    <div className={styles.page}>
      <BackLink to={backTo} label={backLabel} className={styles.back} />
      <PageHeader
        title={isEdit ? `Edit ${quote?.quotationNumber ?? 'quotation'}` : 'New quotation'}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      {body}
    </div>
  );
}
