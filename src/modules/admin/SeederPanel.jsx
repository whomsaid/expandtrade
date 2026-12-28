import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  KeyRound,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { api } from '../../services/api.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import DataSkeleton from '../../components/DataSkeleton.jsx';
import ViewMoreFooter from '../../components/ViewMoreFooter.jsx';
import { useExpandableList } from '../../utils/listOrder.js';
import { formatDateTime } from '../../utils/format.js';

const PACK_ITEMS = [
  {
    key: 'businesses_catalog',
    titleKey: 'superAdmin.seederPackBusinessesTitle',
    descKey: 'superAdmin.seederPackBusinessesDesc',
  },
  {
    key: 'team_accounts',
    titleKey: 'superAdmin.seederPackAccountsTitle',
    descKey: 'superAdmin.seederPackAccountsDesc',
  },
  {
    key: 'commerce_finance',
    titleKey: 'superAdmin.seederPackCommerceTitle',
    descKey: 'superAdmin.seederPackCommerceDesc',
  },
  {
    key: 'recruitment',
    titleKey: 'superAdmin.seederPackRecruitmentTitle',
    descKey: 'superAdmin.seederPackRecruitmentDesc',
  },
  {
    key: 'support_inquiries',
    titleKey: 'superAdmin.seederPackSupportTitle',
    descKey: 'superAdmin.seederPackSupportDesc',
  },
];

