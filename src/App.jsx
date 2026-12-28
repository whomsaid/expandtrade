import { Component, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { PlatformConfigProvider, usePlatformConfig } from './context/PlatformConfigContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import i18n from './i18n.js';
import GlobalWatermark from './components/GlobalWatermark.jsx';
import NetworkStatusBanner from './components/NetworkStatusBanner.jsx';
import ScrollToTopButton from './components/ScrollToTopButton.jsx';
import RouteSeoManager from './components/RouteSeoManager.jsx';
import DataSkeleton from './components/DataSkeleton.jsx';
import { clearLazyReloadFlag, lazyWithRetry } from './utils/lazyWithRetry.js';
import { scheduleIdleTask, warmupCoreRoutes } from './utils/routePrefetch.js';
const AppLayout = lazyWithRetry(() => import('./layouts/AppLayout.jsx'));
const QuickSearchModal = lazyWithRetry(() => import('./components/QuickSearchModal.jsx'));
const KeyboardShortcutsModal = lazyWithRetry(() => import('./components/KeyboardShortcutsModal.jsx'));
const HomePage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.HomePage })));
const AboutPage = lazyWithRetry(() => import('./pages/AboutPage.jsx'));
const FeaturesPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.FeaturesPage })));
const PricingPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.PricingPage })));
const ContactPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.ContactPage })));
const LegalPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.LegalPage })));
const TermsOfServicePage = lazyWithRetry(() => import('./pages/TermsOfServicePage.jsx'));
const PublicBusinessesPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.PublicBusinessesPage })));
const PublicBusinessDetailPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.PublicBusinessDetailPage })));
const PublicProductsPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.PublicProductsPage })));
const TrackOrderPage = lazyWithRetry(() => import('./pages/PublicPages.jsx').then((m) => ({ default: m.TrackOrderPage })));
const PublicJobsPage = lazyWithRetry(() => import('./pages/JobsPages.jsx').then((m) => ({ default: m.PublicJobsPage })));
const PublicJobDetailPage = lazyWithRetry(() => import('./pages/JobsPages.jsx').then((m) => ({ default: m.PublicJobDetailPage })));
const LoginPage = lazyWithRetry(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazyWithRetry(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.RegisterPage })));
const ActivateAccountPage = lazyWithRetry(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.ActivateAccountPage })));
const CompleteProfilePage = lazyWithRetry(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.CompleteProfilePage })));
const ForceChangePasswordPage = lazyWithRetry(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.ForceChangePasswordPage })));
const ForgotPasswordPage = lazyWithRetry(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.ForgotPasswordPage })));
const BusinessOnboardingPage = lazyWithRetry(() => import('./modules/onboarding/BusinessOnboardingPage.jsx'));

