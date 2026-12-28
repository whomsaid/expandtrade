import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  ExternalLink,
  GitBranch,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Search,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Truck,
  UserCheck,
  Users,
  Video,
  Wallet,
  X,
  ZoomIn,
} from 'lucide-react';
import PublicHeader from '../components/PublicHeader.jsx';
import PublicFooter from '../components/PublicFooter.jsx';
import PageBreadcrumb from '../components/PageBreadcrumb.jsx';
import { RevealBlock } from '../hooks/useRevealOnScroll.js';
import StatusBadge from '../components/StatusBadge.jsx';
import UserAvatar from '../components/UserAvatar.jsx';
import ProductImage from '../components/ProductImage.jsx';
import VideoAdPlayer from '../components/VideoAdPlayer.jsx';
import WhatsAppContactButton from '../components/WhatsAppContactButton.jsx';
import GlobalPhoneInput from '../components/GlobalPhoneInput.jsx';
import { formatPhoneDisplay } from '../utils/phone.js';
import { buildBreadcrumbJsonLd, setDynamicSeo, truncateMeta } from '../components/RouteSeoManager.jsx';
import { resolveProductGallery } from '../utils/productImages.js';
import { useAuth } from '../context/AuthContext.jsx';
import { usePlatformConfig } from '../context/PlatformConfigContext.jsx';
import { api, cachedGet, invalidateApiCache } from '../services/api.js';
import { formatDate, formatDateTime, formatMoney } from '../utils/format.js';
import { prefetchRoute } from '../utils/routePrefetch.js';
import { useExpandableList, useSortFeedback } from '../utils/listOrder.js';
import ViewMoreFooter from '../components/ViewMoreFooter.jsx';
import FaqAccordion from '../components/FaqAccordion.jsx';
import DataSkeleton from '../components/DataSkeleton.jsx';
import TiltCard from '../components/TiltCard.jsx';
import { usePublicCatalogRealtime } from '../hooks/useRealtimeEvents.js';
import heroKigaliImg from '../assets/images/hero_kigali_commerce_1794724575172.webp';
import featurePosImg from '../assets/images/feature_pos_inventory_1794724576072.webp';
import featureRetailPosImg from '../assets/images/feature_retail_pos_1795098957916.webp';
import featureFinanceImg from '../assets/images/feature_finance_analytics_1795098958245.webp';
import featureSupplyImg from '../assets/images/feature_supply_orders_1795098958168.webp';
import featureTeamImg from '../assets/images/feature_team_branches_1795098958784.webp';
import featureAiMarketingImg from '../assets/images/feature_ai_marketing_1795098959310.webp';
import projectBiztradeImg from '../assets/images/project_biztrade_africa_1794832786709.webp';
import projectKigaliStoreImg from '../assets/images/project_kigali_store_1794832787098.webp';
import projectElectroVaultImg from '../assets/images/project_electrovault_1794832787681.webp';

const FEATURE_ICONS = [
  Building2,     // Business Management
  ShoppingCart,  // POS
  Boxes,         // Inventory
  Package,       // Products
  Wallet,        // Finance
  Users,         // Employees
  GitBranch,     // Branches
  UserCheck,     // Customers
  Truck,         // Suppliers
  ShoppingBag,   // Orders
  CreditCard,    // Purchases
  BarChart3,     // Reports
  MessageSquare, // Communication
  ClipboardList, // Tasks
  Video,         // Advertising
  Bot,           // AI Assistant
  Bell,          // Notifications
];

const FEATURE_IMAGES = [
  heroKigaliImg,        // Business Management
  featureRetailPosImg,  // POS
  featurePosImg,        // Inventory
  projectKigaliStoreImg,// Products
  featureFinanceImg,    // Finance
  featureTeamImg,       // Employees
  projectBiztradeImg,   // Branches
  heroKigaliImg,        // Customers
  featureSupplyImg,     // Suppliers
  projectElectroVaultImg,// Orders
  featureSupplyImg,     // Purchases
  featureFinanceImg,    // Reports
  featureTeamImg,       // Communication
  featurePosImg,        // Tasks
  featureAiMarketingImg,// Advertising
  featureAiMarketingImg,// AI Assistant
  featureRetailPosImg,  // Notifications
];

function FeatureCardMedia({ src, alt, icon: Icon }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-center text-sky-700 dark:text-sky-400">
        {Icon ? <Icon className="w-7 h-7" /> : null}
      </div>
    );
  }

  return (
    <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800">
      <img
        src={src}
        alt={alt}
        width={800}
        height={600}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}

