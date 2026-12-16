import type {
  CommissionConfig,
  CustomPaymentMethod,
  DirectTransportRequest,
  PlatformOrder,
  RealEstateAd,
  WalletTransaction,
} from '../types/platform';

export const DEFAULT_PAYMENT_METHODS: CustomPaymentMethod[] = [
  {
    id: 'pm-jaib',
    code: 'jaib',
    nameAr: 'محفظة جيب (Jaib)',
    icon: '💳',
    instructions: 'قم بالتحويل إلى حساب ضمان كنز اليمن في محفظة جيب ثم أدخل رقم الإشعار المرجعي.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'YE-JAIB-ESCROW',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-onecash',
    code: 'onecash',
    nameAr: 'محفظة ون كاش (OneCash)',
    icon: '📱',
    instructions: 'حول إجمالي الطلب عبر ون كاش وأرفق رقم الحوالة لتثبيت الضمان فوراً.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'YE-ONECASH-ESCROW',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 2,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-floosak',
    code: 'floosak',
    nameAr: 'محفظة فلوسك (Floosak)',
    icon: '💠',
    instructions: 'أرسل الحوالة عبر محفظة فلوسك مع ذكر رمز الطلب في الملاحظات.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'YE-FLOOSAK-ESCROW',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 3,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-jawali',
    code: 'jawali',
    nameAr: 'محفظة جوالي (Jawali)',
    icon: '📲',
    instructions: 'سدد عبر محفظة جوالي وأدخل رقم المرجع للمطابقة الآلية.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'YE-JAWALI-ESCROW',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 4,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-sabacash',
    code: 'sabacash',
    nameAr: 'سبأ كاش (SabaCash)',
    icon: '🪙',
    instructions: 'حول عبر سبأ كاش إلى رقم حساب الضمان الرسمي في المنصة.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'YE-SABACASH-ESCROW',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 5,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-kuraimi',
    code: 'kuraimi',
    nameAr: 'كريمي إكسبريس (Kuraimi)',
    icon: '🏦',
    instructions: 'إيداع أو تحويل عبر تطبيق الكريمي إكسبريس / حاسب مع إدخال رقم السند.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER', 'SAR'],
    apiIntegrationRef: 'YE-KURAIMI-HASEB',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 6,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-mobile-money',
    code: 'mobile_money',
    nameAr: 'موبايل موني (Mobile Money)',
    icon: '📲',
    instructions: 'ادفع عبر موبايل موني إلى حساب الضمان الرسمي مع إرفاق رقم العملية.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'YE-MOBILE-MONEY-ESCROW',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 7,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-beees',
    code: 'beees',
    nameAr: 'محفظة بيس (BEEES)',
    icon: '🐝',
    instructions: 'سدد عبر محفظة بيس (BEEES) وأدخل رقم الإشعار المرجعي لتأكيد الضمان.',
    accountNumber: '770338281',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'YE-BEEES-ESCROW',
    requiresReference: true,
    active: true,
    isCore: true,
    sortOrder: 8,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pm-cod',
    code: 'cod',
    nameAr: 'الدفع نقداً عند الاستلام',
    icon: '💵',
    instructions: 'ادفع القيمة نقداً للكابتن عند استلام الطلب وفحصه مع تزويده برمز PIN.',
    accountNumber: '',
    supportedCurrencies: ['YER'],
    apiIntegrationRef: 'COD-ESCROW',
    requiresReference: false,
    active: true,
    isCore: true,
    sortOrder: 9,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const CORE_PAYMENT_CODES = new Set(DEFAULT_PAYMENT_METHODS.map((m) => m.code));

function stripUnsafeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function mergePaymentMethods(
  configured?: CustomPaymentMethod[],
  config?: Pick<CommissionConfig, 'platformJaibAccount' | 'platformOneCashAccount'>
): CustomPaymentMethod[] {
  const source =
    Array.isArray(configured) && configured.length > 0
      ? configured
      : DEFAULT_PAYMENT_METHODS;

  return source
    .map((item, idx) => {
      const code = stripUnsafeText(item.code || item.id, 32).toLowerCase() || `pm_${idx + 1}`;
      const defaultAcc =
        code === 'onecash'
          ? config?.platformOneCashAccount || '770338281'
          : code === 'cod'
            ? ''
            : config?.platformJaibAccount || '770338281';
      const cleanedAcc = stripUnsafeText(item.accountNumber, 64);
      const resolvedAcc =
        !cleanedAcc || cleanedAcc === '770000001' ? defaultAcc : cleanedAcc;
      return {
        id: stripUnsafeText(item.id, 64) || `pm-${code}`,
        code,
        nameAr: stripUnsafeText(item.nameAr, 100) || code,
        icon: stripUnsafeText(item.icon, 16) || '💳',
        instructions: stripUnsafeText(item.instructions, 400).replace(
          /وصلة اليمن/g,
          'كنز اليمن'
        ),
        accountNumber: resolvedAcc,
        supportedCurrencies:
          Array.isArray(item.supportedCurrencies) && item.supportedCurrencies.length > 0
            ? item.supportedCurrencies
                .map((c) => stripUnsafeText(c, 8).toUpperCase())
                .filter(Boolean)
            : ['YER'],
        apiIntegrationRef: stripUnsafeText(item.apiIntegrationRef, 80) || undefined,
        requiresReference:
          typeof item.requiresReference === 'boolean'
            ? item.requiresReference
            : code !== 'cod',
        active:
          typeof item.active === 'boolean'
            ? item.active
            : typeof (item as { enabled?: boolean }).enabled === 'boolean'
              ? Boolean((item as { enabled?: boolean }).enabled)
              : true,
        isCore: typeof item.isCore === 'boolean' ? item.isCore : CORE_PAYMENT_CODES.has(code),
        sortOrder:
          typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder)
            ? Math.max(1, Math.round(item.sortOrder))
            : idx + 1,
        updatedAt: item.updatedAt || new Date().toISOString(),
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getActivePaymentMethods(
  methods?: CustomPaymentMethod[],
  config?: CommissionConfig
): CustomPaymentMethod[] {
  return mergePaymentMethods(methods ?? config?.paymentMethods, config).filter(
    (m) => m.active
  );
}

export function resolvePaymentMethodLabel(
  code: string,
  methods?: CustomPaymentMethod[]
): string {
  const clean = String(code || '').trim().toLowerCase();
  const merged = mergePaymentMethods(methods);
  const found = merged.find((m) => m.code === clean || m.id === clean);
  if (found) return found.nameAr;
  return clean || 'غير محدد';
}

export function sanitizePaymentMethodForPublic(
  method: CustomPaymentMethod
): CustomPaymentMethod {
  return {
    ...method,
    apiIntegrationRef: undefined,
  };
}

export function validatePaymentMethodInput(
  input: Partial<CustomPaymentMethod> & { enabled?: boolean },
  options: boolean | { isEdit?: boolean; existingMethods?: CustomPaymentMethod[] } = true
): { ok: true; method: CustomPaymentMethod } | { ok: false; error: string } {
  const isEdit =
    typeof options === 'boolean' ? !options : Boolean(options?.isEdit);
  const existingMethods =
    typeof options === 'object' && Array.isArray(options?.existingMethods)
      ? options.existingMethods
      : [];

  const rawCode = stripUnsafeText(input.code, 32).toLowerCase().replace(/\s+/g, '_');
  const code = rawCode.replace(/[^a-z0-9_-]/g, '');
  if (!isEdit && (!code || code.length < 2)) {
    return {
      ok: false,
      error: 'يرجى إدخال رمز إنجليزي قصير لوسيلة الدفع (حرفين على الأقل مثل: cac_bank).',
    };
  }
  const effectiveCode = code || 'custom';
  if (
    !isEdit &&
    existingMethods.some((m) => m.code.toLowerCase() === effectiveCode)
  ) {
    return {
      ok: false,
      error: `رمز وسيلة الدفع (${effectiveCode}) مسجل مسبقاً.`,
    };
  }

  const nameAr = stripUnsafeText(input.nameAr, 100);
  if (nameAr.length < 2) {
    return {
      ok: false,
      error: 'يرجى إدخال اسم وسيلة الدفع بالعربية (حرفين على الأقل).',
    };
  }
  const icon = stripUnsafeText(input.icon, 16) || '💳';
  const instructions = stripUnsafeText(input.instructions, 400) || `اتبع تعليمات التحويل إلى ${nameAr}.`;
  const accountNumber = stripUnsafeText(input.accountNumber, 64);
  const supportedCurrencies =
    Array.isArray(input.supportedCurrencies) && input.supportedCurrencies.length > 0
      ? input.supportedCurrencies
          .map((c) => stripUnsafeText(c, 8).toUpperCase())
          .filter(Boolean)
      : ['YER'];
  const apiIntegrationRef = stripUnsafeText(input.apiIntegrationRef, 80) || undefined;
  const requiresReference =
    typeof input.requiresReference === 'boolean'
      ? input.requiresReference
      : effectiveCode !== 'cod';
  const active =
    typeof input.active === 'boolean'
      ? input.active
      : typeof input.enabled === 'boolean'
        ? input.enabled
        : true;
  const sortOrder =
    typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
      ? Math.min(999, Math.max(1, Math.round(input.sortOrder)))
      : existingMethods.length + 1;

  const id =
    stripUnsafeText(input.id, 64) || `pm-${effectiveCode}`;
  const isCore =
    typeof input.isCore === 'boolean'
      ? input.isCore
      : CORE_PAYMENT_CODES.has(effectiveCode);

  return {
    ok: true,
    method: {
      id,
      code: effectiveCode,
      nameAr,
      icon,
      instructions,
      accountNumber,
      supportedCurrencies,
      apiIntegrationRef,
      requiresReference,
      active,
      isCore,
      sortOrder,
      updatedAt: new Date().toISOString(),
    },
  };
}

export interface PaymentMethodBreakdownRow {
  code: string;
  nameAr: string;
  active: boolean;
  orderCount: number;
  grossVolume: number;
  platformCommission: number;
  estimatedTaxAmount: number;
  netDisbursedOrPayable: number;
  verifiedTransactionsTotal: number;
}

export interface FinancialTaxReport {
  taxVatPercent: number;
  totalOrdersCount: number;
  activeOrdersVolume: number;
  totalPlatformCommission: number;
  totalEstimatedTax: number;
  netRevenueAfterTax: number;
  totalMerchantPayouts: number;
  totalDriverEarnings: number;
  byPaymentMethod: PaymentMethodBreakdownRow[];
}

export function computePaymentAndTaxReport(
  orders: PlatformOrder[],
  transactions: WalletTransaction[],
  config: CommissionConfig,
  methods?: CustomPaymentMethod[]
): FinancialTaxReport {
  const taxVatPercent = Math.min(
    25,
    Math.max(0, Number(config.taxVatPercent ?? 0) || 0)
  );
  const catalog = mergePaymentMethods(methods ?? config.paymentMethods, config);
  const map = new Map<string, PaymentMethodBreakdownRow>();

  for (const pm of catalog) {
    map.set(pm.code, {
      code: pm.code,
      nameAr: pm.nameAr,
      active: pm.active,
      orderCount: 0,
      grossVolume: 0,
      platformCommission: 0,
      estimatedTaxAmount: 0,
      netDisbursedOrPayable: 0,
      verifiedTransactionsTotal: 0,
    });
  }

  let activeOrdersVolume = 0;
  let totalPlatformCommission = 0;
  let totalMerchantPayouts = 0;
  let totalDriverEarnings = 0;
  let totalOrdersCount = 0;

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    totalOrdersCount += 1;
    const code = String(order.paymentMethod || 'cod').toLowerCase();
    const row = map.get(code) || {
      code,
      nameAr: resolvePaymentMethodLabel(code, catalog),
      active: true,
      orderCount: 0,
      grossVolume: 0,
      platformCommission: 0,
      estimatedTaxAmount: 0,
      netDisbursedOrPayable: 0,
      verifiedTransactionsTotal: 0,
    };

    const gross = Math.round(order.financials?.totalCustomerPayable || 0);
    const comm = Math.round(order.financials?.totalPlatformRevenue || 0);
    const tax = Math.round(comm * (taxVatPercent / 100));
    const merchantNet = Math.round(order.financials?.merchantNetPayout || 0);
    const driverNet = Math.round(order.financials?.driverNetEarnings || 0);

    row.orderCount += 1;
    row.grossVolume += gross;
    row.platformCommission += comm;
    row.estimatedTaxAmount += tax;
    row.netDisbursedOrPayable += merchantNet + driverNet;
    map.set(code, row);

    activeOrdersVolume += gross;
    totalPlatformCommission += comm;
    totalMerchantPayouts += merchantNet;
    totalDriverEarnings += driverNet;
  }

  for (const tx of transactions) {
    if (tx.status !== 'verified') continue;
    const code = String(tx.walletProvider || 'cod').toLowerCase();
    const row = map.get(code);
    if (row) {
      row.verifiedTransactionsTotal += Math.round(tx.amount || 0);
    }
  }

  const totalEstimatedTax = Math.round(
    totalPlatformCommission * (taxVatPercent / 100)
  );
  const netRevenueAfterTax = Math.max(0, totalPlatformCommission - totalEstimatedTax);

  return {
    taxVatPercent,
    totalOrdersCount,
    activeOrdersVolume,
    totalPlatformCommission,
    totalEstimatedTax,
    netRevenueAfterTax,
    totalMerchantPayouts,
    totalDriverEarnings,
    byPaymentMethod: Array.from(map.values()),
  };
}

const ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

const BANNED_FAKE_REFERENCES = new Set([
  'test',
  'testing',
  'fake',
  'dummy',
  'none',
  'null',
  'nil',
  'na',
  'cod',
  'cash',
  'free',
  'demo',
  'sample',
  'xxxx',
  'xxxxx',
  'aaaa',
  'aaaaa',
  '1234',
  '12345',
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '1234567890',
  '012345',
  '0123456',
  '01234567',
  '987654',
  '9876543',
  '654321',
  '00000',
  '000000',
  '11111',
  '111111',
  '99999',
  '999999',
  'بدون',
  'لايوجد',
  'نقد',
  'كاش',
  'تجربة',
  'اختبار',
  'وهمي',
]);

export function normalizeTransferReference(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const converted = raw.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_MAP[ch] ?? ch);
  return converted
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

export function validateRealTransferReference(
  raw: unknown
): { ok: true; reference: string } | { ok: false; error: string } {
  const reference = normalizeTransferReference(raw);
  if (!reference) {
    return {
      ok: false,
      error:
        'يرجى إدخال رقم الحوالة / المرجع الحقيقي الصادر من المحفظة الإلكترونية قبل تأكيد الطلب.',
    };
  }

  if (reference.length < 5 || reference.length > 48) {
    return {
      ok: false,
      error:
        'رقم الحوالة / الإشعار المرجعي غير مكتمل (يجب أن يتكون من 5 إلى 48 خانة حقيقية).',
    };
  }

  if (!/^[A-Za-z0-9\-_/.#+\s]+$/.test(reference)) {
    return {
      ok: false,
      error:
        'رقم الحوالة يحتوي على أحرف أو رموز غير صالحة؛ يرجى إدخال رقم الإشعار الحقيقي (أرقام وحروف إنجليزية كما في إشعار المحفظة).',
    };
  }

  const compact = reference.replace(/[\s\-_/.#+]+/g, '');
  const compactLower = compact.toLowerCase();

  if (compact.length < 5) {
    return {
      ok: false,
      error:
        'رقم الحوالة قصير جداً؛ يرجى كتابة رقم العملية المرجعي الكامل الصادر من المحفظة.',
    };
  }

  if (!/\d/.test(compact)) {
    return {
      ok: false,
      error:
        'رقم الحوالة الحقيقي يجب أن يحتوي على أرقام مرجعية صادرة من عملية التحويل.',
    };
  }

  if (BANNED_FAKE_REFERENCES.has(compactLower) || BANNED_FAKE_REFERENCES.has(reference.toLowerCase())) {
    return {
      ok: false,
      error:
        'رقم الحوالة المدخل يبدو تجريبياً أو غير حقيقي. يرجى إدخال رقم الإشعار الفعلي الصادر من محفظتك.',
    };
  }

  const lettersOnly = compactLower.replace(/[^a-z]/g, '');
  const digitsOnly = compact.replace(/\D/g, '');
  if (
    lettersOnly &&
    ['test', 'testing', 'fake', 'dummy', 'demo', 'sample', 'none', 'null'].includes(
      lettersOnly
    )
  ) {
    return {
      ok: false,
      error:
        'رقم الحوالة المدخل يحتوي على كلمة تجريبية غير حقيقية. يرجى إدخال رقم الإشعار الفعلي الصادر من محفظتك.',
    };
  }

  if (
    /^([a-z0-9])\1+$/i.test(compact) ||
    new Set(compactLower).size < 3 ||
    (digitsOnly.length >= 4 && /^(\d)\1+$/.test(digitsOnly))
  ) {
    return {
      ok: false,
      error:
        'رقم الحوالة المدخل غير صالح (رموز أو أرقام متكررة أو غير متنوعة). يرجى إدخال رقم العملية الحقيقي.',
    };
  }

  if (
    /^\d+$/.test(compact) &&
    compact.length >= 5 &&
    ('0123456789012345'.includes(compact) || '9876543210987654'.includes(compact))
  ) {
    return {
      ok: false,
      error:
        'الرقم المدخل متسلسل وغير مطابق لإشعارات الحوالات الفعلية. يرجى إدخال رقم الحوالة الصحيح.',
    };
  }

  return { ok: true, reference };
}

export function isSystemGeneratedReference(ref: string | undefined): boolean {
  if (!ref) return true;
  const upper = ref.trim().toUpperCase();
  return (
    upper.startsWith('WLT-') ||
    upper.startsWith('WALLET-') ||
    upper.startsWith('SITE-WALLET-') ||
    upper.startsWith('SET-') ||
    upper.startsWith('REF-KNZ') ||
    upper.startsWith('REF-WSL') ||
    upper.startsWith('REF-HRJ') ||
    upper.startsWith('REF-TR') ||
    upper.startsWith('QR-')
  );
}

export function findDuplicateTransferReference(params: {
  reference: string;
  orders?: PlatformOrder[];
  transactions?: WalletTransaction[];
  transportRequests?: DirectTransportRequest[];
  realEstateAds?: RealEstateAd[];
  excludeOrderId?: string;
  excludeTransportId?: string;
  excludeRealEstateAdId?: string;
}): boolean {
  const target = normalizeTransferReference(params.reference).toLowerCase();
  if (!target || isSystemGeneratedReference(target)) return false;

  if (
    params.orders?.some(
      (o) =>
        o.id !== params.excludeOrderId &&
        o.status !== 'cancelled' &&
        o.paymentVerificationStatus !== 'rejected' &&
        o.settlementStatus !== 'refunded' &&
        ((o.paymentReference &&
          !isSystemGeneratedReference(o.paymentReference) &&
          normalizeTransferReference(o.paymentReference).toLowerCase() === target) ||
          (o.doorstepPaymentRef &&
            !isSystemGeneratedReference(o.doorstepPaymentRef) &&
            normalizeTransferReference(o.doorstepPaymentRef).toLowerCase() === target))
    )
  ) {
    return true;
  }

  if (
    params.transactions?.some(
      (t) =>
        (!params.excludeOrderId || t.orderId !== params.excludeOrderId) &&
        t.status !== 'rejected' &&
        t.txType !== 'order_refund' &&
        t.txType !== 'order_commission' &&
        t.txType !== 'merchant_payout' &&
        t.txType !== 'driver_settlement' &&
        !isSystemGeneratedReference(t.referenceCode) &&
        normalizeTransferReference(t.referenceCode).toLowerCase() === target
    )
  ) {
    return true;
  }

  if (
    params.transportRequests?.some(
      (r) =>
        r.id !== params.excludeTransportId &&
        r.status !== 'cancelled' &&
        r.paymentReference &&
        !isSystemGeneratedReference(r.paymentReference) &&
        normalizeTransferReference(r.paymentReference).toLowerCase() === target
    )
  ) {
    return true;
  }

  if (
    params.realEstateAds?.some(
      (a) =>
        a.id !== params.excludeRealEstateAdId &&
        a.status !== 'rejected' &&
        a.feePaymentReference &&
        !isSystemGeneratedReference(a.feePaymentReference) &&
        normalizeTransferReference(a.feePaymentReference).toLowerCase() === target
    )
  ) {
    return true;
  }

  return false;
}
