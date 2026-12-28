import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Clock,
  GitBranch,
  MapPin,
  RefreshCw,
  ShoppingBag,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../context/ThemeContext.jsx';
import { api, invalidateApiCache } from '../services/api.js';
import { formatDate, formatMoney } from '../utils/format.js';
import { useExpandableList } from '../utils/listOrder.js';
import ViewMoreFooter from './ViewMoreFooter.jsx';
import DataSkeleton from './DataSkeleton.jsx';
import TiltCard from './TiltCard.jsx';

function toUtcIsoDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOverviewDateRange(preset, customFrom, customTo) {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayStr = toUtcIsoDate(todayUtc);
  if (preset === 'yesterday') {
    const y = new Date(todayUtc);
    y.setUTCDate(y.getUTCDate() - 1);
    const yStr = toUtcIsoDate(y);
    return { from: yStr, to: yStr };
  }
  if (preset === '7d') {
    const start = new Date(todayUtc);
    start.setUTCDate(start.getUTCDate() - 6);
    return { from: toUtcIsoDate(start), to: todayStr };
  }
  if (preset === '30d') {
    const start = new Date(todayUtc);
    start.setUTCDate(start.getUTCDate() - 29);
    return { from: toUtcIsoDate(start), to: todayStr };
  }
  if (preset === 'custom') {
    let from = customFrom || todayStr;
    let to = customTo || customFrom || todayStr;
    if (from > to) {
      const tmp = from;
      from = to;
      to = tmp;
    }
    return { from, to };
  }
  return { from: todayStr, to: todayStr };
}

