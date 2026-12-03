import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  ExternalLink,
  GitBranch,
  Globe2,
  Lock,
  MessageSquare,
  Package,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Truck,
  UserCheck,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import PublicHeader from '../components/PublicHeader.jsx';
import PublicFooter from '../components/PublicFooter.jsx';
import PageBreadcrumb from '../components/PageBreadcrumb.jsx';
import { RevealBlock } from '../hooks/useRevealOnScroll.js';
import ViewMoreFooter from '../components/ViewMoreFooter.jsx';
import { useExpandableList } from '../utils/listOrder.js';
import { usePlatformConfig } from '../context/PlatformConfigContext.jsx';
import { prefetchRoute } from '../utils/routePrefetch.js';
import heroKigaliImg from '../assets/images/hero_kigali_commerce_1794724575172.webp';
import featurePosImg from '../assets/images/feature_pos_inventory_1794724576072.webp';

const MODULE_ICONS = [
  Building2,
  ShoppingCart,
  Boxes,
  Package,
  Wallet,
  Users,
  GitBranch,
  UserCheck,
  Truck,
  ShoppingBag,
  CreditCard,
  BarChart3,
  MessageSquare,
  ClipboardList,
  Video,
  Bot,
  Bell,
];

const PILLAR_ICONS = [ShoppingCart, Boxes, BarChart3, ShieldCheck];