export default function SeederPanel({ onNotify, onError, onOpenWorkspace, onMutated }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [packs, setPacks] = useState({
    businesses_catalog: true,
    team_accounts: true,
    commerce_finance: true,
    recruitment: true,
    support_inquiries: true,
  });

  const loadStatus = useCallback(async (signal) => {
    const reqConfig = signal instanceof AbortSignal ? { signal } : undefined;
    try {
      const res = await api.get('/admin/seeder', reqConfig);
      if (signal?.aborted) return;
      setStatus(res.data);
      if (res.data?.packs) {
        setPacks((prev) => ({ ...prev, ...res.data.packs }));
      }
    } catch (err) {
      if (!err?.isCanceled && onError) {
        onError(err.message);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    const controller = new AbortController();
    loadStatus(controller.signal);
    return () => controller.abort();
  }, [loadStatus]);

  const handleCopy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      onError?.('Clipboard copy is unavailable in this browser.');
    }
  };

  const handleRunSeeder = async (mode) => {
    if (busyAction) return;
    setBusyAction(mode);
    onError?.('');
    try {
      const res = await api.post('/admin/seeder/run', { mode, packs });
      if (res.data?.status) setStatus(res.data.status);
      setConfirmPurge(false);
      onNotify?.(res.data?.message || t('superAdmin.seederRunSuccess'));
      await onMutated?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handlePurge = async () => {
    if (busyAction) return;
    setBusyAction('purge');
    onError?.('');
    try {
      const res = await api.post('/admin/seeder/purge');
      if (res.data?.status) setStatus(res.data.status);
      setConfirmPurge(false);
      onNotify?.(res.data?.message || t('superAdmin.seederPurgeSuccess'));
      await onMutated?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleAutoBootstrap = async (nextVal) => {
    if (busyAction) return;
    setBusyAction('config');
    onError?.('');
    try {
      const res = await api.patch('/admin/seeder/config', {
        auto_bootstrap: nextVal,
        packs,
      });
      if (res.data?.status) setStatus(res.data.status);
      onNotify?.(res.data?.message || t('superAdmin.seederConfigSaved'));
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const accountsBox = useExpandableList(status?.test_accounts || [], { initialLimit: 6, sortNewest: false });
  const businessesBox = useExpandableList(status?.seeded_businesses || [], { initialLimit: 4, sortNewest: false });

  if (loading && !status) {
    return <DataSkeleton variant="diagnostics" label={t('superAdmin.seederLoading')} />;
  }

  const counts = status?.counts || {};
  const isSeeded = status?.state === 'seeded';

  return (
    <div className="space-y-6">
      {/* Control Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Database className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <h2 className="text-sm font-bold text-[#0B192C] dark:text-slate-100">
                {t('superAdmin.seederHeading')}
              </h2>
              <StatusBadge status={isSeeded ? 'active' : 'suspended'} />
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {isSeeded
                  ? t('superAdmin.seederStateSeeded')
                  : status?.state === 'purged'
                    ? t('superAdmin.seederStatePurged')
                    : t('superAdmin.seederStateEmpty')}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('superAdmin.seederDesc')}
            </p>
            {status?.last_run_at && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {t('superAdmin.seederLastRun', {
                  date: formatDateTime(status.last_run_at),
                  actor: status.last_run_by || 'Super Admin',
                })}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleRunSeeder('seed')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {busyAction === 'seed'
                ? t('superAdmin.seederRunningBtn')
                : isSeeded
                  ? t('superAdmin.seederTopUpBtn')
                  : t('superAdmin.seederSeedNowBtn')}
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleRunSeeder('reseed')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {busyAction === 'reseed' ? t('superAdmin.seederRunningBtn') : t('superAdmin.seederResetReseedBtn')}
            </button>
            {!confirmPurge ? (
              <button
                type="button"
                disabled={Boolean(busyAction) || (!counts.businesses && !counts.users)}
                onClick={() => setConfirmPurge(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t('superAdmin.seederPurgeBtn')}
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 rounded-lg p-1">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handlePurge}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded disabled:opacity-50"
                >
                  {busyAction === 'purge' ? t('common.saving') : t('superAdmin.seederConfirmPurgeBtn')}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setConfirmPurge(false)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:underline"
                >
                  {t('common.cancel')}
                </button>
              </div>
            )}
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => loadStatus()}
              aria-label={t('common.refresh')}
              className="p-2 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Auto-bootstrap & Selective Packs */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
          <label className="flex items-center gap-2.5 font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              disabled={busyAction === 'config'}
              checked={Boolean(status?.auto_bootstrap)}
              onChange={(e) => handleToggleAutoBootstrap(e.target.checked)}
            />
            <span>{t('superAdmin.seederAutoBootstrapLabel')}</span>
          </label>

          <div>
            <div className="font-semibold text-slate-800 dark:text-slate-200 mb-2">
              {t('superAdmin.seederPacksTitle')}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {PACK_ITEMS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={Boolean(packs[item.key])}
                    onChange={(e) => setPacks((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{t(item.titleKey)}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t(item.descKey)}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Seeded Dataset KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
        {[
          [t('superAdmin.seederKpiBusinesses'), counts.businesses || 0],
          [t('superAdmin.seederKpiUsers'), counts.users || 0],
          [t('superAdmin.seederKpiProducts'), counts.products || 0],
          [t('superAdmin.seederKpiSales'), counts.sales || 0],
          [t('superAdmin.seederKpiOrders'), counts.orders || 0],
          [t('superAdmin.seederKpiVacancies'), counts.vacancies || 0],
          [t('superAdmin.seederKpiSupport'), (counts.tickets || 0) + (counts.inquiries || 0)],
        ].map(([label, val]) => (
          <div key={label} className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
            <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">{val}</div>
          </div>
        ))}
      </div>

      {/* Seeded Businesses Quick Governance */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('superAdmin.seederBusinessesTitle', { count: businessesBox.totalCount })}
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">SEED-*</span>
        </div>
        {businessesBox.totalCount === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            {t('superAdmin.seederNoBusinesses')}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">{t('superAdmin.colBusiness')}</th>
                    <th className="py-2.5 px-4 font-semibold">{t('superAdmin.colBranchesStaff')}</th>
                    <th className="py-2.5 px-4 font-semibold text-right">{t('superAdmin.seederKpiProducts')}</th>
                    <th className="py-2.5 px-4 font-semibold text-right">{t('superAdmin.seederKpiSales')}</th>
                    <th className="py-2.5 px-4 font-semibold">{t('common.status')}</th>
                    <th className="py-2.5 px-4 font-semibold text-right">{t('superAdmin.colGovernance')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {businessesBox.visibleItems.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{b.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{b.business_code}</span> · {b.category} · {b.district}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-slate-700 dark:text-slate-300">
                        {b.branch_count} / {b.staff_count}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">{b.product_count}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">{b.sales_count}</td>
                      <td className="py-2.5 px-4"><StatusBadge status={b.status} /></td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenWorkspace?.(b)}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {t('superAdmin.openWorkspace')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ViewMoreFooter
              totalCount={businessesBox.totalCount}
              visibleCount={businessesBox.visibleCount}
              initialLimit={4}
              expanded={businessesBox.expanded}
              onToggle={businessesBox.toggleExpanded}
            />
          </>
        )}
      </div>

      {/* Test Login Credentials Directory */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('superAdmin.seederAccountsTitle', { count: accountsBox.totalCount })}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('superAdmin.seederAccountsDesc')}
            </p>
          </div>
          {status?.default_password && (
            <button
              type="button"
              onClick={() => handleCopy('default-pw', status.default_password)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 self-start sm:self-auto"
            >
              <KeyRound className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>{t('superAdmin.seederPasswordLabel')}: {status.default_password}</span>
              {copiedKey === 'default-pw' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 opacity-70" />}
            </button>
          )}
        </div>
        {accountsBox.totalCount === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
            {t('superAdmin.seederNoAccounts')}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">{t('superAdmin.colUser')}</th>
                    <th className="py-2.5 px-4 font-semibold">{t('superAdmin.colAccountCategory')}</th>
                    <th className="py-2.5 px-4 font-semibold">{t('superAdmin.colBusiness')}</th>
                    <th className="py-2.5 px-4 font-semibold">{t('common.status')}</th>
                    <th className="py-2.5 px-4 font-semibold text-right">{t('superAdmin.seederCopyLogin')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {accountsBox.visibleItems.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{u.full_name}</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                        <div className="font-medium">{u.role_label}</div>
                        {u.job_title && <div className="text-[11px] text-slate-500 dark:text-slate-400">{u.job_title}</div>}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                        {u.business_name || t('superAdmin.catCustomer')}
                      </td>
                      <td className="py-2.5 px-4"><StatusBadge status={u.is_active ? 'active' : 'suspended'} /></td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleCopy(`user-${u.id}`, u.email)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                        >
                          {copiedKey === `user-${u.id}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          {copiedKey === `user-${u.id}` ? t('common.copied') : t('superAdmin.seederCopyEmailBtn')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ViewMoreFooter
              totalCount={accountsBox.totalCount}
              visibleCount={accountsBox.visibleCount}
              initialLimit={6}
              expanded={accountsBox.expanded}
              onToggle={accountsBox.toggleExpanded}
            />
          </>
        )}
      </div>
    </div>
  );
}
