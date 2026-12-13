import type { YemenGovernorate } from '../types/platform';

export const YEMEN_GOVERNORATES: YemenGovernorate[] = [
  {
    id: 'gov-sanaa-capital',
    name: 'أمانة العاصمة',
    code: 'YE-SA',
    baseDeliveryFee: 1000,
    active: true,
    districts: [
      'السبعين',
      'التحرير',
      'الوحدة',
      'معين',
      'آزال',
      'شعوب',
      'صنعاء القديمة',
      'بني الحارث',
      'الصافية',
      'الثورة',
    ],
  },
  {
    id: 'gov-sanaa-rural',
    name: 'صنعاء',
    code: 'YE-SN',
    baseDeliveryFee: 1500,
    active: true,
    districts: [
      'سنحان',
      'بني بهلول',
      'بني حشيش',
      'همدان',
      'أرحب',
      'بلاد الروس',
      'الحيمة الخارجية',
      'الحيمة الداخلية',
      'مناخة',
      'صعفان',
      'بني مطر',
      'نهم',
    ],
  },
  {
    id: 'gov-aden',
    name: 'عدن',
    code: 'YE-AD',
    baseDeliveryFee: 1200,
    active: true,
    districts: [
      'المنصورة',
      'الشيخ عثمان',
      'صيرة',
      'كريتر',
      'خور مكسر',
      'المعلا',
      'التواهي',
      'دار سعد',
      'البريقة',
    ],
  },
  {
    id: 'gov-taiz',
    name: 'تعز',
    code: 'YE-TA',
    baseDeliveryFee: 1400,
    active: true,
    districts: [
      'القاهرة',
      'المظفر',
      'صالة',
      'التعزية',
      'صبر الموادم',
      'مشرعة وحدنان',
      'المسراخ',
      'جبل حبشي',
      'الشمايتين (التربة)',
      'المخا',
    ],
  },
  {
    id: 'gov-hodeidah',
    name: 'الحديدة',
    code: 'YE-HD',
    baseDeliveryFee: 1300,
    active: true,
    districts: [
      'الحالي',
      'الحوك',
      'الميناء',
      'باجل',
      'بيت الفقيه',
      'زبيد',
      'الزيدية',
      'الضحى',
      'المراوعة',
    ],
  },
  {
    id: 'gov-hadramout',
    name: 'حضرموت',
    code: 'YE-HM',
    baseDeliveryFee: 1800,
    active: true,
    districts: [
      'المكلا',
      'سيئون',
      'الشحر',
      'تريم',
      'شبام',
      'دوعن',
      'القطن',
      'غيل باوزير',
      'ساه',
    ],
  },
  {
    id: 'gov-ibb',
    name: 'إب',
    code: 'YE-IB',
    baseDeliveryFee: 1400,
    active: true,
    districts: [
      'المشنة',
      'الظهار',
      'يريم',
      'جبلة',
      'بعدان',
      'السدة',
      'النادرة',
      'ذي السفال',
      'العدين',
    ],
  },
  {
    id: 'gov-dhamar',
    name: 'ذمار',
    code: 'YE-DH',
    baseDeliveryFee: 1300,
    active: true,
    districts: [
      'مدينة ذمار',
      'عنس',
      'معبر',
      'جهران',
      'مغرب عنس',
      'ضوران آنس',
      'الحداء',
    ],
  },
  {
    id: 'gov-hajjah',
    name: 'حجة',
    code: 'YE-HJ',
    baseDeliveryFee: 1600,
    active: true,
    districts: [
      'حجة',
      'مدينة حجة',
      'عبس',
      'المفتاح',
      'المحابشة',
      'كحلان عفار',
      'مستباء',
    ],
  },
  {
    id: 'gov-lahj',
    name: 'لحج',
    code: 'YE-LH',
    baseDeliveryFee: 1400,
    active: true,
    districts: [
      'الحوطة',
      'تبن',
      'ردفان',
      'يافع',
      'طور الباحة',
      'المقاطرة',
    ],
  },
  {
    id: 'gov-abyan',
    name: 'أبين',
    code: 'YE-AB',
    baseDeliveryFee: 1500,
    active: true,
    districts: ['زنجبار', 'خنفر', 'لودر', 'مودية', 'أحور'],
  },
  {
    id: 'gov-shabwah',
    name: 'شبوة',
    code: 'YE-SH',
    baseDeliveryFee: 1800,
    active: true,
    districts: ['عتق', 'بيحان', 'ميفعة', 'حبان', 'نصاب'],
  },
  {
    id: 'gov-marib',
    name: 'مأرب',
    code: 'YE-MR',
    baseDeliveryFee: 1600,
    active: true,
    districts: ['مدينة مأرب', 'مأرب الوادي', 'صرواح', 'حريب'],
  },
  {
    id: 'gov-al-mahrah',
    name: 'المهرة',
    code: 'YE-MH',
    baseDeliveryFee: 2200,
    active: true,
    districts: ['الغيضة', 'حوف', 'سيحوت', 'قشن'],
  },
  {
    id: 'gov-saada',
    name: 'صعدة',
    code: 'YE-SD',
    baseDeliveryFee: 1700,
    active: true,
    districts: ['صعدة', 'سحار', 'حيدان', 'رازح'],
  },
  {
    id: 'gov-amran',
    name: 'عمران',
    code: 'YE-AM',
    baseDeliveryFee: 1400,
    active: true,
    districts: ['عمران', 'خمر', 'ريدة', 'شهارة'],
  },
  {
    id: 'gov-dhale',
    name: 'الضالع',
    code: 'YE-DL',
    baseDeliveryFee: 1500,
    active: true,
    districts: ['الضالع', 'دمت', 'قعطبة', 'جبن'],
  },
  {
    id: 'gov-bayda',
    name: 'البيضاء',
    code: 'YE-BA',
    baseDeliveryFee: 1600,
    active: true,
    districts: ['مدينة البيضاء', 'رداع', 'مكيراس', 'الزاهر'],
  },
  {
    id: 'gov-mahwit',
    name: 'المحويت',
    code: 'YE-MW',
    baseDeliveryFee: 1600,
    active: true,
    districts: ['مدينة المحويت', 'شبام كوكبان', 'الطويلة', 'الرجم'],
  },
  {
    id: 'gov-jawf',
    name: 'الجوف',
    code: 'YE-JF',
    baseDeliveryFee: 1800,
    active: true,
    districts: ['الحزم', 'المتون', 'خب والشعف'],
  },
  {
    id: 'gov-raymah',
    name: 'ريمة',
    code: 'YE-RY',
    baseDeliveryFee: 1700,
    active: true,
    districts: ['الجبين', 'بلاد الطعام', 'كسمة'],
  },
  {
    id: 'gov-socotra',
    name: 'سقطرى',
    code: 'YE-SO',
    baseDeliveryFee: 3000,
    active: true,
    districts: ['حديبو', 'قلنسية'],
  },
];

