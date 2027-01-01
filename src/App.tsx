import { Suspense, lazy } from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { MainLayout } from './layouts/MainLayout';
import { HomePage } from './pages/HomePage';

const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const LoginSelectionPage = lazy(() => import('./pages/LoginSelectionPage'));
const StudentSignUpPage = lazy(() => import('./pages/StudentSignUpPage'));
const StudentLoginPage = lazy(() => import('./pages/StudentLoginPage'));
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const StudentDashboardPage = lazy(
  () => import('./pages/student/StudentDashboardPage'),
);
const BookSeatPage = lazy(() => import('./pages/student/BookSeatPage'));
const MyBookingsPage = lazy(() => import('./pages/student/MyBookingsPage'));
const MyMembershipPage = lazy(
  () => import('./pages/student/MyMembershipPage'),
);
const RenewMembershipPage = lazy(
  () => import('./pages/student/RenewMembershipPage'),
);
const PaymentHistoryPage = lazy(
  () => import('./pages/student/PaymentHistoryPage'),
);
const StudentProfilePage = lazy(
  () => import('./pages/student/StudentProfilePage'),
);
const AdminDashboardPage = lazy(
  () => import('./pages/admin/AdminDashboardPage'),
);
const AdminDashboardDetailPage = lazy(
  () => import('./pages/admin/AdminDashboardDetailPage'),
);
const AdminStudentsPage = lazy(
  () => import('./pages/admin/AdminStudentsPage'),
);
const AdminStudentDetailPage = lazy(
  () => import('./pages/admin/AdminStudentDetailPage'),
);
const AdminHallsPage = lazy(() => import('./pages/admin/AdminHallsPage'));
const AdminBookingsPage = lazy(() => import('./pages/admin/AdminBookingsPage'));
const AdminBookingDetailPage = lazy(
  () => import('./pages/admin/AdminBookingDetailPage'),
);
const AdminPlansPage = lazy(() => import('./pages/admin/AdminPlansPage'));
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage'));
const AdminPaymentApprovalsPage = lazy(
  () => import('./pages/admin/AdminPaymentApprovalsPage'),
);
const AdminPaymentApprovalDetailPage = lazy(
  () => import('./pages/admin/AdminPaymentApprovalDetailPage'),
);
const AdminCancellationRequestsPage = lazy(
  () => import('./pages/admin/AdminCancellationRequestsPage'),
);
const AdminPaymentSettingsPage = lazy(
  () => import('./pages/admin/AdminPaymentSettingsPage'),
);
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminManagementPage = lazy(
  () => import('./pages/admin/AdminManagementPage'),
);
const AdminProfilePage = lazy(() => import('./pages/admin/AdminProfilePage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));

function PageFallback() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-[#64748B]">
      Loading page...
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <NotificationProvider>
          <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* Public Website Routes */}
              <Route
                path="/"
                element={
                  <MainLayout>
                    <HomePage />
                  </MainLayout>
                }
              />
              <Route
                path="/privacy-policy"
                element={
                  <MainLayout>
                    <PrivacyPolicyPage />
                  </MainLayout>
                }
              />
              <Route
                path="/terms-and-conditions"
                element={
                  <MainLayout>
                    <TermsPage />
                  </MainLayout>
                }
              />

              {/* Authentication Routes */}
              <Route path="/login" element={<LoginSelectionPage />} />
              <Route
                path="/student/signup"
                element={
                  <MainLayout>
                    <StudentSignUpPage />
                  </MainLayout>
                }
              />
              <Route
                path="/student/login"
                element={
                  <MainLayout>
                    <StudentLoginPage />
                  </MainLayout>
                }
              />
              <Route
                path="/admin/login"
                element={
                  <MainLayout>
                    <AdminLoginPage />
                  </MainLayout>
                }
              />
              <Route
                path="/forgot-password"
                element={
                  <MainLayout>
                    <ForgotPasswordPage />
                  </MainLayout>
                }
              />
              <Route
                path="/reset-password"
                element={
                  <MainLayout>
                    <ResetPasswordPage />
                  </MainLayout>
                }
              />

              {/* Student Portal Routes */}
              <Route element={<ProtectedRoute role="STUDENT" />}>
                <Route
                  path="/student/dashboard"
                  element={<StudentDashboardPage />}
                />
                <Route path="/student/book-seat" element={<BookSeatPage />} />
                <Route path="/student/bookings" element={<MyBookingsPage />} />
                <Route
                  path="/student/membership"
                  element={<MyMembershipPage />}
                />
                <Route
                  path="/student/renew"
                  element={<RenewMembershipPage />}
                />
                <Route
                  path="/student/payments"
                  element={<PaymentHistoryPage />}
                />
                <Route
                  path="/student/profile"
                  element={<StudentProfilePage />}
                />
                <Route
                  path="/student/notifications"
                  element={<NotificationsPage />}
                />
              </Route>

              {/* Admin Portal Routes */}
              <Route element={<ProtectedRoute role="ADMIN" />}>
                <Route
                  path="/admin/dashboard"
                  element={<AdminDashboardPage />}
                />
                <Route
                  path="/admin/dashboard/details/:metric"
                  element={<AdminDashboardDetailPage />}
                />
                <Route
                  path="/admin/students"
                  element={<AdminStudentsPage />}
                />
                <Route
                  path="/admin/students/:id"
                  element={<AdminStudentDetailPage />}
                />
                <Route path="/admin/halls" element={<AdminHallsPage />} />
                <Route path="/admin/bookings" element={<AdminBookingsPage />} />
                <Route
                  path="/admin/bookings/:id"
                  element={<AdminBookingDetailPage />}
                />
                <Route path="/admin/plans" element={<AdminPlansPage />} />
                <Route path="/admin/payments" element={<AdminPaymentsPage />} />
                <Route
                  path="/admin/payment-approvals"
                  element={<AdminPaymentApprovalsPage />}
                />
                <Route
                  path="/admin/payment-approvals/:paymentId"
                  element={<AdminPaymentApprovalDetailPage />}
                />
                <Route
                  path="/admin/cancellation-requests"
                  element={<AdminCancellationRequestsPage />}
                />
                <Route
                  path="/admin/payment-settings"
                  element={<AdminPaymentSettingsPage />}
                />
                <Route path="/admin/reports" element={<AdminReportsPage />} />
                <Route path="/admin/admins" element={<AdminManagementPage />} />
                <Route path="/admin/profile" element={<AdminProfilePage />} />
                <Route
                  path="/admin/notifications"
                  element={<NotificationsPage />}
                />
              </Route>

              <Route
                path="*"
                element={
                  <MainLayout>
                    <HomePage />
                  </MainLayout>
                }
              />
            </Routes>
          </Suspense>
          </BrowserRouter>
        </NotificationProvider>
      </AuthProvider>
    </MotionConfig>
  );
}

export default App;