const CustomerPortalPage = lazyWithRetry(() => import('./modules/customer/CustomerPortalPage.jsx'));
const JobApplicationFormPage = lazyWithRetry(() => import('./modules/customer/JobApplicationFormPage.jsx'));
const DashboardPage = lazyWithRetry(() => import('./modules/dashboard/DashboardPage.jsx'));
const ProductsPage = lazyWithRetry(() => import('./modules/products/ProductsPage.jsx'));
const InventoryPage = lazyWithRetry(() => import('./modules/inventory/InventoryPage.jsx'));
const PosPage = lazyWithRetry(() => import('./modules/pos/PosPage.jsx'));
const SalesPage = lazyWithRetry(() => import('./modules/sales/SalesPage.jsx'));
const OrdersPage = lazyWithRetry(() => import('./modules/orders/OrdersPage.jsx'));
const CustomersPage = lazyWithRetry(() => import('./modules/customers/CustomersPage.jsx'));
const SuppliersPage = lazyWithRetry(() => import('./modules/suppliers/SuppliersPage.jsx'));
const PurchasesPage = lazyWithRetry(() => import('./modules/purchases/PurchasesPage.jsx'));
const FinancePage = lazyWithRetry(() => import('./modules/finance/FinancePage.jsx'));
const PayrollPage = lazyWithRetry(() => import('./modules/payroll/PayrollPage.jsx'));
const MyPayrollPage = lazyWithRetry(() => import('./modules/payroll/MyPayrollPage.jsx'));
const EmployeesPage = lazyWithRetry(() => import('./modules/employees/EmployeesPage.jsx'));
const BranchesPage = lazyWithRetry(() => import('./modules/branches/BranchesPage.jsx'));
const TasksPage = lazyWithRetry(() => import('./modules/tasks/TasksPage.jsx'));
const MessagesPage = lazyWithRetry(() => import('./modules/messages/MessagesPage.jsx'));
const ReportsPage = lazyWithRetry(() => import('./modules/reports/ReportsPage.jsx'));
const AiAssistantPage = lazyWithRetry(() => import('./modules/ai/AiAssistantPage.jsx'));
const NotificationsPage = lazyWithRetry(() => import('./modules/notifications/NotificationsPage.jsx'));
const SettingsPage = lazyWithRetry(() => import('./modules/settings/SettingsPage.jsx'));
const SuperAdminPage = lazyWithRetry(() => import('./modules/admin/SuperAdminPage.jsx'));
const AdvertisementsPage = lazyWithRetry(() => import('./modules/ads/AdvertisementsPage.jsx'));
const RecruitmentPage = lazyWithRetry(() => import('./modules/recruitment/RecruitmentPage.jsx'));

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorRef: '', copied: false };
    this.copyTimer = null;
  }

  static getDerivedStateFromError() {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    return { hasError: true, errorRef: `BTA-ERR-${code}`, copied: false };
  }

  componentDidCatch(error) {
    console.error('[AppErrorBoundary]', this.state.errorRef || 'ERR', error);
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorRef: '', copied: false });
    }
  }

  componentWillUnmount() {
    if (this.copyTimer) clearTimeout(this.copyTimer);
  }

  handleCopyRef = async () => {
    const ref = this.state.errorRef;
    if (!ref) return;
    try {
      await navigator.clipboard?.writeText(ref);
      this.setState({ copied: true });
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.setState({ copied: false }), 2500);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-4 shadow-sm">
            <h1 className="text-lg font-bold text-[#0B192C] dark:text-white">
              {i18n.t('common.errorBoundaryTitle', { defaultValue: 'Temporary Display Error' })}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {i18n.t('common.errorBoundaryDesc', {
                defaultValue: 'A temporary display error occurred while rendering this section.',
              })}
            </p>
            {this.state.errorRef && (
              <div className="flex items-center justify-center gap-2 text-xs">
                <span className="font-mono px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                  {this.state.errorRef}
                </span>
                <button
                  type="button"
                  onClick={this.handleCopyRef}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {this.state.copied
                    ? i18n.t('common.copiedRef', { defaultValue: 'Copied' })
                    : i18n.t('common.copyRef', { defaultValue: 'Copy Ref' })}
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  clearLazyReloadFlag();
                  this.setState({ hasError: false, errorRef: '', copied: false });
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {i18n.t('common.retry', { defaultValue: 'Retry' })}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearLazyReloadFlag();
                  window.location.reload();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors cursor-pointer"
              >
                {i18n.t('common.reloadPage', { defaultValue: 'Reload Page' })}
              </button>
              <a
                href="/"
                className="px-4 py-2 text-xs font-semibold text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-800 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 transition-colors"
              >
                {i18n.t('common.goHome', { defaultValue: 'Go Home' })}
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AuthLoadingScreen() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950" aria-busy="true" aria-label={t('common.loading')}>
      <div className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 flex items-center justify-between">
        <div className="h-5 w-32 rounded skeleton-shimmer" />
        <div className="h-7 w-24 rounded-lg skeleton-shimmer" />
      </div>
      <div className="max-w-7xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="h-7 w-60 rounded skeleton-shimmer" />
        <DataSkeleton variant="dashboard" />
      </div>
    </div>
  );
}

function ForcePasswordChangeProtectedRoute({ children }) {
  const { user, memberships, loading } = useAuth();
  if (loading) return <AuthLoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.must_change_password) {
    if (user.is_platform_admin) return <Navigate to="/app/admin" replace />;
    if (memberships?.length > 0) return <Navigate to="/app/dashboard" replace />;
    return <Navigate to="/customer" replace />;
  }
  return children;
}

function CompleteProfileProtectedRoute() {
  const { user, memberships, loading } = useAuth();
  if (loading) return <AuthLoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.must_change_password) return <Navigate to="/change-temporary-password" replace />;
  if (user.is_platform_admin) return <Navigate to="/app/admin" replace />;
  if (memberships?.length > 0) return <Navigate to="/app/dashboard" replace />;
  return <Navigate to="/customer" replace />;
}

// Customers are strictly blocked from /app/* business administration routes;
// Business Admins must complete required guided onboarding before accessing operational tools.
function BusinessProtectedRoute({ children }) {
  const { user, memberships, activeBusinessId, workspace, workspaceLoading, loading } = useAuth();
  const location = useLocation();
  if (loading) return <AuthLoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.must_change_password) return <Navigate to="/change-temporary-password" replace />;
  if (!user.is_platform_admin && (!memberships || memberships.length === 0)) {
    return <Navigate to="/customer" replace />;
  }
  if (memberships?.length > 0 && (!activeBusinessId || workspaceLoading)) {
    return <AuthLoadingScreen />;
  }

  const isBizAdmin = ['business_admin', 'business_owner'].includes(workspace?.membership?.role_code);
  const setupRequired = Boolean(
    workspace?.business &&
      Number(workspace.business.setup_completed) === 0 &&
      !user.is_platform_admin &&
      isBizAdmin
  );
  const allowedDuringSetup = ['/app/onboarding', '/app/settings', '/app/notifications'];
  if (setupRequired && !allowedDuringSetup.some((p) => location.pathname.startsWith(p))) {
    return <Navigate to="/app/onboarding" replace />;
  }

  return children;
}

