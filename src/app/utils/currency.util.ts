import type { CurrencyProfile, PriceTier } from '../models/restaurant.models';

export const CURRENCY_BY_COUNTRY: Record<string, CurrencyProfile> = {
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    currencyCode: 'INR',
    currencySymbol: '₹',
    locale: 'en-IN',
    usdMultiplier: 84,
    roundTo: 10,
    budgetCeilings: { $: 350, $$: 700, $$$: 1400, $$$$: 3500 },
    budgetLabels: {
      $: 'Everyday Value (under ₹350)',
      $$: 'Casual Dining (₹350–₹700)',
      $$$: 'Elevated Dining (₹700–₹1,400)',
      $$$$: 'Fine Dining (₹1,400+)',
    },
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    locale: 'en-US',
    usdMultiplier: 1,
    roundTo: 1,
    budgetCeilings: { $: 16, $$: 28, $$$: 50, $$$$: 120 },
    budgetLabels: {
      $: 'Everyday Value (under $16)',
      $$: 'Casual Dining ($16–$28)',
      $$$: 'Elevated Dining ($28–$50)',
      $$$$: 'Fine Dining ($50+)',
    },
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currencyCode: 'GBP',
    currencySymbol: '£',
    locale: 'en-GB',
    usdMultiplier: 0.79,
    roundTo: 1,
    budgetCeilings: { $: 13, $$: 22, $$$: 40, $$$$: 95 },
    budgetLabels: {
      $: 'Everyday Value (under £13)',
      $$: 'Casual Dining (£13–£22)',
      $$$: 'Elevated Dining (£22–£40)',
      $$$$: 'Fine Dining (£40+)',
    },
  },
  JP: {
    countryCode: 'JP',
    countryName: 'Japan',
    currencyCode: 'JPY',
    currencySymbol: '¥',
    locale: 'ja-JP',
    usdMultiplier: 150,
    roundTo: 50,
    budgetCeilings: { $: 1500, $$: 2800, $$$: 5500, $$$$: 15000 },
    budgetLabels: {
      $: 'Everyday Value (under ¥1,500)',
      $$: 'Casual Dining (¥1,500–¥2,800)',
      $$$: 'Elevated Dining (¥2,800–¥5,500)',
      $$$$: 'Fine Dining (¥5,500+)',
    },
  },
  AU: {
    countryCode: 'AU',
    countryName: 'Australia',
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    locale: 'en-AU',
    usdMultiplier: 1.53,
    roundTo: 1,
    budgetCeilings: { $: 25, $$: 42, $$$: 75, $$$$: 180 },
    budgetLabels: {
      $: 'Everyday Value (under A$25)',
      $$: 'Casual Dining (A$25–A$42)',
      $$$: 'Elevated Dining (A$42–A$75)',
      $$$$: 'Fine Dining (A$75+)',
    },
  },
  CA: {
    countryCode: 'CA',
    countryName: 'Canada',
    currencyCode: 'CAD',
    currencySymbol: 'C$',
    locale: 'en-CA',
    usdMultiplier: 1.38,
    roundTo: 1,
    budgetCeilings: { $: 20, $$: 36, $$$: 65, $$$$: 150 },
    budgetLabels: {
      $: 'Everyday Value (under C$20)',
      $$: 'Casual Dining (C$20–C$36)',
      $$$: 'Elevated Dining (C$36–C$65)',
      $$$$: 'Fine Dining (C$65+)',
    },
  },
  SG: {
    countryCode: 'SG',
    countryName: 'Singapore',
    currencyCode: 'SGD',
    currencySymbol: 'S$',
    locale: 'en-SG',
    usdMultiplier: 1.34,
    roundTo: 1,
    budgetCeilings: { $: 18, $$: 32, $$$: 60, $$$$: 140 },
    budgetLabels: {
      $: 'Hawker & Value (under S$18)',
      $$: 'Casual Dining (S$18–S$32)',
      $$$: 'Elevated Dining (S$32–S$60)',
      $$$$: 'Fine Dining (S$60+)',
    },
  },
  AE: {
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    currencyCode: 'AED',
    currencySymbol: 'AED ',
    locale: 'en-AE',
    usdMultiplier: 3.67,
    roundTo: 5,
    budgetCeilings: { $: 45, $$: 90, $$$: 175, $$$$: 450 },
    budgetLabels: {
      $: 'Everyday Value (under AED 45)',
      $$: 'Casual Dining (AED 45–90)',
      $$$: 'Elevated Dining (AED 90–175)',
      $$$$: 'Fine Dining (AED 175+)',
    },
  },
  SA: {
    countryCode: 'SA',
    countryName: 'Saudi Arabia',
    currencyCode: 'SAR',
    currencySymbol: 'SAR ',
    locale: 'en-SA',
    usdMultiplier: 3.75,
    roundTo: 5,
    budgetCeilings: { $: 35, $$: 80, $$$: 160, $$$$: 400 },
    budgetLabels: {
      $: 'Everyday Value (under SAR 35)',
      $$: 'Casual Dining (SAR 35–80)',
      $$$: 'Elevated Dining (SAR 80–160)',
      $$$$: 'Fine Dining (SAR 160+)',
    },
  },
};

