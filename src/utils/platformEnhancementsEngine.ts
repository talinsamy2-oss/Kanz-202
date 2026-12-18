/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface LoyaltyRewardProfile {
  userId: string;
  points: number;
  tier: 'برونزي' | 'فضي' | 'ذهبي' | 'ماسي';
  cashbackBalanceYer: number;
  completedOrdersCount: number;
}

export interface TransitRouteSimulation {
  fromGovernorate: string;
  toGovernorate: string;
  estimatedKm: number;
  baseFeeYer: number;
  driverEarningsYer: number;
  platformFeeYer: number;
  estimatedHours: number;
}

export const YEMEN_TRANSIT_DISTANCES: Record<string, Record<string, { km: number; hours: number }>> = {
  'صنعاء': {
    'عدن': { km: 380, hours: 6.5 },
    'تعز': { km: 260, hours: 4.5 },
    'إب': { km: 190, hours: 3.0 },
    'الحديدة': { km: 220, hours: 3.5 },
    'المكلا': { km: 620, hours: 10.0 },
    'صنعاء': { km: 15, hours: 0.5 },
  },
  'عدن': {
    'صنعاء': { km: 380, hours: 6.5 },
    'تعز': { km: 180, hours: 3.0 },
    'إب': { km: 230, hours: 4.0 },
    'الحديدة': { km: 340, hours: 5.5 },
    'المكلا': { km: 480, hours: 8.0 },
    'عدن': { km: 15, hours: 0.5 },
  },
  'تعز': {
    'صنعاء': { km: 260, hours: 4.5 },
    'عدن': { km: 180, hours: 3.0 },
    'إب': { km: 70, hours: 1.5 },
    'الحديدة': { km: 160, hours: 3.0 },
    'المكلا': { km: 580, hours: 9.5 },
    'تعز': { km: 15, hours: 0.5 },
  },
  'إب': {
    'صنعاء': { km: 190, hours: 3.0 },
    'عدن': { km: 230, hours: 4.0 },
    'تعز': { km: 70, hours: 1.5 },
    'الحديدة': { km: 140, hours: 2.5 },
    'المكلا': { km: 560, hours: 9.0 },
    'إب': { km: 15, hours: 0.5 },
  },
  'الحديدة': {
    'صنعاء': { km: 220, hours: 3.5 },
    'عدن': { km: 340, hours: 5.5 },
    'تعز': { km: 160, hours: 3.0 },
    'إب': { km: 140, hours: 2.5 },
    'المكلا': { km: 700, hours: 11.5 },
    'الحديدة': { km: 15, hours: 0.5 },
  },
  'المكلا': {
    'صنعاء': { km: 620, hours: 10.0 },
    'عدن': { km: 480, hours: 8.0 },
    'تعز': { km: 580, hours: 9.5 },
    'إب': { km: 560, hours: 9.0 },
    'الحديدة': { km: 700, hours: 11.5 },
    'المكلا': { km: 15, hours: 0.5 },
  },
};

export function simulateTransitRoute(fromGov: string, toGov: string, vehicleType: string = 'car'): TransitRouteSimulation {
  const govData = YEMEN_TRANSIT_DISTANCES[fromGov]?.[toGov] || YEMEN_TRANSIT_DISTANCES['صنعاء']['عدن'];
  let km = govData.km;
  let hours = govData.hours;

  let baseRatePerKm = 350; // YER per km
  if (vehicleType === 'motorcycle') baseRatePerKm = 250;
  if (vehicleType === 'truck' || vehicleType === 'heavy') baseRatePerKm = 700;

  const baseFeeYer = Math.round(km * baseRatePerKm + 5000);
  const platformFeeYer = Math.round(baseFeeYer * 0.08); // 8% commission
  const driverEarningsYer = baseFeeYer - platformFeeYer;

  return {
    fromGovernorate: fromGov,
    toGovernorate: toGov,
    estimatedKm: km,
    baseFeeYer,
    driverEarningsYer,
    platformFeeYer,
    estimatedHours: hours,
  };
}

export function calculateMortgageInstallment(propertyPriceYer: number, depositYer: number, months: number, annualProfitRate: number = 0.05): {
  monthlyPayment: number;
  totalRepayment: number;
  totalProfit: number;
} {
  const principal = Math.max(0, propertyPriceYer - depositYer);
  const monthlyRate = annualProfitRate / 12;
  if (months <= 0 || principal <= 0) {
    return { monthlyPayment: 0, totalRepayment: 0, totalProfit: 0 };
  }
  const monthlyPayment = Math.round((principal * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1));
  const totalRepayment = monthlyPayment * months;
  const totalProfit = totalRepayment - principal;
  return {
    monthlyPayment,
    totalRepayment,
    totalProfit,
  };
}

export function getStoredLoyaltyProfile(userId?: string): LoyaltyRewardProfile {
  if (typeof window === 'undefined') {
    return { userId: userId || 'guest', points: 150, tier: 'فضي', cashbackBalanceYer: 2500, completedOrdersCount: 5 };
  }
  try {
    const key = `kanz_loyalty_${userId || 'guest'}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return { userId: userId || 'guest', points: 150, tier: 'فضي', cashbackBalanceYer: 2500, completedOrdersCount: 5 };
}

export function saveStoredLoyaltyProfile(profile: LoyaltyRewardProfile): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `kanz_loyalty_${profile.userId || 'guest'}`;
    localStorage.setItem(key, JSON.stringify(profile));
  } catch {}
}
