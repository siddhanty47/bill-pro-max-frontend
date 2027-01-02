/**
 * Dashboard. Desktop: last month's headline numbers, profit and cash, money to collect and stock
 * at work, then clients and spending (dashboard/*). Phones: the Home layout (dashboard/home/*),
 * one headline number, quick actions, to-dos, glance tiles and the charts behind tabs. Exact
 * amounts live on the bills, payments and reports pages.
 */
import { useAccess } from '../access/AccessContext';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useCurrentBusiness } from '../hooks/useCurrentBusiness';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { BusinessCard, BusinessTitleMenu } from '../components/shell/BusinessSwitch';
import { useGetDashboardSummaryQuery } from '../api/dashboardApi';
import { Button, EmptyState, ErrorMessage, PageHeader } from '../components/ui';
import { SetupChecklist } from '../components/setup/SetupChecklist';
import { DashboardInsights } from './dashboard/DashboardInsights';
import { NotBilledNotice } from './dashboard/NotBilledNotice';
import { GstDesk } from './gst/GstDesk';
import { YardHome } from './yard/YardHome';
import { PhoneHome } from './dashboard/home/PhoneHome';
import { DesktopDashboardSkeleton, PhoneHomeSkeleton } from './dashboard/home/HomeSkeleton';
import styles from './DashboardPage.module.css';

/** Home: the yard and the CA have one of their own; everyone else gets the dashboard. */
export function DashboardPage() {
  const { role } = useAccess();
  const { currentBusinessId } = useCurrentBusiness();
  if (currentBusinessId && role === 'staff') return <YardHome businessId={currentBusinessId} />;
  if (currentBusinessId && role === 'viewer') return <GstDesk businessId={currentBusinessId} />;
  return <Dashboard />;
}

function Dashboard() {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const {
    currentBusinessId,
    currentBusiness,
    isLoading: businessLoading,
    error: businessError,
    refetch: refetchBusinesses,
  } = useCurrentBusiness();
  const [params] = useSearchParams();

  const {
    data: summary,
    isLoading: summaryLoading,
    error: summaryError,
    refetch: refetchSummary,
  } = useGetDashboardSummaryQuery(currentBusinessId || '', { skip: !currentBusinessId });

  // Old links; adding a business now has its own page
  if (params.get('new') === 'business') return <Navigate to="/business/new" replace />;

  if (businessLoading || summaryLoading) {
    return isPhone ? <PhoneHomeSkeleton /> : <DesktopDashboardSkeleton />;
  }

  if (!currentBusinessId && businessError) {
    return <ErrorMessage error={businessError} onRetry={refetchBusinesses} />;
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
          currentBusiness ? <BusinessTitleMenu /> : undefined
        }
        actions={
          // Phones: "Add business" lives in the business sheet (top bar initials).
          isPhone ? undefined : (
            <Button icon="plus" to="/business/new">
              Add business
            </Button>
          )
        }
      />

      {isPhone ? (
        <>
          <BusinessCard compact />
          <SetupChecklist businessId={currentBusinessId} />
          {summaryError ? (
            <ErrorMessage error={summaryError} onRetry={refetchSummary} />
          ) : (
            summary && <PhoneHome businessId={currentBusinessId} summary={summary} />
          )}
        </>
      ) : (
        <div className={styles.page}>
          <SetupChecklist businessId={currentBusinessId} />
          <NotBilledNotice businessId={currentBusinessId} />
          {summaryError ? (
            <ErrorMessage error={summaryError} onRetry={refetchSummary} />
          ) : (
            summary && <DashboardInsights businessId={currentBusinessId} summary={summary} />
          )}
        </div>
      )}
    </div>
  );
}
