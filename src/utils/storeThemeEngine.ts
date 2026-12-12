import type {
  StoreBusinessType,
  StoreDisplayLayoutId,
  StoreDisplayThemeId,
} from '../types/platform';

export interface StoreTypePreset {
  id: StoreBusinessType;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
  defaultCategoryHint: string;
  recommendedTheme: StoreDisplayThemeId;
  recommendedLayout: StoreDisplayLayoutId;
  defaultCoverImage: string;
}

export interface StoreThemePreset {
  id: StoreDisplayThemeId;
  labelAr: string;
  subtitleAr: string;
  headerBg: string;
  headerText: string;
  headerSubtext: string;
  accentBg: string;
  accentHoverBg: string;
  accentText: string;
  surfaceTint: string;
  borderColor: string;
  badgeColor: string;
  isLightHeader?: boolean;
}

export interface StoreLayoutPreset {
  id: StoreDisplayLayoutId;
  labelAr: string;
  shortAr: string;
  descriptionAr: string;
  bestForAr: string;
}

export interface StoreTemplateSampleItem {
  title: string;
  price: number;
  unitLabel: string;
  categoryHint: string;
}

export interface StoreTemplatePack {
  id: string;
  titleAr: string;
  badgeAr: string;
  descriptionAr: string;
  sampleTagline: string;
  storeType: StoreBusinessType;
  displayTheme: StoreDisplayThemeId;
  displayLayout: StoreDisplayLayoutId;
  coverImage: string;
  previewItems: StoreTemplateSampleItem[];
}

export const STORE_TYPE_PRESETS: StoreTypePreset[] = [
  {
    id: 'retail_market',
    labelAr: 'متجر تجزئة وتموينات',
    shortAr: 'تجزئة وتموينات',
    descriptionAr: 'مناسب للبقالات، العطارة، السوبرماركت، والمنتجات الاستهلاكية اليومية.',
    defaultCategoryHint: 'بقالة ومواد غذائية',
    recommendedTheme: 'emerald_heritage',
    recommendedLayout: 'grid_cards',
    defaultCoverImage: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
  },
  {
    id: 'boutique_luxury',
    labelAr: 'بن وعسل وهدايا فاخرة',
    shortAr: 'منتجات فاخرة',
    descriptionAr: 'واجهة راقية لمتاجر العسل الدوعني، البن اليمني، البخور، والهدايا التراثية.',
    defaultCategoryHint: 'العسل والبن والتمور',
    recommendedTheme: 'mocha_luxury',
    recommendedLayout: 'editorial_showcase',
    defaultCoverImage: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
  },
  {
    id: 'restaurant_cafe',
    labelAr: 'مطعم وكافيه ومأكولات',
    shortAr: 'مطعم وكافيه',
    descriptionAr: 'عرض سريع للوجبات والمشروبات والطلبات الفورية مع إضافة سريعة للسلة.',
    defaultCategoryHint: 'مطاعم ومأكولات شعبية',
    recommendedTheme: 'terracotta_artisan',
    recommendedLayout: 'compact_menu',
    defaultCoverImage: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
  },
  {
    id: 'tech_hardware',
    labelAr: 'إلكترونيات وطاقة شمسية',
    shortAr: 'تقنية وأجهزة',
    descriptionAr: 'مثالي لمحلات الجوالات، الحواسيب، منظومات الطاقة الشمسية، وقطع الغيار.',
    defaultCategoryHint: 'إلكترونيات وطاقة شمسية',
    recommendedTheme: 'slate_modern',
    recommendedLayout: 'visual_catalog',
    defaultCoverImage: '/src/assets/images/store_tech_craft_1794956799799.jpg',
  },
  {
    id: 'fashion_style',
    labelAr: 'أزياء وعطور ومستلزمات',
    shortAr: 'أزياء وعطور',
    descriptionAr: 'معرض بصري يبرز صور الملابس، المنسوجات اليمنية، والعطور بأناقة.',
    defaultCategoryHint: 'ملابس وعطور وإكسسوارات',
    recommendedTheme: 'royal_indigo',
    recommendedLayout: 'visual_catalog',
    defaultCoverImage: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
  },
  {
    id: 'craft_services',
    labelAr: 'ورشة ومهن وخدمات ميدانية',
    shortAr: 'خدمات ومهن',
    descriptionAr: 'للصيانة، المقاولات، الكهرباء، السباكة، والخدمات الحرفية المعتمدة.',
    defaultCategoryHint: 'صيانة ومهن تقنية',
    recommendedTheme: 'coastal_aden',
    recommendedLayout: 'compact_menu',
    defaultCoverImage: '/src/assets/images/store_tech_craft_1794956799799.jpg',
  },
  {
    id: 'wholesale_hub',
    labelAr: 'توريد وجملة للشركات',
    shortAr: 'مبيعات جملة',
    descriptionAr: 'جدول منظم للأسعار والوحدات والكميات مخصص لتجار الجملة والتوريد.',
    defaultCategoryHint: 'تجارة عامة',
    recommendedTheme: 'slate_modern',
    recommendedLayout: 'table_wholesale',
    defaultCoverImage: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
  },
];

