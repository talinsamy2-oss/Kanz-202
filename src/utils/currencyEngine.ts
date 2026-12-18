import type { CurrencyConfig, SupportedCurrencyCode } from '../types/platform';

export interface CurrencyMeta {
  code: SupportedCurrencyCode;
  symbol: string;
  labelAr: string;
  shortAr: string;
  decimals: number;
}

export const SUPPORTED_CURRENCY_CODES: SupportedCurrencyCode[] = [
  'YER',
  'SAR',
  'USD',
  'AED',
];

export const CURRENCY_META: Record<SupportedCurrencyCode, CurrencyMeta> = {
  YER: {
    code: 'YER',
    symbol: 'ر.ي',
    labelAr: 'الريال اليمني',
    shortAr: 'ر.ي',
    decimals: 0,
  },
  SAR: {
    code: 'SAR',
    symbol: 'ر.س',
    labelAr: 'الريال السعودي',
    shortAr: 'ر.س',
    decimals: 2,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    labelAr: 'الدولار الأمريكي',
    shortAr: 'دولار',
    decimals: 2,
  },
  AED: {
    code: 'AED',
    symbol: 'د.إ',
    labelAr: 'الدرهم الإماراتي',
    shortAr: 'د.إ',
    decimals: 2,
  },
};

export const DEFAULT_CURRENCY_RATES_TO_YER: Record<SupportedCurrencyCode, number> = {
  YER: 1,
  SAR: 142,
  USD: 535,
  AED: 145,
};

export const DEFAULT_CURRENCY_CONFIG: CurrencyConfig = {
  baseCurrency: 'YER',
  defaultDisplayCurrency: 'YER',
  enabledCurrencies: ['YER', 'SAR', 'USD', 'AED'],
  ratesToBaseYer: { ...DEFAULT_CURRENCY_RATES_TO_YER },
};

const STORAGE_KEY = 'kanz_active_currency_v1';

export function normalizeCurrencyCode(raw: unknown): SupportedCurrencyCode {
  if (typeof raw !== 'string') return 'YER';
  const upper = raw.trim().toUpperCase();
  if (upper === 'SAR' || upper === 'USD' || upper === 'AED' || upper === 'YER') {
    return upper;
  }
  return 'YER';
}

export function sanitizeCurrencyConfig(
  incoming?: Partial<CurrencyConfig> | null,
  fallback: CurrencyConfig = DEFAULT_CURRENCY_CONFIG
): CurrencyConfig {
  const prevRates = fallback?.ratesToBaseYer || DEFAULT_CURRENCY_RATES_TO_YER;
  const nextRates: Record<SupportedCurrencyCode, number> = {
    YER: 1,
    SAR: clampRate(incoming?.ratesToBaseYer?.SAR, prevRates.SAR || DEFAULT_CURRENCY_RATES_TO_YER.SAR),
    USD: clampRate(incoming?.ratesToBaseYer?.USD, prevRates.USD || DEFAULT_CURRENCY_RATES_TO_YER.USD),
    AED: clampRate(incoming?.ratesToBaseYer?.AED, prevRates.AED || DEFAULT_CURRENCY_RATES_TO_YER.AED),
  };

  const rawEnabled = Array.isArray(incoming?.enabledCurrencies)
    ? incoming!.enabledCurrencies
    : fallback?.enabledCurrencies || DEFAULT_CURRENCY_CONFIG.enabledCurrencies;

  const enabledSet = new Set<SupportedCurrencyCode>(['YER']);
  for (const item of rawEnabled) {
    const normalized = normalizeCurrencyCode(item);
    enabledSet.add(normalized);
  }
  const enabledCurrencies = SUPPORTED_CURRENCY_CODES.filter((c) => enabledSet.has(c));

  const candidateDefault = normalizeCurrencyCode(
    incoming?.defaultDisplayCurrency ?? fallback?.defaultDisplayCurrency ?? 'YER'
  );
  const defaultDisplayCurrency = enabledSet.has(candidateDefault)
    ? candidateDefault
    : 'YER';

  return {
    baseCurrency: 'YER',
    defaultDisplayCurrency,
    enabledCurrencies,
    ratesToBaseYer: nextRates,
    updatedAt: incoming?.updatedAt || fallback?.updatedAt,
  };
}

function clampRate(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(100000, Math.max(0.01, Math.round(n * 100) / 100));
}

export function getCurrencyRateToBaseYer(
  currency: SupportedCurrencyCode,
  config?: CurrencyConfig | null
): number {
  if (currency === 'YER') return 1;
  const sanitized = sanitizeCurrencyConfig(config);
  return sanitized.ratesToBaseYer[currency] || DEFAULT_CURRENCY_RATES_TO_YER[currency];
}

export function convertFromBaseYer(
  amountYer: number,
  targetCurrency: SupportedCurrencyCode,
  config?: CurrencyConfig | null
): number {
  const safe = Number.isFinite(amountYer) ? amountYer : 0;
  if (targetCurrency === 'YER') return Math.round(safe);
  const rate = getCurrencyRateToBaseYer(targetCurrency, config);
  const converted = safe / rate;
  const meta = CURRENCY_META[targetCurrency];
  const factor = Math.pow(10, meta.decimals);
  return Math.round(converted * factor) / factor;
}

export function convertToBaseYer(
  amountInCurrency: number,
  sourceCurrency: SupportedCurrencyCode,
  config?: CurrencyConfig | null
): number {
  const safe = Number.isFinite(amountInCurrency) ? amountInCurrency : 0;
  if (sourceCurrency === 'YER') return Math.round(safe);
  const rate = getCurrencyRateToBaseYer(sourceCurrency, config);
  return Math.round(safe * rate);
}

