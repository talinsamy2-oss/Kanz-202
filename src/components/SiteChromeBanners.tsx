import React from 'react';
import {
  ArrowLeft,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  Sparkles,
} from 'lucide-react';
import type {
  CommissionConfig,
  InterfacePromoBanner,
  PromoBannerPlacement,
  PromoBannerTargetSection,
  PromoBannerTone,
} from '../types/platform';
import {
  getBannersForPlacement,
  mergeSiteContent,
  sanitizeSafeLinkUrl,
  sanitizeSafeMediaUrl,
} from '../utils/siteContentEngine';
import type { AppSection } from './TopNavbar';

interface GlobalAnnouncementBarProps {
  config: CommissionConfig;
  onNavigateSection?: (section: AppSection) => void;
}

const ANNOUNCEMENT_TONE_CLASSES: Record<PromoBannerTone, string> = {
  emerald: 'bg-[#0E7C5B] text-white border-[#095E45]',
  dark: 'bg-[#121619] text-white border-[#272D33]',
  amber: 'bg-[#FEF3C7] text-[#78350F] border-[#F59E0B]/40',
};

function isAppSectionTarget(
  target: PromoBannerTargetSection
): target is Exclude<PromoBannerTargetSection, 'external'> {
  return target !== 'external';
}

export const GlobalAnnouncementBar: React.FC<GlobalAnnouncementBarProps> = ({
  config,
  onNavigateSection,
}) => {
  const content = mergeSiteContent(config.siteContent);
  if (!content.announcementEnabled || !content.announcementText.trim()) {
    return null;
  }

  const toneClass = ANNOUNCEMENT_TONE_CLASSES[content.announcementTone];
  const targetSection = isAppSectionTarget(content.announcementLinkSection)
    ? content.announcementLinkSection
    : null;

  return (
    <div
      role="region"
      aria-label="إعلان المنصة العام"
      className={`border-b px-3 sm:px-6 py-2 text-xs sm:text-[13px] ${toneClass}`}
    >
      <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-center sm:justify-between gap-2 text-center sm:text-right">
        <div className="flex items-center gap-2 font-medium">
          <Megaphone className="w-4 h-4 shrink-0" />
          <span>{content.announcementText}</span>
        </div>
        {content.announcementLinkLabel && onNavigateSection && targetSection && (
          <button
            type="button"
            onClick={() => onNavigateSection(targetSection)}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg font-bold text-xs transition-opacity hover:opacity-90 cursor-pointer shrink-0 ${
              content.announcementTone === 'amber'
                ? 'bg-[#78350F] text-white'
                : 'bg-white/15 text-white border border-white/25'
            }`}
          >
            <span>{content.announcementLinkLabel}</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

interface InterfacePromoBannersProps {
  config: CommissionConfig;
  placement: Exclude<PromoBannerPlacement, 'all'>;
  onNavigateSection?: (section: AppSection) => void;
  onSelectStore?: (storeId: string) => void;
  compact?: boolean;
}

const BANNER_CARD_STYLES: Record<
  PromoBannerTone,
  { container: string; badge: string; title: string; subtitle: string; cta: string }
> = {
  emerald: {
    container: 'bg-[#ECFDF5] border-[#A7F3D0]',
    badge: 'bg-[#0E7C5B] text-white',
    title: 'text-[#064E3B]',
    subtitle: 'text-[#065F46]',
    cta: 'bg-[#0E7C5B] hover:bg-[#0B6449] text-white',
  },
  dark: {
    container: 'bg-[#121619] border-[#272D33]',
    badge: 'bg-[#D4A459] text-[#121619]',
    title: 'text-white',
    subtitle: 'text-[#CBD5E1]',
    cta: 'bg-white hover:bg-[#F7F6F2] text-[#121619]',
  },
  amber: {
    container: 'bg-[#FDF8EE] border-[#E6CE9A]',
    badge: 'bg-[#B4741E] text-white',
    title: 'text-[#121619]',
    subtitle: 'text-[#5C4418]',
    cta: 'bg-[#121619] hover:bg-[#272D33] text-white',
  },
};

const STYLE_PRESET_CLASSES: Record<string, string> = {
  modern_flat: 'shadow-xs',
  gradient_glow: 'shadow-md bg-gradient-to-r from-emerald-50/80 via-white to-amber-50/50',
  glassmorphism: 'backdrop-blur-md bg-white/90 shadow-sm',
  bordered_classic: 'border-2 shadow-xs',
};

export const InterfacePromoBanners: React.FC<InterfacePromoBannersProps> = ({
  config,
  placement,
  onNavigateSection,
  onSelectStore,
  compact = false,
}) => {
  const content = mergeSiteContent(config.siteContent);
  const banners = getBannersForPlacement(content, placement);
  if (banners.length === 0) return null;

  const renderCta = (banner: InterfacePromoBanner, ctaClass: string) => {
    const safeExternal =
      banner.targetSection === 'external'
        ? sanitizeSafeLinkUrl(banner.externalUrl)
        : '';

    if (banner.targetSection === 'external' && safeExternal) {
      return (
        <a
          href={safeExternal}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${ctaClass}`}
        >
          <span>{banner.ctaLabel}</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </a>
      );
    }

    if (banner.targetStoreId && onSelectStore && onNavigateSection) {
      return (
        <button
          type="button"
          onClick={() => {
            onSelectStore(banner.targetStoreId!);
            onNavigateSection('storefront');
          }}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${ctaClass}`}
        >
          <span>{banner.ctaLabel}</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      );
    }

    if (onNavigateSection && isAppSectionTarget(banner.targetSection)) {
      return (
        <button
          type="button"
          onClick={() => onNavigateSection(banner.targetSection as AppSection)}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${ctaClass}`}
        >
          <span>{banner.ctaLabel}</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      );
    }

    return null;
  };

  return (
    <section
      aria-label="إعلانات وعروض الواجهة"
      className={compact ? 'space-y-3' : 'max-w-[1320px] mx-auto px-4 sm:px-6'}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {banners.map((banner) => {
          const styles = BANNER_CARD_STYLES[banner.tone];
          const stylePresetClass =
            STYLE_PRESET_CLASSES[banner.stylePreset || 'modern_flat'] || '';
          const safeImg = sanitizeSafeMediaUrl(banner.imageUrl, '');
          const isHero = banner.size === 'hero_large';
          const isCompact = banner.size === 'compact';

          let expiresText = '';
          if (banner.expiresAt) {
            const expTime = new Date(banner.expiresAt).getTime();
            const diffDays = Math.ceil((expTime - Date.now()) / (1000 * 60 * 60 * 24));
            if (diffDays > 0) {
              expiresText = `ينتهي خلال ${diffDays} يوم`;
            } else {
              expiresText = 'ينتهي قريباً';
            }
          }

          return (
            <article
              key={banner.id}
              className={`border rounded-2xl overflow-hidden flex flex-col sm:flex-row items-stretch justify-between gap-4 ${
                isHero ? 'lg:col-span-2 p-6 sm:p-8 bg-gradient-to-r from-[#0E7C5B]/10 via-white to-[#D4A459]/10' : 'p-4 sm:p-5'
              } ${styles.container} ${stylePresetClass}`}
            >
              <div className="flex-1 flex flex-col justify-between gap-3 min-w-0">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {banner.badgeText && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold w-fit ${styles.badge}`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{banner.badgeText}</span>
                      </span>
                    )}
                    {expiresText && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                        ⏳ {expiresText}
                      </span>
                    )}
                  </div>
                  <h2
                    className={`${isHero ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'} font-bold leading-snug ${styles.title}`}
                  >
                    {banner.title}
                  </h2>
                  {banner.subtitle && (
                    <p
                      className={`text-xs sm:text-sm leading-relaxed ${styles.subtitle}`}
                    >
                      {banner.subtitle}
                    </p>
                  )}
                </div>

                <div>{renderCta(banner, styles.cta)}</div>
              </div>

              {safeImg && (
                <div
                  className={`${
                    isHero ? 'sm:w-48 md:w-60 h-44 sm:h-auto' : 'sm:w-36 md:w-44 h-36 sm:h-auto'
                  } shrink-0 rounded-xl overflow-hidden border border-black/10 bg-black/10`}
                >
                  <img
                    src={safeImg}
                    alt={banner.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};

interface SiteFooterProps {
  config: CommissionConfig;
  onNavigateSection?: (section: AppSection) => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({
  config,
  onNavigateSection,
}) => {
  const content = mergeSiteContent(config.siteContent);
  if (!content.showFooter) return null;

  const logoSrc = sanitizeSafeMediaUrl(content.siteLogoUrl, '/icon.svg') || '/icon.svg';

  return (
    <footer className="bg-[#121619] text-[#E2DFD7] border-t border-white/10 mt-12">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 sm:py-10 grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src={logoSrc}
              alt={content.siteName}
              className="w-9 h-9 rounded-xl border border-white/15 object-cover bg-white/5"
            />
            <div>
              <div className="text-base font-bold text-white">
                {content.siteName}
              </div>
              <div className="text-xs text-[#94A3B8]">{content.siteTagline}</div>
            </div>
          </div>
          {content.footerAboutText && (
            <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed max-w-md">
              {content.footerAboutText}
            </p>
          )}
        </div>

        <div className="md:col-span-3 space-y-2.5">
          <div className="text-xs font-bold text-[#D4A459]">روابط الأقسام</div>
          <div className="flex flex-wrap md:flex-col gap-2 text-xs">
            {(
              [
                ['storefront', 'المتاجر والمهن'],
                ['transport', 'النقل المباشر والشحن'],
                ['haraj', 'سوق الحراج'],
                ['real_estate', 'سوق العقارات'],
                ['tracking', 'تتبع الطلبات'],
              ] as [AppSection, string][]
            ).map(([sec, label]) =>
              onNavigateSection ? (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onNavigateSection(sec)}
                  className="text-right text-[#CBD5E1] hover:text-white transition-colors cursor-pointer w-fit"
                >
                  {label}
                </button>
              ) : null
            )}
          </div>
        </div>

        <div className="md:col-span-4 space-y-2.5 text-xs">
          <div className="text-xs font-bold text-[#D4A459]">التواصل والدعم الرسمي</div>
          {content.supportPhone && (
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <Phone className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
              <span className="font-mono-num">{content.supportPhone}</span>
            </div>
          )}
          {config.supportWhatsappNumber && (
            <a
              href={`https://wa.me/${config.supportWhatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-[#CBD5E1] hover:text-white"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
              <span className="font-mono-num">
                واتساب: {config.supportWhatsappNumber}
              </span>
            </a>
          )}
          {content.supportEmail && (
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <Mail className="w-3.5 h-3.5 text-[#D4A459] shrink-0" />
              <span>{content.supportEmail}</span>
            </div>
          )}
          {content.supportAddress && (
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <MapPin className="w-3.5 h-3.5 text-[#D4A459] shrink-0" />
              <span>{content.supportAddress}</span>
            </div>
          )}
        </div>
      </div>

      {content.footerCopyright && (
        <div className="border-t border-white/10 px-4 sm:px-6 py-3.5 text-center text-xs text-[#94A3B8]">
          {content.footerCopyright}
        </div>
      )}
    </footer>
  );
};
