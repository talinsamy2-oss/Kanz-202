import type {
  BottomNavItemId,
  DisplayFitModeId,
  SiteContentConfig,
  UiZoomPercent,
} from '../types/platform';

export const VALID_ZOOM_PERCENTS: readonly UiZoomPercent[] = [
  85, 90, 95, 100, 110, 120, 130,
];

export interface DisplayFitPreset {
  id: DisplayFitModeId;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
}

export const DISPLAY_FIT_PRESETS: readonly DisplayFitPreset[] = [
  {
    id: 'standard',
    labelAr: 'متوازن قياسي (1320px)',
    shortAr: 'متوازن',
    descriptionAr: 'توسيط متوازن ومريح للقراءة على الشاشات المتوسطة.',
  },
  {
    id: 'wide',
    labelAr: 'عرض موسّع (1580px)',
    shortAr: 'موسّع',
    descriptionAr: 'يوسع الجداول والأعمدة لاستيعاب بيانات أكثر على الشاشات الكبيرة.',
  },
  {
    id: 'full',
    labelAr: 'ملء عرض النافذة (100%)',
    shortAr: 'ملء العرض',
    descriptionAr: 'يمتد العرض بكامل مساحة الشاشة المتاحة دون هوامش جانبية.',
  },
  {
    id: 'auto_fit',
    labelAr: 'ملائمة تلقائية للشاشة',
    shortAr: 'ملائمة تلقائية',
    descriptionAr: 'يتكيف تلقائياً حسب عرض الجهاز الفعلي لتفادي التكدس أو الفراغ.',
  },
];

export interface BottomNavCatalogEntry {
  id: BottomNavItemId;
  labelAr: string;
  descriptionAr: string;
}

export const BOTTOM_NAV_ITEM_CATALOG: readonly BottomNavCatalogEntry[] = [
  {
    id: 'storefront',
    labelAr: 'المتاجر والمهن',
    descriptionAr: 'تصفح المتاجر المعتمدة وأصحاب المهن والمنتجات',
  },
  {
    id: 'haraj',
    labelAr: 'سوق الحراج',
    descriptionAr: 'إعلانات البيع والشراء المباشر والضمان المالي',
  },
  {
    id: 'real_estate',
    labelAr: 'سوق العقارات',
    descriptionAr: 'الشقق والمحلات والمخازن والعقارات',
  },
  {
    id: 'transport',
    labelAr: 'النقل المباشر',
    descriptionAr: 'حجز سائق وشحن البضائع بين المحافظات',
  },
  {
    id: 'tracking',
    labelAr: 'طلباتي والتتبع',
    descriptionAr: 'متابعة حالة الطلبات والتوصيل الحي',
  },
  {
    id: 'portal',
    labelAr: 'بوابة الحساب النشط',
    descriptionAr: 'الدخول السريع للإدارة أو بوابة التاجر/السائق/المهني',
  },
];

export const DEFAULT_BOTTOM_NAV_ITEMS: readonly BottomNavItemId[] = [
  'storefront',
  'haraj',
  'real_estate',
  'transport',
  'tracking',
  'portal',
];

export interface UserDisplayPreferences {
  zoomPercent: UiZoomPercent;
  displayFit: DisplayFitModeId;
  bottomNavEnabled: boolean;
  bottomNavDesktopVisible: boolean;
  enabledBottomNavIds: BottomNavItemId[];
}

export function clampZoomPercent(raw: unknown, fallback: UiZoomPercent = 100): UiZoomPercent {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  let closest = VALID_ZOOM_PERCENTS[0];
  let bestDist = Math.abs(n - closest);
  for (const step of VALID_ZOOM_PERCENTS) {
    const dist = Math.abs(n - step);
    if (dist < bestDist) {
      bestDist = dist;
      closest = step;
    }
  }
  return closest;
}

export function stepZoomPercent(
  current: UiZoomPercent,
  direction: 1 | -1
): UiZoomPercent {
  const idx = VALID_ZOOM_PERCENTS.indexOf(clampZoomPercent(current));
  const nextIdx = Math.max(
    0,
    Math.min(VALID_ZOOM_PERCENTS.length - 1, idx + direction)
  );
  return VALID_ZOOM_PERCENTS[nextIdx];
}

export function sanitizeDisplayFitMode(
  raw: unknown,
  fallback: DisplayFitModeId = 'standard'
): DisplayFitModeId {
  if (
    raw === 'standard' ||
    raw === 'wide' ||
    raw === 'full' ||
    raw === 'auto_fit'
  ) {
    return raw;
  }
  return fallback;
}

const VALID_BOTTOM_NAV_SET = new Set<BottomNavItemId>(DEFAULT_BOTTOM_NAV_ITEMS);

export function sanitizeBottomNavItems(
  raw: unknown,
  fallback: readonly BottomNavItemId[] = DEFAULT_BOTTOM_NAV_ITEMS
): BottomNavItemId[] {
  if (!Array.isArray(raw)) {
    return [...fallback];
  }
  const seen = new Set<BottomNavItemId>();
  for (const entry of raw) {
    if (typeof entry === 'string' && VALID_BOTTOM_NAV_SET.has(entry as BottomNavItemId)) {
      seen.add(entry as BottomNavItemId);
    }
  }
  return Array.from(seen);
}

