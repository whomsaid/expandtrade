import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import PublicHeader from '../components/PublicHeader.jsx';
import PublicFooter from '../components/PublicFooter.jsx';
import PageBreadcrumb from '../components/PageBreadcrumb.jsx';
import TermsSectionNav from '../components/terms/TermsSectionNav.jsx';
import TermsSectionCard from '../components/terms/TermsSectionCard.jsx';
import ViewMoreFooter from '../components/ViewMoreFooter.jsx';
import { useExpandableList } from '../utils/listOrder.js';
import { usePlatformConfig } from '../context/PlatformConfigContext.jsx';

export default function TermsOfServicePage() {
  const { t } = useTranslation();
  const { config } = usePlatformConfig();
  const location = useLocation();

  const rawSections = t('public.termsSections', { returnObjects: true });
  const sections = useMemo(
    () => (Array.isArray(rawSections) ? rawSections.filter((s) => s && s.id) : []),
    [rawSections],
  );

  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState('all'); // 'all' | 'single'
  const [activeId, setActiveId] = useState(() => sections[0]?.id || '');
  const [expandedIds, setExpandedIds] = useState(() => new Set(sections.map((s) => s.id)));
  const [copiedId, setCopiedId] = useState('');

  // Ensure expanded set stays populated when language changes
  useEffect(() => {
    setExpandedIds((prev) => {
      if (prev.size > 0) return prev;
      return new Set(sections.map((s) => s.id));
    });
    if (sections.length > 0 && !sections.some((s) => s.id === activeId)) {
      setActiveId(sections[0].id);
    }
  }, [sections, activeId]);

  // Sync URL hash to active section on load / hash navigation
  useEffect(() => {
    const hash = (location.hash || '').replace(/^#/, '');
    if (!hash || sections.length === 0) return;
    const match = sections.find((s) => s.id === hash);
    if (match) {
      setActiveId(match.id);
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(match.id);
        return next;
      });
      requestAnimationFrame(() => {
        const el = document.getElementById(match.id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [location.hash, sections]);

  const filteredSections = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sections;
    return sections.filter((sec) => {
      const parts = [
        sec.title,
        sec.shortTitle,
        sec.summary,
        sec.clauseNote,
        ...(Array.isArray(sec.paragraphs) ? sec.paragraphs : []),
        ...(Array.isArray(sec.bullets) ? sec.bullets : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return parts.includes(needle);
    });
  }, [sections, query]);

  const termsBox = useExpandableList(filteredSections, { initialLimit: 5, sortNewest: false });

  useEffect(() => {
    const hash = (location.hash || '').replace(/^#/, '');
    if (!hash || sections.length === 0) return;
    const matchIdx = sections.findIndex((s) => s.id === hash);
    if (matchIdx >= 5) {
      termsBox.setExpanded(true);
    }
  }, [location.hash, sections, termsBox.setExpanded]);

  const displayedSections = useMemo(() => {
    if (viewMode === 'single') {
      const target =
        filteredSections.find((s) => s.id === activeId) || filteredSections[0];
      return target ? [target] : [];
    }
    if (query.trim()) {
      return filteredSections;
    }
    return termsBox.visibleItems;
  }, [filteredSections, viewMode, activeId, query, termsBox.visibleItems]);

  const handleSelectSection = useCallback(
    (sectionId) => {
      setActiveId(sectionId);
      const targetIndex = sections.findIndex((s) => s.id === sectionId);
      if (targetIndex >= 5) {
        termsBox.setExpanded(true);
      }
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(sectionId);
        return next;
      });
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', `#${sectionId}`);
      }
      if (viewMode === 'all') {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const el = document.getElementById(sectionId);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        });
      }
    },
    [viewMode, sections, termsBox.setExpanded],
  );

  const handleToggleSection = useCallback((sectionId) => {
    setActiveId(sectionId);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        next.add(sectionId);
      }
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    setViewMode('all');
    termsBox.setExpanded(true);
    setExpandedIds(new Set(sections.map((s) => s.id)));
  }, [sections, termsBox.setExpanded]);

  const handleCollapseAll = useCallback(() => {
    setViewMode('all');
    setExpandedIds(new Set());
  }, []);

  const handleCopyLink = useCallback((sectionId) => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/terms#${sectionId}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    if (window.history?.replaceState) {
      window.history.replaceState(null, '', `#${sectionId}`);
    }
    setActiveId(sectionId);
    setCopiedId(sectionId);
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === sectionId ? '' : curr));
    }, 1800);
  }, []);

  const supportEmail = config.support_email || 'allofme140@gmail.com';
  const platformName = config.platform_name || 'BizTrade Africa';

  const activeSectionIdx = sections.findIndex((s) => s.id === (displayedSections[0]?.id || activeId));
  const prevSection = activeSectionIdx > 0 ? sections[activeSectionIdx - 1] : null;
  const nextSection =
    activeSectionIdx >= 0 && activeSectionIdx < sections.length - 1
      ? sections[activeSectionIdx + 1]
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <PublicHeader />

      <main id="main-content" className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 sm:py-12 space-y-8 animate-fade-up">
        <PageBreadcrumb
          fallbackTo="/"
          items={[
            { label: t('nav.home'), to: '/' },
            { label: t('public.termsTitle') },
          ]}
          rightLink={{ label: t('public.privacyTitle'), to: '/privacy' }}
        />

        {/* Contractual Document Header */}
        <header className="space-y-4 border-b border-slate-200 dark:border-slate-800 pb-7">
          <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
            {t('public.termsEyebrow')}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0B192C] dark:text-white max-w-3xl">
            {t('public.termsTitle')}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
            {t('public.termsSubtitle')}
          </p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              <strong className="text-slate-700 dark:text-slate-200">{t('public.legalPlatformLabel')}:</strong>{' '}
              {platformName}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700 dark:text-slate-200">{t('public.legalUpdatedLabel')}:</strong>{' '}
              {t('public.legalUpdatedDate')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              <strong className="text-slate-700 dark:text-slate-200">{t('public.termsClauseCountLabel')}:</strong>{' '}
              {sections.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700 dark:text-slate-200">{t('public.legalContactLabel')}:</strong>{' '}
              <a href={`mailto:${supportEmail}`} className="text-sky-700 dark:text-sky-400 hover:underline">
                {supportEmail}
              </a>
            </span>
          </div>
        </header>

        {/* Interactive Toolbar: Clause Search + View Mode + Expand/Collapse */}
        <section
          aria-label={t('public.termsToolbarAria')}
          className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('public.termsSearchPlaceholder')}
              aria-label={t('public.termsSearchPlaceholder')}
              className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-600 dark:focus:border-sky-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t('public.termsResetSearch')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'all'
                    ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B192C] dark:hover:text-white'
                }`}
              >
                {t('public.termsViewAll')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('single');
                  if (!activeId && filteredSections[0]) setActiveId(filteredSections[0].id);
                  if (activeId) {
                    setExpandedIds((prev) => new Set(prev).add(activeId));
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'single'
                    ? 'bg-white dark:bg-slate-900 text-[#0B192C] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B192C] dark:hover:text-white'
                }`}
              >
                {t('public.termsViewFocused')}
              </button>
            </div>

            {viewMode === 'all' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExpandAll}
                  className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t('public.termsExpandAll')}
                </button>
                <button
                  type="button"
                  onClick={handleCollapseAll}
                  className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t('public.termsCollapseAll')}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Two-Column Modular Layout: Sticky Clickable Index + Extensive Clauses */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4">
            <TermsSectionNav
              sections={sections}
              activeId={activeId}
              onSelectSection={handleSelectSection}
            />
          </div>

          <div className="lg:col-span-8 space-y-4">
            {displayedSections.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t('public.termsNoMatch')}
                </p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors cursor-pointer"
                >
                  {t('public.termsResetSearch')}
                </button>
              </div>
            ) : (
              <>
                {displayedSections.map((section) => {
                  const originalIndex = sections.findIndex((s) => s.id === section.id);
                  const isExpanded =
                    viewMode === 'single' ? true : expandedIds.has(section.id);
                  return (
                    <TermsSectionCard
                      key={section.id}
                      section={section}
                      index={originalIndex >= 0 ? originalIndex : 0}
                      isExpanded={isExpanded}
                      isActive={activeId === section.id}
                      collapsible={viewMode !== 'single'}
                      copiedId={copiedId}
                      onToggle={handleToggleSection}
                      onCopyLink={handleCopyLink}
                    />
                  );
                })}
                {viewMode === 'all' && !query.trim() && (
                  <ViewMoreFooter
                    totalCount={termsBox.totalCount}
                    visibleCount={termsBox.visibleCount}
                    initialLimit={5}
                    expanded={termsBox.expanded}
                    onToggle={termsBox.toggleExpanded}
                    className="rounded-xl border border-slate-200 dark:border-slate-800"
                  />
                )}
              </>
            )}

            {viewMode === 'single' && displayedSections.length > 0 && (
              <div className="flex items-center justify-between gap-3 pt-2">
                {prevSection ? (
                  <button
                    type="button"
                    onClick={() => handleSelectSection(prevSection.id)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{prevSection.shortTitle || prevSection.title}</span>
                  </button>
                ) : (
                  <span />
                )}
                {nextSection && (
                  <button
                    type="button"
                    onClick={() => handleSelectSection(nextSection.id)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors cursor-pointer"
                  >
                    <span>{nextSection.shortTitle || nextSection.title}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Clear Differentiation & Cross-Link to Privacy Policy */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#0B192C] dark:text-white">
                  {t('public.termsVsPrivacyHeading')}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t('public.termsCrossNote')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/privacy"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B192C] dark:text-white bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('public.privacyTitle')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] dark:bg-sky-600 rounded-lg hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('nav.contact')}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