export default function AboutPage() {
  const { t } = useTranslation();
  const { config } = usePlatformConfig();

  const portfolioUrl = config.developer_portfolio_url?.trim() || 'https://xavineanoited.vercel.app/';

  const rawHighlights = t('public.aboutFull.highlights', { returnObjects: true });
  const highlights = Array.isArray(rawHighlights) ? rawHighlights : [];

  const rawPortals = t('public.aboutFull.portals', { returnObjects: true });
  const portals = Array.isArray(rawPortals) ? rawPortals : [];

  const rawPillars = t('public.aboutFull.pillars', { returnObjects: true });
  const pillars = Array.isArray(rawPillars) ? rawPillars : [];

  const rawModules = t('public.features', { returnObjects: true });
  const modules = Array.isArray(rawModules) ? rawModules : [];
  const modulesBox = useExpandableList(modules, { initialLimit: 6, sortNewest: false });

  const rawWorkflowSteps = t('public.workflowSteps', { returnObjects: true });
  const workflowSteps = Array.isArray(rawWorkflowSteps) ? rawWorkflowSteps : [];

  const rawBenefits = t('public.benefits', { returnObjects: true });
  const benefits = Array.isArray(rawBenefits) ? rawBenefits : [];
  const benefitsBox = useExpandableList(benefits, { initialLimit: 4, sortNewest: false });

  const rawSectors = t('public.sectors', { returnObjects: true });
  const sectors = Array.isArray(rawSectors) ? rawSectors : [];
  const sectorsBox = useExpandableList(sectors, { initialLimit: 5, sortNewest: false });

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />

      <main id="main-content" className="flex-1">
        {/* 1. Hero Overview */}
        <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-8 animate-fade-up">
            <PageBreadcrumb
              fallbackTo="/"
              items={[
                { label: t('nav.home'), to: '/' },
                { label: t('nav.about') },
              ]}
              rightLink={{ label: t('search.quickDirectory'), to: '/businesses' }}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-center space-y-5 min-w-0">
                <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                  {t('public.aboutFull.eyebrow')}
                </p>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#0B192C] dark:text-white leading-[1.12] [text-wrap:balance]">
                  {t('public.aboutPageTitle')}
                </h1>
                <p className="text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                  {t('public.aboutPageDesc')}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('public.aboutFull.leadExtended')}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    to="/features"
                    onMouseEnter={() => prefetchRoute('/features')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{t('public.aboutFull.ctaPrimary')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/businesses"
                    onMouseEnter={() => prefetchRoute('/businesses')}
                    className="inline-flex items-center px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    {t('public.aboutFull.ctaSecondary')}
                  </Link>
                  <Link
                    to="/contact"
                    onMouseEnter={() => prefetchRoute('/contact')}
                    className="inline-flex items-center px-4 py-2.5 text-sm font-semibold text-sky-700 dark:text-sky-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    {t('public.aboutFull.ctaContact')}
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 min-h-[260px]">
                <img
                  src={heroKigaliImg}
                  alt={t('public.heroImgAlt')}
                  width={1200}
                  height={800}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {highlights.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                {highlights.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="text-sm font-bold text-[#0B192C] dark:text-white tabular-nums">
                      {item.value}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 2. Mission, Vision & Core Problems Solved */}
        <RevealBlock as="section" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[240px]">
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
              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                  {t('public.aboutFull.purposeEyebrow')}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                  {t('public.aboutFull.purposeTitle')}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B192C] dark:text-white">
                    {t('public.aboutFull.missionTitle')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('public.aboutFull.missionDesc')}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B192C] dark:text-white">
                    {t('public.aboutFull.visionTitle')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('public.aboutFull.visionDesc')}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B192C] dark:text-white">
                    {t('public.problemsTitle')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('public.problemsDesc')}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h3 className="text-sm font-bold text-[#0B192C] dark:text-white">
                    {t('public.productivityTitle')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t('public.productivityDesc')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </RevealBlock>

        {/* 3. Four Connected Portals */}
        <RevealBlock as="section" className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 py-14 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-3xl space-y-2">
              <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                {t('public.aboutFull.portalsEyebrow')}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                {t('public.aboutFull.portalsTitle')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.aboutFull.portalsDesc')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {portals.map((portal) => (
                <article
                  key={portal.index}
                  className="bg-slate-50 dark:bg-slate-950 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                >
                  <div className="text-xs font-mono font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                    {portal.index}.
                  </div>
                  <h3 className="text-base font-bold text-[#0B192C] dark:text-white">
                    {portal.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {portal.summary}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </RevealBlock>

        {/* 4. Platform Architecture & All 17 Modules */}
        <RevealBlock as="section" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-12">
          <div className="space-y-8">
            <div className="max-w-3xl space-y-2">
              <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                {t('public.aboutFull.pillarsEyebrow')}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                {t('public.aboutFull.pillarsTitle')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.aboutFull.pillarsDesc')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {pillars.map((pillar, idx) => {
                const Icon = PILLAR_ICONS[idx % PILLAR_ICONS.length];
                return (
                  <article
                    key={pillar.index}
                    className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-mono font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                          {pillar.index}.
                        </span>
                        <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-sky-700 dark:text-sky-400 shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                      </div>
                      <h3 className="text-lg font-bold text-[#0B192C] dark:text-white">
                        {pillar.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {pillar.desc}
                      </p>
                    </div>

                    {Array.isArray(pillar.links) && pillar.links.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4">
                        {pillar.links.map((lnk) => (
                          <Link
                            key={lnk.to}
                            to={lnk.to}
                            onMouseEnter={() => prefetchRoute(lnk.to)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>{lnk.label}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>

          {/* Complete 17-Module Operational Index */}
          {modules.length > 0 && (
            <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-[#0B192C] dark:text-white">
                    {t('public.aboutFull.modulesIndexTitle')}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    {t('public.aboutFull.modulesIndexDesc')}
                  </p>
                </div>
                <Link
                  to="/features"
                  onMouseEnter={() => prefetchRoute('/features')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                >
                  <span>{t('public.viewAllFeatures')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {modulesBox.visibleItems.map((mod, idx) => {
                  const Icon = MODULE_ICONS[idx % MODULE_ICONS.length];
                  return (
                    <div
                      key={mod.title || idx}
                      className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                        <span className="text-xs font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <h4 className="text-sm font-semibold text-[#0B192C] dark:text-white">
                          {mod.title}
                        </h4>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {mod.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
              <ViewMoreFooter
                totalCount={modulesBox.totalCount}
                visibleCount={modulesBox.visibleCount}
                initialLimit={6}
                expanded={modulesBox.expanded}
                onToggle={modulesBox.toggleExpanded}
                className="-mx-6 sm:-mx-8 -mb-6 sm:-mb-8 rounded-b-xl"
              />
            </div>
          )}
        </RevealBlock>

        {/* 5. Onboarding Lifecycle, Benefits & Supported Sectors */}
        <RevealBlock as="section" className="bg-white dark:bg-slate-900 border-y border-slate-200 dark:border-slate-800 py-14 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
            <div className="space-y-6">
              <div className="max-w-3xl space-y-2">
                <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
                  {t('public.aboutFull.lifecycleEyebrow')}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]">
                  {t('public.aboutFull.lifecycleTitle')}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {workflowSteps.map((step) => (
                  <div
                    key={step.step}
                    className="bg-slate-50 dark:bg-slate-950 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="text-xs font-mono font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                      {step.step}.
                    </div>
                    <h3 className="text-sm font-bold text-[#0B192C] dark:text-white">
                      {step.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {benefits.length > 0 && (
              <div className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-6">
                <h3 className="text-lg font-bold text-[#0B192C] dark:text-white">
                  {t('public.benefitsTitle')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {benefitsBox.visibleItems.map((b, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h4 className="text-sm font-semibold text-[#0B192C] dark:text-white">
                        {b.title}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {b.desc}
                      </p>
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
            )}

            {sectors.length > 0 && (
              <div className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-[#0B192C] dark:text-white">
                      {t('public.sectorsTitle')}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {t('public.sectorsDesc')}
                    </p>
                  </div>
                  <Link
                    to="/businesses"
                    onMouseEnter={() => prefetchRoute('/businesses')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>{t('public.exploreBusinesses')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {sectorsBox.visibleItems.map((sector, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2"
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
            )}
          </div>
        </RevealBlock>

        {/* 6. Rwanda-First Engineering, Continental Expansion & Trust Governance */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2 text-sky-700 dark:text-sky-400">
                <Globe2 className="w-4 h-4 shrink-0" />
                <h2 className="text-base font-bold text-[#0B192C] dark:text-white">
                  {t('public.rwandaEngineeringTitle')}
                </h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.rwandaEngineeringDesc')}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2 text-sky-700 dark:text-sky-400">
                <Globe2 className="w-4 h-4 shrink-0" />
                <h2 className="text-base font-bold text-[#0B192C] dark:text-white">
                  {t('public.continentalGrowthTitle')}
                </h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.continentalGrowthDesc')}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-3xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{t('public.aboutFull.governanceEyebrow')}</span>
              </div>
              <h2 className="text-lg font-bold text-[#0B192C] dark:text-white">
                {t('public.aboutFull.governanceTitle')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.aboutFull.governanceDesc')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/terms"
                onMouseEnter={() => prefetchRoute('/terms')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B192C] dark:text-white bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{t('public.aboutFull.termsButton')}</span>
              </Link>
              <Link
                to="/privacy"
                onMouseEnter={() => prefetchRoute('/privacy')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{t('public.aboutFull.privacyButton')}</span>
              </Link>
            </div>
          </div>

          {/* 7. Closing Action & Centered Developer Attribution */}
          <div className="bg-slate-100 dark:bg-slate-900/70 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="text-lg font-bold text-[#0B192C] dark:text-white">
                {t('public.aboutFull.closingTitle')}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('public.aboutFull.closingDesc')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/register"
                onMouseEnter={() => prefetchRoute('/register')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{t('public.aboutFull.closingRegisterBtn')}</span>
              </Link>
              <Link
                to="/contact"
                onMouseEnter={() => prefetchRoute('/contact')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{t('public.aboutFull.closingContactBtn')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center gap-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('common.developedBy')}{' '}
              <span className="font-bold tracking-wide text-[#0B192C] dark:text-white">SOFTWORLD</span>
            </p>
            <a
              href={portfolioUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{t('public.visitDevPortfolio')}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
