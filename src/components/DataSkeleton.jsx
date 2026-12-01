import { useTranslation } from 'react-i18next';

function SkeletonBar({ className = '' }) {
  return <div className={`skeleton-shimmer rounded ${className}`} aria-hidden="true" />;
}

function StatusHeader({ label, mode, t }) {
  const resolvedLabel =
    label ||
    (mode === 'sorting'
      ? t('common.sortingData', { defaultValue: 'Sorting records...' })
      : t('common.fetchingData', { defaultValue: 'Loading records...' }));

  return (
    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        <SkeletonBar className="w-28 h-3" />
        <span>{resolvedLabel}</span>
      </div>
      <SkeletonBar className="w-16 h-3" />
    </div>
  );
}

export default function DataSkeleton({
  variant = 'table',
  mode = 'fetching',
  rows = 6,
  cols = 5,
  count = 6,
  columns = 3,
  withMedia = false,
  withAvatar = false,
  showToolbar = false,
  showFooter = false,
  label = '',
  className = '',
}) {
  const { t } = useTranslation();
  const safeRows = Math.max(1, Math.min(20, Number(rows) || 6));
  const safeCols = Math.max(2, Math.min(10, Number(cols) || 5));
  const safeCount = Math.max(1, Math.min(12, Number(count) || 6));
  const srText =
    label ||
    (mode === 'sorting'
      ? t('common.sortingData', { defaultValue: 'Sorting records...' })
      : t('common.loadingSection', { defaultValue: 'Loading data section...' }));

  if (variant === 'kpis') {
    const kpiGrid =
      safeCount >= 5
        ? 'grid-cols-2 md:grid-cols-5'
        : safeCount === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : safeCount === 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'grid-cols-2 lg:grid-cols-4';
    return (
      <div
        role="status"
        aria-busy="true"
        aria-live="polite"
        className={`grid ${kpiGrid} gap-4 ${className}`}
      >
        <span className="sr-only">{srText}</span>
        {Array.from({ length: safeCount }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
          >
            <SkeletonBar className="h-3 w-24" />
            <SkeletonBar className="h-6 w-32" />
            <SkeletonBar className="h-2.5 w-20" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'cards') {
    const gridCols =
      columns === 1
        ? 'grid-cols-1'
        : columns === 2
          ? 'grid-cols-1 md:grid-cols-2'
          : columns === 4
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
            : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

    return (
      <div role="status" aria-busy="true" aria-live="polite" className={`space-y-4 ${className}`}>
        <span className="sr-only">{srText}</span>
        {mode === 'sorting' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <StatusHeader label={label} mode={mode} t={t} />
          </div>
        )}
        <div className={`grid ${gridCols} gap-5`}>
          {Array.from({ length: safeCount }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
            >
              {withMedia && <SkeletonBar className="w-full aspect-video rounded-none" />}
              <div className="p-5 space-y-3 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    <SkeletonBar className="h-4 w-3/4" />
                    <SkeletonBar className="h-3 w-1/2" />
                  </div>
                  <SkeletonBar className="h-5 w-16 shrink-0" />
                </div>
                <div className="space-y-1.5 pt-1">
                  <SkeletonBar className="h-3 w-full" />
                  <SkeletonBar className="h-3 w-5/6" />
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <SkeletonBar className="h-3 w-20" />
                  <SkeletonBar className="h-7 w-24 rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'list') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-live="polite"
        className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden ${className}`}
      >
        <span className="sr-only">{srText}</span>
        {mode === 'sorting' && <StatusHeader label={label} mode={mode} t={t} />}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {Array.from({ length: safeRows }).map((_, idx) => (
            <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                {withAvatar && <SkeletonBar className="w-8 h-8 rounded-full shrink-0" />}
                <div className="space-y-2 flex-1 min-w-0">
                  <SkeletonBar className="h-3.5 w-48 max-w-full" />
                  <SkeletonBar className="h-2.5 w-72 max-w-full" />
                </div>
              </div>
              <SkeletonBar className="h-5 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'diagnostics') {
    return (
      <div role="status" aria-busy="true" aria-live="polite" className={`space-y-6 ${className}`}>
        <span className="sr-only">{srText}</span>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <SkeletonBar className="h-4 w-52" />
            <SkeletonBar className="h-3 w-80 max-w-full" />
          </div>
          <div className="flex items-center gap-2">
            <SkeletonBar className="h-8 w-24 rounded-lg" />
            <SkeletonBar className="h-8 w-28 rounded-lg" />
            <SkeletonBar className="h-8 w-20 rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <SkeletonBar className="h-3 w-28" />
              <SkeletonBar className="h-7 w-20" />
              <SkeletonBar className="h-2.5 w-32" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2].map((c) => (
            <div
              key={c}
              className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <SkeletonBar className="h-4 w-48" />
              <SkeletonBar className="h-48 w-full rounded-lg" />
            </div>
          ))}
        </div>

        <DataSkeleton variant="table" rows={5} cols={7} mode={mode} />
      </div>
    );
  }

  if (variant === 'dashboard') {
    return (
      <div role="status" aria-busy="true" aria-live="polite" className={`space-y-6 ${className}`}>
        <span className="sr-only">{srText}</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <SkeletonBar className="h-3 w-28" />
              <SkeletonBar className="h-7 w-32" />
              <SkeletonBar className="h-2.5 w-24" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <SkeletonBar className="h-4 w-40" />
              <SkeletonBar className="h-6 w-24 rounded-lg" />
            </div>
            <SkeletonBar className="h-56 w-full rounded-lg" />
          </div>
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <SkeletonBar className="h-4 w-36" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <SkeletonBar className="h-3.5 w-40" />
                <SkeletonBar className="h-3.5 w-20" />
              </div>
            ))}
          </div>
        </div>

        <DataSkeleton variant="table" rows={4} cols={5} />
      </div>
    );
  }

  if (variant === 'detail' || variant === 'profile') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-live="polite"
        className={`bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-5 ${className}`}
      >
        <span className="sr-only">{srText}</span>
        <div className="flex items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <SkeletonBar className="w-12 h-12 rounded-xl shrink-0" />
          <div className="space-y-2 flex-1">
            <SkeletonBar className="h-5 w-52 max-w-full" />
            <SkeletonBar className="h-3 w-72 max-w-full" />
          </div>
        </div>
        <div className="space-y-2.5">
          <SkeletonBar className="h-3 w-full" />
          <SkeletonBar className="h-3 w-11/12" />
          <SkeletonBar className="h-3 w-4/5" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 space-y-2">
              <SkeletonBar className="h-3 w-24" />
              <SkeletonBar className="h-4 w-36" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default: 'table'
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden ${className}`}
    >
      <span className="sr-only">{srText}</span>

      {showToolbar && (
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <SkeletonBar className="h-8 w-64 max-w-full rounded-lg" />
          <div className="flex items-center gap-2">
            <SkeletonBar className="h-8 w-28 rounded-lg" />
            <SkeletonBar className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      )}

      {mode === 'sorting' && <StatusHeader label={label} mode={mode} t={t} />}

      <div className="overflow-x-auto">
        <div className="min-w-[540px]">
          <div
            className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 px-4 py-3 grid gap-4"
            style={{ gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: safeCols }).map((_, cIdx) => (
              <SkeletonBar key={cIdx} className={`h-3 ${cIdx === 0 ? 'w-28' : 'w-20'}`} />
            ))}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: safeRows }).map((_, rIdx) => (
              <div
                key={rIdx}
                className="px-4 py-3.5 grid gap-4 items-center"
                style={{ gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: safeCols }).map((__, cIdx) => (
                  <SkeletonBar
                    key={cIdx}
                    className={`h-3.5 ${
                      cIdx === 0
                        ? 'w-3/4'
                        : cIdx === safeCols - 1
                          ? 'w-16 justify-self-end'
                          : 'w-2/3'
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {showFooter && (
        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between">
          <SkeletonBar className="h-3 w-32" />
          <SkeletonBar className="h-7 w-28 rounded-lg" />
        </div>
      )}
    </div>
  );
}