// Super Admin route guard
function SuperAdminProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <AuthLoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.must_change_password) return <Navigate to="/change-temporary-password" replace />;
  if (!user.is_platform_admin) return <Navigate to="/app/dashboard" replace />;
  return children;
}

// Customer Portal guard
function CustomerProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <AuthLoadingScreen />;
  const redirectParam = `?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`;
  if (!user) return <Navigate to={`/login${redirectParam}`} replace />;
  if (user.must_change_password) return <Navigate to={`/change-temporary-password${redirectParam}`} replace />;
  return children;
}

function AppShell({ searchOpen, setSearchOpen }) {
  const { t } = useTranslation();
  const { user, memberships, loading } = useAuth();
  const { config, isDevelopmentMode, isMaintenanceMode } = usePlatformConfig();
  const location = useLocation();
  const navigate = useNavigate();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const inWorkspace = location.pathname.startsWith('/app') && Boolean(user);

  const triggerGlobalSearch = useCallback(() => {
    setShortcutsOpen(false);
    const hasInlineBar = Boolean(document.querySelector('[data-global-search-input="true"]'));
    if (hasInlineBar) {
      window.dispatchEvent(new CustomEvent('biztrade:focus-global-search'));
    } else {
      setSearchOpen((prev) => !prev);
    }
  }, [setSearchOpen]);

  const triggerNewItem = useCallback(() => {
    setShortcutsOpen(false);
    setSearchOpen(false);
    const ev = new CustomEvent('biztrade:new-item', { cancelable: true });
    const notCanceled = window.dispatchEvent(ev);
    if (!notCanceled) return;

    const newBtn = document.querySelector('[data-shortcut-new="true"]');
    if (newBtn instanceof HTMLElement) {
      newBtn.click();
      return;
    }

    if (user && (user.is_platform_admin || memberships?.length > 0)) {
      navigate('/app/products?new=1');
    } else if (user) {
      navigate('/customer?tab=businesses');
    } else {
      navigate('/register');
    }
  }, [user, memberships, navigate, setSearchOpen]);

  const triggerHome = useCallback(() => {
    setShortcutsOpen(false);
    setSearchOpen(false);
    if (user?.is_platform_admin) {
      navigate('/app/admin');
    } else if (inWorkspace || (user && memberships?.length > 0)) {
      navigate('/app/dashboard');
    } else if (user) {
      navigate('/customer');
    } else {
      navigate('/');
    }
  }, [user, memberships, inWorkspace, navigate, setSearchOpen]);

  useEffect(() => {
    const isTypingTarget = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
    };

    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        triggerGlobalSearch();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(document.activeElement)) {
        return;
      }

      const key = e.key.toLowerCase();
      if (e.key === '/' || e.key === '?') {
        e.preventDefault();
        setSearchOpen(false);
        setShortcutsOpen((prev) => !prev);
      } else if (key === 's') {
        e.preventDefault();
        triggerGlobalSearch();
      } else if (key === 'n') {
        e.preventDefault();
        triggerNewItem();
      } else if (key === 'h') {
        e.preventDefault();
        triggerHome();
      }
    };

    const onOpenSearch = () => triggerGlobalSearch();
    const onOpenShortcuts = () => {
      setSearchOpen(false);
      setShortcutsOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('biztrade:open-search', onOpenSearch);
    window.addEventListener('biztrade:open-shortcuts', onOpenShortcuts);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('biztrade:open-search', onOpenSearch);
      window.removeEventListener('biztrade:open-shortcuts', onOpenShortcuts);
    };
  }, [triggerGlobalSearch, triggerNewItem, triggerHome, setSearchOpen]);

  useEffect(() => {
    if (loading) return undefined;
    const cancel = scheduleIdleTask(() => {
      warmupCoreRoutes(Boolean(user));
    }, 1200);
    return cancel;
  }, [loading, user]);

  const isAppWorkspaceRoute = location.pathname.startsWith('/app');
  const isLoginOrAdminRoute =
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/app/admin') ||
    location.pathname.startsWith('/forgot-password');

  if (!loading && isMaintenanceMode && !user?.is_platform_admin && !isLoginOrAdminRoute) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4 shadow-sm animate-page-enter">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            {t('system.maintenanceBadge', { defaultValue: 'Scheduled System Maintenance' })}
          </div>
          <h1 className="text-xl font-bold text-[#0B192C] dark:text-white">
            {config.platform_name || 'BizTrade Africa'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {config.maintenance_message || t('system.maintenanceDefaultMsg', { defaultValue: 'We are currently performing scheduled upgrades to improve performance and reliability. Please check back shortly.' })}
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors"
            >
              {t('common.retry')}
            </button>
            <a
              href="/login"
              className="btn-auth-login-live inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <span>{t('nav.signIn')}</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <RouteSeoManager />
      <NetworkStatusBanner />
      {searchOpen && (
        <Suspense fallback={null}>
          <QuickSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
        </Suspense>
      )}
      {shortcutsOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal
            open={shortcutsOpen}
            onClose={() => setShortcutsOpen(false)}
            onTriggerNewItem={triggerNewItem}
            onTriggerSearch={triggerGlobalSearch}
            onTriggerHome={triggerHome}
            inWorkspace={inWorkspace}
          />
        </Suspense>
      )}
      <GlobalWatermark />
      {user?.is_platform_admin && isDevelopmentMode && (
        <div className="bg-amber-500 text-slate-950 text-xs font-semibold px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>
            {t('system.devModeBannerTitle', { defaultValue: 'Development Mode ON:' })}{' '}
            {config.development_banner_message || t('system.devModeBannerDefault', { defaultValue: 'Staging and system feature controls are active for Super Admin testing.' })}
          </span>
          <a
            href="/app/admin"
            className="px-2.5 py-0.5 rounded bg-slate-950 text-amber-300 hover:bg-slate-900 transition-colors"
          >
            {t('system.manageDevModeBtn', { defaultValue: 'Manage / Confirm Release' })}
          </a>
        </div>
      )}
      <AppErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<AuthLoadingScreen />}>
          <div key={isAppWorkspaceRoute ? 'app-shell' : location.pathname} className={isAppWorkspaceRoute ? '' : 'animate-page-enter'}>
            <Routes>
              {/* Public Website Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/products" element={<PublicProductsPage />} />
              <Route path="/businesses" element={<PublicBusinessesPage />} />
              <Route path="/businesses/:slug" element={<PublicBusinessDetailPage />} />
              <Route path="/jobs" element={<PublicJobsPage />} />
              <Route path="/jobs/:id" element={<PublicJobDetailPage />} />
              <Route
                path="/jobs/:id/apply"
                element={
                  <CustomerProtectedRoute>
                    <JobApplicationFormPage />
                  </CustomerProtectedRoute>
                }
              />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/track-order" element={<TrackOrderPage />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/privacy" element={<LegalPage type="privacy" />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/activate-account" element={<ActivateAccountPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route
                path="/change-temporary-password"
                element={
                  <ForcePasswordChangeProtectedRoute>
                    <ForceChangePasswordPage />
                  </ForcePasswordChangeProtectedRoute>
                }
              />
              <Route
                path="/complete-profile"
                element={
                  <CompleteProfileProtectedRoute>
                    <CompleteProfilePage />
                  </CompleteProfileProtectedRoute>
                }
              />

              {/* Customer Portal */}
              <Route
                path="/customer"
                element={
                  <CustomerProtectedRoute>
                    <CustomerPortalPage />
                  </CustomerProtectedRoute>
                }
              />

              {/* Authenticated Business & Super Admin SaaS Workspace Routes */}
              <Route
                path="/app"
                element={
                  <BusinessProtectedRoute>
                    <AppLayout />
                  </BusinessProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/app/dashboard" replace />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="products" element={<ProductsPage />} />
                <Route path="inventory" element={<InventoryPage />} />
                <Route path="pos" element={<PosPage />} />
                <Route path="sales" element={<SalesPage />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="customers" element={<CustomersPage />} />
                <Route path="suppliers" element={<SuppliersPage />} />
                <Route path="purchases" element={<PurchasesPage />} />
                <Route path="finance" element={<FinancePage />} />
                <Route path="payroll" element={<PayrollPage />} />
                <Route path="my-payroll" element={<MyPayrollPage />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="recruitment" element={<RecruitmentPage />} />
                <Route path="branches" element={<BranchesPage />} />
                <Route path="ads" element={<AdvertisementsPage />} />
                <Route path="onboarding" element={<BusinessOnboardingPage />} />
                <Route path="tasks" element={<TasksPage />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="ai" element={<AiAssistantPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route
                  path="admin"
                  element={
                    <SuperAdminProtectedRoute>
                      <SuperAdminPage />
                    </SuperAdminProtectedRoute>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </Suspense>
      </AppErrorBoundary>
      <ScrollToTopButton />
    </>
  );
}

export default function App() {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <AuthProvider>
      <ThemeProvider>
        <PlatformConfigProvider>
          <BrowserRouter>
            <AppShell searchOpen={searchOpen} setSearchOpen={setSearchOpen} />
          </BrowserRouter>
        </PlatformConfigProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
