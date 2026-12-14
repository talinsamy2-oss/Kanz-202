/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { YEMEN_GOVERNORATES } from './data/yemenLocations';
import { INITIAL_CATEGORIES } from './data/seedData';
import type {
  BarcodeCatalogItem,
  BusinessOffer,
  ChatMessage,
  CommissionConfig,
  CraftQuote,
  CraftQuoteStatus,
  CustomerTrustScore,
  CustomPaymentMethod,
  DirectTransportRequest,
  DriverWallet,
  FavoriteStore,
  HarajCategory,
  HarajCondition,
  HarajListing,
  HarajMessage,
  HarajReport,
  OrderStatus,
  PendingWhatsappOtp,
  PermissionKey,
  PlatformCategory,
  PlatformDocumentDispatch,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  RealEstateAd,
  RealEstateCategory,
  RealEstateListingType,
  RealtimeNotification,
  SecurityAuditLog,
  StoreMember,
  StoreVendor,
  TransportDriverBid,
  TransportPricingMode,
  TransportVehicleType,
  UserNotificationPreferences,
  UserRole,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from './types/platform';
import { canUserEnterApp, hasPermission } from './utils/permissions';
import { clearSavedLogin } from './utils/authPersistence';
import {
  preserveStableReference,
  shouldSyncForRevision,
} from './utils/syncHelper';
import {
  DEFAULT_VEHICLE_MULTIPLIERS,
  type HarajShippingDraft,
} from './utils/transportHarajEngine';
import {
  DEFAULT_SITE_CONTENT,
  mergeSiteContent,
} from './utils/siteContentEngine';
import {
  resolveAppShellMode,
  resolvePlatformCardStyle,
  resolvePlatformSurfaceTheme,
} from './utils/storefrontLayoutEngine';
import {
  buildDefaultDisplayPreferences,
  computeRootFontSizePx,
  sanitizeUserDisplayPreferences,
  type UserDisplayPreferences,
} from './utils/displayPreferences';
import {
  DEFAULT_AI_ASSISTANT_SETTINGS,
  type AiMatchedItem,
} from './utils/kanzAiHelpers';
import {
  buildNotificationDeepLinkUrl,
  createDefaultNotificationPreferences,
} from './utils/notificationEngine';
import {
  playNotificationChime,
  showMobileServiceWorkerNotification,
} from './utils/storeNotificationEngine';
import { type AppSection } from './components/TopNavbar';
import { AppWorkspaceShell } from './components/AppWorkspaceShell';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/PWAInstallButton';
import { GlobalAnnouncementBar, SiteFooter } from './components/SiteChromeBanners';
import { StoreNotificationPrefsModal } from './components/StoreNotificationPrefsModal';
import { PlatformEnhancementsModal } from './components/PlatformEnhancementsModal';
import { useAppSync } from './hooks/useAppSync';
import { EasyModeView } from './components/EasyModeView';

const StorefrontView = lazy(() =>
  import('./components/StorefrontView').then((m) => ({
    default: m.StorefrontView,
  }))
);
const DirectTransportView = lazy(() =>
  import('./components/DirectTransportView').then((m) => ({
    default: m.DirectTransportView,
  }))
);
const HarajMarketplaceView = lazy(() =>
  import('./components/HarajMarketplaceView').then((m) => ({
    default: m.HarajMarketplaceView,
  }))
);
const RealEstateView = lazy(() =>
  import('./components/RealEstateView').then((m) => ({
    default: m.RealEstateView,
  }))
);
const OrderTrackingView = lazy(() =>
  import('./components/OrderTrackingView').then((m) => ({
    default: m.OrderTrackingView,
  }))
);
const DriverPortalView = lazy(() =>
  import('./components/DriverPortalView').then((m) => ({
    default: m.DriverPortalView,
  }))
);
const MerchantPortalView = lazy(() =>
  import('./components/MerchantPortalView').then((m) => ({
    default: m.MerchantPortalView,
  }))
);
const CraftsmanPortalView = lazy(() =>
  import('./components/CraftsmanPortalView').then((m) => ({
    default: m.CraftsmanPortalView,
  }))
);
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({
    default: m.AdminDashboardView,
  }))
);
const WaslaBusinessView = lazy(() =>
  import('./components/business/WaslaBusinessView').then((m) => ({
    default: m.WaslaBusinessView,
  }))
);
const AuthOtpModal = lazy(() =>
  import('./components/AuthOtpModal').then((m) => ({
    default: m.AuthOtpModal,
  }))
);
const AuthGatewayView = lazy(() =>
  import('./components/AuthGatewayView').then((m) => ({
    default: m.AuthGatewayView,
  }))
);
const PendingApprovalView = lazy(() =>
  import('./components/PendingApprovalView').then((m) => ({
    default: m.PendingApprovalView,
  }))
);
const AiAssistantWidget = lazy(() =>
  import('./components/AiAssistantWidget').then((m) => ({
    default: m.AiAssistantWidget,
  }))
);
const KanzAICompanion = lazy(() =>
  import('./components/KanzAICompanion').then((m) => ({
    default: m.KanzAICompanion,
  }))
);

function syncSessionTokenStorage(token: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem('kanz_session_token', token);
      window.localStorage.setItem('wasla_session_token', token);
    } else {
      window.localStorage.removeItem('kanz_session_token');
      window.localStorage.removeItem('wasla_session_token');
    }
  } catch {
    // ignore storage limits
  }
}

const SectionLoadingFallback = () => (
  <div
    dir="rtl"
    className="max-w-[1320px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#4B5563]"
  >
    جاري تجهيز الواجهة...
  </div>
);

interface PlatformState {
  users: PlatformUser[];
  categories: PlatformCategory[];
  stores: StoreVendor[];
  products: ProductItem[];
  publishedOffers: BusinessOffer[];
  storeMemberships: StoreMember[];
  barcodeCatalog: BarcodeCatalogItem[];
  orders: PlatformOrder[];
  craftQuotes: CraftQuote[];
  favoriteStores: FavoriteStore[];
  transactions: WalletTransaction[];
  chatMessages: ChatMessage[];
  auditLogs: SecurityAuditLog[];
  platformDocuments?: PlatformDocumentDispatch[];
  directTransportRequests: DirectTransportRequest[];
  transportBids: TransportDriverBid[];
  harajListings: HarajListing[];
  harajMessages: HarajMessage[];
  harajReports: HarajReport[];
  realEstateAds: RealEstateAd[];
  driverWallet?: DriverWallet;
  driverWallets?: DriverWallet[];
  customerTrustScore?: CustomerTrustScore;
  customerTrustScores?: CustomerTrustScore[];
  notifications?: RealtimeNotification[];
  notificationPreferences?: UserNotificationPreferences;
  config: CommissionConfig;
  governorates: YemenGovernorate[];
}

const DEFAULT_PUBLIC_CONFIG: CommissionConfig = {
  merchantCommissionPercent: 8,
  craftsmanCommissionPercent: 10,
  driverDeliveryCommissionPercent: 15,
  directTransportCommissionPercent: 12,
  harajEscrowCommissionPercent: 3,
  realEstateListingFee: 3000,
  realEstateAdDurationDays: 30,
  transportVehicleMultipliers: DEFAULT_VEHICLE_MULTIPLIERS,
  interDistrictSurcharge: 300,
  interGovernorateSurcharge: 1800,
  requireWhatsappOtp: true,
  requireAdminApprovalForAll: true,
  escrowAutoHold: true,
  supportWhatsappNumber: '967770338281',
  platformJaibAccount: '770338281',
  platformOneCashAccount: '770338281',
  siteContent: DEFAULT_SITE_CONTENT,
  aiAssistantSettings: DEFAULT_AI_ASSISTANT_SETTINGS,
};

const EMPTY_PLATFORM_STATE: PlatformState = {
  users: [],
  categories: INITIAL_CATEGORIES,
  stores: [],
  products: [],
  publishedOffers: [],
  storeMemberships: [],
  barcodeCatalog: [],
  orders: [],
  craftQuotes: [],
  favoriteStores: [],
  transactions: [],
  chatMessages: [],
  auditLogs: [],
  platformDocuments: [],
  directTransportRequests: [],
  transportBids: [],
  harajListings: [],
  harajMessages: [],
  harajReports: [],
  realEstateAds: [],
  driverWallet: undefined,
  driverWallets: [],
  customerTrustScore: undefined,
  customerTrustScores: [],
  notifications: [],
  notificationPreferences: undefined,
  config: DEFAULT_PUBLIC_CONFIG,
  governorates: YEMEN_GOVERNORATES,
};

function defaultSectionForUser(user: PlatformUser | null): AppSection {
  if (!user) return 'storefront';
  if (hasPermission(user, 'admin_dashboard')) return 'admin';
  if (hasPermission(user, 'driver_portal')) return 'driver';
  if (hasPermission(user, 'craftsman_portal') || user.role === 'craftsman') {
    return 'craftsman';
  }
  if (hasPermission(user, 'merchant_portal')) return 'merchant';
  return 'storefront';
}