export const STORE_THEME_PRESETS: StoreThemePreset[] = [
  {
    id: 'emerald_heritage',
    labelAr: 'الزمرد اليمني الأصيل',
    subtitleAr: 'أخضر زمردي متوازن مع لمسة ذهبية تراثية',
    headerBg: '#084C38',
    headerText: '#FFFFFF',
    headerSubtext: '#D1FAE5',
    accentBg: '#0E7C5B',
    accentHoverBg: '#0B6449',
    accentText: '#0E7C5B',
    surfaceTint: '#F2FBF8',
    borderColor: '#A7F3D0',
    badgeColor: '#D4A459',
  },
  {
    id: 'mocha_luxury',
    labelAr: 'فخامة البن والعسل الملكي',
    subtitleAr: 'درجات البني المحمص والذهبي الدافئ',
    headerBg: '#2A1A10',
    headerText: '#FFFFFF',
    headerSubtext: '#FDE68A',
    accentBg: '#7C4A1E',
    accentHoverBg: '#5C3513',
    accentText: '#7C4A1E',
    surfaceTint: '#FDF8EE',
    borderColor: '#E6CE9A',
    badgeColor: '#D4A459',
  },
  {
    id: 'slate_modern',
    labelAr: 'الواجهة العصرية الاحترافية',
    subtitleAr: 'رمادي فولاذي داكن للأجهزة والتقنية والأعمال',
    headerBg: '#0F172A',
    headerText: '#FFFFFF',
    headerSubtext: '#CBD5E1',
    accentBg: '#1E293B',
    accentHoverBg: '#0F172A',
    accentText: '#1E293B',
    surfaceTint: '#F8FAFC',
    borderColor: '#CBD5E1',
    badgeColor: '#10B981',
  },
  {
    id: 'coastal_aden',
    labelAr: 'نسمة عدن الساحلية',
    subtitleAr: 'أزرق بحري صافي مع لمسة كهرمانية دافئة',
    headerBg: '#0C4A6E',
    headerText: '#FFFFFF',
    headerSubtext: '#BAE6FD',
    accentBg: '#0369A1',
    accentHoverBg: '#075985',
    accentText: '#0369A1',
    surfaceTint: '#F0F9FF',
    borderColor: '#BAE6FD',
    badgeColor: '#F59E0B',
  },
  {
    id: 'terracotta_artisan',
    labelAr: 'طابع تهامة والحرف الدافئ',
    subtitleAr: 'عنبر دافئ مريح للمطاعم والحرف والمأكولات',
    headerBg: '#451A03',
    headerText: '#FFFFFF',
    headerSubtext: '#FDE68A',
    accentBg: '#B45309',
    accentHoverBg: '#92400E',
    accentText: '#B45309',
    surfaceTint: '#FFFBEB',
    borderColor: '#FDE68A',
    badgeColor: '#0E7C5B',
  },
  {
    id: 'clean_minimal',
    labelAr: 'الأبيض النقي الواسع',
    subtitleAr: 'خلفية بيضاء نظيفة تبرز صور المنتجات بحد أقصى',
    headerBg: '#FFFFFF',
    headerText: '#121619',
    headerSubtext: '#4B5563',
    accentBg: '#121619',
    accentHoverBg: '#272D33',
    accentText: '#0E7C5B',
    surfaceTint: '#F7F6F2',
    borderColor: '#D1CEC5',
    badgeColor: '#0E7C5B',
    isLightHeader: true,
  },
  {
    id: 'royal_indigo',
    labelAr: 'النيلي الملكي الراقي',
    subtitleAr: 'تدرج أزرق ملكي عميق للأزياء والعطور والهدايا',
    headerBg: '#1E1B4B',
    headerText: '#FFFFFF',
    headerSubtext: '#C7D2FE',
    accentBg: '#4338CA',
    accentHoverBg: '#3730A3',
    accentText: '#4338CA',
    surfaceTint: '#EEF2FF',
    borderColor: '#C7D2FE',
    badgeColor: '#F59E0B',
  },
  {
    id: 'sanaa_stone',
    labelAr: 'حجر صنعاء التراثي',
    subtitleAr: 'ألوان العمارة الصنعانية الدافئة والمصداقية العالية',
    headerBg: '#292524',
    headerText: '#FFFFFF',
    headerSubtext: '#E7E5E4',
    accentBg: '#9A3412',
    accentHoverBg: '#7C2D12',
    accentText: '#9A3412',
    surfaceTint: '#FAF5F0',
    borderColor: '#D6D3D1',
    badgeColor: '#D97706',
  },
];

