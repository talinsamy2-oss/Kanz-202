/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Award,
  Calculator,
  CheckCircle2,
  Compass,
  MapPin,
  Mic,
  ShieldCheck,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import {
  simulateTransitRoute,
  calculateMortgageInstallment,
  getStoredLoyaltyProfile,
  saveStoredLoyaltyProfile,
} from '../utils/platformEnhancementsEngine';
import type { PlatformUser, YemenGovernorate } from '../types/platform';

interface PlatformEnhancementsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: PlatformUser | null;
  governorates: YemenGovernorate[];
  onVoiceSearch?: (transcript: string) => void;
}

export const PlatformEnhancementsModal: React.FC<PlatformEnhancementsModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  governorates,
  onVoiceSearch,
}) => {
  const [activeTab, setActiveTab] = useState<'voice' | 'transit' | 'mortgage' | 'loyalty'>('transit');

  // Voice Search state
  const [isListening, setIsListening] = useState(false);
  const [transcriptResult, setTranscriptResult] = useState('');

  // Transit Simulator state
  const [fromGov, setFromGov] = useState('صنعاء');
  const [toGov, setToGov] = useState('عدن');
  const [vehicleType, setVehicleType] = useState('car');
  const transitSim = simulateTransitRoute(fromGov, toGov, vehicleType);

  // Mortgage Calculator state
  const [propertyPrice, setPropertyPrice] = useState(35000000); // 35M YER
  const [deposit, setDeposit] = useState(5000000); // 5M YER
  const [months, setMonths] = useState(36); // 36 months
  const mortgageCalc = calculateMortgageInstallment(propertyPrice, deposit, months);

  // Loyalty state
  const [loyalty, setLoyalty] = useState(() => getStoredLoyaltyProfile(currentUser?.id));
  const [redeemFeedback, setRedeemFeedback] = useState('');

  const handleStartVoice = () => {
    if (typeof window === 'undefined') return;
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setTranscriptResult('ميزة التعرف على الصوتي غير متوفرة في هذا المتصفح.');
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'ar-YE';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsListening(true);
      setTranscriptResult('جاري الاستماع لصوتك بالعامية اليمنية...');

      recognition.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        setTranscriptResult(text);
        setIsListening(false);
        if (onVoiceSearch) {
          onVoiceSearch(text);
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        setTranscriptResult('تعذر التقاط الصوت، يرجى المحاولة مرة أخرى.');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
      setTranscriptResult('حدث خطأ أثناء تشغيل الميكروفون.');
    }
  };

  const handleRedeemCashback = () => {
    if (loyalty.cashbackBalanceYer <= 0) return;
    const next = {
      ...loyalty,
      cashbackBalanceYer: 0,
      points: loyalty.points + 50,
    };
    setLoyalty(next);
    saveStoredLoyaltyProfile(next);
    setRedeemFeedback('تم تحويل رصيد الكاش باك إلى محفظتك بنجاح (+50 نقطة ولاء إضافية)!');
    setTimeout(() => setRedeemFeedback(''), 4000);
  };

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مركز التطوير والخدمات الذكية"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl bg-[#F7F6F2] border border-[#E2DFD7] rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#121619] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#0E7C5B]" />
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                مركز التطوير والخدمات الذكية (كنز اليمن)
              </h2>
              <p className="text-xs text-gray-300">
                أدوات بحث صوتي، حاسبة مسافات النقل، تمويل العقارات، وبرنامج الولاء
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المركز"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-[#EEECE6] px-6 py-2 border-b border-[#E2DFD7] flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('transit')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'transit'
                ? 'bg-[#0E7C5B] text-white shadow-xs'
                : 'bg-white text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            حاسبة النقل والمسافات
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'voice'
                ? 'bg-[#0E7C5B] text-white shadow-xs'
                : 'bg-white text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            البحث الصوتي بالعامية
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mortgage')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'mortgage'
                ? 'bg-[#0E7C5B] text-white shadow-xs'
                : 'bg-white text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            حاسبة أقساط العقارات
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('loyalty')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'loyalty'
                ? 'bg-[#0E7C5B] text-white shadow-xs'
                : 'bg-white text-[#4B5563] hover:text-[#121619]'
            }`}
          >
            برنامج الولاء والكاش باك
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-6 flex-1 min-h-0">
          {redeemFeedback && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{redeemFeedback}</span>
            </div>
          )}

          {activeTab === 'transit' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#0E7C5B]" />
                <h3 className="text-sm font-bold text-[#121619]">
                  خوارزمية احتساب المسافات ورسوم الشحن بين المحافظات اليمنية
                </h3>
              </div>
              <p className="text-xs text-[#4B5563]">
                اختر مدينة الانطلاق ومدينة الوصول لاحتساب المسافة التقديرية، أرباح السائق الصافية، وعمولة المنصة تلقائياً بدقة.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#E2DFD7]">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">محافظة الانطلاق</label>
                  <select
                    value={fromGov}
                    onChange={(e) => setFromGov(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold text-[#121619]"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.name}>{g.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">محافظة الوصول</label>
                  <select
                    value={toGov}
                    onChange={(e) => setToGov(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold text-[#121619]"
                  >
                    {governorates.map((g) => (
                      <option key={g.id} value={g.name}>{g.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">نوع المركبة</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold text-[#121619]"
                  >
                    <option value="motorcycle">دراجة نارية (توصيل سريع)</option>
                    <option value="car">سيارة / دباب (عادي)</option>
                    <option value="truck">شاحنة نقل ثقيل (بضائع كبرى)</option>
                  </select>
                </div>
              </div>

              <div className="bg-[#121619] text-white p-5 rounded-2xl space-y-4 shadow-lg">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="text-xs text-gray-300">المسافة المقدرة:</span>
                  <span className="text-sm font-bold font-mono-num text-[#D4A459]">{transitSim.estimatedKm} كم ({transitSim.estimatedHours} ساعات قيادة)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                  <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                    <div className="text-[11px] text-gray-300">إجمالي رسوم الشحن</div>
                    <div className="text-sm font-bold font-mono-num text-white mt-1">{transitSim.baseFeeYer.toLocaleString()} ر.ي</div>
                  </div>
                  <div className="bg-emerald-900/40 p-3 rounded-xl border border-emerald-500/30">
                    <div className="text-[11px] text-emerald-300">صافي أرباح السائق</div>
                    <div className="text-sm font-bold font-mono-num text-emerald-400 mt-1">{transitSim.driverEarningsYer.toLocaleString()} ر.ي</div>
                  </div>
                  <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                    <div className="text-[11px] text-gray-300">عمولة التطبيق (8%)</div>
                    <div className="text-sm font-bold font-mono-num text-[#D4A459] mt-1">{transitSim.platformFeeYer.toLocaleString()} ر.ي</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'voice' && (
            <div className="space-y-4 text-center py-6">
              <div className="flex justify-center">
                <div className={`w-20 h-20 rounded-full flex items-center justify-center transition-all ${isListening ? 'bg-rose-600 animate-pulse text-white shadow-lg' : 'bg-[#0E7C5B] text-white shadow-md'}`}>
                  <Mic className="w-10 h-10" />
                </div>
              </div>
              <h3 className="text-base font-bold text-[#121619]">
                البحث الذكي بالصوت (اللهجة اليمنية)
              </h3>
              <p className="text-xs text-[#4B5563] max-w-md mx-auto">
                اضغط على الزر أدناه وتحدث بطلبك (مثل: "عسل سدر اصلي في صنعاء" أو "شقق مفروشة في عدن") للبحث الفوري.
              </p>
              <div>
                <button
                  type="button"
                  onClick={handleStartVoice}
                  className="px-6 py-3 bg-[#0E7C5B] hover:bg-[#0B6449] text-white text-xs font-bold rounded-xl shadow-md cursor-pointer transition-colors"
                >
                  {isListening ? 'جاري الاستماع...' : 'ابدأ التحدث الآن'}
                </button>
              </div>
              {transcriptResult && (
                <div className="mt-4 p-4 bg-white border border-[#E2DFD7] rounded-2xl max-w-lg mx-auto text-xs text-[#121619] font-medium">
                  النتيجة: &ldquo;{transcriptResult}&rdquo;
                </div>
              )}
            </div>
          )}

          {activeTab === 'mortgage' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-[#0E7C5B]" />
                <h3 className="text-sm font-bold text-[#121619]">
                  حاسبة الأقساط العقارية والتمويل الإسلامي
                </h3>
              </div>
              <p className="text-xs text-[#4B5563]">
                احسب القسط الشهري لشراء أو استئجار العقارات والأراضي في اليمن بناءً على الدفعة المقدمة وفترة السداد.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#E2DFD7]">
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">قيمة العقار (ريال يمني)</label>
                  <input
                    type="number"
                    value={propertyPrice}
                    onChange={(e) => setPropertyPrice(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold font-mono-num text-[#121619]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">الدفعة المقدمة (ريال يمني)</label>
                  <input
                    type="number"
                    value={deposit}
                    onChange={(e) => setDeposit(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold font-mono-num text-[#121619]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4B5563] mb-1.5">فترة السداد (بالشهور)</label>
                  <select
                    value={months}
                    onChange={(e) => setMonths(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D1CEC5] rounded-xl text-xs font-bold text-[#121619]"
                  >
                    <option value={12}>12 شهر (سنة)</option>
                    <option value={24}>24 شهر (سنتان)</option>
                    <option value={36}>36 شهر (3 سنوات)</option>
                    <option value={60}>60 شهر (5 سنوات)</option>
                  </select>
                </div>
              </div>

              <div className="bg-[#121619] text-white p-5 rounded-2xl space-y-3 shadow-lg">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <span className="text-xs text-gray-300">القسط الشهري التقديري:</span>
                  <span className="text-base font-bold font-mono-num text-[#D4A459]">{mortgageCalc.monthlyPayment.toLocaleString()} ر.ي / شهرياً</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                    <div className="text-[11px] text-gray-300">إجمالي قيمة السداد</div>
                    <div className="text-xs font-bold font-mono-num text-white mt-1">{mortgageCalc.totalRepayment.toLocaleString()} ر.ي</div>
                  </div>
                  <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                    <div className="text-[11px] text-gray-300">إجمالي الأرباح المرابحة</div>
                    <div className="text-xs font-bold font-mono-num text-[#D4A459] mt-1">{mortgageCalc.totalProfit.toLocaleString()} ر.ي</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'loyalty' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#0E7C5B]" />
                <h3 className="text-sm font-bold text-[#121619]">
                  برنامج الولاء ومكافآت الكاش باك (كنز اليمن)
                </h3>
              </div>
              <p className="text-xs text-[#4B5563]">
                اكسب نقاط ولاء ورصيد كاش باك مع كل طلب ومشتريات ناجحة عبر المنصة.
              </p>

              <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-[#4B5563]">مستوى العضوية الحالي</div>
                    <div className="text-lg font-bold text-[#0E7C5B] mt-0.5">{loyalty.tier}</div>
                  </div>
                  <div className="text-left">
                    <div className="text-xs text-[#4B5563]">نقاط الولاء المتراكمة</div>
                    <div className="text-lg font-bold font-mono-num text-[#121619] mt-0.5">{loyalty.points} نقطة</div>
                  </div>
                </div>

                <div className="bg-[#F7F6F2] p-4 rounded-xl border border-[#E2DFD7] flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#121619]">رصيد الكاش باك المتاح</div>
                    <div className="text-base font-bold font-mono-num text-[#0E7C5B] mt-0.5">{loyalty.cashbackBalanceYer.toLocaleString()} ر.ي</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRedeemCashback}
                    disabled={loyalty.cashbackBalanceYer <= 0}
                    className="px-4 py-2 bg-[#0E7C5B] hover:bg-[#0B6449] disabled:bg-gray-300 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors"
                  >
                    تحويل لمحفظتي 💳
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
