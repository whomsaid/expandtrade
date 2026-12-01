import { Check, CheckCircle2, ChevronDown, ChevronRight, Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function TermsSectionCard({
  section,
  index,
  isExpanded,
  isActive,
  collapsible = true,
  copiedId,
  onToggle,
  onCopyLink,
}) {
  const { t } = useTranslation();
  const num = String(index + 1).padStart(2, '0');
  const panelId = `terms-panel-${section.id}`;
  const headingId = `terms-heading-${section.id}`;
  const isCopied = copiedId === section.id;

  return (
    <article
      id={section.id}
      className={`scroll-mt-24 bg-white dark:bg-slate-900 rounded-xl border transition-colors ${
        isActive
          ? 'border-sky-600/70 dark:border-sky-500/70'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="flex items-start justify-between gap-3 p-5 sm:p-6">
        <button
          type="button"
          id={headingId}
          aria-expanded={collapsible ? isExpanded : undefined}
          aria-controls={panelId}
          onClick={() => (collapsible ? onToggle(section.id) : undefined)}
          className={`flex-1 min-w-0 text-left flex items-start gap-3 group rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
            collapsible ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          <span className="font-mono text-sm font-semibold tabular-nums text-sky-700 dark:text-sky-400 shrink-0 pt-0.5">
            {num}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-[#0B192C] dark:text-white group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors">
                {section.title}
              </h2>
            </div>
            {section.summary && (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {section.summary}
              </p>
            )}
          </div>
          {collapsible && (
            <span className="shrink-0 mt-1 text-slate-400 dark:text-slate-500 group-hover:text-[#0B192C] dark:group-hover:text-white transition-colors">
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onCopyLink(section.id)}
          title={t('public.termsCopyLink')}
          aria-label={`${t('public.termsCopyLink')}: ${section.shortTitle || section.title}`}
          className="shrink-0 p-2 rounded-lg text-slate-400 dark:text-slate-500 hover:text-[#0B192C] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {isCopied ? (
            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Link2 className="w-4 h-4" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={headingId}
          className="px-5 sm:px-6 pb-6 pt-1 border-t border-slate-100 dark:border-slate-800/80 space-y-4"
        >
          <div className="max-w-prose space-y-3 pt-3">
            {Array.isArray(section.paragraphs) &&
              section.paragraphs.map((para, pIdx) => (
                <p
                  key={pIdx}
                  className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
                >
                  {para}
                </p>
              ))}
          </div>

          {Array.isArray(section.bullets) && section.bullets.length > 0 && (
            <ul className="max-w-prose space-y-2.5 pt-1 text-sm text-slate-600 dark:text-slate-300">
              {section.bullets.map((item, bIdx) => (
                <li key={bIdx} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          )}

          {section.clauseNote && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                {t('public.termsKeyNoteLabel')}:
              </strong>{' '}
              {section.clauseNote}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