export const STORE_LAYOUT_PRESETS: StoreLayoutPreset[] = [
  {
    id: 'grid_cards',
    labelAr: 'شبكة البطاقات الكلاسيكية',
    shortAr: 'شبكة بطاقات',
    descriptionAr: 'عرض متوازن بـ 4 أعمدة مع صورة واضحة ووصف وسعر وزر إضافة للسلة.',
    bestForAr: 'البقالات والمتاجر المتنوعة',
  },
  {
    id: 'editorial_showcase',
    labelAr: 'العرض الفاخر والمنتج المميز',
    shortAr: 'عرض فاخر',
    descriptionAr: 'يبرز الصنف الأول في بطاقة أفقية رئيسية متبوعة بشبكة أنيقة لبقية الأصناف.',
    bestForAr: 'البن والعسل والهدايا الفاخرة',
  },
  {
    id: 'compact_menu',
    labelAr: 'القائمة السريعة المدمجة',
    shortAr: 'قائمة سريعة',
    descriptionAr: 'صفوف أفقية مضغوطة (حتى 3 أعمدة) تتيح تصفح أكبر عدد من الأصناف والطلب بنقرة واحدة.',
    bestForAr: 'المطاعم والخدمات السريعة',
  },
  {
    id: 'visual_catalog',
    labelAr: 'المعرض البصري',
    shortAr: 'معرض بصري',
    descriptionAr: 'شبكة بصرية من 3 إلى 4 أعمدة تركز على تفاصيل الصور والفيديو للمنتجات.',
    bestForAr: 'الأزياء والعطور والإلكترونيات',
  },
  {
    id: 'table_wholesale',
    labelAr: 'جدول الأصناف والأسعار العملية',
    shortAr: 'جدول جملة',
    descriptionAr: 'جدول منظم يعرض الاسم والقسم والوحدة والسعر للمقارنة والطلب الفوري.',
    bestForAr: 'تجار الجملة وقطع الغيار',
  },
];