export const GOVERNORATE_COORDS: Record<string, { lat: number; lng: number }> = {
  'أمانة العاصمة': { lat: 15.3694, lng: 44.191 },
  'صنعاء': { lat: 15.3547, lng: 44.2067 },
  'عدن': { lat: 12.7855, lng: 45.0187 },
  'تعز': { lat: 13.5795, lng: 44.0209 },
  'الحديدة': { lat: 14.7979, lng: 42.9545 },
  'حضرموت': { lat: 14.5425, lng: 49.1242 },
  'إب': { lat: 13.9667, lng: 44.1833 },
  'ذمار': { lat: 14.5426, lng: 44.4051 },
  'حجة': { lat: 15.6942, lng: 43.6058 },
  'لحج': { lat: 13.0567, lng: 44.8819 },
  'أبين': { lat: 13.1287, lng: 45.3806 },
  'شبوة': { lat: 14.5377, lng: 46.8319 },
  'مأرب': { lat: 15.4622, lng: 45.3258 },
  'المهرة': { lat: 16.2079, lng: 52.176 },
  'صعدة': { lat: 16.9402, lng: 43.7639 },
  'عمران': { lat: 15.6594, lng: 43.9439 },
  'الضالع': { lat: 13.6957, lng: 44.7314 },
  'البيضاء': { lat: 13.9852, lng: 45.5727 },
  'المحويت': { lat: 15.4701, lng: 43.5448 },
  'الجوف': { lat: 16.1667, lng: 44.7833 },
  'ريمة': { lat: 14.6828, lng: 43.7119 },
  'سقطرى': { lat: 12.6489, lng: 54.0189 },
};

export interface SmartZonedDeliveryResult {
  isSameDistrict: boolean;
  isSameGovernorate: boolean;
  estimatedMinutes: number;
  baseFee: number;
  zoneDescriptionAr: string;
}

export function calculateSmartZonedDelivery(params: {
  pickupGov?: string;
  pickupDistrict?: string;
  dropoffGov?: string;
  dropoffDistrict?: string;
}): SmartZonedDeliveryResult {
  const pickupGovRaw = (params.pickupGov || '').trim().replace(/^محافظة\s+/, '');
  const dropoffGovRaw = (params.dropoffGov || '').trim().replace(/^محافظة\s+/, '');
  const pickupDistrict = (params.pickupDistrict || '').trim().replace(/^مديرية\s+/, '');
  const dropoffDistrict = (params.dropoffDistrict || '').trim().replace(/^مديرية\s+/, '');

  const normalizeGov = (gov: string) =>
    gov.includes('أمانة') || gov.includes('صنعاء العاصمة') || gov === 'صنعاء المدينة'
      ? 'أمانة العاصمة'
      : gov;

  const pGov = normalizeGov(pickupGovRaw);
  const dGov = normalizeGov(dropoffGovRaw);
  const isSameGov = !pGov || !dGov || pGov === dGov;

  if (isSameGov && (!pickupDistrict || !dropoffDistrict || pickupDistrict === dropoffDistrict)) {
    return {
      isSameDistrict: true,
      isSameGovernorate: true,
      estimatedMinutes: 25,
      baseFee: 1000,
      zoneDescriptionAr: 'توصيل محلي فائق السرعة داخل نفس المديرية',
    };
  }

  if (isSameGov) {
    return {
      isSameDistrict: false,
      isSameGovernorate: true,
      estimatedMinutes: 45,
      baseFee: 1500,
      zoneDescriptionAr: 'توصيل داخل المحافظة بين المديريات',
    };
  }

  return {
    isSameDistrict: false,
    isSameGovernorate: false,
    estimatedMinutes: 180,
    baseFee: 3500,
    zoneDescriptionAr: 'شحن بين المحافظات عبر شبكة النقل السريع',
  };
}
