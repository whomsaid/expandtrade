import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Search } from 'lucide-react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import UserAvatar from '../../components/UserAvatar.jsx';
import WhatsAppContactButton from '../../components/WhatsAppContactButton.jsx';
import ViewMoreFooter from '../../components/ViewMoreFooter.jsx';
import DataSkeleton from '../../components/DataSkeleton.jsx';
import { formatDateTime, formatMoney } from '../../utils/format.js';
import { useExpandableList } from '../../utils/listOrder.js';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents.js';

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'ready_for_collection',
  'out_for_delivery',
  'completed',
  'cancelled',
];

export default function OrdersPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { activeBusinessId, workspace, hasPermission } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [products, setProducts] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ customer_name: '', customer_phone: '+250', delivery_address: '', product_id: '', quantity: '1', notes: '' });
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = workspace?.business?.currency_code || 'RWF';

  const loadOrders = useCallback(async (signal, opts = {}) => {
    const silent = Boolean(opts?.silent);
    if (!activeBusinessId) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const reqConfig = signal instanceof AbortSignal ? { signal } : {};
      const [ordRes, prodRes] = await Promise.all([
        api.get('/orders', reqConfig),
        api.get('/products', reqConfig),
      ]);
      setOrders(ordRes.data.orders || []);
      setProducts(prodRes.data.products || []);
      setError('');
    } catch (err) {
      if (!err.isCanceled && !silent) setError(err.message);
    } finally {
      if (!signal?.aborted && !silent) setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  useEffect(() => {
    const ctrl = new AbortController();
    loadOrders(ctrl.signal);
    return () => ctrl.abort();
  }, [loadOrders]);

  useRealtimeEvents(
    ['order:updated', 'inventory:updated'],
    () => loadOrders(undefined, { silent: true }),
    { enabled: Boolean(activeBusinessId), debounceMs: 250 }
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.order_number?.toLowerCase().includes(q) ||
        o.customer_name?.toLowerCase().includes(q) ||
        o.customer_phone?.toLowerCase().includes(q) ||
        o.delivery_address?.toLowerCase().includes(q)
    );
  }, [orders, search]);

  const ordersBox = useExpandableList(filteredOrders, { initialLimit: 6, sortNewest: true });

  const handleCreate = async (e) => {
    e.preventDefault();
    if (saving) return;
    setModalError('');
    setSaving(true);
    try {
      await api.post('/orders', {
        customer_name: form.customer_name,
        customer_phone: form.customer_phone,
        delivery_address: form.delivery_address,
        notes: form.notes,
        items: [{ product_id: Number(form.product_id), quantity: Number(form.quantity) }],
      });
      setShowCreate(false);
      await loadOrders();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, order_status) => {
    try {
      await api.patch(`/orders/${id}/status`, { order_status });
      await loadOrders();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0B192C] dark:text-slate-100">{t('orders.title')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('orders.subtitle')}</p>
        </div>
        {hasPermission('orders.manage') && (
          <button
            type="button"
            data-shortcut-new="true"
            onClick={() => {
              setModalError('');
              setForm({ customer_name: '', customer_phone: '+250', delivery_address: '', product_id: products[0]?.id || '', quantity: '1', notes: '' });
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('orders.newOrder')}
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => { setError(''); loadOrders(); }}
            className="px-2.5 py-1 font-semibold bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
          >
            {t('common.retry')}
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
          >
            {t('common.clearFilters')}
          </button>
        )}
      </div>

      {loading ? (
        <DataSkeleton variant="table" rows={6} cols={7} showFooter />
      ) : (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-fade-in">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-3 px-4 font-semibold">{t('orders.colOrderNum')}</th>
                <th className="py-3 px-4 font-semibold">{t('orders.colDate')}</th>
                <th className="py-3 px-4 font-semibold">{t('orders.colCustomer')}</th>
                <th className="py-3 px-4 font-semibold">{t('orders.colAddress')}</th>
                <th className="py-3 px-4 font-semibold text-right">{t('orders.colTotal')}</th>
                <th className="py-3 px-4 font-semibold">{t('orders.colStatus')}</th>
                {hasPermission('orders.manage') && <th className="py-3 px-4 font-semibold">{t('orders.colUpdateStage')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ordersBox.totalCount === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">{t('orders.empty')}</td></tr>
              ) : (
                ordersBox.visibleItems.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100">{o.order_number}</td>
                  <td className="py-3 px-4 tabular-nums text-slate-500 dark:text-slate-400">{formatDateTime(o.created_at)}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar src={o.customer_avatar} name={o.customer_name} size="sm" />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{o.customer_name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                          <span className="truncate">{o.customer_phone}</span>
                          <WhatsAppContactButton
                            phone={o.customer_phone}
                            available={Boolean(o.customer_whatsapp_available)}
                            prefillText={`Hello ${o.customer_name}, update regarding order ${o.order_number}: `}
                          />
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{o.delivery_address || t('orders.branchPickup')}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100">{formatMoney(o.total_amount, currency)}</td>
                  <td className="py-3 px-4"><StatusBadge status={o.order_status} /></td>
                  {hasPermission('orders.manage') && (
                    <td className="py-3 px-4">
                      <select
                        value={o.order_status}
                        onChange={(e) => handleStatusChange(o.id, e.target.value)}
                        className="px-2 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>{t(`status.${st}`, { defaultValue: st.replace(/_/g, ' ') })}</option>
                        ))}
                      </select>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
        <ViewMoreFooter
          totalCount={ordersBox.totalCount}
          visibleCount={ordersBox.visibleCount}
          initialLimit={6}
          expanded={ordersBox.expanded}
          onToggle={ordersBox.toggleExpanded}
        />
      </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto animate-scale-in">
            <h2 className="text-base font-bold text-[#0B192C] dark:text-slate-100">{t('orders.modalTitle')}</h2>
            {modalError && <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">{modalError}</div>}
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <input required placeholder={t('orders.customerNamePlaceholder')} value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500" />
              <input required placeholder={t('orders.customerPhonePlaceholder')} value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500" />
              <input placeholder={t('orders.addressPlaceholder')} value={form.delivery_address} onChange={(e) => setForm({ ...form, delivery_address: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} className="sm:col-span-2 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatMoney(p.selling_price, currency)})</option>)}
                </select>
                <input required type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" disabled={saving} onClick={() => setShowCreate(false)} className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{t('common.cancel')}</button>
                <button type="submit" disabled={saving} className="px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50">{saving ? t('common.saving') : t('orders.createOrder')}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