function canAccessSection(
  user: PlatformUser | null,
  section: AppSection,
  hasBusinessAccess = false
): boolean {
  if (section === 'storefront') return hasPermission(user, 'view_storefront');
  if (section === 'transport') return hasPermission(user, 'direct_transport');
  if (section === 'haraj') return hasPermission(user, 'haraj_market');
  if (section === 'real_estate') {
    return hasPermission(user, 'real_estate_market');
  }
  if (section === 'tracking') return hasPermission(user, 'track_orders');
  if (section === 'driver') return hasPermission(user, 'driver_portal');
  if (section === 'craftsman') {
    return (
      hasPermission(user, 'craftsman_portal') || user?.role === 'craftsman'
    );
  }
  if (section === 'merchant') return hasPermission(user, 'merchant_portal');
  if (section === 'business') return hasBusinessAccess;
  if (section === 'admin') return hasPermission(user, 'admin_dashboard');
  return true;
}

export default function App() {
  const initialUrlParams =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : null;
  const initialTrackCode = initialUrlParams?.get('track') || null;
  const initialStoreParam = initialUrlParams?.get('store') || null;
  const initialSectionParam = initialUrlParams?.get('section') as AppSection | null;
  const initialProductParam = initialUrlParams?.get('product') || null;

  const [state, setState] = useState<PlatformState>(EMPTY_PLATFORM_STATE);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<AppSection>(() =>
    initialTrackCode
      ? 'tracking'
      : initialSectionParam || 'storefront'
  );
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [deepLinkStoreId, setDeepLinkStoreId] = useState<string | null>(
    initialStoreParam
  );
  const [reorderPayload, setReorderPayload] = useState<{
    storeId: string;
    items: { productId: string; qty: number }[];
    token: number;
  } | null>(null);
  const [harajShippingDraft, setHarajShippingDraft] =
    useState<HarajShippingDraft | null>(null);
  const [realEstateTransportDraft, setRealEstateTransportDraft] =
    useState<RealEstateAd | null>(null);
  const [craftsmanServiceDraft, setCraftsmanServiceDraft] = useState<{
    title: string;
    description: string;
    governorate: string;
    district: string;
    address?: string;
    sourceLabel: string;
  } | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('kanz_lite_mode') === '1';
    } catch {
      return false;
    }
  });
  const [easyMode, setEasyMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = window.localStorage.getItem('kanz_easy_mode');
      if (stored !== null) return stored === '1';
      return true;
    } catch {
      return true;
    }
  });
  const [hasCustomDisplayPrefs, setHasCustomDisplayPrefs] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return Boolean(window.localStorage.getItem('kanz_display_prefs_v1'));
    } catch {
      return false;
    }
  });
  const [displayPrefs, setDisplayPrefs] = useState<UserDisplayPreferences>(() => {
    if (typeof window === 'undefined') {
      return buildDefaultDisplayPreferences(DEFAULT_SITE_CONTENT);
    }
    try {
      const raw = window.localStorage.getItem('kanz_display_prefs_v1');
      if (raw) {
        return sanitizeUserDisplayPreferences(
          JSON.parse(raw),
          DEFAULT_SITE_CONTENT
        );
      }
    } catch {
      // fallback cleanly
    }
    return buildDefaultDisplayPreferences(DEFAULT_SITE_CONTENT);
  });
  const [realtimeToast, setRealtimeToast] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<PlatformUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [storeNotificationsOpen, setStoreNotificationsOpen] = useState(false);
  const [enhancementsModalOpen, setEnhancementsModalOpen] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [gmpBannerDismissed, setGmpBannerDismissed] = useState(false);
  const sessionTokenRef = useRef<string | null>(null);
  const lastSyncRevisionRef = useRef<number | null>(null);
  const appliedDeepLinkRef = useRef(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('kanz-lite-mode', liteMode);
    try {
      window.localStorage.setItem('kanz_lite_mode', liteMode ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [liteMode]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('kanz-easy-mode', easyMode);
    try {
      window.localStorage.setItem('kanz_easy_mode', easyMode ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [easyMode]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const computedPx = computeRootFontSizePx(displayPrefs.zoomPercent, easyMode);
    document.documentElement.style.fontSize = `${computedPx}px`;
  }, [displayPrefs.zoomPercent, easyMode]);

  useEffect(() => {
    if (hasCustomDisplayPrefs) return;
    const nextDefaults = buildDefaultDisplayPreferences(state.config.siteContent);
    setDisplayPrefs(nextDefaults);
  }, [hasCustomDisplayPrefs, state.config.siteContent]);

  const handleChangeDisplayPrefs = useCallback(
    (next: UserDisplayPreferences) => {
      const sanitized = sanitizeUserDisplayPreferences(
        next,
        state.config.siteContent
      );
      setHasCustomDisplayPrefs(true);
      setDisplayPrefs(sanitized);
      try {
        window.localStorage.setItem(
          'kanz_display_prefs_v1',
          JSON.stringify(sanitized)
        );
      } catch {
        // ignore storage errors
      }
    },
    [state.config.siteContent]
  );

  const handleResetDisplayPrefs = useCallback(() => {
    const defaults = buildDefaultDisplayPreferences(state.config.siteContent);
    setHasCustomDisplayPrefs(false);
    setDisplayPrefs(defaults);
    try {
      window.localStorage.removeItem('kanz_display_prefs_v1');
    } catch {
      // ignore storage errors
    }
  }, [state.config.siteContent]);

  useEffect(() => {
    if (!realtimeToast) return;
    const timer = window.setTimeout(() => setRealtimeToast(''), 6000);
    return () => window.clearTimeout(timer);
  }, [realtimeToast]);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const content = state.config.siteContent;
    if (content?.siteName) {
      document.title = content.siteTagline
        ? `${content.siteName} | ${content.siteTagline}`
        : content.siteName;
    }
  }, [state.config.siteContent]);

  useEffect(() => {
    if (!currentUser || mapsApiKey) return;
    let active = true;
    fetch('/api/maps/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (active && data?.apiKey) {
          setMapsApiKey((prev) => prev || data.apiKey || '');
        }
      })
      .catch(() => {
        // Fallback silently if offline
      });
    return () => {
      active = false;
    };
  }, [currentUser, mapsApiKey]);

  const authHeaders = useCallback(
    (extra?: HeadersInit, tokenOverride?: string | null): Headers => {
      const headers = new Headers(extra || {});
      const token = tokenOverride ?? sessionTokenRef.current;
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      return headers;
    },
    []
  );

  const refreshPublicCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/public/catalog/page?limit=24&offset=0', {
        credentials: 'omit',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<PlatformState> & {
        revision?: number;
        config?: CommissionConfig;
      };
      if (typeof data.revision === 'number') {
        lastSyncRevisionRef.current = data.revision;
      }
      setState((prev) => ({
        ...prev,
        categories: preserveStableReference(prev.categories, data.categories || prev.categories),
        stores: preserveStableReference(prev.stores, data.stores || []),
        products: preserveStableReference(prev.products, data.products || []),
        publishedOffers: data.publishedOffers || [],
        harajListings: data.harajListings || [],
        realEstateAds: data.realEstateAds || [],
        governorates: preserveStableReference(prev.governorates, data.governorates || prev.governorates),
        config: preserveStableReference(prev.config, data.config || prev.config),
      }));
    } catch {
      // Public content remains usable from the local shell when offline.
    }
  }, []);

  const refreshState = useCallback(
    async (tokenOverride?: string | null) => {
      try {
        const res = await fetch('/api/state', {
          credentials: 'include',
          headers: authHeaders(undefined, tokenOverride),
        });
        if (res.status === 401) {
          sessionTokenRef.current = null;
          syncSessionTokenStorage(null);
          setCurrentUser(null);
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as PlatformState & { revision?: number };
          if (typeof data.revision === 'number') {
            lastSyncRevisionRef.current = data.revision;
          }
          setState((prev) => ({
            ...data,
            categories: preserveStableReference(
              prev.categories,
              data.categories || prev.categories
            ),
            stores: preserveStableReference(prev.stores, data.stores),
            products: preserveStableReference(prev.products, data.products),
            publishedOffers: data.publishedOffers || [],
            storeMemberships: data.storeMemberships || [],
            craftQuotes: data.craftQuotes || [],
            favoriteStores: data.favoriteStores || [],
            platformDocuments: data.platformDocuments || [],
            directTransportRequests: data.directTransportRequests || [],
            transportBids: data.transportBids || [],
            harajListings: data.harajListings || [],
            harajMessages: data.harajMessages || [],
            harajReports: data.harajReports || [],
            realEstateAds: data.realEstateAds || [],
            notifications: data.notifications || prev.notifications || [],
            notificationPreferences:
              data.notificationPreferences || prev.notificationPreferences,
            config: preserveStableReference(prev.config, data.config),
            governorates: preserveStableReference(
              prev.governorates,
              data.governorates
            ),
          }));
          setLastSyncedAt(
            new Date().toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          );
          if (initialTrackCode) {
            const matched = data.orders.find(
              (o) =>
                o.trackingCode.toLowerCase() === initialTrackCode.toLowerCase()
            );
            if (matched) setSelectedOrderId(matched.id);
          } else {
            setSelectedOrderId((prev) =>
              prev && data.orders.some((o) => o.id === prev)
                ? prev
                : data.orders[0]?.id || null
            );
          }
          setCurrentUser((prev) => {
            if (!prev) return prev;
            const fresh = data.users.find((u) => u.id === prev.id);
            if (!fresh) return prev;
            return preserveStableReference(prev, fresh);
          });
        }
      } catch (err) {
        console.error('Failed to load platform state:', err);
      } finally {
        setLoading(false);
      }
    },
    [authHeaders, initialTrackCode]
  );

  const refreshCurrentSession = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        headers: authHeaders(),
      });
      if (!res.ok) {
        if (res.status === 401) {
          sessionTokenRef.current = null;
          syncSessionTokenStorage(null);
          setCurrentUser(null);
        }
        return null;
      }
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: PlatformUser | null;
        config?: CommissionConfig;
      };
      if (data.config) {
        setState((prev) => ({ ...prev, config: data.config! }));
      }
      if (data.user) {
        setCurrentUser(data.user);
        if (data.user.accountStatus === 'active') {
          await refreshState();
        }
        return data.user;
      }
      setCurrentUser(null);
      await refreshPublicCatalog();
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
    return null;
  }, [authHeaders, refreshPublicCatalog, refreshState]);

  useAppSync({
    enabled: Boolean(currentUser),
    pollIntervalMs: 10000,
    lastRevisionRef: lastSyncRevisionRef,
    onRealtimeEvent: (evt) => {
      if (evt.type === 'notification:new') {
        const notif = evt.payload as RealtimeNotification | undefined;
        if (notif && notif.id) {
          setState((prev) => {
            const currentList = prev.notifications || [];
            if (currentList.some((n) => n.id === notif.id)) {
              return prev;
            }
            return {
              ...prev,
              notifications: [notif, ...currentList].slice(0, 120),
            };
          });
          setRealtimeToast(`${notif.title}: ${notif.body}`);
          const prefs = state.notificationPreferences;
          if (!prefs || prefs.soundEnabled !== false) {
            playNotificationChime();
          }
          if (prefs?.mobilePushEnabled !== false) {
            void showMobileServiceWorkerNotification({
              title: notif.title,
              body: notif.body,
              url: buildNotificationDeepLinkUrl(notif),
              tag: `kanz-${notif.id}`,
            });
          }
          return;
        }
      }
      if (
        evt.type === 'notification:prefs_updated' ||
        evt.type === 'notification:read_updated'
      ) {
        if (currentUser?.accountStatus === 'active') {
          void refreshState();
        }
        return;
      }

      const payload =
        evt.payload && typeof evt.payload === 'object'
          ? (evt.payload as { type?: string; title?: string; body?: string })
          : null;
      if (
        evt.type === 'transport:dispatched' ||
        (evt.type === 'notification:new' && payload?.type === 'transport:dispatched')
      ) {
        setRealtimeToast(
          payload?.body ||
            payload?.title ||
            'تم إسناد طلب توصيل تلقائي لأقرب سائق متاح في نفس المنطقة.'
        );
      } else if (evt.type === 'payment_method:updated') {
        setRealtimeToast('تم تحديث طرق الدفع المتاحة في منصة كنز اليمن.');
      } else if (evt.type === 'dispute:updated') {
        setRealtimeToast('تم تحديث حالة النزاع المالي عبر مركز إدارة النزاعات.');
      }
    },
    onSync: async (reason) => {
      if (reason !== 'sse' && lastSyncRevisionRef.current !== null) {
        try {
          const verRes = await fetch('/api/sync/version', {
            cache: 'no-store',
          });
          if (verRes.ok) {
            const verData = (await verRes.json()) as { revision?: number };
            if (
              typeof verData.revision === 'number' &&
              !shouldSyncForRevision(
                lastSyncRevisionRef.current,
                verData.revision
              )
            ) {
              return;
            }
          }
        } catch {
          // Proceed with regular sync attempt on transient version endpoint failure
        }
      }

      if (!currentUser) {
        return;
      }
      if (currentUser.accountStatus !== 'active') {
        await refreshCurrentSession();
        return;
      }
      await refreshState();
    },
  });

  useEffect(() => {
    const onDocDispatched = () => {
      if (currentUser?.accountStatus === 'active') {
        void refreshState();
      }
    };
    window.addEventListener('kanz:document-dispatched', onDocDispatched);
    window.addEventListener('wasla:document-dispatched', onDocDispatched);
    return () => {
      window.removeEventListener('kanz:document-dispatched', onDocDispatched);
      window.removeEventListener('wasla:document-dispatched', onDocDispatched);
    };
  }, [currentUser, refreshState]);

  useEffect(() => {
    refreshCurrentSession().then((user) => {
      if (user) {
        setActiveSection(
          initialTrackCode && canAccessSection(user, 'tracking')
            ? 'tracking'
            : defaultSectionForUser(user)
        );
      }
    });
  }, [initialTrackCode, refreshCurrentSession]);

  // Apply URL ?track=, ?store=, ?product=, or ?section= deep-link once orders/stores are available
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !currentUser ||
      appliedDeepLinkRef.current
    ) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const trackParam = params.get('track');
    const storeParam = params.get('store');
    const productParam = params.get('product') || initialProductParam;
    const sectionParam = params.get('section') as AppSection | null;

    if (trackParam) {
      const matchedOrder = state.orders.find(
        (o) =>
          o.trackingCode.toLowerCase() === trackParam.trim().toLowerCase() ||
          o.id === trackParam.trim()
      );
      if (matchedOrder && canAccessSection(currentUser, 'tracking')) {
        appliedDeepLinkRef.current = true;
        setSelectedOrderId(matchedOrder.id);
        setActiveSection('tracking');
      }
    } else if (storeParam && canAccessSection(currentUser, 'storefront')) {
      appliedDeepLinkRef.current = true;
      setDeepLinkStoreId(storeParam);
      setActiveSection('storefront');
    } else if (productParam && state.products.length > 0) {
      const matchedProd = state.products.find((p) => p.id === productParam);
      if (matchedProd) {
        appliedDeepLinkRef.current = true;
        setDeepLinkStoreId(matchedProd.storeId);
        setActiveSection('storefront');
      }
    } else if (
      sectionParam &&
      canAccessSection(currentUser, sectionParam)
    ) {
      appliedDeepLinkRef.current = true;
      setActiveSection(sectionParam);
    }
  }, [currentUser, initialProductParam, state.orders, state.products]);

  // Handle Service Worker mobile notification click navigation
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        section?: AppSection;
        storeId?: string;
        productId?: string;
        orderId?: string;
      } | null;
      if (!data || data.type !== 'KANZ_NOTIFICATION_CLICK') return;
      if (data.orderId) {
        setSelectedOrderId(data.orderId);
        setActiveSection('tracking');
        return;
      }
      if (data.storeId) {
        setDeepLinkStoreId(data.storeId);
        setActiveSection('storefront');
        return;
      }
      if (data.productId) {
        const matchedProd = state.products.find((p) => p.id === data.productId);
        if (matchedProd) {
          setDeepLinkStoreId(matchedProd.storeId);
        }
        setActiveSection('storefront');
        return;
      }
      if (data.section) {
        setActiveSection(data.section);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [state.products]);

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = authHeaders(options.headers);
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, {
        ...options,
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        let message = 'تعذر تنفيذ العملية.';
        try {
          const errData = (await res.json()) as { error?: string };
          if (errData?.error) message = errData.error;
        } catch {
          // keep fallback message
        }
        throw new Error(message);
      }
      return res;
    },
    [authHeaders]
  );

  const handlePlaceOrder = async (payload: {
    customerName: string;
    customerPhone: string;
    storeId: string;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    dropoffLat?: number;
    dropoffLng?: number;
    items: {
      productId: string;
      title: string;
      qty: number;
      unitPrice: number;
      offerId?: string;
    }[];
    paymentMethod: WalletProvider;
    paymentReference?: string;
    payFromWallet: boolean;
    highValueConfirmed?: boolean;
    promoCode?: string;
    scheduledDate?: string;
    scheduledSlot?: string;
  }) => {
    const res = await apiFetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { order: PlatformOrder };
    setState((prev) => ({
      ...prev,
      orders: [data.order, ...prev.orders],
    }));
    setSelectedOrderId(data.order.id);
    setActiveSection('tracking');
    await refreshState();
    return data.order;
  };

  const handleAcceptOrder = async (orderId: string, _driver: PlatformUser) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'driver_assigned',
      }),
    });
    await refreshState();
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    extra?: { deliveryPin?: string; pickupPin?: string }
  ) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        deliveryPin: extra?.deliveryPin,
        pickupPin: extra?.pickupPin,
      }),
    });
    await refreshState();
  };

  const handleUpdateOrderLocation = async (
    orderId: string,
    payload: {
      lat: number;
      lng: number;
      heading?: number;
      accuracy?: number;
      source?: 'gps' | 'manual';
    }
  ) => {
    await apiFetch(`/api/orders/${orderId}/location`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleConfirmAdminOtp = async (phone: string) => {
    await apiFetch(`/api/admin/otp/${encodeURIComponent(phone)}/confirm`, {
      method: 'POST',
    });
  };

  const handleFetchOtpQueue = useCallback(async (): Promise<
    PendingWhatsappOtp[]
  > => {
    const res = await apiFetch('/api/admin/otp-queue');
    const data = (await res.json()) as { queue?: PendingWhatsappOtp[] };
    return data.queue || [];
  }, [apiFetch]);

  const handleConfirmReceipt = async (orderId: string, rating: number) => {
    await apiFetch(`/api/orders/${orderId}/confirm-receipt`, {
      method: 'POST',
      body: JSON.stringify({ rating }),
    });
    await refreshState();
  };

  const handleVerifyOrderPayment = async (
    orderId: string,
    approved: boolean
  ) => {
    await apiFetch(`/api/orders/${orderId}/verify-payment`, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    });
    await refreshState();
  };

  const handleDisputeOrder = async (orderId: string, reason: string) => {
    await apiFetch(`/api/orders/${orderId}/dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    await refreshState();
  };

  const handleResolveOrderDispute = async (
    orderId: string,
    resolution: 'refund_customer' | 'release_to_parties',
    note?: string
  ) => {
    await apiFetch(`/api/orders/${orderId}/resolve-dispute`, {
      method: 'POST',
      body: JSON.stringify({ resolution, note }),
    });
    await refreshState();
  };

  const handleCancelOrder = async (orderId: string) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'cancelled' }),
    });
    await refreshState();
  };

  const handleSettleTransfer = async (
    orderId: string,
    walletProvider: WalletProvider,
    referenceCode: string,
    _actorName: string
  ) => {
    await apiFetch(`/api/orders/${orderId}/settle-transfer`, {
      method: 'POST',
      body: JSON.stringify({ walletProvider, referenceCode }),
    });
    await refreshState();
  };

  const handleDistributeSettlement = async (orderId: string) => {
    await apiFetch(`/api/orders/${orderId}/distribute-settlement`, {
      method: 'POST',
    });
    await refreshState();
  };

  const handleConfirmPickup = async (
    orderId: string,
    pickupPin: string,
    coords?: { lat?: number; lng?: number }
  ) => {
    await apiFetch(`/api/orders/${orderId}/confirm-pickup`, {
      method: 'POST',
      body: JSON.stringify({
        pickupPin,
        lat: coords?.lat,
        lng: coords?.lng,
      }),
    });
    await refreshState();
  };

  const handleRequestDoorstepQr = async (
    orderId: string,
    provider: WalletProvider
  ) => {
    const res = await apiFetch(`/api/orders/${orderId}/doorstep-qr-pay`, {
      method: 'POST',
      body: JSON.stringify({ provider }),
    });
    const data = (await res.json()) as {
      qrPayload: {
        providerNameAr: string;
        amountYer: number;
        merchantAccount: string;
        paymentReference: string;
        qrText: string;
        expiresAt: string;
      };
    };
    return data.qrPayload;
  };

  const handleConfirmDoorstepWebhook = async (
    orderId: string,
    provider: WalletProvider,
    reference: string
  ) => {
    await apiFetch(`/api/payments/webhooks/${provider}`, {
      method: 'POST',
      body: JSON.stringify({
        orderId,
        reference,
        status: 'PAID',
      }),
    });
    await refreshState();
  };

  const handleRejectCodOrder = async (orderId: string) => {
    await apiFetch(`/api/orders/${orderId}/reject-cod`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    await refreshState();
  };

  const handleOpenBoxDispute = async (orderId: string, reason: string) => {
    await apiFetch(`/api/orders/${orderId}/open-box-dispute`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    await refreshState();
  };

  const handleVerifyDriverRemittance = async (
    driverId: string,
    remittedAmount?: number
  ) => {
    await apiFetch(`/api/admin/driver-wallets/${driverId}/verify-remittance`, {
      method: 'POST',
      body: JSON.stringify({ remittedAmount }),
    });
    await refreshState();
  };

  const handleToggleOnline = async (driverId: string, isOnline: boolean) => {
    await apiFetch(`/api/users/${driverId}/online`, {
      method: 'PATCH',
      body: JSON.stringify({ isOnline }),
    });
    await refreshState();
  };

  const handleUpdateProfile = async (
    userId: string,
    payload: Partial<PlatformUser>
  ) => {
    const res = await apiFetch(`/api/users/${userId}/profile`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { user?: PlatformUser };
    if (data.user) {
      const updatedUser = data.user;
      setCurrentUser((prev) =>
        prev && prev.id === updatedUser.id ? updatedUser : prev
      );
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === updatedUser.id ? updatedUser : u)),
      }));
    }
    await refreshState();
  };

  const handleTopupWallet = async (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    referenceCode: string
  ) => {
    await apiFetch('/api/wallets/topup', {
      method: 'POST',
      body: JSON.stringify({ userId, amount, walletProvider, referenceCode }),
    });
    await refreshState();
  };

  const handleWithdrawPayout = async (
    userId: string,
    amount: number,
    walletProvider: WalletProvider,
    walletNumber: string
  ) => {
    await apiFetch('/api/wallets/payout', {
      method: 'POST',
      body: JSON.stringify({ userId, amount, walletProvider, walletNumber }),
    });
    await refreshState();
  };

  const handleSendMessage = async (orderId: string, text: string) => {
    await apiFetch('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        orderId,
        text,
      }),
    });
    await refreshState();
  };

  const handleAddProduct = async (payload: {
    storeId: string;
    barcode?: string;
    title: string;
    description: string;
    price: number;
    unitLabel: string;
    category?: string;
    subCategory?: string;
    categoryId?: string;
    subCategoryId?: string;
    image?: string;
    videoUrl?: string;
    isService: boolean;
    estimatedDurationMinutes?: number;
    warrantyIncluded?: boolean;
  }) => {
    await apiFetch('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAcknowledgeDocument = async (docId: string) => {
    await apiFetch(`/api/documents/${encodeURIComponent(docId)}/acknowledge`, {
      method: 'PATCH',
    });
    await refreshState();
  };

  const handleUpdateProduct = async (
    productId: string,
    payload: Partial<ProductItem>
  ) => {
    await apiFetch(`/api/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleDeleteProduct = async (productId: string) => {
    await apiFetch(`/api/products/${productId}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleUpdateStore = async (
    storeId: string,
    payload: Partial<StoreVendor>
  ) => {
    await apiFetch(`/api/stores/${storeId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleCreateStore = async (
    payload: Partial<StoreVendor>
  ): Promise<StoreVendor | undefined> => {
    const res = await apiFetch('/api/stores', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { store?: StoreVendor };
    await refreshState();
    return data.store;
  };

  const handleCreateCategory = async (payload: {
    name: string;
    parentId: string | null;
    description?: string;
    imageUrl?: string;
    vendorType?: 'all' | 'store' | 'craftsman';
    sortOrder?: number;
    active?: boolean;
  }): Promise<PlatformCategory | undefined> => {
    const res = await apiFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { category?: PlatformCategory };
    await refreshState();
    return data.category;
  };

  const handleToggleFavoriteStore = async (storeId: string) => {
    const alreadyFavorite = state.favoriteStores.some(
      (f) => f.storeId === storeId && f.userId === currentUser?.id
    );
    await apiFetch(`/api/favorites/${encodeURIComponent(storeId)}`, {
      method: alreadyFavorite ? 'DELETE' : 'POST',
    });
    await refreshState();
  };

  const handleSaveNotificationPreferences = async (
    prefsPatch: Partial<UserNotificationPreferences>
  ) => {
    const res = await apiFetch('/api/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefsPatch),
    });
    const data = (await res.json()) as {
      preferences?: UserNotificationPreferences;
    };
    if (data.preferences) {
      setState((prev) => ({
        ...prev,
        notificationPreferences: data.preferences,
      }));
    }
  };

  const handleToggleFollowNotificationTarget = async (
    targetType: 'store' | 'product',
    targetId: string,
    action: 'follow' | 'unfollow' | 'toggle' = 'toggle'
  ) => {
    const res = await apiFetch('/api/notifications/follow', {
      method: 'POST',
      body: JSON.stringify({ targetType, targetId, action }),
    });
    const data = (await res.json()) as {
      preferences?: UserNotificationPreferences;
    };
    if (data.preferences) {
      setState((prev) => ({
        ...prev,
        notificationPreferences: data.preferences,
      }));
    }
  };

  const handleToggleFollowStore = async (storeId: string) => {
    await handleToggleFollowNotificationTarget('store', storeId, 'toggle');
  };

  const handleToggleFollowProduct = async (productId: string) => {
    await handleToggleFollowNotificationTarget('product', productId, 'toggle');
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    await apiFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ notificationId }),
    });
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      ),
    }));
  };

  const handleMarkAllNotificationsRead = async () => {
    await apiFetch('/api/notifications/read-all', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => ({ ...n, read: true })),
    }));
  };

  const handleDeleteNotification = async (notificationId: string) => {
    await apiFetch(`/api/notifications/${encodeURIComponent(notificationId)}`, {
      method: 'DELETE',
    });
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).filter(
        (n) => n.id !== notificationId
      ),
    }));
  };

  const handleSendTestNotification = async () => {
    const res = await apiFetch('/api/notifications/test', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as { notification?: RealtimeNotification };
    if (data.notification) {
      setState((prev) => {
        const curr = prev.notifications || [];
        if (curr.some((n) => n.id === data.notification!.id)) return prev;
        return {
          ...prev,
          notifications: [data.notification!, ...curr].slice(0, 120),
        };
      });
    }
  };

  const handleNavigateNotification = (notif: RealtimeNotification) => {
    if (notif.orderId && canAccessSection(currentUser, 'tracking')) {
      setSelectedOrderId(notif.orderId);
      setActiveSection('tracking');
      return;
    }
    if (notif.storeId && notif.section === 'storefront') {
      setDeepLinkStoreId(notif.storeId);
      setActiveSection('storefront');
      return;
    }
    if (notif.productId) {
      const prod = state.products.find((p) => p.id === notif.productId);
      if (prod) {
        setDeepLinkStoreId(prod.storeId);
        setActiveSection('storefront');
        return;
      }
    }
    const targetSection: AppSection = notif.section || 'storefront';
    if (canAccessSection(currentUser, targetSection, hasBusinessAccess)) {
      setActiveSection(targetSection);
    }
  };

  const handleRequestCraftQuote = async (payload: {
    storeId: string;
    problemTitle: string;
    problemDescription: string;
    governorate: string;
    district: string;
    address: string;
    urgency: 'normal' | 'urgent' | 'emergency';
    preferredDate?: string;
    preferredSlot?: string;
  }): Promise<CraftQuote> => {
    const res = await apiFetch('/api/craft-quotes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { quote: CraftQuote };
    await refreshState();
    return data.quote;
  };

  const handleUpdateCraftQuote = async (
    quoteId: string,
    payload: {
      status?: CraftQuoteStatus;
      quotedAmount?: number;
      estimatedDurationMinutes?: number;
      warrantyDays?: number;
      craftsmanNotes?: string;
    }
  ) => {
    await apiFetch(`/api/craft-quotes/${encodeURIComponent(quoteId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAcceptCraftQuote = async (
    quoteId: string,
    payload: {
      paymentMethod: WalletProvider;
      paymentReference?: string;
      payFromWallet: boolean;
    }
  ) => {
    const res = await apiFetch(
      `/api/craft-quotes/${encodeURIComponent(quoteId)}/accept`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { order?: PlatformOrder };
    if (data.order) {
      setSelectedOrderId(data.order.id);
      setActiveSection('tracking');
    }
    await refreshState();
  };

  const handleReorder = (order: PlatformOrder) => {
    setReorderPayload({
      storeId: order.storeId,
      items: order.items.map((item) => ({
        productId: item.productId,
        qty: item.qty,
      })),
      token: Date.now(),
    });
    setActiveSection('storefront');
  };

  const handleUpdateCategory = async (
    categoryId: string,
    payload: Partial<PlatformCategory>
  ) => {
    await apiFetch(`/api/categories/${categoryId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleDeleteCategory = async (categoryId: string) => {
    await apiFetch(`/api/categories/${categoryId}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleSaveConfig = async (next: Partial<CommissionConfig>) => {
    await apiFetch('/api/config', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
    await refreshState();
  };

  const handleUpdateGovernorate = async (
    id: string,
    payload: {
      name?: string;
      code?: string;
      baseDeliveryFee?: number;
      active?: boolean;
      districts?: string[];
    }
  ) => {
    await apiFetch(`/api/governorates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAddGovernorate = async (payload: {
    name: string;
    code: string;
    baseDeliveryFee: number;
    active: boolean;
    districts: string[];
  }) => {
    await apiFetch('/api/governorates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleUpdateUserStatus = async (
    id: string,
    accountStatus: PlatformUser['accountStatus']
  ) => {
    await apiFetch(`/api/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus }),
    });
    await refreshState();
  };

  const handleEditUserFull = async (
    id: string,
    payload: Partial<PlatformUser>
  ) => {
    await apiFetch(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleAddStaff = async (payload: {
    name: string;
    phone: string;
    staffTitle: string;
    governorate: string;
    district: string;
    permissions?: PermissionKey[];
  }) => {
    await apiFetch('/api/staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleVerifyTransaction = async (txId: string) => {
    await apiFetch(`/api/transactions/${txId}/verify`, {
      method: 'PATCH',
    });
    await refreshState();
  };

  const handleRejectTransaction = async (txId: string) => {
    await apiFetch(`/api/transactions/${txId}/reject`, {
      method: 'PATCH',
    });
    await refreshState();
  };

  const handleSaveRoleEntryPermissions = async (payload: {
    roleEntryPermissions: Partial<Record<UserRole, PermissionKey[]>>;
    requireAdminApprovalForAll: boolean;
    applyToExisting: boolean;
  }) => {
    await apiFetch('/api/config/role-permissions', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  // --- Direct Driver Transport & Shipping Handlers ---
  const handleCreateDirectTransport = async (payload: {
    recipientName: string;
    recipientPhone: string;
    pickupGovernorate: string;
    pickupDistrict: string;
    pickupAddress: string;
    pickupLat?: number;
    pickupLng?: number;
    dropoffGovernorate: string;
    dropoffDistrict: string;
    dropoffAddress: string;
    dropoffLat?: number;
    dropoffLng?: number;
    vehicleType: TransportVehicleType;
    transportType?: 'cargo' | 'passenger';
    passengerCount?: number;
    cargoTitle: string;
    cargoDescription: string;
    estimatedWeightKg?: number;
    fragile?: boolean;
    pricingMode: TransportPricingMode;
    customerBudget: number;
    paymentMethod: WalletProvider;
    paymentReference?: string;
    payFromWallet?: boolean;
    linkedHarajId?: string;
  }): Promise<DirectTransportRequest> => {
    const res = await apiFetch('/api/transport/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { request: DirectTransportRequest };
    setHarajShippingDraft(null);
    await refreshState();
    return data.request;
  };

  const handleAcceptDirectTransportInstant = async (requestId: string) => {
    await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/accept-instant`,
      { method: 'POST' }
    );
    await refreshState();
  };

  const handleSubmitTransportBid = async (
    requestId: string,
    payload: {
      bidAmount: number;
      etaMinutes: number;
      note?: string;
      vehicleLabel?: string;
    }
  ) => {
    await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/bids`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleAcceptTransportBid = async (requestId: string, bidId: string) => {
    const res = await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/bids/${encodeURIComponent(bidId)}/accept`,
      { method: 'POST' }
    );
    const data = (await res.json()) as { order?: PlatformOrder };
    await refreshState();
    if (data.order) {
      setSelectedOrderId(data.order.id);
    }
  };

  const handleCancelDirectTransport = async (requestId: string) => {
    await apiFetch(
      `/api/transport/requests/${encodeURIComponent(requestId)}/cancel`,
      { method: 'PATCH' }
    );
    await refreshState();
  };

  // --- Haraj Marketplace Handlers ---
  const handleCreateHarajListing = async (payload: {
    title: string;
    description: string;
    category: HarajCategory;
    condition: HarajCondition;
    price: number;
    negotiable: boolean;
    governorate: string;
    district: string;
    address?: string;
    images: string[];
    suggestedVehicle: TransportVehicleType;
  }): Promise<HarajListing> => {
    const res = await apiFetch('/api/haraj/listings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { listing: HarajListing };
    await refreshState();
    return data.listing;
  };

  const handleUpdateHarajListing = async (
    listingId: string,
    payload: Partial<HarajListing>
  ): Promise<HarajListing> => {
    const res = await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { listing: HarajListing };
    await refreshState();
    return data.listing;
  };

  const handleDeleteHarajListing = async (listingId: string) => {
    await apiFetch(`/api/haraj/listings/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleSendHarajMessage = async (
    listingId: string,
    payload: { text: string; offerAmount?: number }
  ): Promise<HarajMessage> => {
    const res = await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as { message: HarajMessage };
    await refreshState();
    return data.message;
  };

  const handleReportHarajListing = async (
    listingId: string,
    payload: { reason: string; details?: string }
  ) => {
    await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}/reports`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleCreateHarajEscrowOrder = async (
    listingId: string,
    payload: {
      dropoffGovernorate: string;
      dropoffDistrict: string;
      dropoffAddress: string;
      customerPhone?: string;
      paymentMethod: WalletProvider;
      paymentReference?: string;
      payFromWallet?: boolean;
    }
  ): Promise<{ listing: HarajListing; order: PlatformOrder }> => {
    const res = await apiFetch(
      `/api/haraj/listings/${encodeURIComponent(listingId)}/escrow-order`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const data = (await res.json()) as {
      listing: HarajListing;
      order: PlatformOrder;
    };
    await refreshState();
    return data;
  };

  const handleModerateHarajReport = async (
    reportId: string,
    payload: {
      action: 'dismiss' | 'suspend_listing' | 'restore_listing';
      moderationNote?: string;
    }
  ) => {
    await apiFetch(
      `/api/admin/haraj/reports/${encodeURIComponent(reportId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    await refreshState();
  };

  const handleToggleHarajListingStatus = async (
    listingId: string,
    status: HarajListing['status'],
    moderationNote?: string
  ) => {
    await apiFetch(`/api/haraj/listings/${encodeURIComponent(listingId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, moderationNote }),
    });
    await refreshState();
  };

  const handleCreateRealEstateAd = async (payload: {
    title: string;
    description: string;
    category: RealEstateCategory;
    listingType: RealEstateListingType;
    price: number;
    periodLabel?: string;
    areaSquareMeters?: number;
    areaLocalMeasure?: string;
    roomsCount?: number;
    bathroomsCount?: number;
    floorsCount?: number;
    furnishingStatus?: 'furnished' | 'unfurnished' | 'semi_furnished';
    amenities: string[];
    governorate: string;
    district: string;
    address: string;
    lat?: number;
    lng?: number;
    contactPhone?: string;
    images: string[];
    videoUrl?: string;
    feeWalletProvider: WalletProvider;
    feePaymentReference: string;
    paymentReceiptPhoto?: string;
  }) => {
    await apiFetch('/api/real-estate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleRenewRealEstateAd = async (
    adId: string,
    payload: {
      feeWalletProvider: WalletProvider;
      feePaymentReference: string;
      paymentReceiptPhoto?: string;
    }
  ) => {
    await apiFetch(`/api/real-estate/${encodeURIComponent(adId)}/renew`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshState();
  };

  const handleTerminateRealEstateAd = async (adId: string) => {
    await apiFetch(`/api/real-estate/${encodeURIComponent(adId)}/terminate`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
    await refreshState();
  };

  const handleDeleteRealEstateAd = async (adId: string) => {
    await apiFetch(`/api/real-estate/${encodeURIComponent(adId)}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleApproveRealEstateAd = async (adId: string) => {
    await apiFetch(
      `/api/admin/real-estate/${encodeURIComponent(adId)}/approve`,
      {
        method: 'PATCH',
        body: JSON.stringify({}),
      }
    );
    await refreshState();
  };

  const handleRejectRealEstateAd = async (adId: string, reason: string) => {
    await apiFetch(
      `/api/admin/real-estate/${encodeURIComponent(adId)}/reject`,
      {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
      }
    );
    await refreshState();
  };

  const handleToggleVerifyRealEstateAd = async (
    adId: string,
    verified: boolean
  ) => {
    await apiFetch(
      `/api/admin/real-estate/${encodeURIComponent(adId)}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ verified }),
      }
    );
    await refreshState();
  };

  const handleCreatePaymentMethod = async (
    method: Partial<CustomPaymentMethod>
  ) => {
    await apiFetch('/api/admin/payment-methods', {
      method: 'POST',
      body: JSON.stringify(method),
    });
    await refreshState();
  };

  const handleUpdatePaymentMethod = async (
    id: string,
    patch: Partial<CustomPaymentMethod>
  ) => {
    await apiFetch(`/api/admin/payment-methods/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await refreshState();
  };

  const handleDeletePaymentMethod = async (id: string) => {
    await apiFetch(`/api/admin/payment-methods/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await refreshState();
  };

  const handleLogout = async (forgetSavedCredentials?: boolean) => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
      });
    } catch {
      // Clear local session regardless
    }
    if (forgetSavedCredentials) {
      clearSavedLogin();
    }
    sessionTokenRef.current = null;
    syncSessionTokenStorage(null);
    setCurrentUser(null);
    setAuthModalOpen(false);
    setAiDrawerOpen(false);
    setHarajShippingDraft(null);
    setRealEstateTransportDraft(null);
    setCraftsmanServiceDraft(null);
    setState((prev) => ({
      ...prev,
      users: [],
      storeMemberships: [],
      orders: [],
      craftQuotes: [],
      favoriteStores: [],
      transactions: [],
      chatMessages: [],
      auditLogs: [],
      platformDocuments: [],
      directTransportRequests: [],
      transportBids: [],
      harajMessages: [],
      harajReports: [],
      driverWallet: undefined,
      driverWallets: [],
      customerTrustScore: undefined,
      customerTrustScores: [],
      notifications: [],
      notificationPreferences: undefined,
    }));
  };

  const gmpQuotaBanner =
    gmpQuotaExceeded && !gmpBannerDismissed ? (
      <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3">
        <span>
          Google Maps Platform quota reached. If you are the app owner, visit{' '}
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-semibold text-amber-950 hover:text-amber-800"
          >
            maps developer site
          </a>{' '}
          for instructions to update your account.
        </span>
        <button
          type="button"
          onClick={() => setGmpBannerDismissed(true)}
          aria-label="إغلاق التنبيه"
          className="text-amber-900 hover:text-amber-700 font-bold px-2 py-0.5 rounded cursor-pointer"
        >
          ×
        </button>
      </div>
    ) : null;

  if (!currentUser) {
    return (
      <>
        {gmpQuotaBanner}
        <Suspense
          fallback={
            <div
              dir="rtl"
              className="min-h-screen bg-[#0F1419] text-gray-300 flex items-center justify-center text-sm"
            >
              جاري تجهيز بوابة الدخول...
            </div>
          }
        >
          <AuthGatewayView
            governorates={state.governorates}
            config={state.config}
            onLoginSuccess={(user, updatedConfig, token) => {
              if (token) {
                sessionTokenRef.current = token;
                syncSessionTokenStorage(token);
              }
              setCurrentUser(user);
              if (updatedConfig) {
                setState((prev) => ({ ...prev, config: updatedConfig }));
              }
              if (user.accountStatus === 'active') {
                refreshState(token || null);
              }
              setActiveSection(
                initialTrackCode && canAccessSection(user, 'tracking')
                  ? 'tracking'
                  : defaultSectionForUser(user)
              );
            }}
            onRegisterSuccess={(user, token) => {
              if (token) {
                sessionTokenRef.current = token;
                syncSessionTokenStorage(token);
              }
              setCurrentUser(user);
              if (user.accountStatus === 'active') {
                refreshState(token || null);
              }
              setActiveSection(defaultSectionForUser(user));
            }}
          />
        </Suspense>
        <OfflineIndicator />
      </>
    );
  }

  const entryCheck = canUserEnterApp(currentUser);
  if (!entryCheck.allowed) {
    return (
      <>
        {gmpQuotaBanner}
        <Suspense fallback={<SectionLoadingFallback />}>
          <PendingApprovalView
            user={currentUser}
            supportWhatsappNumber={state.config.supportWhatsappNumber}
            apkDownloadUrl={state.config.apkDownloadUrl}
            siteContent={state.config.siteContent}
            onRefreshStatus={async () => {
              await refreshCurrentSession();
            }}
            onLogout={() => {
              handleLogout(false);
            }}
          />
        </Suspense>
        <OfflineIndicator />
      </>
    );
  }

  const hasBusinessAccess = Boolean(
    currentUser &&
      ((hasPermission(currentUser, 'merchant_portal') &&
        currentUser.role !== 'craftsman') ||
        (state.storeMemberships && state.storeMemberships.length > 0) ||
        hasPermission(currentUser, 'admin_dashboard'))
  );

  const sectionPermitted = canAccessSection(
    currentUser,
    activeSection,
    hasBusinessAccess
  );

  const mergedSiteContent = mergeSiteContent(state.config.siteContent);
  const activeShellMode = resolveAppShellMode(mergedSiteContent.appShellMode);
  const activeSurfaceTheme = resolvePlatformSurfaceTheme(
    mergedSiteContent.platformSurfaceTheme
  );
  const activeCardStyle = resolvePlatformCardStyle(
    mergedSiteContent.platformCardStyle
  );

  return (
    <div
      dir="rtl"
      data-app-shell={activeShellMode.id}
      data-platform-theme={activeSurfaceTheme.id}
      data-card-style={activeCardStyle.id}
      data-display-fit={displayPrefs.displayFit}
      data-bottom-nav={displayPrefs.bottomNavEnabled ? 'on' : 'off'}
      className="min-h-screen kanz-theme-root transition-colors duration-200"
    >
      {gmpQuotaBanner}
      {easyMode ? (
        <EasyModeView
          stores={state.stores}
          products={state.products}
          orders={state.orders}
          craftQuotes={state.craftQuotes}
          harajListings={state.harajListings}
          governorates={state.governorates}
          config={state.config}
          currentUser={currentUser}
          customerTrustScore={state.customerTrustScore}
          onExitEasyMode={() => setEasyMode(false)}
          onNavigateFullSection={(sec) => {
            setEasyMode(false);
            setActiveSection(sec);
          }}
          onPlaceOrder={handlePlaceOrder}
          onConfirmReceipt={handleConfirmReceipt}
          onRequestCraftQuote={handleRequestCraftQuote}
          onCreateDirectTransport={handleCreateDirectTransport}
        />
      ) : (
        <AppWorkspaceShell
          shellMode={activeShellMode.id}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          currentUser={currentUser}
          hasBusinessAccess={hasBusinessAccess}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenAiAssistant={() => setAiDrawerOpen(true)}
          onOpenStoreNotifications={() => setStoreNotificationsOpen(true)}
          unreadNotificationsCount={
            (state.notifications || []).filter((n) => !n.read).length
          }
          liteMode={liteMode}
          onToggleLiteMode={() => setLiteMode((v) => !v)}
          easyMode={easyMode}
          onToggleEasyMode={() => setEasyMode((v) => !v)}
          apkDownloadUrl={state.config.apkDownloadUrl}
          siteContent={mergedSiteContent}
          displayPrefs={displayPrefs}
          onChangeDisplayPrefs={handleChangeDisplayPrefs}
          onResetDisplayPrefs={handleResetDisplayPrefs}
          announcementBar={
            <GlobalAnnouncementBar
              config={state.config}
              onNavigateSection={setActiveSection}
            />
          }
        >
      <main
        className={
          displayPrefs.bottomNavEnabled
            ? displayPrefs.bottomNavDesktopVisible &&
              activeShellMode.id !== 'floating_dock'
              ? 'pb-28 md:pb-24'
              : 'pb-28 md:pb-12'
            : 'pb-10'
        }
      >
        {realtimeToast && (
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-3">
            <div className="bg-[#E6F4EF] border border-[#0E7C5B]/30 text-[#0B6449] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between gap-3">
              <span>{realtimeToast}</span>
              <button
                type="button"
                onClick={() => setRealtimeToast('')}
                className="text-xs font-bold underline cursor-pointer shrink-0"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
        {loading && state.stores.length === 0 ? (
          <div className="max-w-[1320px] mx-auto px-6 py-16 text-center text-sm text-[#4B5563]">
            جاري تحميل بيانات منصة كنز اليمن...
          </div>
        ) : !sectionPermitted ? (
          <div className="max-w-xl mx-auto px-6 py-16 text-center">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 space-y-4">
              <h1 className="text-xl font-bold text-[#121619]">
                الوصول مقيد وفق نظام الصلاحيات (RBAC)
              </h1>
              <p className="text-sm text-[#4B5563]">
                الحساب الحالي ({currentUser?.name}) لا يمتلك صلاحية الدخول إلى
                هذا القسم. يمكنك الانتقال إلى بوابتك المخصصة أو تبديل الحساب.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveSection(defaultSectionForUser(currentUser))
                  }
                  className="px-5 py-2.5 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
                >
                  الانتقال إلى بوابتك المصرح بها
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-5 py-2.5 text-xs font-semibold border border-[#D1CEC5] bg-white rounded-lg cursor-pointer"
                >
                  تبديل الحساب / تعديل البيانات
                </button>
              </div>
            </div>
          </div>
        ) : (
          <Suspense fallback={<SectionLoadingFallback />}>
            {activeSection === 'storefront' && (
              <StorefrontView
                categories={state.categories}
                stores={state.stores}
                products={state.products}
                publishedOffers={state.publishedOffers}
                orders={state.orders}
                transactions={state.transactions}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                customerTrustScore={state.customerTrustScore}
                initialStoreId={deepLinkStoreId}
                favoriteStoreIds={state.favoriteStores
                  .filter((f) => f.userId === currentUser.id)
                  .map((f) => f.storeId)}
                followedStoreIds={(
                  state.notificationPreferences?.followedStores || []
                ).map((f) => f.targetId)}
                followedProductIds={(
                  state.notificationPreferences?.followedProducts || []
                ).map((f) => f.targetId)}
                craftQuotes={state.craftQuotes}
                reorderPayload={reorderPayload}
                onPlaceOrder={handlePlaceOrder}
                onToggleFavoriteStore={handleToggleFavoriteStore}
                onToggleFollowStore={handleToggleFollowStore}
                onToggleFollowProduct={handleToggleFollowProduct}
                onRequestCraftQuote={handleRequestCraftQuote}
                onAcceptCraftQuote={handleAcceptCraftQuote}
                craftsmanServiceDraft={craftsmanServiceDraft}
                onClearCraftsmanServiceDraft={() =>
                  setCraftsmanServiceDraft(null)
                }
                onInspectOrder={(orderId) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onOpenAuth={() => setAuthModalOpen(true)}
                onNavigateSection={setActiveSection}
              />
            )}

            {activeSection === 'transport' && (
              <DirectTransportView
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                requests={state.directTransportRequests}
                bids={state.transportBids}
                harajShippingDraft={harajShippingDraft}
                onClearHarajDraft={() => setHarajShippingDraft(null)}
                realEstateTransportDraft={realEstateTransportDraft}
                onClearRealEstateDraft={() => setRealEstateTransportDraft(null)}
                onOpenAuth={() => setAuthModalOpen(true)}
                onInspectOrder={(orderId) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onCreateRequest={handleCreateDirectTransport}
                onAcceptBid={handleAcceptTransportBid}
                onCancelRequest={handleCancelDirectTransport}
                onNavigateSection={setActiveSection}
              />
            )}

            {activeSection === 'haraj' && (
              <HarajMarketplaceView
                listings={state.harajListings}
                messages={state.harajMessages}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                onOpenAuth={() => setAuthModalOpen(true)}
                onCreateListing={handleCreateHarajListing}
                onUpdateListing={handleUpdateHarajListing}
                onDeleteListing={handleDeleteHarajListing}
                onSendMessage={handleSendHarajMessage}
                onReportListing={handleReportHarajListing}
                onCreateEscrowOrder={handleCreateHarajEscrowOrder}
                onRequestDriverForListing={(draft) => {
                  setHarajShippingDraft(draft);
                  setActiveSection('transport');
                }}
                onRequestCraftsmanService={(draft) => {
                  setCraftsmanServiceDraft(draft);
                  setActiveSection('storefront');
                }}
                onInspectOrder={(orderId) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onNavigateSection={setActiveSection}
              />
            )}

            {activeSection === 'real_estate' && (
              <RealEstateView
                ads={state.realEstateAds}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                onOpenAuth={() => setAuthModalOpen(true)}
                onCreateAd={handleCreateRealEstateAd}
                onRenewAd={handleRenewRealEstateAd}
                onTerminateAd={handleTerminateRealEstateAd}
                onDeleteAd={handleDeleteRealEstateAd}
                onBookTransportForProperty={(ad) => {
                  setRealEstateTransportDraft(ad);
                  setActiveSection('transport');
                }}
                onRequestCraftsmanService={(draft) => {
                  setCraftsmanServiceDraft(draft);
                  setActiveSection('storefront');
                }}
                onNavigateSection={setActiveSection}
              />
            )}

            {activeSection === 'tracking' && (
              <OrderTrackingView
                orders={state.orders}
                stores={state.stores}
                config={state.config}
                selectedOrderId={selectedOrderId}
                onSelectOrder={setSelectedOrderId}
                chatMessages={state.chatMessages}
                currentUser={currentUser}
                supportNumber={state.config.supportWhatsappNumber}
                mapsApiKey={mapsApiKey}
                onSendMessage={handleSendMessage}
                onConfirmReceipt={handleConfirmReceipt}
                onDisputeOrder={handleDisputeOrder}
                onOpenBoxDispute={handleOpenBoxDispute}
                onCancelOrder={handleCancelOrder}
                onReorder={handleReorder}
                onRefreshNow={() => refreshState()}
                onBrowseStores={() => setActiveSection('storefront')}
                onBrowseHaraj={() => setActiveSection('haraj')}
                lastSyncedAt={lastSyncedAt}
              />
            )}

            {activeSection === 'driver' && (
              <DriverPortalView
                orders={state.orders}
                users={state.users}
                transactions={state.transactions}
                driverWallet={state.driverWallet}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                directRequests={state.directTransportRequests}
                transportBids={state.transportBids}
                onAcceptOrder={handleAcceptOrder}
                onUpdateStatus={handleUpdateOrderStatus}
                onConfirmPickup={handleConfirmPickup}
                onRequestDoorstepQr={handleRequestDoorstepQr}
                onConfirmDoorstepWebhook={handleConfirmDoorstepWebhook}
                onRejectCodOrder={handleRejectCodOrder}
                onUpdateOrderLocation={handleUpdateOrderLocation}
                onSettleTransfer={handleSettleTransfer}
                onToggleOnline={handleToggleOnline}
                onUpdateDriverProfile={handleUpdateProfile}
                onWithdrawPayout={handleWithdrawPayout}
                onTopupWallet={handleTopupWallet}
                onAcceptDirectTransport={handleAcceptDirectTransportInstant}
                onSubmitTransportBid={handleSubmitTransportBid}
                onInspectTracking={(orderId) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
              />
            )}

            {activeSection === 'craftsman' && (
              <CraftsmanPortalView
                categories={state.categories}
                stores={state.stores}
                products={state.products}
                orders={state.orders}
                craftQuotes={state.craftQuotes}
                users={state.users}
                transactions={state.transactions}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onUpdateStore={handleUpdateStore}
                onUpdateUserProfile={handleUpdateProfile}
                onCreateCategory={handleCreateCategory}
                onUpdateCraftQuote={handleUpdateCraftQuote}
                onUpdateOrderStatus={handleUpdateOrderStatus}
                onWithdrawPayout={handleWithdrawPayout}
              />
            )}

            {activeSection === 'merchant' && (
              <MerchantPortalView
                categories={state.categories}
                stores={state.stores}
                products={state.products}
                businessOffers={state.publishedOffers}
                barcodeCatalog={state.barcodeCatalog || []}
                orders={state.orders}
                users={state.users}
                transactions={state.transactions}
                governorates={state.governorates}
                config={state.config}
                currentUser={currentUser}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onCreateStore={handleCreateStore}
                onUpdateStore={handleUpdateStore}
                onCreateCategory={handleCreateCategory}
                onUpdateOrderStatus={handleUpdateOrderStatus}
                onWithdrawPayout={handleWithdrawPayout}
                onRefreshState={refreshState}
                onOpenBusinessPortal={
                  hasBusinessAccess
                    ? () => setActiveSection('business')
                    : undefined
                }
              />
            )}

            {activeSection === 'business' && hasBusinessAccess && (
              <WaslaBusinessView
                currentUser={currentUser}
                authHeaders={authHeaders}
                categories={state.categories}
                stores={state.stores}
                governorates={state.governorates}
                config={state.config}
                onCreateCategory={handleCreateCategory}
                onRefreshPlatformState={async () => {
                  await refreshState();
                }}
                onInspectOrder={(orderId) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
              />
            )}

            {activeSection === 'admin' && (
              <AdminDashboardView
                currentUser={currentUser}
                categories={state.categories}
                users={state.users}
                stores={state.stores}
                products={state.products}
                orders={state.orders}
                craftQuotes={state.craftQuotes}
                transactions={state.transactions}
                chatMessages={state.chatMessages}
                auditLogs={state.auditLogs}
                platformDocuments={state.platformDocuments || []}
                config={state.config}
                governorates={state.governorates}
                onSaveConfig={handleSaveConfig}
                onUpdateGovernorate={handleUpdateGovernorate}
                onAddGovernorate={handleAddGovernorate}
                onUpdateUserStatus={handleUpdateUserStatus}
                onEditUserFull={handleEditUserFull}
                onAddStaff={handleAddStaff}
                onCreateCategory={handleCreateCategory}
                onUpdateCategory={handleUpdateCategory}
                onDeleteCategory={handleDeleteCategory}
                onUpdateStore={handleUpdateStore}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onAdminUpdateOrderStatus={handleUpdateOrderStatus}
                onSaveRoleEntryPermissions={handleSaveRoleEntryPermissions}
                onVerifyTransaction={handleVerifyTransaction}
                onRejectTransaction={handleRejectTransaction}
                onVerifyOrderPayment={handleVerifyOrderPayment}
                onDistributeSettlement={handleDistributeSettlement}
                onResolveOrderDispute={handleResolveOrderDispute}
                onSendSupportChat={handleSendMessage}
                onConfirmWhatsappOtp={handleConfirmAdminOtp}
                onFetchOtpQueue={handleFetchOtpQueue}
                onAcknowledgeDocument={handleAcknowledgeDocument}
                directTransportRequests={state.directTransportRequests}
                harajListings={state.harajListings}
                harajReports={state.harajReports}
                onModerateHarajReport={handleModerateHarajReport}
                onToggleHarajListingStatus={handleToggleHarajListingStatus}
                realEstateAds={state.realEstateAds}
                onApproveRealEstateAd={handleApproveRealEstateAd}
                onRejectRealEstateAd={handleRejectRealEstateAd}
                onTerminateRealEstateAd={handleTerminateRealEstateAd}
                onToggleVerifyRealEstateAd={handleToggleVerifyRealEstateAd}
                onCreatePaymentMethod={handleCreatePaymentMethod}
                onUpdatePaymentMethod={handleUpdatePaymentMethod}
                onDeletePaymentMethod={handleDeletePaymentMethod}
                driverWallets={state.driverWallets || []}
                customerTrustScores={state.customerTrustScores || []}
                onVerifyDriverRemittance={handleVerifyDriverRemittance}
                onInspectOrder={(orderId) => {
                  setSelectedOrderId(orderId);
                  setActiveSection('tracking');
                }}
                onPreviewStorefront={() => setActiveSection('storefront')}
              />
            )}
          </Suspense>
        )}
        <SiteFooter config={state.config} onNavigateSection={setActiveSection} />
      </main>
      </AppWorkspaceShell>
      )}

      {!easyMode && (
        <MobileBottomNav
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          currentUser={currentUser}
          hasBusinessAccess={hasBusinessAccess}
          siteContent={mergedSiteContent}
          displayPrefs={displayPrefs}
          shellMode={activeShellMode.id}
          activeOrdersCount={
            state.orders.filter(
              (o) =>
                o.customerId === currentUser.id &&
                o.status !== 'delivered' &&
                o.status !== 'cancelled'
            ).length
          }
        />
      )}

      <OfflineIndicator />

      {currentUser && (
        <Suspense fallback={null}>
          <KanzAICompanion
            currentUser={currentUser}
            activeScreen={activeSection}
            aiSettings={state.config.aiAssistantSettings}
            driverWallet={state.driverWallet}
            customerTrustScore={state.customerTrustScore}
            orders={state.orders}
            appShellMode={activeShellMode.id}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNavigateSection={setActiveSection}
            onInspectOrder={(orderId) => {
              setSelectedOrderId(orderId);
              setActiveSection('tracking');
            }}
            onOpenFullStudio={() => setAiDrawerOpen(true)}
            onSelectMatch={(item: AiMatchedItem) => {
              if (item.kind === 'real_estate') {
                setActiveSection('real_estate');
              } else if (item.kind === 'haraj') {
                setActiveSection('haraj');
              } else if (item.kind === 'store') {
                setDeepLinkStoreId(item.id);
                setActiveSection('storefront');
              } else {
                const matchedProd = state.products.find((p) => p.id === item.id);
                if (matchedProd) {
                  setDeepLinkStoreId(matchedProd.storeId);
                }
                setActiveSection('storefront');
              }
            }}
          />
        </Suspense>
      )}

      {aiDrawerOpen && (
        <Suspense fallback={null}>
          <AiAssistantWidget
            open={aiDrawerOpen}
            onClose={() => setAiDrawerOpen(false)}
            currentUser={currentUser}
            aiSettings={state.config.aiAssistantSettings}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNavigateSection={setActiveSection}
            onInspectOrder={(orderId) => {
              setSelectedOrderId(orderId);
              setActiveSection('tracking');
            }}
            onSelectMatch={(item: AiMatchedItem) => {
              if (item.kind === 'real_estate') {
                setActiveSection('real_estate');
              } else if (item.kind === 'haraj') {
                setActiveSection('haraj');
              } else if (item.kind === 'store') {
                setDeepLinkStoreId(item.id);
                setActiveSection('storefront');
              } else {
                const matchedProd = state.products.find((p) => p.id === item.id);
                if (matchedProd) {
                  setDeepLinkStoreId(matchedProd.storeId);
                }
                setActiveSection('storefront');
              }
            }}
          />
        </Suspense>
      )}

      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthOtpModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            governorates={state.governorates}
            currentUser={currentUser}
            transactions={state.transactions}
            stores={state.stores}
            paymentMethods={state.config.paymentMethods}
            liteMode={liteMode}
            onToggleLiteMode={() => setLiteMode((v) => !v)}
            supportNumber={state.config.supportWhatsappNumber}
            onUpdateProfile={handleUpdateProfile}
            onTopupWallet={handleTopupWallet}
            onLogout={(forgetSavedCredentials) => {
              handleLogout(forgetSavedCredentials);
            }}
          />
        </Suspense>
      )}

      {storeNotificationsOpen && (
        <StoreNotificationPrefsModal
          isOpen={storeNotificationsOpen}
          onClose={() => setStoreNotificationsOpen(false)}
          stores={state.stores}
          products={state.products}
          favoriteStoreIds={state.favoriteStores
            .filter((f) => currentUser && f.userId === currentUser.id)
            .map((f) => f.storeId)}
          currentUser={currentUser}
          notifications={state.notifications || []}
          preferences={
            state.notificationPreferences ||
            (currentUser
              ? createDefaultNotificationPreferences(
                  currentUser.id,
                  currentUser.role
                )
              : null)
          }
          authHeaders={() => authHeaders()}
          onSavePreferences={handleSaveNotificationPreferences}
          onToggleFollowTarget={handleToggleFollowNotificationTarget}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onDeleteNotification={handleDeleteNotification}
          onSendTestNotification={handleSendTestNotification}
          onNavigateNotification={handleNavigateNotification}
        />
      )}

      {enhancementsModalOpen && (
        <PlatformEnhancementsModal
          isOpen={enhancementsModalOpen}
          onClose={() => setEnhancementsModalOpen(false)}
          currentUser={currentUser}
          governorates={state.governorates}
          onVoiceSearch={(transcript) => {
            setEnhancementsModalOpen(false);
            setActiveSection('storefront');
          }}
        />
      )}
    </div>
  );
}
