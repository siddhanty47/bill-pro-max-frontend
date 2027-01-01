/**
 * @fileoverview Business detail view page
 * @description The current business on the detail-page model (docs/features/detail-pages-ui.md):
 * summary (GSTIN, state code, billing cycle), Overview with one Edit per section (contact and
 * address, billing settings, document text), each opening a short form in a FormDialog, and
 * History. Settings edits send only the changed settings. Route: /business
 */
import { useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import {
  useChangeBusinessLogoMutation,
  useGetBusinessQuery,
  useUpdateBusinessMutation,
} from '../api/businessApi';
import { getErrorMessage } from '../api/baseApi';
import { DetailPageShell, DetailSection, DetailField } from '../components/DetailPageShell';
import { AccountsSection } from '../components/accounts/AccountsSection';
import { CategoriesSection } from '../components/accounts/CategoriesSection';
import { DeleteBusiness } from '../components/business/DeleteBusiness';
import { PicturePicker } from '../components/PicturePicker';
import { BusinessAvatar } from '../components/shell/avatars';
import { useMyMembership } from '../hooks/useMyMembership';
import ChangeHistoryTable from '../components/ChangeHistoryTable';
import { Button, Card, FormDialog, useToast } from '../components/ui';
import { formatDate } from '../utils/format';
import { DEFAULT_HSN, DEFAULT_SAC } from '../utils/gstCodes';
import { deadlineLabel } from '../utils/financialYear';
import type { UpdateBusinessInput } from '../types';
import {
  BillingSettingsForm,
  ContactForm,
  DocumentTextForm,
  type SectionFormProps,
} from './business/BusinessSectionForms';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
];

/** Text settings printed on documents */
const DOC_TEXT: Array<{
  key: 'invoiceTerms' | 'challanTerms' | 'quotationTerms' | 'signatoryName' | 'signatoryTitle';
  label: string;
}> = [
  { key: 'invoiceTerms', label: 'Invoice terms' },
  { key: 'challanTerms', label: 'Challan terms' },
  { key: 'quotationTerms', label: 'Quotation terms' },
  { key: 'signatoryName', label: 'Signatory name' },
  { key: 'signatoryTitle', label: 'Signatory title' },
];

const BILLING_CYCLE_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'yearly', label: 'Yearly' },
];

type SectionId = 'contact' | 'billing' | 'documents';

const SECTIONS: Record<
  SectionId,
  { title: string; dialog: string; form: (p: SectionFormProps) => ReactNode }
> = {
  contact: { title: 'Contact and address', dialog: 'Edit contact and address', form: ContactForm },
  billing: {
    title: 'Billing settings',
    dialog: 'Edit billing settings',
    form: BillingSettingsForm,
  },
  documents: { title: 'Documents (PDF)', dialog: 'Edit document text', form: DocumentTextForm },
};

const percent = (n: number | undefined) => (n != null ? `${n}` : undefined);

/**
 * BusinessDetailPage displays and allows editing of the current business.
 * Route: /business
 */
