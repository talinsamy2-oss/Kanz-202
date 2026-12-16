import { lazy } from "react";
import type { AppSection } from "../components/TopNavbar";

const importers = {
  easy_mode: () =>
    import("../components/EasyModeView").then((m) => ({
      default: m.EasyModeView,
    })),
  storefront: () =>
    import("../components/StorefrontView").then((m) => ({
      default: m.StorefrontView,
    })),
  transport: () =>
    import("../components/DirectTransportView").then((m) => ({
      default: m.DirectTransportView,
    })),
  haraj: () =>
    import("../components/HarajMarketplaceView").then((m) => ({
      default: m.HarajMarketplaceView,
    })),
  real_estate: () =>
    import("../components/RealEstateView").then((m) => ({
      default: m.RealEstateView,
    })),
  tracking: () =>
    import("../components/OrderTrackingView").then((m) => ({
      default: m.OrderTrackingView,
    })),
  driver: () =>
    import("../components/DriverPortalView").then((m) => ({
      default: m.DriverPortalView,
    })),
  merchant: () =>
    import("../components/MerchantPortalView").then((m) => ({
      default: m.MerchantPortalView,
    })),
  craftsman: () =>
    import("../components/CraftsmanPortalView").then((m) => ({
      default: m.CraftsmanPortalView,
    })),
  admin: () =>
    import("../components/AdminDashboardView").then((m) => ({
      default: m.AdminDashboardView,
    })),
  business: () =>
    import("../components/business/WaslaBusinessView").then((m) => ({
      default: m.WaslaBusinessView,
    })),
  auth_gateway: () =>
    import("../components/AuthGatewayView").then((m) => ({
      default: m.AuthGatewayView,
    })),
  pending_approval: () =>
    import("../components/PendingApprovalView").then((m) => ({
      default: m.PendingApprovalView,
    })),
  auth_modal: () =>
    import("../components/AuthOtpModal").then((m) => ({
      default: m.AuthOtpModal,
    })),
  ai_widget: () =>
    import("../components/AiAssistantWidget").then((m) => ({
      default: m.AiAssistantWidget,
    })),
  ai_companion: () =>
    import("../components/KanzAICompanion").then((m) => ({
      default: m.KanzAICompanion,
    })),
  store_notifications_modal: () =>
    import("../components/StoreNotificationPrefsModal").then((m) => ({
      default: m.StoreNotificationPrefsModal,
    })),
  enhancements_modal: () =>
    import("../components/PlatformEnhancementsModal").then((m) => ({
      default: m.PlatformEnhancementsModal,
    })),
};

export const LazyEasyModeView = lazy(importers.easy_mode);
export const LazyStorefrontView = lazy(importers.storefront);
export const LazyDirectTransportView = lazy(importers.transport);
export const LazyHarajMarketplaceView = lazy(importers.haraj);
export const LazyRealEstateView = lazy(importers.real_estate);
export const LazyOrderTrackingView = lazy(importers.tracking);
export const LazyDriverPortalView = lazy(importers.driver);
export const LazyMerchantPortalView = lazy(importers.merchant);
export const LazyCraftsmanPortalView = lazy(importers.craftsman);
export const LazyAdminDashboardView = lazy(importers.admin);
export const LazyWaslaBusinessView = lazy(importers.business);
export const LazyAuthGatewayView = lazy(importers.auth_gateway);
export const LazyPendingApprovalView = lazy(importers.pending_approval);
export const LazyAuthOtpModal = lazy(importers.auth_modal);
export const LazyAiAssistantWidget = lazy(importers.ai_widget);
export const LazyKanzAICompanion = lazy(importers.ai_companion);
export const LazyStoreNotificationPrefsModal = lazy(
  importers.store_notifications_modal,
);
export const LazyPlatformEnhancementsModal = lazy(importers.enhancements_modal);

const prefetchedChunks = new Set<string>();

export function preloadSectionBundle(
  section: AppSection | "easy_mode" | "auth_gateway",
): void {
  if (prefetchedChunks.has(section)) return;
  const loader = importers[section as keyof typeof importers];
  if (!loader) return;
  prefetchedChunks.add(section);
  void loader().catch(() => {
    prefetchedChunks.delete(section);
  });
}