function ProductLightboxModal({ product, onClose }) {
  const { t } = useTranslation();
  const [activeIdx, setActiveIdx] = useState(0);
  const gallery = useMemo(() => (product ? resolveProductGallery(product) : []), [product]);

  useEffect(() => {
    setActiveIdx(0);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;
  const activeUrl = gallery[activeIdx] || gallery[0] || product.image_url;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#0B192C] dark:text-white truncate">{product.name}</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {product.business_name ? `${product.business_name} · ` : ''}
              {product.category_name || t('public.general')}
              {product.sku ? ` · ${product.sku}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ProductImage
          product={product}
          src={activeUrl}
          alt={product.name}
          loading="eager"
          className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-950"
          imgClassName="object-contain"
        />

        <div className="p-4 sm:p-5 space-y-3 border-t border-slate-200 dark:border-slate-800">
          {gallery.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {gallery.map((imgUrl, idx) => (
                <button
                  key={imgUrl + idx}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`w-16 h-12 rounded-lg overflow-hidden border shrink-0 transition-colors ${
                    idx === activeIdx
                      ? 'border-sky-600 ring-2 ring-sky-500/40'
                      : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                  }`}
                >
                  <ProductImage product={product} src={imgUrl} alt={`${product.name} view ${idx + 1}`} className="w-full h-full" />
                </button>
              ))}
            </div>
          )}

          {product.description && (
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{product.description}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-base font-bold text-[#0B192C] dark:text-sky-300 tabular-nums">
              {formatMoney(product.selling_price, product.currency_code || 'RWF')}
              {product.unit ? (
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400"> / {product.unit}</span>
              ) : null}
            </div>
            {product.business_slug && (
              <Link
                to={`/businesses/${product.business_slug}?q=${encodeURIComponent(product.name)}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500"
              >
                <span>{t('public.viewInStore')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomePage() {
  const { t } = useTranslation();
  const { config } = usePlatformConfig();
  const location = useLocation();
  const [contactForm, setContactForm] = useState({
    full_name: '',
    email: '',
    phone: '+250',
    business_name: '',
    message: '',
  });
  const [contactStatus, setContactStatus] = useState({ type: '', text: '' });
  const [submittingContact, setSubmittingContact] = useState(false);
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const [featuredProducts, setFeaturedProducts] = useState([]);
  const [lightboxProduct, setLightboxProduct] = useState(null);

  const loadFeaturedProducts = useCallback(async () => {
    try {
      const res = await cachedGet('/public/products', { params: { limit: 6, sort: 'newest' }, ttlMs: 30_000 });
      if (Array.isArray(res?.products)) {
        setFeaturedProducts(res.products.slice(0, 6));
      }
    } catch {
      // ignore background home refresh error
    }
  }, []);

  useEffect(() => {
    loadFeaturedProducts();
  }, [loadFeaturedProducts]);

  usePublicCatalogRealtime(
    () => {
      invalidateApiCache('/public/products');
      loadFeaturedProducts();
    },
    { debounceMs: 500 }
  );

  const rawFeatures = t('public.features', { returnObjects: true });
  const platformFeatures = Array.isArray(rawFeatures) ? rawFeatures : [];
  const displayedFeatures = showAllFeatures ? platformFeatures : platformFeatures.slice(0, 8);
  const rawWorkflowSteps = t('public.workflowSteps', { returnObjects: true });
  const workflowSteps = Array.isArray(rawWorkflowSteps) ? rawWorkflowSteps : [];
  const rawBenefits = t('public.benefits', { returnObjects: true });
  const platformBenefits = Array.isArray(rawBenefits) ? rawBenefits : [];
  const benefitsBox = useExpandableList(platformBenefits, { initialLimit: 4, sortNewest: false });
  const rawSectors = t('public.sectors', { returnObjects: true });
  const supportedBusinesses = Array.isArray(rawSectors) ? rawSectors : [];
  const sectorsBox = useExpandableList(supportedBusinesses, { initialLimit: 5, sortNewest: false });
  const rawProofStats = t('public.proofStats', { returnObjects: true });
  const proofStats = Array.isArray(rawProofStats) ? rawProofStats : [];
  const rawFaqItems = t('public.faqItems', { returnObjects: true });
  const faqItems = Array.isArray(rawFaqItems) ? rawFaqItems : [];

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const el = document.getElementById(id);
    if (el) {
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [location.hash]);

  const handleHomeContactSubmit = async (e) => {
    e.preventDefault();
    setSubmittingContact(true);
    setContactStatus({ type: '', text: '' });
    try {
      const { data } = await api.post('/public/contact', contactForm);
      setContactStatus({ type: 'success', text: data.message });
      setContactForm({ full_name: '', email: '', phone: '+250', business_name: '', message: '' });
    } catch (err) {
      setContactStatus({ type: 'error', text: err.message });
    } finally {
      setSubmittingContact(false);
    }
  };

  const socialLinks = [
    { label: 'LinkedIn', url: config.social_linkedin_url },
    { label: 'X / Twitter', url: config.social_x_url },
    { label: 'Instagram', url: config.social_instagram_url },
    { label: 'Facebook', url: config.social_facebook_url },
  ].filter((item) => Boolean(item.url && item.url.trim()));

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />

      {/* 1. Hero Section */}
      <section id="main-content" className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6 animate-fade-up min-w-0">
            <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
              {t('public.heroEyebrow')}
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0B192C] dark:text-white leading-[1.1] [text-wrap:balance]">
              {t('public.heroTitle')}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {t('public.heroDesc')}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/register"
                onMouseEnter={() => prefetchRoute('/register')}
                onFocus={() => prefetchRoute('/register')}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 py-3 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <span>{t('public.getStarted')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/businesses"
                onMouseEnter={() => prefetchRoute('/businesses')}
                onFocus={() => prefetchRoute('/businesses')}
                className="inline-flex items-center min-h-[44px] px-5 py-3 text-sm font-semibold text-[#0B192C] dark:text-white bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                {t('public.exploreDirectory')}
              </Link>
              <a
                href="#features"
                className="inline-flex items-center min-h-[44px] px-4 py-3 text-sm font-semibold text-sky-700 dark:text-sky-400 hover:underline transition-colors whitespace-nowrap shrink-0"
              >
                {t('nav.features')}
              </a>
            </div>
            <div className="pt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
              <span>{t('public.bullet1')}</span>
              <span aria-hidden="true">·</span>
              <span>{t('public.bullet2')}</span>
              <span aria-hidden="true">·</span>
              <span>{t('public.bullet3')}</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col gap-4 animate-fade-up">
            <div className="flex-1 min-h-[280px] sm:min-h-[320px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 relative">
              <img
                src={heroKigaliImg}
                alt={t('public.heroImgAlt')}
                width={1200}
                height={800}
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-transform duration-200 hover:-translate-y-0.5">
                <div className="text-xs font-semibold text-[#0B192C] dark:text-white">{t('public.card1Title')}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{t('public.card1Desc')}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-transform duration-200 hover:-translate-y-0.5">
                <div className="text-xs font-semibold text-[#0B192C] dark:text-white">{t('public.card2Title')}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{t('public.card2Desc')}</div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 transition-transform duration-200 hover:-translate-y-0.5">
                <div className="text-xs font-semibold text-[#0B192C] dark:text-white">{t('public.card3Title')}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{t('public.card3Desc')}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Capability Strip */}
      {proofStats.length > 0 && (
        <section aria-label={t('public.featuresEyebrow')} className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {proofStats.map((stat, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-slate-900 px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-0.5"
              >
                <span className="text-xl sm:text-2xl font-extrabold text-[#0B192C] dark:text-white tabular-nums tracking-tight">
                  {stat.value}
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Featured Client Products Showcase */}
      {featuredProducts.length > 0 && (
        <section aria-label={t('productsPublic.homeSectionTitle')} className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-14 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                  {t('productsPublic.homeEyebrow')}
                </p>
                <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                  {t('productsPublic.homeSectionTitle')}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('productsPublic.homeSectionDesc')}
                </p>
              </div>
              <Link
                to="/products"
                onMouseEnter={() => prefetchRoute('/products')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap shrink-0 self-start sm:self-end"
              >
                <span>{t('productsPublic.browseAllCta')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredProducts.map((p, idx) => (
                <TiltCard
                  as="article"
                  key={p.id}
                  enterIndex={idx}
                  maxTilt={5.5}
                  className="group bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between hover:border-sky-500/40"
                >
                  <div>
                    <div className="relative">
                      <ProductImage
                        product={p}
                        className="aspect-[4/3] w-full border-b border-slate-200 dark:border-slate-800"
                        imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <button
                        type="button"
                        onClick={() => setLightboxProduct(p)}
                        aria-label={t('public.zoomProductImage', { name: p.name })}
                        className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/65 text-white opacity-90 hover:bg-slate-950 transition-colors"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="p-4 sm:p-5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">{p.business_name}</span>
                        <span className={`font-medium shrink-0 ${p.in_stock ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                          {p.in_stock ? t('public.available') : t('public.outOfStock')}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#0B192C] dark:text-white leading-snug line-clamp-1">
                        {p.name}
                      </h3>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {p.category_name || t('public.general')} · {p.unit}
                      </div>
                    </div>
                  </div>
                  <div className="px-4 sm:px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
                    <span className="text-sm font-bold text-[#0B192C] dark:text-sky-300 tabular-nums">
                      {formatMoney(p.selling_price, p.currency_code)}
                    </span>
                    <Link
                      to={`/businesses/${p.business_slug}?q=${encodeURIComponent(p.name)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                    >
                      <span>{t('public.orderOnline')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </TiltCard>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 2. About BizTrade Africa Section */}
      <RevealBlock as="section" id="about" className="scroll-mt-20 max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[260px]">
            <img
              src={featurePosImg}
              alt={t('public.aboutImgAlt')}
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">{t('public.aboutEyebrow')}</p>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                {t('public.aboutTitle')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t('public.aboutDesc')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#0B192C] dark:text-white">{t('public.problemsTitle')}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('public.problemsDesc')}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#0B192C] dark:text-white">{t('public.productivityTitle')}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('public.productivityDesc')}
                </p>
              </div>
            </div>

            <div className="pt-1">
              <Link
                to="/about"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
              >
                <span>{t('public.readFullAbout')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </RevealBlock>

      {/* 3. Comprehensive Features Section (All 17 Modules + Inline View More) */}
      <RevealBlock as="section" id="features" className="scroll-mt-20 bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">{t('public.featuresEyebrow')}</p>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                {t('public.featuresTitle')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.featuresDesc')}
              </p>
            </div>
            <Link
              to="/features"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 self-start md:self-end"
            >
              <span>{t('public.viewAllFeatures')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {displayedFeatures.map((feat, idx) => {
              const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
              const imageSrc = FEATURE_IMAGES[idx % FEATURE_IMAGES.length];
              return (
                <article
                  key={feat.title || idx}
                  className="group bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col hover:border-sky-500/50 dark:hover:border-sky-500/50 transition-[transform,border-color] duration-200 hover:-translate-y-0.5"
                >
                  <FeatureCardMedia src={imageSrc} alt={feat.title} icon={Icon} />
                  <div className="p-4 sm:p-5 space-y-2.5 flex-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-sky-700 dark:text-sky-400 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="text-sm font-semibold text-[#0B192C] dark:text-white leading-snug">{feat.title}</h3>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
                  </div>
                </article>
              );
            })}
          </div>

          {platformFeatures.length > 8 && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {t('public.showingModulesCount', { shown: displayedFeatures.length, total: platformFeatures.length })}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAllFeatures((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{showAllFeatures ? t('public.viewLess') : t('public.viewMore')}</span>
                </button>
                <Link
                  to="/features"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('public.viewAllFeatures')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </RevealBlock>

      {/* 4. How BizTrade Africa Works */}
      <RevealBlock as="section" id="how-it-works" className="scroll-mt-20 max-w-7xl mx-auto px-6 py-20 w-full space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">{t('public.howEyebrow')}</p>
          <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
            {t('public.howTitle')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t('public.howDesc')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {workflowSteps.map((item) => (
            <div
              key={item.step}
              className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-sky-500/40"
            >
              <div className="text-xs font-mono font-bold text-sky-700 dark:text-sky-400">{item.step}.</div>
              <h3 className="text-base font-semibold text-[#0B192C] dark:text-white">{item.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </RevealBlock>

      {/* 5. Platform Benefits & Supported Businesses */}
      <RevealBlock as="section" id="benefits" className="scroll-mt-20 bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 py-20">
        <div className="max-w-7xl mx-auto px-6 space-y-16">
          <div className="space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">{t('public.benefitsEyebrow')}</p>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                {t('public.benefitsTitle')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {benefitsBox.visibleItems.map((b, idx) => (
                <div
                  key={idx}
                  className="bg-slate-50 dark:bg-slate-950 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-emerald-500/40"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-sm font-semibold text-[#0B192C] dark:text-white">{b.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{b.desc}</p>
                </div>
              ))}
            </div>
            <ViewMoreFooter
              totalCount={benefitsBox.totalCount}
              visibleCount={benefitsBox.visibleCount}
              initialLimit={4}
              expanded={benefitsBox.expanded}
              onToggle={benefitsBox.toggleExpanded}
              className="rounded-xl border border-slate-200 dark:border-slate-800"
            />
          </div>

          <div className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-[#0B192C] dark:text-white">{t('public.sectorsTitle')}</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t('public.sectorsDesc')}
                </p>
              </div>
              <Link
                to="/businesses"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
              >
                {t('public.exploreBusinesses')}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {sectorsBox.visibleItems.map((sector, idx) => (
                <div
                  key={idx}
                  className="bg-slate-50 dark:bg-slate-950 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2"
                >
                  <Store className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                  <span className="truncate">{sector}</span>
                </div>
              ))}
            </div>
            <ViewMoreFooter
              totalCount={sectorsBox.totalCount}
              visibleCount={sectorsBox.visibleCount}
              initialLimit={5}
              expanded={sectorsBox.expanded}
              onToggle={sectorsBox.toggleExpanded}
              className="rounded-xl border border-slate-200 dark:border-slate-800"
            />
          </div>
        </div>
      </RevealBlock>

      {/* 6. High-Conversion Onboarding Callout & FAQ Accordion */}
      <RevealBlock as="section" className="bg-slate-50 dark:bg-slate-950 py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="bg-[#0B192C] dark:bg-slate-900 text-white rounded-xl border border-slate-800 p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-sky-400">
                {t('public.croEyebrow')}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                {t('public.croBannerTitle')}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                {t('public.croBannerDesc')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href="#contact"
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#0B192C] bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{t('public.croPrimaryBtn')}</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                to="/pricing"
                onMouseEnter={() => prefetchRoute('/pricing')}
                onFocus={() => prefetchRoute('/pricing')}
                className="inline-flex items-center min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white border border-slate-600 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {t('public.croSecondaryBtn')}
              </Link>
            </div>
          </div>

          <FaqAccordion
            id="faq"
            eyebrow={t('public.faqEyebrow')}
            title={t('public.faqTitle')}
            description={t('public.faqDesc')}
            items={faqItems}
            initialLimit={4}
          />
        </div>
      </RevealBlock>

      {/* 7. Contact Section */}
      <RevealBlock as="section" id="contact" className="scroll-mt-20 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">{t('public.contactEyebrow')}</p>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                {t('public.contactTitle')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.contactDesc')}
              </p>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                <a
                  href={`mailto:${config.support_email || 'allofme140@gmail.com'}`}
                  className="font-medium text-slate-900 dark:text-white hover:underline"
                >
                  {config.support_email || 'allofme140@gmail.com'}
                </a>
              </div>
              {config.support_phone && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <Phone className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                  <a
                    href={`tel:${String(config.support_phone).replace(/\s+/g, '')}`}
                    className="font-medium text-slate-900 dark:text-white tabular-nums hover:underline"
                  >
                    {formatPhoneDisplay(config.support_phone)}
                  </a>
                  {(String(config.support_phone_on_whatsapp) === '1' || config.support_phone_on_whatsapp === true) && (
                    <WhatsAppContactButton
                      phone={config.support_phone}
                      available
                      prefillText={`Hello ${config.platform_name || 'BizTrade Africa'}, I have an inquiry.`}
                      label={t('whatsapp.chatOnWhatsApp')}
                    />
                  )}
                </div>
              )}
              {config.platform_location && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                  <span>{config.platform_location}</span>
                </div>
              )}
            </div>

            {socialLinks.length > 0 && (
              <div className="pt-2 flex flex-wrap gap-3 text-xs">
                {socialLinks.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>{s.label}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleHomeContactSubmit}
            className="lg:col-span-7 bg-slate-50 dark:bg-slate-950 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h3 className="text-base font-bold text-[#0B192C] dark:text-white">{t('public.sendInquiryTitle')}</h3>
            {contactStatus.text && (
              <div
                role="status"
                className={`p-3 rounded-lg text-xs font-medium border ${
                  contactStatus.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900'
                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-900'
                }`}
              >
                {contactStatus.text}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="home-contact-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('auth.fullName')}</label>
                <input
                  id="home-contact-name"
                  required
                  value={contactForm.full_name}
                  onChange={(e) => setContactForm({ ...contactForm, full_name: e.target.value })}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="home-contact-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('common.email')}</label>
                <input
                  id="home-contact-email"
                  required
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="home-contact-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('common.phone')}</label>
                <GlobalPhoneInput
                  id="home-contact-phone"
                  value={contactForm.phone}
                  defaultCountryIso={config.support_phone_country || 'RW'}
                  onChange={(e164) => setContactForm({ ...contactForm, phone: e164 })}
                />
              </div>
              <div>
                <label htmlFor="home-contact-business" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('public.businessName')}</label>
                <input
                  id="home-contact-business"
                  value={contactForm.business_name}
                  onChange={(e) => setContactForm({ ...contactForm, business_name: e.target.value })}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div>
              <label htmlFor="home-contact-message" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('public.message')}</label>
              <textarea
                id="home-contact-message"
                required
                rows={4}
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                placeholder={t('public.messagePlaceholder')}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={submittingContact}
              className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submittingContact ? t('public.sending') : t('public.sendMessage')}
            </button>
          </form>
        </div>
      </RevealBlock>

      <PublicFooter />
      <ProductLightboxModal product={lightboxProduct} onClose={() => setLightboxProduct(null)} />
    </div>
  );
}

export function PublicBusinessesPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [businesses, setBusinesses] = useState([]);
  const [videos, setVideos] = useState([]);
  const [categories, setCategories] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [category, setCategory] = useState(() => searchParams.get('category') || '');
  const [district, setDistrict] = useState(() => searchParams.get('district') || '');
  const [sort, setSort] = useState(() => searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(() => Math.max(1, Number(searchParams.get('page') || 1)));
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Keep local state in sync when URL query changes (e.g. from QuickSearchModal or browser Back/Forward)
  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    const urlCat = searchParams.get('category') || '';
    const urlDist = searchParams.get('district') || '';
    const urlSort = searchParams.get('sort') || 'newest';
    const urlPage = Math.max(1, Number(searchParams.get('page') || 1));
    setSearch(urlQ);
    setDebouncedSearch(urlQ);
    setCategory(urlCat);
    setDistrict(urlDist);
    setSort(urlSort);
    setPage(urlPage);
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (debouncedSearch !== search) {
        setDebouncedSearch(search);
        setPage(1);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  const syncUrlParams = useCallback(
    (next) => {
      const params = new URLSearchParams();
      if (next.q?.trim()) params.set('q', next.q.trim());
      if (next.category) params.set('category', next.category);
      if (next.district) params.set('district', next.district);
      if (next.sort && next.sort !== 'newest') params.set('sort', next.sort);
      if (next.page && next.page > 1) params.set('page', String(next.page));
      setSearchParams(params, { replace: true });
    },
    [setSearchParams]
  );

  useEffect(() => {
    syncUrlParams({ q: debouncedSearch, category, district, sort, page });
  }, [debouncedSearch, category, district, sort, page, syncUrlParams]);

  const { isSorting } = useSortFeedback(`${sort}|${category}|${district}`);

  const loadDirectory = useCallback(async (signal, opts = {}) => {
    const silent = Boolean(opts?.silent);
    const reqSignal = signal instanceof AbortSignal ? signal : undefined;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const params = {
        q: debouncedSearch.trim() || undefined,
        category: category || undefined,
        district: district || undefined,
        sort: sort || 'newest',
        page,
        limit: 24,
      };
      const [bRes, vRes] = await Promise.all([
        api.get('/public/businesses', { params, signal: reqSignal }),
        api.get('/public/videos', { params: { q: params.q, category: params.category }, signal: reqSignal }),
      ]);
      if (reqSignal?.aborted) return;
      setBusinesses(bRes.data.businesses || []);
      setVideos(vRes.data.videos || []);
      setTotalPages(Math.max(1, Number(bRes.data.totalPages || 1)));
      if (bRes.data.categories?.length) setCategories(bRes.data.categories);
      if (bRes.data.districts?.length) setDistricts(bRes.data.districts);
    } catch (err) {
      if (!err?.isCanceled && !silent) {
        setError(err.message);
      }
    } finally {
      if (!reqSignal?.aborted && !silent) {
        setLoading(false);
      }
    }
  }, [debouncedSearch, category, district, sort, page]);

  useEffect(() => {
    const controller = new AbortController();
    loadDirectory(controller.signal);
    return () => controller.abort();
  }, [loadDirectory]);

  usePublicCatalogRealtime(
    () => {
      invalidateApiCache('/public/businesses');
      loadDirectory(undefined, { silent: true });
    },
    { debounceMs: 450 }
  );

  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategory('');
    setDistrict('');
    setSort('newest');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const businessesBox = useExpandableList(businesses, { initialLimit: 6, sortNewest: sort === 'newest' });
  const videosBox = useExpandableList(videos, { initialLimit: 3, sortNewest: true });

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-7xl mx-auto px-6 py-10 w-full space-y-8 animate-fade-up">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <Link to="/" onMouseEnter={() => prefetchRoute('/')} className="hover:text-slate-900 dark:hover:text-white">
              {t('nav.home')}
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-semibold text-slate-900 dark:text-white">{t('nav.businesses')}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/products" onMouseEnter={() => prefetchRoute('/products')} className="text-sky-700 dark:text-sky-400 font-semibold hover:underline">
              {t('productsPublic.browseAllCta')} →
            </Link>
            <Link to="/jobs" onMouseEnter={() => prefetchRoute('/jobs')} className="text-sky-700 dark:text-sky-400 font-semibold hover:underline">
              {t('search.quickJobs')} →
            </Link>
          </div>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-bold text-[#0B192C] dark:text-white">{t('public.directoryTitle')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('public.directorySubtitle')}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-3.5" aria-hidden="true" />
              <input
                aria-label={t('public.searchBusinessesPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('public.searchBusinessesPlaceholder')}
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
            </div>
            <select
              aria-label={t('public.allCategories')}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              <option value="">{t('public.allCategories')}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            {districts.length > 0 && (
              <select
                aria-label={t('public.allLocations')}
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setPage(1);
                }}
                className="min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                <option value="">{t('public.allLocations')}</option>
                {districts.map((dist) => (
                  <option key={dist} value={dist}>{dist}</option>
                ))}
              </select>
            )}
            <select
              aria-label={t('search.sortNewest')}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              <option value="newest">{t('search.sortNewest')}</option>
              <option value="name">{t('search.sortName')}</option>
              <option value="products">{t('search.sortProducts')}</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-lg flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadDirectory()}
              className="px-3 py-1 rounded bg-[#0B192C] dark:bg-sky-600 text-white font-semibold hover:bg-slate-800 dark:hover:bg-sky-500 shrink-0"
            >
              {t('common.retry')}
            </button>
          </div>
        )}

        {loading || isSorting ? (
          <DataSkeleton
            variant="cards"
            mode={isSorting ? 'sorting' : 'fetching'}
            count={6}
            columns={3}
          />
        ) : businesses.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-12 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <Store className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t('public.noBusinessesMatch')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {t('public.noBusinessesMatchDesc')}
            </p>
            {(search || category || district || sort !== 'newest') && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t('common.clearFilters')}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {businessesBox.visibleItems.map((b) => (
                <div
                  key={b.id}
                  onMouseEnter={() => prefetchRoute(`/businesses/${b.slug}`)}
                  className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-5 hover:border-sky-500/40 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      {b.logo_url ? (
                        <img src={b.logo_url} alt={b.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-sm font-bold text-[#0B192C] dark:text-sky-300 shrink-0">
                          {b.name?.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">{b.name}</h2>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{b.category}</div>
                      </div>
                    </div>
                    {b.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">{b.description}</p>
                    )}
                    <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span className="truncate">{b.district}, {b.province}, {b.country}</span>
                      </div>
                      {b.operating_hours && (
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                          <span className="truncate">{b.operating_hours}</span>
                        </div>
                      )}
                    </div>

                    {Array.isArray(b.preview_products) && b.preview_products.length > 0 && (
                      <div className="pt-1">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {b.preview_products.slice(0, 4).map((prod) => (
                            <Link
                              key={prod.id}
                              to={`/businesses/${b.slug}?q=${encodeURIComponent(prod.name)}`}
                              title={`${prod.name} — ${formatMoney(prod.selling_price, b.currency_code)}`}
                              className="group/thumb block rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800"
                            >
                              <ProductImage
                                product={prod}
                                alt={prod.name}
                                className="aspect-[4/3] w-full"
                                imgClassName="transition-transform duration-200 group-hover/thumb:scale-105"
                              />
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {b.product_count} {t('public.productsCount')} · {b.review_count > 0 ? `${b.avg_rating}★ (${b.review_count})` : t('public.noReviewsYet')}
                    </div>
                    <Link
                      to={`/businesses/${b.slug}`}
                      onFocus={() => prefetchRoute(`/businesses/${b.slug}`)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap"
                    >
                      {t('public.viewCatalog')}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
            <ViewMoreFooter
              totalCount={businessesBox.totalCount}
              visibleCount={businessesBox.visibleCount}
              initialLimit={6}
              expanded={businessesBox.expanded}
              onToggle={businessesBox.toggleExpanded}
              className="rounded-xl border border-slate-200 dark:border-slate-800"
            />

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 disabled:opacity-50"
                >
                  {t('common.previous')}
                </button>
                <span className="text-slate-600 dark:text-slate-400 tabular-nums">
                  {t('common.pageOf', { page, total: totalPages })}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 disabled:opacity-50"
                >
                  {t('common.next')}
                </button>
              </div>
            )}
          </>
        )}

        {!loading && videosBox.totalCount > 0 && (
          <section className="space-y-4 pt-4">
            <div>
              <h2 className="text-xl font-bold text-[#0B192C] dark:text-white">{t('public.featuredVideosTitle')}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t('public.featuredVideosDesc')}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {videosBox.visibleItems.map((vid) => (
                <VideoAdPlayer key={vid.id} video={vid} showBusiness />
              ))}
            </div>
            <ViewMoreFooter
              totalCount={videosBox.totalCount}
              visibleCount={videosBox.visibleCount}
              initialLimit={3}
              expanded={videosBox.expanded}
              onToggle={videosBox.toggleExpanded}
              className="rounded-xl border border-slate-200 dark:border-slate-800"
            />
          </section>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicBusinessDetailPage() {
  const { t } = useTranslation();
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [catalogQuery, setCatalogQuery] = useState(() => searchParams.get('q') || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cart, setCart] = useState({});
  const [branchId, setBranchId] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);

  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '', product_id: '' });
  const [contactMsg, setContactMsg] = useState('');
  const [lightboxProduct, setLightboxProduct] = useState(null);
  const [selectedImageMap, setSelectedImageMap] = useState({});

  useEffect(() => {
    setCatalogQuery(searchParams.get('q') || '');
  }, [searchParams]);

  const loadDetail = useCallback(async (signal, opts = {}) => {
    const silent = Boolean(opts?.silent);
    const reqSignal = signal instanceof AbortSignal ? signal : undefined;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await api.get(`/public/businesses/${slug}`, { signal: reqSignal });
      if (reqSignal?.aborted) return;
      setData(res.data);
      if (res.data?.business?.name) {
        const b = res.data.business;
        const origin = window.location.origin;
        const pageUrl = `${origin}/businesses/${b.slug}`;
        const bizImage = b.logo_url
          ? (b.logo_url.startsWith('http') ? b.logo_url : `${origin}${b.logo_url}`)
          : `${origin}/og-share.jpg`;
        const reviewList = res.data.reviews || [];
        const avgRating = reviewList.length
          ? Number((reviewList.reduce((acc, r) => acc + Number(r.rating || 0), 0) / reviewList.length).toFixed(1))
          : null;
        const productOffers = (res.data.products || []).slice(0, 15).map((p) => ({
          '@type': 'Product',
          name: p.name,
          sku: p.sku || undefined,
          description: p.description || p.name,
          image: p.image_url ? (p.image_url.startsWith('http') ? p.image_url : `${origin}${p.image_url}`) : undefined,
          offers: {
            '@type': 'Offer',
            priceCurrency: b.currency_code || 'RWF',
            price: String(p.selling_price || 0),
            availability: p.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: pageUrl,
          },
        }));

        const localBusinessNode = {
          '@type': 'LocalBusiness',
          name: b.name,
          description: b.description || `${b.name} storefront and verified product catalog in ${b.district}, ${b.country}.`,
          url: pageUrl,
          image: bizImage,
          telephone: b.phone || undefined,
          email: b.email || undefined,
          openingHours: b.operating_hours || undefined,
          address: {
            '@type': 'PostalAddress',
            streetAddress: b.physical_address || undefined,
            addressLocality: b.district || undefined,
            addressRegion: b.province || undefined,
            addressCountry: b.country || 'RW',
          },
          ...(avgRating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: avgRating, reviewCount: reviewList.length } } : {}),
          ...(productOffers.length
            ? {
                hasOfferCatalog: {
                  '@type': 'OfferCatalog',
                  name: `${b.name} Catalog`,
                  itemListElement: productOffers,
                },
              }
            : {}),
        };

        const breadcrumb = buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Businesses', path: '/businesses' },
          { name: b.name, path: `/businesses/${b.slug}` },
        ]);

        setDynamicSeo({
          title: truncateMeta(`${b.name} — ${b.category} | BizTrade Africa`, 60),
          description: truncateMeta(
            b.description ||
              `Shop verified products, explore branches, and contact ${b.name} in ${b.district}, ${b.country} on BizTrade Africa.`,
            160
          ),
          image: bizImage,
          imageAlt: `${b.name} storefront on BizTrade Africa`,
          structuredData: {
            '@context': 'https://schema.org',
            '@graph': [localBusinessNode, ...(breadcrumb ? [breadcrumb] : [])],
          },
        });
      }
      if (res.data.branches?.length) {
        setBranchId((prev) => prev || String(res.data.branches[0].id));
      }
    } catch (err) {
      if (!err?.isCanceled && !silent) {
        setError(err.message);
      }
    } finally {
      if (!reqSignal?.aborted && !silent) {
        setLoading(false);
      }
    }
  }, [slug]);

  useEffect(() => {
    const controller = new AbortController();
    loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail]);

  usePublicCatalogRealtime(
    () => {
      invalidateApiCache(`/public/businesses/${slug}`);
      loadDetail(undefined, { silent: true });
    },
    { businessId: data?.business?.id || null, debounceMs: 400 }
  );

  const filteredProducts = useMemo(() => {
    const items = data?.products || [];
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.category_name?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
    );
  }, [data?.products, catalogQuery]);

  const detailVideosBox = useExpandableList(data?.videos || [], { initialLimit: 3, sortNewest: true });
  const detailVacanciesBox = useExpandableList(data?.vacancies || [], { initialLimit: 3, sortNewest: true });
  const detailProductsBox = useExpandableList(filteredProducts, { initialLimit: 6, sortNewest: true });
  const detailReviewsBox = useExpandableList(data?.reviews || [], { initialLimit: 5, sortNewest: true });

  const adjustQty = (productId, delta) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[productId] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const cartItems = (data?.products || []).filter((p) => cart[p.id] > 0);
  const cartTotal = cartItems.reduce((sum, p) => sum + Number(p.selling_price) * cart[p.id], 0);

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    if (!cartItems.length) return;
    setError('');
    setNotice('');
    setSubmittingOrder(true);
    try {
      const res = await api.post('/customer/orders', {
        business_id: data.business.id,
        branch_id: branchId ? Number(branchId) : null,
        delivery_address: deliveryAddress,
        notes: orderNotes,
        items: cartItems.map((p) => ({ product_id: p.id, quantity: cart[p.id] })),
      });
      setCart({});
      setDeliveryAddress('');
      setOrderNotes('');
      setNotice(res.data.message);
      invalidateApiCache('/public/');
      await loadDetail();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/customer/businesses/${data.business.id}/reviews`, {
        rating: Number(reviewForm.rating),
        comment: reviewForm.comment,
        product_id: reviewForm.product_id ? Number(reviewForm.product_id) : null,
      });
      setReviewForm({ rating: 5, comment: '', product_id: '' });
      setNotice(res.data.message);
      await loadDetail();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleContactBusiness = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/customer/businesses/${data.business.id}/contact`, { message: contactMsg });
      setContactMsg('');
      setNotice(res.data.message);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-7xl mx-auto px-6 py-10 w-full space-y-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            <Link to="/" onMouseEnter={() => prefetchRoute('/')} className="hover:text-slate-900 dark:hover:text-white">
              {t('nav.home')}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            <Link to="/businesses" onMouseEnter={() => prefetchRoute('/businesses')} className="hover:text-slate-900 dark:hover:text-white">
              {t('nav.businesses')}
            </Link>
            {data?.business?.name && (
              <>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                <span className="font-semibold text-slate-900 dark:text-white truncate">{data.business.name}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate('/businesses')}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('public.backToDirectory')}</span>
          </button>
        </nav>

        {error && <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-lg">{error}</div>}
        {notice && (
          <div className="p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-lg flex items-center justify-between gap-4">
            <span>{notice}</span>
            {user && !user.is_platform_admin && (
              <Link to="/customer" className="font-semibold underline whitespace-nowrap">{t('public.viewInCustomerPortal')} →</Link>
            )}
          </div>
        )}

        {loading ? (
          <DataSkeleton variant="detail" />
        ) : !data?.business ? (
          <div className="bg-white dark:bg-slate-900 p-8 rounded-xl border border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
            {t('public.businessNotFound')}
          </div>
        ) : (
          <>
            {/* Business Profile Header */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                {data.business.logo_url ? (
                  <img src={data.business.logo_url} alt={data.business.name} referrerPolicy="no-referrer" className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-lg font-bold text-[#0B192C] dark:text-sky-300 shrink-0">
                    {data.business.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold text-[#0B192C] dark:text-white">{data.business.name}</h1>
                    {data.business.business_code && (
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{data.business.business_code}</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">{data.business.category} · {data.business.physical_address}, {data.business.district}</div>
                  {data.business.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl pt-1">{data.business.description}</p>
                  )}
                </div>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 shrink-0">
                <div>{t('common.phone')}: <span className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">{data.business.phone}</span></div>
                <div>{t('common.email')}: <span className="font-medium text-slate-900 dark:text-slate-100">{data.business.email}</span></div>
                {data.business.operating_hours && (
                  <div>{t('public.hours')}: <span className="font-medium text-slate-900 dark:text-slate-100">{data.business.operating_hours}</span></div>
                )}
                {Boolean(data.business.phone_on_whatsapp) && (
                  <div className="pt-1">
                    <WhatsAppContactButton
                      phone={data.business.phone}
                      available={Boolean(data.business.phone_on_whatsapp)}
                      label={t('whatsapp.chatOnWhatsApp')}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Published Business Promotional Videos */}
            {detailVideosBox.totalCount > 0 && (
              <section className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#0B192C] dark:text-white">{t('public.promoVideos')}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('public.promoVideosBy')} {data.business.name}.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {detailVideosBox.visibleItems.map((vid) => (
                    <VideoAdPlayer key={vid.id} video={vid} />
                  ))}
                </div>
                <ViewMoreFooter
                  totalCount={detailVideosBox.totalCount}
                  visibleCount={detailVideosBox.visibleCount}
                  initialLimit={3}
                  expanded={detailVideosBox.expanded}
                  onToggle={detailVideosBox.toggleExpanded}
                  className="rounded-xl border border-slate-200 dark:border-slate-800"
                />
              </section>
            )}

            {/* Open Job Vacancies at This Business */}
            {detailVacanciesBox.totalCount > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#0B192C] dark:text-white">{t('public.openPositions')}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('public.openPositionsDesc')} {data.business.name}.
                    </p>
                  </div>
                  <Link to="/jobs" className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline">
                    {t('public.viewAllJobs')} →
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {detailVacanciesBox.visibleItems.map((vac) => (
                    <div key={vac.id} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-3 text-xs">
                      <div className="space-y-1">
                        <div className="font-bold text-sm text-slate-900 dark:text-white">{vac.title}</div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {vac.department || t('public.general')} · {vac.location}
                        </div>
                        {vac.application_deadline && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {t('public.deadline')}: {formatDate(vac.application_deadline)}
                          </div>
                        )}
                      </div>
                      <Link
                        to={`/jobs/${vac.id}`}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500"
                      >
                        {t('public.viewVacancyApply')}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ))}
                </div>
                <ViewMoreFooter
                  totalCount={detailVacanciesBox.totalCount}
                  visibleCount={detailVacanciesBox.visibleCount}
                  initialLimit={3}
                  expanded={detailVacanciesBox.expanded}
                  onToggle={detailVacanciesBox.toggleExpanded}
                  className="rounded-xl border border-slate-200 dark:border-slate-800"
                />
              </section>
            )}

            {/* Catalog + Customer Order Builder */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-[#0B192C] dark:text-white">{t('public.publishedProducts')}</h2>
                  {data.products.length > 0 && (
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        value={catalogQuery}
                        onChange={(e) => setCatalogQuery(e.target.value)}
                        placeholder={t('search.filterCatalogPlaceholder')}
                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>
                {detailProductsBox.totalCount === 0 ? (
                  <div className="bg-white dark:bg-slate-900 p-8 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-3">
                    <span>{catalogQuery ? t('search.noMatches') : t('public.noCatalogItems')}</span>
                    {catalogQuery && (
                      <button
                        type="button"
                        onClick={() => setCatalogQuery('')}
                        className="px-3 py-1 text-xs font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        {t('common.clearFilters')}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {detailProductsBox.visibleItems.map((p, idx) => {
                        const gallery = resolveProductGallery(p);
                        const activeImg = selectedImageMap[p.id] || gallery[0];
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
                                  src={activeImg}
                                  alt={p.name}
                                  className="aspect-[4/3] w-full border-b border-slate-100 dark:border-slate-800"
                                  imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setLightboxProduct({ ...p, business_name: data.business.name, currency_code: data.business.currency_code })}
                                  aria-label={t('public.zoomProductImage', { name: p.name })}
                                  className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/65 text-white hover:bg-slate-950 transition-colors"
                                >
                                  <ZoomIn className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {gallery.length > 1 && (
                                <div className="px-4 pt-2.5 flex items-center gap-1.5 overflow-x-auto">
                                  {gallery.slice(0, 4).map((url, idx) => (
                                    <button
                                      key={url + idx}
                                      type="button"
                                      onClick={() => setSelectedImageMap((prev) => ({ ...prev, [p.id]: url }))}
                                      className={`w-10 h-8 rounded overflow-hidden border shrink-0 ${
                                        activeImg === url
                                          ? 'border-sky-600 ring-1 ring-sky-500/40'
                                          : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                                      }`}
                                    >
                                      <ProductImage product={p} src={url} alt={`${p.name} thumbnail ${idx + 1}`} className="w-full h-full" />
                                    </button>
                                  ))}
                                </div>
                              )}

                              <div className="p-4 space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">{p.name}</h3>
                                  <span className={`text-[11px] font-medium shrink-0 ${p.in_stock ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
                                    {p.in_stock ? t('public.available') : t('public.outOfStock')}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {p.category_name || t('public.general')} · {p.unit}
                                  {p.sku ? ` · ${p.sku}` : ''}
                                </div>
                                {p.description && <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{p.description}</p>}
                              </div>
                            </div>

                            <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                              <div className="text-sm font-bold text-[#0B192C] dark:text-sky-300 tabular-nums">
                                {formatMoney(p.selling_price, data.business.currency_code)}
                              </div>
                              <div className="flex items-center gap-2">
                                {cart[p.id] > 0 ? (
                                  <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                                    <button type="button" onClick={() => adjustQty(p.id, -1)} className="px-2.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800">-</button>
                                    <span className="px-2 font-semibold tabular-nums">{cart[p.id]}</span>
                                    <button type="button" onClick={() => adjustQty(p.id, 1)} className="px-2.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800">+</button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!p.in_stock}
                                    onClick={() => adjustQty(p.id, 1)}
                                    className="px-3 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40"
                                  >
                                    {t('public.addToOrder')}
                                  </button>
                                )}
                              </div>
                            </div>
                          </TiltCard>
                        );
                      })}
                    </div>
                    <ViewMoreFooter
                      totalCount={detailProductsBox.totalCount}
                      visibleCount={detailProductsBox.visibleCount}
                      initialLimit={6}
                      expanded={detailProductsBox.expanded}
                      onToggle={detailProductsBox.toggleExpanded}
                      className="rounded-xl border border-slate-200 dark:border-slate-800"
                    />
                  </>
                )}
              </div>

              <div className="lg:col-span-4 space-y-6">
                <form onSubmit={handlePlaceOrder} className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#0B192C] dark:text-white">{t('public.orderBasket')}</h2>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{cartItems.length} {t('public.itemCount')}</span>
                  </div>

                  {cartItems.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('public.selectCatalogHint')}</p>
                  ) : (
                    <>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {cartItems.map((item) => (
                          <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <ProductImage
                                product={item}
                                className="w-8 h-8 rounded-md border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                              <div className="truncate">{item.name} × {cart[item.id]}</div>
                            </div>
                            <div className="font-semibold tabular-nums shrink-0">
                              {formatMoney(Number(item.selling_price) * cart[item.id], data.business.currency_code)}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-sm font-bold text-[#0B192C] dark:text-white">
                        <span>{t('public.estimatedTotal')}</span>
                        <span className="tabular-nums">{formatMoney(cartTotal, data.business.currency_code)}</span>
                      </div>

                      {data.branches.length > 0 && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('public.fulfillmentBranch')}</label>
                          <select
                            value={branchId}
                            onChange={(e) => setBranchId(e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {data.branches.map((br) => (
                              <option key={br.id} value={br.id}>{br.name} ({br.district || br.province})</option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('public.deliveryAddress')}</label>
                        <input
                          required
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder={t('public.deliveryAddressPlaceholder')}
                          className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('public.orderNotes')}</label>
                        <input
                          value={orderNotes}
                          onChange={(e) => setOrderNotes(e.target.value)}
                          placeholder={t('public.orderNotesPlaceholder')}
                          className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      {user ? (
                        <button
                          type="submit"
                          disabled={submittingOrder}
                          className="w-full py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-60"
                        >
                          {submittingOrder ? t('public.submittingOrder') : t('public.placeOrder')}
                        </button>
                      ) : (
                        <Link
                          to="/login"
                          className="btn-auth-login-live block text-center w-full py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500"
                        >
                          {t('public.signInPlaceOrder')}
                        </Link>
                      )}
                    </>
                  )}
                </form>

                {/* Contact Business */}
                <form onSubmit={handleContactBusiness} className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0B192C] dark:text-white">
                    <MessageSquare className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    <span>{t('public.messageBusiness')}</span>
                  </div>
                  <textarea
                    required
                    rows={3}
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    placeholder={t('public.messageBusinessPlaceholder')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  {user ? (
                    <button type="submit" className="w-full py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500">
                      {t('public.sendMessage')}
                    </button>
                  ) : (
                    <Link to="/login" className="btn-auth-login-live block text-center py-2 text-xs font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800">
                      {t('public.signInMessageBusiness')}
                    </Link>
                  )}
                </form>
              </div>
            </div>

            {/* Reviews Section */}
            <section className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0B192C] dark:text-white">{t('public.customerReviews')} ({data.reviews.length})</h2>
              </div>

              {data.allow_customer_reviews && (
                <form onSubmit={handleSubmitReview} className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 text-xs">
                  <select
                    value={reviewForm.rating}
                    onChange={(e) => setReviewForm({ ...reviewForm, rating: e.target.value })}
                    className="md:col-span-2 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="5">5 {t('public.stars')}</option>
                    <option value="4">4 {t('public.stars')}</option>
                    <option value="3">3 {t('public.stars')}</option>
                    <option value="2">2 {t('public.stars')}</option>
                    <option value="1">1 {t('public.star')}</option>
                  </select>
                  <select
                    value={reviewForm.product_id}
                    onChange={(e) => setReviewForm({ ...reviewForm, product_id: e.target.value })}
                    className="md:col-span-3 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="">{t('public.generalBusinessReview')}</option>
                    {data.products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <input
                    required
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                    placeholder={t('public.shareReviewPlaceholder')}
                    className="md:col-span-5 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  {user ? (
                    <button type="submit" className="md:col-span-2 px-4 py-2 font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500">
                      {t('public.submitReview')}
                    </button>
                  ) : (
                    <Link to="/login" className="btn-auth-login-live md:col-span-2 text-center px-4 py-2 font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800">
                      {t('nav.signIn')}
                    </Link>
                  )}
                </form>
              )}

              {detailReviewsBox.totalCount === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('public.noReviewsSubmitted')}</p>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {detailReviewsBox.visibleItems.map((rev) => (
                      <div key={rev.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                            <UserAvatar src={rev.customer_avatar} name={rev.customer_name} size="xs" />
                            <span>{rev.customer_name} {rev.product_name ? `· ${rev.product_name}` : ''}</span>
                          </div>
                          <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-500" />
                            <span>{rev.rating}/5</span>
                            <span className="text-slate-400 dark:text-slate-500 font-normal ml-2">{formatDate(rev.created_at)}</span>
                          </div>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                  <ViewMoreFooter
                    totalCount={detailReviewsBox.totalCount}
                    visibleCount={detailReviewsBox.visibleCount}
                    initialLimit={5}
                    expanded={detailReviewsBox.expanded}
                    onToggle={detailReviewsBox.toggleExpanded}
                    className="-mx-6 -mb-6 rounded-b-xl"
                  />
                </>
              )}
            </section>
          </>
        )}
      </main>
      <PublicFooter />
      <ProductLightboxModal product={lightboxProduct} onClose={() => setLightboxProduct(null)} />
    </div>
  );
}

export function PublicProductsPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [category, setCategory] = useState(() => searchParams.get('category') || '');
  const [businessId, setBusinessId] = useState(() => searchParams.get('business_id') || '');
  const [inStockOnly, setInStockOnly] = useState(() => searchParams.get('in_stock') !== '0');
  const [sort, setSort] = useState(() => searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(() => Math.max(1, Number(searchParams.get('page') || 1)));
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lightboxProduct, setLightboxProduct] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (debouncedSearch !== search) {
        setDebouncedSearch(search);
        setPage(1);
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
    if (category) params.set('category', category);
    if (businessId) params.set('business_id', businessId);
    if (!inStockOnly) params.set('in_stock', '0');
    if (sort && sort !== 'newest') params.set('sort', sort);
    if (page > 1) params.set('page', String(page));
    setSearchParams(params, { replace: true });
  }, [debouncedSearch, category, businessId, inStockOnly, sort, page, setSearchParams]);

  const { isSorting } = useSortFeedback(`${sort}|${category}|${businessId}|${inStockOnly}`);

  const loadProducts = useCallback(async (signal, opts = {}) => {
    const silent = Boolean(opts?.silent);
    const reqSignal = signal instanceof AbortSignal ? signal : undefined;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const { data } = await api.get('/public/products', {
        params: {
          q: debouncedSearch.trim() || undefined,
          category: category || undefined,
          business_id: businessId || undefined,
          in_stock: inStockOnly ? '1' : '0',
          sort: sort || 'newest',
          page,
          limit: 24,
        },
        signal: reqSignal,
      });
      if (reqSignal?.aborted) return;
      const items = data.products || [];
      setProducts(items);
      setTotalPages(Math.max(1, Number(data.totalPages || 1)));
      setTotalCount(Number(data.total || items.length));
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (Array.isArray(data.businesses)) setBusinesses(data.businesses);

      const origin = window.location.origin;
      const productsBreadcrumb = buildBreadcrumbJsonLd([
        { name: 'Home', path: '/' },
        { name: 'Products', path: '/products' },
      ]);
      setDynamicSeo({
        title: 'Client Product Marketplace | BizTrade Africa',
        description:
          'Browse verified products with full photography, live stock availability, and transparent pricing across African businesses on BizTrade Africa.',
        canonicalPath: '/products',
        structuredData: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CollectionPage',
              name: 'BizTrade Africa Product Marketplace',
              url: `${origin}/products`,
              isPartOf: { '@type': 'WebSite', url: origin },
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: items.length,
                itemListElement: items.slice(0, 12).map((p, idx) => ({
                  '@type': 'ListItem',
                  position: idx + 1,
                  item: {
                    '@type': 'Product',
                    name: p.name,
                    sku: p.sku || undefined,
                    image: p.image_url ? (p.image_url.startsWith('http') ? p.image_url : `${origin}${p.image_url}`) : undefined,
                    offers: {
                      '@type': 'Offer',
                      priceCurrency: p.currency_code || 'RWF',
                      price: String(p.selling_price || 0),
                      availability: p.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                    },
                  },
                })),
              },
            },
            ...(productsBreadcrumb ? [productsBreadcrumb] : []),
          ],
        },
      });
    } catch (err) {
      if (!err?.isCanceled && !silent) setError(err.message);
    } finally {
      if (!reqSignal?.aborted && !silent) setLoading(false);
    }
  }, [debouncedSearch, category, businessId, inStockOnly, sort, page]);

  useEffect(() => {
    const controller = new AbortController();
    loadProducts(controller.signal);
    return () => controller.abort();
  }, [loadProducts]);

  usePublicCatalogRealtime(
    () => {
      invalidateApiCache('/public/products');
      loadProducts(undefined, { silent: true });
    },
    { businessId: businessId || null, debounceMs: 400 }
  );

  const productsBox = useExpandableList(products, { initialLimit: 9, sortNewest: sort === 'newest' });

  const handleReset = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategory('');
    setBusinessId('');
    setInStockOnly(true);
    setSort('newest');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-10 w-full space-y-8 animate-fade-up">
        <PageBreadcrumb
          fallbackTo="/"
          items={[
            { label: t('nav.home'), to: '/' },
            { label: t('nav.products') },
          ]}
          rightLink={{ label: t('public.exploreBusinesses'), to: '/businesses' }}
        />

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-bold text-[#0B192C] dark:text-white tracking-tight">
              {t('productsPublic.pageTitle')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('productsPublic.pageSubtitle', { count: totalCount })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <div className="relative min-w-0 w-full sm:w-60 sm:flex-1 lg:flex-none">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" aria-hidden="true" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('productsPublic.searchPlaceholder')}
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              aria-label={t('public.allCategories')}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="">{t('public.allCategories')}</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <select
              aria-label={t('productsPublic.allStores')}
              value={businessId}
              onChange={(e) => {
                setBusinessId(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="">{t('productsPublic.allStores')}</option>
              {businesses.map((biz) => (
                <option key={biz.id} value={biz.id}>{biz.name}</option>
              ))}
            </select>

            <select
              aria-label={t('search.sortNewest')}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] px-3 py-2 text-xs sm:text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="newest">{t('search.sortNewest')}</option>
              <option value="price_asc">{t('productsPublic.sortPriceLowHigh')}</option>
              <option value="price_desc">{t('productsPublic.sortPriceHighLow')}</option>
              <option value="name">{t('search.sortName')}</option>
            </select>

            <label className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
              />
              <span>{t('productsPublic.inStockOnly')}</span>
            </label>
          </div>
        </div>

        {error && (
          <div className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-lg flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadProducts()}
              className="px-3 py-1 rounded bg-[#0B192C] dark:bg-sky-600 text-white font-semibold"
            >
              {t('common.retry')}
            </button>
          </div>
        )}

        {loading || isSorting ? (
          <DataSkeleton variant="cards" mode={isSorting ? 'sorting' : 'fetching'} count={6} columns={3} />
        ) : productsBox.totalCount === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-12 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <Package className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('productsPublic.emptyTitle')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('productsPublic.emptyDesc')}</p>
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t('common.clearFilters')}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {productsBox.visibleItems.map((p, idx) => (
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
                        alt={p.name}
                        className="aspect-[4/3] w-full border-b border-slate-100 dark:border-slate-800"
                        imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <button
                        type="button"
                        onClick={() => setLightboxProduct(p)}
                        aria-label={t('public.zoomProductImage', { name: p.name })}
                        className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-950/65 text-white hover:bg-slate-950 transition-colors"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <Link
                          to={`/businesses/${p.business_slug}`}
                          className="font-semibold text-sky-700 dark:text-sky-400 hover:underline truncate"
                        >
                          {p.business_name}
                        </Link>
                        <span className={`font-medium shrink-0 ${p.in_stock ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                          {p.in_stock ? t('public.available') : t('public.outOfStock')}
                        </span>
                      </div>

                      <h2 className="text-base font-bold text-[#0B192C] dark:text-white leading-snug">
                        {p.name}
                      </h2>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {p.category_name || t('public.general')} · {p.unit}
                        {p.sku ? ` · ${p.sku}` : ''}
                      </div>

                      {p.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {p.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="text-base font-bold text-[#0B192C] dark:text-sky-300 tabular-nums">
                      {formatMoney(p.selling_price, p.currency_code)}
                    </div>
                    <Link
                      to={`/businesses/${p.business_slug}?q=${encodeURIComponent(p.name)}`}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 whitespace-nowrap"
                    >
                      <span>{t('public.orderOnline')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </TiltCard>
              ))}
            </div>

            <ViewMoreFooter
              totalCount={productsBox.totalCount}
              visibleCount={productsBox.visibleCount}
              initialLimit={9}
              expanded={productsBox.expanded}
              onToggle={productsBox.toggleExpanded}
              className="rounded-xl border border-slate-200 dark:border-slate-800"
            />

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 disabled:opacity-50"
                >
                  {t('common.previous')}
                </button>
                <span className="text-slate-600 dark:text-slate-400 tabular-nums">
                  {t('common.pageOf', { page, total: totalPages })}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 disabled:opacity-50"
                >
                  {t('common.next')}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      <PublicFooter />
      <ProductLightboxModal product={lightboxProduct} onClose={() => setLightboxProduct(null)} />
    </div>
  );
}

export function FeaturesPage() {
  const { t } = useTranslation();
  const rawModules = t('public.featuresPageModules', { returnObjects: true });
  const modules = Array.isArray(rawModules) ? rawModules : [];
  const modulesBox = useExpandableList(modules, { initialLimit: 6, sortNewest: false });

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 w-full space-y-10 sm:space-y-12 animate-fade-up">
        <PageBreadcrumb
          fallbackTo="/"
          items={[
            { label: t('nav.home'), to: '/' },
            { label: t('nav.features') },
          ]}
          rightLink={{ label: t('nav.pricing'), to: '/pricing' }}
        />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-400">{t('public.featuresEyebrow')}</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0B192C] dark:text-white [text-wrap:balance]">{t('public.featuresPageTitle')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('public.featuresPageSubtitle')}
            </p>
          </div>
          <Link
            to="/register"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0 self-start md:self-end"
          >
            <span>{t('public.getStarted')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {modulesBox.visibleItems.map((mod, idx) => {
              const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
              const imageSrc = FEATURE_IMAGES[idx % FEATURE_IMAGES.length];
              return (
                <article
                  key={mod.title || idx}
                  className="group bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col hover:border-sky-500/50 dark:hover:border-sky-500/50 transition-[transform,border-color] duration-200 hover:-translate-y-0.5"
                >
                  <FeatureCardMedia src={imageSrc} alt={mod.title} icon={Icon} />
                  <div className="p-5 sm:p-6 space-y-2.5 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-mono text-sky-700 dark:text-sky-400 font-semibold tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-sky-700 dark:text-sky-400 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">{mod.title}</h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{mod.desc}</p>
                  </div>
                </article>
              );
            })}
          </div>
          <ViewMoreFooter
            totalCount={modulesBox.totalCount}
            visibleCount={modulesBox.visibleCount}
            initialLimit={6}
            expanded={modulesBox.expanded}
            onToggle={modulesBox.toggleExpanded}
            className="rounded-xl border border-slate-200 dark:border-slate-800"
          />
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PricingPage() {
  const { t } = useTranslation();
  const [plans, setPlans] = useState([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [billing, setBilling] = useState('monthly');

  useEffect(() => {
    let active = true;
    cachedGet('/subscriptions/plans', { ttlMs: 120_000 })
      .then((data) => {
        if (active) setPlans(data?.plans || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-7xl mx-auto px-6 py-12 space-y-12 w-full">
        <PageBreadcrumb
          fallbackTo="/"
          items={[
            { label: t('nav.home'), to: '/' },
            { label: t('nav.pricing') },
          ]}
          rightLink={{ label: t('nav.features'), to: '/features' }}
        />

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-3xl font-bold text-[#0B192C] dark:text-white tracking-tight">{t('public.pricingTitle')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('public.pricingSubtitle')}
            </p>
          </div>
          <div className="inline-flex p-1 bg-slate-200/80 dark:bg-slate-800 rounded-lg self-start shrink-0" role="group" aria-label={t('public.pricingTitle')}>
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              aria-pressed={billing === 'monthly'}
              className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                billing === 'monthly'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t('public.monthlyBilling')}
            </button>
            <button
              type="button"
              onClick={() => setBilling('annual')}
              aria-pressed={billing === 'annual'}
              className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                billing === 'annual'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t('public.annualBilling')}
            </button>
          </div>
        </div>

        {loadingPlans ? (
          <DataSkeleton variant="cards" count={4} columns={4} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {plans.map((plan) => {
              const monthly = Number(plan.monthly_price_rwf || 0);
              const annual = Number(plan.annual_price_rwf || 0);
              const price = billing === 'annual' ? annual : monthly;
              const monthlyEquivalent = billing === 'annual' && annual > 0 ? Math.round(annual / 12) : monthly;
              const annualBaseline = monthly * 12;
              const annualSavingsRwf = annualBaseline > annual ? annualBaseline - annual : 0;
              const isFeatured = plan.code === 'business';

              return (
                <div
                  key={plan.id}
                  className={`bg-white dark:bg-slate-900 p-6 rounded-xl border flex flex-col justify-between space-y-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    isFeatured
                      ? 'border-sky-600 dark:border-sky-500 ring-1 ring-sky-600 dark:ring-sky-500'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-4">
                    <div>
                      {isFeatured && (
                        <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 mb-1">
                          {t('pricing.recommendedPlan')}
                        </div>
                      )}
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">{plan.name}</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{plan.target_audience}</p>
                    </div>
                    <div className="space-y-1">
                      <div className="text-2xl font-bold text-[#0B192C] dark:text-white tabular-nums">
                        {formatMoney(price, 'RWF')}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          {' '}
                          / {billing === 'annual' ? t('public.yearUnit') : t('public.monthUnit')}
                        </span>
                      </div>
                      {billing === 'annual' && monthlyEquivalent > 0 && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                          {t('pricing.monthlyEquivalent', { amount: formatMoney(monthlyEquivalent, 'RWF') })}
                          {annualSavingsRwf > 0 ? ` · ${t('pricing.saveAmountYear', { amount: formatMoney(annualSavingsRwf, 'RWF') })}` : ''}
                        </div>
                      )}
                    </div>
                    <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <li className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{t('public.upToEmployees', { count: plan.max_employees })}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{t('public.upToBranches', { count: plan.max_branches })}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{t('public.activeSkus', { count: Number(plan.max_products || 0).toLocaleString() })}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{t('public.aiQueriesMonth', { count: plan.max_ai_requests_monthly })}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{plan.advanced_reports_enabled ? t('public.fullPnlReports') : t('public.standardDailyReports')}</span>
                      </li>
                    </ul>
                  </div>
                  <Link
                    to="/contact"
                    onMouseEnter={() => prefetchRoute('/contact')}
                    className={`block text-center py-2.5 px-4 text-xs font-semibold rounded-lg transition-colors ${
                      isFeatured
                        ? 'bg-sky-600 text-white hover:bg-sky-700'
                        : 'bg-[#0B192C] dark:bg-sky-600 text-white hover:bg-slate-800 dark:hover:bg-sky-500'
                    }`}
                  >
                    {t('public.requestOnboardingBtn')}
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        {!loadingPlans && plans.length > 0 && (
          <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-bold text-[#0B192C] dark:text-white">{t('pricing.comparisonTitle')}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('pricing.comparisonSubtitle')}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">{t('pricing.featureCol')}</th>
                    {plans.map((p) => (
                      <th key={p.id} className="py-3 px-4 font-semibold text-right whitespace-nowrap">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                  <tr>
                    <td className="py-3 px-4 font-medium">{t('pricing.monthlyPriceRow')}</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatMoney(p.monthly_price_rwf, 'RWF')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium">{t('pricing.annualPriceRow')}</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-right tabular-nums">
                        {formatMoney(p.annual_price_rwf, 'RWF')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium">{t('superAdmin.maxStaff')}</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-right tabular-nums">{p.max_employees}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium">{t('superAdmin.maxBranches')}</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-right tabular-nums">{p.max_branches}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium">{t('superAdmin.maxProducts')}</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-right tabular-nums">{Number(p.max_products || 0).toLocaleString()}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium">{t('superAdmin.monthlyAiCalls')}</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-right tabular-nums">{p.max_ai_requests_monthly}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-4 font-medium">{t('public.fullPnlReports')}</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-right">
                        {p.advanced_reports_enabled ? t('common.yes') : t('common.no')}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        <FaqAccordion
          id="pricing-faq"
          eyebrow={t('public.faqEyebrow')}
          title={t('public.faqTitle')}
          description={t('public.faqDesc')}
          items={Array.isArray(t('public.faqItems', { returnObjects: true })) ? t('public.faqItems', { returnObjects: true }) : []}
          initialLimit={4}
        />
      </main>
      <PublicFooter />
    </div>
  );
}

export { default as AboutPage } from './AboutPage.jsx';

export function ContactPage() {
  const { t } = useTranslation();
  const { config } = usePlatformConfig();
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', business_name: '', message: '' });
  const [status, setStatus] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);

  const whatsappEnabled =
    String(config.support_phone_on_whatsapp) === '1' ||
    config.support_phone_on_whatsapp === true;
  const supportEmail = config.support_email || 'allofme140@gmail.com';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus({ type: '', text: '' });
    try {
      const { data } = await api.post('/public/contact', form);
      setStatus({ type: 'success', text: data.message });
      setForm({ full_name: '', email: '', phone: '', business_name: '', message: '' });
    } catch (err) {
      setStatus({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-3xl mx-auto px-6 py-12 w-full space-y-8 animate-fade-up">
        <PageBreadcrumb
          fallbackTo="/"
          items={[
            { label: t('nav.home'), to: '/' },
            { label: t('nav.contact') },
          ]}
          rightLink={{ label: t('nav.pricing'), to: '/pricing' }}
        />
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-[#0B192C] dark:text-white">{t('public.contactPageTitle')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t('public.contactPageSubtitle')}{' '}
            <a href={`mailto:${supportEmail}`} className="font-semibold text-sky-700 dark:text-sky-400 hover:underline">
              {supportEmail}
            </a>.
          </p>
        </div>

        {/* Direct Application Contact Card */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-2 text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
              <a href={`mailto:${supportEmail}`} className="font-medium text-slate-900 dark:text-white hover:underline">
                {supportEmail}
              </a>
            </div>
            {config.support_phone && (
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                <a
                  href={`tel:${String(config.support_phone).replace(/\s+/g, '')}`}
                  className="font-medium text-slate-900 dark:text-white tabular-nums hover:underline"
                >
                  {formatPhoneDisplay(config.support_phone)}
                </a>
              </div>
            )}
            {config.platform_location && (
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                <span>{config.platform_location}</span>
              </div>
            )}
          </div>
          {config.support_phone && whatsappEnabled && (
            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
              <WhatsAppContactButton
                phone={config.support_phone}
                available
                prefillText={`Hello ${config.platform_name || 'BizTrade Africa'}, I need support.`}
                label={t('whatsapp.chatWithSupport')}
                className="!px-4 !py-2.5 !text-xs"
              />
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('whatsapp.appContactDesc')}
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          {status.text && (
            <div className={`p-3 rounded-lg text-xs font-medium border ${status.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900' : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-900'}`}>
              {status.text}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contact-full-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('auth.fullName')}</label>
              <input
                id="contact-full-name"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('common.email')}</label>
              <input
                id="contact-email"
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contact-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('common.phone')}</label>
              <GlobalPhoneInput
                id="contact-phone"
                value={form.phone}
                defaultCountryIso={config.support_phone_country || 'RW'}
                onChange={(e164) => setForm({ ...form, phone: e164 })}
              />
            </div>
            <div>
              <label htmlFor="contact-business-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('public.businessName')}</label>
              <input
                id="contact-business-name"
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('public.message')}</label>
            <textarea
              id="contact-message"
              required
              rows={4}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? t('public.sending') : t('public.sendInquiry')}
          </button>
        </form>
      </main>
      <PublicFooter />
    </div>
  );
}

export function TrackOrderPage() {
  const { t } = useTranslation();
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const historyBox = useExpandableList(result?.history || [], { initialLimit: 5, sortNewest: true });

  const handleTrack = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    try {
      const { data } = await api.get('/public/orders/track', {
        params: { order_number: orderNumber, phone },
      });
      setResult(data);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-2xl mx-auto px-6 py-12 w-full space-y-6 animate-fade-up">
        <PageBreadcrumb
          fallbackTo="/"
          items={[
            { label: t('nav.home'), to: '/' },
            { label: t('nav.trackOrder') },
          ]}
          rightLink={{ label: t('search.quickDirectory'), to: '/businesses' }}
        />
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-[#0B192C] dark:text-white">{t('public.trackOrderTitle')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t('public.trackOrderSubtitle')}
          </p>
        </div>

        <form onSubmit={handleTrack} className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="track-order-number" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('public.orderNumber')}</label>
              <input
                id="track-order-number"
                required
                placeholder="ORD-123456"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="track-customer-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">{t('public.customerPhone')}</label>
              <input
                id="track-customer-phone"
                required
                placeholder="+250788..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            {t('public.trackOrderBtn')}
          </button>
        </form>

        {error && <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-sm rounded-lg">{error}</div>}

        {result && (
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{result.order.business_name} · {result.order.branch_name}</div>
                <div className="text-lg font-bold font-mono text-slate-900 dark:text-white">{result.order.order_number}</div>
              </div>
              <StatusBadge status={result.order.order_status} />
            </div>
            <div className="text-sm text-slate-600 dark:text-slate-300">
              {t('common.total')}: <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{formatMoney(result.order.total_amount, result.order.currency_code)}</span>
            </div>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('public.statusTimeline')}</div>
              {historyBox.visibleItems.map((h, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs py-1">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {t(`status.${h.new_status}`, { defaultValue: h.new_status.replace(/_/g, ' ') })} {h.note ? `— ${h.note}` : ''}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">{formatDateTime(h.created_at)}</span>
                </div>
              ))}
              <ViewMoreFooter
                totalCount={historyBox.totalCount}
                visibleCount={historyBox.visibleCount}
                initialLimit={5}
                expanded={historyBox.expanded}
                onToggle={historyBox.toggleExpanded}
                className="-mx-6 -mb-6 mt-2 rounded-b-xl"
              />
            </div>
          </div>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}

export function LegalPage({ type = 'terms', title }) {
  const { t } = useTranslation();
  const { config } = usePlatformConfig();
  const isPrivacy = type === 'privacy';
  const heading = title || (isPrivacy ? t('public.privacyTitle') : t('public.termsTitle'));
  const eyebrow = isPrivacy ? t('public.privacyEyebrow') : t('public.termsEyebrow');
  const subtitle = isPrivacy ? t('public.privacySubtitle') : t('public.termsSubtitle');
  const rawSections = t(isPrivacy ? 'public.privacySections' : 'public.termsSections', { returnObjects: true });
  const sections = useMemo(() => (Array.isArray(rawSections) ? rawSections : []), [rawSections]);
  const sectionsBox = useExpandableList(sections, { initialLimit: 4, sortNewest: false });
  const supportEmail = config.support_email || 'allofme140@gmail.com';
  const platformName = config.platform_name || 'BizTrade Africa';

  const handleTocClick = (e, idx) => {
    if (idx >= 4 && !sectionsBox.expanded) {
      e.preventDefault();
      sectionsBox.setExpanded(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = document.getElementById(`legal-section-${idx + 1}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />
      <main id="main-content" className="flex-1 max-w-4xl w-full mx-auto px-6 py-12 space-y-8 animate-fade-up">
        <PageBreadcrumb
          fallbackTo="/"
          items={[
            { label: t('nav.home'), to: '/' },
            { label: heading },
          ]}
          rightLink={
            isPrivacy
              ? { label: t('public.termsTitle'), to: '/terms' }
              : { label: t('public.privacyTitle'), to: '/privacy' }
          }
        />

        <header className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-6">
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {eyebrow}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0B192C] dark:text-white">
            {heading}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {subtitle}
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              <strong className="text-slate-700 dark:text-slate-200">{t('public.legalPlatformLabel')}:</strong> {platformName}
            </span>
            <span>
              <strong className="text-slate-700 dark:text-slate-200">{t('public.legalUpdatedLabel')}:</strong> {t('public.legalUpdatedDate')}
            </span>
            <span>
              <strong className="text-slate-700 dark:text-slate-200">{t('public.legalContactLabel')}:</strong>{' '}
              <a href={`mailto:${supportEmail}`} className="text-sky-700 dark:text-sky-400 hover:underline">
                {supportEmail}
              </a>
            </span>
          </div>
        </header>

        {sections.length > 0 && (
          <nav
            aria-label={t('public.legalTocTitle')}
            className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('public.legalTocTitle')}
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm">
              {sections.map((sec, idx) => (
                <li key={sec.id || idx}>
                  <a
                    href={`#legal-section-${idx + 1}`}
                    onClick={(e) => handleTocClick(e, idx)}
                    className="inline-flex items-baseline gap-2 text-slate-700 dark:text-slate-300 hover:text-sky-700 dark:hover:text-sky-400 transition-colors"
                  >
                    <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="font-medium">{sec.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <div className="space-y-5">
          {sectionsBox.visibleItems.map((sec, idx) => (
            <section
              key={sec.id || idx}
              id={`legal-section-${idx + 1}`}
              className="scroll-mt-24 bg-white dark:bg-slate-900 p-6 sm:p-7 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0B192C] dark:text-white flex items-baseline gap-2.5">
                <span className="font-mono text-sm font-semibold text-sky-700 dark:text-sky-400">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{sec.title}</span>
              </h2>

              {Array.isArray(sec.paragraphs) &&
                sec.paragraphs.map((para, pIdx) => (
                  <p key={pIdx} className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {para}
                  </p>
                ))}

              {Array.isArray(sec.bullets) && sec.bullets.length > 0 && (
                <ul className="space-y-2 pt-1 pl-1 text-sm text-slate-600 dark:text-slate-300">
                  {sec.bullets.map((item, bIdx) => (
                    <li key={bIdx} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <ViewMoreFooter
            totalCount={sectionsBox.totalCount}
            visibleCount={sectionsBox.visibleCount}
            initialLimit={4}
            expanded={sectionsBox.expanded}
            onToggle={sectionsBox.toggleExpanded}
            className="rounded-xl border border-slate-200 dark:border-slate-800"
          />
        </div>

        <div className="bg-slate-100 dark:bg-slate-900/70 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {isPrivacy ? t('public.privacyCrossNote') : t('public.termsCrossNote')}
          </p>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to={isPrivacy ? '/terms' : '/privacy'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B192C] dark:text-white bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <span>{isPrivacy ? t('public.termsTitle') : t('public.privacyTitle')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors"
            >
              <span>{t('nav.contact')}</span>
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
