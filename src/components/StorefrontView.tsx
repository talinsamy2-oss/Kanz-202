import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShoppingBag,
  MapPin,
  ShieldCheck,
  Plus,
  Minus,
  Trash2,
  X,
  MessageCircle,
  Wallet,
  PackageCheck,
  Share2,
  LocateFixed,
  Heart,
  Wrench,
  CalendarClock,
  FileText,
  Film,
  Video,
  Clock,
  Tag,
  BadgeCheck,
  LayoutGrid,
  Sparkles,
  List,
  Maximize2,
  Table2,
  Store,
  Columns2,
  LayoutList,
  PanelRight,
  Pause,
  Play,
  Search,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Bell,
} from 'lucide-react';
const HERO_IMAGE_URL = '/src/assets/images/hero_yemen_commerce_1794956798825.jpg';
import type {
  BusinessOffer,
  CommissionConfig,
  CraftQuote,
  CustomerTrustScore,
  PlatformCategory,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  StoreDisplayLayoutId,
  StoresSectionLayoutId,
  StoreVendor,
  WalletProvider,
  WalletTransaction,
  YemenGovernorate,
} from '../types/platform';
import {
  ORDER_STATUS_LABELS,
  WALLET_LABELS,
  calculateDeliveryFee,
  calculateOrderFinancials,
  formatYER,
} from '../utils/commissionEngine';
import { calculateSmartZonedDelivery } from '../data/yemenLocations';
import { evaluateCustomerCodEligibility } from '../utils/accountingEngine';
import {
  getActivePaymentMethods,
  validateRealTransferReference,
} from '../utils/paymentMethodsEngine';
import {
  countMatchingItemsForCategory,
  getMainCategories,
  getSubCategories,
  matchesCategorySelection,
  resolveCategoryLiveImage,
  resolveItemCategoryLabels,
} from '../utils/categoryEngine';
import {
  CRAFT_QUOTE_STATUS_LABELS,
  sortStoresByPreference,
  type StoreSortMode,
} from '../utils/craftEngine';
import { extractYouTubeEmbedUrl } from '../utils/imageHelpers';
import {
  buildCraftQuotePdfSpec,
  buildCustomerOrdersSummaryPdfSpec,
  buildWalletStatementPdfSpec,
  type PdfDocumentSpec,
} from '../utils/pdfExport';
import { evaluateOfferEffectiveStatus } from '../utils/businessEngine';
import { mergeSiteContent, sanitizeSafeMediaUrl } from '../utils/siteContentEngine';
import {
  STORE_LAYOUT_PRESETS,
  resolveStoreLayout,
  resolveStoreTheme,
  resolveStoreType,
} from '../utils/storeThemeEngine';
import {
  STORES_SECTION_LAYOUT_PRESETS,
  resolveStorefrontColorPalette,
  resolveStorefrontDisplayStyle,
  resolveStoresSectionLayout,
} from '../utils/storefrontLayoutEngine';
import { DocumentExportModal } from './business/DocumentExportModal';
import { InterfacePromoBanners } from './SiteChromeBanners';
import type { AppSection } from './TopNavbar';

interface CartEntry {
  product: ProductItem;
  qty: number;
  offerId?: string;
  effectiveUnitPrice: number;
}