function formatCompactAxis(value) {
  const num = Number(value || 0);
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(num / 1_000).toFixed(0)}K`;
  return String(Math.round(num));
}

function BranchSalesTooltip({ active, payload, currency, t, periodSalesLabel }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3.5 py-2.5 shadow-lg text-xs space-y-1.5 min-w-[190px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-1">
        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">{row.fullName}</span>
        <span
          className={`text-[10px] font-semibold shrink-0 ${
            row.shiftActive
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {row.shiftActive ? t('branchOverview.shiftStatusActive') : t('branchOverview.shiftStatusIdle')}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{periodSalesLabel || t('branchOverview.dailySales')}</span>
        <span className="font-bold text-sky-700 dark:text-sky-400 tabular-nums">
          {formatMoney(row.dailySales, currency)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{t('branchOverview.txLabel')}</span>
        <span className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
          {row.txCount}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-slate-400">{t('branchOverview.lowStockCount')}</span>
        <span
          className={`font-medium tabular-nums ${
            row.lowStockCount > 0
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {row.lowStockCount}
        </span>
      </div>
    </div>
  );
}

function parseUtcTimestamp(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  const iso = s.includes('T')
    ? s
    : `${s.replace(' ', 'T')}${s.endsWith('Z') ? '' : 'Z'}`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatShiftDuration(openedAt, nowMs) {
  const dt = parseUtcTimestamp(openedAt);
  if (!dt) return '—';
  const diffMin = Math.max(0, Math.floor((nowMs - dt.getTime()) / 60_000));
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

export default function BranchOverview({
  branchOverview,
  currency = 'RWF',
  loading = false,
  onRefresh,
  compact = false,
}) {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme() || {};
  const isDark = resolvedTheme === 'dark';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';
  const [filterMode, setFilterMode] = useState('all');
  const [datePreset, setDatePreset] = useState('today');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [rangedOverview, setRangedOverview] = useState(null);
  const [rangeLoading, setRangeLoading] = useState(false);
  const [rangeError, setRangeError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const fetchDateRange = useMemo(
    () => getOverviewDateRange(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo]
  );

  const isCustomRangeActive = datePreset !== 'today';

  useEffect(() => {
    if (!isCustomRangeActive) {
      setRangedOverview(null);
      setRangeError('');
      setRangeLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setRangeLoading(true);
    setRangeError('');
    api
      .get('/branches/overview', {
        params: { date_from: fetchDateRange.from, date_to: fetchDateRange.to },
        signal: controller.signal,
      })
      .then((res) => {
        setRangedOverview(res.data || null);
      })
      .catch((err) => {
        if (!err?.isCanceled) setRangeError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setRangeLoading(false);
      });
    return () => controller.abort();
  }, [isCustomRangeActive, fetchDateRange.from, fetchDateRange.to]);

  const handleRefreshClick = async () => {
    if (isCustomRangeActive) {
      setRangeLoading(true);
      setRangeError('');
      try {
        invalidateApiCache('/branches/overview');
        const res = await api.get('/branches/overview', {
          params: { date_from: fetchDateRange.from, date_to: fetchDateRange.to },
        });
        setRangedOverview(res.data || null);
      } catch (err) {
        if (!err?.isCanceled) setRangeError(err.message);
      } finally {
        setRangeLoading(false);
      }
      return;
    }
    if (onRefresh) onRefresh();
  };

  const activeOverview = isCustomRangeActive && rangedOverview ? rangedOverview : branchOverview;
  const branches = activeOverview?.branches || [];
  const summary = activeOverview?.summary || {};
  const activePeriodLabel =
    datePreset === 'today'
      ? t('branchOverview.todayLabel')
      : datePreset === 'yesterday'
        ? t('branchOverview.presetYesterday')
        : datePreset === '7d'
          ? t('branchOverview.preset7d')
          : datePreset === '30d'
            ? t('branchOverview.preset30d')
            : fetchDateRange.from === fetchDateRange.to
              ? formatDate(`${fetchDateRange.from}T00:00:00Z`)
              : `${formatDate(`${fetchDateRange.from}T00:00:00Z`)} – ${formatDate(`${fetchDateRange.to}T00:00:00Z`)}`;
  const datePresets = [
    { id: 'today', label: t('branchOverview.presetToday') },
    { id: 'yesterday', label: t('branchOverview.presetYesterday') },
    { id: '7d', label: t('branchOverview.preset7d') },
    { id: '30d', label: t('branchOverview.preset30d') },
    { id: 'custom', label: t('branchOverview.presetCustom') },
  ];

  const filteredBranches = useMemo(() => {
    if (filterMode === 'active_shifts') {
      return branches.filter((b) => b.shift_status === 'active');
    }
    if (filterMode === 'low_stock') {
      return branches.filter((b) => Number(b.low_stock_count || 0) > 0);
    }
    return branches;
  }, [branches, filterMode]);

  const branchChartData = useMemo(() => {
    return [...filteredBranches]
      .sort((a, b) => Number(b.daily_sales || 0) - Number(a.daily_sales || 0))
      .slice(0, 12)
      .map((b) => {
        const rawName = String(b.name || b.code || '');
        const label = rawName.length > 16 ? `${rawName.slice(0, 15)}…` : rawName;
        return {
          id: b.id,
          label,
          fullName: rawName,
          dailySales: Number(b.daily_sales || 0),
          txCount: Number(b.daily_sales_count || 0),
          lowStockCount: Number(b.low_stock_count || 0),
          shiftActive: b.shift_status === 'active',
        };
      });
  }, [filteredBranches]);

  const branchesBox = useExpandableList(filteredBranches, {
    initialLimit: 6,
    sortNewest: false,
  });

  if (loading && branches.length === 0) {
    return (
      <section aria-label={t('branchOverview.title')} className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-5 w-48 rounded skeleton-shimmer" />
          <div className="h-8 w-56 rounded-lg skeleton-shimmer" />
        </div>
        <DataSkeleton variant="cards" count={3} columns={3} />
      </section>
    );
  }

  return (
    <section
      aria-label={t('branchOverview.title')}
      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
    >
      {/* Header & Real-time Summary Metrics Strip */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
              <h2 className="text-base font-bold text-[#0B192C] dark:text-white">
                {t('branchOverview.title')}
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                {t('branchOverview.liveLabel')}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('branchOverview.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label={t('branchOverview.filterAria')}
              className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            >
              {[
                { key: 'all', label: t('branchOverview.filterAll', { count: branches.length }) },
                { key: 'active_shifts', label: t('branchOverview.filterActiveShifts') },
                { key: 'low_stock', label: t('branchOverview.filterLowStock') },
              ].map((tab) => {
                const selected = filterMode === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setFilterMode(tab.key)}
                    className={`px-2.5 py-1.5 font-semibold rounded-md transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleRefreshClick}
              disabled={rangeLoading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rangeLoading ? 'animate-spin' : ''}`} />
              <span>{t('dashboard.refresh')}</span>
            </button>
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
            <div
              role="tablist"
              aria-label={t('branchOverview.dateFilterAria')}
              className="inline-flex flex-wrap p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]"
            >
              {datePresets.map((preset) => {
                const selected = datePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      if (preset.id === 'custom' && !customFrom && !customTo) {
                        const today = getOverviewDateRange('today').from;
                        setCustomFrom(today);
                        setCustomTo(today);
                      }
                      setDatePreset(preset.id);
                    }}
                    className={`px-2 py-1 font-medium rounded-md transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {datePreset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="date"
                  aria-label={t('messages.dateFrom')}
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <span className="text-slate-400 dark:text-slate-500 text-[11px]">→</span>
                <input
                  type="date"
                  aria-label={t('messages.dateTo')}
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {activePeriodLabel}
          </span>
        </div>

        {rangeError && (
          <div className="p-2.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
            {rangeError}
          </div>
        )}

        {/* Summary KPI Strip across all accessible branches */}
        <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 transition-opacity ${rangeLoading ? 'opacity-70' : 'opacity-100'}`}>
          <div
            className="card-entrance px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-500/40"
            style={{ '--enter-delay': '0ms' }}
          >
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {datePreset === 'today' ? t('branchOverview.totalDailySales') : t('branchOverview.totalPeriodSales')}
              </div>
              <div className="text-lg font-bold text-[#0B192C] dark:text-white tabular-nums mt-0.5">
                {formatMoney(summary.total_daily_sales || 0, currency)}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                {datePreset === 'today'
                  ? t('branchOverview.txCount', { count: summary.total_daily_sales_count || 0 })
                  : t('branchOverview.txCountPeriod', { count: summary.total_daily_sales_count || 0 })}
              </div>
              <div>{activePeriodLabel}</div>
            </div>
          </div>

          <div
            className="card-entrance px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-500/40"
            style={{ '--enter-delay': '60ms' }}
          >
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('branchOverview.totalLowStock')}
              </div>
              <div
                className={`text-lg font-bold tabular-nums mt-0.5 ${
                  Number(summary.total_low_stock || 0) > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {summary.total_low_stock || 0}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                {t('branchOverview.branchesMonitored', { count: summary.total_branches || 0 })}
              </div>
              <div>{t('branchOverview.reorderThreshold')}</div>
            </div>
          </div>

          <div
            className="card-entrance px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-500/40"
            style={{ '--enter-delay': '120ms' }}
          >
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('branchOverview.activeCashierShifts')}
              </div>
              <div className="text-lg font-bold text-[#0B192C] dark:text-white tabular-nums mt-0.5">
                {summary.active_cashiers_count || 0}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                {t('branchOverview.branchesActive', {
                  active: summary.branches_with_active_shift || 0,
                  total: summary.total_branches || 0,
                })}
              </div>
              <div>{t('branchOverview.liveRegisters')}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Recharts Daily Sales Comparison Bar Chart */}
      {branchChartData.length > 0 && (
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
              <h3 className="text-xs sm:text-sm font-semibold text-[#0B192C] dark:text-white">
                {datePreset === 'today' ? t('branchOverview.chartTitle') : t('branchOverview.chartTitlePeriod')}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: isDark ? '#38BDF8' : '#0284C7' }}
                  aria-hidden="true"
                />
                <span>{t('branchOverview.chartLegendActive')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: isDark ? '#475569' : '#94A3B8' }}
                  aria-hidden="true"
                />
                <span>{t('branchOverview.chartLegendIdle')}</span>
              </span>
            </div>
          </div>

          <div className="h-56 sm:h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={branchChartData}
                margin={{ top: 8, right: 12, left: -8, bottom: branchChartData.length > 4 ? 18 : 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  axisLine={{ stroke: gridColor }}
                  tickLine={false}
                  interval={0}
                  angle={branchChartData.length > 4 ? -18 : 0}
                  textAnchor={branchChartData.length > 4 ? 'end' : 'middle'}
                  height={branchChartData.length > 4 ? 46 : 28}
                />
                <YAxis
                  tickFormatter={formatCompactAxis}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(56,189,248,0.08)' : 'rgba(2,132,199,0.06)' }}
                  content={
                    <BranchSalesTooltip
                      currency={currency}
                      t={t}
                      periodSalesLabel={datePreset === 'today' ? t('branchOverview.dailySales') : t('branchOverview.periodSales')}
                    />
                  }
                />
                <Bar dataKey="dailySales" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {branchChartData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.shiftActive
                          ? isDark
                            ? '#38BDF8'
                            : '#0284C7'
                          : isDark
                            ? '#475569'
                            : '#94A3B8'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Card Grid */}
      <div className={compact ? 'p-4' : 'p-5'}>
        {branchesBox.totalCount === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <p>{t('branchOverview.emptyFiltered')}</p>
            {filterMode !== 'all' && (
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className="px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t('common.clearFilters')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {branchesBox.visibleItems.map((b, idx) => {
              const isShiftActive = b.shift_status === 'active';
              const lowCount = Number(b.low_stock_count || 0);
              const outCount = Number(b.out_of_stock_count || 0);
              const cashiers = Array.isArray(b.active_shift_cashiers) ? b.active_shift_cashiers : [];
              const primaryCashier = cashiers[0] || null;

              return (
                <TiltCard
                  as="article"
                  key={b.id}
                  enterIndex={idx}
                  maxTilt={5}
                  className="bg-slate-50/70 dark:bg-slate-950/70 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between space-y-4 hover:border-sky-500/40"
                >
                  {/* Branch Identity */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-mono font-semibold text-sky-700 dark:text-sky-400">
                        {b.code}
                        {b.is_main ? ` · ${t('branches.hqBadge')}` : ''}
                      </div>
                      <div
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                          isShiftActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isShiftActive ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                        <span>
                          {isShiftActive
                            ? t('branchOverview.shiftStatusActive')
                            : t('branchOverview.shiftStatusIdle')}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-[#0B192C] dark:text-white leading-snug">
                      {b.name}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{b.district || b.province}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {b.manager_name || t('branches.unassigned')}
                      </span>
                    </div>
                  </div>

                  {/* Core 3 Real-Time Metrics */}
                  <div className="grid grid-cols-1 xs:grid-cols-2 gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <ShoppingBag className="w-3 h-3 shrink-0" />
                        <span>{datePreset === 'today' ? t('branchOverview.dailySales') : t('branchOverview.periodSales')}</span>
                      </div>
                      <div className="text-base font-bold text-[#0B192C] dark:text-slate-100 tabular-nums mt-0.5">
                        {formatMoney(b.daily_sales || 0, currency)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {datePreset === 'today'
                          ? t('branchOverview.txCount', { count: b.daily_sales_count || 0 })
                          : t('branchOverview.txCountPeriod', { count: b.daily_sales_count || 0 })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <AlertTriangle
                          className={`w-3 h-3 shrink-0 ${
                            lowCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        />
                        <span>{t('branchOverview.lowStockCount')}</span>
                      </div>
                      <div
                        className={`text-base font-bold tabular-nums mt-0.5 ${
                          lowCount > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {lowCount}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {lowCount === 0
                          ? t('branchOverview.allStocked', { total: b.total_products || 0 })
                          : t('branchOverview.outOfTotal', { out: outCount, total: b.total_products || 0 })}
                      </div>
                    </div>
                  </div>

                  {/* Active Cashier Shift Details */}
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 shrink-0" />
                        <span>{t('branchOverview.cashierShiftLabel')}</span>
                      </span>
                      <span className="tabular-nums">
                        {t('branchOverview.staffRatio', {
                          active: b.active_cashier_count || 0,
                          staff: b.staff_count || 0,
                        })}
                      </span>
                    </div>

                    {isShiftActive && primaryCashier ? (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {primaryCashier.name || primaryCashier.cashier_name}
                          {cashiers.length > 1 ? ` +${cashiers.length - 1}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium tabular-nums shrink-0">
                          <Clock className="w-3 h-3" />
                          <span>{formatShiftDuration(primaryCashier.opened_at, nowMs)}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('branchOverview.noOpenRegister')}
                      </div>
                    )}
                  </div>

                  {/* Quick Actions Footer */}
                  <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <Link
                      to="/app/pos"
                      className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                    >
                      <span>{t('branchOverview.openPosLink')}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      to="/app/inventory"
                      className="font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline"
                    >
                      {t('branchOverview.checkStockLink')}
                    </Link>
                  </div>
                </TiltCard>
              );
            })}
          </div>
        )}
      </div>

      <ViewMoreFooter
        visibleCount={branchesBox.visibleCount}
        totalCount={branchesBox.totalCount}
        initialLimit={6}
        expanded={branchesBox.expanded}
        onToggle={branchesBox.toggleExpanded}
      />
    </section>
  );
}