export const STORE_TEMPLATE_PACKS: StoreTemplatePack[] = [
  {
    id: 'pack-mocha-boutique',
    titleAr: 'قالب البن والعسل الفاخر',
    badgeAr: 'الأكثر مبيعاً',
    descriptionAr: 'واجهات داكنة دافئة مع بطاقة افتتاحية تبرز أفضل منتج للعميل.',
    sampleTagline: 'نخبة البن الحرازي والعسل الدوعني المضمون مخبرياً',
    storeType: 'boutique_luxury',
    displayTheme: 'mocha_luxury',
    displayLayout: 'editorial_showcase',
    coverImage: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
    previewItems: [
      { title: 'عسل سدر دوعني ملكي', price: 38000, unitLabel: 'كجم', categoryHint: 'عسل' },
      { title: 'بن حرازي درجة أولى', price: 14000, unitLabel: 'كجم', categoryHint: 'بن' },
      { title: 'قشر بن بالهيل والزنجبيل', price: 6500, unitLabel: 'كجم', categoryHint: 'مشروبات' },
    ],
  },
  {
    id: 'pack-supermarket-grid',
    titleAr: 'قالب السوبرماركت والتموينات',
    badgeAr: 'تجزئة سريعة',
    descriptionAr: 'تنظيم واضح بـ 4 أعمدة مع ألوان الزمرد المريحة للتسوق اليومي.',
    sampleTagline: 'جميع احتياجات الأسرة اليومية بأسعار الجملة وتوصيل سريع',
    storeType: 'retail_market',
    displayTheme: 'emerald_heritage',
    displayLayout: 'grid_cards',
    coverImage: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
    previewItems: [
      { title: 'سلة تموينات شهرية متكاملة', price: 42000, unitLabel: 'سلة', categoryHint: 'غذائية' },
      { title: 'زيت طبخ نباتي صافي', price: 7800, unitLabel: 'عبوة 4 لتر', categoryHint: 'تموينات' },
      { title: 'بهارات وتوابل يمنية مشكلة', price: 3200, unitLabel: 'علبة', categoryHint: 'عطارة' },
    ],
  },
  {
    id: 'pack-restaurant-menu',
    titleAr: 'قالب المطاعم والكافيهات السريع',
    badgeAr: 'منيو سريع',
    descriptionAr: 'قائمة وجبات أفقية مدمجة تسهّل الطلب المتعدد خلال ثوانٍ.',
    sampleTagline: 'مأكولات يمنية أصيلة ومشروبات طازجة تصلك ساخنة',
    storeType: 'restaurant_cafe',
    displayTheme: 'terracotta_artisan',
    displayLayout: 'compact_menu',
    coverImage: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
    previewItems: [
      { title: 'فحسة صنعانية بالحلبة', price: 3500, unitLabel: 'وجبة', categoryHint: 'مأكولات' },
      { title: 'سلتة مع خبز ملوح ساخن', price: 3200, unitLabel: 'وجبة', categoryHint: 'مأكولات' },
      { title: 'موكا يمني مثلج أو ساخن', price: 1500, unitLabel: 'كوب', categoryHint: 'مشروبات' },
    ],
  },
  {
    id: 'pack-solar-tech',
    titleAr: 'قالب الطاقة الشمسية والإلكترونيات',
    badgeAr: 'تقنية وطاقة',
    descriptionAr: 'تصميم عصري احترافي يبرز صور الألواح والبطاريات والأجهزة الذكية.',
    sampleTagline: 'منظومات طاقة شمسية وإلكترونيات بضمان حقيقي وصيانة معتمدة',
    storeType: 'tech_hardware',
    displayTheme: 'slate_modern',
    displayLayout: 'visual_catalog',
    coverImage: '/src/assets/images/haraj_solar_inverter_1795634364843.jpg',
    previewItems: [
      { title: 'إنفيرتر هجين 5 كيلو وات', price: 245000, unitLabel: 'جهاز', categoryHint: 'طاقة شمسية' },
      { title: 'لوح شمسي أحادي البلورة 550W', price: 68000, unitLabel: 'لوح', categoryHint: 'طاقة شمسية' },
      { title: 'راوتر واي فاي 4G محمول', price: 28000, unitLabel: 'جهاز', categoryHint: 'شبكات' },
    ],
  },
  {
    id: 'pack-fashion-royal',
    titleAr: 'قالب الأزياء والعطور الملكية',
    badgeAr: 'معرض أنيق',
    descriptionAr: 'تدرج نيلي فاخر ومعرض صور عالي التركيز للموضة والعطور والهدايا.',
    sampleTagline: 'أرقى الأزياء الشرقية والعطور والهدايا بتغليف فاخر',
    storeType: 'fashion_style',
    displayTheme: 'royal_indigo',
    displayLayout: 'visual_catalog',
    coverImage: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
    previewItems: [
      { title: 'شال كشميري مطرز يدوياً', price: 24000, unitLabel: 'قطعة', categoryHint: 'أزياء' },
      { title: 'عطر عود يمني معتق 100مل', price: 32000, unitLabel: 'زجاجة', categoryHint: 'عطور' },
      { title: 'مسبحة عقيق يماني طبيعي', price: 18500, unitLabel: 'قطعة', categoryHint: 'إكسسوار' },
    ],
  },
  {
    id: 'pack-heritage-craft',
    titleAr: 'قالب الحرف الصنعانية والعقيق',
    badgeAr: 'تراث وحرف',
    descriptionAr: 'هوية حجر صنعاء الأصيلة لمتاجر الفضيات والعقيق والأعمال الحرفية.',
    sampleTagline: 'صياغة تقليدية متوارثة للعقيق اليماني والفضيات الأصيلة',
    storeType: 'craft_services',
    displayTheme: 'sanaa_stone',
    displayLayout: 'editorial_showcase',
    coverImage: '/src/assets/images/store_tech_craft_1794956799799.jpg',
    previewItems: [
      { title: 'خاتم فضة صياغة صنعانية بعقيق كبدي', price: 45000, unitLabel: 'قطعة', categoryHint: 'عقيق' },
      { title: 'صيانة وتلميع فضيات وتحف', price: 8000, unitLabel: 'خدمة', categoryHint: 'صيانة' },
      { title: 'فص عقيق يماني مصور نادر', price: 65000, unitLabel: 'فص', categoryHint: 'عقيق' },
    ],
  },
  {
    id: 'pack-coastal-services',
    titleAr: 'قالب الصيانة والخدمات الميدانية',
    badgeAr: 'خدمات سريعة',
    descriptionAr: 'أزرق ساحلي مريح لعرض خدمات الكهرباء والتكييف والسباكة مع تسعير سريع.',
    sampleTagline: 'فنيون معتمدون في خدمتك مع ضمان عمل واضح وموعد محدد',
    storeType: 'craft_services',
    displayTheme: 'coastal_aden',
    displayLayout: 'compact_menu',
    coverImage: '/src/assets/images/store_tech_craft_1794956799799.jpg',
    previewItems: [
      { title: 'صيانة وغسيل مكيفات سبليت', price: 9000, unitLabel: 'زيارة', categoryHint: 'تكييف' },
      { title: 'فحص وإصلاح منظومة كهرباء منزلية', price: 7500, unitLabel: 'كشف', categoryHint: 'كهرباء' },
      { title: 'تركيب سخان شمسي أو كهربائي', price: 12000, unitLabel: 'خدمة', categoryHint: 'سباكة' },
    ],
  },
  {
    id: 'pack-wholesale-b2b',
    titleAr: 'قالب الجملة والتوريد للشركات',
    badgeAr: 'مبيعات جملة',
    descriptionAr: 'جدول أسعار عملي ومباشر للمقارنة السريعة والطلب بكميات للتجار.',
    sampleTagline: 'توريد مباشر للتجار والمطاعم بأسعار الجملة وفواتير نظامية',
    storeType: 'wholesale_hub',
    displayTheme: 'clean_minimal',
    displayLayout: 'table_wholesale',
    coverImage: '/src/assets/images/hero_yemen_commerce_1794956798825.jpg',
    previewItems: [
      { title: 'كرتون زيت نباتي (6 جالون)', price: 39000, unitLabel: 'كرتون', categoryHint: 'جملة' },
      { title: 'شوال أرز بسمتي درجة ممتازة 40 كجم', price: 54000, unitLabel: 'شوال', categoryHint: 'جملة' },
      { title: 'كرتون بن محمص للمقاهي (12 عبوة)', price: 145000, unitLabel: 'كرتون', categoryHint: 'جملة' },
    ],
  },
];