const EUROZONE_COUNTRIES = new Set([
  'FR', 'DE', 'IT', 'ES', 'NL', 'PT', 'BE', 'AT', 'IE', 'FI', 'GR', 'LU', 'SK', 'SI', 'EE', 'LV', 'LT', 'CY', 'MT', 'HR',
]);

const LOCALE_BY_CURRENCY: Record<string, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  GBP: 'en-GB',
  EUR: 'de-DE',
  JPY: 'ja-JP',
  AUD: 'en-AU',
  CAD: 'en-CA',
  SGD: 'en-SG',
  AED: 'en-AE',
  SAR: 'en-SA',
};

export const SUPPORTED_DISPLAY_CURRENCIES = [
  { code: 'LOCAL', label: 'Local Currency (Auto)' },
  { code: 'INR', label: 'INR (₹)' },
  { code: 'USD', label: 'USD ($)' },
  { code: 'GBP', label: 'GBP (£)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'JPY', label: 'JPY (¥)' },
  { code: 'AUD', label: 'AUD (A$)' },
  { code: 'CAD', label: 'CAD (C$)' },
  { code: 'SGD', label: 'SGD (S$)' },
  { code: 'AED', label: 'AED' },
  { code: 'SAR', label: 'SAR' },
] as const;

export function getCurrencyForCountry(
  countryCode?: string,
  countryName?: string
): CurrencyProfile {
  const code = (countryCode || '').trim().toUpperCase();
  if (code && CURRENCY_BY_COUNTRY[code]) {
    return CURRENCY_BY_COUNTRY[code];
  }
  if (code && EUROZONE_COUNTRIES.has(code)) {
    return {
      countryCode: code,
      countryName: countryName || 'Eurozone',
      currencyCode: 'EUR',
      currencySymbol: '€',
      locale: 'en-IE',
      usdMultiplier: 0.92,
      roundTo: 1,
      budgetCeilings: { $: 15, $$: 26, $$$: 45, $$$$: 110 },
      budgetLabels: {
        $: 'Everyday Value (under €15)',
        $$: 'Casual Dining (€15–€26)',
        $$$: 'Elevated Dining (€26–€45)',
        $$$$: 'Fine Dining (€45+)',
      },
    };
  }
  const fallback = CURRENCY_BY_COUNTRY['US'];
  if (countryName) {
    return { ...fallback, countryCode: code || 'US', countryName };
  }
  return fallback;
}

export function formatIsoPrice(
  amount: number,
  currencyCode = 'USD',
  locale?: string
): string {
  if (!Number.isFinite(amount)) return '';
  const code = (currencyCode || 'USD').toUpperCase();
  const resolvedLocale = locale || LOCALE_BY_CURRENCY[code] || 'en-US';
  const hasDecimals = Math.abs(amount - Math.round(amount)) > 0.005;
  const zeroDecimalCurrencies = new Set(['JPY', 'KRW', 'IDR', 'VND']);
  const fractionDigits = zeroDecimalCurrencies.has(code) ? 0 : hasDecimals ? 2 : 0;

  try {
    return new Intl.NumberFormat(resolvedLocale, {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(fractionDigits)}`;
  }
}

export function formatLocalPrice(amount: number, currency: CurrencyProfile): string {
  return formatIsoPrice(amount, currency.currencyCode, currency.locale);
}

export function convertAmountWithRates(
  amount: number,
  fromCurrencyCode: string,
  toCurrencyCode: string,
  ratesFromUsd: Record<string, number> | null
): { amount: number; currencyCode: string; converted: boolean } {
  const from = (fromCurrencyCode || 'USD').toUpperCase();
  const to = (toCurrencyCode || from).toUpperCase();
  if (from === to || to === 'LOCAL' || !ratesFromUsd) {
    return { amount, currencyCode: from, converted: false };
  }
  const fromRate = from === 'USD' ? 1 : ratesFromUsd[from];
  const toRate = to === 'USD' ? 1 : ratesFromUsd[to];
  if (!fromRate || !toRate || !Number.isFinite(fromRate) || !Number.isFinite(toRate)) {
    return { amount, currencyCode: from, converted: false };
  }
  const converted = (amount / fromRate) * toRate;
  return {
    amount: Math.round(converted * 100) / 100,
    currencyCode: to,
    converted: true,
  };
}

export function formatDistanceLabel(distanceKm: number): string {
  const meters = Math.round(distanceKm * 1000);
  if (meters < 1000) {
    return `${Math.max(1, meters)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

export function priceTierSymbolForCountry(tier: PriceTier, currency: CurrencyProfile): string {
  const sym = currency.currencySymbol.trim();
  const count = tier.length;
  if (sym.length > 1) return tier;
  return sym.repeat(count);
}
