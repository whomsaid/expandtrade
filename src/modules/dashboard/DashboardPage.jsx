import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Radio,
  RefreshCw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { api, invalidateApiCache } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import UserAvatar from '../../components/UserAvatar.jsx';
import ViewMoreFooter from '../../components/ViewMoreFooter.jsx';
import DataSkeleton from '../../components/DataSkeleton.jsx';
import BranchOverview from '../../components/BranchOverview.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import { useExpandableList, useSortFeedback } from '../../utils/listOrder.js';

function formatCompactAxis(value) {
  const num = Number(value || 0);
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(num / 1_000).toFixed(0)}K`;
  return String(Math.round(num));
}

function MonthlyTrendTooltip({ active, payload, currency, canViewFinance, t }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 shadow-lg text-xs space-y-1.5 min-w-[200px]">
      <div className="font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800 pb-1">
        {row.full_label || row.label}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{t('dashboard.seriesRevenue')}</span>
        <span className="font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
          {formatMoney(row.revenue, currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{t('dashboard.seriesSalesCount')}</span>
        <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
          {row.sales_count} {t('dashboard.transactionsLabel')}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{t('dashboard.seriesAvgTicket')}</span>
        <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
          {formatMoney(row.avg_order_value, currency)}
        </span>
      </div>
      {canViewFinance && row.expenses !== null && (
        <>
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">{t('dashboard.seriesExpenses')}</span>
            <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
              {formatMoney(row.expenses, currency)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-500 dark:text-slate-400">{t('dashboard.seriesNetProfit')}</span>
            <span
              className={`font-semibold tabular-nums ${
                Number(row.profit || 0) >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {formatMoney(row.profit, currency)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function DailySalesTooltip({ active, payload, currency, t }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 shadow-lg text-xs space-y-1">
      <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{row.day}</div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{t('dashboard.seriesRevenue')}</span>
        <span className="font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
          {formatMoney(row.revenue, currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{t('dashboard.seriesSalesCount')}</span>
        <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
          {row.transactions || 0}
        </span>
      </div>
    </div>
  );
}

const DASHBOARD_SOCKET_EVENTS = [
  'sale:created',
  'sale:updated',
  'sale:refunded',
  'order:updated',
  'expense:updated',
  'finance:updated',
  'inventory:updated',
  'payroll:updated',
  'shift:updated',
];

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user, activeBusinessId, activeBranchId, workspace, socket, socketConnected, hasPermission, savePreferences } = useAuth();
  const { resolvedTheme } = useTheme();
  const [data, setData] = useState(null);
  const [branchFilter, setBranchFilter] = useState('');
  const [monthsRange, setMonthsRange] = useState(12);
  const [chartMode, setChartMode] = useState('revenue_volume');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [error, setError] = useState('');
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const prefs = user?.dashboard_preferences || {};
  const widgets = prefs.widgets || {};
  const isCompact = prefs.density === 'compact';
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(() => prefs.auto_sync !== false);

  const bgAbortRef = useRef(null);
  const socketDebounceRef = useRef(null);
  const lastUpdatedRef = useRef(0);
  const hasDataRef = useRef(false);

  useEffect(() => {
    if (typeof prefs.auto_sync === 'boolean') {
      setAutoSyncEnabled(prefs.auto_sync);
    }
  }, [prefs.auto_sync]);

  useEffect(() => {
    hasDataRef.current = Boolean(data);
  }, [data]);

  const currency = workspace?.business?.currency_code || 'RWF';
  const isDark = resolvedTheme === 'dark';

  const loadDashboard = useCallback(async ({ signal, silent = false, bypassCache = false } = {}) => {
    if (!activeBusinessId) {
      setLoading(false);
      setSyncing(false);
      return;
    }

    let effectiveSignal = signal;
    if (!effectiveSignal && silent) {
      if (bgAbortRef.current) {
        bgAbortRef.current.abort();
      }
      bgAbortRef.current = new AbortController();
      effectiveSignal = bgAbortRef.current.signal;
    }

    const showFullLoading = !silent && !hasDataRef.current;
    if (showFullLoading) {
      setLoading(true);
    } else {
      setSyncing(true);
    }
    if (!silent) setError('');

    try {
      const reqConfig = effectiveSignal instanceof AbortSignal ? { signal: effectiveSignal } : {};
      const params = { months: monthsRange };
      if (branchFilter) params.branch_id = branchFilter;
      if (bypassCache) params.fresh = '1';

      invalidateApiCache('/reports/dashboard');
      const res = await api.get('/reports/dashboard', {
        params,
        ...reqConfig,
      });
      setData(res.data);
      const now = Date.now();
      lastUpdatedRef.current = now;
      setLastUpdatedAt(new Date(now));
      setError('');
    } catch (err) {
      if (!err?.isCanceled && !silent) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [activeBusinessId, activeBranchId, branchFilter, monthsRange]);

  // Initial load & workspace/filter updates
  useEffect(() => {
    const controller = new AbortController();
    loadDashboard({ signal: controller.signal, silent: false });
    return () => {
      controller.abort();
      if (bgAbortRef.current) {
        bgAbortRef.current.abort();
        bgAbortRef.current = null;
      }
    };
  }, [loadDashboard]);

  // Socket.IO listener: automatically refreshes KPIs and charts when sales, orders, expenses, or inventory post
  useEffect(() => {
    if (!socket || !activeBusinessId || !autoSyncEnabled) return undefined;

    const handleRealtimeUpdate = () => {
      if (socketDebounceRef.current) {
        clearTimeout(socketDebounceRef.current);
      }
      socketDebounceRef.current = setTimeout(() => {
        loadDashboard({ silent: true, bypassCache: true });
      }, 250);
    };

    DASHBOARD_SOCKET_EVENTS.forEach((evt) => {
      socket.on(evt, handleRealtimeUpdate);
    });

    return () => {
      if (socketDebounceRef.current) {
        clearTimeout(socketDebounceRef.current);
        socketDebounceRef.current = null;
      }
      DASHBOARD_SOCKET_EVENTS.forEach((evt) => {
        socket.off(evt, handleRealtimeUpdate);
      });
    };
  }, [socket, activeBusinessId, autoSyncEnabled, loadDashboard]);

  // Adaptive polling fallback (15s when Socket.io disconnected, 30s background verification when connected) + visibility focus sync
  useEffect(() => {
    if (!activeBusinessId || !autoSyncEnabled) return undefined;

    const pollMs = socketConnected ? 30_000 : 15_000;
    const intervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      loadDashboard({ silent: true, bypassCache: true });
    }, pollMs);

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (Date.now() - lastUpdatedRef.current >= 5_000) {
        loadDashboard({ silent: true, bypassCache: true });
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [activeBusinessId, autoSyncEnabled, socketConnected, loadDashboard]);

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};
  const canViewFinance = kpis.total_expenses !== null && kpis.total_expenses !== undefined;
  const effectiveChartMode = !canViewFinance && chartMode === 'financial_mix' ? 'revenue_volume' : chartMode;

  const monthlyTrends = useMemo(() => charts.monthly_trends || [], [charts.monthly_trends]);
  const hasMonthlyData = useMemo(
    () => monthlyTrends.some((m) => Number(m.revenue || 0) > 0 || Number(m.sales_count || 0) > 0 || Number(m.expenses || 0) > 0),
    [monthlyTrends]
  );

  const topProductsBox = useExpandableList(charts.top_products || [], { initialLimit: 5, sortNewest: false });
  const branchSalesBox = useExpandableList(charts.sales_by_branch || [], { initialLimit: 5, sortNewest: false });
  const activitiesBox = useExpandableList(data?.recentActivities || [], { initialLimit: 5, sortNewest: true });
  const { isSorting: isChartUpdating } = useSortFeedback(`${monthsRange}|${effectiveChartMode}|${branchFilter}`, 160);

  const toggleWidget = async (key) => {
    const nextWidgets = { ...widgets, [key]: widgets[key] === false };
    try {
      await savePreferences({
        dashboard_preferences: {
          ...prefs,
          widgets: nextWidgets,
        },
      });
    } catch {
      // ignore transient toggle error
    }
  };

  const toggleDensity = async () => {
    try {
      await savePreferences({
        dashboard_preferences: {
          ...prefs,
          density: isCompact ? 'comfortable' : 'compact',
        },
      });
    } catch {
      // ignore
    }
  };

  const toggleAutoSync = async () => {
    const next = !autoSyncEnabled;
    setAutoSyncEnabled(next);
    if (next) {
      loadDashboard({ silent: true, bypassCache: true });
    }
    try {
      await savePreferences({
        dashboard_preferences: {
          ...prefs,
          auto_sync: next,
        },
      });
    } catch {
      // keep responsive local toggle
    }
  };

  if (!activeBusinessId) {
    return (
      <div className="bg-white dark:bg-slate-900 p-8 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('dashboard.noWorkspaceTitle')}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t('dashboard.noWorkspaceDesc')}
        </p>
        <Link
          to="/app/admin"
          className="inline-flex px-4 py-2 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors"
        >
          {t('dashboard.openSuperAdmin')}
        </Link>
      </div>
    );
  }

  const cardPad = isCompact ? 'p-3.5' : 'p-5';
  const gridGap = isCompact ? 'gap-3' : 'gap-4';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const revenueColor = isDark ? '#38BDF8' : '#0284C7';
  const ordersColor = '#F59E0B';
  const expensesColor = isDark ? '#94A3B8' : '#64748B';
  const profitColor = '#10B981';

  const quickWidgetControls = [
    ['sales_kpis', t('dashboard.widgetSales')],
    ['branch_overview', t('dashboard.widgetBranchOverview')],
    ...(canViewFinance ? [['finance_summary', t('dashboard.widgetFinance')]] : []),
    ...(kpis.payroll ? [['payroll_summary', t('dashboard.widgetPayroll')]] : []),
    ['monthly_trends', t('dashboard.widgetMonthlyTrends')],
    ['daily_chart', t('dashboard.widgetDailyChart')],
    ['top_products', t('dashboard.widgetTopProducts')],
    ['branch_performance', t('dashboard.widgetBranchSales')],
    ['audit_activity', t('dashboard.widgetAuditStream')],
  ];

  const momPct = kpis.revenue_mom_pct;
  const hasPositiveMom = momPct !== null && momPct !== undefined && Number(momPct) >= 0;

  return (
    <div className={isCompact ? 'space-y-4' : 'space-y-6'}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B192C] dark:text-slate-100">
            {workspace?.business?.name || t('dashboard.fallbackTitle')}
          </h1>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
            <span>{workspace?.business?.category}</span>
            <span aria-hidden="true">·</span>
            <span>{workspace?.business?.country}</span>
            <span aria-hidden="true">·</span>
            <span>{t('dashboard.liveMetrics')}</span>
            {lastUpdatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {t('dashboard.lastSyncedAt', {
                    time: lastUpdatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                  })}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workspace?.membership?.all_branches_access === 1 && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2"
            >
              <option value="">{t('dashboard.allBranches')}</option>
              {(workspace?.branches || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={toggleAutoSync}
            aria-pressed={autoSyncEnabled}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap ${
              autoSyncEnabled
                ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/50'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            {autoSyncEnabled ? t('dashboard.autoSyncOn') : t('dashboard.autoSyncOff')}
          </button>
          <button
            type="button"
            onClick={() => setCustomizeOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {t('dashboard.customize')}
          </button>
          <button
            type="button"
            onClick={() => loadDashboard({ silent: hasDataRef.current, bypassCache: true })}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {t('dashboard.refresh')}
          </button>
          {hasPermission('pos.sell') && (
            <Link
              to="/app/pos"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap transition-colors"
            >
              {t('dashboard.openPos')}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {customizeOpen && (
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-slate-900 dark:text-white">{t('dashboard.visibleWidgets')}</span>
            {quickWidgetControls.map(([k, label]) => (
              <label key={k} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={widgets[k] !== false}
                  onChange={() => toggleWidget(k)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleDensity}
              className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
            >
              {t('dashboard.densityLabel', { mode: isCompact ? t('dashboard.densityCompact') : t('dashboard.densityComfortable') })}
            </button>
            <Link to="/app/settings" className="text-sky-700 dark:text-sky-400 font-semibold hover:underline">
              {t('dashboard.fullPreferences')}
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadDashboard({ silent: false, bypassCache: true })}
            className="px-2.5 py-1 font-semibold bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
          >
            {t('common.retry')}
          </button>
        </div>
      )}

      {loading && !data ? (
        <DataSkeleton variant="dashboard" />
      ) : (
        <>
          {/* Primary KPI Strip */}
          {widgets.sales_kpis !== false && (
            <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${gridGap} animate-fade-up`}>
              <div className={`bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800`}>
                <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.salesToday')}</div>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {formatMoney(kpis.sales_today, currency)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {t('dashboard.completedSalesCount', { count: kpis.sales_today_count || 0 })}
                </div>
              </div>
              <div className={`bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800`}>
                <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.salesThisMonth')}</div>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {formatMoney(kpis.sales_month, currency)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {t('dashboard.ytdLabel', { amount: formatMoney(kpis.sales_year, currency) })}
                </div>
              </div>
              <div className={`bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800`}>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {kpis.gross_profit !== null ? t('dashboard.netOperatingProfit') : t('dashboard.activeCatalog')}
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {kpis.gross_profit !== null
                    ? formatMoney(kpis.net_operating_profit, currency)
                    : t('dashboard.skusCount', { count: kpis.total_products || 0 })}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {kpis.gross_profit !== null
                    ? t('dashboard.grossProfitLabel', { amount: formatMoney(kpis.gross_profit, currency) })
                    : t('dashboard.registeredCustomersCount', { count: kpis.total_customers || 0 })}
                </div>
              </div>
              <div className={`bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800`}>
                <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.inventoryOrdersAlerts')}</div>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {t('dashboard.alertsCount', { count: (kpis.low_stock_products || 0) + (kpis.out_of_stock_products || 0) })}
                </div>
                <div className="text-xs text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-1 tabular-nums">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {t('dashboard.outAndPending', { out: kpis.out_of_stock_products || 0, pending: kpis.pending_orders || 0 })}
                </div>
              </div>
            </div>
          )}

          {/* Real-Time Branch Overview Cards */}
          {widgets.branch_overview !== false && (
            <BranchOverview
              branchOverview={data?.branch_overview}
              currency={currency}
              loading={loading && !data}
              compact={isCompact}
              onRefresh={() => loadDashboard({ silent: hasDataRef.current, bypassCache: true })}
            />
          )}

          {/* Monthly Revenue & Sales Trends (Recharts Multi-Series Analytics) */}
          {widgets.monthly_trends !== false && (
            <section
              aria-label={t('dashboard.monthlyTrendsTitle')}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className={`${cardPad} flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
                <div>
                  <h2 className="text-sm font-bold text-[#0B192C] dark:text-slate-100">
                    {t('dashboard.monthlyTrendsTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {t('dashboard.monthlyTrendsSubtitle', {
                      months: monthsRange,
                      totalRevenue: formatMoney(kpis.monthly_total_revenue || 0, currency),
                      totalOrders: kpis.monthly_total_orders || 0,
                    })}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setChartMode('revenue_volume')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                        effectiveChartMode === 'revenue_volume'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {t('dashboard.modeRevenueVolume')}
                    </button>
                    {canViewFinance && (
                      <button
                        type="button"
                        onClick={() => setChartMode('financial_mix')}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                          effectiveChartMode === 'financial_mix'
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {t('dashboard.modeFinancialMix')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setChartMode('ticket_trend')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 ${
                        effectiveChartMode === 'ticket_trend'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {t('dashboard.modeTicketTrend')}
                    </button>
                  </div>

                  <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setMonthsRange(6)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        monthsRange === 6
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {t('dashboard.range6Months')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMonthsRange(12)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        monthsRange === 12
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {t('dashboard.range12Months')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Clean Metric Summary Row (Single Surface, Dividers Only) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-slate-100 dark:border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="px-5 py-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('dashboard.salesThisMonth')}</div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatMoney(kpis.sales_month, currency)}
                    </span>
                    {momPct !== null && momPct !== undefined ? (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                          hasPositiveMom ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {hasPositiveMom ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {hasPositiveMom ? '+' : ''}{momPct}%
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('dashboard.momFirstActiveMonth')}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {t('dashboard.momVsLastMonth', { amount: formatMoney(kpis.sales_month_prev || 0, currency) })}
                  </div>
                </div>

                <div className="px-5 py-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('dashboard.monthlyAvgRevenue')}</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                    {formatMoney(kpis.monthly_avg_revenue || 0, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {monthsRange === 6 ? t('dashboard.range6Months') : t('dashboard.range12Months')}
                  </div>
                </div>

                <div className="px-5 py-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('dashboard.avgTicketLabel')}</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                    {formatMoney(kpis.avg_order_value || 0, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {t('dashboard.windowOrdersLabel', { count: kpis.monthly_total_orders || 0 })}
                  </div>
                </div>

                <div className="px-5 py-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('dashboard.peakMonthLabel')}</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                    {kpis.best_month ? formatMoney(kpis.best_month.revenue, currency) : formatMoney(0, currency)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
                    {kpis.best_month
                      ? `${kpis.best_month.label} · ${kpis.best_month.sales_count} ${t('dashboard.transactionsLabel')}`
                      : t('dashboard.noPeakYet')}
                  </div>
                </div>
              </div>

              {/* Chart Plot Area */}
              <div className={`${cardPad}`}>
                {isChartUpdating ? (
                  <div className="h-72 sm:h-80 flex flex-col justify-between space-y-3 py-2">
                    <div className="skeleton-shimmer h-3 w-48 rounded" />
                    <div className="skeleton-shimmer flex-1 w-full rounded-lg" />
                  </div>
                ) : !hasMonthlyData ? (
                  <div className="h-64 flex flex-col items-center justify-center text-center gap-2.5 px-4">
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {t('dashboard.noMonthlySalesYet')}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                      {t('dashboard.completeFirstSaleHint')}
                    </p>
                    {hasPermission('pos.sell') && (
                      <Link
                        to="/app/pos"
                        className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors"
                      >
                        {t('dashboard.openPos')}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                ) : (
                  <div className="h-72 sm:h-80 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <ComposedChart data={monthlyTrends} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="btaRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={revenueColor} stopOpacity={isDark ? 0.28 : 0.2} />
                            <stop offset="95%" stopColor={revenueColor} stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: axisTickColor }}
                          axisLine={{ stroke: gridColor }}
                          tickLine={false}
                        />
                        <YAxis
                          yAxisId="left"
                          tickFormatter={formatCompactAxis}
                          tick={{ fontSize: 11, fill: axisTickColor }}
                          axisLine={false}
                          tickLine={false}
                          width={54}
                        />
                        {effectiveChartMode !== 'financial_mix' && (
                          <YAxis
                            yAxisId="right"
                            orientation="right"
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: axisTickColor }}
                            axisLine={false}
                            tickLine={false}
                            width={38}
                          />
                        )}
                        <Tooltip
                          content={
                            <MonthlyTrendTooltip
                              currency={currency}
                              canViewFinance={canViewFinance}
                              t={t}
                            />
                          }
                        />
                        <Legend
                          wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                        />

                        {effectiveChartMode === 'revenue_volume' && (
                          <>
                            <Area
                              yAxisId="left"
                              type="monotone"
                              dataKey="revenue"
                              name={`${t('dashboard.seriesRevenue')} (${currency})`}
                              stroke={revenueColor}
                              strokeWidth={2.25}
                              fill="url(#btaRevenueGrad)"
                              activeDot={{ r: 5 }}
                            />
                            <Line
                              yAxisId="right"
                              type="monotone"
                              dataKey="sales_count"
                              name={t('dashboard.seriesSalesCount')}
                              stroke={ordersColor}
                              strokeWidth={2.25}
                              dot={{ r: 3, fill: ordersColor }}
                              activeDot={{ r: 5 }}
                            />
                          </>
                        )}

                        {effectiveChartMode === 'financial_mix' && (
                          <>
                            <Bar
                              yAxisId="left"
                              dataKey="revenue"
                              name={`${t('dashboard.seriesRevenue')} (${currency})`}
                              fill={revenueColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={32}
                            />
                            <Bar
                              yAxisId="left"
                              dataKey="expenses"
                              name={`${t('dashboard.seriesExpenses')} (${currency})`}
                              fill={expensesColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={32}
                            />
                            <Line
                              yAxisId="left"
                              type="monotone"
                              dataKey="profit"
                              name={`${t('dashboard.seriesNetProfit')} (${currency})`}
                              stroke={profitColor}
                              strokeWidth={2.25}
                              dot={{ r: 3, fill: profitColor }}
                              activeDot={{ r: 5 }}
                            />
                          </>
                        )}

                        {effectiveChartMode === 'ticket_trend' && (
                          <>
                            <Bar
                              yAxisId="left"
                              dataKey="avg_order_value"
                              name={`${t('dashboard.seriesAvgTicket')} (${currency})`}
                              fill={revenueColor}
                              radius={[4, 4, 0, 0]}
                              maxBarSize={36}
                            />
                            <Line
                              yAxisId="right"
                              type="monotone"
                              dataKey="sales_count"
                              name={t('dashboard.seriesSalesCount')}
                              stroke={profitColor}
                              strokeWidth={2.25}
                              dot={{ r: 3, fill: profitColor }}
                              activeDot={{ r: 5 }}
                            />
                          </>
                        )}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Payroll Summary Strip (Authorized Payroll Roles) */}
          {kpis.payroll && widgets.payroll_summary !== false && (
            <div className="bg-white dark:bg-slate-900 px-5 py-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{t('dashboard.payrollOverview')}</div>
                  <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {t('dashboard.payrollStats', {
                      employees: kpis.payroll.configured_employees,
                      due: kpis.payroll.due_count,
                      pending: kpis.payroll.pending_count,
                      paid: kpis.payroll.paid_count,
                    })}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('dashboard.availableBalance')}</div>
                  <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(kpis.payroll.available_balance, currency)}
                  </div>
                </div>
                <Link
                  to="/app/payroll"
                  className="px-3 py-1.5 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap"
                >
                  {t('dashboard.openPayroll')}
                </Link>
              </div>
            </div>
          )}

          {/* Financial Secondary Strip (Authorized roles only) */}
          {canViewFinance && widgets.finance_summary !== false && (
            <div className={`grid grid-cols-2 lg:grid-cols-4 ${gridGap}`}>
              <div className="bg-white dark:bg-slate-900 px-5 py-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.approvedExpenses')}</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">{formatMoney(kpis.total_expenses, currency)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 px-5 py-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.customerReceivables')}</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">{formatMoney(kpis.outstanding_customer_balances, currency)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 px-5 py-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.supplierBalances')}</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">{formatMoney(kpis.supplier_balances, currency)}</div>
              </div>
              <div className="bg-white dark:bg-slate-900 px-5 py-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.totalCustomers')}</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">{kpis.total_customers || 0}</div>
              </div>
            </div>
          )}

          {/* Daily Chart & Best-Selling Products Row */}
          {(widgets.daily_chart !== false || widgets.top_products !== false) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {widgets.daily_chart !== false && (
                <div className={`${widgets.top_products !== false ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800 space-y-4`}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('dashboard.dailySalesRevenue')}</h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.last14Days')}</span>
                  </div>
                  <div className="h-64 min-w-0">
                    {(charts.daily_sales || []).length === 0 ? (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400 dark:text-slate-500">
                        {t('dashboard.completeSaleToPopulate')}
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <BarChart data={charts.daily_sales}>
                          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                          <XAxis
                            dataKey="day"
                            tick={{ fontSize: 11, fill: axisTickColor }}
                            axisLine={{ stroke: gridColor }}
                            tickLine={false}
                          />
                          <YAxis
                            tickFormatter={formatCompactAxis}
                            tick={{ fontSize: 11, fill: axisTickColor }}
                            axisLine={false}
                            tickLine={false}
                            width={52}
                          />
                          <Tooltip content={<DailySalesTooltip currency={currency} t={t} />} />
                          <Bar dataKey="revenue" fill={isDark ? '#38BDF8' : '#0B192C'} radius={[4, 4, 0, 0]} maxBarSize={36} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              )}

              {widgets.top_products !== false && (
                <div className={`${widgets.daily_chart !== false ? 'lg:col-span-4' : 'lg:col-span-12'} bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 overflow-hidden`}>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('dashboard.bestSellingProducts')}</h2>
                  {topProductsBox.totalCount === 0 ? (
                    <div className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">{t('dashboard.noSalesRecorded')}</div>
                  ) : (
                    <>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {topProductsBox.visibleItems.map((p, idx) => (
                          <div key={idx} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{p.product_name}</div>
                              <div className="text-slate-500 dark:text-slate-400 tabular-nums">{t('dashboard.unitsSold', { count: p.qty })}</div>
                            </div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                              {formatMoney(p.revenue, currency)}
                            </div>
                          </div>
                        ))}
                      </div>
                      <ViewMoreFooter
                        totalCount={topProductsBox.totalCount}
                        visibleCount={topProductsBox.visibleCount}
                        initialLimit={5}
                        expanded={topProductsBox.expanded}
                        onToggle={topProductsBox.toggleExpanded}
                        className="-mx-5 -mb-5 mt-2"
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Branch Performance & Recent Audit Activity */}
          {(widgets.branch_performance !== false || widgets.audit_activity !== false) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {widgets.branch_performance !== false && (
                <div className={`bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 overflow-hidden`}>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('dashboard.salesByBranch')}</h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {branchSalesBox.visibleItems.map((b, idx) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{b.branch_name}</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{formatMoney(b.revenue, currency)}</span>
                      </div>
                    ))}
                  </div>
                  <ViewMoreFooter
                    totalCount={branchSalesBox.totalCount}
                    visibleCount={branchSalesBox.visibleCount}
                    initialLimit={5}
                    expanded={branchSalesBox.expanded}
                    onToggle={branchSalesBox.toggleExpanded}
                    className="-mx-5 -mb-5"
                  />
                </div>
              )}

              {widgets.audit_activity !== false && (
                <div className={`bg-white dark:bg-slate-900 ${cardPad} rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 overflow-hidden`}>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('dashboard.recentAuditActivity')}</h2>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activitiesBox.visibleItems.map((act) => (
                      <div key={act.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <UserAvatar src={act.user_avatar} name={act.user_name || t('dashboard.systemUser')} size="xs" />
                          <div className="min-w-0 truncate">
                            <span className="font-medium text-slate-900 dark:text-slate-100">{act.action}</span>
                            <span className="text-slate-500 dark:text-slate-400"> · {act.user_name || t('dashboard.systemUser')}</span>
                          </div>
                        </div>
                        <span className="text-slate-400 dark:text-slate-500 tabular-nums shrink-0">{formatDateTime(act.created_at)}</span>
                      </div>
                    ))}
                  </div>
                  <ViewMoreFooter
                    totalCount={activitiesBox.totalCount}
                    visibleCount={activitiesBox.visibleCount}
                    initialLimit={5}
                    expanded={activitiesBox.expanded}
                    onToggle={activitiesBox.toggleExpanded}
                    className="-mx-5 -mb-5"
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
