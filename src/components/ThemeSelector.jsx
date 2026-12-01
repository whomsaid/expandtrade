import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../context/ThemeContext.jsx';

export default function ThemeSelector({ compact = false, showLabels = false, className = '' }) {
  const { t } = useTranslation();
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const targetActionLabel = isDark ? t('theme.switchToLight') : t('theme.switchToDark');
  const targetShortLabel = isDark ? t('theme.light') : t('theme.dark');
  const Icon = isDark ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={targetActionLabel}
      aria-pressed={isDark}
      title={targetActionLabel}
      className={`inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
        compact ? 'p-1.5 text-xs' : 'px-3.5 py-2 text-xs'
      } ${className}`}
    >
      <Icon
        className={`w-4 h-4 shrink-0 ${
          isDark ? 'text-amber-400' : 'text-slate-700'
        }`}
      />
      {(showLabels || !compact) && (
        <span>{showLabels ? targetActionLabel : targetShortLabel}</span>
      )}
    </button>
  );
}
