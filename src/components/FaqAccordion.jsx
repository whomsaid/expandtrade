import { useCallback, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ViewMoreFooter from './ViewMoreFooter.jsx';
import { useExpandableList } from '../utils/listOrder.js';

export default function FaqAccordion({
  eyebrow,
  title,
  description,
  items = [],
  initialLimit = 4,
  id = 'faq',
  className = '',
}) {
  const { t } = useTranslation();
  const baseId = useId();
  const headingId = `${baseId}-heading`;
  const [openIndex, setOpenIndex] = useState(0);
  const buttonRefs = useRef([]);

  const listBox = useExpandableList(items, { initialLimit, sortNewest: false });

  const handleToggle = useCallback((idx) => {
    setOpenIndex((prev) => (prev === idx ? -1 : idx));
  }, []);

  const handleKeyDown = useCallback(
    (e, idx) => {
      const total = listBox.visibleItems.length;
      if (!total) return;

      let nextIdx = null;
      if (e.key === 'ArrowDown') {
        nextIdx = (idx + 1) % total;
      } else if (e.key === 'ArrowUp') {
        nextIdx = (idx - 1 + total) % total;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = total - 1;
      }

      if (nextIdx !== null) {
        e.preventDefault();
        buttonRefs.current[nextIdx]?.focus();
      }
    },
    [listBox.visibleItems.length]
  );

  if (!items.length) return null;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={`scroll-mt-20 ${className}`}
    >
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 sm:px-8 py-6 sm:py-7 border-b border-slate-200 dark:border-slate-800 space-y-2">
          {eyebrow && (
            <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
              {eyebrow}
            </p>
          )}
          <h2
            id={headingId}
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] dark:text-white [text-wrap:balance]"
          >
            {title || t('public.faqTitle')}
          </h2>
          {description && (
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {listBox.visibleItems.map((item, idx) => {
            const isOpen = openIndex === idx;
            const btnId = `${baseId}-btn-${idx}`;
            const panelId = `${baseId}-panel-${idx}`;
            return (
              <div key={item.question || idx}>
                <h3 className="m-0">
                  <button
                    ref={(el) => {
                      buttonRefs.current[idx] = el;
                    }}
                    type="button"
                    id={btnId}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => handleToggle(idx)}
                    onKeyDown={(e) => handleKeyDown(e, idx)}
                    className="w-full min-h-[52px] px-5 sm:px-8 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <span className="flex items-baseline gap-3 min-w-0">
                      <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-sm sm:text-base font-semibold text-[#0B192C] dark:text-white leading-snug">
                        {item.question}
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-sky-700 dark:text-sky-400' : ''
                      }`}
                    />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={btnId}
                  hidden={!isOpen}
                  className={isOpen ? 'px-5 sm:px-8 pb-5 pt-1' : 'hidden'}
                >
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pl-7 sm:pl-8 max-w-3xl">
                    {item.answer}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <ViewMoreFooter
          totalCount={listBox.totalCount}
          visibleCount={listBox.visibleCount}
          initialLimit={initialLimit}
          expanded={listBox.expanded}
          onToggle={listBox.toggleExpanded}
          className="border-t border-slate-200 dark:border-slate-800"
        />
      </div>
    </section>
  );
}