export function buildDefaultDisplayPreferences(
  siteContent?: Partial<SiteContentConfig> | null
): UserDisplayPreferences {
  return {
    zoomPercent: clampZoomPercent(siteContent?.defaultZoomPercent, 100),
    displayFit: sanitizeDisplayFitMode(siteContent?.defaultDisplayFit, 'auto_fit'),
    bottomNavEnabled:
      typeof siteContent?.defaultBottomNavEnabled === 'boolean'
        ? siteContent.defaultBottomNavEnabled
        : true,
    bottomNavDesktopVisible: false,
    enabledBottomNavIds: sanitizeBottomNavItems(
      siteContent?.defaultBottomNavItems,
      DEFAULT_BOTTOM_NAV_ITEMS
    ),
  };
}

export function sanitizeUserDisplayPreferences(
  raw: unknown,
  siteContent?: Partial<SiteContentConfig> | null
): UserDisplayPreferences {
  const defaults = buildDefaultDisplayPreferences(siteContent);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Partial<UserDisplayPreferences>;
  return {
    zoomPercent:
      obj.zoomPercent !== undefined
        ? clampZoomPercent(obj.zoomPercent, defaults.zoomPercent)
        : defaults.zoomPercent,
    displayFit:
      obj.displayFit !== undefined
        ? sanitizeDisplayFitMode(obj.displayFit, defaults.displayFit)
        : defaults.displayFit,
    bottomNavEnabled:
      typeof obj.bottomNavEnabled === 'boolean'
        ? obj.bottomNavEnabled
        : defaults.bottomNavEnabled,
    bottomNavDesktopVisible:
      typeof obj.bottomNavDesktopVisible === 'boolean'
        ? obj.bottomNavDesktopVisible
        : defaults.bottomNavDesktopVisible,
    enabledBottomNavIds:
      Array.isArray(obj.enabledBottomNavIds)
        ? sanitizeBottomNavItems(obj.enabledBottomNavIds, defaults.enabledBottomNavIds)
        : defaults.enabledBottomNavIds,
  };
}

export function toggleBottomNavItemPreference(
  prefs: UserDisplayPreferences,
  itemId: BottomNavItemId,
  forceNext?: boolean
): UserDisplayPreferences {
  const currentlyActive = prefs.enabledBottomNavIds.includes(itemId);
  const nextActive = typeof forceNext === 'boolean' ? forceNext : !currentlyActive;
  if (nextActive) {
    if (currentlyActive) return prefs;
    const ordered = DEFAULT_BOTTOM_NAV_ITEMS.filter(
      (id) => id === itemId || prefs.enabledBottomNavIds.includes(id)
    );
    return {
      ...prefs,
      enabledBottomNavIds: ordered,
    };
  }
  const nextIds = prefs.enabledBottomNavIds.filter((id) => id !== itemId);
  return {
    ...prefs,
    enabledBottomNavIds: nextIds,
  };
}

export function computeRootFontSizePx(
  zoomPercent: UiZoomPercent,
  easyMode = false
): number {
  const basePx = easyMode ? 17 : 16;
  return Number(((basePx * clampZoomPercent(zoomPercent)) / 100).toFixed(2));
}

export function resolveViewportMaxWidthCss(
  displayFit: DisplayFitModeId,
  viewportWidthPx?: number
): string {
  if (displayFit === 'full') return '100%';
  if (displayFit === 'wide') return '1580px';
  if (displayFit === 'auto_fit') {
    if (typeof viewportWidthPx === 'number' && viewportWidthPx >= 1640) {
      return '1620px';
    }
    return 'min(96vw, 1580px)';
  }
  return '1320px';
}

export function resolveBottomNavVisibility<T extends { id: BottomNavItemId; allowed: boolean }>(
  candidates: readonly T[],
  prefs: Pick<UserDisplayPreferences, 'bottomNavEnabled' | 'enabledBottomNavIds'>
): T[] {
  if (!prefs.bottomNavEnabled) return [];
  const enabledSet = new Set(prefs.enabledBottomNavIds);
  return candidates.filter((item) => item.allowed && enabledSet.has(item.id));
}

const CUSTOMER_BOTTOM_NAV_PRIORITY: readonly BottomNavItemId[] = [
  'storefront',
  'haraj',
  'tracking',
  'real_estate',
  'transport',
  'portal',
];

export function splitCustomerBottomNavItems<T extends { id: BottomNavItemId }>(
  items: readonly T[],
  primaryLimit = 3
): { primaryItems: T[]; moreItems: T[] } {
  const priorityById = new Map(
    CUSTOMER_BOTTOM_NAV_PRIORITY.map((id, index) => [id, index])
  );
  const prioritized = [...items].sort(
    (left, right) =>
      (priorityById.get(left.id) ?? CUSTOMER_BOTTOM_NAV_PRIORITY.length) -
      (priorityById.get(right.id) ?? CUSTOMER_BOTTOM_NAV_PRIORITY.length)
  );
  const limit = Math.max(0, Math.floor(primaryLimit));
  return {
    primaryItems: prioritized.slice(0, limit),
    moreItems: prioritized.slice(limit),
  };
}