const VALID_TYPES = new Set<StoreBusinessType>(
  STORE_TYPE_PRESETS.map((t) => t.id)
);
const VALID_THEMES = new Set<StoreDisplayThemeId>(
  STORE_THEME_PRESETS.map((t) => t.id)
);
const VALID_LAYOUTS = new Set<StoreDisplayLayoutId>(
  STORE_LAYOUT_PRESETS.map((l) => l.id)
);

export function resolveStoreType(
  rawType?: string,
  vendorType?: 'store' | 'craftsman'
): StoreTypePreset {
  if (rawType && VALID_TYPES.has(rawType as StoreBusinessType)) {
    return (
      STORE_TYPE_PRESETS.find((t) => t.id === rawType) || STORE_TYPE_PRESETS[0]
    );
  }
  if (vendorType === 'craftsman') {
    return (
      STORE_TYPE_PRESETS.find((t) => t.id === 'craft_services') ||
      STORE_TYPE_PRESETS[0]
    );
  }
  return STORE_TYPE_PRESETS[0];
}

export function resolveStoreTheme(rawTheme?: string): StoreThemePreset {
  if (rawTheme && VALID_THEMES.has(rawTheme as StoreDisplayThemeId)) {
    return (
      STORE_THEME_PRESETS.find((t) => t.id === rawTheme) ||
      STORE_THEME_PRESETS[0]
    );
  }
  return STORE_THEME_PRESETS[0];
}

