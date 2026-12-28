import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Clock, Eye, EyeOff, Minus, Play, Plus, Search, ShoppingCart, Square, Trash2 } from 'lucide-react';
import { api, invalidateApiCache } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import ReceiptModal from '../../components/ReceiptModal.jsx';
import ProductImage from '../../components/ProductImage.jsx';
import { formatMoney, getPaymentMethodLabel } from '../../utils/format.js';
import { useExpandableList } from '../../utils/listOrder.js';
import ViewMoreFooter from '../../components/ViewMoreFooter.jsx';
import DataSkeleton from '../../components/DataSkeleton.jsx';
import TiltCard from '../../components/TiltCard.jsx';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents.js';

function formatElapsedShift(openedAt) {
  if (!openedAt || typeof openedAt !== 'string') return '0m';
  const iso = openedAt.includes('T')
    ? openedAt
    : `${openedAt.replace(' ', 'T')}${openedAt.endsWith('Z') ? '' : 'Z'}`;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '0m';
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return hrs > 0 ? `${hrs}h ${String(rem).padStart(2, '0')}m` : `${rem}m`;
}

export default function PosPage() {
  const { t } = useTranslation();
  const { activeBusinessId, activeBranchId, workspace, hasPermission } = useAuth();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [payments, setPayments] = useState([{ payment_method: 'cash', amount: '', external_reference: '' }]);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [currentShift, setCurrentShift] = useState(null);
  const [branchActiveShifts, setBranchActiveShifts] = useState([]);
  const [shiftStats, setShiftStats] = useState({ sales_count: 0, sales_total: 0 });
  const [shiftModalMode, setShiftModalMode] = useState('');
  const [shiftAmountInput, setShiftAmountInput] = useState('0');
  const [shiftNotesInput, setShiftNotesInput] = useState('');
  const [shiftBusy, setShiftBusy] = useState(false);
  const [cartRestored, setCartRestored] = useState(false);
  const [showSoldOut, setShowSoldOut] = useState(false);

  const cartStorageKey = activeBusinessId
    ? `bta_pos_cart_${activeBusinessId}_${activeBranchId || 'default'}`
    : null;

  useEffect(() => {
    if (!cartStorageKey) return;
    try {
      const raw = localStorage.getItem(cartStorageKey);
      if (!raw) {
        setCartRestored(false);
        return;
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        setCart(parsed);
        setCartRestored(true);
      } else {
        setCartRestored(false);
      }
    } catch {
      setCartRestored(false);
    }
  }, [cartStorageKey]);

  useEffect(() => {
    if (!cartStorageKey) return;
    try {
      if (cart.length > 0) {
        localStorage.setItem(cartStorageKey, JSON.stringify(cart));
      } else {
        localStorage.removeItem(cartStorageKey);
        setCartRestored(false);
      }
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }, [cart, cartStorageKey]);

  const currency = workspace?.business?.currency_code || 'RWF';
  const taxEnabled = Boolean(workspace?.business?.tax_enabled);
  const taxRate = taxEnabled ? Number(workspace?.business?.default_tax_rate || 0) : 0;
  const enabledMethods = workspace?.settings?.enabled_payment_methods || [
    'cash',
    'mtn_momo',
    'airtel_money',
    'bank_transfer',
    'card',
  ];

  const loadPosCatalog = useCallback(async (signal, opts = {}) => {
    const silent = Boolean(opts?.silent);
    if (!activeBusinessId) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const reqConfig = signal instanceof AbortSignal ? { signal } : {};
      const [prodRes, custRes, shiftRes] = await Promise.all([
        api.get('/products', { params: { status: 'active', limit: 150 }, ...reqConfig }),
        api.get('/customers', reqConfig),
        api.get('/pos/shift/current', reqConfig).catch(() => ({ data: null })),
      ]);
      setProducts(prodRes.data.products || []);
      setCustomers(custRes.data.customers || []);
      if (shiftRes?.data) {
        const active = shiftRes.data.activeShift || null;
        setCurrentShift(active);
        setBranchActiveShifts(shiftRes.data.branchOpenShifts || []);
        setShiftStats({
          sales_count: Number(active?.shift_sales_count || 0),
          sales_total: Number(active?.shift_sales_total || 0),
        });
      }
      setError('');
    } catch (err) {
      if (!err?.isCanceled && !silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [activeBusinessId, activeBranchId]);

  useEffect(() => {
    const controller = new AbortController();
    loadPosCatalog(controller.signal);
    return () => controller.abort();
  }, [loadPosCatalog]);

  useRealtimeEvents(
    ['inventory:updated', 'sale:created', 'sale:updated', 'shift:updated'],
    () => {
      invalidateApiCache('/products');
      invalidateApiCache('/pos/shift/current');
      loadPosCatalog(undefined, { silent: true });
    },
    { enabled: Boolean(activeBusinessId), debounceMs: 250 }
  );

  const handleOpenShift = async (e) => {
    e.preventDefault();
    if (shiftBusy) return;
    setShiftBusy(true);
    setError('');
    try {
      await api.post('/pos/shift/open', {
        branch_id: activeBranchId || undefined,
        opening_cash: Number(shiftAmountInput || 0),
        notes: shiftNotesInput,
      });
      setShiftModalMode('');
      setShiftAmountInput('0');
      setShiftNotesInput('');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      await loadPosCatalog();
    } catch (err) {
      setError(err.message);
    } finally {
      setShiftBusy(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (shiftBusy) return;
    setShiftBusy(true);
    setError('');
    try {
      await api.post('/pos/shift/close', {
        branch_id: activeBranchId || undefined,
        shift_id: currentShift?.id || undefined,
        closing_cash: Number(shiftAmountInput || 0),
        notes: shiftNotesInput,
      });
      setShiftModalMode('');
      setShiftAmountInput('0');
      setShiftNotesInput('');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      await loadPosCatalog();
    } catch (err) {
      setError(err.message);
    } finally {
      setShiftBusy(false);
    }
  };

  const soldOutCount = products.filter((p) => Number(p.quantity || 0) <= 0).length;

  const filteredProducts = products.filter((p) => {
    if (!showSoldOut && Number(p.quantity || 0) <= 0) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode && p.barcode.toLowerCase().includes(q))
    );
  });
  const productsBox = useExpandableList(filteredProducts, { initialLimit: 12, sortNewest: true });

  const addToCart = (product) => {
    setError('');
    if (product.quantity <= 0) {
      setError(t('pos.outOfStockErr', { name: product.name }));
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) {
          setError(t('pos.maxUnitsErr', { qty: product.quantity, name: product.name }));
          return prev;
        }
        return prev.map((i) => (i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          image_url: product.image_url,
          category_name: product.category_name,
          sku: product.sku,
          unit_price: Number(product.selling_price),
          max_stock: Number(product.quantity),
          quantity: 1,
        },
      ];
    });
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && search.trim()) {
      const exactBarcode = products.find(
        (p) => p.barcode?.toLowerCase() === search.trim().toLowerCase() || p.sku.toLowerCase() === search.trim().toLowerCase()
      );
      if (exactBarcode) {
        e.preventDefault();
        addToCart(exactBarcode);
        setSearch('');
      }
    }
  };

  const subtotal = cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const discount = Math.max(0, Number(discountAmount || 0));
  const taxable = Math.max(0, subtotal - discount);
  const taxAmount = Math.round(((taxable * taxRate) / 100) * 100) / 100;
  const total = Math.round((taxable + taxAmount) * 100) / 100;

  const totalTendered = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const balanceDue = Math.max(0, Math.round((total - totalTendered) * 100) / 100);

  const fillExactTotal = () => {
    setPayments([{ payment_method: payments[0]?.payment_method || 'cash', amount: String(total), external_reference: payments[0]?.external_reference || '' }]);
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (cart.length === 0) return setError(t('pos.cartEmptyErr'));
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        items: cart.map((c) => ({ product_id: c.product_id, quantity: c.quantity })),
        customer_id: selectedCustomerId ? Number(selectedCustomerId) : null,
        discount_amount: discount,
        payments: payments
          .filter((p) => Number(p.amount) > 0)
          .map((p) => ({
            payment_method: p.payment_method,
            amount: Number(p.amount),
            external_reference: p.external_reference,
          })),
        idempotency_key: idempotencyKey,
      };
      const purchasedMap = new Map(cart.map((c) => [c.product_id, Number(c.quantity || 0)]));
      const { data } = await api.post('/sales', payload);
      setReceipt(data.receipt);
      // Immediately decrement local quantities so fully bought items disappear before refetch completes
      setProducts((prev) =>
        prev.map((p) => {
          const soldQty = purchasedMap.get(p.id);
          if (!soldQty) return p;
          return { ...p, quantity: Math.max(0, Number(p.quantity || 0) - soldQty) };
        })
      );
      setCart([]);
      setCartRestored(false);
      if (cartStorageKey) {
        try { localStorage.removeItem(cartStorageKey); } catch { /* ignore */ }
      }
      setDiscountAmount('0');
      setPayments([{ payment_method: 'cash', amount: '', external_reference: '' }]);
      setIdempotencyKey(`pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      invalidateApiCache('/public/');
      invalidateApiCache('/products');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      await loadPosCatalog();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cashier Shift Bar */}
      <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        {currentShift ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                {t('pos.shiftActive')}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{currentShift.cashier_name}</span>
              <span className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {formatElapsedShift(currentShift.opened_at)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                {t('pos.shiftFloatLabel', { amount: formatMoney(currentShift.opening_cash || 0, currency) })}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-semibold text-[#0B192C] dark:text-sky-400 tabular-nums">
                {t('pos.shiftSalesSummary', {
                  count: shiftStats.sales_count || 0,
                  total: formatMoney(shiftStats.sales_total || 0, currency),
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShiftAmountInput(String(Number(currentShift.opening_cash || 0) + Number(shiftStats.sales_total || 0)));
                setShiftNotesInput('');
                setShiftModalMode('close');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
            >
              <Square className="w-3 h-3" />
              <span>{t('pos.closeShiftBtn')}</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <span className="w-2 h-2 rounded-full bg-slate-400" aria-hidden="true" />
                {t('pos.shiftIdle')}
              </span>
              {branchActiveShifts.length > 0 && (
                <>
                  <span className="text-slate-400">·</span>
                  <span>
                    {t('pos.otherActiveShifts', { count: branchActiveShifts.length })}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setShiftAmountInput('0');
                setShiftNotesInput('');
                setShiftModalMode('open');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 whitespace-nowrap self-start sm:self-auto"
            >
              <Play className="w-3 h-3" />
              <span>{t('pos.openShiftBtn')}</span>
            </button>
          </>
        )}
      </div>

      {shiftModalMode && (
        <form
          onSubmit={shiftModalMode === 'open' ? handleOpenShift : handleCloseShift}
          className="bg-slate-50 dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs"
        >
          <div className="sm:col-span-3">
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {shiftModalMode === 'open' ? t('pos.openingFloatLabel', { currency }) : t('pos.closingFloatLabel', { currency })}
            </label>
            <input
              type="number"
              min="0"
              required
              value={shiftAmountInput}
              onChange={(e) => setShiftAmountInput(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </div>
          <div className="sm:col-span-6">
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t('pos.shiftNotesLabel')}
            </label>
            <input
              value={shiftNotesInput}
              onChange={(e) => setShiftNotesInput(e.target.value)}
              placeholder={t('pos.shiftNotesPlaceholder')}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-3 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={shiftBusy}
              onClick={() => setShiftModalMode('')}
              className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={shiftBusy}
              className="px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-60"
            >
              {shiftBusy ? t('common.saving') : (shiftModalMode === 'open' ? t('pos.confirmOpenShift') : t('pos.confirmCloseShift'))}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Product Grid */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3 flex-1">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('pos.searchPlaceholder')}
              className="w-full text-sm outline-none bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSoldOut((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                showSoldOut
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {showSoldOut ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>
                {showSoldOut
                  ? t('pos.showSoldOut')
                  : t('pos.inStockOnlyLabel', { count: soldOutCount })}
              </span>
            </button>
            {soldOutCount > 0 && hasPermission('inventory.manage') && (
              <Link
                to="/app/products?tab=sold_out"
                className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                {t('pos.manageRestockLink')}
              </Link>
            )}
          </div>
        </div>

        {loading && products.length === 0 ? (
          <DataSkeleton variant="cards" count={6} columns={3} />
        ) : productsBox.totalCount === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <p>{soldOutCount > 0 && !showSoldOut ? t('pos.soldOutNotice', { count: soldOutCount }) : t('common.noResults')}</p>
            {soldOutCount > 0 && !showSoldOut && hasPermission('inventory.manage') && (
              <Link
                to="/app/products?tab=sold_out"
                className="inline-block px-3 py-1.5 font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t('pos.manageRestockLink')}
              </Link>
            )}
          </div>
        ) : (
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {productsBox.visibleItems.map((p, idx) => (
            <TiltCard
              as="button"
              key={p.id}
              type="button"
              enterIndex={idx}
              maxTilt={6}
              onClick={() => addToCart(p)}
              disabled={p.quantity <= 0}
              className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-left hover:border-sky-600 dark:hover:border-sky-500 disabled:opacity-50 flex flex-col justify-between space-y-2 overflow-hidden group"
            >
              <ProductImage
                product={p}
                className="aspect-[4/3] w-full rounded-lg border border-slate-100 dark:border-slate-800"
                imgClassName="transition-transform duration-200 group-hover:scale-[1.03]"
              />
              <div>
                <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500">{p.sku}</div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 mt-0.5">{p.name}</div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-[#0B192C] dark:text-sky-400 tabular-nums">{formatMoney(p.selling_price, currency)}</span>
                <span className={`text-[11px] tabular-nums ${p.quantity <= 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : p.quantity <= p.min_stock ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                  {p.quantity <= 0 ? t('products.statusSoldOut') : t('pos.leftUnit', { qty: p.quantity })}
                </span>
              </div>
            </TiltCard>
          ))}
        </div>
        )}
        <ViewMoreFooter
          totalCount={productsBox.totalCount}
          visibleCount={productsBox.visibleCount}
          initialLimit={12}
          expanded={productsBox.expanded}
          onToggle={productsBox.toggleExpanded}
          className="rounded-xl border border-slate-200 dark:border-slate-800"
        />
      </div>

      {/* Checkout Cart */}
      <div className="lg:col-span-5">
        <form onSubmit={handleCheckout} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 sticky top-20">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-[#0B192C] dark:text-slate-100 flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              {t('pos.cartTitle', { count: cart.length })}
            </h2>
            {cart.length > 0 && (
              <button type="button" onClick={() => setCart([])} className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline">
                {t('pos.clearCart')}
              </button>
            )}
          </div>

          {cartRestored && cart.length > 0 && (
            <div className="px-2.5 py-1.5 text-[11px] font-medium text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 rounded-lg">
              {t('pos.cartRestored')}
            </div>
          )}

          {error && (
            <div className="p-2.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
              {error}
            </div>
          )}

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {cart.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">{t('pos.cartPrompt')}</div>
            ) : (
              cart.map((item) => (
                <div key={item.product_id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <ProductImage
                      product={item}
                      className="w-9 h-9 rounded-md border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{item.name}</div>
                      <div className="text-slate-500 dark:text-slate-400 tabular-nums">{formatMoney(item.unit_price, currency)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((i) => (i.product_id === item.product_id ? { ...i, quantity: i.quantity - 1 } : i))
                            .filter((i) => i.quantity > 0)
                        )
                      }
                      className="p-1 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-7 text-center font-semibold tabular-nums text-slate-900 dark:text-slate-100">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.map((i) =>
                            i.product_id === item.product_id && i.quantity < i.max_stock
                              ? { ...i, quantity: i.quantity + 1 }
                              : i
                          )
                        )
                      }
                      className="p-1 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((i) => i.product_id !== item.product_id))}
                      className="p-1 text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('pos.customer')}</label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="">{t('pos.walkIn')}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.full_name}</option>
                  ))}
                </select>
              </div>
              {hasPermission('pos.discount') && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('pos.discount', { currency })}</label>
                  <input
                    type="number"
                    min="0"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="bg-slate-50 dark:bg-slate-800/70 p-3 rounded-lg space-y-1.5 tabular-nums border border-slate-200/70 dark:border-slate-700">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{t('pos.subtotal')}</span>
                <span>{formatMoney(subtotal, currency)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>{t('pos.discountLine')}</span>
                  <span>-{formatMoney(discount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{t('pos.taxLine', { rate: taxRate })}</span>
                <span>{formatMoney(taxAmount, currency)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#0B192C] dark:text-slate-100 border-t border-slate-200 dark:border-slate-700 pt-1.5">
                <span>{t('pos.totalDue')}</span>
                <span>{formatMoney(total, currency)}</span>
              </div>
            </div>

            {/* Payments (Split / Partial / Mobile Money) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">{t('pos.paymentMethods')}</span>
                <div className="space-x-2">
                  <button type="button" onClick={fillExactTotal} className="text-sky-700 dark:text-sky-400 hover:underline font-medium">
                    {t('pos.fillExactTotal')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayments((p) => [...p, { payment_method: 'mtn_momo', amount: '', external_reference: '' }])}
                    className="text-slate-600 dark:text-slate-400 hover:underline"
                  >
                    {t('pos.splitPayment')}
                  </button>
                </div>
              </div>

              {payments.map((pay, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={pay.payment_method}
                    onChange={(e) =>
                      setPayments((prev) => prev.map((x, i) => (i === idx ? { ...x, payment_method: e.target.value } : x)))
                    }
                    className="sm:col-span-5 px-2 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {enabledMethods.map((m) => (
                      <option key={m} value={m}>{getPaymentMethodLabel(m)}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0"
                    placeholder={t('pos.amountPlaceholder')}
                    value={pay.amount}
                    onChange={(e) =>
                      setPayments((prev) => prev.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))
                    }
                    className="sm:col-span-4 px-2 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                  <input
                    placeholder={t('pos.refPlaceholder')}
                    value={pay.external_reference}
                    onChange={(e) =>
                      setPayments((prev) => prev.map((x, i) => (i === idx ? { ...x, external_reference: e.target.value } : x)))
                    }
                    className="sm:col-span-3 px-2 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              ))}

              {balanceDue > 0 && cart.length > 0 && (
                <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                  {t('pos.receivableNotice', { amount: formatMoney(balanceDue, currency) })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full py-3 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50 transition-colors"
            >
              {submitting ? t('pos.processingSale') : t('pos.completeSale', { amount: formatMoney(total, currency) })}
            </button>
          </div>
        </form>
      </div>

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
      </div>
    </div>
  );
}
