import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Compass,
  MoreHorizontal,
  PackageCheck,
  Shield,
  Store,
  Tag,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppShellModeId,
  BottomNavItemId,
  PlatformUser,
  SiteContentConfig,
} from '../types/platform';
import {
  buildDefaultDisplayPreferences,
  resolveBottomNavVisibility,
  splitCustomerBottomNavItems,
  type UserDisplayPreferences,
} from '../utils/displayPreferences';
import { hasPermission } from '../utils/permissions';
import { mergeSiteContent } from '../utils/siteContentEngine';
import { resolvePlatformSurfaceTheme } from '../utils/storefrontLayoutEngine';
import type { AppSection } from './TopNavbar';

interface MobileBottomNavProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  currentUser: PlatformUser | null;
  hasBusinessAccess?: boolean;
  siteContent?: SiteContentConfig;
  activeOrdersCount?: number;
  displayPrefs?: UserDisplayPreferences;
  shellMode?: AppShellModeId;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onSelectSection,
  currentUser,
  hasBusinessAccess = false,
  siteContent: rawSiteContent,
  activeOrdersCount = 0,
  displayPrefs,
  shellMode,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const moreCloseRef = useRef<HTMLButtonElement>(null);
  const siteContent = useMemo(
    () => mergeSiteContent(rawSiteContent),
    [rawSiteContent]
  );
  const surfaceTheme = useMemo(
    () => resolvePlatformSurfaceTheme(siteContent.platformSurfaceTheme),
    [siteContent.platformSurfaceTheme]
  );

  const effectivePrefs = useMemo(
    () => displayPrefs || buildDefaultDisplayPreferences(siteContent),
    [displayPrefs, siteContent]
  );

  const navItems = useMemo(() => {
    const portalTarget: {
      section: AppSection;
      label: string;
      icon: React.ReactNode;
      allowed: boolean;
    } = (() => {
      if (currentUser && hasPermission(currentUser, 'admin_dashboard')) {
        return {
          section: 'admin',
          label: 'الإدارة',
          icon: <Shield className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (
        currentUser &&
        hasPermission(currentUser, 'merchant_portal') &&
        currentUser.role !== 'craftsman'
      ) {
        return {
          section: 'merchant',
          label: 'متجري',
          icon: <Briefcase className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (
        currentUser &&
        (hasPermission(currentUser, 'craftsman_portal') ||
          currentUser.role === 'craftsman')
      ) {
        return {
          section: 'craftsman',
          label: 'مهنتي',
          icon: <Wrench className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (currentUser && hasPermission(currentUser, 'driver_portal')) {
        return {
          section: 'driver',
          label: 'التوصيل',
          icon: <Compass className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      if (hasBusinessAccess) {
        return {
          section: 'business',
          label: 'أعمال',
          icon: <Briefcase className="w-4 h-4 shrink-0" />,
          allowed: true,
        };
      }
      return {
        section: 'storefront',
        label: 'بوابتي',
        icon: <Briefcase className="w-4 h-4 shrink-0" />,
        allowed: false,
      };
    })();

    const candidates: {
      id: BottomNavItemId;
      section: AppSection;
      label: string;
      icon: React.ReactNode;
      allowed: boolean;
      badge?: number;
    }[] = [
      {
        id: 'storefront',
        section: 'storefront',
        label: 'المتاجر',
        icon: <Store className="w-4 h-4 shrink-0" />,
        allowed:
          currentUser?.role !== 'customer' &&
          hasPermission(currentUser, 'view_storefront'),
      },
      {
        id: 'haraj',
        section: 'haraj',
        label: 'الحراج',
        icon: <Tag className="w-4 h-4 shrink-0" />,
        allowed:
          currentUser?.role !== 'customer' &&
          hasPermission(currentUser, 'haraj_market'),
      },
      {
        id: 'real_estate',
        section: 'real_estate',
        label: 'العقارات',
        icon: <Building2 className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'real_estate_market'),
      },
      {
        id: 'transport',
        section: 'transport',
        label: 'النقل',
        icon: <Truck className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'direct_transport'),
      },
      {
        id: 'tracking',
        section: 'tracking',
        label: 'طلباتي',
        icon: <PackageCheck className="w-4 h-4 shrink-0" />,
        allowed: hasPermission(currentUser, 'track_orders'),
        badge: activeOrdersCount > 0 ? activeOrdersCount : undefined,
      },
      {
        id: 'portal',
        section: portalTarget.section,
        label: portalTarget.label,
        icon: portalTarget.icon,
        allowed: portalTarget.allowed,
      },
    ];

    return resolveBottomNavVisibility(candidates, effectivePrefs);
  }, [currentUser, hasBusinessAccess, activeOrdersCount, effectivePrefs]);

  const isCustomer = !currentUser || currentUser.role === 'customer';
  const { primaryItems, moreItems } = useMemo(
    () =>
      isCustomer
        ? splitCustomerBottomNavItems(navItems)
        : { primaryItems: navItems, moreItems: [] },
    [isCustomer, navItems]
  );

  useEffect(() => {
    if (!moreOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;

      const dialog = document.getElementById('mobile-bottom-nav-more');
      const focusable = dialog?.querySelectorAll<HTMLButtonElement>(
        'button:not([disabled])'
      );
      if (!focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const trigger = moreTriggerRef.current;
    moreCloseRef.current?.focus();
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      trigger?.focus();
    };
  }, [moreOpen]);

  const selectSection = (section: AppSection) => {
    onSelectSection(section);
    setMoreOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (!effectivePrefs.bottomNavEnabled || primaryItems.length === 0) {
    return null;
  }

  const showOnDesktop =
    effectivePrefs.bottomNavDesktopVisible && shellMode !== 'floating_dock';

  const activeSectionInMore = moreItems.some(
    (item) => item.section === activeSection
  );

  return (
    <>
      {moreOpen && moreItems.length > 0 && (
        <>
          <button
            type="button"
            aria-label="إغلاق قائمة المزيد"
            className="no-print fixed inset-0 z-40 bg-black/30 md:bg-black/20"
            onClick={() => setMoreOpen(false)}
          />
          <section
            id="mobile-bottom-nav-more"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-bottom-nav-more-title"
            className="no-print fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 mx-auto max-h-[60vh] max-w-lg overflow-y-auto rounded-xl border p-3 shadow-2xl"
            style={{
              backgroundColor: surfaceTheme.headerBg,
              borderColor: surfaceTheme.borderColor,
              color: surfaceTheme.textColor,
            }}
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 id="mobile-bottom-nav-more-title" className="text-sm font-bold">
                المزيد
              </h2>
              <button
                type="button"
                ref={moreCloseRef}
                aria-label="إغلاق قائمة المزيد"
                onClick={() => setMoreOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg"
                style={{ color: surfaceTheme.textMutedColor }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-1">
              {moreItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`bottom-nav-more-item-${item.id}`}
                  onClick={() => selectSection(item.section)}
                  aria-current={
                    activeSection === item.section ? 'page' : undefined
                  }
                  className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-right text-sm font-semibold"
                  style={
                    activeSection === item.section
                      ? {
                          backgroundColor: surfaceTheme.accentSoftBg,
                          color: surfaceTheme.accentColor,
                        }
                      : { color: surfaceTheme.textColor }
                  }
                >
                  {item.icon}
                  <span className="flex-1">{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className="min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold text-white"
                      style={{ backgroundColor: surfaceTheme.accentColor }}
                    >
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    <nav
      data-testid="mobile-bottom-nav"
      aria-label="شريط التنقل السفلي"
      className={`no-print fixed bottom-0 inset-x-0 z-40 border-t px-1.5 py-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-1 backdrop-blur-lg shadow-[0_-6px_20px_rgba(0,0,0,0.08)] ${
        showOnDesktop
          ? 'md:bottom-3 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:rounded-2xl md:border md:px-2.5 md:py-1.5 md:min-w-110 md:max-w-[92vw] md:shadow-xl'
          : 'md:hidden'
      }`}
      style={{
        backgroundColor: surfaceTheme.headerBg,
        borderColor: surfaceTheme.borderColor,
        color: surfaceTheme.textColor,
      }}
    >
      {primaryItems.map((item) => {
        const isActive = activeSection === item.section;
        return (
          <button
            key={item.id}
            type="button"
            data-testid={`bottom-nav-item-${item.id}`}
            onClick={() => selectSection(item.section)}
            aria-current={isActive ? 'page' : undefined}
            className="relative flex-1 min-w-0 min-h-11.5 px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer"
            style={
              isActive
                ? {
                    backgroundColor: surfaceTheme.accentSoftBg,
                    color: surfaceTheme.accentColor,
                  }
                : {
                    color: surfaceTheme.textMutedColor,
                  }
            }
          >
            <div className="relative flex items-center justify-center">
              {item.icon}
              {item.badge !== undefined && (
                <span
                  className="absolute -top-1.5 -left-2.5 min-w-4 h-4 px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center font-mono-num"
                  style={{ backgroundColor: surfaceTheme.accentColor }}
                >
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </div>
            <span
              className={`text-[10px] leading-tight truncate ${
                isActive ? 'font-extrabold' : 'font-semibold'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
      {moreItems.length > 0 && (
        <button
          type="button"
          ref={moreTriggerRef}
          data-testid="bottom-nav-item-more"
          onClick={() => setMoreOpen((open) => !open)}
          aria-expanded={moreOpen}
          aria-controls="mobile-bottom-nav-more"
          aria-current={activeSectionInMore ? 'page' : undefined}
          className="relative flex-1 min-w-0 min-h-11.5 px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer"
          style={
            activeSectionInMore || moreOpen
              ? {
                  backgroundColor: surfaceTheme.accentSoftBg,
                  color: surfaceTheme.accentColor,
                }
              : { color: surfaceTheme.textMutedColor }
          }
        >
          <MoreHorizontal className="h-4 w-4 shrink-0" />
          <span className="text-[10px] font-semibold leading-tight">المزيد</span>
        </button>
      )}
      </nav>
    </>
  );
};
