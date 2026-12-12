import type { YemenGovernorate } from '../types/platform';

export type { YemenGovernorate };

export interface YemenDistrict {
  id: string;
  nameAr: string;
  nameEn: string;
}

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
    districts: [
      'زنجبار',
      'خنفر',
      'لودر',
      'مودية',
      'أحور',
    ],
  },
  {
    id: 'gov-shabwah',
    name: 'شبوة',
    code: 'YE-SH',
    baseDeliveryFee: 1800,
    active: true,
    districts: [
      'عتق',
      'بيحان',
      'ميفعة',
      'حبان',
      'نصاب',
    ],
  },
  {
    id: 'gov-marib',
    name: 'مأرب',
    code: 'YE-MR',
    baseDeliveryFee: 1600,
    active: true,
    districts: [
      'مدينة مأرب',
      'مأرب الوادي',
      'صرواح',
      'حريب',
    ],
  },
  {
    id: 'gov-al-mahrah',
    name: 'المهرة',
    code: 'YE-MH',
    baseDeliveryFee: 2200,
    active: true,
    districts: [
      'الغيضة',
      'حوف',
      'سيحوت',
      'قشن',
    ],
  },
  {
    id: 'gov-saada',
    name: 'صعدة',
    code: 'YE-SD',
    baseDeliveryFee: 1700,
    active: true,
    districts: [
      'صعدة',
      'سحار',
      'حيدان',
      'رازح',
    ],
  },
  {
    id: 'gov-amran',
    name: 'عمران',
    code: 'YE-AM',
    baseDeliveryFee: 1400,
    active: true,
    districts: [
      'عمران',
      'خمر',
      'ريدة',
      'شهارة',
    ],
  },
  {
    id: 'gov-dhale',
    name: 'الضالع',
    code: 'YE-DL',
    baseDeliveryFee: 1500,
    active: true,
    districts: [
      'الضالع',
      'دمت',
      'قعطبة',
      'جبن',
    ],
  },
  {
    id: 'gov-bayda',
    name: 'البيضاء',
    code: 'YE-BA',
    baseDeliveryFee: 1600,
    active: true,
    districts: [
      'مدينة البيضاء',
      'رداع',
      'مكيراس',
      'الزاهر',
    ],
  },
  {
    id: 'gov-jawf',
    name: 'الجوف',
    code: 'YE-JF',
    baseDeliveryFee: 1800,
    active: true,
    districts: [
      'الحزم',
      'المتون',
      'خب والشعف',
    ],
  },
  {
    id: 'gov-raymah',
    name: 'ريمة',
    code: 'YE-RY',
    baseDeliveryFee: 1700,
    active: true,
    districts: [
      'الجبين',
      'بلاد الطعام',
      'كسمة',
    ],
  },
  {
    id: 'gov-socotra',
    name: 'سقطرى',
    code: 'YE-SO',
    baseDeliveryFee: 3000,
    active: true,
    districts: [
      'حديبو',
      'قلنسية',
    ],
  },
];

