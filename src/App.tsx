/**
 * @file Main App component with routing
 */
import { useEffect } from 'react';
import { Routes, Route, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { supabase } from './lib/supabase';
import { syncUser } from './api/syncUser';
import { setCredentials, setLoading, logout } from './store/authSlice';
import { useApplyTheme } from './theme/useTheme';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { OneTapPage } from './pages/OneTapPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { MyAttendancePage } from './pages/MyAttendancePage';
import { EmployeeHome } from './components/shell/EmployeeHome';
import { InventoryPage } from './pages/InventoryPage';
import { PartiesPage } from './pages/PartiesPage';
import { AgreementsPage } from './pages/AgreementsPage';
import { ChallansPage } from './pages/ChallansPage';
import { BillsPage } from './pages/BillsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { PurchaseDetailPage } from './pages/PurchaseDetailPage';
import { KeyedByParam } from './components/KeyedByParam';
import { RecordDeck } from './components/RecordDeck';
import { InventoryDetailPage } from './pages/InventoryDetailPage';
import { PartyDetailPage } from './pages/PartyDetailPage';
import { AgreementDetailPage } from './pages/AgreementDetailPage';
import { QuotationDetailPage } from './pages/QuotationDetailPage';
import { QuotationFormPage } from './pages/QuotationFormPage';
import { ChallanDetailPage } from './pages/ChallanDetailPage';
import { BillDetailPage } from './pages/BillDetailPage';
import { BillNotesPage } from './pages/BillNotesPage';
import { YearClosePage } from './pages/YearClosePage';
import { ReportsPage } from './pages/ReportsPage';
import { ReportPage } from './pages/ReportPage';
import { BillNoteDetailPage } from './pages/BillNoteDetailPage';
import { PaymentDetailPage } from './pages/PaymentDetailPage';
import { AssistantFeedbackPage } from './pages/AssistantFeedbackPage';
import { TeamPage } from './pages/TeamPage';
import { AttendancePage } from './pages/AttendancePage';
import { BusinessDetailPage } from './pages/BusinessDetailPage';
import { InvitationAcceptPage } from './pages/InvitationAcceptPage';
import { SharedPortalPage } from './pages/SharedPortalPage';
import { ImportPage } from './pages/import/ImportPage';
import { SiteStockPage } from './pages/siteStock/SiteStockPage';
import { HelpTopicPage } from './pages/learn/HelpTopicPage';
import { LearnPage } from './pages/learn/LearnPage';
import { AddBusinessPage } from './pages/onboarding/AddBusinessPage';
import { BillingStep } from './pages/onboarding/BillingStep';
import { BusinessStep } from './pages/onboarding/BusinessStep';
import { ItemsStep } from './pages/onboarding/ItemsStep';
import { JoinPage } from './pages/onboarding/JoinPage';
import { PartiesStep } from './pages/onboarding/PartiesStep';
import { ReadyStep } from './pages/onboarding/ReadyStep';
import { RequireBusiness } from './pages/onboarding/RequireBusiness';
import { TeamWelcomePage } from './pages/onboarding/TeamWelcomePage';
import { WelcomePage } from './pages/onboarding/WelcomePage';
import { EmployeeDetailPage } from './pages/EmployeeDetailPage';

/** Old /payments links (bookmarks, shared links) open the same record under /transactions */
function PaymentRedirect() {
  const { paymentId } = useParams();
  const { search } = useLocation();
  return <Navigate replace to={`/transactions${paymentId ? `/${paymentId}` : ''}${search}`} />;
}

function App() {
  const dispatch = useDispatch();
  useApplyTheme();

  useEffect(() => {
    // Hydrate session on app load
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        dispatch(setCredentials({ token: session.access_token }));
        // Sync with backend
        void syncUser(dispatch, session.access_token);
      }
      dispatch(setLoading(false));
    });

    // Listen for auth state changes (token refresh, sign in after Google OAuth, etc.)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        dispatch(setCredentials({ token: session.access_token }));
        // Sync user
        void syncUser(dispatch, session.access_token);

        // Check for invitation token (stored before Google OAuth redirect)
        const invitationToken = localStorage.getItem('invitation_token');
        if (invitationToken) {
          localStorage.removeItem('invitation_token');
          window.location.href = `/invitations/${invitationToken}`;
        }
      } else if (event === 'TOKEN_REFRESHED' && session) {
        dispatch(setCredentials({ token: session.access_token }));
      } else if (event === 'SIGNED_OUT') {
        dispatch(logout());
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [dispatch]);

  return (
    <>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/auth/one-tap" element={<OneTapPage />} />
        <Route path="/invitations/:token" element={<InvitationAcceptPage />} />
        <Route path="/share/:token" element={<SharedPortalPage />} />

        {/* First steps: full screen, outside the app shell */}
        <Route
          element={
            <ProtectedRoute>
              <Outlet />
            </ProtectedRoute>
          }
        >
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/welcome/join" element={<JoinPage />} />
          <Route path="/welcome/team" element={<TeamWelcomePage />} />
          <Route path="/setup/business" element={<BusinessStep />} />
          <Route path="/setup/billing" element={<BillingStep />} />
          <Route path="/setup/items" element={<ItemsStep />} />
          <Route path="/setup/parties" element={<PartiesStep />} />
          <Route path="/setup/ready" element={<ReadyStep />} />
        </Route>

        {/* Protected routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <RequireBusiness>
                <Layout />
              </RequireBusiness>
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={
              <EmployeeHome>
                <DashboardPage />
              </EmployeeHome>
            }
          />
          <Route path="business" element={<BusinessDetailPage />} />
          <Route path="business/new" element={<AddBusinessPage />} />
          <Route path="import/parties" element={<ImportPage kind="parties" />} />
          <Route path="import/items" element={<ImportPage kind="items" />} />
          <Route path="learn" element={<LearnPage />} />
          <Route path="learn/:area/:name" element={<HelpTopicPage />} />
          <Route path="site-stock" element={<SiteStockPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route
            path="inventory/:itemId"
            element={
              <RecordDeck param="itemId" noun="inventory item">
                <InventoryDetailPage />
              </RecordDeck>
            }
          />
          <Route path="parties" element={<PartiesPage />} />
          <Route
            path="parties/:partyId"
            element={
              <RecordDeck param="partyId" noun="party">
                <PartyDetailPage />
              </RecordDeck>
            }
          />
          <Route path="agreements" element={<AgreementsPage />} />
          <Route
            path="agreements/:agreementId"
            element={
              <RecordDeck param="agreementId" noun="agreement">
                <AgreementDetailPage />
              </RecordDeck>
            }
          />
          <Route path="quotations/new" element={<QuotationFormPage />} />
          <Route
            path="quotations/:id"
            element={
              <RecordDeck param="id" noun="quotation">
                <QuotationDetailPage />
              </RecordDeck>
            }
          />
          <Route
            path="quotations/:id/edit"
            element={
              <KeyedByParam param="id">
                <QuotationFormPage />
              </KeyedByParam>
            }
          />
          <Route path="challans" element={<ChallansPage />} />
          <Route
            path="challans/:challanId"
            element={
              <RecordDeck param="challanId" noun="challan">
                <ChallanDetailPage />
              </RecordDeck>
            }
          />
          <Route path="bills" element={<BillsPage />} />
          <Route
            path="bills/:billId"
            element={
              <RecordDeck param="billId" noun="bill">
                <BillDetailPage />
              </RecordDeck>
            }
          />
          <Route path="bill-notes" element={<BillNotesPage />} />
          <Route path="year-close" element={<YearClosePage />} />
          <Route path="assistant-feedback" element={<AssistantFeedbackPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="reports/:type" element={<ReportPage />} />
          <Route
            path="bill-notes/:noteId"
            element={
              <RecordDeck param="noteId" noun="note">
                <BillNoteDetailPage />
              </RecordDeck>
            }
          />
          <Route path="transactions" element={<PaymentsPage />} />
          <Route path="payments" element={<PaymentRedirect />} />
          <Route path="payments/:paymentId" element={<PaymentRedirect />} />
          <Route
            path="transactions/:paymentId"
            element={
              <RecordDeck param="paymentId" noun="transaction">
                <PaymentDetailPage />
              </RecordDeck>
            }
          />
          <Route path="purchases" element={<PurchasesPage />} />
          <Route
            path="purchases/:purchaseId"
            element={
              <RecordDeck param="purchaseId" noun="purchase">
                <PurchaseDetailPage />
              </RecordDeck>
            }
          />
          <Route path="team" element={<TeamPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="my-attendance" element={<MyAttendancePage />} />
          <Route
            path="team/employees/:employeeId"
            element={
              <RecordDeck param="employeeId" noun="employee">
                <EmployeeDetailPage />
              </RecordDeck>
            }
          />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default App;
