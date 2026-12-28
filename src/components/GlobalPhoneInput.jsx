import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  GLOBAL_COUNTRIES,
  composeGlobalPhone,
  detectCountryFromPhone,
  getCountryByIso,
  splitGlobalPhone,
} from '../utils/phone.js';

export default function GlobalPhoneInput({
  id,
  name,
  value = '',
  countryIso,
  defaultCountryIso = 'RW',
  onChange,
  onCountryChange,
  required = false,
  disabled = false,
  placeholder,
  ariaLabel,
  className = '',
  size = 'md',
}) {
  const { t } = useTranslation();
  const [selectedIso, setSelectedIso] = useState(() => {
    if (countryIso) return getCountryByIso(countryIso).iso;
    return detectCountryFromPhone(value, defaultCountryIso).iso;
  });
  const [national, setNational] = useState(() => {
    const parsed = splitGlobalPhone(value, countryIso || defaultCountryIso);
    return parsed.nationalNumber;
  });

  useEffect(() => {
    if (countryIso) {
      const resolved = getCountryByIso(countryIso).iso;
      setSelectedIso(resolved);
    }
  }, [countryIso]);

  useEffect(() => {
    const currentFallback = countryIso || selectedIso || defaultCountryIso;
    const raw = String(value || '').trim();
    if (!raw) {
      setNational('');
      return;
    }
    const parsed = splitGlobalPhone(raw, currentFallback);
    if (raw.startsWith('+') || raw.startsWith('00')) {
      setSelectedIso(parsed.country.iso);
    }
    setNational(parsed.nationalNumber);
  }, [value, countryIso, defaultCountryIso]);

  const activeCountry = getCountryByIso(selectedIso);
  const padClass = size === 'sm' ? 'py-2 text-xs' : 'min-h-[44px] py-2 text-sm';

  const handleSelectCountry = (nextIso) => {
    const nextCountry = getCountryByIso(nextIso);
    setSelectedIso(nextCountry.iso);
    onCountryChange?.(nextCountry.iso, nextCountry);
    const composed = composeGlobalPhone(nextCountry.dialCode, national);
    onChange?.(composed, nextCountry);
  };

  const handleNumberChange = (e) => {
    const rawInput = e.target.value;
    const trimmed = rawInput.trim();

    // Smart paste: if user enters or pastes a full international number (+... or 00...), auto-switch country
    if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
      const parsed = splitGlobalPhone(trimmed, selectedIso);
      setSelectedIso(parsed.country.iso);
      setNational(parsed.nationalNumber);
      onCountryChange?.(parsed.country.iso, parsed.country);
      const composed = composeGlobalPhone(parsed.country.dialCode, parsed.nationalNumber);
      onChange?.(composed, parsed.country);
      return;
    }

    const digitsOnly = rawInput.replace(/[^\d\s-]/g, '');
    setNational(digitsOnly);
    const composed = composeGlobalPhone(activeCountry.dialCode, digitsOnly);
    onChange?.(composed, activeCountry);
  };

  return (
    <div
      className={`flex items-stretch rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden focus-within:ring-2 focus-within:ring-sky-500/40 focus-within:border-sky-600 dark:focus-within:border-sky-500 transition-colors ${
        disabled ? 'opacity-60 pointer-events-none' : ''
      } ${className}`}
    >
      <label className="sr-only" htmlFor={id ? `${id}-country` : undefined}>
        {t('phone.countrySelectLabel', { defaultValue: 'Country dial code' })}
      </label>
      <select
        id={id ? `${id}-country` : undefined}
        value={selectedIso}
        disabled={disabled}
        onChange={(e) => handleSelectCountry(e.target.value)}
        aria-label={t('phone.countrySelectLabel', { defaultValue: 'Country dial code' })}
        className={`shrink-0 max-w-[108px] xs:max-w-[132px] sm:max-w-[152px] pl-2 xs:pl-2.5 pr-1 xs:pr-1.5 ${padClass} bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-r border-slate-300 dark:border-slate-700 outline-none text-xs font-medium cursor-pointer`}
      >
        {GLOBAL_COUNTRIES.map((c) => (
          <option key={c.iso} value={c.iso}>
            {c.flag} {c.iso} ({c.dialCode})
          </option>
        ))}
      </select>

      <input
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        value={national}
        onChange={handleNumberChange}
        placeholder={placeholder || activeCountry.example}
        className={`flex-1 min-w-0 px-3 ${padClass} bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none font-mono tabular-nums`}
      />
    </div>
  );
}