interface StorefrontViewProps {
  categories?: PlatformCategory[];
  stores: StoreVendor[];
  products: ProductItem[];
  publishedOffers?: BusinessOffer[];
  orders: PlatformOrder[];
  transactions?: WalletTransaction[];
  governorates: YemenGovernorate[];
  config: CommissionConfig;
  currentUser: PlatformUser | null;
  customerTrustScore?: CustomerTrustScore;
  initialStoreId?: string | null;
  favoriteStoreIds?: string[];
  followedStoreIds?: string[];
  followedProductIds?: string[];
  craftQuotes?: CraftQuote[];
  reorderPayload?: {
    storeId: string;
    items: { productId: string; qty: number }[];
    token: number;
  } | null;
  onPlaceOrder: (payload: {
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
  }) => Promise<PlatformOrder>;
  onToggleFavoriteStore?: (storeId: string) => Promise<void>;
  onToggleFollowStore?: (storeId: string) => Promise<void>;
  onToggleFollowProduct?: (productId: string) => Promise<void>;
  onRequestCraftQuote?: (payload: {
    storeId: string;
    problemTitle: string;
    problemDescription: string;
    governorate: string;
    district: string;
    address: string;
    urgency: 'normal' | 'urgent' | 'emergency';
    preferredDate?: string;
    preferredSlot?: string;
  }) => Promise<CraftQuote>;
  onAcceptCraftQuote?: (
    quoteId: string,
    payload: {
      paymentMethod: WalletProvider;
      paymentReference?: string;
      payFromWallet: boolean;
    }
  ) => Promise<void>;
  craftsmanServiceDraft?: {
    title: string;
    description: string;
    governorate: string;
    district: string;
    address?: string;
    sourceLabel: string;
  } | null;
  onClearCraftsmanServiceDraft?: () => void;
  onInspectOrder: (orderId: string) => void;
  onOpenAuth: () => void;
  onNavigateSection?: (section: AppSection) => void;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  categories = [],
  stores,
  products,
  publishedOffers = [],
  orders,
  transactions = [],
  governorates,
  config,
  currentUser,
  customerTrustScore,
  initialStoreId,
  favoriteStoreIds = [],
  followedStoreIds = [],
  followedProductIds = [],
  craftQuotes = [],
  reorderPayload,
  onPlaceOrder,
  onToggleFavoriteStore,
  onToggleFollowStore,
  onToggleFollowProduct,
  onRequestCraftQuote,
  onAcceptCraftQuote,
  craftsmanServiceDraft,
  onClearCraftsmanServiceDraft,
  onInspectOrder,
  onOpenAuth: _onOpenAuth,
  onNavigateSection,
}) => {
  const siteContent = useMemo(
    () => mergeSiteContent(config.siteContent),
    [config.siteContent]
  );
  const heroImageUrl =
    sanitizeSafeMediaUrl(siteContent.storefrontHeroImage, HERO_IMAGE_URL) ||
    HERO_IMAGE_URL;
  const [selectedGov, setSelectedGov] = useState<string>(
    currentUser?.governorate || 'all'
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>('all');
  const [vendorFilter, setVendorFilter] = useState<'all' | 'store' | 'craftsman'>(
    'all'
  );
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);
  const [sortMode, setSortMode] = useState<StoreSortMode>('default');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedMainCategoryId, setSelectedMainCategoryId] =
    useState<string>('all');
  const [selectedSubCategoryId, setSelectedSubCategoryId] =
    useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStoreId, setActiveStoreId] = useState<string | null>(
    initialStoreId || null
  );
  const [storeInnerSearch, setStoreInnerSearch] = useState('');
  const [storeInnerCatId, setStoreInnerCatId] = useState<string>('all');

  useEffect(() => {
    setStoreInnerSearch('');
    setStoreInnerCatId('all');
  }, [activeStoreId]);

  useEffect(() => {
    if (activeStoreId) {
      if (
        typeof window !== 'undefined' &&
        window.history.state?.storeId !== activeStoreId
      ) {
        window.history.pushState({ storeId: activeStoreId }, '');
      }
    }
  }, [activeStoreId]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (activeStoreId) {
        setActiveStoreId(null);
        e.preventDefault();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeStoreId]);
  const [storeProductsModalId, setStoreProductsModalId] = useState<string | null>(null);
  const [storeModalSearch, setStoreModalSearch] = useState('');
  const [storeModalCategory, setStoreModalCategory] = useState('all');

  useEffect(() => {
    if (storeProductsModalId) {
      if (
        typeof window !== 'undefined' &&
        window.history.state?.storeModalId !== storeProductsModalId
      ) {
        window.history.pushState({ storeModalId: storeProductsModalId }, '');
      }
    }
  }, [storeProductsModalId]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (storeProductsModalId) {
        setStoreProductsModalId(null);
        e.preventDefault();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [storeProductsModalId]);

  useEffect(() => {
    if (!storeProductsModalId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStoreProductsModalId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [storeProductsModalId]);

  // Quick View (العرض السريع) Modal State & Back-button interception
  const [quickViewProduct, setQuickViewProduct] = useState<ProductItem | null>(null);

  useEffect(() => {
    if (quickViewProduct) {
      if (
        typeof window !== 'undefined' &&
        window.history.state?.quickViewProdId !== quickViewProduct.id
      ) {
        window.history.pushState({ quickViewProdId: quickViewProduct.id }, '');
      }
    }
  }, [quickViewProduct]);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (quickViewProduct) {
        setQuickViewProduct(null);
        e.preventDefault();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [quickViewProduct]);

  useEffect(() => {
    if (!quickViewProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickViewProduct(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickViewProduct]);

  const [shareNote, setShareNote] = useState('');
  const cartStorageKey = currentUser
    ? `kanz_cart_draft_${currentUser.id}`
    : 'kanz_cart_draft_guest';
  const [cart, setCart] = useState<CartEntry[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(cartStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cart));
    } catch {}
  }, [cart, cartStorageKey]);

  // Live Category Strip & Category Products Explorer Modal
  const [categoryModalMainId, setCategoryModalMainId] = useState<string | null>(null);
  const [categoryModalSubId, setCategoryModalSubId] = useState<string>('all');
  const [categoryModalSearch, setCategoryModalSearch] = useState<string>('');
  const [categoryModalStoreId, setCategoryModalStoreId] = useState<string>('all');
  const [categoryStripPaused, setCategoryStripPaused] = useState<boolean>(false);
  const [stripHoverPaused, setStripHoverPaused] = useState<boolean>(false);
  const stripViewportRef = useRef<HTMLDivElement | null>(null);
  const [pendingSwitchProduct, setPendingSwitchProduct] = useState<{
    product: ProductItem;
    offer?: BusinessOffer;
  } | null>(null);

  // Craftsman Quote Modal State
  const [quoteStoreTarget, setQuoteStoreTarget] = useState<StoreVendor | null>(null);
  const [quoteTitle, setQuoteTitle] = useState('');
  const [quoteDesc, setQuoteDesc] = useState('');
  const [quoteGov, setQuoteGov] = useState(
    currentUser?.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [quoteDist, setQuoteDist] = useState(
    currentUser?.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [quoteAddress, setQuoteAddress] = useState(
    currentUser?.savedAddress || ''
  );
  const [quoteUrgency, setQuoteUrgency] = useState<
    'normal' | 'urgent' | 'emergency'
  >('normal');
  const [quoteDate, setQuoteDate] = useState('');
  const [quoteSlot, setQuoteSlot] = useState('صباحاً (09:00 - 12:00)');
  const [quoteSaving, setQuoteSaving] = useState(false);
  const [quoteErr, setQuoteErr] = useState('');
  const [quoteAcceptBusyId, setQuoteAcceptBusyId] = useState<string | null>(null);
  const [acceptingQuoteId, setAcceptingQuoteId] = useState<string | null>(null);
  const [quotePayMethod, setQuotePayMethod] = useState<WalletProvider>(
    currentUser?.preferredWallet || 'jaib'
  );
  const [quotePayFromWallet, setQuotePayFromWallet] = useState(false);
  const [quotePaymentRef, setQuotePaymentRef] = useState('');
  const [quoteAcceptErr, setQuoteAcceptErr] = useState('');

  // Checkout state
  const [dropoffGov, setDropoffGov] = useState(
    currentUser?.governorate || governorates[0]?.name || 'أمانة العاصمة'
  );
  const [dropoffDistrict, setDropoffDistrict] = useState(
    currentUser?.district || governorates[0]?.districts[0] || 'السبعين'
  );
  const [dropoffAddress, setDropoffAddress] = useState(
    currentUser?.savedAddress || ''
  );
  const [customerName, setCustomerName] = useState(currentUser?.name || '');
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState<WalletProvider>(
    currentUser?.preferredWallet || 'jaib'
  );
  const [payFromWallet, setPayFromWallet] = useState(false);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [paymentRef, setPaymentRef] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledSlot, setScheduledSlot] = useState('');
  const [dropoffLat, setDropoffLat] = useState<number | null>(null);
  const [dropoffLng, setDropoffLng] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNote, setGpsNote] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [exportSpec, setExportSpec] = useState<PdfDocumentSpec | null>(null);
  const [videoPreviewProduct, setVideoPreviewProduct] = useState<ProductItem | null>(null);

  useEffect(() => {
    if (
      !pendingSwitchProduct &&
      !videoPreviewProduct &&
      !quoteStoreTarget &&
      !cartOpen &&
      !categoryModalMainId
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingSwitchProduct) {
        setPendingSwitchProduct(null);
      } else if (videoPreviewProduct) {
        setVideoPreviewProduct(null);
      } else if (quoteStoreTarget) {
        setQuoteStoreTarget(null);
      } else if (cartOpen) {
        setCartOpen(false);
      } else if (categoryModalMainId) {
        setCategoryModalMainId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingSwitchProduct, videoPreviewProduct, quoteStoreTarget, cartOpen, categoryModalMainId]);
  const [storeLayoutOverride, setStoreLayoutOverride] =
    useState<StoreDisplayLayoutId | null>(() => {
      if (typeof window === 'undefined') return null;
      const saved = window.sessionStorage.getItem('kanz_visitor_catalog_layout');
      return saved ? resolveStoreLayout(saved).id : null;
    });
  const [storesLayoutOverride, setStoresLayoutOverride] =
    useState<StoresSectionLayoutId | null>(() => {
      if (typeof window === 'undefined') return null;
      const saved = window.sessionStorage.getItem('kanz_visitor_stores_layout');
      return saved ? resolveStoresSectionLayout(saved).id : null;
    });
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const marketStyle = useMemo(
    () => resolveStorefrontDisplayStyle(siteContent.storefrontDisplayStyle),
    [siteContent.storefrontDisplayStyle]
  );
  const marketPalette = useMemo(
    () => resolveStorefrontColorPalette(siteContent.storefrontColorPalette),
    [siteContent.storefrontColorPalette]
  );
  const adminStoresLayout = useMemo(
    () => resolveStoresSectionLayout(siteContent.storesSectionLayout),
    [siteContent.storesSectionLayout]
  );
  const showHeroSection = siteContent.showHeroSection !== false;
  const showCategoryBar = siteContent.showCategoryBar !== false;
  const isCustomerView = currentUser?.role === 'customer';
  const allowVisitorLayoutSwitch =
    siteContent.allowVisitorLayoutSwitch !== false && !isCustomerView;
  const effectiveStoresLayout: StoresSectionLayoutId = allowVisitorLayoutSwitch
    ? storesLayoutOverride || adminStoresLayout.id
    : adminStoresLayout.id;

  const lastAdminStoresLayoutRef = useRef(siteContent.storesSectionLayout);
  const lastAdminCatalogLayoutRef = useRef(siteContent.defaultCatalogLayout);

  useEffect(() => {
    if (lastAdminStoresLayoutRef.current !== siteContent.storesSectionLayout) {
      lastAdminStoresLayoutRef.current = siteContent.storesSectionLayout;
      setStoresLayoutOverride(null);
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('kanz_visitor_stores_layout');
      }
    }
  }, [siteContent.storesSectionLayout]);

  useEffect(() => {
    if (lastAdminCatalogLayoutRef.current !== siteContent.defaultCatalogLayout) {
      lastAdminCatalogLayoutRef.current = siteContent.defaultCatalogLayout;
      setStoreLayoutOverride(null);
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('kanz_visitor_catalog_layout');
      }
    }
  }, [siteContent.defaultCatalogLayout]);

  const handleSelectStoresLayout = (layoutId: StoresSectionLayoutId) => {
    setStoresLayoutOverride(layoutId);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('kanz_visitor_stores_layout', layoutId);
    }
  };

  const handleSelectCatalogLayout = (layoutId: StoreDisplayLayoutId) => {
    setStoreLayoutOverride(layoutId);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('kanz_visitor_catalog_layout', layoutId);
    }
  };

  const handleOpenStoreProducts = (storeId: string) => {
    setStoreProductsModalId(storeId);
    setStoreModalSearch('');
    setStoreModalCategory('all');
  };

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setStoreLayoutOverride(null);
  }, [activeStoreId]);

  useEffect(() => {
    if (initialStoreId) {
      setActiveStoreId(initialStoreId);
    }
  }, [initialStoreId]);

  useEffect(() => {
    if (!reorderPayload || reorderPayload.items.length === 0) return;
    const entries: CartEntry[] = [];
    for (const reqItem of reorderPayload.items) {
      const prod = products.find(
        (p) =>
          p.id === reqItem.productId &&
          p.storeId === reorderPayload.storeId &&
          p.inStock
      );
      if (prod) {
        entries.push({
          product: prod,
          qty: Math.max(1, reqItem.qty),
          effectiveUnitPrice: prod.price,
        });
      }
    }
    if (entries.length > 0) {
      setActiveStoreId(reorderPayload.storeId);
      setCart(entries);
      setCartOpen(true);
    }
  }, [reorderPayload, products]);

  const activePaymentMethods = useMemo(
    () => getActivePaymentMethods(config.paymentMethods, config),
    [config]
  );

  useEffect(() => {
    if (
      activePaymentMethods.length > 0 &&
      !activePaymentMethods.some((m) => m.code === paymentMethod)
    ) {
      setPaymentMethod(activePaymentMethods[0].code as WalletProvider);
    }
  }, [activePaymentMethods, paymentMethod]);

  useEffect(() => {
    if (!craftsmanServiceDraft) return;
    setVendorFilter('craftsman');
    setSelectedGov(craftsmanServiceDraft.governorate || 'all');
    setQuoteTitle(craftsmanServiceDraft.title);
    setQuoteDesc(craftsmanServiceDraft.description);
    if (craftsmanServiceDraft.governorate) setQuoteGov(craftsmanServiceDraft.governorate);
    if (craftsmanServiceDraft.district) setQuoteDist(craftsmanServiceDraft.district);
    if (craftsmanServiceDraft.address) setQuoteAddress(craftsmanServiceDraft.address);
    const matchingCraft =
      stores.find(
        (s) =>
          s.vendorType === 'craftsman' &&
          s.governorate === craftsmanServiceDraft.governorate
      ) || stores.find((s) => s.vendorType === 'craftsman');
    if (matchingCraft && onRequestCraftQuote && currentUser) {
      setQuoteStoreTarget(matchingCraft);
    }
  }, [craftsmanServiceDraft, stores, onRequestCraftQuote, currentUser]);

  const handleShareLink = async (store?: StoreVendor) => {
    const url = new URL(window.location.href);
    url.search = store ? `?store=${encodeURIComponent(store.id)}` : '';
    const shareUrl = url.toString();
    const title = store
      ? `${store.name} — كنز اليمن`
      : 'منصة كنز اليمن — التجارة والخدمات المتكاملة';
    try {
      if (navigator.share) {
        await navigator.share({ title, url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setShareNote(
        store
          ? `تم نسخ رابط متجر "${store.name}" للمشاركة.`
          : 'تم نسخ رابط المنصة للمشاركة والنشر.'
      );
      window.setTimeout(() => setShareNote(''), 3500);
    } catch {
      setShareNote(`رابط المشاركة جاهز: ${shareUrl}`);
    }
  };

  const hydratedUserKeyRef = useRef<string>('');
  const lastAutoUserGovRef = useRef<string>(currentUser?.governorate || '');

  useEffect(() => {
    if (!currentUser) return;
    if (
      currentUser.governorate &&
      currentUser.governorate !== lastAutoUserGovRef.current
    ) {
      lastAutoUserGovRef.current = currentUser.governorate;
      setSelectedGov(currentUser.governorate);
      setSelectedDistrict('all');
    }
    const nextKey = `${currentUser.id}:${currentUser.name}:${currentUser.phone}:${currentUser.governorate}:${currentUser.district}:${currentUser.savedAddress || ''}:${currentUser.preferredWallet}`;
    if (hydratedUserKeyRef.current === nextKey) return;
    hydratedUserKeyRef.current = nextKey;
    setCustomerName(currentUser.name);
    setCustomerPhone(currentUser.phone);
    setDropoffGov(currentUser.governorate);
    setDropoffDistrict(currentUser.district);
    if (currentUser.savedAddress) setDropoffAddress(currentUser.savedAddress);
    setPaymentMethod(currentUser.preferredWallet);
  }, [currentUser]);

  const allCustomerOrders = useMemo(() => {
    if (!currentUser) return [];
    return orders.filter((o) => o.customerId === currentUser.id);
  }, [orders, currentUser]);

  const myCustomerOrders = useMemo(
    () => allCustomerOrders.slice(0, 3),
    [allCustomerOrders]
  );

  const myCustomerTransactions = useMemo(() => {
    if (!currentUser) return [];
    return transactions.filter(
      (t) =>
        t.actorUserId === currentUser.id ||
        t.fromUser === currentUser.name ||
        t.toUser === currentUser.name
    );
  }, [transactions, currentUser]);

  const districtsForFilter = useMemo(() => {
    if (selectedGov === 'all') return [];
    return governorates.find((g) => g.name === selectedGov)?.districts || [];
  }, [governorates, selectedGov]);

  const districtsForCheckout = useMemo(() => {
    return (
      governorates.find((g) => g.name === dropoffGov)?.districts || ['السبعين']
    );
  }, [governorates, dropoffGov]);

  const storeById = useMemo(
    () => new Map(stores.map((s) => [s.id, s])),
    [stores]
  );

  const activeMainCategories = useMemo(
    () =>
      getMainCategories(categories, {
        activeOnly: true,
        vendorType: vendorFilter,
      }),
    [categories, vendorFilter]
  );

  const activeSubCategories = useMemo(
    () =>
      getSubCategories(categories, selectedMainCategoryId, {
        activeOnly: true,
      }),
    [categories, selectedMainCategoryId]
  );

  useEffect(() => {
    if (
      selectedMainCategoryId !== 'all' &&
      !activeMainCategories.some((c) => c.id === selectedMainCategoryId)
    ) {
      setSelectedMainCategoryId('all');
      setSelectedSubCategoryId('all');
    }
  }, [activeMainCategories, selectedMainCategoryId]);

  useEffect(() => {
    if (
      selectedSubCategoryId !== 'all' &&
      !activeSubCategories.some((c) => c.id === selectedSubCategoryId)
    ) {
      setSelectedSubCategoryId('all');
    }
  }, [activeSubCategories, selectedSubCategoryId]);

  const selectedMainCategoryObj = useMemo(
    () => activeMainCategories.find((c) => c.id === selectedMainCategoryId) || null,
    [activeMainCategories, selectedMainCategoryId]
  );

  useEffect(() => {
    if (!categoryModalMainId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCategoryModalMainId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [categoryModalMainId]);

  const handleSelectMainCategory = (catId: string) => {
    setSelectedMainCategoryId(catId);
    setSelectedSubCategoryId('all');
    if (activeStoreId) {
      const activeSt = storeById.get(activeStoreId);
      if (
        activeSt &&
        catId !== 'all' &&
        !matchesCategorySelection(activeSt, categories, catId, 'all')
      ) {
        setActiveStoreId(null);
      }
    }
  };

  const handleSelectSubCategory = (subId: string) => {
    setSelectedSubCategoryId(subId);
    if (activeStoreId && subId !== 'all') {
      const activeSt = storeById.get(activeStoreId);
      if (
        activeSt &&
        !matchesCategorySelection(
          activeSt,
          categories,
          selectedMainCategoryId,
          subId
        )
      ) {
        setActiveStoreId(null);
      }
    }
  };

  const favoriteSet = useMemo(
    () => new Set(favoriteStoreIds),
    [favoriteStoreIds]
  );

  const followedStoreSet = useMemo(
    () => new Set(followedStoreIds),
    [followedStoreIds]
  );

  const followedProductSet = useMemo(
    () => new Set(followedProductIds),
    [followedProductIds]
  );

  const handleBellFollowStore = async (store: StoreVendor) => {
    if (!currentUser) {
      _onOpenAuth();
      return;
    }
    if (!onToggleFollowStore) return;
    const wasFollowing = followedStoreSet.has(store.id);
    await onToggleFollowStore(store.id);
    setShareNote(
      wasFollowing
        ? `تم إيقاف تنبيهات متجر "${store.name}".`
        : `ستصلك إشعارات كل جديد وعروض متجر "${store.name}".`
    );
    window.setTimeout(() => setShareNote(''), 3500);
  };

  const handleBellFollowProduct = async (product: ProductItem) => {
    if (!currentUser) {
      _onOpenAuth();
      return;
    }
    if (!onToggleFollowProduct) return;
    const wasFollowing = followedProductSet.has(product.id);
    await onToggleFollowProduct(product.id);
    setShareNote(
      wasFollowing
        ? `تم إيقاف تنبيهات سلعة "${product.title}".`
        : `ستصلك إشعارات كل تحديث أو تخفيض لـ "${product.title}".`
    );
    window.setTimeout(() => setShareNote(''), 3500);
  };

  const filteredStores = useMemo(() => {
    const matched = stores.filter((s) => {
      if (vendorFilter !== 'all' && s.vendorType !== vendorFilter) return false;
      if (onlyFavorites && !favoriteSet.has(s.id)) return false;
      if (onlyOpenNow && !s.isOpen) return false;
      if (selectedGov !== 'all' && s.governorate !== selectedGov) return false;
      if (selectedDistrict !== 'all' && s.district !== selectedDistrict)
        return false;
      if (
        !matchesCategorySelection(
          s,
          categories,
          selectedMainCategoryId,
          selectedSubCategoryId
        )
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          (s.subCategory || '').toLowerCase().includes(q) ||
          (s.craftSpecialty || '').toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return sortStoresByPreference(matched, sortMode, favoriteSet);
  }, [
    stores,
    categories,
    vendorFilter,
    onlyFavorites,
    onlyOpenNow,
    favoriteSet,
    sortMode,
    selectedGov,
    selectedDistrict,
    selectedMainCategoryId,
    selectedSubCategoryId,
    searchQuery,
  ]);

  const activeStoreFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (selectedGov !== 'all' ? 1 : 0) +
    (selectedDistrict !== 'all' ? 1 : 0) +
    (vendorFilter !== 'all' ? 1 : 0) +
    (sortMode !== 'default' ? 1 : 0) +
    (onlyOpenNow ? 1 : 0) +
    (onlyFavorites ? 1 : 0) +
    (selectedMainCategoryId !== 'all' ? 1 : 0) +
    (selectedSubCategoryId !== 'all' ? 1 : 0);

  const handleResetStorefrontFilters = () => {
    setSearchQuery('');
    setSelectedGov('all');
    setSelectedDistrict('all');
    setVendorFilter('all');
    setSortMode('default');
    setOnlyOpenNow(false);
    setOnlyFavorites(false);
    setSelectedMainCategoryId('all');
    setSelectedSubCategoryId('all');
  };

  const displayedProducts = useMemo(() => {
    return products.filter((p) => {
      const parentStore = storeById.get(p.storeId);
      if (vendorFilter !== 'all' && parentStore && parentStore.vendorType !== vendorFilter) {
        return false;
      }
      if (selectedGov !== 'all' && parentStore && parentStore.governorate !== selectedGov) {
        return false;
      }
      if (selectedDistrict !== 'all' && parentStore && parentStore.district !== selectedDistrict) {
        return false;
      }
      if (activeStoreId && p.storeId !== activeStoreId) return false;
      if (
        activeStoreId &&
        storeInnerCatId !== 'all' &&
        p.categoryId !== storeInnerCatId &&
        p.subCategoryId !== storeInnerCatId &&
        p.category !== storeInnerCatId
      ) {
        return false;
      }
      if (
        !matchesCategorySelection(
          p,
          categories,
          selectedMainCategoryId,
          selectedSubCategoryId,
          parentStore
        )
      ) {
        return false;
      }
      const q = (activeStoreId && storeInnerSearch.trim()
        ? storeInnerSearch
        : searchQuery
      )
        .trim()
        .toLowerCase();
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.subCategory || '').toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    products,
    storeById,
    categories,
    vendorFilter,
    selectedGov,
    selectedDistrict,
    selectedMainCategoryId,
    selectedSubCategoryId,
    activeStoreId,
    storeInnerCatId,
    storeInnerSearch,
    searchQuery,
  ]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const activeOffersByStoreId = useMemo(() => {
    const map = new Map<string, BusinessOffer[]>();
    for (const offer of publishedOffers) {
      const prod = productById.get(offer.productId);
      const st = storeById.get(offer.storeId);
      if (!prod || !prod.inStock || (st && !st.isOpen)) continue;
      if (offer.maxQuantity - offer.soldQuantity <= 0) continue;
      if (evaluateOfferEffectiveStatus(offer, prod, nowTick) !== 'active') continue;
      const list = map.get(offer.storeId);
      if (list) list.push(offer);
      else map.set(offer.storeId, [offer]);
    }
    return map;
  }, [publishedOffers, productById, storeById, nowTick]);

  const totalActiveOffersCount = useMemo(() => {
    let total = 0;
    for (const list of activeOffersByStoreId.values()) total += list.length;
    return total;
  }, [activeOffersByStoreId]);

  // عروض حصرية للمتجر المحدد فقط — لا تُدمج عروض المتاجر في واجهة عامة واحدة
  const visiblePublishedOffers = useMemo(() => {
    if (!activeStoreId) return [];
    return activeOffersByStoreId.get(activeStoreId) || [];
  }, [activeStoreId, activeOffersByStoreId]);

  const activeSelectedStore = useMemo(
    () => (activeStoreId ? storeById.get(activeStoreId) || null : null),
    [activeStoreId, storeById]
  );

  const activeStoreTheme = useMemo(
    () => resolveStoreTheme(activeSelectedStore?.displayTheme),
    [activeSelectedStore?.displayTheme]
  );

  const activeStoreType = useMemo(
    () =>
      activeSelectedStore
        ? resolveStoreType(
            activeSelectedStore.storeType,
            activeSelectedStore.vendorType
          )
        : null,
    [activeSelectedStore]
  );

  const effectiveStoreLayout: StoreDisplayLayoutId = useMemo(() => {
    if (allowVisitorLayoutSwitch && storeLayoutOverride) {
      return storeLayoutOverride;
    }
    if (activeSelectedStore) {
      return resolveStoreLayout(activeSelectedStore.displayLayout).id;
    }
    return resolveStoreLayout(siteContent.defaultCatalogLayout).id;
  }, [
    allowVisitorLayoutSwitch,
    storeLayoutOverride,
    activeSelectedStore,
    siteContent.defaultCatalogLayout,
  ]);

  const formatOfferCountdown = (endsAtIso?: string) => {
    if (!endsAtIso) return null;
    const endMs = new Date(endsAtIso).getTime();
    if (!Number.isFinite(endMs)) return null;
    const diffMs = Math.max(0, endMs - nowTick);
    const totalMins = Math.floor(diffMs / 60_000);
    const days = Math.floor(totalMins / (60 * 24));
    const hours = Math.floor((totalMins % (60 * 24)) / 60);
    const mins = totalMins % 60;
    const exactDate = new Date(endMs).toLocaleString('ar-YE', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const remainingText =
      days > 0
        ? `${days} ي ${hours} س`
        : hours > 0
          ? `${hours} س ${mins} د`
          : `${mins} د`;
    return { exactDate, remainingText };
  };

  const rawCartSubtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + item.effectiveUnitPrice * item.qty,
        0
      ),
    [cart]
  );

  const promoDiscount = useMemo(() => {
    const code = promoCode.trim().toUpperCase();
    if (code === 'KANZ10' || code === 'WASLA10') {
      return Math.round(rawCartSubtotal * 0.1);
    }
    return 0;
  }, [promoCode, rawCartSubtotal]);

  const cartSubtotal = Math.max(0, rawCartSubtotal - promoDiscount);

  const cartStore = useMemo(() => {
    if (cart.length === 0) return null;
    return stores.find((s) => s.id === cart[0].product.storeId) || null;
  }, [cart, stores]);

  const estimatedDeliveryFee = useMemo(() => {
    if (!cartStore) return 0;
    const govObj = governorates.find((g) => g.name === cartStore.governorate);
    return calculateDeliveryFee({
      baseGovernorateFee: govObj?.baseDeliveryFee || 1200,
      pickupGovernorate: cartStore.governorate,
      pickupDistrict: cartStore.district,
      dropoffGovernorate: dropoffGov,
      dropoffDistrict,
      config,
    });
  }, [cartStore, governorates, dropoffGov, dropoffDistrict, config]);

  const zonePricing = useMemo(() => {
    if (!cartStore) return null;
    return calculateSmartZonedDelivery({
      pickupGov: cartStore.governorate,
      pickupDistrict: cartStore.district,
      dropoffGov,
      dropoffDistrict,
    });
  }, [cartStore, dropoffGov, dropoffDistrict]);

  const financialsPreview = useMemo(() => {
    return calculateOrderFinancials({
      orderSubtotal: cartSubtotal,
      deliveryFee: estimatedDeliveryFee,
      vendorType: cartStore?.vendorType || 'store',
      config,
      commissionOverridePercent: cartStore?.commissionOverridePercent,
    });
  }, [cartSubtotal, estimatedDeliveryFee, cartStore, config]);

  const codEligibility = useMemo(
    () =>
      evaluateCustomerCodEligibility({
        trustScore: customerTrustScore,
        orderTotal: financialsPreview.totalCustomerPayable,
      }),
    [customerTrustScore, financialsPreview.totalCustomerPayable]
  );

  useEffect(() => {
    if (!codEligibility.isCodAllowed && paymentMethod === 'cod') {
      const firstPrepaid = activePaymentMethods.find((m) => m.code !== 'cod');
      setPaymentMethod((firstPrepaid?.code as WalletProvider) || 'jaib');
    }
  }, [codEligibility.isCodAllowed, paymentMethod, activePaymentMethods]);

  const addToCart = (
    product: ProductItem,
    offer?: BusinessOffer,
    options?: { openDrawer?: boolean }
  ) => {
    if (!product.inStock) return;
    setCheckoutError('');
    const unitPrice = offer ? offer.offerPrice : product.price;
    const offerId = offer?.id;
    setCart((prev) => {
      const existing = prev.find(
        (e) => e.product.id === product.id && e.offerId === offerId
      );
      if (existing) {
        return prev.map((e) =>
          e.product.id === product.id && e.offerId === offerId
            ? { ...e, qty: e.qty + 1 }
            : e
        );
      }
      return [...prev, { product, qty: 1, offerId, effectiveUnitPrice: unitPrice }];
    });
    if (options?.openDrawer !== false) {
      setCartOpen(true);
    }
  };

  const updateCartQty = (productId: string, delta: number, offerId?: string) => {
    setCart((prev) =>
      prev
        .map((e) => {
          const matchesProduct = e.product.id === productId;
          const matchesOffer = offerId === undefined ? true : e.offerId === offerId;
          return matchesProduct && matchesOffer ? { ...e, qty: e.qty + delta } : e;
        })
        .filter((e) => e.qty > 0)
    );
  };

  const getProductCartQty = (productId: string) =>
    cart
      .filter((e) => e.product.id === productId && !e.offerId)
      .reduce((sum, e) => sum + e.qty, 0);

  const renderProductCartControl = (
    product: ProductItem,
    storeClosed: boolean,
    ctaBg: string,
    options?: {
      addLabel?: string;
      closedLabel?: string;
      outLabel?: string;
      sizeClass?: string;
      fullWidthOnMobile?: boolean;
    }
  ) => {
    const inCartQty = getProductCartQty(product.id);
    const widthCls = options?.fullWidthOnMobile ? 'w-full sm:w-auto justify-between' : '';
    const btnWidthCls = options?.fullWidthOnMobile ? 'w-full sm:w-auto' : '';
    if (inCartQty > 0 && product.inStock && !storeClosed) {
      return (
        <div
          data-testid={`card-cart-stepper-${product.id}`}
          className={`inline-flex items-center gap-1 bg-[#F7F6F2] border border-[#0E7C5B] rounded-lg p-0.5 shrink-0 ${widthCls}`}
        >
          <button
            type="button"
            data-testid={`card-cart-minus-${product.id}`}
            onClick={() => updateCartQty(product.id, -1)}
            aria-label={`إنقاص ${product.title}`}
            className="w-7 h-7 flex items-center justify-center rounded-md bg-white text-[#121619] hover:bg-[#ECEAE3] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span
            data-testid={`card-cart-qty-${product.id}`}
            className="min-w-[20px] text-center text-xs font-bold font-mono-num text-[#0E7C5B]"
          >
            {inCartQty}
          </span>
          <button
            type="button"
            data-testid={`card-cart-plus-${product.id}`}
            onClick={() =>
              addToCart(product, undefined, { openDrawer: false })
            }
            aria-label={`زيادة ${product.title}`}
            className="w-7 h-7 flex items-center justify-center rounded-md text-white cursor-pointer"
            style={{ backgroundColor: ctaBg }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        data-testid={`card-cart-add-${product.id}`}
        disabled={!product.inStock || storeClosed}
        onClick={() => addToCart(product, undefined, { openDrawer: false })}
        className={`${
          options?.sizeClass || 'px-3.5 py-2 min-h-[38px]'
        } ${btnWidthCls} text-white text-xs font-bold rounded-lg disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer transition-colors`}
        style={{ backgroundColor: ctaBg }}
      >
        {!product.inStock
          ? options?.outLabel || 'نفذت الكمية'
          : storeClosed
            ? options?.closedLabel || 'مغلق'
            : options?.addLabel || 'أضف للسلة'}
      </button>
    );
  };

  const openCategoryExplorerModal = (catId: string) => {
    handleSelectMainCategory(catId);
    setCategoryModalMainId(catId);
    setCategoryModalSubId('all');
    setCategoryModalStoreId('all');
    setCategoryModalSearch('');
    setPendingSwitchProduct(null);
  };

  const handleModalQuickAdd = (product: ProductItem, offer?: BusinessOffer) => {
    if (!product.inStock) return;
    const parentStore = storeById.get(product.storeId);
    if (parentStore && !parentStore.isOpen) return;
    if (cart.length > 0 && cart[0].product.storeId !== product.storeId) {
      setPendingSwitchProduct({ product, offer });
      return;
    }
    addToCart(product, offer, { openDrawer: false });
  };

  const modalMainCategory = useMemo(
    () =>
      categoryModalMainId
        ? categories.find((c) => c.id === categoryModalMainId) || null
        : null,
    [categories, categoryModalMainId]
  );

  const modalSubCategories = useMemo(
    () =>
      categoryModalMainId
        ? getSubCategories(categories, categoryModalMainId, { activeOnly: true })
        : [],
    [categories, categoryModalMainId]
  );

  const modalAllCategoryProducts = useMemo(() => {
    if (!categoryModalMainId) return [];
    return products.filter((p) =>
      matchesCategorySelection(
        p,
        categories,
        categoryModalMainId,
        'all',
        storeById.get(p.storeId)
      )
    );
  }, [products, categories, categoryModalMainId, storeById]);

  const modalAvailableStores = useMemo(() => {
    const ids = new Set(modalAllCategoryProducts.map((p) => p.storeId));
    return stores.filter((s) => ids.has(s.id));
  }, [modalAllCategoryProducts, stores]);

  const modalFilteredProducts = useMemo(() => {
    if (!categoryModalMainId) return [];
    const q = categoryModalSearch.trim().toLowerCase();
    return modalAllCategoryProducts.filter((p) => {
      const parentStore = storeById.get(p.storeId);
      if (
        categoryModalSubId !== 'all' &&
        !matchesCategorySelection(
          p,
          categories,
          categoryModalMainId,
          categoryModalSubId,
          parentStore
        )
      ) {
        return false;
      }
      if (categoryModalStoreId !== 'all' && p.storeId !== categoryModalStoreId) {
        return false;
      }
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.subCategory || '').toLowerCase().includes(q) ||
          (parentStore?.name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    categoryModalMainId,
    modalAllCategoryProducts,
    categoryModalSubId,
    categoryModalStoreId,
    categoryModalSearch,
    categories,
    storeById,
  ]);
  const modalStore = useMemo(
    () => (storeProductsModalId ? storeById.get(storeProductsModalId) || null : null),
    [storeProductsModalId, storeById]
  );

  const modalStoreProducts = useMemo(
    () => (storeProductsModalId ? products.filter((p) => p.storeId === storeProductsModalId) : []),
    [products, storeProductsModalId]
  );

  const modalStoreCategories = useMemo(() => {
    const ids = new Set(modalStoreProducts.map((p) => p.categoryId || p.category));
    return categories.filter((c) => ids.has(c.id));
  }, [modalStoreProducts, categories]);

  const modalStoreFilteredProducts = useMemo(() => {
    const q = storeModalSearch.trim().toLowerCase();
    return modalStoreProducts.filter((p) => {
      if (
        storeModalCategory !== 'all' &&
        p.categoryId !== storeModalCategory &&
        p.category !== storeModalCategory
      ) {
        return false;
      }
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.subCategory || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [modalStoreProducts, storeModalSearch, storeModalCategory]);

  const quickViewOffer = useMemo(() => {
    if (!quickViewProduct) return null;
    return (
      (activeOffersByStoreId.get(quickViewProduct.storeId) || []).find(
        (o) => o.productId === quickViewProduct.id
      ) || null
    );
  }, [quickViewProduct, activeOffersByStoreId]);

  const quickViewEffectivePrice = useMemo(() => {
    if (!quickViewProduct) return 0;
    return quickViewOffer ? quickViewOffer.offerPrice : quickViewProduct.price;
  }, [quickViewProduct, quickViewOffer]);

  const quickViewCartEntry = useMemo(() => {
    if (!quickViewProduct) return null;
    return (
      cart.find(
        (e) =>
          e.product.id === quickViewProduct.id &&
          e.offerId === quickViewOffer?.id
      ) || null
    );
  }, [quickViewProduct, quickViewOffer, cart]);

  const quickViewCartQty = quickViewCartEntry?.qty || 0;

  const handleCaptureCheckoutGps = () => {
    setCheckoutError('');
    setGpsNote('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setCheckoutError('المتصفح الحالي لا يدعم تحديد الموقع الجغرافي (GPS).');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setDropoffLat(lat);
        setDropoffLng(lng);
        setGpsAccuracy(Math.round(pos.coords.accuracy || 0));
        setGpsNote(`تم تثبيت موقعك الفعلي بدقة ${Math.round(pos.coords.accuracy || 0)} متر.`);
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        setCheckoutError(
          'تعذر الوصول لموقع GPS من الجهاز. يرجى منح صلاحية الموقع أو إدخال العنوان يدوياً.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    if (!cartStore || cart.length === 0) {
      setCheckoutError('سلة الطلب فارغة.');
      return;
    }
    if (!dropoffAddress.trim()) {
      setCheckoutError('يرجى تحديد عنوان الاستلام (الشارع والمعلم الأقرب).');
      return;
    }
    if (!payFromWallet && paymentMethod === 'cod' && !codEligibility.isCodAllowed) {
      setCheckoutError(
        codEligibility.reason ||
          'الدفع عند الاستلام موقوف مؤقتاً لهذا الحساب؛ يرجى استخدام إحدى المحافظ الإلكترونية.'
      );
      return;
    }
    if (
      !payFromWallet &&
      paymentMethod === 'cod' &&
      codEligibility.requiresHighValueConfirmation &&
      !highValueConfirmed
    ) {
      setCheckoutError(
        'الطلبات بقيمة 50,000 ر.ي فأكثر بنظام الدفع عند الاستلام تتطلب تأكيد الجدية قبل الإرسال.'
      );
      return;
    }
    const selectedPm = activePaymentMethods.find((m) => m.code === paymentMethod);
    const requiresRef =
      !payFromWallet &&
      paymentMethod !== 'cod' &&
      selectedPm?.requiresReference !== false;
    let normalizedRef: string | undefined = paymentRef.trim() || undefined;
    if (requiresRef) {
      const refCheck = validateRealTransferReference(paymentRef);
      if (!refCheck.ok) {
        setCheckoutError(refCheck.error);
        return;
      }
      normalizedRef = refCheck.reference;
    }

    setSubmitting(true);
    try {
      await onPlaceOrder({
        customerName: customerName.trim() || currentUser?.name || 'عميل كنز اليمن',
        customerPhone: customerPhone.trim() || currentUser?.phone || '',
        storeId: cartStore.id,
        dropoffGovernorate: dropoffGov,
        dropoffDistrict,
        dropoffAddress,
        dropoffLat: dropoffLat ?? undefined,
        dropoffLng: dropoffLng ?? undefined,
        items: cart.map((c) => ({
          productId: c.product.id,
          title: c.product.title,
          qty: c.qty,
          unitPrice: c.effectiveUnitPrice,
          offerId: c.offerId,
        })),
        paymentMethod,
        paymentReference: normalizedRef,
        payFromWallet,
        highValueConfirmed:
          paymentMethod === 'cod' && codEligibility.requiresHighValueConfirmation
            ? highValueConfirmed
            : undefined,
        promoCode: promoCode.trim() || undefined,
        scheduledDate: scheduledDate || undefined,
        scheduledSlot: scheduledSlot || undefined,
      });
      setCart([]);
      setCartOpen(false);
      setPaymentRef('');
      setHighValueConfirmed(false);
      setPromoCode('');
      setScheduledDate('');
      setScheduledSlot('');
      setDropoffLat(null);
      setDropoffLng(null);
      setGpsAccuracy(null);
      setGpsNote('');
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ في الاتصال بالخادم أثناء تثبيت الطلب.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const totalItemsInCart = cart.reduce((sum, item) => sum + item.qty, 0);
  const hasActiveStoreFilters =
    Boolean(searchQuery.trim()) ||
    selectedGov !== 'all' ||
    selectedDistrict !== 'all' ||
    vendorFilter !== 'all' ||
    onlyFavorites ||
    onlyOpenNow ||
    sortMode !== 'default' ||
    selectedMainCategoryId !== 'all' ||
    selectedSubCategoryId !== 'all';

  const storesSectionContent = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#121619]">
            المتاجر وأصحاب المهن المعتمدين
          </h2>
          <p className="text-xs sm:text-sm text-[#4B5563] mt-1 font-mono-num">
            {filteredStores.length} متجر ومهني · طريقة العرض:{' '}
            {resolveStoresSectionLayout(effectiveStoresLayout).labelAr}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {allowVisitorLayoutSwitch && (
            <div
              data-testid="stores-layout-switcher"
              className="flex flex-wrap items-center gap-1 bg-white border border-[#E2DFD7] rounded-xl p-1"
              role="group"
              aria-label="طرق عرض المتاجر"
            >
              {STORES_SECTION_LAYOUT_PRESETS.map((preset) => {
                const isActive = effectiveStoresLayout === preset.id;
                const IconComp =
                  preset.id === 'grid_4'
                    ? LayoutGrid
                    : preset.id === 'grid_2_wide'
                      ? Columns2
                      : preset.id === 'horizontal_strips'
                        ? LayoutList
                        : PanelRight;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-stores-layout-btn={preset.id}
                    aria-pressed={isActive}
                    aria-label={preset.labelAr}
                    title={preset.labelAr}
                    onClick={() => handleSelectStoresLayout(preset.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'text-white shadow-xs'
                        : 'text-[#4B5563] hover:bg-[#F7F6F2] hover:text-[#121619]'
                    }`}
                    style={
                      isActive ? { backgroundColor: marketPalette.ctaBg } : undefined
                    }
                  >
                    <IconComp className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{preset.shortAr}</span>
                  </button>
                );
              })}
            </div>
          )}

          {onNavigateSection &&
            currentUser &&
            (currentUser.role === 'merchant' ||
              currentUser.role === 'craftsman' ||
              currentUser.role === 'admin' ||
              currentUser.role === 'staff') && (
              <button
                type="button"
                onClick={() => onNavigateSection('merchant')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
                style={{ backgroundColor: marketPalette.ctaBg }}
              >
                <Store className="w-3.5 h-3.5" />
                <span>أنشئ أو خصّص متجرك</span>
              </button>
            )}
          {activeStoreId && (
            <button
              type="button"
              onClick={() => setActiveStoreId(null)}
              className="px-3 py-2 min-h-[40px] text-xs font-semibold text-[#0E7C5B] bg-white border border-[#D1CEC5] rounded-lg hover:bg-[#F7F6F2] whitespace-nowrap cursor-pointer"
            >
              عرض منتجات جميع المتاجر
            </button>
          )}
        </div>
      </div>

      {filteredStores.length === 0 ? (
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#121619]">
            لا توجد متاجر مطابقة لخيارات البحث والأقسام المختارة حالياً.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedGov('all');
              setSelectedDistrict('all');
              setVendorFilter('all');
              setSelectedMainCategoryId('all');
              setSelectedSubCategoryId('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer"
            style={{ backgroundColor: marketPalette.ctaBg }}
          >
            إظهار كافة المحافظات والأقسام
          </button>
        </div>
      ) : effectiveStoresLayout === 'horizontal_strips' ? (
        <div
          className="space-y-2.5"
          data-testid="stores-list-layout-horizontal_strips"
        >
          {filteredStores.map((store) => {
            const isSelected = activeStoreId === store.id;
            const storeCats = resolveItemCategoryLabels(store, categories);
            const storeActiveOffers = activeOffersByStoreId.get(store.id) || [];
            const cardTheme = resolveStoreTheme(store.displayTheme);
            const cardType = resolveStoreType(store.storeType, store.vendorType);
            return (
              <article
                key={store.id}
                className={`bg-white border rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isSelected
                    ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]'
                    : 'border-[#E2DFD7]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleOpenStoreProducts(store.id)}
                    aria-label={`فتح منتجات ${store.name}`}
                    className="w-16 h-16 rounded-lg bg-[#ECEAE3] overflow-hidden shrink-0 cursor-pointer border-0 p-0"
                  >
                    {!brokenImages[store.id] ? (
                      <img
                        src={store.image}
                        alt={store.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [store.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-[#4B5563]">
                        {store.name}
                      </div>
                    )}
                  </button>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#4B5563]">
                      {store.verified && (
                        <BadgeCheck className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      )}
                      <span className="font-semibold text-[#121619]">
                        {store.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: cardTheme.accentText }}>
                        {cardType.shortAr}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {store.governorate} - {store.district}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#4B5563] line-clamp-1">
                      {storeCats.mainName}
                      {storeCats.subName ? ` · ${storeCats.subName}` : ''} ·{' '}
                      {store.tagline || store.description}
                    </div>
                    <div className="text-[11px] font-mono-num text-[#0E7C5B] font-semibold">
                      تقييم {store.rating.toFixed(1)} · وصول خلال{' '}
                      {store.deliveryMinutes} دقيقة
                      {storeActiveOffers.length > 0
                        ? ` · ${storeActiveOffers.length} عرض حصري`
                        : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {store.vendorType === 'craftsman' &&
                    onRequestCraftQuote &&
                    currentUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuoteErr('');
                          setQuoteStoreTarget(store);
                        }}
                        className="px-3 py-2 text-xs font-semibold bg-[#FEF3C7] text-[#92400E] rounded-lg hover:bg-[#FDE68A] whitespace-nowrap cursor-pointer"
                      >
                        طلب تسعير
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      setStoreProductsModalId(store.id);
                      setStoreModalSearch('');
                      setStoreModalCategory('all');
                    }}
                    className="px-4 py-2 min-h-[40px] text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer text-white"
                    style={{ backgroundColor: marketPalette.ctaBg }}
                  >
                    عرض الأصناف
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div
          data-testid={`stores-list-layout-${effectiveStoresLayout}`}
          className={
            effectiveStoresLayout === 'grid_2_wide'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4'
              : effectiveStoresLayout === 'carousel_scroll'
                ? 'flex items-stretch gap-4 overflow-x-auto pb-3 snap-x'
                : 'grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5'
          }
        >
          {filteredStores.map((store) => {
            const isSelected = activeStoreId === store.id;
            const storeCats = resolveItemCategoryLabels(store, categories);
            const storeActiveOffers = activeOffersByStoreId.get(store.id) || [];
            const cardTheme = resolveStoreTheme(store.displayTheme);
            const cardType = resolveStoreType(store.storeType, store.vendorType);
            const cardLayout = resolveStoreLayout(store.displayLayout);
            const stripColor = cardTheme.isLightHeader
              ? cardTheme.accentBg
              : cardTheme.headerBg;
            const isWideCard = effectiveStoresLayout === 'grid_2_wide';
            const isCarouselCard = effectiveStoresLayout === 'carousel_scroll';
            const isGrid4 = effectiveStoresLayout === 'grid_4';
            return (
              <article
                key={store.id}
                className={`bg-white border rounded-xl overflow-hidden flex ${
                  isWideCard ? 'flex-col sm:flex-row' : 'flex-col'
                } ${
                  isCarouselCard ? 'w-[285px] sm:w-[315px] shrink-0 snap-start' : ''
                } transition-transform hover:-translate-y-0.5 ${
                  isSelected
                    ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]'
                    : 'border-[#E2DFD7]'
                }`}
              >
                {!isWideCard && (
                  <div
                    className="h-1.5 w-full shrink-0"
                    style={{ backgroundColor: stripColor }}
                  />
                )}
                <div
                  className={`${
                    isWideCard
                      ? 'sm:w-44 aspect-4/3 sm:aspect-auto shrink-0'
                      : 'aspect-4/3'
                  } bg-[#ECEAE3] overflow-hidden relative`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenStoreProducts(store.id)}
                    aria-label={`فتح منتجات ${store.name}`}
                    className="absolute inset-0 w-full h-full border-0 p-0 bg-transparent cursor-pointer"
                  >
                    {!brokenImages[store.id] ? (
                      <img
                        src={store.image}
                        alt={store.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [store.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="w-full h-full flex items-center justify-center text-xs text-[#4B5563]">
                        {store.name}
                      </span>
                    )}
                  </button>
                  {storeActiveOffers.length > 0 && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setActiveStoreId(store.id);
                        window.setTimeout(() => {
                          document
                            .getElementById('store-offers-section')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 60);
                      }}
                      className={`absolute inline-flex items-center gap-1 bg-[#0E7C5B] text-white font-bold rounded-lg shadow-xs hover:bg-[#0B6449] cursor-pointer ${
                        isGrid4
                          ? 'top-2 right-2 px-2 py-0.5 text-[10px] sm:top-2.5 sm:right-2.5 sm:px-2.5 sm:py-1 sm:text-[11px]'
                          : 'top-2.5 right-2.5 px-2.5 py-1 text-[11px]'
                      }`}
                    >
                      <Tag className="w-3 h-3" />
                      <span className="font-mono-num">
                        {storeActiveOffers.length} عرض
                      </span>
                    </button>
                  )}
                </div>
                <div className={`${isGrid4 ? 'p-2.5 sm:p-3.5' : 'p-3.5 sm:p-4'} flex-1 flex flex-col justify-between space-y-2`}>
                  <div className="space-y-1">
                    <div className="text-[11px] sm:text-xs text-[#4B5563] flex items-center gap-1 truncate">
                      {store.verified && (
                        <BadgeCheck className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                      )}
                      <span className="truncate">
                        {store.vendorType === 'craftsman'
                          ? store.verified
                            ? 'حرفي معتمد'
                            : 'صاحب مهنة'
                          : store.verified
                            ? 'متجر موثق'
                            : 'متجر'}
                        {' · '}
                        {store.governorate}
                      </span>
                    </div>
                    <div
                      className={`${isGrid4 ? 'hidden sm:block' : ''} text-[10px] sm:text-[11px] font-medium truncate`}
                      style={{ color: cardTheme.accentText }}
                    >
                      {cardType.shortAr} · {cardLayout.shortAr}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-medium text-[#0E7C5B] truncate">
                      {storeCats.mainName}
                      {storeCats.subName ? ` · ${storeCats.subName}` : ''}
                    </div>
                    <h3 className={`${isGrid4 ? 'text-xs sm:text-sm leading-snug line-clamp-2 sm:line-clamp-1' : 'text-base truncate'} font-bold text-[#121619]`}>
                      {store.name}
                    </h3>
                    {store.tagline && (
                      <div className={`${isGrid4 ? 'hidden sm:block' : ''} text-[10px] sm:text-[11px] font-semibold text-[#121619]/80 truncate`}>
                        {store.tagline}
                      </div>
                    )}
                    {store.vendorType === 'craftsman' && (
                      <div className={`${isGrid4 ? 'hidden sm:block' : ''} text-[10px] sm:text-[11px] font-medium text-[#C88A2E] font-mono-num truncate`}>
                        خبرة {store.experienceYears ?? 5}س · ضمان {store.warrantyDays ?? 30}ي
                      </div>
                    )}
                    <p className={`${isGrid4 ? 'hidden md:line-clamp-2' : 'line-clamp-2'} text-xs text-[#4B5563] leading-relaxed`}>
                      {store.description}
                    </p>
                  </div>

                  <div className={`pt-2 border-t border-[#E2DFD7] flex ${isGrid4 ? 'flex-col gap-1.5' : 'flex-wrap items-center justify-between gap-2'}`}>
                    <div className="text-[11px] sm:text-xs text-[#4B5563] font-mono-num whitespace-nowrap truncate font-semibold">
                      ★ {store.rating.toFixed(1)} · {store.deliveryMinutes}د
                    </div>
                    <div className={`flex items-center gap-1.5 w-full ${isGrid4 ? 'flex-col sm:flex-row' : ''}`}>
                      <div className={`flex items-center gap-1 ${isGrid4 ? 'w-full justify-between sm:w-auto sm:justify-start' : ''}`}>
                        {onToggleFavoriteStore && currentUser && (
                          <button
                            type="button"
                            onClick={() => onToggleFavoriteStore(store.id)}
                            aria-label={`إضافة ${store.name} للمفضلة`}
                            className="p-1.5 text-[#4B5563] hover:text-[#DC2626] rounded-lg hover:bg-[#F7F6F2] cursor-pointer shrink-0"
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                favoriteSet.has(store.id)
                                  ? 'text-[#DC2626] fill-[#DC2626]'
                                  : ''
                              }`}
                            />
                          </button>
                        )}
                        {onToggleFollowStore && currentUser && (
                          <button
                            type="button"
                            data-testid={`follow-store-btn-${store.id}`}
                            onClick={() => void handleBellFollowStore(store)}
                            title={
                              followedStoreSet.has(store.id)
                                ? 'إيقاف تنبيهات المتجر'
                                : 'تفعيل تنبيهات جديد وعروض هذا المتجر'
                            }
                            aria-label={
                              followedStoreSet.has(store.id)
                                ? `إيقاف تنبيهات ${store.name}`
                                : `متابعة تنبيهات ${store.name}`
                            }
                            className={`p-1.5 rounded-lg cursor-pointer shrink-0 transition-colors ${
                              followedStoreSet.has(store.id)
                                ? 'bg-[#0E7C5B] text-white'
                                : 'text-[#4B5563] hover:text-[#0E7C5B] hover:bg-[#F7F6F2]'
                            }`}
                          >
                            <Bell
                              className={`w-3.5 h-3.5 ${
                                followedStoreSet.has(store.id) ? 'fill-white' : ''
                              }`}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleShareLink(store)}
                          aria-label={`مشاركة رابط ${store.name}`}
                          className="p-1.5 text-[#4B5563] hover:text-[#0E7C5B] rounded-lg hover:bg-[#F7F6F2] cursor-pointer shrink-0"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {store.vendorType === 'craftsman' &&
                        onRequestCraftQuote &&
                        currentUser && (
                          <button
                            type="button"
                            onClick={() => {
                              setQuoteErr('');
                              setQuoteStoreTarget(store);
                            }}
                            className={`font-semibold bg-[#FEF3C7] text-[#92400E] rounded-lg hover:bg-[#FDE68A] whitespace-nowrap cursor-pointer shrink-0 ${
                              isGrid4
                                ? 'w-full sm:w-auto px-2 py-1 text-[11px]'
                                : 'px-2 py-1 text-[11px]'
                            }`}
                          >
                            طلب تسعير
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => {
                          setStoreProductsModalId(store.id);
                          setStoreModalSearch('');
                          setStoreModalCategory('all');
                        }}
                        className={`font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer bg-[#F7F6F2] text-[#0E7C5B] hover:bg-[#0E7C5B] hover:text-white text-center ${
                          isGrid4
                            ? 'w-full sm:flex-1 py-1.5 px-2 text-xs'
                            : 'px-3 py-1.5 text-xs'
                        }`}
                      >
                        عرض الأصناف
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  const marqueeStripCategories = useMemo(
    () => getMainCategories(categories, { activeOnly: true }),
    [categories]
  );

  useEffect(() => {
    const el = stripViewportRef.current;
    if (!el || !showCategoryBar || marqueeStripCategories.length === 0) return;
    if (categoryStripPaused || stripHoverPaused) return;
    if (
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.classList.contains('kanz-lite-mode'))
    ) {
      return;
    }

    let rafId = 0;
    let lastTs = 0;
    let carry = 0;
    const speedPxPerSec = 38;

    const tick = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(64, ts - lastTs);
      lastTs = ts;
      const halfWidth = el.scrollWidth / 2;
      if (halfWidth > el.clientWidth) {
        carry += (speedPxPerSec * dt) / 1000;
        const step = Math.floor(carry);
        if (step >= 1) {
          carry -= step;
          // In RTL containers, scrollLeft starts at 0 on the right and moves negative toward left
          const next = el.scrollLeft - step;
          if (Math.abs(next) >= halfWidth) {
            el.scrollLeft = 0;
          } else {
            el.scrollLeft = next;
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [showCategoryBar, marqueeStripCategories.length, categoryStripPaused, stripHoverPaused]);

  const scrollCategoryStripBy = (deltaX: number) => {
    const el = stripViewportRef.current;
    if (!el) return;
    el.scrollBy({ left: deltaX, behavior: 'smooth' });
  };

  const hasStickyCategoryStrip =
    showCategoryBar && marqueeStripCategories.length > 0;
  const stripStickyTopClass =
    siteContent.appShellMode === 'command_bar'
      ? 'top-14 md:top-[105px]'
      : 'top-14 md:top-16';

  return (
    <div className="pb-16">
      {/* Compact Sticky Row 1: Unified Search, Governorate, Filters & Cart */}
      <section
        aria-label="شريط البحث والفرز الفوري"
        className={`sticky ${stripStickyTopClass} z-30 border-b py-2 backdrop-blur-md shadow-sm`}
        style={{
          backgroundColor: marketPalette.heroBg,
          color: marketPalette.heroText,
          borderColor: marketPalette.borderColor,
        }}
      >
        <div className="max-w-[1320px] mx-auto px-3 sm:px-6 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="relative flex-1 min-w-[130px] sm:min-w-[180px]">
              <Search
                className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-75"
                style={{ color: marketPalette.heroSubtext }}
              />
              <label htmlFor="store-search" className="sr-only">
                ابحث عن متجر أو منتج أو مهنة
              </label>
              <input
                id="store-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن متجر أو منتج..."
                className="w-full h-9 pr-8 pl-7 text-xs sm:text-[13px] rounded-lg border focus:outline-none"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  color: marketPalette.heroText,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح نص البحث"
                  className="absolute left-2 top-1/2 -translate-y-1/2 opacity-75 hover:opacity-100 cursor-pointer"
                  style={{ color: marketPalette.heroSubtext }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="shrink-0">
              <label htmlFor="filter-gov" className="sr-only">
                تصفية حسب المحافظة
              </label>
              <select
                id="filter-gov"
                value={selectedGov}
                onChange={(e) => {
                  setSelectedGov(e.target.value);
                  setSelectedDistrict('all');
                }}
                className="h-9 px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold rounded-lg border cursor-pointer max-w-[115px] sm:max-w-[165px]"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  color: marketPalette.heroText,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                <option value="all" className="text-[#121619] bg-white">
                  كل المحافظات (22)
                </option>
                {governorates.map((g) => (
                  <option key={g.id} value={g.name} className="text-[#121619] bg-white">
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Desktop Inline District / Type / Sort / Quick Toggles */}
            <div className="hidden lg:flex items-center gap-1.5 shrink-0">
              {selectedGov !== 'all' && districtsForFilter.length > 0 && (
                <select
                  id="filter-dist"
                  aria-label="تصفية حسب المديرية"
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="h-9 px-2.5 text-xs font-medium rounded-lg border cursor-pointer"
                  style={{
                    backgroundColor: marketPalette.secondaryBtnBg,
                    color: marketPalette.heroText,
                    borderColor: marketPalette.secondaryBtnBorder,
                  }}
                >
                  <option value="all" className="text-[#121619] bg-white">
                    كل المديريات
                  </option>
                  {districtsForFilter.map((d) => (
                    <option key={d} value={d} className="text-[#121619] bg-white">
                      {d}
                    </option>
                  ))}
                </select>
              )}

              <div
                className="flex items-center gap-0.5 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'store', label: 'متاجر' },
                    { id: 'craftsman', label: 'مهن' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVendorFilter(tab.id)}
                    className="px-2.5 h-7 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer"
                    style={
                      vendorFilter === tab.id
                        ? {
                            backgroundColor: marketPalette.ctaBg,
                            color: marketPalette.ctaText,
                          }
                        : {
                            color: marketPalette.heroSubtext,
                          }
                    }
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="ترتيب المتاجر"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as StoreSortMode)}
                className="h-9 px-2.5 text-xs font-medium rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  color: marketPalette.heroText,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                <option value="default" className="text-[#121619] bg-white">
                  الترتيب الافتراضي
                </option>
                <option value="rating" className="text-[#121619] bg-white">
                  الأعلى تقييماً
                </option>
                <option value="fastest" className="text-[#121619] bg-white">
                  الأسرع وصولاً
                </option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyOpenNow((v) => !v)}
                className="h-9 px-2.5 text-[11px] font-bold rounded-lg border whitespace-nowrap cursor-pointer"
                style={
                  onlyOpenNow
                    ? {
                        backgroundColor: marketPalette.ctaBg,
                        color: marketPalette.ctaText,
                        borderColor: marketPalette.ctaBg,
                      }
                    : {
                        backgroundColor: marketPalette.secondaryBtnBg,
                        color: marketPalette.secondaryBtnText,
                        borderColor: marketPalette.secondaryBtnBorder,
                      }
                }
              >
                مفتوح الآن
              </button>

              {onToggleFavoriteStore && currentUser && (
                <button
                  type="button"
                  onClick={() => setOnlyFavorites((v) => !v)}
                  aria-label="تصفية المفضلة"
                  className="h-9 px-2.5 inline-flex items-center gap-1 text-[11px] font-bold rounded-lg border whitespace-nowrap cursor-pointer"
                  style={
                    onlyFavorites
                      ? {
                          backgroundColor: '#991B1B',
                          color: '#FFFFFF',
                          borderColor: '#991B1B',
                        }
                      : {
                          backgroundColor: marketPalette.secondaryBtnBg,
                          color: marketPalette.secondaryBtnText,
                          borderColor: marketPalette.secondaryBtnBorder,
                        }
                  }
                >
                  <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-white' : ''}`} />
                  <span className="font-mono-num">{favoriteStoreIds.length}</span>
                </button>
              )}
            </div>

            {/* Mobile/Tablet Collapsible Filter Toggle */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              aria-expanded={mobileFiltersOpen}
              className="lg:hidden h-9 px-2.5 inline-flex items-center gap-1 text-[11px] font-bold rounded-lg border shrink-0 cursor-pointer"
              style={
                mobileFiltersOpen || activeStoreFilterCount > 0
                  ? {
                      backgroundColor: marketPalette.ctaBg,
                      color: marketPalette.ctaText,
                      borderColor: marketPalette.ctaBg,
                    }
                  : {
                      backgroundColor: marketPalette.secondaryBtnBg,
                      color: marketPalette.secondaryBtnText,
                      borderColor: marketPalette.secondaryBtnBorder,
                    }
              }
            >
              <List className="w-3.5 h-3.5" />
              <span>فرز</span>
              {activeStoreFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-black/25 font-mono-num text-[10px] leading-none">
                  {activeStoreFilterCount}
                </span>
              )}
            </button>

            {/* Live Store Count + Reset + Cart */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="storefront-filter-count"
                className="hidden xl:inline-flex items-center gap-1 h-9 px-2.5 rounded-lg border text-[11px] whitespace-nowrap"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  color: marketPalette.heroSubtext,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                <strong
                  className="font-mono-num tabular-nums"
                  style={{ color: marketPalette.heroText }}
                >
                  {filteredStores.length}
                </strong>
                <span>متجر</span>
              </span>

              {activeStoreFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetStorefrontFilters}
                  aria-label="إعادة ضبط فلاتر المتاجر"
                  title="إعادة ضبط الفلاتر"
                  className="inline-flex items-center gap-1 h-9 px-2 rounded-lg border text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: marketPalette.secondaryBtnBg,
                    color: '#FCD34D',
                    borderColor: marketPalette.secondaryBtnBorder,
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">ضبط</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label="فتح سلة الطلبات"
                className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: marketPalette.ctaBg }}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">السلة</span>
                <span className="font-mono-num">({totalItemsInCart})</span>
              </button>
            </div>
          </div>

          {/* Mobile/Tablet Expanded Filter Controls */}
          {mobileFiltersOpen && (
            <div
              className="lg:hidden pt-2 border-t flex flex-wrap items-center gap-2"
              style={{ borderColor: marketPalette.statDividerColor }}
            >
              {selectedGov !== 'all' && districtsForFilter.length > 0 && (
                <select
                  aria-label="تصفية حسب المديرية"
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="h-8 px-2 text-xs rounded-lg border"
                  style={{
                    backgroundColor: marketPalette.secondaryBtnBg,
                    color: marketPalette.heroText,
                    borderColor: marketPalette.secondaryBtnBorder,
                  }}
                >
                  <option value="all" className="text-[#121619] bg-white">
                    كل المديريات
                  </option>
                  {districtsForFilter.map((d) => (
                    <option key={d} value={d} className="text-[#121619] bg-white">
                      {d}
                    </option>
                  ))}
                </select>
              )}

              <div
                className="flex items-center gap-0.5 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'store', label: 'متاجر' },
                    { id: 'craftsman', label: 'مهن' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setVendorFilter(tab.id)}
                    className="px-2 h-7 text-[11px] font-bold rounded-md cursor-pointer"
                    style={
                      vendorFilter === tab.id
                        ? {
                            backgroundColor: marketPalette.ctaBg,
                            color: marketPalette.ctaText,
                          }
                        : { color: marketPalette.heroSubtext }
                    }
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="ترتيب المتاجر"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as StoreSortMode)}
                className="h-8 px-2 text-xs rounded-lg border"
                style={{
                  backgroundColor: marketPalette.secondaryBtnBg,
                  color: marketPalette.heroText,
                  borderColor: marketPalette.secondaryBtnBorder,
                }}
              >
                <option value="default" className="text-[#121619] bg-white">
                  الترتيب الافتراضي
                </option>
                <option value="rating" className="text-[#121619] bg-white">
                  الأعلى تقييماً
                </option>
                <option value="fastest" className="text-[#121619] bg-white">
                  الأسرع وصولاً
                </option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyOpenNow((v) => !v)}
                className="h-8 px-2.5 text-[11px] font-bold rounded-lg border cursor-pointer"
                style={
                  onlyOpenNow
                    ? {
                        backgroundColor: marketPalette.ctaBg,
                        color: marketPalette.ctaText,
                        borderColor: marketPalette.ctaBg,
                      }
                    : {
                        backgroundColor: marketPalette.secondaryBtnBg,
                        color: marketPalette.secondaryBtnText,
                        borderColor: marketPalette.secondaryBtnBorder,
                      }
                }
              >
                مفتوح الآن
              </button>

              {onToggleFavoriteStore && currentUser && (
                <button
                  type="button"
                  onClick={() => setOnlyFavorites((v) => !v)}
                  className="h-8 px-2.5 inline-flex items-center gap-1 text-[11px] font-bold rounded-lg border cursor-pointer"
                  style={
                    onlyFavorites
                      ? {
                          backgroundColor: '#991B1B',
                          color: '#FFFFFF',
                          borderColor: '#991B1B',
                        }
                      : {
                          backgroundColor: marketPalette.secondaryBtnBg,
                          color: marketPalette.secondaryBtnText,
                          borderColor: marketPalette.secondaryBtnBorder,
                        }
                  }
                >
                  <Heart className={`w-3 h-3 ${onlyFavorites ? 'fill-white' : ''}`} />
                  <span>المفضلة ({favoriteStoreIds.length})</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Non-Sticky Animated Category Image Strip + Active Filter Chips */}
      {(hasStickyCategoryStrip || selectedMainCategoryObj || hasActiveStoreFilters) && (
        <section
          data-testid="category-live-marquee-strip"
          aria-label="شريط الأقسام الرئيسية المتحرك"
          className="border-b py-2.5"
          style={{
            backgroundColor: marketPalette.heroBg,
            color: marketPalette.heroText,
            borderColor: marketPalette.borderColor,
          }}
        >
          <div className="max-w-[1320px] mx-auto px-3 sm:px-6 space-y-2">
            {hasStickyCategoryStrip && (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold" style={{ color: marketPalette.heroSubtext }}>
                  تصفح الأقسام الحية ({marqueeStripCategories.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => scrollCategoryStripBy(260)}
                    aria-label="تحريك شريط الأقسام لليمين"
                    className="inline-flex w-7 h-7 items-center justify-center rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: marketPalette.secondaryBtnBg,
                      color: marketPalette.secondaryBtnText,
                      borderColor: marketPalette.secondaryBtnBorder,
                    }}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCategoryStripBy(-260)}
                    aria-label="تحريك شريط الأقسام لليسار"
                    className="inline-flex w-7 h-7 items-center justify-center rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: marketPalette.secondaryBtnBg,
                      color: marketPalette.secondaryBtnText,
                      borderColor: marketPalette.secondaryBtnBorder,
                    }}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryStripPaused((p) => !p)}
                    aria-label={
                      categoryStripPaused
                        ? 'استئناف حركة شريط الأقسام'
                        : 'إيقاف حركة شريط الأقسام مؤقتاً'
                    }
                    className="inline-flex items-center justify-center gap-1 px-2 h-7 rounded-lg border text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: marketPalette.secondaryBtnBg,
                      color: marketPalette.secondaryBtnText,
                      borderColor: marketPalette.secondaryBtnBorder,
                    }}
                  >
                    {categoryStripPaused ? (
                      <Play className="w-3 h-3" />
                    ) : (
                      <Pause className="w-3 h-3" />
                    )}
                    <span className="hidden sm:inline">
                      {categoryStripPaused ? 'تشغيل' : 'إيقاف'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {hasStickyCategoryStrip && (
              <div
                ref={stripViewportRef}
                onMouseEnter={() => setStripHoverPaused(true)}
                onMouseLeave={() => setStripHoverPaused(false)}
                onFocusCapture={() => setStripHoverPaused(true)}
                onBlurCapture={() => setStripHoverPaused(false)}
                className="overflow-x-auto no-scrollbar flex items-stretch gap-2 sm:gap-2.5"
              >
                {[0, 1].map((copyIdx) => (
                  <div
                    key={copyIdx}
                    aria-hidden={copyIdx === 1 ? 'true' : undefined}
                    className="flex items-stretch gap-2 sm:gap-2.5 shrink-0"
                  >
                    {marqueeStripCategories.map((cat) => {
                      const liveImg = resolveCategoryLiveImage(
                        cat,
                        stores,
                        products,
                        categories
                      );
                      const catProductCount = countMatchingItemsForCategory(
                        products,
                        categories,
                        cat.id,
                        (p) => storeById.get(p.storeId)
                      );
                      const isActive = selectedMainCategoryId === cat.id;
                      return (
                        <button
                          key={`${copyIdx}-${cat.id}`}
                          type="button"
                          tabIndex={copyIdx === 1 ? -1 : 0}
                          onClick={() => openCategoryExplorerModal(cat.id)}
                          data-testid={
                            copyIdx === 0 ? `strip-category-${cat.id}` : undefined
                          }
                          aria-label={`تصفح منتجات قسم ${cat.name} (${catProductCount} صنف)`}
                          className={`group relative w-40 sm:w-52 h-[68px] sm:h-[78px] rounded-xl overflow-hidden border text-right shrink-0 transition-transform duration-300 hover:-translate-y-0.5 cursor-pointer ${
                            isActive ? 'ring-2 ring-offset-1' : ''
                          }`}
                          style={{
                            borderColor: isActive
                              ? marketPalette.ctaBg
                              : marketPalette.borderColor,
                          }}
                        >
                          <img
                            src={liveImg}
                            alt={cat.name}
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />
                          <div className="relative z-10 h-full p-2 flex flex-col justify-between text-white">
                            <div className="flex items-center justify-between gap-1">
                              <span className="px-1.5 py-0.5 rounded bg-black/55 backdrop-blur-xs text-[10px] font-bold font-mono-num">
                                {catProductCount} صنف
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-white/15 backdrop-blur-xs text-[10px] font-semibold">
                                تصفح
                              </span>
                            </div>
                            <div className="text-[11px] sm:text-xs font-bold leading-snug line-clamp-1">
                              {cat.name}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {(selectedMainCategoryObj || hasActiveStoreFilters) && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 text-[11px]">
                {selectedMainCategoryObj && activeSubCategories.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSelectSubCategory('all')}
                      className="px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      style={
                        selectedSubCategoryId === 'all'
                          ? {
                              backgroundColor: marketPalette.ctaBg,
                              color: marketPalette.ctaText,
                              borderColor: marketPalette.ctaBg,
                            }
                          : {
                              backgroundColor: marketPalette.secondaryBtnBg,
                              color: marketPalette.secondaryBtnText,
                              borderColor: marketPalette.secondaryBtnBorder,
                            }
                      }
                    >
                      كل {selectedMainCategoryObj.name}
                    </button>
                    {activeSubCategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => handleSelectSubCategory(sub.id)}
                        className="px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        style={
                          selectedSubCategoryId === sub.id
                            ? {
                                backgroundColor: marketPalette.ctaBg,
                                color: marketPalette.ctaText,
                                borderColor: marketPalette.ctaBg,
                              }
                            : {
                                backgroundColor: marketPalette.secondaryBtnBg,
                                color: marketPalette.secondaryBtnText,
                                borderColor: marketPalette.secondaryBtnBorder,
                              }
                        }
                      >
                        {sub.name}
                      </button>
                    ))}
                  </>
                )}
                {selectedMainCategoryId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMainCategoryId('all');
                      setSelectedSubCategoryId('all');
                    }}
                    className="px-2.5 py-1 rounded-lg border font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: marketPalette.secondaryBtnBg,
                      color: marketPalette.kickerColor,
                      borderColor: marketPalette.secondaryBtnBorder,
                    }}
                  >
                    عرض كل الأقسام ×
                  </button>
                )}
                {selectedGov !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGov('all');
                      setSelectedDistrict('all');
                    }}
                    className="px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: marketPalette.secondaryBtnBg,
                      color: marketPalette.heroSubtext,
                      borderColor: marketPalette.secondaryBtnBorder,
                    }}
                  >
                    محافظة: {selectedGov} (كل اليمن ×)
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Section 1: Dynamic Admin-Configured Storefront Hero */}
      {showHeroSection && (
        <section
          data-testid="storefront-hero"
          data-market-style={marketStyle.id}
          data-market-palette={marketPalette.id}
          className="border-b"
          style={{
            backgroundColor: marketPalette.heroBg,
            color: marketPalette.heroText,
            borderColor: marketPalette.borderColor,
          }}
        >
          {marketStyle.id === 'executive_minimal' ? (
            <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-5 lg:py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1.5 min-w-0 flex-1 text-right">
                <p
                  className="text-xs font-bold leading-snug"
                  style={{ color: marketPalette.kickerColor }}
                >
                  {siteContent.storefrontKicker}
                </p>
                <h1 className="text-lg sm:text-xl lg:text-2xl font-extrabold leading-snug">
                  {siteContent.storefrontHeadline}
                </h1>
                <div
                  className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1.5 text-xs font-mono-num"
                  style={{ color: marketPalette.heroSubtext }}
                >
                  {siteContent.storefrontTrustStats.map((stat, idx) => (
                    <span key={`${stat.value}-${idx}`}>
                      <strong style={{ color: marketPalette.heroText }}>
                        {stat.value}
                      </strong>{' '}
                      · {stat.label}
                    </span>
                  ))}
                </div>
              </div>
              {!brokenImages['hero'] && (
                <img
                  src={heroImageUrl}
                  alt={siteContent.storefrontHeadline}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, hero: true }))
                  }
                  className="hidden sm:block w-36 h-20 rounded-xl object-cover border shrink-0"
                  style={{ borderColor: marketPalette.borderColor }}
                />
              )}
            </div>
          ) : (
            <div
              className={`max-w-[1320px] mx-auto px-4 sm:px-6 ${
                marketStyle.id === 'sidebar_catalog' ||
                marketStyle.id === 'directory_compact'
                  ? 'py-5 sm:py-6 lg:py-7'
                  : 'py-6 sm:py-8 lg:py-9'
              }`}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
                <div
                  className={`${
                    marketStyle.id === 'spotlight_gallery'
                      ? 'lg:col-span-5'
                      : marketStyle.id === 'sidebar_catalog' ||
                          marketStyle.id === 'directory_compact'
                        ? 'lg:col-span-8'
                        : 'lg:col-span-6'
                  } flex flex-col justify-center space-y-5 text-right`}
                >
                  <div className="space-y-2.5">
                    <p
                      className="text-xs sm:text-[13px] font-bold leading-snug"
                      style={{ color: marketPalette.kickerColor }}
                    >
                      {siteContent.storefrontKicker}
                    </p>
                    <h1
                      className="text-xl sm:text-2xl lg:text-[26px] font-extrabold leading-snug"
                      style={{ color: marketPalette.heroText }}
                    >
                      {siteContent.storefrontHeadline}
                    </h1>
                    <p
                      className="text-sm sm:text-[15px] leading-[1.75] max-w-2xl"
                      style={{ color: marketPalette.heroSubtext }}
                    >
                      {siteContent.storefrontDescription}
                    </p>
                  </div>

                  {/* Claim-to-Proof Trust Strip */}
                  <div
                    className="grid grid-cols-3 gap-4 sm:gap-6 pt-4 border-t text-right"
                    style={{ borderColor: marketPalette.statDividerColor }}
                  >
                    {siteContent.storefrontTrustStats.map((stat, idx) => (
                      <div key={`${stat.value}-${idx}`} className="min-w-0">
                        <div
                          className="font-extrabold text-base sm:text-lg font-mono-num leading-tight"
                          style={{ color: marketPalette.heroText }}
                        >
                          {stat.value}
                        </div>
                        <div
                          className="text-[11px] sm:text-xs leading-snug mt-1"
                          style={{ color: marketPalette.heroSubtext }}
                        >
                          {stat.label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div
                  className={
                    marketStyle.id === 'spotlight_gallery'
                      ? 'lg:col-span-7'
                      : marketStyle.id === 'sidebar_catalog' ||
                          marketStyle.id === 'directory_compact'
                        ? 'lg:col-span-4'
                        : 'lg:col-span-6'
                  }
                >
                  <div
                    className={`${
                      marketStyle.id === 'sidebar_catalog' ||
                      marketStyle.id === 'directory_compact'
                        ? 'h-48 sm:h-52 lg:h-[214px]'
                        : 'h-52 sm:h-60 lg:h-[248px]'
                    } rounded-2xl overflow-hidden border shadow-md`}
                    style={{
                      borderColor: marketPalette.borderColor,
                      backgroundColor: marketPalette.imageFrameBg,
                    }}
                  >
                    {!brokenImages['hero'] ? (
                      <img
                        src={heroImageUrl}
                        alt={siteContent.storefrontHeadline}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, hero: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center text-sm"
                        style={{ color: marketPalette.heroSubtext }}
                      >
                        {siteContent.siteName}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      <div className="space-y-6 sm:space-y-8 pt-6 sm:pt-8">
        <InterfacePromoBanners
          config={config}
          placement="storefront"
          onNavigateSection={onNavigateSection}
        />

        {shareNote && (
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6">
            <div
              role="status"
              className="p-3 bg-[#E6F4EF] border border-[#0E7C5B]/30 text-[#0B6449] text-xs sm:text-sm font-semibold rounded-xl"
            >
              {shareNote}
            </div>
          </div>
        )}

      {/* Customer account details stay outside the shopping catalog */}
      {currentUser && currentUser.role !== 'customer' && (
        <section className="max-w-[1320px] mx-auto px-4 sm:px-6">
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
              <div>
                <div className="text-[#0E7C5B] font-semibold text-xs">
                  واجهة العميل · أهلاً {currentUser.name}
                </div>
                <div className="font-bold text-[#121619]">
                  {currentUser.governorate} · {currentUser.district}
                </div>
              </div>
              <div className="h-8 w-px bg-[#E2DFD7] hidden sm:block" />
              <div>
                <div className="text-[#4B5563] text-xs">رصيد المحفظة المتاح</div>
                <div className="font-bold text-[#0E7C5B] font-mono-num">
                  {formatYER(currentUser.walletBalance)}
                </div>
              </div>
              {siteContent.storefrontPromoBadgeText && (
                <>
                  <div className="h-8 w-px bg-[#E2DFD7] hidden sm:block" />
                  <div>
                    <div className="text-[#4B5563] text-xs">كود الخصم المتاح</div>
                    <div className="font-bold text-[#121619] font-mono-num">
                      {siteContent.storefrontPromoBadgeText}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {myCustomerOrders.length > 0 && (
                <>
                  <span className="text-xs text-[#4B5563]">طلباتك الأخيرة:</span>
                  {myCustomerOrders.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => onInspectOrder(ord.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-semibold bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg hover:border-[#0E7C5B] cursor-pointer"
                    >
                      <PackageCheck className="w-3.5 h-3.5 text-[#0E7C5B]" />
                      <span className="font-mono-num">{ord.trackingCode}</span>
                      <span>· {ORDER_STATUS_LABELS[ord.status]}</span>
                    </button>
                  ))}
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  setExportSpec(
                    buildCustomerOrdersSummaryPdfSpec(currentUser, allCustomerOrders)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>كشف طلباتي PDF / واتساب</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setExportSpec(
                    buildWalletStatementPdfSpec(currentUser, myCustomerTransactions)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-bold bg-[#121619] text-white rounded-lg hover:bg-[#272D33] cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>كشف محفظتي PDF / واتساب</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Section 2: Unified Marketplace Stores & Products Catalog */}
      <section
        id="catalog-section"
        data-market-layout={marketStyle.id}
        className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-8"
      >
        <div className="space-y-8">
            {/* Cross-section Draft Banner from Real Estate / Haraj */}
            {craftsmanServiceDraft && (
              <div className="bg-[#0E7C5B]/10 border border-[#0E7C5B]/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-[#0E7C5B]">
                    طلب خدمة حرفية مرتبط: {craftsmanServiceDraft.title}
                  </div>
                  <p className="text-xs text-[#121619]">
                    تم تصفية القسم على الحرفيين المعتمدين في{' '}
                    {craftsmanServiceDraft.governorate || 'جميع المحافظات'}. اختر فني صيانة أو نقل أثاث لإتمام الطلب.
                  </p>
                </div>
                {onClearCraftsmanServiceDraft && (
                  <button
                    type="button"
                    onClick={onClearCraftsmanServiceDraft}
                    className="px-3 py-1.5 bg-white border border-[#D1CEC5] text-xs font-semibold text-[#121619] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                  >
                    إلغاء المسودة وإظهار الكل
                  </button>
                )}
              </div>
            )}

            {/* Section 3: Stores & Craftsmen Grid */}
            {storesSectionContent}

        {/* Store-Exclusive Offers Notice when browsing unfiltered */}
        {!activeStoreId && totalActiveOffersCount > 0 && (
          <div className="bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#0E7C5B] shrink-0" />
              <span>
                تظهر العروض الترويجية <strong className="text-[#121619]">حصرياً داخل صفحة كل متجر</strong> — اختر أي متجر يحمل شارة العرض أعلاه لاستعراض عروضه المؤقتة ({totalActiveOffersCount} عرض ساري حالياً).
              </span>
            </div>
          </div>
        )}

        {/* Active Store-Exclusive Promotional Offers */}
        {activeStoreId && visiblePublishedOffers.length > 0 && (
          <div
            id="store-offers-section"
            className="bg-white border border-[#A7F3D0] rounded-xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#121619] flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#0E7C5B]" />
                  <span>
                    عروض {activeSelectedStore?.name || 'المتجر'} الحصرية ({visiblePublishedOffers.length})
                  </span>
                </h2>
                <p className="text-xs text-[#4B5563]">
                  عروض خاصة مرسلة لمتجر {activeSelectedStore?.name || 'هذا المتجر'} فقط وتنتهي تلقائياً في الموعد المحدد
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visiblePublishedOffers.map((offer) => {
                const offerProduct = productById.get(offer.productId);
                const offerStore = storeById.get(offer.storeId);
                if (!offerProduct) return null;
                const remaining = Math.max(0, offer.maxQuantity - offer.soldQuantity);
                const expiry = formatOfferCountdown(offer.endsAt);
                return (
                  <article
                    key={offer.id}
                    className="p-4 bg-[#FAF9F6] border border-[#E2DFD7] rounded-xl flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                        <span className="font-semibold text-[#0E7C5B]">
                          عرض حصري · {offerStore?.name || 'متجر معتمد'}
                        </span>
                        {expiry && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-mono-num font-semibold">
                            <Clock className="w-3 h-3" />
                            <span>متبقي {expiry.remainingText}</span>
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-[#121619]">
                        {offer.title}
                      </h3>
                      <div className="text-xs text-[#4B5563]">
                        {offer.productTitle} · الكمية المتبقية: <span className="font-mono-num font-bold">{remaining}</span>
                      </div>
                      {expiry && (
                        <div className="text-[11px] text-[#6B7280] font-mono-num">
                          ينتهي العرض: {expiry.exactDate}
                        </div>
                      )}
                      {offer.terms && (
                        <div className="text-[11px] text-[#6B7280]">{offer.terms}</div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2DFD7]">
                      <div className="font-mono-num">
                        <span className="text-sm font-bold text-[#0E7C5B]">
                          {formatYER(offer.offerPrice)}
                        </span>
                        <span className="text-[11px] text-[#6B7280] line-through mr-1.5">
                          {formatYER(offer.originalPrice)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!offerProduct.inStock || (offerStore && !offerStore.isOpen)}
                        onClick={() => addToCart(offerProduct, offer)}
                        className="px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B6449] disabled:opacity-45 cursor-pointer"
                      >
                        أضف بسعر العرض
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Store Themed Header Banner + In-Store Quick Search */}
        {activeSelectedStore && (
          <div className="space-y-3">
            <div
              data-testid="active-store-themed-banner"
              className="relative rounded-2xl overflow-hidden border shadow-xs"
              style={{
                backgroundColor: activeStoreTheme.headerBg,
                color: activeStoreTheme.headerText,
                borderColor: activeStoreTheme.borderColor,
              }}
            >
              {(activeSelectedStore.coverImage ||
                activeStoreType?.defaultCoverImage) &&
                !brokenImages[`cover-${activeSelectedStore.id}`] && (
                  <img
                    src={
                      activeSelectedStore.coverImage ||
                      activeStoreType?.defaultCoverImage
                    }
                    alt={activeSelectedStore.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setBrokenImages((prev) => ({
                        ...prev,
                        [`cover-${activeSelectedStore.id}`]: true,
                      }))
                    }
                    className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                  />
                )}
              <div className="relative z-10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleOpenStoreProducts(activeSelectedStore.id)}
                    aria-label={`فتح منتجات ${activeSelectedStore.name}`}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border shrink-0 bg-white/10 flex items-center justify-center cursor-pointer p-0"
                    style={{ borderColor: activeStoreTheme.borderColor }}
                  >
                    {!brokenImages[`banner-logo-${activeSelectedStore.id}`] ? (
                      <img
                        src={activeSelectedStore.image}
                        alt={activeSelectedStore.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [`banner-logo-${activeSelectedStore.id}`]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Store className="w-7 h-7 opacity-80" />
                    )}
                  </button>
                  <div className="space-y-1">
                    <div
                      className="text-xs font-semibold flex flex-wrap items-center gap-1.5 sm:gap-2"
                      style={{ color: activeStoreTheme.headerSubtext }}
                    >
                      <span>{activeStoreType?.labelAr}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeSelectedStore.governorate} ({activeSelectedStore.district})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        ★ {activeSelectedStore.rating.toFixed(1)} · تجهيز {activeSelectedStore.deliveryMinutes} د
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          activeSelectedStore.isOpen
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-rose-500/25 text-rose-100'
                        }`}
                      >
                        {activeSelectedStore.isOpen ? 'مفتوح الآن' : 'مغلق مؤقتاً'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/15 text-[10px] font-bold">
                        {activeStoreTheme.labelAr} · {resolveStoreLayout(effectiveStoreLayout).shortAr}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
                      <span>{activeSelectedStore.name}</span>
                      {activeSelectedStore.verified && (
                        <BadgeCheck className="w-5 h-5 text-[#34D399] shrink-0" />
                      )}
                    </h2>
                    <p
                      className="text-xs sm:text-sm max-w-2xl leading-relaxed"
                      style={{ color: activeStoreTheme.headerSubtext }}
                    >
                      {activeSelectedStore.tagline || activeSelectedStore.description}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onToggleFollowStore && currentUser && (
                    <button
                      type="button"
                      onClick={() => void handleBellFollowStore(activeSelectedStore)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                        followedStoreSet.has(activeSelectedStore.id)
                          ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                          : 'bg-white/10 hover:bg-white/20'
                      }`}
                      style={
                        followedStoreSet.has(activeSelectedStore.id)
                          ? undefined
                          : {
                              borderColor: activeStoreTheme.borderColor,
                              color: activeStoreTheme.headerText,
                            }
                      }
                    >
                      <Bell
                        className={`w-3.5 h-3.5 ${
                          followedStoreSet.has(activeSelectedStore.id)
                            ? 'fill-white'
                            : ''
                        }`}
                      />
                      <span>
                        {followedStoreSet.has(activeSelectedStore.id)
                          ? 'متابع لإشعارات المتجر ✓'
                          : 'متابعة تنبيهات المتجر'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleShareLink(activeSelectedStore)}
                    className="px-3.5 py-2.5 min-h-[44px] rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer bg-white/10 hover:bg-white/20"
                    style={{
                      borderColor: activeStoreTheme.borderColor,
                      color: activeStoreTheme.headerText,
                    }}
                  >
                    مشاركة رابط المتجر
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveStoreId(null)}
                    className="px-4 py-2.5 min-h-[44px] rounded-lg text-xs font-bold text-white whitespace-nowrap cursor-pointer"
                    style={{ backgroundColor: activeStoreTheme.accentBg }}
                  >
                    العودة لجميع المتاجر
                  </button>
                </div>
              </div>
            </div>

            {/* In-Store Quick Search & Category Bar */}
            {(() => {
              const storeAllProds = products.filter(
                (p) => p.storeId === activeSelectedStore.id
              );
              const innerCats = Array.from(
                new Set(
                  storeAllProds
                    .map((p) => p.subCategoryId || p.categoryId || p.category)
                    .filter(Boolean)
                )
              );
              if (storeAllProds.length === 0) return null;
              return (
                <div
                  data-testid="active-store-inner-toolbar"
                  className="bg-white border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  style={{ borderColor: activeStoreTheme.borderColor }}
                >
                  <div className="relative flex-1 sm:max-w-xs">
                    <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={storeInnerSearch}
                      onChange={(e) => setStoreInnerSearch(e.target.value)}
                      placeholder={`ابحث داخل ${activeSelectedStore.name}...`}
                      aria-label={`ابحث داخل ${activeSelectedStore.name}`}
                      className="w-full h-9 pr-8 pl-3 text-xs bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg text-[#121619]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setStoreInnerCatId('all')}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border"
                      style={
                        storeInnerCatId === 'all'
                          ? {
                              backgroundColor: activeStoreTheme.accentBg,
                              color: '#FFFFFF',
                              borderColor: activeStoreTheme.accentBg,
                            }
                          : {
                              backgroundColor: '#F7F6F2',
                              color: '#121619',
                              borderColor: '#E2DFD7',
                            }
                      }
                    >
                      الكل ({storeAllProds.length})
                    </button>
                    {innerCats.map((catId) => {
                      const catName =
                        categories.find((c) => c.id === catId)?.name || catId;
                      const active = storeInnerCatId === catId;
                      return (
                        <button
                          key={catId}
                          type="button"
                          onClick={() => setStoreInnerCatId(catId)}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer border"
                          style={
                            active
                              ? {
                                  backgroundColor: activeStoreTheme.accentBg,
                                  color: '#FFFFFF',
                                  borderColor: activeStoreTheme.accentBg,
                                }
                              : {
                                  backgroundColor: '#F7F6F2',
                                  color: '#121619',
                                  borderColor: '#E2DFD7',
                                }
                          }
                        >
                          {catName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Products appear only after a store is selected */}
        <div className={`space-y-4 ${activeSelectedStore ? '' : 'hidden'}`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#121619]">
                {activeSelectedStore
                  ? `أصناف ومنتجات ${activeSelectedStore.name}`
                  : 'المنتجات والخدمات المتاحة للطلب الفوري'}
              </h2>
              <p className="text-xs text-[#4B5563] mt-0.5 font-mono-num">
                {displayedProducts.length} صنف متاح · نمط العرض:{' '}
                {resolveStoreLayout(effectiveStoreLayout).labelAr}
              </p>
            </div>

            {allowVisitorLayoutSwitch && (
              <div
                data-testid="store-layout-switcher"
                className="flex flex-wrap items-center gap-1.5 bg-white border border-[#E2DFD7] rounded-xl p-1.5"
                role="group"
                aria-label="طرق عرض المنتجات المتعددة"
              >
                {STORE_LAYOUT_PRESETS.map((preset) => {
                  const isActive = effectiveStoreLayout === preset.id;
                  const IconComp =
                    preset.id === 'grid_cards'
                      ? LayoutGrid
                      : preset.id === 'editorial_showcase'
                        ? Sparkles
                        : preset.id === 'compact_menu'
                          ? List
                          : preset.id === 'visual_catalog'
                            ? Maximize2
                            : Table2;
                  const activeBg = activeSelectedStore
                    ? activeStoreTheme.accentBg
                    : marketPalette.ctaBg;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-layout-id={preset.id}
                      aria-label={preset.labelAr}
                      title={preset.labelAr}
                      onClick={() => handleSelectCatalogLayout(preset.id)}
                      aria-pressed={isActive}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'text-white shadow-xs'
                          : 'text-[#4B5563] hover:bg-[#F7F6F2] hover:text-[#121619]'
                      }`}
                      style={isActive ? { backgroundColor: activeBg } : undefined}
                    >
                      <IconComp className="w-3.5 h-3.5 shrink-0" />
                      <span>{preset.shortAr}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {displayedProducts.length === 0 ? (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#121619]">
                لا توجد منتجات أو خدمات متاحة ضمن هذا القسم أو الفلتر حالياً.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveStoreId(null);
                  setSelectedMainCategoryId('all');
                  setSelectedSubCategoryId('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#0E7C5B] text-white rounded-lg cursor-pointer"
              >
                عرض جميع المنتجات والأقسام
              </button>
            </div>
          ) : effectiveStoreLayout === 'editorial_showcase' ? (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4"
              data-testid="catalog-layout-editorial_showcase"
            >
              {displayedProducts.map((product, idx) => {
                const parentStore = storeById.get(product.storeId);
                const storeClosed = Boolean(parentStore && !parentStore.isOpen);
                const prodCats = resolveItemCategoryLabels(product, categories);
                const ctaBg = activeSelectedStore
                  ? activeStoreTheme.accentBg
                  : marketPalette.ctaBg;
                const isFeaturedFirst = idx === 0;
                if (isFeaturedFirst) {
                  return (
                    <article
                      key={product.id}
                      className="sm:col-span-2 lg:col-span-2 bg-white border rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 ring-1 ring-[#D4A459]/60 shadow-xs"
                      style={{ borderColor: '#D4A459' }}
                    >
                      <div className="sm:col-span-5 aspect-4/3 sm:aspect-auto sm:h-full bg-[#ECEAE3] overflow-hidden relative">
                        {!brokenImages[product.id] ? (
                          <img
                            src={product.image}
                            alt={product.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenImages((prev) => ({
                                ...prev,
                                [product.id]: true,
                              }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-[#4B5563]">
                            {product.title}
                          </div>
                        )}
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-md bg-[#121619]/90 text-[#F59E0B] text-[10px] font-bold">
                          اختيار المتجر المميز
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuickViewProduct(product)}
                          aria-label={`عرض سريع لـ ${product.title}`}
                          title="عرض سريع"
                          className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-white/90 text-[#121619] hover:text-[#0E7C5B] shadow-xs hover:bg-white backdrop-blur-xs transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {product.videoUrl && (
                          <button
                            type="button"
                            onClick={() => setVideoPreviewProduct(product)}
                            className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 bg-[#121619]/90 text-white text-[10px] font-bold rounded-lg hover:bg-[#0E7C5B] cursor-pointer"
                          >
                            <Film className="w-3 h-3" />
                            <span>فيديو</span>
                          </button>
                        )}
                      </div>
                      <div className="sm:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-[#4B5563] line-clamp-1">
                            {parentStore?.name} · {product.unitLabel}
                          </div>
                          <div className="text-[11px] font-semibold text-[#0E7C5B] line-clamp-1">
                            {prodCats.mainName}
                            {prodCats.subName ? ` · ${prodCats.subName}` : ''}
                          </div>
                          <h3 className="text-base sm:text-lg font-extrabold text-[#121619] line-clamp-2">
                            {product.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-[#4B5563] line-clamp-3 leading-relaxed">
                            {product.description}
                          </p>
                        </div>
                        <div className="pt-3 border-t border-[#E2DFD7] flex items-center justify-between gap-3">
                          <div className="text-base sm:text-lg font-extrabold text-[#121619] font-mono-num whitespace-nowrap">
                            {formatYER(product.price)}
                          </div>
                          {renderProductCartControl(product, storeClosed, ctaBg)}
                        </div>
                      </div>
                    </article>
                  );
                }
                return (
                  <article
                    key={product.id}
                    className="bg-white border rounded-xl overflow-hidden flex flex-col justify-between transition-transform hover:-translate-y-0.5"
                    style={{
                      borderColor: activeSelectedStore
                        ? activeStoreTheme.borderColor
                        : '#E2DFD7',
                    }}
                  >
                    <div>
                      <div className="aspect-4/3 bg-[#ECEAE3] overflow-hidden relative">
                        {!brokenImages[product.id] ? (
                          <img
                            src={product.image}
                            alt={product.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenImages((prev) => ({
                                ...prev,
                                [product.id]: true,
                              }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-[#4B5563]">
                            {product.title}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setQuickViewProduct(product)}
                          aria-label={`عرض سريع لـ ${product.title}`}
                          title="عرض سريع"
                          className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-white/90 text-[#121619] hover:text-[#0E7C5B] shadow-xs hover:bg-white backdrop-blur-xs transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {product.videoUrl && (
                          <button
                            type="button"
                            onClick={() => setVideoPreviewProduct(product)}
                            className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 bg-[#121619]/90 text-white text-[10px] font-bold rounded-lg hover:bg-[#0E7C5B] cursor-pointer"
                          >
                            <Film className="w-3 h-3" />
                            <span>فيديو</span>
                          </button>
                        )}
                      </div>

                      <div className="p-3.5 sm:p-4 space-y-1.5">
                        <div className="text-[11px] text-[#4B5563] line-clamp-1">
                          {parentStore?.name} · {product.unitLabel}
                        </div>
                        <div className="text-[11px] font-semibold text-[#0E7C5B] line-clamp-1">
                          {prodCats.mainName}
                          {prodCats.subName ? ` · ${prodCats.subName}` : ''}
                        </div>
                        <h3 className="text-sm sm:text-[15px] font-bold text-[#121619] line-clamp-1">
                          {product.title}
                        </h3>
                        <p className="text-xs text-[#4B5563] line-clamp-2 leading-relaxed">
                          {product.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-3 sm:px-4 pb-3 sm:pb-4 pt-2.5 border-t border-[#E2DFD7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="text-sm sm:text-base font-bold text-[#121619] font-mono-num whitespace-nowrap">
                        {formatYER(product.price)}
                      </div>
                      {renderProductCartControl(product, storeClosed, ctaBg, {
                        fullWidthOnMobile: true,
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : effectiveStoreLayout === 'compact_menu' ? (
            <div
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
              data-testid="catalog-layout-compact_menu"
            >
              {displayedProducts.map((product) => {
                const parentStore = storeById.get(product.storeId);
                const storeClosed = Boolean(parentStore && !parentStore.isOpen);
                const prodCats = resolveItemCategoryLabels(product, categories);
                const ctaBg = activeSelectedStore
                  ? activeStoreTheme.accentBg
                  : marketPalette.ctaBg;
                return (
                  <article
                    key={product.id}
                    className="bg-white border border-[#E2DFD7] rounded-xl p-3 flex items-center gap-3"
                  >
                    <div className="w-18 h-18 rounded-lg bg-[#ECEAE3] overflow-hidden shrink-0">
                      {!brokenImages[product.id] ? (
                        <img
                          src={product.image}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [product.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-[#4B5563] text-center p-1">
                          {product.title}
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="text-[11px] text-[#4B5563] truncate">
                        {parentStore?.name} · {prodCats.mainName}
                      </div>
                      <h3 className="text-sm font-bold text-[#121619] truncate">
                        {product.title}
                      </h3>
                      <div className="text-sm font-bold text-[#0E7C5B] font-mono-num">
                        {formatYER(product.price)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQuickViewProduct(product)}
                        aria-label={`عرض سريع لـ ${product.title}`}
                        title="عرض سريع"
                        className="p-2 text-[#4B5563] hover:text-[#0E7C5B] bg-[#F7F6F2] hover:bg-[#E2DFD7] rounded-lg cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {renderProductCartControl(product, storeClosed, ctaBg, {
                        addLabel: 'إضافة +',
                        outLabel: 'نفذت',
                        closedLabel: 'مغلق',
                        sizeClass: 'px-3 py-2 min-h-[40px]',
                      })}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : effectiveStoreLayout === 'visual_catalog' ? (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4"
              data-testid="catalog-layout-visual_catalog"
            >
              {displayedProducts.map((product) => {
                const parentStore = storeById.get(product.storeId);
                const storeClosed = Boolean(parentStore && !parentStore.isOpen);
                const prodCats = resolveItemCategoryLabels(product, categories);
                const ctaBg = activeSelectedStore
                  ? activeStoreTheme.accentBg
                  : marketPalette.ctaBg;
                return (
                  <article
                    key={product.id}
                    className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-4/3 bg-[#ECEAE3] overflow-hidden relative">
                      {!brokenImages[product.id] ? (
                        <img
                          src={product.image}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [product.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-sm text-[#4B5563]">
                          {product.title}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setQuickViewProduct(product)}
                        aria-label={`عرض سريع لـ ${product.title}`}
                        title="عرض سريع"
                        className="absolute top-2.5 left-2.5 p-1.5 rounded-lg bg-white/90 text-[#121619] hover:text-[#0E7C5B] shadow-xs hover:bg-white backdrop-blur-xs transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {product.videoUrl && (
                        <button
                          type="button"
                          onClick={() => setVideoPreviewProduct(product)}
                          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#121619]/90 text-white text-xs font-bold rounded-lg hover:bg-[#0E7C5B] cursor-pointer"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>معاينة الفيديو</span>
                        </button>
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-1.5">
                        <div className="text-xs text-[#4B5563]">
                          {parentStore?.name} · {prodCats.mainName}
                          {prodCats.subName ? ` · ${prodCats.subName}` : ''} ·{' '}
                          {product.unitLabel}
                        </div>
                        <h3 className="text-lg font-bold text-[#121619]">
                          {product.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                          {product.description}
                        </p>
                      </div>
                      <div className="pt-3 border-t border-[#E2DFD7] flex items-center justify-between gap-3">
                        <div className="text-lg font-bold text-[#121619] font-mono-num">
                          {formatYER(product.price)}
                        </div>
                        {renderProductCartControl(product, storeClosed, ctaBg, {
                          closedLabel: 'المتجر مغلق',
                          sizeClass: 'px-5 py-2.5 min-h-[44px]',
                        })}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : effectiveStoreLayout === 'table_wholesale' ? (
            <div
              className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden"
              data-testid="catalog-layout-table_wholesale"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse min-w-[680px]">
                  <thead>
                    <tr className="bg-[#F7F6F2] border-b border-[#E2DFD7] text-xs font-bold text-[#121619]">
                      <th className="py-3.5 px-4">الصنف والوصف</th>
                      <th className="py-3.5 px-4">المتجر والقسم</th>
                      <th className="py-3.5 px-4">الوحدة / التوفر</th>
                      <th className="py-3.5 px-4">السعر</th>
                      <th className="py-3.5 px-4 text-left">الطلب الفوري</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2DFD7] text-xs">
                    {displayedProducts.map((product) => {
                      const parentStore = storeById.get(product.storeId);
                      const storeClosed = Boolean(
                        parentStore && !parentStore.isOpen
                      );
                      const prodCats = resolveItemCategoryLabels(
                        product,
                        categories
                      );
                      const ctaBg = activeSelectedStore
                        ? activeStoreTheme.accentBg
                        : '#0E7C5B';
                      return (
                        <tr
                          key={product.id}
                          className="hover:bg-[#FAF9F6] transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-lg bg-[#ECEAE3] overflow-hidden shrink-0">
                                {!brokenImages[product.id] ? (
                                  <img
                                    src={product.image}
                                    alt={product.title}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setBrokenImages((prev) => ({
                                        ...prev,
                                        [product.id]: true,
                                      }))
                                    }
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[9px] text-[#4B5563]">
                                    صنف
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-[#121619]">
                                  {product.title}
                                </div>
                                <div className="text-[11px] text-[#4B5563] line-clamp-1 max-w-xs">
                                  {product.description}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#4B5563]">
                            <div className="font-semibold text-[#121619]">
                              {parentStore?.name}
                            </div>
                            <div className="text-[11px] text-[#0E7C5B]">
                              {prodCats.mainName}
                              {prodCats.subName ? ` · ${prodCats.subName}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[#4B5563]">
                            <div>{product.unitLabel}</div>
                            <div
                              className={`text-[11px] font-semibold ${
                                product.inStock && !storeClosed
                                  ? 'text-[#0E7C5B]'
                                  : 'text-[#DC2626]'
                              }`}
                            >
                              {!product.inStock
                                ? 'نفذت الكمية'
                                : storeClosed
                                  ? 'المتجر مغلق'
                                  : 'متوفر للتوريد'}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-bold text-sm text-[#121619] font-mono-num whitespace-nowrap">
                            {formatYER(product.price)}
                          </td>
                          <td className="py-3 px-4 text-left">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setQuickViewProduct(product)}
                                aria-label={`عرض سريع لـ ${product.title}`}
                                title="عرض سريع"
                                className="p-2 min-h-[40px] text-[#4B5563] hover:text-[#0E7C5B] bg-[#F7F6F2] hover:bg-[#E2DFD7] rounded-lg cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {renderProductCartControl(product, storeClosed, ctaBg, {
                                sizeClass: 'px-4 py-2 min-h-[40px]',
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div
              className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4"
              data-testid="catalog-layout-grid_cards"
            >
              {displayedProducts.map((product) => {
                const parentStore = storeById.get(product.storeId);
                const storeClosed = Boolean(parentStore && !parentStore.isOpen);
                const prodCats = resolveItemCategoryLabels(product, categories);
                const ctaBg = activeSelectedStore
                  ? activeStoreTheme.accentBg
                  : marketPalette.ctaBg;
                return (
                  <article
                    key={product.id}
                    className="bg-white border border-[#E2DFD7] rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="aspect-4/3 bg-[#ECEAE3] overflow-hidden relative">
                      {!brokenImages[product.id] ? (
                        <img
                          src={product.image}
                          alt={product.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenImages((prev) => ({
                              ...prev,
                              [product.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#4B5563]">
                          {product.title}
                        </div>
                      )}
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        {onToggleFollowProduct && currentUser && (
                          <button
                            type="button"
                            data-testid={`follow-product-btn-${product.id}`}
                            onClick={() => void handleBellFollowProduct(product)}
                            aria-label={
                              followedProductSet.has(product.id)
                                ? `إيقاف تنبيهات ${product.title}`
                                : `متابعة تنبيهات ${product.title}`
                            }
                            title={
                              followedProductSet.has(product.id)
                                ? 'تتابع تنبيهات هذه السلعة'
                                : 'تنبيهي عند وجود تخفيض أو تحديث'
                            }
                            className={`p-1.5 rounded-lg shadow-xs backdrop-blur-xs transition-colors cursor-pointer ${
                              followedProductSet.has(product.id)
                                ? 'bg-[#0E7C5B] text-white'
                                : 'bg-white/90 text-[#121619] hover:text-[#0E7C5B] hover:bg-white'
                            }`}
                          >
                            <Bell
                              className={`w-3.5 h-3.5 ${
                                followedProductSet.has(product.id) ? 'fill-white' : ''
                              }`}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setQuickViewProduct(product)}
                          aria-label={`عرض سريع لـ ${product.title}`}
                          title="عرض سريع"
                          className="p-1.5 rounded-lg bg-white/90 text-[#121619] hover:text-[#0E7C5B] shadow-xs hover:bg-white backdrop-blur-xs transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {product.videoUrl && (
                        <button
                          type="button"
                          onClick={() => setVideoPreviewProduct(product)}
                          className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 bg-[#121619]/90 text-white text-[10px] font-bold rounded-lg hover:bg-[#0E7C5B] transition-colors cursor-pointer"
                        >
                          <Film className="w-3 h-3" />
                          <span>فيديو</span>
                        </button>
                      )}
                    </div>
                    <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1">
                        <div className="text-[11px] text-[#4B5563] line-clamp-1">
                          {parentStore?.name} · {product.unitLabel}
                          {!product.inStock ? ' · نفذت الكمية' : ''}
                        </div>
                        <div className="text-[11px] font-semibold text-[#0E7C5B] line-clamp-1">
                          {prodCats.mainName}
                          {prodCats.subName ? ` · ${prodCats.subName}` : ''}
                        </div>
                        <h3 className="text-sm sm:text-[15px] font-bold text-[#121619] line-clamp-1">
                          {product.title}
                        </h3>
                        <p className="text-xs text-[#4B5563] line-clamp-2 leading-relaxed">
                          {product.description}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-[#E2DFD7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="text-sm sm:text-base font-bold text-[#121619] font-mono-num whitespace-nowrap">
                          {formatYER(product.price)}
                        </div>
                        {renderProductCartControl(product, storeClosed, ctaBg, {
                          closedLabel: 'المتجر مغلق',
                          sizeClass: 'px-3.5 py-2 min-h-[38px]',
                          fullWidthOnMobile: true,
                        })}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Customer Craft Quotes Tracker */}
        {currentUser && craftQuotes.length > 0 && (
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#0E7C5B]" />
                <h2 className="text-base font-bold text-[#121619]">
                  طلبات المعاينة وعروض الأسعار المهنية الخاصة بك ({craftQuotes.length})
                </h2>
              </div>
              <span className="text-xs text-[#6B7280]">
                يُحول العرض المقبول فوراً لطلب مضمون
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {craftQuotes.slice(0, 4).map((q) => (
                <div
                  key={q.id}
                  className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#121619]">
                      {q.problemTitle}
                    </span>
                    <span className="px-2 py-0.5 bg-white border border-[#D1CEC5] rounded text-[11px] font-semibold text-[#0E7C5B]">
                      {CRAFT_QUOTE_STATUS_LABELS[q.status]}
                    </span>
                  </div>
                  <div className="text-[#4B5563]">
                    {q.storeName} · {q.governorate} ({q.district})
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2DFD7]">
                    <button
                      type="button"
                      onClick={() => setExportSpec(buildCraftQuotePdfSpec(q))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-white border border-[#0E7C5B] text-[#0E7C5B] rounded-lg hover:bg-[#0E7C5B]/5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>عرض السعر PDF / واتساب</span>
                    </button>
                    {q.quotedAmount ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-mono-num">
                          <span className="font-bold text-sm text-[#0E7C5B]">
                            {formatYER(q.quotedAmount)}
                          </span>
                          {q.warrantyDays ? (
                            <span className="mr-2 text-[#4B5563]">
                              · ضمان {q.warrantyDays} يوم
                            </span>
                          ) : null}
                        </div>
                        {q.status === 'quoted' && onAcceptCraftQuote && (
                          <button
                            type="button"
                            disabled={quoteAcceptBusyId === q.id}
                            onClick={() => {
                              if (acceptingQuoteId === q.id) {
                                setAcceptingQuoteId(null);
                                setQuoteAcceptErr('');
                                return;
                              }
                              const quoteCodOk = evaluateCustomerCodEligibility({
                                orderTotal: q.quotedAmount || 0,
                                trustScore: customerTrustScore,
                              }).isCodAllowed;
                              const firstMethod =
                                activePaymentMethods.find((m) =>
                                  quoteCodOk ? m.code === 'cod' : m.code !== 'cod'
                                )?.code ||
                                activePaymentMethods[0]?.code ||
                                'jaib';
                              setQuotePayMethod(firstMethod as WalletProvider);
                              setQuotePayFromWallet(
                                (currentUser.walletBalance || 0) >=
                                  (q.quotedAmount || 0)
                              );
                              setQuotePaymentRef('');
                              setQuoteAcceptErr('');
                              setAcceptingQuoteId(q.id);
                            }}
                            className="px-3 py-1.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
                          >
                            {acceptingQuoteId === q.id
                              ? 'إغلاق خيارات الدفع'
                              : 'قبول وتحويل لطلب مضمون'}
                          </button>
                        )}
                        {q.orderId && (
                          <button
                            type="button"
                            onClick={() => onInspectOrder(q.orderId!)}
                            className="px-3 py-1.5 bg-[#121619] text-white font-semibold rounded-lg cursor-pointer"
                          >
                            تتبع التنفيذ ←
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                  {q.status === 'quoted' &&
                    onAcceptCraftQuote &&
                    acceptingQuoteId === q.id &&
                    q.quotedAmount && (
                      <div className="mt-2 p-3 bg-white border border-[#0E7C5B]/30 rounded-xl space-y-2.5 text-xs">
                        <div className="font-bold text-[#121619]">
                          تأكيد سداد/حجز عرض السعر ({formatYER(q.quotedAmount)})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            aria-label="طريقة دفع عرض الصيانة"
                            value={quotePayMethod}
                            onChange={(e) => {
                              const next = e.target.value as WalletProvider;
                              setQuotePayMethod(next);
                              if (next === 'cod') setQuotePayFromWallet(false);
                            }}
                            className="px-2.5 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg font-medium"
                          >
                            {activePaymentMethods.map((pm) => (
                              <option key={pm.code} value={pm.code}>
                                {pm.nameAr ||
                                  WALLET_LABELS[pm.code as WalletProvider] ||
                                  pm.code}
                              </option>
                            ))}
                          </select>
                          {quotePayMethod !== 'cod' && (
                            <label className="flex items-center justify-between px-2.5 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg cursor-pointer">
                              <span>
                                خصم من رصيدي ({formatYER(currentUser.walletBalance)})
                              </span>
                              <input
                                type="checkbox"
                                checked={quotePayFromWallet}
                                onChange={(e) =>
                                  setQuotePayFromWallet(e.target.checked)
                                }
                                className="w-4 h-4 accent-[#0E7C5B]"
                              />
                            </label>
                          )}
                        </div>
                        {quotePayMethod !== 'cod' && !quotePayFromWallet && (
                          <div className="space-y-1.5 p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                            {(() => {
                              const pmObj = activePaymentMethods.find(
                                (m) => m.code === quotePayMethod
                              );
                              const acc =
                                pmObj?.accountNumber ||
                                (quotePayMethod === 'onecash'
                                  ? config.platformOneCashAccount || '770338281'
                                  : config.platformJaibAccount || '770338281');
                              return (
                                <div className="text-[11px] text-[#4B5563]">
                                  حول مبلغ الضمان إلى حساب{' '}
                                  <strong className="font-mono-num text-[#121619]">
                                    {acc}
                                  </strong>{' '}
                                  ثم أدخل رقم الحوالة الحقيقي:
                                </div>
                              );
                            })()}
                            <input
                              type="text"
                              aria-label="رقم مرجع حوالة عرض الصيانة"
                              value={quotePaymentRef}
                              onChange={(e) => setQuotePaymentRef(e.target.value)}
                              placeholder="رقم إشعار الحوالة الحقيقي (مثال: JB-992140)"
                              className="w-full px-2.5 py-2 bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                            />
                          </div>
                        )}
                        {quoteAcceptErr && (
                          <div
                            role="alert"
                            className="p-2 bg-red-50 border border-red-200 text-red-700 rounded-lg text-[11px]"
                          >
                            {quoteAcceptErr}
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAcceptingQuoteId(null);
                              setQuoteAcceptErr('');
                            }}
                            className="px-3 py-1.5 border border-[#D1CEC5] rounded-lg text-[#4B5563] cursor-pointer"
                          >
                            إلغاء
                          </button>
                          <button
                            type="button"
                            disabled={quoteAcceptBusyId === q.id}
                            onClick={async () => {
                              setQuoteAcceptErr('');
                              const useWallet =
                                quotePayMethod !== 'cod' && quotePayFromWallet;
                              let validatedRef: string | undefined;
                              if (
                                !useWallet &&
                                quotePayMethod !== 'cod'
                              ) {
                                const refCheck =
                                  validateRealTransferReference(quotePaymentRef);
                                if (!refCheck.ok) {
                                  setQuoteAcceptErr(refCheck.error);
                                  return;
                                }
                                validatedRef = refCheck.reference;
                              }
                              setQuoteAcceptBusyId(q.id);
                              try {
                                await onAcceptCraftQuote(q.id, {
                                  paymentMethod: quotePayMethod,
                                  payFromWallet: useWallet,
                                  paymentReference: validatedRef,
                                });
                                setAcceptingQuoteId(null);
                                setQuotePaymentRef('');
                              } catch (err) {
                                setQuoteAcceptErr(
                                  err instanceof Error
                                    ? err.message
                                    : 'تعذر اعتماد عرض السعر حالياً.'
                                );
                              } finally {
                                setQuoteAcceptBusyId(null);
                              }
                            }}
                            className="px-4 py-1.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] cursor-pointer disabled:opacity-60"
                          >
                            {quoteAcceptBusyId === q.id
                              ? 'جاري الاعتماد...'
                              : 'تأكيد وتحويل لطلب مضمون'}
                          </button>
                        </div>
                      </div>
                    )}
                </div>
              ))}
            </div>
          </div>
        )}
        </div>
      </section>
      </div>

      {/* Cart & Enhanced Yemeni Payment Checkout Drawer */}
      {cartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
        >
          <div className="bg-white w-full max-w-lg h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden border-r border-[#E2DFD7] shadow-2xl">
            <div className="px-5 sm:px-6 py-4 border-b border-[#E2DFD7] flex items-center justify-between gap-3 shrink-0 bg-white">
              <div className="min-w-0">
                <h2 id="cart-drawer-title" className="text-base sm:text-lg font-bold text-[#121619] truncate">
                  سلة الطلب وإتمام الدفع الآمن
                </h2>
                {cartStore && (
                  <p className="text-xs text-[#4B5563] mt-0.5 truncate">
                    الطلب من: {cartStore.name} ({cartStore.governorate} -{' '}
                    {cartStore.district})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="إغلاق السلة"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#4B5563] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-6">
              {cart.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <ShoppingBag className="w-10 h-10 text-[#9CA3AF] mx-auto" />
                  <p className="text-sm font-medium text-[#121619]">
                    سلة الطلبات فارغة حالياً
                  </p>
                  <p className="text-xs text-[#4B5563]">
                    اختر منتجات أو خدمات من المتاجر لإضافتها وحساب رسوم التوصيل تلقائياً.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {cart.map((entry) => (
                      <div
                        key={entry.product.id}
                        className="flex items-center justify-between gap-3 p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#121619] truncate">
                            {entry.product.title}
                            {entry.offerId ? ' (بسعر العرض)' : ''}
                          </div>
                          <div className="text-xs text-[#4B5563] font-mono-num mt-0.5">
                            {formatYER(entry.effectiveUnitPrice)} × {entry.qty}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(entry.product.id, -1)}
                            aria-label={`إنقاص كمية ${entry.product.title}`}
                            className="p-1.5 bg-white border border-[#E2DFD7] rounded hover:bg-[#ECEAE3] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold font-mono-num">
                            {entry.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(entry.product.id, 1)}
                            aria-label={`زيادة كمية ${entry.product.title}`}
                            className="p-1.5 bg-white border border-[#E2DFD7] rounded hover:bg-[#ECEAE3] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQty(entry.product.id, -entry.qty)
                            }
                            aria-label={`حذف ${entry.product.title}`}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    id="checkout-form"
                    onSubmit={handleCheckoutSubmit}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="chk-name"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          اسم المستلم
                        </label>
                        <input
                          id="chk-name"
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder={currentUser?.name || 'الاسم الكامل'}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="chk-phone"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          رقم الجوال / الواتساب
                        </label>
                        <input
                          id="chk-phone"
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder={currentUser?.phone || '77xxxxxxx'}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="chk-gov"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          محافظة التوصيل
                        </label>
                        <select
                          id="chk-gov"
                          value={dropoffGov}
                          onChange={(e) => {
                            const g = e.target.value;
                            setDropoffGov(g);
                            const firstDist =
                              governorates.find((x) => x.name === g)
                                ?.districts[0] || '';
                            setDropoffDistrict(firstDist);
                          }}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          {governorates.map((g) => (
                            <option key={g.id} value={g.name}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="chk-dist"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          مديرية التوصيل
                        </label>
                        <select
                          id="chk-dist"
                          value={dropoffDistrict}
                          onChange={(e) => setDropoffDistrict(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          {districtsForCheckout.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="chk-address"
                        className="block text-xs font-semibold text-[#121619]"
                      >
                        العنوان التفصيلي ونقطة الاستلام (GPS / المعلم الأقرب)
                      </label>
                      <input
                        id="chk-address"
                        type="text"
                        required
                        value={dropoffAddress}
                        onChange={(e) => setDropoffAddress(e.target.value)}
                        placeholder="مثال: شارع حدة - أمام مركز الكميم التجاري"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg">
                        <button
                          type="button"
                          onClick={handleCaptureCheckoutGps}
                          disabled={gpsLoading}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] bg-[#121619] text-white text-xs font-semibold rounded-lg hover:bg-[#272D33] cursor-pointer"
                        >
                          <LocateFixed className="w-3.5 h-3.5 text-[#D4A459]" />
                          <span>
                            {gpsLoading
                              ? 'جاري تحديد إحداثيات GPS...'
                              : 'تحديد موقعي الفعلي (GPS)'}
                          </span>
                        </button>

                        {dropoffLat !== null && dropoffLng !== null ? (
                          <div className="flex items-center gap-2 text-[11px] font-mono-num text-[#0E7C5B] font-semibold">
                            <span>
                              {dropoffLat.toFixed(5)}, {dropoffLng.toFixed(5)}
                              {gpsAccuracy ? ` (±${gpsAccuracy}م)` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDropoffLat(null);
                                setDropoffLng(null);
                                setGpsAccuracy(null);
                                setGpsNote('');
                              }}
                              className="text-red-700 underline font-sans cursor-pointer"
                            >
                              مسح
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#4B5563]">
                            {gpsNote || 'اختياري: ثبت موقعك بدقة لوصول السائق مباشرة'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="chk-wallet"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          وسيلة الدفع
                        </label>
                        <select
                          id="chk-wallet"
                          value={paymentMethod}
                          onChange={(e) =>
                            setPaymentMethod(e.target.value as WalletProvider)
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          {activePaymentMethods.map((pm) => {
                            const codDisabled =
                              pm.code === 'cod' && !codEligibility.isCodAllowed;
                            return (
                              <option
                                key={pm.code}
                                value={pm.code}
                                disabled={codDisabled}
                              >
                                {pm.nameAr ||
                                  WALLET_LABELS[pm.code as WalletProvider] ||
                                  pm.code}
                                {codDisabled ? ' (موقوف مؤقتاً)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="chk-promo"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          كود الخصم (اختياري)
                        </label>
                        <input
                          id="chk-promo"
                          type="text"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value)}
                          placeholder="جرب KANZ10"
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="chk-sched-date"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          تاريخ موعد الزيارة/التوصيل (اختياري)
                        </label>
                        <input
                          id="chk-sched-date"
                          type="date"
                          value={scheduledDate}
                          onChange={(e) => setScheduledDate(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="chk-sched-slot"
                          className="block text-xs font-semibold text-[#121619] mb-1"
                        >
                          الفترة الزمنية المفضلة
                        </label>
                        <select
                          id="chk-sched-slot"
                          value={scheduledSlot}
                          onChange={(e) => setScheduledSlot(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg"
                        >
                          <option value="">فوري حسب الجاهزية</option>
                          <option value="صباحاً (09:00 - 12:00)">
                            صباحاً (09:00 - 12:00)
                          </option>
                          <option value="عصراً (03:00 - 06:00)">
                            عصراً (03:00 - 06:00)
                          </option>
                          <option value="مساءً (06:00 - 09:30)">
                            مساءً (06:00 - 09:30)
                          </option>
                        </select>
                      </div>
                    </div>

                    {!codEligibility.isCodAllowed && (
                      <div
                        data-testid="cod-blocked-notice"
                        className="p-3 bg-amber-50 border border-amber-300 text-amber-900 rounded-lg text-xs leading-relaxed"
                      >
                        {codEligibility.reason}
                      </div>
                    )}

                    {!payFromWallet &&
                      paymentMethod === 'cod' &&
                      codEligibility.requiresHighValueConfirmation && (
                        <label
                          htmlFor="chk-high-value-confirm"
                          className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs cursor-pointer"
                        >
                          <input
                            id="chk-high-value-confirm"
                            type="checkbox"
                            checked={highValueConfirmed}
                            onChange={(e) =>
                              setHighValueConfirmed(e.target.checked)
                            }
                            className="w-4 h-4 mt-0.5 accent-[#0E7C5B] shrink-0"
                          />
                          <div className="space-y-0.5">
                            <div className="font-bold text-amber-950">
                              تأكيد طلب دفع عند الاستلام عالي القيمة (≥ 50,000 ر.ي)
                            </div>
                            <p className="text-[11px] text-amber-900 leading-relaxed">
                              أؤكد التزامي باستلام الشحنة وسداد كامل المبلغ للكابتن عند التسليم، أو الدفع الفوري عبر QR عند الباب.
                            </p>
                          </div>
                        </label>
                      )}

                    {/* Pay from Platform Wallet Balance option */}
                    {currentUser && currentUser.walletBalance > 0 && (
                      <label className="flex items-center justify-between p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg text-xs cursor-pointer">
                        <div>
                          <span className="font-semibold text-[#121619]">
                            خصم الإجمالي مباشرة من رصيد محفظتي في المنصة
                          </span>
                          <div className="text-[#4B5563] font-mono-num">
                            الرصيد المتاح: {formatYER(currentUser.walletBalance)}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={payFromWallet}
                          onChange={(e) => setPayFromWallet(e.target.checked)}
                          className="w-4 h-4 accent-[#0E7C5B]"
                        />
                      </label>
                    )}

                    {!payFromWallet && paymentMethod !== 'cod' && (
                      <div className="p-3 bg-[#F7F6F2] border border-[#E2DFD7] rounded-lg space-y-2">
                        {(() => {
                          const selectedPm = activePaymentMethods.find(
                            (m) => m.code === paymentMethod
                          );
                          const account =
                            selectedPm?.accountNumber ||
                            (paymentMethod === 'onecash'
                              ? config.platformOneCashAccount || '770338281'
                              : config.platformJaibAccount || '770338281');
                          return (
                            <div className="text-[11px] text-[#4B5563] space-y-1">
                              <div>
                                حول المبلغ إلى حساب ضمان كنز اليمن رقم{' '}
                                <strong className="font-mono-num text-[#121619]">
                                  {account}
                                </strong>{' '}
                                ثم أدخل رقم الإشعار:
                              </div>
                              {selectedPm?.instructions && (
                                <div className="text-[11px] text-[#0E7C5B] font-medium">
                                  {selectedPm.instructions}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        <div>
                          <label htmlFor="chk-ref" className="sr-only">
                            رقم الحوالة / الإشعار
                          </label>
                          <input
                            id="chk-ref"
                            type="text"
                            value={paymentRef}
                            onChange={(e) => setPaymentRef(e.target.value)}
                            placeholder="رقم الحوالة / الإشعار (مثال: JB-992140)"
                            className="w-full px-3 py-2 text-sm bg-white border border-[#D1CEC5] rounded-lg font-mono-num"
                          />
                        </div>
                      </div>
                    )}

                    {/* Transparent Price + Delivery + Escrow Breakdown */}
                    <div className="p-4 bg-[#F7F6F2] border border-[#E2DFD7] rounded-xl space-y-2 text-xs">
                      <div className="flex items-center justify-between text-[#4B5563]">
                        <span>ثمن المنتجات / الخدمة</span>
                        <span className="font-mono-num font-semibold text-[#121619]">
                          {formatYER(rawCartSubtotal)}
                        </span>
                      </div>
                      {promoDiscount > 0 && (
                        <div className="flex items-center justify-between text-[#0E7C5B]">
                          <span>خصم الكوبون الترويجي (10%)</span>
                          <span className="font-mono-num font-semibold">
                            -{formatYER(promoDiscount)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-[#4B5563]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#0E7C5B]" />
                          رسوم التوصيل ({cartStore?.district} ← {dropoffDistrict})
                        </span>
                        <span className="font-mono-num font-semibold text-[#121619]">
                          {formatYER(financialsPreview.deliveryFee)}
                        </span>
                      </div>
                      {zonePricing && (
                        <div className="flex items-center justify-between text-[11px] text-[#0E7C5B] bg-white/70 border border-[#E2DFD7] rounded-lg px-2.5 py-1.5">
                          <span>{zonePricing.zoneDescriptionAr}</span>
                          <span className="font-mono-num font-semibold">
                            ~{zonePricing.estimatedMinutes} دقيقة
                          </span>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[#E2DFD7] flex items-center justify-between text-sm font-bold text-[#121619]">
                        <span>الإجمالي المطلوب سداده</span>
                        <span className="font-mono-num text-[#0E7C5B]">
                          {formatYER(financialsPreview.totalCustomerPayable)}
                        </span>
                      </div>
                      <div
                        data-testid="chk-trust-escrow-summary"
                        className="mt-1 p-3 bg-[#ECFDF5] border border-[#0E7C5B]/30 rounded-xl flex items-start gap-2 text-[11px] text-[#065F46]"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#0E7C5B] shrink-0 mt-0.5" />
                        <div className="space-y-0.5 leading-relaxed">
                          <div className="font-bold text-[#0E7C5B]">
                            ضمان كنز اليمن المالي المعتمد (Escrow 2.0)
                          </div>
                          <p>
                            مبلغك محجوز بأمان ولا يُفرج للتاجر والكابتن إلا بعد
                            تسليم الطلب وتأكيدك برمز الأمان السري (PIN / QR).
                          </p>
                        </div>
                      </div>
                    </div>

                    {checkoutError && (
                      <div
                        role="alert"
                        className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg"
                      >
                        {checkoutError}
                      </div>
                    )}
                  </form>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="px-5 sm:px-6 py-4 border-t border-[#E2DFD7] bg-white shrink-0">
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="w-full py-3 bg-[#0E7C5B] text-white text-sm font-bold rounded-lg hover:bg-[#0B6449] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Wallet className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'جاري تأكيد وحفظ الطلب...'
                      : `تأكيد الطلب وإرساله (${formatYER(financialsPreview.totalCustomerPayable)})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Craftsman Custom Inspection & Quote Request Modal */}
      {quoteStoreTarget && onRequestCraftQuote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="طلب معاينة وتسعير مهني"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuoteStoreTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white w-full max-w-lg rounded-2xl border border-[#E2DFD7] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#121619]">
                  طلب معاينة وتسعير مهني
                </h2>
                <p className="text-xs text-[#4B5563]">
                  {quoteStoreTarget.name} · رسوم المعاينة:{' '}
                  <span className="font-mono-num font-semibold text-[#0E7C5B]">
                    {formatYER(quoteStoreTarget.baseInspectionFee ?? 3000)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuoteStoreTarget(null)}
                aria-label="إغلاق نافذة المعاينة"
                className="p-2 rounded-lg text-[#4B5563] hover:bg-[#F7F6F2] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setQuoteErr('');
                setQuoteSaving(true);
                try {
                  await onRequestCraftQuote({
                    storeId: quoteStoreTarget.id,
                    problemTitle: quoteTitle,
                    problemDescription: quoteDesc,
                    governorate: quoteGov,
                    district: quoteDist,
                    address: quoteAddress,
                    urgency: quoteUrgency,
                    preferredDate: quoteDate || undefined,
                    preferredSlot: quoteSlot || undefined,
                  });
                  setQuoteStoreTarget(null);
                  setQuoteTitle('');
                  setQuoteDesc('');
                  setShareNote(
                    `تم إرسال طلب المعاينة والتسعير إلى ${quoteStoreTarget.name}.`
                  );
                } catch (err) {
                  setQuoteErr(
                    err instanceof Error
                      ? err.message
                      : 'تعذر إرسال طلب المعاينة.'
                  );
                } finally {
                  setQuoteSaving(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label
                  htmlFor="quote-title"
                  className="block font-semibold text-[#121619] mb-1"
                >
                  عنوان العطل أو الخدمة المطلوبة
                </label>
                <input
                  id="quote-title"
                  type="text"
                  required
                  value={quoteTitle}
                  onChange={(e) => setQuoteTitle(e.target.value)}
                  placeholder="مثال: صيانة إنفيرتر الطاقة الشمسية أو تسريب سباكة"
                  className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="quote-desc"
                  className="block font-semibold text-[#121619] mb-1"
                >
                  وصف تفصيلي للمشكلة
                </label>
                <textarea
                  id="quote-desc"
                  rows={3}
                  required
                  value={quoteDesc}
                  onChange={(e) => setQuoteDesc(e.target.value)}
                  placeholder="اشرح الأعراض، نوع الجهاز، وأي قطع مطلوبة..."
                  className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="quote-gov"
                    className="block font-semibold text-[#121619] mb-1"
                  >
                    المحافظة
                  </label>
                  <select
                    id="quote-gov"
                    value={quoteGov}
                    onChange={(e) => {
                      const g = e.target.value;
                      setQuoteGov(g);
                      setQuoteDist(
                        governorates.find((x) => x.name === g)?.districts[0] ||
                          ''
                      );
                    }}
                    className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.name}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="quote-dist"
                    className="block font-semibold text-[#121619] mb-1"
                  >
                    المديرية
                  </label>
                  <select
                    id="quote-dist"
                    value={quoteDist}
                    onChange={(e) => setQuoteDist(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                  >
                    {(
                      governorates.find((g) => g.name === quoteGov)
                        ?.districts || ['السبعين']
                    ).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="quote-address"
                  className="block font-semibold text-[#121619] mb-1"
                >
                  العنوان التفصيلي
                </label>
                <input
                  id="quote-address"
                  type="text"
                  required
                  value={quoteAddress}
                  onChange={(e) => setQuoteAddress(e.target.value)}
                  placeholder="الحي، الشارع، وأقرب معلم"
                  className="w-full px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="quote-urgency"
                    className="block font-semibold text-[#121619] mb-1.5"
                  >
                    الأولوية
                  </label>
                  <select
                    id="quote-urgency"
                    value={quoteUrgency}
                    onChange={(e) =>
                      setQuoteUrgency(
                        e.target.value as 'normal' | 'urgent' | 'emergency'
                      )
                    }
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="normal">عادي</option>
                    <option value="urgent">عاجل</option>
                    <option value="emergency">طوارئ</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="quote-date"
                    className="block font-semibold text-[#121619] mb-1.5"
                  >
                    التاريخ المفضل
                  </label>
                  <input
                    id="quote-date"
                    type="date"
                    value={quoteDate}
                    onChange={(e) => setQuoteDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl font-mono-num"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quote-slot"
                    className="block font-semibold text-[#121619] mb-1.5"
                  >
                    الفترة
                  </label>
                  <select
                    id="quote-slot"
                    value={quoteSlot}
                    onChange={(e) => setQuoteSlot(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="صباحاً (09:00 - 12:00)">صباحاً</option>
                    <option value="عصراً (03:00 - 06:00)">عصراً</option>
                    <option value="مساءً (06:00 - 09:30)">مساءً</option>
                  </select>
                </div>
              </div>

              {quoteErr && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg">
                  {quoteErr}
                </div>
              )}

              <button
                type="submit"
                disabled={quoteSaving}
                className="w-full py-2.5 bg-[#0E7C5B] text-white font-semibold rounded-lg hover:bg-[#0B6449] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CalendarClock className="w-4 h-4" />
                <span>
                  {quoteSaving
                    ? 'جاري إرسال الطلب...'
                    : 'إرسال طلب المعاينة والتسعير'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Product Video Preview Modal */}
      {videoPreviewProduct && videoPreviewProduct.videoUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`فيديو ${videoPreviewProduct.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setVideoPreviewProduct(null);
          }}
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4"
        >
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-[#E2DFD7] max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Video className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                <h3 className="text-sm font-bold text-[#121619] truncate">
                  فيديو المنتج: {videoPreviewProduct.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVideoPreviewProduct(null)}
                aria-label="إغلاق عرض الفيديو"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-black flex-1 min-h-0 overflow-y-auto">
              {extractYouTubeEmbedUrl(videoPreviewProduct.videoUrl) ? (
                <iframe
                  src={extractYouTubeEmbedUrl(videoPreviewProduct.videoUrl) || undefined}
                  title={videoPreviewProduct.title}
                  className="w-full h-72 sm:h-96 rounded-xl"
                  allowFullScreen
                />
              ) : (
                <video
                  src={videoPreviewProduct.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[70vh] rounded-xl object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <DocumentExportModal spec={exportSpec} onClose={() => setExportSpec(null)} />

      {/* Category Products Explorer & Multi-Item Quick-Add Modal */}
      {modalMainCategory && (
        <div
          data-testid="category-products-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`منتجات قسم ${modalMainCategory.name}`}
          className="fixed inset-0 z-[65] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setCategoryModalMainId(null);
            }
          }}
        >
          <div className="bg-white w-full max-w-6xl rounded-2xl border border-[#E2DFD7] shadow-2xl flex flex-col h-[92dvh] max-h-[92dvh] overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 bg-[#FAF9F6] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-11 sm:w-14 sm:h-12 rounded-xl overflow-hidden border border-[#D1CEC5] shrink-0 bg-white">
                  <img
                    src={resolveCategoryLiveImage(
                      modalMainCategory,
                      stores,
                      products,
                      categories
                    )}
                    alt={modalMainCategory.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-[#121619] truncate">
                      {modalMainCategory.name}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-[#E6F4EF] text-[#0E7C5B] text-[11px] font-bold font-mono-num">
                      {modalAllCategoryProducts.length} صنف
                    </span>
                  </div>
                  {modalMainCategory.description && (
                    <p className="text-xs text-[#4B5563] line-clamp-1 mt-0.5">
                      {modalMainCategory.description}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCategoryModalMainId(null)}
                aria-label="إغلاق نافذة منتجات القسم"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#121619] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Unified Scrollable Workspace (Filters + Products Grid) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F7F6F2] p-4 sm:p-6 space-y-4">
            {/* Modal Search, Subcategory & Store Filters */}
            <div className="p-3.5 rounded-2xl border border-[#E2DFD7] space-y-2.5 bg-white">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={categoryModalSearch}
                    onChange={(e) => setCategoryModalSearch(e.target.value)}
                    aria-label="البحث داخل منتجات القسم"
                    placeholder={`ابحث داخل قسم ${modalMainCategory.name}...`}
                    className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  />
                </div>
                {modalAvailableStores.length > 1 && (
                  <select
                    aria-label="تصفية حسب المتجر داخل القسم"
                    value={categoryModalStoreId}
                    onChange={(e) => setCategoryModalStoreId(e.target.value)}
                    className="px-3 py-2 text-xs font-semibold bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                  >
                    <option value="all">
                      كل المتاجر ({modalAvailableStores.length})
                    </option>
                    {modalAvailableStores.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {modalSubCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setCategoryModalSubId('all')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                      categoryModalSubId === 'all'
                        ? 'bg-[#121619] text-white border-[#121619]'
                        : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                    }`}
                  >
                    الكل ({modalAllCategoryProducts.length})
                  </button>
                  {modalSubCategories.map((sub) => {
                    const subCount = countMatchingItemsForCategory(
                      modalAllCategoryProducts,
                      categories,
                      sub.id,
                      (p) => storeById.get(p.storeId)
                    );
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCategoryModalSubId(sub.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                          categoryModalSubId === sub.id
                            ? 'bg-[#121619] text-white border-[#121619]'
                            : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                        }`}
                      >
                        {sub.name}{' '}
                        <span className="font-mono-num opacity-80">
                          ({subCount})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {pendingSwitchProduct && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-amber-950 font-medium">
                    سلتك الحالية تخص{' '}
                    <strong>{cartStore?.name || 'متجر آخر'}</strong>. هل تريد
                    استبدال السلة لبدء طلب جديد من{' '}
                    <strong>
                      {storeById.get(pendingSwitchProduct.product.storeId)?.name ||
                        'هذا المتجر'}
                    </strong>{' '}
                    وإضافة «{pendingSwitchProduct.product.title}»؟
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(
                          pendingSwitchProduct.product,
                          pendingSwitchProduct.offer,
                          { openDrawer: false }
                        );
                        setPendingSwitchProduct(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0E7C5B] text-white font-bold cursor-pointer"
                    >
                      استبدال السلة وإضافة الصنف
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingSwitchProduct(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold cursor-pointer"
                    >
                      إبقاء السلة الحالية
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Products Grid */}
            <div>
              {modalFilteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#121619]">
                    لا توجد أصناف مطابقة داخل هذا القسم حالياً
                  </p>
                  <p className="text-xs text-[#4B5563]">
                    جرّب مسح نص البحث أو اختيار «الكل» من الأقسام الفرعية أعلاه.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {modalFilteredProducts.map((prod) => {
                    const parentStore = storeById.get(prod.storeId);
                    const storeOpen = parentStore ? parentStore.isOpen : true;
                    const activeOffer = (
                      activeOffersByStoreId.get(prod.storeId) || []
                    ).find((o) => o.productId === prod.id);
                    const effectivePrice = activeOffer
                      ? activeOffer.offerPrice
                      : prod.price;
                    const inCartEntry = cart.find(
                      (e) =>
                        e.product.id === prod.id &&
                        e.offerId === activeOffer?.id
                    );
                    const inCartQty = inCartEntry?.qty || 0;
                    const prodLabels = resolveItemCategoryLabels(prod, categories);

                    return (
                      <article
                        key={prod.id}
                        data-testid={`category-modal-product-${prod.id}`}
                        className={`bg-white rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                          inCartQty > 0
                            ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]/30'
                            : 'border-[#E2DFD7]'
                        }`}
                      >
                        <div>
                          <div className="relative h-36 bg-[#FAF9F6] overflow-hidden">
                            <img
                              src={
                                sanitizeSafeMediaUrl(prod.image, '') ||
                                resolveCategoryLiveImage(
                                  modalMainCategory,
                                  stores,
                                  products,
                                  categories
                                )
                              }
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {activeOffer && (
                              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold">
                                عرض خاص
                              </span>
                            )}
                            <div className="absolute bottom-2 left-2 flex items-center gap-1">
                              {onToggleFollowProduct && currentUser && (
                                <button
                                  type="button"
                                  onClick={() => void handleBellFollowProduct(prod)}
                                  aria-label={
                                    followedProductSet.has(prod.id)
                                      ? `إيقاف تنبيهات ${prod.title}`
                                      : `متابعة تنبيهات ${prod.title}`
                                  }
                                  title={
                                    followedProductSet.has(prod.id)
                                      ? 'تتابع تنبيهات السلعة'
                                      : 'تنبيهات السلعة'
                                  }
                                  className={`p-1.5 rounded-lg shadow-xs backdrop-blur-xs transition-colors cursor-pointer ${
                                    followedProductSet.has(prod.id)
                                      ? 'bg-[#0E7C5B] text-white'
                                      : 'bg-white/90 text-[#121619] hover:text-[#0E7C5B] hover:bg-white'
                                  }`}
                                >
                                  <Bell
                                    className={`w-3.5 h-3.5 ${
                                      followedProductSet.has(prod.id) ? 'fill-white' : ''
                                    }`}
                                  />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setQuickViewProduct(prod)}
                                aria-label={`عرض سريع لـ ${prod.title}`}
                                title="عرض سريع"
                                className="p-1.5 rounded-lg bg-white/90 text-[#121619] hover:text-[#0E7C5B] shadow-xs hover:bg-white backdrop-blur-xs transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {inCartQty > 0 && (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0E7C5B] text-white text-[10px] font-bold font-mono-num">
                                <Check className="w-3 h-3" />
                                <span>في السلة ({inCartQty})</span>
                              </span>
                            )}
                          </div>

                          <div className="p-3.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5563]">
                              <span className="font-semibold text-[#0E7C5B] truncate">
                                {parentStore?.name || 'متجر معتمد'}
                              </span>
                              <span
                                className={`shrink-0 font-semibold ${
                                  storeOpen ? 'text-[#0E7C5B]' : 'text-red-700'
                                }`}
                              >
                                {storeOpen ? 'مفتوح' : 'مغلق'}
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-[#121619] line-clamp-1">
                              {prod.title}
                            </h3>
                            <div className="text-[11px] text-[#6B7280]">
                              {prodLabels.subName || prodLabels.mainName} ·{' '}
                              {prod.unitLabel || 'قطعة'}
                            </div>
                            <p className="text-xs text-[#4B5563] line-clamp-2 leading-relaxed">
                              {prod.description}
                            </p>
                          </div>
                        </div>

                        <div className="px-3.5 py-3 border-t border-[#E2DFD7] flex items-center justify-between gap-2 bg-[#FAF9F6]">
                          <div className="font-mono-num">
                            <div className="text-sm font-bold text-[#0E7C5B]">
                              {formatYER(effectivePrice)}
                            </div>
                            {activeOffer && (
                              <div className="text-[11px] text-[#6B7280] line-through">
                                {formatYER(prod.price)}
                              </div>
                            )}
                          </div>

                          {!prod.inStock || !storeOpen ? (
                            <span className="px-2.5 py-1.5 rounded-lg bg-[#E5E7EB] text-[#4B5563] text-[11px] font-semibold">
                              {!prod.inStock ? 'نفذت الكمية' : 'المتجر مغلق'}
                            </span>
                          ) : inCartQty > 0 ? (
                            <div className="inline-flex items-center gap-1.5 bg-white border border-[#0E7C5B] rounded-lg p-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(prod.id, -1, activeOffer?.id)
                                }
                                aria-label={`إنقاص كمية ${prod.title}`}
                                className="w-7 h-7 flex items-center justify-center rounded-md bg-[#F7F6F2] text-[#121619] hover:bg-[#E2DFD7] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="min-w-[24px] text-center text-xs font-bold font-mono-num text-[#121619]">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleModalQuickAdd(prod, activeOffer)}
                                aria-label={`زيادة كمية ${prod.title}`}
                                className="w-7 h-7 flex items-center justify-center rounded-md bg-[#0E7C5B] text-white hover:bg-[#0B6449] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleModalQuickAdd(prod, activeOffer)}
                              aria-label={`إضافة ${prod.title} للسلة`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold text-white cursor-pointer"
                              style={{ backgroundColor: marketPalette.ctaBg }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>أضف للسلة</span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
            </div>

            {/* Modal Sticky Multi-Add Cart Summary Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-[#E2DFD7] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                <ShoppingBag className="w-4 h-4 text-[#0E7C5B] shrink-0" />
                {totalItemsInCart > 0 ? (
                  <>
                    <span className="font-bold text-[#121619] font-mono-num">
                      {totalItemsInCart} صنف في السلة
                    </span>
                    <span className="text-[#6B7280]">·</span>
                    <span className="font-bold text-[#0E7C5B] font-mono-num">
                      {formatYER(rawCartSubtotal)}
                    </span>
                    {cartStore && (
                      <span className="text-xs text-[#4B5563]">
                        ({cartStore.name})
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-[#4B5563]">
                    اضغط «أضف للسلة» على عدة أصناف لإضافتها متتالية قبل إتمام الطلب
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setCategoryModalMainId(null)}
                  className="px-3.5 py-2.5 min-h-[42px] text-xs font-semibold border border-[#D1CEC5] bg-[#F7F6F2] text-[#121619] rounded-xl cursor-pointer"
                >
                  متابعة التصفح
                </button>
                <button
                  type="button"
                  disabled={totalItemsInCart === 0}
                  onClick={() => {
                    setCategoryModalMainId(null);
                    setCartOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] text-xs sm:text-sm font-bold text-white rounded-xl disabled:opacity-45 cursor-pointer"
                  style={{ backgroundColor: marketPalette.ctaBg }}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span className="font-mono-num">
                    فتح السلة وإتمام الطلب ({totalItemsInCart})
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Store Products Explorer & Multi-Item Quick-Add Modal */}
      {storeProductsModalId && modalStore && (
        <div
          data-testid="store-products-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`منتجات متجر ${modalStore.name}`}
          className="fixed inset-0 z-[65] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setStoreProductsModalId(null);
            }
          }}
        >
          <div className="bg-white w-full max-w-6xl rounded-2xl border border-[#E2DFD7] shadow-2xl flex flex-col h-[92dvh] max-h-[92dvh] overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 bg-[#FAF9F6] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-11 sm:w-14 sm:h-12 rounded-xl overflow-hidden border border-[#D1CEC5] shrink-0 bg-white">
                  <img
                    src={modalStore.image}
                    alt={modalStore.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-[#121619] truncate">
                      {modalStore.name}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md bg-[#E6F4EF] text-[#0E7C5B] text-[11px] font-bold font-mono-num">
                      {modalStoreProducts.length} صنف متاح
                    </span>
                  </div>
                  {modalStore.tagline || modalStore.description ? (
                    <p className="text-xs text-[#4B5563] line-clamp-1 mt-0.5">
                      {modalStore.tagline || modalStore.description}
                    </p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStoreProductsModalId(null)}
                aria-label="إغلاق نافذة منتجات المتجر"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#121619] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Unified Scrollable Workspace (Filters + Products Grid) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F7F6F2] p-4 sm:p-6 space-y-4">
            {/* Modal Search & Category Filters */}
            <div className="p-3.5 rounded-2xl border border-[#E2DFD7] space-y-2.5 bg-white">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={storeModalSearch}
                  onChange={(e) => setStoreModalSearch(e.target.value)}
                  aria-label="البحث داخل منتجات المتجر"
                  placeholder={`ابحث داخل منتجات ${modalStore.name}...`}
                  className="w-full pr-9 pl-3 py-2 text-xs sm:text-sm bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl"
                />
              </div>

              {modalStoreCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setStoreModalCategory('all')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                      storeModalCategory === 'all'
                        ? 'bg-[#121619] text-white border-[#121619]'
                        : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                    }`}
                  >
                    كل الأقسام ({modalStoreProducts.length})
                  </button>
                  {modalStoreCategories.map((cat) => {
                    const catCount = modalStoreProducts.filter(
                      (p) => p.categoryId === cat.id || p.category === cat.id
                    ).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setStoreModalCategory(cat.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                          storeModalCategory === cat.id
                            ? 'bg-[#121619] text-white border-[#121619]'
                            : 'bg-[#F7F6F2] text-[#121619] border-[#E2DFD7]'
                        }`}
                      >
                        {cat.name}{' '}
                        <span className="font-mono-num opacity-80">
                          ({catCount})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Products Grid (4 columns) */}
            <div>
              {modalStoreFilteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E2DFD7] rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-[#121619]">
                    لا توجد أصناف مطابقة داخل هذا المتجر حالياً
                  </p>
                  <p className="text-xs text-[#4B5563]">
                    جرّب مسح نص البحث أو اختيار قسم آخر.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {modalStoreFilteredProducts.map((prod) => {
                    const storeOpen = modalStore.isOpen;
                    const activeOffer = (
                      activeOffersByStoreId.get(prod.storeId) || []
                    ).find((o) => o.productId === prod.id);
                    const effectivePrice = activeOffer
                      ? activeOffer.offerPrice
                      : prod.price;
                    const inCartEntry = cart.find(
                      (e) =>
                        e.product.id === prod.id &&
                        e.offerId === activeOffer?.id
                    );
                    const inCartQty = inCartEntry?.qty || 0;

                    return (
                      <article
                        key={prod.id}
                        data-testid={`store-modal-product-${prod.id}`}
                        className={`bg-white rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                          inCartQty > 0
                            ? 'border-[#0E7C5B] ring-1 ring-[#0E7C5B]/30'
                            : 'border-[#E2DFD7]'
                        }`}
                      >
                        <div>
                          <div className="relative h-36 bg-[#FAF9F6] overflow-hidden">
                            <img
                              src={
                                sanitizeSafeMediaUrl(prod.image, '') ||
                                modalStore.image
                              }
                              alt={prod.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            {activeOffer && (
                              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold">
                                عرض خاص
                              </span>
                            )}
                            <div className="absolute bottom-2 left-2 flex items-center gap-1">
                              {onToggleFollowProduct && currentUser && (
                                <button
                                  type="button"
                                  onClick={() => void handleBellFollowProduct(prod)}
                                  aria-label={
                                    followedProductSet.has(prod.id)
                                      ? `إيقاف تنبيهات ${prod.title}`
                                      : `متابعة تنبيهات ${prod.title}`
                                  }
                                  title={
                                    followedProductSet.has(prod.id)
                                      ? 'تتابع تنبيهات السلعة'
                                      : 'تنبيهات السلعة'
                                  }
                                  className={`p-1.5 rounded-lg shadow-xs backdrop-blur-xs transition-colors cursor-pointer ${
                                    followedProductSet.has(prod.id)
                                      ? 'bg-[#0E7C5B] text-white'
                                      : 'bg-white/90 text-[#121619] hover:text-[#0E7C5B] hover:bg-white'
                                  }`}
                                >
                                  <Bell
                                    className={`w-3.5 h-3.5 ${
                                      followedProductSet.has(prod.id) ? 'fill-white' : ''
                                    }`}
                                  />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setQuickViewProduct(prod)}
                                aria-label={`عرض سريع لـ ${prod.title}`}
                                title="عرض سريع"
                                className="p-1.5 rounded-lg bg-white/90 text-[#121619] hover:text-[#0E7C5B] shadow-xs hover:bg-white backdrop-blur-xs transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="p-3 space-y-1">
                            <div className="text-[10px] text-[#6B7280]">
                              {prod.unitLabel || 'قطعة'}
                            </div>
                            <h3 className="text-xs sm:text-sm font-bold text-[#121619] line-clamp-1">
                              {prod.title}
                            </h3>
                            <p className="text-[11px] text-[#4B5563] line-clamp-2 leading-relaxed">
                              {prod.description}
                            </p>
                          </div>
                        </div>

                        <div className="p-3 pt-2 border-t border-[#E2DFD7] flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs sm:text-sm font-bold font-mono-num text-[#0E7C5B]">
                              {formatYER(effectivePrice)}
                            </div>
                            {activeOffer && (
                              <div className="text-[10px] text-[#6B7280] line-through font-mono-num">
                                {formatYER(prod.price)}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            {inCartQty > 0 ? (
                              <div className="flex items-center gap-1 bg-[#E6F4EF] rounded-lg px-2 py-1">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(prod.id, -1, activeOffer?.id)}
                                  className="w-5 h-5 flex items-center justify-center font-bold text-[#0E7C5B] rounded bg-white cursor-pointer"
                                  aria-label="تقليل الكمية"
                                >
                                  -
                                </button>
                                <span className="text-xs font-bold font-mono-num text-[#0E7C5B] px-1">
                                  {inCartQty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleModalQuickAdd(prod, activeOffer)}
                                  className="w-5 h-5 flex items-center justify-center font-bold text-[#0E7C5B] rounded bg-white cursor-pointer"
                                  aria-label="زيادة الكمية"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!prod.inStock || !storeOpen}
                                onClick={() => handleModalQuickAdd(prod, activeOffer)}
                                className="px-3 py-1.5 bg-[#0E7C5B] text-white text-xs font-bold rounded-lg hover:bg-[#0B6449] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                              >
                                {!prod.inStock
                                  ? 'نفذت'
                                  : !storeOpen
                                    ? 'مغلق'
                                    : 'أضف للسلة'}
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-[#E2DFD7] bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-[#4B5563] font-mono-num">
                إجمالي السلة: <strong className="text-[#0E7C5B]">{totalItemsInCart} أصناف</strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStoreProductsModalId(null)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-xl border bg-[#F7F6F2] cursor-pointer"
                >
                  متابعة التصفح
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStoreProductsModalId(null);
                    setCartOpen(true);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white rounded-xl cursor-pointer"
                  style={{ backgroundColor: marketPalette.ctaBg }}
                >
                  فتح السلة وإتمام الطلب ({totalItemsInCart})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick View (العرض السريع) Modal */}
      {quickViewProduct && (
        <div
          data-testid="product-quick-view-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`عرض سريع: ${quickViewProduct.title}`}
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setQuickViewProduct(null);
            }
          }}
        >
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-[#E2DFD7] shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-[#E2DFD7] flex items-center justify-between gap-3 bg-[#FAF9F6] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="p-1.5 rounded-lg bg-[#E6F4EF] text-[#0E7C5B]">
                  <Eye className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-[#121619] truncate">
                  عرض سريع للمنتج
                </span>
                {quickViewProduct.storeId && (
                  <span className="text-xs text-[#4B5563] truncate hidden sm:inline">
                    · {storeById.get(quickViewProduct.storeId)?.name}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                aria-label="إغلاق العرض السريع"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#E2DFD7] bg-white text-[#121619] hover:bg-[#F7F6F2] shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                {/* Enlarged Image Section */}
                <div className="relative rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] overflow-hidden aspect-4/3 flex items-center justify-center">
                  <img
                    src={quickViewProduct.image}
                    alt={quickViewProduct.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  {quickViewOffer && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-md bg-amber-500 text-white text-xs font-bold shadow-xs">
                      عرض خاص
                    </span>
                  )}
                  {quickViewProduct.videoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const prod = quickViewProduct;
                        setQuickViewProduct(null);
                        setVideoPreviewProduct(prod);
                      }}
                      className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#121619]/90 text-white text-xs font-bold rounded-lg hover:bg-[#0E7C5B] cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>مشاهدة الفيديو</span>
                    </button>
                  )}
                </div>

                {/* Details Section */}
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B5563]">
                      <span className="font-semibold text-[#0E7C5B]">
                        {storeById.get(quickViewProduct.storeId)?.name || 'متجر معتمد'}
                      </span>
                      <span>·</span>
                      <span>{quickViewProduct.unitLabel || 'قطعة'}</span>
                      <span>·</span>
                      <span
                        className={`font-semibold ${
                          quickViewProduct.inStock ? 'text-[#0E7C5B]' : 'text-red-600'
                        }`}
                      >
                        {quickViewProduct.inStock ? 'متوفر' : 'غير متوفر'}
                      </span>
                    </div>

                    <h2 className="text-base sm:text-lg font-bold text-[#121619]">
                      {quickViewProduct.title}
                    </h2>

                    <div className="flex items-baseline gap-2 pt-1">
                      <span className="text-lg sm:text-xl font-bold font-mono-num text-[#0E7C5B]">
                        {formatYER(quickViewEffectivePrice)}
                      </span>
                      {quickViewOffer && (
                        <span className="text-xs text-[#6B7280] line-through font-mono-num">
                          {formatYER(quickViewProduct.price)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#4B5563] leading-relaxed">
                    {quickViewProduct.description || 'لا يوجد وصف تفصيلي إضافي لهذا الصنف.'}
                  </div>

                  {/* Cart Controls inside Quick View */}
                  <div className="pt-2 border-t border-[#E2DFD7] space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#121619]">الكمية المطلوبة:</span>
                      <div className="flex items-center gap-1.5 bg-[#F7F6F2] border border-[#D1CEC5] rounded-xl p-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (quickViewCartQty > 0) {
                              updateCartQty(quickViewProduct.id, -1, quickViewOffer?.id);
                            }
                          }}
                          disabled={quickViewCartQty === 0}
                          aria-label="تقليل الكمية"
                          className="w-7 h-7 flex items-center justify-center font-bold text-[#121619] rounded-lg bg-white disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-xs font-bold font-mono-num text-[#121619]">
                          {quickViewCartQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            addToCart(quickViewProduct, quickViewOffer ?? undefined, {
                              openDrawer: false,
                            });
                          }}
                          disabled={!quickViewProduct.inStock}
                          aria-label="زيادة الكمية"
                          className="w-7 h-7 flex items-center justify-center font-bold text-[#121619] rounded-lg bg-white disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!quickViewProduct.inStock}
                        onClick={() => {
                          if (quickViewCartQty === 0) {
                            addToCart(quickViewProduct, quickViewOffer ?? undefined);
                          }
                          setQuickViewProduct(null);
                          setCartOpen(true);
                        }}
                        className="flex-1 py-2.5 px-4 text-xs sm:text-sm font-bold text-white rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
                        style={{ backgroundColor: marketPalette.ctaBg }}
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>
                          {quickViewCartQty > 0
                            ? `إتمام الطلب (${quickViewCartQty})`
                            : 'إضافة للسلة والطلب'}
                        </span>
                      </button>
                      {onToggleFollowProduct && currentUser && (
                        <button
                          type="button"
                          onClick={() => void handleBellFollowProduct(quickViewProduct)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-bold rounded-xl border whitespace-nowrap cursor-pointer transition-colors ${
                            followedProductSet.has(quickViewProduct.id)
                              ? 'bg-[#0E7C5B] border-[#0E7C5B] text-white'
                              : 'border-[#D1CEC5] bg-[#F7F6F2] hover:bg-[#E2DFD7] text-[#121619]'
                          }`}
                        >
                          <Bell
                            className={`w-3.5 h-3.5 ${
                              followedProductSet.has(quickViewProduct.id)
                                ? 'fill-white'
                                : ''
                            }`}
                          />
                          <span>
                            {followedProductSet.has(quickViewProduct.id)
                              ? 'تتابع السلعة ✓'
                              : 'تنبيه الجديد'}
                          </span>
                        </button>
                      )}
                      {quickViewProduct.storeId && (
                        <button
                          type="button"
                          onClick={() => {
                            const storeId = quickViewProduct.storeId;
                            setQuickViewProduct(null);
                            setStoreProductsModalId(storeId);
                          }}
                          className="px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-[#D1CEC5] bg-[#F7F6F2] hover:bg-[#E2DFD7] text-[#121619] whitespace-nowrap cursor-pointer"
                        >
                          منتجات المتجر
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