export function resolveStoreLayout(rawLayout?: string): StoreLayoutPreset {
  if (rawLayout && VALID_LAYOUTS.has(rawLayout as StoreDisplayLayoutId)) {
    return (
      STORE_LAYOUT_PRESETS.find((l) => l.id === rawLayout) ||
      STORE_LAYOUT_PRESETS[0]
    );
  }
  return STORE_LAYOUT_PRESETS[0];
}

export function resolveStoreTemplatePack(
  packId?: string
): StoreTemplatePack | undefined {
  if (!packId) return undefined;
  return STORE_TEMPLATE_PACKS.find((p) => p.id === packId);
}

export function applyStoreTemplatePack(packId: string): {
  pack: StoreTemplatePack;
  storeType: StoreBusinessType;
  displayTheme: StoreDisplayThemeId;
  displayLayout: StoreDisplayLayoutId;
  tagline: string;
  coverImage: string;
  vendorType: 'store' | 'craftsman';
} {
  const pack =
    resolveStoreTemplatePack(packId) || STORE_TEMPLATE_PACKS[0];
  return {
    pack,
    storeType: pack.storeType,
    displayTheme: pack.displayTheme,
    displayLayout: pack.displayLayout,
    tagline: pack.sampleTagline,
    coverImage: pack.coverImage,
    vendorType: pack.storeType === 'craft_services' ? 'craftsman' : 'store',
  };
}

export function sanitizeStoreStyleInput(input: {
  storeType?: unknown;
  displayTheme?: unknown;
  displayLayout?: unknown;
  tagline?: unknown;
  vendorType?: 'store' | 'craftsman';
}): {
  storeType: StoreBusinessType;
  displayTheme: StoreDisplayThemeId;
  displayLayout: StoreDisplayLayoutId;
  tagline: string;
} {
  const typePreset = resolveStoreType(
    typeof input.storeType === 'string' ? input.storeType.trim() : undefined,
    input.vendorType
  );
  const themePreset =
    typeof input.displayTheme === 'string' &&
    VALID_THEMES.has(input.displayTheme.trim() as StoreDisplayThemeId)
      ? resolveStoreTheme(input.displayTheme.trim())
      : resolveStoreTheme(typePreset.recommendedTheme);
  const layoutPreset =
    typeof input.displayLayout === 'string' &&
    VALID_LAYOUTS.has(input.displayLayout.trim() as StoreDisplayLayoutId)
      ? resolveStoreLayout(input.displayLayout.trim())
      : resolveStoreLayout(typePreset.recommendedLayout);
  const tagline =
    typeof input.tagline === 'string'
      ? input.tagline
          .replace(/<[^>]+>/g, ' ')
          .replace(/[\u0000-\u001F\u007F]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 120)
      : '';

  return {
    storeType: typePreset.id,
    displayTheme: themePreset.id,
    displayLayout: layoutPreset.id,
    tagline,
  };
}
