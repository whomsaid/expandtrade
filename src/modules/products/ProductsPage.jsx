import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Package,
  PackagePlus,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { api, invalidateApiCache } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import ViewMoreFooter from '../../components/ViewMoreFooter.jsx';
import DataSkeleton from '../../components/DataSkeleton.jsx';
import ProductImage from '../../components/ProductImage.jsx';
import TiltCard from '../../components/TiltCard.jsx';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { useRealtimeEvents } from '../../hooks/useRealtimeEvents.js';
import { formatMoney } from '../../utils/format.js';
import { useExpandableList } from '../../utils/listOrder.js';

export default function ProductsPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeBusinessId, activeBranchId, workspace, hasPermission } = useAuth();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stockTab, setStockTab] = useState(() => {
    const tabParam = searchParams.get('tab');
    return ['all_active', 'in_stock', 'low_stock', 'sold_out', 'archived'].includes(tabParam)
      ? tabParam
      : 'all_active';
  });
  const [viewMode, setViewMode] = useState('table');
  const [counts, setCounts] = useState({
    all_active: 0,
    in_stock: 0,
    low_stock: 0,
    sold_out: 0,
    archived: 0,
  });
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [creatingCat, setCreatingCat] = useState(false);
  const [archivingId, setArchivingId] = useState(null);
  const [restoringId, setRestoringId] = useState(null);
  const [restockTarget, setRestockTarget] = useState(null);
  const [restockQty, setRestockQty] = useState('10');
  const [restockReason, setRestockReason] = useState('');
  const [restocking, setRestocking] = useState(false);
  const [restockError, setRestockError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pendingPreviews, setPendingPreviews] = useState([]);
  const [galleryBusyId, setGalleryBusyId] = useState(null);

  // Bulk CSV/XLSX Import state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importProgress, setImportProgress] = useState(0);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState('');

  const [form, setForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category_id: '',
    supplier_id: '',
    description: '',
    unit: 'pcs',
    purchase_price: '',
    selling_price: '',
    quantity: '0',
    min_stock: '5',
    images: [],
  });

  const debouncedSearch = useDebouncedValue(search, 250);
  const currency = workspace?.business?.currency_code || 'RWF';

  const loadMeta = useCallback(async (signal) => {
    if (!activeBusinessId) return;
    try {
      const reqConfig = signal instanceof AbortSignal ? { signal } : {};
      const [catRes, supRes] = await Promise.all([
        api.get('/categories', reqConfig),
        hasPermission('suppliers.view') ? api.get('/suppliers', reqConfig) : Promise.resolve({ data: { suppliers: [] } }),
      ]);
      setCategories(catRes.data.categories || []);
      setSuppliers(supRes.data.suppliers || []);
    } catch {
      // ignore background meta fetch failures; product list error surfaces below
    }
  }, [activeBusinessId]);

  const loadData = useCallback(async (signal, opts = {}) => {
    const silent = Boolean(opts?.silent);
    if (!activeBusinessId) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const reqConfig = signal instanceof AbortSignal ? { signal } : {};
      const prodRes = await api.get('/products', {
        params: {
          search: debouncedSearch,
          category_id: categoryFilter,
          status: stockTab === 'archived' ? 'archived' : 'active',
          stock_filter: ['in_stock', 'low_stock', 'sold_out'].includes(stockTab) ? stockTab : undefined,
        },
        ...reqConfig,
      });
      setProducts(prodRes.data.products || []);
      if (prodRes.data.counts) {
        setCounts({
          all_active: Number(prodRes.data.counts.all_active || 0),
          in_stock: Number(prodRes.data.counts.in_stock || 0),
          low_stock: Number(prodRes.data.counts.low_stock || 0),
          sold_out: Number(prodRes.data.counts.sold_out || 0),
          archived: Number(prodRes.data.counts.archived || 0),
        });
      }
      setError('');
    } catch (err) {
      if (!err?.isCanceled && !silent) setError(err.message);
    } finally {
      if (!signal?.aborted && !silent) setLoading(false);
    }
  }, [activeBusinessId, activeBranchId, debouncedSearch, categoryFilter, stockTab]);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearch(q);
    const tabParam = searchParams.get('tab');
    if (tabParam && ['all_active', 'in_stock', 'low_stock', 'sold_out', 'archived'].includes(tabParam)) {
      setStockTab(tabParam);
    }
  }, [searchParams]);

  const handleTabChange = (nextTab) => {
    setStockTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'all_active') next.delete('tab');
    else next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const productsBox = useExpandableList(products, { initialLimit: 6, sortNewest: true });
  const importRowsBox = useExpandableList(importPreview?.rows || [], { initialLimit: 10, sortNewest: false });

  useEffect(() => {
    const controller = new AbortController();
    loadMeta(controller.signal);
    return () => controller.abort();
  }, [loadMeta]);

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  useRealtimeEvents(
    ['inventory:updated', 'sale:created', 'sale:updated', 'order:updated'],
    () => {
      invalidateApiCache('/products');
      loadData(undefined, { silent: true });
    },
    { enabled: Boolean(activeBusinessId), debounceMs: 250 }
  );

  useEffect(() => {
    if (searchParams.get('new') === '1' && hasPermission('products.create') && !loading) {
      openCreate();
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, loading]);

  useEffect(() => {
    return () => {
      pendingPreviews.forEach((p) => {
        if (p.url?.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
    };
  }, [pendingPreviews]);

  const clearPendingPreviews = () => {
    setPendingPreviews((prev) => {
      prev.forEach((p) => {
        if (p.url?.startsWith('blob:')) URL.revokeObjectURL(p.url);
      });
      return [];
    });
  };

  const openCreate = () => {
    setEditing(null);
    setModalError('');
    setUploadProgress(0);
    clearPendingPreviews();
    setForm({
      name: '',
      sku: `SKU-${Date.now().toString().slice(-5)}`,
      barcode: '',
      category_id: categories[0]?.id || '',
      supplier_id: '',
      description: '',
      unit: 'pcs',
      purchase_price: '',
      selling_price: '',
      quantity: '0',
      min_stock: '5',
      images: [],
    });
    setShowModal(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setModalError('');
    setUploadProgress(0);
    clearPendingPreviews();
    setForm({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode || '',
      category_id: p.category_id || '',
      supplier_id: p.supplier_id || '',
      description: p.description || '',
      unit: p.unit || 'pcs',
      purchase_price: String(p.purchase_price),
      selling_price: String(p.selling_price),
      quantity: String(p.quantity || 0),
      min_stock: String(p.min_stock || 5),
      images: [],
    });
    setShowModal(true);
  };

  const handleImagesSelect = (fileList) => {
    setModalError('');
    const chosen = Array.from(fileList || []).slice(0, 8);
    if (chosen.length === 0) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const validFiles = [];
    for (const file of chosen) {
      if (file.size === 0) {
        setModalError(t('validation.emptyFile'));
        return;
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const isGenericMime = !file.type || file.type === 'application/octet-stream';
      if (!allowed.includes(file.type) && !(isGenericMime && ['jpg', 'jpeg', 'png', 'webp'].includes(ext))) {
        setModalError(t('validation.unsupportedImageFormat'));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setModalError(t('validation.imageTooLarge'));
        return;
      }
      validFiles.push(file);
    }

    setForm((prev) => ({
      ...prev,
      images: [...prev.images, ...validFiles].slice(0, 8),
    }));
    setPendingPreviews((prev) => [
      ...prev,
      ...validFiles.map((f) => ({ name: f.name, url: URL.createObjectURL(f) })),
    ].slice(0, 8));
  };

  const removePendingImage = (idx) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
    setPendingPreviews((prev) => {
      const target = prev[idx];
      if (target?.url?.startsWith('blob:')) URL.revokeObjectURL(target.url);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSetPrimaryImage = async (imageId) => {
    if (!editing || !imageId || galleryBusyId) return;
    setGalleryBusyId(imageId);
    setModalError('');
    try {
      const { data } = await api.patch(`/products/${editing.id}/images/${imageId}/primary`);
      setEditing(data.product);
      await loadData();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setGalleryBusyId(null);
    }
  };

  const handleDeleteGalleryImage = async (imageId) => {
    if (!editing || !imageId || galleryBusyId) return;
    setGalleryBusyId(imageId);
    setModalError('');
    try {
      const { data } = await api.delete(`/products/${editing.id}/images/${imageId}`);
      setEditing(data.product);
      await loadData();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setGalleryBusyId(null);
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (saving) return;
    setModalError('');
    setSaving(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (k === 'images') {
          (v || []).forEach((file) => fd.append('images', file));
        } else if (v !== null && v !== undefined) {
          fd.append(k, v);
        }
      });

      const uploadConfig = {
        onUploadProgress: (evt) => {
          if (evt.total && form.images.length > 0) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      };

      if (editing) {
        await api.put(`/products/${editing.id}`, fd, uploadConfig);
      } else {
        await api.post('/products', fd, uploadConfig);
      }
      clearPendingPreviews();
      setShowModal(false);
      invalidateApiCache('/public/');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      await loadData();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim() || creatingCat) return;
    setCreatingCat(true);
    setError('');
    try {
      await api.post('/categories', { name: newCategoryName.trim() });
      setNewCategoryName('');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingCat(false);
    }
  };

  const handleArchive = async (id) => {
    if (archivingId === id) return;
    setArchivingId(id);
    setError('');
    setNotice('');
    try {
      await api.delete(`/products/${id}`);
      invalidateApiCache('/public/');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setArchivingId(null);
    }
  };

  const handleRestore = async (id) => {
    if (restoringId === id) return;
    setRestoringId(id);
    setError('');
    setNotice('');
    try {
      await api.patch(`/products/${id}/restore`);
      invalidateApiCache('/public/');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      setNotice(t('products.restoreSuccess'));
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setRestoringId(null);
    }
  };

  const openRestock = (p) => {
    setRestockTarget(p);
    setRestockQty(String(Math.max(10, Number(p.min_stock || 5) * 2)));
    setRestockReason('');
    setRestockError('');
  };

  const handleRestock = async (e) => {
    e.preventDefault();
    if (!restockTarget || restocking) return;
    const qty = parseInt(restockQty, 10);
    if (!Number.isFinite(qty) || qty <= 0) {
      setRestockError(t('products.restockQty'));
      return;
    }
    setRestocking(true);
    setRestockError('');
    setError('');
    setNotice('');
    try {
      await api.post(`/products/${restockTarget.id}/restock`, {
        quantity: qty,
        reason: restockReason.trim() || undefined,
      });
      const restockedName = restockTarget.name;
      setRestockTarget(null);
      setRestockReason('');
      invalidateApiCache('/public/');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      setNotice(t('products.restockSuccess', { name: restockedName, qty }));
      await loadData();
    } catch (err) {
      setRestockError(err.message);
    } finally {
      setRestocking(false);
    }
  };

  const handleExportCsv = async () => {
    setError('');
    try {
      const res = await api.get('/products/export/csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'biztrade-products.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDownloadTemplate = async (format) => {
    setImportError('');
    try {
      const res = await api.get('/products/import/template', { params: { format }, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `bta-products-import-template.${format}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setImportError(err.message);
    }
  };

  const handlePreviewImport = async (e) => {
    e.preventDefault();
    if (!importFile || importBusy) return;
    setImportBusy(true);
    setImportError('');
    setImportPreview(null);
    setImportProgress(0);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      const { data } = await api.post('/products/import/preview', fd, {
        onUploadProgress: (evt) => {
          if (evt.total) setImportProgress(Math.round((evt.loaded / evt.total) * 100));
        },
      });
      setImportPreview(data);
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImportBusy(false);
      setImportProgress(0);
    }
  };

  const handleCommitImport = async () => {
    if (!importPreview || importBusy) return;
    const validRows = (importPreview.rows || []).filter((r) => r.valid);
    if (validRows.length === 0) {
      setImportError(t('products.importNoValidRows'));
      return;
    }
    setImportBusy(true);
    setImportError('');
    try {
      const { data } = await api.post('/products/import/commit', { rows: validRows });
      setNotice(data.message);
      setShowImportModal(false);
      setImportFile(null);
      setImportPreview(null);
      invalidateApiCache('/public/');
      invalidateApiCache('/branches/overview');
      invalidateApiCache('/reports/dashboard');
      await loadData();
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImportBusy(false);
    }
  };

  const handleDownloadImportErrors = () => {
    if (!importPreview?.errorCsv) return;
    const blob = new Blob([importPreview.errorCsv], { type: 'text/csv;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bta-import-errors.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B192C] dark:text-slate-100">{t('products.title')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('products.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {t('products.exportCsv')}
          </button>
          {hasPermission('products.create') && (
            <>
              <button
                type="button"
                onClick={() => {
                  setImportError('');
                  setImportFile(null);
                  setImportPreview(null);
                  setShowImportModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {t('products.bulkImportBtn')}
              </button>
              <button
                type="button"
                data-shortcut-new="true"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('products.addProduct')}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg">
          {notice}
        </div>
      )}

      {/* Clickable Stock Lifecycle Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            key: 'in_stock',
            label: t('products.tabInStock'),
            count: counts.in_stock,
            hint: t('products.inStockSummaryHint'),
            accent: 'text-emerald-700 dark:text-emerald-400',
          },
          {
            key: 'low_stock',
            label: t('products.tabLowStock'),
            count: counts.low_stock,
            hint: t('products.lowStockSummaryHint'),
            accent: counts.low_stock > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-800 dark:text-slate-200',
          },
          {
            key: 'sold_out',
            label: t('products.tabSoldOut'),
            count: counts.sold_out,
            hint: t('products.soldOutSummaryHint'),
            accent: counts.sold_out > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-slate-800 dark:text-slate-200',
          },
          {
            key: 'archived',
            label: t('products.tabArchived'),
            count: counts.archived,
            hint: t('products.archivedSummaryHint'),
            accent: 'text-slate-700 dark:text-slate-300',
          },
        ].map((card, idx) => {
          const active = stockTab === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleTabChange(active ? 'all_active' : card.key)}
              style={{ '--enter-delay': `${idx * 55}ms` }}
              className={`card-entrance text-left p-4 rounded-xl border transition-all duration-200 hover:-translate-y-0.5 ${
                active
                  ? 'bg-sky-50/70 dark:bg-sky-950/35 border-sky-500/60'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-sky-500/40'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{card.label}</div>
              <div className={`text-xl font-bold tabular-nums mt-0.5 ${card.accent}`}>{card.count}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{card.hint}</div>
            </button>
          );
        })}
      </div>

      {/* Filters + Tabs + View Toggle + Quick Category Add */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            role="tablist"
            className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
          >
            {[
              { key: 'all_active', label: t('products.tabAllActive'), count: counts.all_active },
              { key: 'in_stock', label: t('products.tabInStock'), count: counts.in_stock },
              { key: 'low_stock', label: t('products.tabLowStock'), count: counts.low_stock },
              { key: 'sold_out', label: t('products.tabSoldOut'), count: counts.sold_out },
              { key: 'archived', label: t('products.tabArchived'), count: counts.archived },
            ].map((tab) => {
              const selected = stockTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleTabChange(tab.key)}
                  className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    selected
                      ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{t('products.viewTable')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold transition-colors ${
                viewMode === 'cards'
                  ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{t('products.viewCards')}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-1 items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('products.searchPlaceholder')}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="">{t('products.allCategories')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {hasPermission('products.create') && (
            <form onSubmit={handleCreateCategory} className="flex items-center gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder={t('products.newCatPlaceholder')}
                className="px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              <button type="submit" disabled={creatingCat} className="px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-50 whitespace-nowrap">
                {creatingCat ? t('common.saving') : t('products.addCategory')}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Product Table or TiltCard Grid */}
      {loading ? (
        viewMode === 'cards'
          ? <DataSkeleton variant="cards" count={6} columns={3} />
          : <DataSkeleton variant="table" rows={6} cols={8} showFooter />
      ) : viewMode === 'cards' ? (
        <div className="space-y-4">
          {productsBox.totalCount === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('products.empty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {productsBox.visibleItems.map((p, idx) => {
                const isSoldOut = p.status === 'active' && Number(p.quantity || 0) <= 0;
                return (
                  <TiltCard
                    as="article"
                    key={p.id}
                    enterIndex={idx}
                    maxTilt={5.5}
                    className="group bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between hover:border-sky-500/40"
                  >
                    <div>
                      <div className="relative">
                        <ProductImage
                          product={p}
                          className="aspect-[4/3] w-full border-b border-slate-100 dark:border-slate-800"
                          imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <div className="absolute top-2.5 right-2.5">
                          <StatusBadge status={isSoldOut ? 'sold_out' : p.status} />
                        </div>
                      </div>
                      <div className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span className="truncate">{p.sku}</span>
                          <span className={`font-sans font-semibold tabular-nums shrink-0 ${
                            Number(p.quantity || 0) <= 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : Number(p.quantity || 0) <= Number(p.min_stock || 0)
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}>
                            {t('pos.leftUnit', { qty: p.quantity })}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#0B192C] dark:text-white line-clamp-1">{p.name}</h3>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {p.category_name || '—'} · {p.unit}
                        </div>
                        <div className="flex items-baseline justify-between pt-2 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                          <span className="text-sm font-bold text-[#0B192C] dark:text-sky-300">
                            {formatMoney(p.selling_price, currency)}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t('products.colPurchase')}: {formatMoney(p.purchase_price, currency)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        {p.status !== 'archived' && hasPermission('inventory.manage') && (
                          <button
                            type="button"
                            onClick={() => openRestock(p)}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            <span>{t('products.restockBtn')}</span>
                          </button>
                        )}
                        {p.status === 'archived' && hasPermission('products.update') && (
                          <button
                            type="button"
                            disabled={restoringId === p.id}
                            onClick={() => handleRestore(p.id)}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-40"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{t('products.restoreBtn')}</span>
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        {hasPermission('products.update') && (
                          <button type="button" onClick={() => openEdit(p)} className="text-sky-700 dark:text-sky-400 hover:underline font-medium">
                            {t('products.edit')}
                          </button>
                        )}
                        {p.status !== 'archived' && hasPermission('products.delete') && (
                          <button
                            type="button"
                            disabled={archivingId === p.id}
                            onClick={() => handleArchive(p.id)}
                            className="text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center disabled:opacity-40"
                            title={t('common.delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </TiltCard>
                );
              })}
            </div>
          )}
          <ViewMoreFooter
            visibleCount={productsBox.visibleCount}
            totalCount={productsBox.totalCount}
            initialLimit={6}
            expanded={productsBox.expanded}
            onToggle={productsBox.toggleExpanded}
            className="rounded-xl border border-slate-200 dark:border-slate-800"
          />
        </div>
      ) : (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-3 px-4 font-semibold">{t('products.colProduct')}</th>
              <th className="py-3 px-4 font-semibold">{t('products.colSkuBarcode')}</th>
              <th className="py-3 px-4 font-semibold">{t('products.colCategory')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('products.colPurchase')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('products.colSelling')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('products.colBranchStock')}</th>
              <th className="py-3 px-4 font-semibold">{t('products.colStatus')}</th>
              <th className="py-3 px-4 font-semibold text-right">{t('products.colActions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {productsBox.totalCount === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500 dark:text-slate-400">
                  {t('products.empty')}
                </td>
              </tr>
            ) : (
              productsBox.visibleItems.map((p) => {
                const isSoldOut = p.status === 'active' && Number(p.quantity || 0) <= 0;
                return (
                <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      {p.image_url ? (
                        <img
                          src={p.image_url}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                          <Package className="w-4 h-4 text-slate-400" />
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {p.unit}{p.images?.length > 1 ? ` · ${p.images.length} ${t('products.photosSuffix')}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                    <div>{p.sku}</div>
                    {p.barcode && <div className="text-[11px] text-slate-400 dark:text-slate-500">{p.barcode}</div>}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{p.category_name || '—'}</td>
                  <td className="py-3 px-4 text-right tabular-nums text-slate-600 dark:text-slate-400">{formatMoney(p.purchase_price, currency)}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100">{formatMoney(p.selling_price, currency)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">
                    <span className={p.quantity <= 0 ? 'text-rose-700 dark:text-rose-400 font-bold' : p.quantity <= p.min_stock ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-slate-900 dark:text-slate-100'}>
                      {p.quantity}
                    </span>
                  </td>
                  <td className="py-3 px-4"><StatusBadge status={isSoldOut ? 'sold_out' : p.status} /></td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                    {p.status !== 'archived' && hasPermission('inventory.manage') && (
                      <button
                        type="button"
                        onClick={() => openRestock(p)}
                        className="text-emerald-700 dark:text-emerald-400 hover:underline font-semibold inline-flex items-center gap-1"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>{t('products.restockBtn')}</span>
                      </button>
                    )}
                    {p.status === 'archived' && hasPermission('products.update') && (
                      <button
                        type="button"
                        disabled={restoringId === p.id}
                        onClick={() => handleRestore(p.id)}
                        className="text-emerald-700 dark:text-emerald-400 hover:underline font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('products.restoreBtn')}</span>
                      </button>
                    )}
                    {hasPermission('products.update') && (
                      <button type="button" onClick={() => openEdit(p)} className="text-sky-700 dark:text-sky-400 hover:underline font-medium">
                        {t('products.edit')}
                      </button>
                    )}
                    {p.status !== 'archived' && hasPermission('products.delete') && (
                      <button type="button" disabled={archivingId === p.id} onClick={() => handleArchive(p.id)} className="text-amber-700 dark:text-amber-400 hover:underline inline-flex items-center disabled:opacity-40" title={t('common.delete')}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
        </div>
        <ViewMoreFooter
          visibleCount={productsBox.visibleCount}
          totalCount={productsBox.totalCount}
          initialLimit={6}
          expanded={productsBox.expanded}
          onToggle={productsBox.toggleExpanded}
        />
      </div>
      )}

      {/* Add/Edit Modal with Multi-Image Gallery */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto animate-scale-in">
            <h2 className="text-lg font-bold text-[#0B192C] dark:text-slate-100">{editing ? t('products.editModalTitle') : t('products.createModalTitle')}</h2>
            {modalError && (
              <div className="p-2.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
                {modalError}
              </div>
            )}
            <form onSubmit={handleSaveProduct} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.productName')}</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.sku')}</label>
                  <input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.barcode')}</label>
                  <input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.category')}</label>
                  <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                    <option value="">{t('products.none')}</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.supplier')}</label>
                  <select value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                    <option value="">{t('products.none')}</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.purchasePrice')}</label>
                  <input type="number" step="0.01" value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.sellingPrice')}</label>
                  <input required type="number" step="0.01" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums" />
                </div>
                {!editing && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.openingQty')}</label>
                    <input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums" />
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('products.minStock')}</label>
                  <input type="number" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums" />
                </div>
              </div>

              {/* Saved Product Gallery (Edit Mode) */}
              {editing?.images?.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{t('products.galleryImages')} ({editing.images.length})</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {editing.images.map((img) => (
                      <div key={img.id || img.image_url} className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 space-y-1.5 bg-slate-50 dark:bg-slate-800/50">
                        <img src={img.image_url} alt={editing.name} referrerPolicy="no-referrer" className="w-full h-16 object-cover rounded" />
                        {img.id > 0 && (
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            <button
                              type="button"
                              disabled={Boolean(galleryBusyId) || img.is_primary}
                              onClick={() => handleSetPrimaryImage(img.id)}
                              className={`inline-flex items-center gap-0.5 font-semibold ${img.is_primary ? 'text-emerald-700 dark:text-emerald-400' : 'text-sky-700 dark:text-sky-400 hover:underline'}`}
                            >
                              <Star className="w-3 h-3" />
                              {img.is_primary ? t('products.primaryTag') : t('products.setPrimaryBtn')}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(galleryBusyId)}
                              onClick={() => handleDeleteGalleryImage(img.id)}
                              className="text-amber-700 dark:text-amber-400 hover:underline"
                            >
                              {t('common.remove')}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Upload Multiple New Product Images */}
              <div className="space-y-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">{t('products.productImagesMulti')}</label>
                <label className="flex items-center gap-2 px-3 py-2.5 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="text-slate-600 dark:text-slate-300">
                    {form.images.length > 0
                      ? t('products.selectedImagesCount', { count: form.images.length })
                      : t('products.chooseImagesMulti')}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      handleImagesSelect(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
                {pendingPreviews.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {pendingPreviews.map((p, idx) => (
                      <div key={p.url} className="relative w-14 h-14 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                        <img src={p.url} alt={p.name} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removePendingImage(idx)}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/75 text-white text-[10px] leading-none flex items-center justify-center"
                          title={t('common.remove')}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {saving && form.images.length > 0 && uploadProgress > 0 && (
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-sky-600 transition-all duration-150" style={{ width: `${uploadProgress}%` }} />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" disabled={saving} onClick={() => setShowModal(false)} className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{t('common.cancel')}</button>
                <button type="submit" disabled={saving} className="px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-60">{saving ? t('common.saving') : t('products.saveProduct')}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV / XLSX Product Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto animate-scale-in text-xs">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#0B192C] dark:text-slate-100">{t('products.bulkImportTitle')}</h2>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">{t('products.bulkImportDesc')}</p>
              </div>
              <button type="button" onClick={() => setShowImportModal(false)} className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                {t('common.close')}
              </button>
            </div>

            {importError && (
              <div className="p-2.5 text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
                {importError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                {t('products.downloadCsvTemplate')}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                {t('products.downloadXlsxTemplate')}
              </button>
            </div>

            <form onSubmit={handlePreviewImport} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    setImportFile(e.target.files?.[0] || null);
                    setImportPreview(null);
                    setImportError('');
                  }}
                  className="flex-1 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                />
                <button
                  type="submit"
                  disabled={!importFile || importBusy}
                  className="px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap"
                >
                  {importBusy ? t('products.validatingFile') : t('products.validatePreviewBtn')}
                </button>
              </div>
              {importBusy && importProgress > 0 && (
                <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-sky-600 transition-all duration-150" style={{ width: `${importProgress}%` }} />
                </div>
              )}
            </form>

            {importPreview && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {t('products.importSummaryLine', {
                      total: importPreview.summary?.total || 0,
                      valid: importPreview.summary?.valid || 0,
                      invalid: importPreview.summary?.invalid || 0,
                    })}
                  </div>
                  {importPreview.errorCsv && (
                    <button
                      type="button"
                      onClick={handleDownloadImportErrors}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40"
                    >
                      <Download className="w-3 h-3" />
                      {t('products.downloadErrorCsv')}
                    </button>
                  )}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto max-h-60">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">{t('products.productName')}</th>
                          <th className="py-2 px-3">{t('products.sku')}</th>
                          <th className="py-2 px-3 text-right">{t('products.sellingPrice')}</th>
                          <th className="py-2 px-3 text-right">{t('products.openingQty')}</th>
                          <th className="py-2 px-3">{t('common.status')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {importRowsBox.visibleItems.map((r) => (
                          <tr key={`${r.rowNumber}-${r.sku}`}>
                            <td className="py-2 px-3 tabular-nums text-slate-500">{r.rowNumber}</td>
                            <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">{r.name || '—'}</td>
                            <td className="py-2 px-3 font-mono">{r.sku || '—'}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{r.selling_price}</td>
                            <td className="py-2 px-3 text-right tabular-nums">{r.quantity}</td>
                            <td className="py-2 px-3">
                              {r.valid ? (
                                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{t('products.rowValid')}</span>
                              ) : (
                                <span className="text-rose-700 dark:text-rose-400">{(r.errors || []).join('; ')}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ViewMoreFooter
                    visibleCount={importRowsBox.visibleCount}
                    totalCount={importRowsBox.totalCount}
                    initialLimit={10}
                    expanded={importRowsBox.expanded}
                    onToggle={importRowsBox.toggleExpanded}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowImportModal(false)} className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-lg">
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={importBusy || !(importPreview.summary?.valid > 0)}
                    onClick={handleCommitImport}
                    className="px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
                  >
                    {importBusy
                      ? t('products.importingRows')
                      : t('products.commitImportBtn', { count: importPreview.summary?.valid || 0 })}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Quick Restock Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 dark:bg-slate-950/75 p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 animate-scale-in text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0B192C] dark:text-slate-100">
                  {t('products.restockModalTitle')}
                </h2>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  {restockTarget.name} · <span className="font-mono">{restockTarget.sku}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                {t('common.close')}
              </button>
            </div>

            {restockError && (
              <div className="p-2.5 text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-lg">
                {restockError}
              </div>
            )}

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">{t('products.currentStockLabel')}</span>
              <span className="font-bold text-sm tabular-nums text-[#0B192C] dark:text-white">
                {restockTarget.quantity} {restockTarget.unit}
              </span>
            </div>

            <form onSubmit={handleRestock} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('products.restockQty')}
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('products.restockReason')}
                </label>
                <input
                  value={restockReason}
                  onChange={(e) => setRestockReason(e.target.value)}
                  placeholder={t('products.restockReasonPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={restocking}
                  onClick={() => setRestockTarget(null)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={restocking}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-emerald-700 dark:bg-emerald-600 rounded-lg hover:bg-emerald-800 dark:hover:bg-emerald-500 disabled:opacity-60"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>{restocking ? t('common.saving') : t('products.applyRestock')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
