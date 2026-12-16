import type { CurrencyProfile, PriceTier } from '../models/restaurant.models';

export const CURRENCY_BY_COUNTRY: Record<string, CurrencyProfile> = {
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    currencyCode: 'INR',
    currencySymbol: '₹',
    usdMultiplier: 22,
    roundTo: 10,
    budgetCeilings: { $: 250, $$: 480, $$$: 850, $$$$: 2500 },
    budgetLabels: {
      $: '₹ — Everyday Value (under ₹250)',
      $$: '₹₹ — Casual Dining (₹250–₹480)',
      $$$: '₹₹₹ — Elevated Bistro (₹480–₹850)',
      $$$$: '₹₹₹₹ — Fine Dining (₹850+)',
    },
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currencyCode: 'GBP',
    currencySymbol: '£',
    usdMultiplier: 0.82,
    roundTo: 1,
    budgetCeilings: { $: 12, $$: 18, $$$: 28, $$$$: 80 },
    budgetLabels: {
      $: '£ — Everyday Value (under £12)',
      $$: '££ — Casual Dining (£12–£18)',
      $$$: '£££ — Elevated Bistro (£18–£28)',
      $$$$: '££££ — Fine Dining (£28+)',
    },
  },
  JP: {
    countryCode: 'JP',
    countryName: 'Japan',
    currencyCode: 'JPY',
    currencySymbol: '¥',
    usdMultiplier: 110,
    roundTo: 50,
    budgetCeilings: { $: 1200, $$: 2200, $$$: 3800, $$$$: 12000 },
    budgetLabels: {
      $: '¥ — Everyday Value (under ¥1,200)',
      $$: '¥¥ — Casual Dining (¥1,200–¥2,200)',
      $$$: '¥¥¥ — Elevated Dining (¥2,200–¥3,800)',
      $$$$: '¥¥¥¥ — Chef Tasting (¥3,800+)',
    },
  },
  AE: {
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    currencyCode: 'AED',
    currencySymbol: 'AED ',
    usdMultiplier: 3.4,
    roundTo: 5,
    budgetCeilings: { $: 45, $$: 80, $$$: 140, $$$$: 400 },
    budgetLabels: {
      $: 'AED — Everyday Value (under AED 45)',
      $$: 'AED — Casual Dining (AED 45–80)',
      $$$: 'AED — Elevated Dining (AED 80–140)',
      $$$$: 'AED — Fine Dining (AED 140+)',
    },
  },
  SG: {
    countryCode: 'SG',
    countryName: 'Singapore',
    currencyCode: 'SGD',
    currencySymbol: 'S$',
    usdMultiplier: 1.25,
    roundTo: 1,
    budgetCeilings: { $: 15, $$: 25, $$$: 42, $$$$: 120 },
    budgetLabels: {
      $: 'S$ — Hawker & Value (under S$15)',
      $$: 'S$ — Casual Dining (S$15–S$25)',
      $$$: 'S$ — Elevated Dining (S$25–S$42)',
      $$$$: 'S$ — Fine Dining (S$42+)',
    },
  },
  AU: {
    countryCode: 'AU',
    countryName: 'Australia',
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    usdMultiplier: 1.45,
    roundTo: 1,
    budgetCeilings: { $: 20, $$: 30, $$$: 45, $$$$: 130 },
    budgetLabels: {
      $: 'A$ — Everyday Value (under A$20)',
      $$: 'A$ — Casual Dining (A$20–A$30)',
      $$$: 'A$ — Elevated Bistro (A$30–A$45)',
      $$$$: 'A$ — Fine Dining (A$45+)',
    },
  },
  CA: {
    countryCode: 'CA',
    countryName: 'Canada',
    currencyCode: 'CAD',
    currencySymbol: 'C$',
    usdMultiplier: 1.35,
    roundTo: 1,
    budgetCeilings: { $: 18, $$: 26, $$$: 38, $$$$: 110 },
    budgetLabels: {
      $: 'C$ — Everyday Value (under C$18)',
      $$: 'C$ — Casual Dining (C$18–C$26)',
      $$$: 'C$ — Elevated Bistro (C$26–C$38)',
      $$$$: 'C$ — Fine Dining (C$38+)',
    },
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    usdMultiplier: 1,
    roundTo: 1,
    budgetCeilings: { $: 14, $$: 22, $$$: 34, $$$$: 95 },
    budgetLabels: {
      $: '$ — Everyday Value (under $14)',
      $$: '$$ — Casual Dining ($14–$22)',
      $$$: '$$$ — Elevated Bistro ($22–$34)',
      $$$$: '$$$$ — Chef Tasting ($34+)',
    },
  },
};

const EUROZONE_COUNTRIES = new Set([
  'FR', 'DE', 'IT', 'ES', 'NL', 'PT', 'BE', 'AT', 'IE', 'FI', 'GR', 'LU',
]);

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
      countryName: countryName || 'Europe',
      currencyCode: 'EUR',
      currencySymbol: '€',
      usdMultiplier: 0.92,
      roundTo: 1,
      budgetCeilings: { $: 13, $$: 20, $$$: 32, $$$$: 90 },
      budgetLabels: {
        $: '€ — Everyday Value (under €13)',
        $$: '€€ — Casual Dining (€13–€20)',
        $$$: '€€€ — Elevated Bistro (€20–€32)',
        $$$$: '€€€€ — Fine Dining (€32+)',
      },
    };
  }
  const fallback = CURRENCY_BY_COUNTRY['US'];
  if (countryName) {
    return { ...fallback, countryCode: code || 'US', countryName };
  }
  return fallback;
}

export function convertUsdToLocal(usdAmount: number, currency: CurrencyProfile): number {
  const raw = usdAmount * currency.usdMultiplier;
  const step = Math.max(1, currency.roundTo);
  return Math.max(step, Math.round(raw / step) * step);
}

export function formatLocalPrice(amount: number, currency: CurrencyProfile): string {
  const rounded = Math.round(amount);
  return `${currency.currencySymbol}${rounded.toLocaleString()}`;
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