export function BusinessDetailPage() {
  const { currentBusinessId } = useCurrentBusiness();
  const toast = useToast();

  const {
    data: business,
    isLoading,
    error,
    refetch,
  } = useGetBusinessQuery(currentBusinessId || '', { skip: !currentBusinessId });

  const [updateBusiness, { isLoading: isSaving }] = useUpdateBusinessMutation();

  const [changeLogo] = useChangeBusinessLogoMutation();
  // Like every change on this page, the logo is the owner's to make
  const { role } = useMyMembership();

  const [activeTab, setActiveTab] = useState('overview');
  const [editing, setEditing] = useState<SectionId | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string>();

  if (!currentBusinessId) {
    return <Navigate to="/" replace />;
  }

  const openSection = (id: SectionId) => {
    setSaveError(undefined);
    setDirty(false);
    setEditing(id);
  };

  const save = async (changes: UpdateBusinessInput) => {
    setSaveError(undefined);
    if (Object.keys(changes).length === 0) {
      setEditing(null);
      return;
    }
    try {
      await updateBusiness({ businessId: currentBusinessId, data: changes }).unwrap();
      setEditing(null);
      toast.show('Business saved');
    } catch (err) {
      setSaveError(getErrorMessage(err));
    }
  };

  const editButton = (id: SectionId) => (
    <Button size="sm" icon="edit" onClick={() => openSection(id)}>
      Edit
    </Button>
  );

  const section = (id: SectionId, rows: ReactNode) => (
    <DetailSection title={SECTIONS[id].title} actions={editButton(id)}>
      {rows}
    </DetailSection>
  );

  const current = editing ? SECTIONS[editing] : null;
  const formId = editing ? `business-${editing}-form` : '';
  const SectionForm = current?.form;

  return (
    <DetailPageShell
      title={business?.name || 'Business'}
      status={business ? (business.isActive ? 'active' : 'inactive') : undefined}
      backTo="/"
      backLabel="Dashboard"
      isLoading={isLoading}
      loadingLabel="Loading business…"
      error={error}
      onRetry={refetch}
      tabs={business ? TABS : undefined}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      idPrefix="business"
      summary={
        business
          ? [
              { label: 'GSTIN', value: business.gst, mono: true },
              { label: 'State code', value: business.stateCode, mono: true },
              {
                label: 'Billing cycle',
                value:
                  BILLING_CYCLE_OPTIONS.find(o => o.value === business.settings.billingCycle)
                    ?.label ?? business.settings.billingCycle,
              },
            ]
          : undefined
      }
    >
      {business && (
        <>
          {activeTab === 'overview' && (
            <>
              {role === 'owner' && (
                <Card title="Logo">
                  <PicturePicker
                    kind="logo"
                    preview={<BusinessAvatar business={business} size="lg" />}
                    hasPicture={!!business.logo}
                    onChange={image =>
                      changeLogo({ businessId: currentBusinessId, image }).unwrap()
                    }
                  >
                    <span>Shown on your PDFs and in the app.</span>
                  </PicturePicker>
                </Card>
              )}

              {section(
                'contact',
                <>
                  <DetailField label="Business name" value={business.name} />
                  <DetailField label="Address" value={business.address} />
                  <DetailField label="Phone" mono value={business.phone} />
                  <DetailField label="Email" value={business.email} />
                  <DetailField label="GST" mono value={business.gst} />
                  <DetailField
                    label="PAN"
                    mono
                    value={business.pan}
                    hint="Printed on documents. Left empty, it is read from your GSTIN."
                  />
                  <DetailField label="State code" mono value={business.stateCode} />
                </>
              )}

              {section(
                'billing',
                <>
                  <DetailField
                    label="Billing cycle"
                    value={
                      BILLING_CYCLE_OPTIONS.find(o => o.value === business.settings.billingCycle)
                        ?.label ?? business.settings.billingCycle
                    }
                  />
                  <DetailField label="Currency" value={business.settings.currency} />
                  <DetailField
                    label="Default SGST (%)"
                    mono
                    value={percent(business.settings.defaultSgstRate)}
                  />
                  <DetailField
                    label="Default CGST (%)"
                    mono
                    value={percent(business.settings.defaultCgstRate)}
                  />
                  <DetailField
                    label="Default IGST (%)"
                    mono
                    value={percent(business.settings.defaultIgstRate)}
                  />
                  <DetailField
                    label="Payment due days"
                    mono
                    value={percent(business.settings.defaultPaymentDueDays)}
                  />
                  <DetailField
                    label="Credit note deadline"
                    value={deadlineLabel(business.settings.creditNoteDeadline)}
                    hint="Credit notes are refused after this day following the year's end (GST). Default 30 Nov."
                  />
                  <DetailField
                    label="SAC (rental service)"
                    mono
                    value={business.settings.sacCode ?? DEFAULT_SAC}
                    hint="Printed on new bills. Bills already issued keep their code."
                  />
                  <DetailField
                    label="Default HSN (goods)"
                    mono
                    value={business.settings.defaultHsnCode ?? DEFAULT_HSN}
                    hint="Printed on challans for items without their own HSN."
                  />
                </>
              )}

              {section(
                'documents',
                <>
                  {DOC_TEXT.map(f => (
                    <DetailField key={f.key} label={f.label} value={business.settings[f.key]} />
                  ))}
                </>
              )}

              <AccountsSection />
              <CategoriesSection />

              <DetailSection title="Record info">
                <DetailField label="Created" value={formatDate(business.createdAt)} />
                <DetailField label="Updated" value={formatDate(business.updatedAt)} />
              </DetailSection>

              {role === 'owner' && <DeleteBusiness business={business} />}
            </>
          )}

          {activeTab === 'history' && (
            <ChangeHistoryTable documentType="business" documentId={currentBusinessId} />
          )}

          <FormDialog
            isOpen={!!current}
            onClose={() => setEditing(null)}
            title={current?.dialog ?? ''}
            formId={formId}
            submitLabel="Save"
            isSaving={isSaving}
            isDirty={dirty}
            error={saveError}
          >
            {SectionForm && (
              <SectionForm
                key={editing}
                business={business}
                formId={formId}
                onSubmit={save}
                onDirtyChange={setDirty}
                isSaving={isSaving}
              />
            )}
          </FormDialog>
        </>
      )}
    </DetailPageShell>
  );
}
