export const GLOBAL_COUNTRIES = [
  // East & Central Africa (primary regional markets)
  { iso: 'RW', name: 'Rwanda', dialCode: '+250', flag: '🇷🇼', example: '788 123 456' },
  { iso: 'KE', name: 'Kenya', dialCode: '+254', flag: '🇰🇪', example: '712 345 678' },
  { iso: 'UG', name: 'Uganda', dialCode: '+256', flag: '🇺🇬', example: '772 123 456' },
  { iso: 'TZ', name: 'Tanzania', dialCode: '+255', flag: '🇹🇿', example: '754 123 456' },
  { iso: 'BI', name: 'Burundi', dialCode: '+257', flag: '🇧🇮', example: '79 123 456' },
  { iso: 'CD', name: 'DR Congo', dialCode: '+243', flag: '🇨🇩', example: '812 345 678' },
  { iso: 'SS', name: 'South Sudan', dialCode: '+211', flag: '🇸🇸', example: '912 345 678' },
  { iso: 'ET', name: 'Ethiopia', dialCode: '+251', flag: '🇪🇹', example: '911 234 567' },
  // West, North & Southern Africa
  { iso: 'NG', name: 'Nigeria', dialCode: '+234', flag: '🇳🇬', example: '803 123 4567' },
  { iso: 'GH', name: 'Ghana', dialCode: '+233', flag: '🇬🇭', example: '24 123 4567' },
  { iso: 'ZA', name: 'South Africa', dialCode: '+27', flag: '🇿🇦', example: '82 123 4567' },
  { iso: 'EG', name: 'Egypt', dialCode: '+20', flag: '🇪🇬', example: '100 123 4567' },
  { iso: 'MA', name: 'Morocco', dialCode: '+212', flag: '🇲🇦', example: '612 345 678' },
  { iso: 'SN', name: 'Senegal', dialCode: '+221', flag: '🇸🇳', example: '77 123 45 67' },
  { iso: 'CI', name: "Côte d'Ivoire", dialCode: '+225', flag: '🇨🇮', example: '07 12 34 56 78' },
  { iso: 'CM', name: 'Cameroon', dialCode: '+237', flag: '🇨🇲', example: '671 23 45 67' },
  { iso: 'ZM', name: 'Zambia', dialCode: '+260', flag: '🇿🇲', example: '97 123 4567' },
  { iso: 'ZW', name: 'Zimbabwe', dialCode: '+263', flag: '🇿🇼', example: '77 123 4567' },
  { iso: 'MW', name: 'Malawi', dialCode: '+265', flag: '🇲🇼', example: '991 23 45 67' },
  { iso: 'MZ', name: 'Mozambique', dialCode: '+258', flag: '🇲🇿', example: '84 123 4567' },
  { iso: 'AO', name: 'Angola', dialCode: '+244', flag: '🇦🇴', example: '923 123 456' },
  { iso: 'BW', name: 'Botswana', dialCode: '+267', flag: '🇧🇼', example: '71 123 456' },
  { iso: 'NA', name: 'Namibia', dialCode: '+264', flag: '🇳🇦', example: '81 123 4567' },
  { iso: 'TN', name: 'Tunisia', dialCode: '+216', flag: '🇹🇳', example: '20 123 456' },
  { iso: 'DZ', name: 'Algeria', dialCode: '+213', flag: '🇩🇿', example: '551 23 45 67' },
  // Europe
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧', example: '7911 123456' },
  { iso: 'FR', name: 'France', dialCode: '+33', flag: '🇫🇷', example: '6 12 34 56 78' },
  { iso: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪', example: '1512 3456789' },
  { iso: 'BE', name: 'Belgium', dialCode: '+32', flag: '🇧🇪', example: '470 12 34 56' },
  { iso: 'NL', name: 'Netherlands', dialCode: '+31', flag: '🇳🇱', example: '6 12345678' },
  { iso: 'ES', name: 'Spain', dialCode: '+34', flag: '🇪🇸', example: '612 34 56 78' },
  { iso: 'IT', name: 'Italy', dialCode: '+39', flag: '🇮🇹', example: '312 345 6789' },
  { iso: 'PT', name: 'Portugal', dialCode: '+351', flag: '🇵🇹', example: '912 345 678' },
  { iso: 'CH', name: 'Switzerland', dialCode: '+41', flag: '🇨🇭', example: '78 123 45 67' },
  { iso: 'SE', name: 'Sweden', dialCode: '+46', flag: '🇸🇪', example: '70 123 45 67' },
  { iso: 'NO', name: 'Norway', dialCode: '+47', flag: '🇳🇴', example: '412 34 567' },
  { iso: 'PL', name: 'Poland', dialCode: '+48', flag: '🇵🇱', example: '512 345 678' },
  { iso: 'IE', name: 'Ireland', dialCode: '+353', flag: '🇮🇪', example: '85 123 4567' },
  { iso: 'TR', name: 'Türkiye', dialCode: '+90', flag: '🇹🇷', example: '532 123 45 67' },
  // Americas
  { iso: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸', example: '415 555 0199' },
  { iso: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦', example: '416 555 0199' },
  { iso: 'BR', name: 'Brazil', dialCode: '+55', flag: '🇧🇷', example: '11 91234 5678' },
  { iso: 'MX', name: 'Mexico', dialCode: '+52', flag: '🇲🇽', example: '55 1234 5678' },
  { iso: 'CO', name: 'Colombia', dialCode: '+57', flag: '🇨🇴', example: '300 123 4567' },
  { iso: 'AR', name: 'Argentina', dialCode: '+54', flag: '🇦🇷', example: '11 2345 6789' },
  // Middle East, Asia & Oceania
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪', example: '50 123 4567' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966', flag: '🇸🇦', example: '50 123 4567' },
  { iso: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦', example: '5512 3456' },
  { iso: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳', example: '98765 43210' },
  { iso: 'CN', name: 'China', dialCode: '+86', flag: '🇨🇳', example: '138 0013 8000' },
  { iso: 'JP', name: 'Japan', dialCode: '+81', flag: '🇯🇵', example: '90 1234 5678' },
  { iso: 'KR', name: 'South Korea', dialCode: '+82', flag: '🇰🇷', example: '10 1234 5678' },
  { iso: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬', example: '8123 4567' },
  { iso: 'MY', name: 'Malaysia', dialCode: '+60', flag: '🇲🇾', example: '12 345 6789' },
  { iso: 'ID', name: 'Indonesia', dialCode: '+62', flag: '🇮🇩', example: '812 3456 7890' },
  { iso: 'PH', name: 'Philippines', dialCode: '+63', flag: '🇵🇭', example: '917 123 4567' },
  { iso: 'PK', name: 'Pakistan', dialCode: '+92', flag: '🇵🇰', example: '300 1234567' },
  { iso: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺', example: '412 345 678' },
  { iso: 'NZ', name: 'New Zealand', dialCode: '+64', flag: '🇳🇿', example: '21 123 4567' },
];

const SORTED_BY_DIAL_DESC = [...GLOBAL_COUNTRIES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

export function getCountryByIso(iso) {
  const code = String(iso || '').trim().toUpperCase();
  return GLOBAL_COUNTRIES.find((c) => c.iso === code) || GLOBAL_COUNTRIES[0];
}

export function getCountryByName(name) {
  const clean = String(name || '').trim().toLowerCase();
  if (!clean) return null;
  return GLOBAL_COUNTRIES.find((c) => c.name.toLowerCase() === clean) || null;
}

export function detectCountryFromPhone(rawPhone, fallbackIso = 'RW') {
  const fallback = getCountryByIso(fallbackIso);
  const cleaned = String(rawPhone || '')
    .trim()
    .replace(/[\s().-]+/g, '')
    .replace(/^00/, '+');
  if (!cleaned.startsWith('+')) return fallback;
  const match = SORTED_BY_DIAL_DESC.find((c) => cleaned.startsWith(c.dialCode));
  return match || fallback;
}

export function splitGlobalPhone(rawPhone, fallbackIso = 'RW') {
  const fallback = getCountryByIso(fallbackIso);
  const input = String(rawPhone || '').trim();
  if (!input) {
    return { country: fallback, nationalNumber: '' };
  }
  const normalized = input.replace(/^00/, '+');
  if (normalized.startsWith('+')) {
    const country = detectCountryFromPhone(normalized, fallbackIso);
    const compact = normalized.replace(/[\s().-]+/g, '');
    const national = compact.startsWith(country.dialCode)
      ? compact.slice(country.dialCode.length)
      : compact.replace(/^\+/, '');
    return { country, nationalNumber: national };
  }
  return { country: fallback, nationalNumber: input.replace(/[^\d]/g, '') };
}

export function composeGlobalPhone(dialCode, nationalRaw) {
  const dial = String(dialCode || '+250').trim();
  const digits = String(nationalRaw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  // Strip single leading trunk zero for international E.164 format (e.g., 0788... -> 788...)
  const cleanedNational = digits.replace(/^0+/, '');
  if (!cleanedNational) return '';
  return `${dial}${cleanedNational}`;
}

export function normalizePhoneClient(raw, defaultCountryCode = '+250') {
  const input = String(raw || '').trim();
  if (!input) {
    return { valid: false, e164: '', error: 'Phone number is required.' };
  }

  let cleaned = input.replace(/[\s().-]+/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1);
    if (!/^[1-9]\d{6,14}$/.test(digits)) {
      return { valid: false, e164: '', error: 'Enter a valid international phone number (e.g. +250788123456).' };
    }
    return { valid: true, e164: `+${digits}`, error: null };
  }

  if (cleaned.startsWith('0') && cleaned.length >= 8 && cleaned.length <= 12) {
    const candidate = `${defaultCountryCode}${cleaned.slice(1)}`;
    const digits = candidate.slice(1);
    if (/^[1-9]\d{6,14}$/.test(digits)) {
      return { valid: true, e164: candidate, error: null };
    }
  }

  if (/^[1-9]\d{6,14}$/.test(cleaned)) {
    const withPrefix = cleaned.length <= 10 && defaultCountryCode
      ? `${defaultCountryCode}${cleaned}`
      : `+${cleaned}`;
    return { valid: true, e164: withPrefix, error: null };
  }

  return {
    valid: false,
    e164: '',
    error: 'Enter a valid phone number in international format (e.g. +250788123456).',
  };
}

export function formatPhoneDisplay(rawPhone) {
  const input = String(rawPhone || '').trim();
  if (!input) return '';
  const { country, nationalNumber } = splitGlobalPhone(input);
  if (!nationalNumber) return input;
  const groups = nationalNumber.match(/.{1,3}/g) || [nationalNumber];
  return `${country.dialCode} ${groups.join(' ')}`;
}

export function buildWhatsAppDeepLink(phone, prefillText = '') {
  const check = normalizePhoneClient(phone);
  if (!check.valid) return '';
  const digits = check.e164.replace(/\D/g, '');
  if (!digits) return '';
  const base = `https://wa.me/${digits}`;
  if (!prefillText || !String(prefillText).trim()) return base;
  return `${base}?text=${encodeURIComponent(String(prefillText).trim())}`;
}
