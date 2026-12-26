/**
 * Dashboard. Desktop: last month's headline numbers, profit and cash, money to collect and stock
 * at work, then clients and spending (dashboard/*). Phones: the Home layout (dashboard/home/*),
 * one headline number, quick actions, to-dos, glance tiles and the charts behind tabs. Exact
 * amounts live on the bills, payments and reports pages.
 */
import { useState } from 'react';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { useNewParam } from '../hooks/useNewParam';
import { BusinessCard, BusinessTitleMenu } from '../components/shell/BusinessSwitch';
import { useGetDashboardSummaryQuery } from '../api/dashboardApi';
import { useCreateBusinessMutation } from '../api/businessApi';
import { Button, EmptyState, ErrorMessage, Modal, PageHeader, useToast } from '../components/ui';
import { BusinessForm } from '../components/forms/BusinessForm';
import { getErrorMessage } from '../api/baseApi';
import type { CreateBusinessInput } from '../types';
import { DashboardInsights } from './dashboard/DashboardInsights';
import { NotBilledNotice } from './dashboard/NotBilledNotice';
import { PhoneHome } from './dashboard/home/PhoneHome';
import { DesktopDashboardSkeleton, PhoneHomeSkeleton } from './dashboard/home/HomeSkeleton';
import styles from './DashboardPage.module.css';

export function DashboardPage() {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const {
    currentBusinessId,
    currentBusiness,
    businesses,
    isLoading: businessLoading,
  } = useCurrentBusiness();
  const [isBusinessModalOpen, setIsBusinessModalOpen] = useState(false);
  // `?new=business`: the phone business sheet's "Add business".
  useNewParam(() => setIsBusinessModalOpen(true), { enabled: !isBusinessModalOpen });

  const [createBusiness, { isLoading: isCreating }] = useCreateBusinessMutation();

  const {
    data: summary,
    isLoading: summaryLoading,
    error: summaryError,
    refetch: refetchSummary,
  } = useGetDashboardSummaryQuery(currentBusinessId || '', { skip: !currentBusinessId });

  const toast = useToast();

  const handleCreateBusiness = async (data: CreateBusinessInput) => {
    try {
      await createBusiness(data).unwrap();
      setIsBusinessModalOpen(false);
      // Note: User may need to re-login to see new business in their token
      toast.show('Business created. If it is not listed, log out and in again.');
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const businessModal = (
    <Modal
      isOpen={isBusinessModalOpen}
      onClose={() => setIsBusinessModalOpen(false)}
      title="Create new business"
      size="form"
    >
      <BusinessForm
        onSubmit={handleCreateBusiness}
        onCancel={() => setIsBusinessModalOpen(false)}
        isLoading={isCreating}
      />
    </Modal>
  );

  if (businessLoading || summaryLoading) {
    return isPhone ? <PhoneHomeSkeleton /> : <DesktopDashboardSkeleton />;
  }

  // Show create business prompt if no businesses exist
  if (!currentBusinessId && businesses.length === 0) {
    return (
      <div>
        <EmptyState
          title="No businesses yet"
          action={
            <Button variant="primary" icon="plus" onClick={() => setIsBusinessModalOpen(true)}>
              Create business
            </Button>
          }
        />
        {businessModal}
      </div>
    );
  }

  if (!currentBusinessId) {
    return <EmptyState title="Select a business from the menu above" />;
  }

  return (
    <div>
      <PageHeader
        title={currentBusiness?.name || 'Dashboard'}
        titleContent={
          // Only with a business: otherwise the menu renders nothing and the h1 would be empty.
          currentBusiness ? (
            <BusinessTitleMenu onAddBusiness={() => setIsBusinessModalOpen(true)} />
          ) : undefined
        }
        actions={
          // Phones: "Add business" lives in the business sheet (top bar initials).
          isPhone ? undefined : (
            <Button icon="plus" onClick={() => setIsBusinessModalOpen(true)}>
              Add business
            </Button>
          )
        }
      />

      {isPhone ? (
        <>
          <BusinessCard compact />
          {summaryError ? (
            <ErrorMessage error={summaryError} onRetry={refetchSummary} />
          ) : (
            summary && <PhoneHome businessId={currentBusinessId} summary={summary} />
          )}
        </>
      ) : (
        <div className={styles.page}>
          <NotBilledNotice businessId={currentBusinessId} />
          {summaryError ? (
            <ErrorMessage error={summaryError} onRetry={refetchSummary} />
          ) : (
            summary && <DashboardInsights businessId={currentBusinessId} summary={summary} />
          )}
        </div>
      )}

      {businessModal}
    </div>
  );
}
