import { useTranslation } from 'react-i18next';

export default function TermsSectionNav({
  sections = [],
  activeId,
  onSelectSection,
}) {
  const { t } = useTranslation();

  return (
    <nav
      aria-label={t('public.legalTocTitle')}
      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 lg:sticky lg:top-24"
    >
      <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {t('public.termsNavHeading')}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('public.termsNavSubheading')}
        </p>
      </div>

      <ol className="space-y-1">
        {sections.map((sec, idx) => {
          const isActive = activeId === sec.id;
          const label = sec.shortTitle || sec.title;
          return (
            <li key={sec.id || idx}>
              <button
                type="button"
                onClick={() => onSelectSection(sec.id)}
                aria-current={isActive ? 'location' : undefined}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-xs sm:text-sm transition-colors flex items-baseline gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                  isActive
                    ? 'bg-[#0B192C] dark:bg-sky-600 text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-[#0B192C] dark:hover:text-white'
                }`}
              >
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    isActive ? 'text-sky-200 dark:text-sky-100' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span className="truncate">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
        <div className="font-semibold text-slate-700 dark:text-slate-200">
          {t('public.termsScopeTitle')}
        </div>
        <p className="leading-relaxed">
          {t('public.termsScopeBody')}
        </p>
      </div>
    </nav>
  );
}