export function formatNativeCurrency(
  nativeAmount: number,
  currency: SupportedCurrencyCode = 'YER',
  options?: { compactDecimals?: boolean }
): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.YER;
  const safe = Number.isFinite(nativeAmount) ? nativeAmount : 0;
  if (currency === 'YER') {
    return `${Math.round(safe).toLocaleString('en-US')} ${meta.symbol}`;
  }
  const hasFraction = Math.abs(safe - Math.round(safe)) > 0.005;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: options?.compactDecimals && !hasFraction ? 0 : meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return currency === 'USD' ? `$${formatted}` : `${formatted} ${meta.symbol}`;
}

export function formatCurrencyAmount(
  amountYer: number,
  targetCurrency: SupportedCurrencyCode = 'YER',
  config?: CurrencyConfig | null,
  options?: { compactDecimals?: boolean }
): string {
  const converted = convertFromBaseYer(amountYer, targetCurrency, config);
  return formatNativeCurrency(converted, targetCurrency, options);
}

export function loadCurrencyPreference(
  config?: CurrencyConfig | null
): SupportedCurrencyCode {
  const sanitized = sanitizeCurrencyConfig(config);
  if (typeof window === 'undefined' || !window.localStorage) {
    return sanitized.defaultDisplayCurrency;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return sanitized.defaultDisplayCurrency;
    const code = normalizeCurrencyCode(raw);
    return sanitized.enabledCurrencies.includes(code)
      ? code
      : sanitized.defaultDisplayCurrency;
  } catch {
    return sanitized.defaultDisplayCurrency;
  }
}

export function saveCurrencyPreference(currency: SupportedCurrencyCode): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, currency);
  } catch {
    // ignore storage quota errors
  }
}

export function createCurrencyFormatter(
  currency: SupportedCurrencyCode = 'YER',
  config?: CurrencyConfig | null
): (amountYer: number, options?: { compactDecimals?: boolean }) => string {
  const sanitized = sanitizeCurrencyConfig(config);
  const resolved = sanitized.enabledCurrencies.includes(currency)
    ? currency
    : sanitized.defaultDisplayCurrency;
  return (amountYer: number, options?: { compactDecimals?: boolean }) =>
    formatCurrencyAmount(amountYer, resolved, sanitized, options);
}

export interface CurrencyFinancialBucket {
  currency: SupportedCurrencyCode;
  ordersCount: number;
  ordersTotalYer: number;
  ordersConvertedTotal: number;
  transactionsCount: number;
  transactionsVolumeYer: number;
  transactionsConvertedVolume: number;
}

export interface MultiCurrencyFinancialOverview {
  displayCurrency: SupportedCurrencyCode;
  config: CurrencyConfig;
  byCurrency: CurrencyFinancialBucket[];
  ratesSummary: Array<{
    currency: SupportedCurrencyCode;
    rateToYer: number;
    enabled: boolean;
  }>;
}

export function computeMultiCurrencyFinancialOverview(params: {
  orders: Array<{
    currencyCode?: SupportedCurrencyCode;
    status?: string;
    financials?: { totalCustomerPayable?: number };
  }>;
  transactions: Array<{
    currencyCode?: SupportedCurrencyCode;
    amount?: number;
    status?: string;
  }>;
  config?: CurrencyConfig | null;
  displayCurrency?: SupportedCurrencyCode;
}): MultiCurrencyFinancialOverview {
  const sanitized = sanitizeCurrencyConfig(params.config);
  const requested = params.displayCurrency || sanitized.defaultDisplayCurrency;
  const displayCurrency = sanitized.enabledCurrencies.includes(requested)
    ? requested
    : sanitized.defaultDisplayCurrency;

  const map = new Map<SupportedCurrencyCode, CurrencyFinancialBucket>();
  for (const code of SUPPORTED_CURRENCY_CODES) {
    map.set(code, {
      currency: code,
      ordersCount: 0,
      ordersTotalYer: 0,
      ordersConvertedTotal: 0,
      transactionsCount: 0,
      transactionsVolumeYer: 0,
      transactionsConvertedVolume: 0,
    });
  }

  for (const ord of params.orders || []) {
    if (ord.status === 'cancelled') continue;
    const code = normalizeCurrencyCode(ord.currencyCode || 'YER');
    const bucket = map.get(code)!;
    const yer = Number(ord.financials?.totalCustomerPayable) || 0;
    bucket.ordersCount += 1;
    bucket.ordersTotalYer += yer;
  }

  for (const tx of params.transactions || []) {
    if (tx.status === 'rejected') continue;
    const code = normalizeCurrencyCode(tx.currencyCode || 'YER');
    const bucket = map.get(code)!;
    const yer = Number(tx.amount) || 0;
    bucket.transactionsCount += 1;
    bucket.transactionsVolumeYer += yer;
  }

  const byCurrency = SUPPORTED_CURRENCY_CODES.map((code) => {
    const b = map.get(code)!;
    return {
      ...b,
      ordersConvertedTotal: convertFromBaseYer(b.ordersTotalYer, code, sanitized),
      transactionsConvertedVolume: convertFromBaseYer(
        b.transactionsVolumeYer,
        code,
        sanitized
      ),
    };
  });

  const ratesSummary = SUPPORTED_CURRENCY_CODES.map((code) => ({
    currency: code,
    rateToYer: getCurrencyRateToBaseYer(code, sanitized),
    enabled: sanitized.enabledCurrencies.includes(code),
  }));

  return {
    displayCurrency,
    config: sanitized,
    byCurrency,
    ratesSummary,
  };
}