export const GOVERNORATE_COORDS: Record<string, { lat: number; lng: number }> = {
  'أمانة العاصمة': { lat: 15.3694, lng: 44.191 },
  'أمانة العاصمة صنعاء': { lat: 15.3694, lng: 44.191 },
  'صنعاء': { lat: 15.3547, lng: 44.2066 },
  'محافظة صنعاء': { lat: 15.3547, lng: 44.2066 },
  'عدن': { lat: 12.7972, lng: 45.0187 },
  'محافظة عدن': { lat: 12.7972, lng: 45.0187 },
  'تعز': { lat: 13.5789, lng: 44.0219 },
  'محافظة تعز': { lat: 13.5789, lng: 44.0219 },
  'الحديدة': { lat: 14.7979, lng: 42.9545 },
  'محافظة الحديدة': { lat: 14.7979, lng: 42.9545 },
  'حضرموت': { lat: 14.5428, lng: 49.1296 },
  'محافظة حضرموت': { lat: 14.5428, lng: 49.1296 },
  'إب': { lat: 13.9667, lng: 44.1833 },
  'محافظة إب': { lat: 13.9667, lng: 44.1833 },
  'ذمار': { lat: 14.5425, lng: 44.4005 },
  'محافظة ذمار': { lat: 14.5425, lng: 44.4005 },
  'حجة': { lat: 15.7064, lng: 43.6025 },
  'محافظة حجة': { lat: 15.7064, lng: 43.6025 },
  'لحج': { lat: 13.0617, lng: 44.8828 },
  'محافظة لحج': { lat: 13.0617, lng: 44.8828 },
  'أبين': { lat: 13.1287, lng: 45.3807 },
  'محافظة أبين': { lat: 13.1287, lng: 45.3807 },
  'شبوة': { lat: 14.5367, lng: 46.8319 },
  'محافظة شبوة': { lat: 14.5367, lng: 46.8319 },
  'مأرب': { lat: 15.4597, lng: 45.3253 },
  'محافظة مأرب': { lat: 15.4597, lng: 45.3253 },
  'المهرة': { lat: 16.5273, lng: 52.2236 },
  'محافظة المهرة': { lat: 16.5273, lng: 52.2236 },
  'صعدة': { lat: 16.9402, lng: 43.7638 },
  'محافظة صعدة': { lat: 16.9402, lng: 43.7638 },
  'عمران': { lat: 15.6594, lng: 43.9439 },
  'محافظة عمران': { lat: 15.6594, lng: 43.9439 },
  'الضالع': { lat: 13.6957, lng: 44.7314 },
  'محافظة الضالع': { lat: 13.6957, lng: 44.7314 },
  'البيضاء': { lat: 13.9852, lng: 45.5727 },
  'محافظة البيضاء': { lat: 13.9852, lng: 45.5727 },
  'الجوف': { lat: 16.3333, lng: 45.1667 },
  'محافظة الجوف': { lat: 16.3333, lng: 45.1667 },
  'ريمة': { lat: 14.6333, lng: 43.7167 },
  'محافظة ريمة': { lat: 14.6333, lng: 43.7167 },
  'سقطرى': { lat: 12.4634, lng: 53.8237 },
  'محافظة سقطرى': { lat: 12.4634, lng: 53.8237 },
};

export function calculateSmartZonedDelivery(input: {
  pickupGov?: string;
  pickupDistrict?: string;
  dropoffGov?: string;
  dropoffDistrict?: string;
}): {
  isSameDistrict: boolean;
  isSameGovernorate: boolean;
  estimatedMinutes: number;
  baseFee: number;
  zoneDescriptionAr: string;
} {
  const pGov = (input.pickupGov || '').trim().replace(/^محافظة\s+/, '');
  const dGov = (input.dropoffGov || '').trim().replace(/^محافظة\s+/, '');
  const pDist = (input.pickupDistrict || '').trim().replace(/^مديرية\s+/, '');
  const dDist = (input.dropoffDistrict || '').trim().replace(/^مديرية\s+/, '');

  const normGov = (g: string) => {
    if (g.includes('أمانة') || g.includes('صنعاء العاصمة') || g === 'صنعاء المدينة') {
      return 'أمانة العاصمة';
    }
    return g;
  };

  const cleanPGov = normGov(pGov);
  const cleanDGov = normGov(dGov);

  const isSameGovernorate = !cleanPGov || !cleanDGov || cleanPGov === cleanDGov;
  const isSameDistrict = isSameGovernorate && (!pDist || !dDist || pDist === dDist);

  if (isSameDistrict) {
    return {
      isSameDistrict: true,
      isSameGovernorate: true,
      estimatedMinutes: 25,
      baseFee: 1000,
      zoneDescriptionAr: 'توصيل محلي فائق السرعة داخل نفس المديرية',
    };
  }

  if (isSameGovernorate) {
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
