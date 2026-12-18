import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  DownloadCloud,
  Layers,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  INTERFACE_AI_LIBRARIES,
  adminOpsAiLib,
  type AiInterfaceDomain,
  type DomainAssistantResponse,
  type SovereignTrainingSummary,
} from '../../lib/ai';
import type { SovereignTrainingEntry } from '../../lib/ai/sovereignNlpCore';
import { COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS } from '../../lib/ai/sovereignTrainingPacks';

const DOMAIN_ARABIC_LABELS: Record<AiInterfaceDomain | 'all', string> = {
  all: 'جميع الواجهات (عام)',
  storefront: 'واجهة المتجر والعملاء',
  merchant_catalog: 'كتالوج التاجر والجملة',
  craftsman_services: 'أصحاب المهن والخدمات',
  business_erp: 'كنز أعمال والفواتير والباركود',
  media_studio: 'الاستوديو الإبداعي للصور والفيديو',
  admin_ops: 'الإدارة والعمليات والصوت',
};

const QUICK_TEST_PROMPTS: Array<{
  label: string;
  prompt: string;
  domain: AiInterfaceDomain | 'all';
}> = [
  {
    label: 'فحص الصندوق 24 ساعة',
    prompt: 'كيف تحميني سياسة فحص الصندوق 24 ساعة والضمان المالي؟',
    domain: 'all',
  },
  {
    label: 'فواتير متعددة والباركود',
    prompt: 'كيف أستخدم ماسح الباركود وأفتح أكثر من فاتورة في كنز أعمال؟',
    domain: 'business_erp',
  },
  {
    label: 'المحافظ اليمنية المعتمدة',
    prompt: 'ما هي المحافظ الإلكترونية المعتمدة مثل جوالي وجيب وون كاش؟',
    domain: 'all',
  },
  {
    label: 'النقل المباشر والحراج',
    prompt: 'كيف أطلب دباب أو شاحنة نقل مباشر أو أشتري من الحراج بأمان؟',
    domain: 'storefront',
  },
  {
    label: 'تغيير الصوت وسرعة النطق',
    prompt: 'كيف أختار صوت رجل أو فتاة باللهجة اليمنية وأغير سرعة الصوت؟',
    domain: 'all',
  },
  {
    label: 'تعدد العملات وأسعار الصرف',
    prompt: 'ما هي العملات المدعومة في كنز اليمن وكيف أغير العملة بين الريال اليمني والسعودي والدولار؟',
    domain: 'all',
  },
  {
    label: 'المساعد لايف بالصوت المباشر',
    prompt: 'كيف يعمل وضع المساعد الصوتي المباشر (لايف) لإتمام الشراء والحجز والدفع بالصوت؟',
    domain: 'all',
  },
  {
    label: 'الوضع الميسّر الصوتي الشامل',
    prompt: 'ما هو الوضع الميسّر لمن لا يستطيعون القراءة وكيف يقودهم المساعد الصوتي في جميع الأقسام؟',
    domain: 'all',
  },
  {
    label: 'المراجعات وطلبات التخزين',
    prompt: 'كيف أرسل طلب تخزين بضائع في مستودعات كنز وأتابع حالة الأسهم والمخزون؟',
    domain: 'merchant_catalog',
  },
  {
    label: 'توليد بوستر وفيديو محلي',
    prompt: 'كيف أولد بوستر PNG أو فيديو إعلاني MP4 مجاناً في الاستوديو؟',
    domain: 'media_studio',
  },
];

export const PrivateAiLibrariesPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const [trainingEntries, setTrainingEntries] = useState<SovereignTrainingEntry[]>([]);
  const [trainingSummary, setTrainingSummary] = useState<SovereignTrainingSummary | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'training' | 'tester' | 'libraries'>('overview');

  // Training list filters
  const [domainFilter, setDomainFilter] = useState<AiInterfaceDomain | 'all' | 'any'>('any');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncingPack, setSyncingPack] = useState(false);
  const [trainingFromGemini, setTrainingFromGemini] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [customTrainingRequest, setCustomTrainingRequest] = useState('');

  // Training entry form state
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDomain, setNewDomain] = useState<AiInterfaceDomain | 'all'>('all');
  const [newPriority, setNewPriority] = useState(80);
  const [addingTraining, setAddingTraining] = useState(false);

  // Live Tester state
  const [testDomain, setTestDomain] = useState<AiInterfaceDomain | 'all'>('all');
  const [testPrompt, setTestPrompt] = useState('');
  const [testResponse, setTestResponse] = useState<DomainAssistantResponse | null>(null);
  const [testing, setTesting] = useState(false);

  const loadData = async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const status = await adminOpsAiLib.fetchPrivateAiStatus(signal);
      if (status.trainingSummary) {
        setTrainingSummary(status.trainingSummary);
      }
      if (status.trainingEntries && status.trainingEntries.length > 0) {
        setTrainingEntries(status.trainingEntries);
      } else {
        const entries = await adminOpsAiLib.fetchTrainingEntries(signal);
        setTrainingEntries(entries);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل بيانات النموذج السيادي.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, []);

  const domainCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: 0,
      storefront: 0,
      merchant_catalog: 0,
      craftsman_services: 0,
      business_erp: 0,
      media_studio: 0,
      admin_ops: 0,
    };
    for (const entry of trainingEntries) {
      counts[entry.domain] = (counts[entry.domain] || 0) + 1;
    }
    return counts;
  }, [trainingEntries]);

  const activeRulesCount = useMemo(
    () => trainingEntries.filter((e) => e.active).length,
    [trainingEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trainingEntries.filter((entry) => {
      if (domainFilter !== 'any' && entry.domain !== domainFilter) return false;
      if (!q) return true;
      const hay = [
        entry.questionOrPrompt,
        entry.answerTemplate,
        entry.suggestedTitle || '',
        ...(entry.triggerKeywords || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [trainingEntries, domainFilter, searchQuery]);

  const handleLoadComprehensivePack = async (overwriteBuiltIn = false) => {
    setErrorMsg('');
    setNotice('');
    setSyncingPack(true);
    try {
      const result = await adminOpsAiLib.loadComprehensiveTrainingPack({
        overwriteBuiltIn,
      });
      setTrainingEntries(result.entries);
      setNotice(
        overwriteBuiltIn
          ? `تم تحديث ومزامنة الحزمة الشاملة بنجاح (إجمالي القواعد: ${result.entries.length} · المحدّثة: ${result.updatedCount} · المضافة: ${result.addedCount}).`
          : `تم تحميل الحزمة التدريبية الشاملة بنجاح (إجمالي القواعد: ${result.entries.length} · الجديدة المضافة: ${result.addedCount}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل القواعد التدريبية الشاملة.'
      );
    } finally {
      setSyncingPack(false);
    }
  };

  const handleTrainFromGeminiLive = async (overwriteExisting = false) => {
    setErrorMsg('');
    setNotice('');
    setTrainingFromGemini(true);
    try {
      const result = await adminOpsAiLib.trainSovereignFromGeminiLive({
        domainScope: domainFilter === 'any' ? 'all' : domainFilter,
        overwriteExisting,
        customTrainingRequest: customTrainingRequest.trim() || undefined,
      });
      setTrainingEntries(result.entries);
      if (result.summary) {
        setTrainingSummary(result.summary);
      }
      const modeText =
        result.source === 'gemini_live_distilled'
          ? `تم التدريب الشامل من قوقل جيمناي لايف (${result.modelUsed})`
          : 'تم التدريب الشامل من المنهج الحي للكتالوج والشخصيات (بدون انقطاع)';
      const extraText = [
        `إجمالي القواعد: ${result.entries.length}`,
        `مضافة: ${result.addedCount}`,
        `محدّثة: ${result.updatedCount}`,
        result.personasRepaired > 0 ? `شخصيات صوتية مصحّحة: ${result.personasRepaired}` : '',
        result.geminiErrorNote ? `ملاحظة: ${result.geminiErrorNote}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      setNotice(`${modeText} — ${extraText}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تنفيذ التدريب الشامل من جيمناي لايف.'
      );
    } finally {
      setTrainingFromGemini(false);
    }
  };

  const handleAddTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestion.trim() || !newAnswer.trim()) {
      setErrorMsg('يرجى إدخال السؤال/الطلب والإجابة النموذجية على الأقل.');
      return;
    }
    setErrorMsg('');
    setNotice('');
    setAddingTraining(true);
    try {
      const keywordsList = newKeywords
        .split(/[,،\n]+/)
        .map((k) => k.trim())
        .filter(Boolean);

      const updated = await adminOpsAiLib.saveTrainingEntry({
        questionOrPrompt: newQuestion.trim(),
        answerTemplate: newAnswer.trim(),
        suggestedTitle: newTitle.trim() || undefined,
        triggerKeywords: keywordsList,
        domain: newDomain,
        priority: Number(newPriority) || 80,
      });
      setTrainingEntries(updated);
      setNewQuestion('');
      setNewAnswer('');
      setNewKeywords('');
      setNewTitle('');
      setNotice('تمت إضافة قاعدة التدريب السيادية بنجاح وتحديث ذاكرة النموذج الفورية.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ قاعدة التدريب.');
    } finally {
      setAddingTraining(false);
    }
  };

  const handleToggleRuleActive = async (entry: SovereignTrainingEntry) => {
    setErrorMsg('');
    setNotice('');
    setTogglingId(entry.id);
    try {
      const updated = await adminOpsAiLib.updateTrainingEntry(entry.id, {
        active: !entry.active,
      });
      setTrainingEntries(updated);
      setNotice(
        !entry.active
          ? `تم تفعيل القاعدة "${entry.suggestedTitle || entry.questionOrPrompt.slice(0, 40)}".`
          : `تم إيقاف القاعدة مؤقتاً دون حذفها.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة القاعدة.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteTraining = async (id: string) => {
    setErrorMsg('');
    setNotice('');
    try {
      const updated = await adminOpsAiLib.deleteTrainingEntry(id);
      setTrainingEntries(updated);
      setConfirmDeleteId(null);
      setNotice('تم حذف قاعدة التدريب بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف قاعدة التدريب.');
    }
  };

  const runLiveTestPrompt = async (promptText: string, domainScope: AiInterfaceDomain | 'all') => {
    if (!promptText.trim()) return;
    setTesting(true);
    setTestResponse(null);
    setErrorMsg('');
    try {
      const res = await adminOpsAiLib.askOpsAdvisor({
        prompt: promptText.trim(),
        interfaceDomain: domainScope === 'all' ? 'admin_ops' : domainScope,
        matchAllDomains: domainScope === 'all',
      });
      setTestResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تنفيذ الاختبار التجريبي.');
    } finally {
      setTesting(false);
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLiveTestPrompt(testPrompt, testDomain);
  };

  return (
    <div className="space-y-6 pb-20" dir="rtl">
      {/* Top Banner: 100% Free Sovereign AI */}
      <div className="bg-gradient-to-l from-[#0E7C5B] to-[#044732] rounded-2xl p-6 text-white shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-emerald-100 border border-white/20">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>نموذج ذكاء اصطناعي سيادي ومستقل 100% (بدون أي اشتراكات أو مفاتيح خارجية)</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black">
              مركز إدارة وتدريب نموذج كنز السيادي (Kanz Sovereign Arabic AI)
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100 max-w-3xl leading-relaxed">
              نموذج ذكاء اصطناعي محلي متطور مصمم خصيصاً للغة العربية واللهجات اليمنية (الصنعانية، العدنية، الحضرمية، التعزية، التهامية). يضم قاعدة معرفية شاملة لجميع أقسام التطبيق ويعمل بشكل مستقل 100%.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 bg-white/10 p-3 rounded-2xl border border-white/15 text-xs">
              <div className="text-center px-3">
                <div className="text-lg font-black text-amber-300 font-mono-num">{activeRulesCount} / {trainingEntries.length}</div>
                <div className="text-emerald-100 text-[11px]">قواعد تدريب مفعّلة</div>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center px-3">
                <div className="text-lg font-black text-emerald-200">{trainingSummary?.personasCount ?? 8} شخصيات</div>
                <div className="text-emerald-100 text-[11px]">5 لهجات · 10 قوالب</div>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div className="text-center px-3">
                <div className="text-lg font-black text-emerald-200">100%</div>
                <div className="text-emerald-100 text-[11px]">مجاني ومحلي</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="train-from-gemini-btn"
                disabled={trainingFromGemini || syncingPack}
                onClick={() => void handleTrainFromGeminiLive(false)}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold bg-white text-[#065F46] hover:bg-emerald-50 transition-all cursor-pointer shadow-sm disabled:opacity-60"
              >
                {trainingFromGemini ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-500" />
                )}
                <span>تدريب شامل من قوقل جيمناي لايف</span>
              </button>
              <button
                type="button"
                data-testid="load-comprehensive-pack-btn"
                disabled={syncingPack || trainingFromGemini}
                onClick={() => void handleLoadComprehensivePack(false)}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold bg-amber-400 text-[#121619] hover:bg-amber-300 transition-all cursor-pointer shadow-sm disabled:opacity-60"
              >
                {syncingPack ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <DownloadCloud className="w-4 h-4" />
                )}
                <span>تحميل القواعد الشاملة ({COMPREHENSIVE_SOVEREIGN_TRAINING_SEEDS.length})</span>
              </button>
            </div>
          </div>

          {/* Custom Training Request Field from Google Live */}
          <div className="pt-3 border-t border-white/15 space-y-2">
            <label htmlFor="custom-training-request-input" className="block text-xs font-bold text-emerald-100 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>حقل طلب تدريبات جديدة وتوليد قواعد مخصصة من قوقل جيمناي لايف (اختياري):</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="custom-training-request-input"
                type="text"
                value={customTrainingRequest}
                onChange={(e) => setCustomTrainingRequest(e.target.value)}
                placeholder="مثال: درب النموذج على شروط التوصيل للمحافظات، أو سياسة ضمان الأجهزة والسيارات..."
                className="flex-1 min-h-[44px] px-3.5 py-2 text-xs rounded-xl bg-white/10 text-white placeholder-emerald-200/70 border border-white/20 focus:outline-none focus:border-white"
              />
              <button
                type="button"
                data-testid="train-from-gemini-custom-btn"
                disabled={trainingFromGemini || syncingPack}
                onClick={() => void handleTrainFromGeminiLive(false)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold bg-white text-[#065F46] hover:bg-emerald-50 transition-all cursor-pointer shadow-sm disabled:opacity-60 shrink-0"
              >
                {trainingFromGemini ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-500" />
                )}
                <span>تنفيذ الطلب والتدريب الذكي</span>
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/15">
          {[
            { id: 'overview', label: 'نظرة عامة والقدرات', icon: ShieldCheck },
            { id: 'training', label: `إدارة وتدريب القواعد (${trainingEntries.length})`, icon: Terminal },
            { id: 'tester', label: 'المختبر الحي للنموذج', icon: Activity },
            { id: 'libraries', label: 'مكتبات الواجهات المستقلة', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#0E7C5B] shadow-md'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-[#6B7280] py-6 justify-center bg-white rounded-2xl border border-[#E2DFD7]">
          <Loader2 className="w-5 h-5 animate-spin text-[#0E7C5B]" />
          <span>جارٍ مزامنة قاعدة البيانات السيادية للذكاء الاصطناعي...</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#0E7C5B] shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {!loading && activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0E7C5B] flex items-center justify-center font-bold">
                <Cpu className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#121619]">محرك المعالجة العصبية اللغوية (NLP Core)</h3>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                يقوم بتحليل الجمل العربية واستخراج الجذور والكلمات المفتاحية ومطابقة النوايا التجارية وتقدير الميزانيات النقدية بالريال اليمني وحساب الهوامش محلياً وبسرعة فائقة.
              </p>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#121619]">مولد الإعلانات والفيديوهات المحلي</h3>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                يولد بوسترات إعلانية احترافية بصيغة PNG ومقاطع فيديو قصيرة بصيغة MP4 محلياً مع دعم تشكيل الحروف العربية والربط الصوتي التفاعلي Lahgtna-OmniVoice.
              </p>
            </div>

            <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center font-bold">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#121619]">استقلالية تامة وحماية الخصوصية</h3>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                لا يتم إرسال أي بيانات تجارية أو فواتير أو معلومات عملاء إلى خوادم خارجية. جميع الاستعلامات تُعالج داخل النظام محلياً وبأعلى معايير السرية والموثوقية.
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-[#121619]">
                  تغطية القواعد التدريبية الشاملة عبر أقسام كنز اليمن
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  توزيع القواعد المخزنة حالياً على بوابات التطبيق السبع لتغطية العملاء والتجار والحرفيين وكنز أعمال والإدارة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('training')}
                  className="px-3.5 py-2 rounded-xl border border-[#0E7C5B] text-[#0E7C5B] text-xs font-bold hover:bg-emerald-50 transition-all cursor-pointer"
                >
                  استعراض وتعديل القواعد
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tester')}
                  className="px-3.5 py-2 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] transition-all cursor-pointer"
                >
                  تجربة المختبر الحي
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {(Object.keys(DOMAIN_ARABIC_LABELS) as Array<AiInterfaceDomain | 'all'>).map((dom) => (
                <button
                  key={dom}
                  type="button"
                  onClick={() => {
                    setDomainFilter(dom);
                    setActiveTab('training');
                  }}
                  className="p-3 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] hover:border-[#0E7C5B] text-right transition-all cursor-pointer space-y-1"
                >
                  <div className="text-base font-black text-[#0E7C5B] font-mono-num">
                    {domainCounts[dom] || 0}
                  </div>
                  <div className="text-[11px] font-bold text-[#121619] leading-snug">
                    {DOMAIN_ARABIC_LABELS[dom]}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TRAINING RULES MANAGER */}
      {!loading && activeTab === 'training' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#0E7C5B]" />
                  <span>إضافة وتعديل قواعد التدريب الخاصة بالنموذج السيادي</span>
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  أضف أسئلة متوقعة وإجابات نموذجية أو استخدم الحزمة الشاملة ليقوم النموذج بالرد فوراً وبدقة مطابقة لسياسة مؤسستك.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={trainingFromGemini || syncingPack}
                  onClick={() => void handleTrainFromGeminiLive(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E7C5B] text-white text-xs font-bold hover:bg-[#095C43] transition-all cursor-pointer disabled:opacity-50"
                >
                  {trainingFromGemini ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span>تقطير وتحديث من جيمناي لايف</span>
                </button>
                <button
                  type="button"
                  disabled={syncingPack || trainingFromGemini}
                  onClick={() => void handleLoadComprehensivePack(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-xs font-bold hover:bg-emerald-100 transition-all cursor-pointer disabled:opacity-50"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  <span>استكمال القواعد الناقصة</span>
                </button>
                <button
                  type="button"
                  disabled={syncingPack || trainingFromGemini}
                  onClick={() => void handleLoadComprehensivePack(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D1CEC5] bg-white text-[#374151] text-xs font-bold hover:bg-[#FAF9F6] transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingPack ? 'animate-spin' : ''}`} />
                  <span>تحديث القواعد القياسية</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleAddTraining} className="space-y-4 pt-3 border-t border-[#E2DFD7]">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5 md:col-span-1">
                  <label htmlFor="sov-rule-question" className="block text-xs font-bold text-[#374151]">
                    السؤال أو نية المستخدم
                  </label>
                  <input
                    id="sov-rule-question"
                    type="text"
                    value={newQuestion}
                    onChange={(e) => setNewQuestion(e.target.value)}
                    placeholder="مثال: كم رسوم التوصيل لمديرية صيرة؟"
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-1">
                  <label htmlFor="sov-rule-keywords" className="block text-xs font-bold text-[#374151]">
                    الكلمات المفتاحية (مفصولة بفواصل)
                  </label>
                  <input
                    id="sov-rule-keywords"
                    type="text"
                    value={newKeywords}
                    onChange={(e) => setNewKeywords(e.target.value)}
                    placeholder="توصيل, صيرة, عدن, رسوم"
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-1">
                  <label htmlFor="sov-rule-title" className="block text-xs font-bold text-[#374151]">
                    عنوان البطاقة المقترح (اختياري)
                  </label>
                  <input
                    id="sov-rule-title"
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="مثال: تعرفة توصيل مديريات عدن"
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sov-rule-answer" className="block text-xs font-bold text-[#374151]">
                  الإجابة النموذجية للنموذج السيادي
                </label>
                <textarea
                  id="sov-rule-answer"
                  rows={3}
                  value={newAnswer}
                  onChange={(e) => setNewAnswer(e.target.value)}
                  placeholder="اكتب الإجابة التفصيلية والمهنية التي سيرد بها المساعد الذكي..."
                  className="w-full px-3.5 py-2.5 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="sov-rule-domain" className="block text-xs font-bold text-[#374151]">
                    الواجهة أو القسم المستهدف
                  </label>
                  <select
                    id="sov-rule-domain"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value as AiInterfaceDomain | 'all')}
                    className="w-full min-h-[44px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                  >
                    {(Object.keys(DOMAIN_ARABIC_LABELS) as Array<AiInterfaceDomain | 'all'>).map(
                      (dom) => (
                        <option key={dom} value={dom}>
                          {DOMAIN_ARABIC_LABELS[dom]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sov-rule-priority" className="block text-xs font-bold text-[#374151]">
                    أولوية القاعدة (1 - 100)
                  </label>
                  <input
                    id="sov-rule-priority"
                    type="number"
                    min="1"
                    max="100"
                    value={newPriority}
                    onChange={(e) => setNewPriority(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white font-mono-num"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={addingTraining}
                    className="w-full min-h-[44px] px-4 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold hover:bg-[#095C43] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {addingTraining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    <span>إضافة وتدريب القاعدة</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Existing Training Entries List with Search & Filter */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0E7C5B]" />
                <span>
                  قواعد التدريب المخزنة في ذاكرة النموذج ({filteredEntries.length} من {trainingEntries.length})
                </span>
              </h3>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="بحث في قواعد التدريب"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث في القواعد أو الكلمات..."
                    className="w-full min-h-[40px] pr-8 pl-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>
                <select
                  aria-label="تصفية القواعد حسب القسم"
                  value={domainFilter}
                  onChange={(e) => setDomainFilter(e.target.value as AiInterfaceDomain | 'all' | 'any')}
                  className="min-h-[40px] px-3 py-1.5 text-xs border border-[#D1CEC5] rounded-xl bg-white font-semibold"
                >
                  <option value="any">كل الأقسام ({trainingEntries.length})</option>
                  {(Object.keys(DOMAIN_ARABIC_LABELS) as Array<AiInterfaceDomain | 'all'>).map(
                    (dom) => (
                      <option key={dom} value={dom}>
                        {DOMAIN_ARABIC_LABELS[dom]} ({domainCounts[dom] || 0})
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {filteredEntries.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#6B7280] space-y-3">
                <p>لا توجد قواعد تدريب مطابقة للبحث أو التصفية الحالية.</p>
                {trainingEntries.length === 0 && (
                  <button
                    type="button"
                    disabled={syncingPack}
                    onClick={() => void handleLoadComprehensivePack(false)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#0E7C5B] text-white rounded-xl text-xs font-bold hover:bg-[#095C43] cursor-pointer"
                  >
                    <DownloadCloud className="w-4 h-4" />
                    <span>تحميل الحزمة الشاملة الآن</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredEntries.map((entry) => {
                  const isBuiltIn = entry.id.startsWith('sov-pack-');
                  return (
                    <div
                      key={entry.id}
                      className={`p-4 rounded-xl border transition-all space-y-2 ${
                        entry.active
                          ? 'border-[#E2DFD7] bg-[#FAF9F6]'
                          : 'border-amber-200 bg-amber-50/40 opacity-80'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="text-xs font-bold text-[#121619] flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              {DOMAIN_ARABIC_LABELS[entry.domain] || entry.domain}
                            </span>
                            {isBuiltIn && (
                              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                                قياسية شاملة
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-white border border-[#D1CEC5] text-[#4B5563] text-[10px] font-mono-num">
                              أولوية {entry.priority}
                            </span>
                            {!entry.active && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                متوقفة مؤقتاً
                              </span>
                            )}
                          </div>
                          {entry.suggestedTitle && (
                            <div className="text-xs font-extrabold text-[#0E7C5B]">
                              {entry.suggestedTitle}
                            </div>
                          )}
                          <div className="text-xs font-bold text-[#121619]">
                            {entry.questionOrPrompt}
                          </div>
                          <p className="text-xs text-[#4B5563] mt-1 whitespace-pre-wrap leading-relaxed">
                            {entry.answerTemplate}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={togglingId === entry.id}
                            onClick={() => void handleToggleRuleActive(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-[11px] font-bold text-[#374151] hover:bg-[#FAF9F6] transition-all cursor-pointer disabled:opacity-50"
                            title={entry.active ? 'إيقاف القاعدة مؤقتاً' : 'تفعيل القاعدة'}
                          >
                            {togglingId === entry.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : entry.active ? (
                              <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <PlayCircle className="w-3.5 h-3.5 text-[#0E7C5B]" />
                            )}
                            <span>{entry.active ? 'إيقاف' : 'تفعيل'}</span>
                          </button>

                          {confirmDeleteId === entry.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteTraining(entry.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer"
                              >
                                تأكيد الحذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-lg border border-[#D1CEC5] bg-white text-[11px] font-bold text-[#374151] cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              className="text-rose-600 hover:text-rose-800 p-1.5 rounded-lg hover:bg-rose-50 transition-all cursor-pointer"
                              title="حذف القاعدة"
                              aria-label={`حذف قاعدة ${entry.questionOrPrompt}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {entry.triggerKeywords && entry.triggerKeywords.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1 text-[10px]">
                          <span className="text-[#6B7280]">الكلمات المفتاحية:</span>
                          {entry.triggerKeywords.map((kw, i) => (
                            <span key={i} className="px-1.5 py-0.5 rounded bg-white border border-[#D1CEC5] text-[#374151]">
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE TESTER */}
      {!loading && activeTab === 'tester' && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0E7C5B]" />
              <span>المختبر الحي للنموذج السيادي</span>
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              اختبر استجابة النموذج السيادي والقواعد التدريبية عبر أي واجهة في التطبيق فورياً بدون أي اتصال خارجي.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {QUICK_TEST_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setTestDomain(sample.domain);
                  setTestPrompt(sample.prompt);
                  void runLiveTestPrompt(sample.prompt, sample.domain);
                }}
                className="px-3 py-1.5 rounded-xl border border-[#D1CEC5] bg-[#FAF9F6] hover:border-[#0E7C5B] hover:bg-emerald-50 text-[11px] font-bold text-[#121619] transition-all cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleRunTest} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sov-test-domain" className="block text-xs font-bold text-[#374151]">
                  نطاق الاختبار
                </label>
                <select
                  id="sov-test-domain"
                  value={testDomain}
                  onChange={(e) => setTestDomain(e.target.value as AiInterfaceDomain | 'all')}
                  className="w-full min-h-[46px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white font-semibold"
                >
                  <option value="all">جميع الواجهات (مطابقة شاملة)</option>
                  <option value="storefront">{DOMAIN_ARABIC_LABELS.storefront}</option>
                  <option value="merchant_catalog">{DOMAIN_ARABIC_LABELS.merchant_catalog}</option>
                  <option value="craftsman_services">{DOMAIN_ARABIC_LABELS.craftsman_services}</option>
                  <option value="business_erp">{DOMAIN_ARABIC_LABELS.business_erp}</option>
                  <option value="media_studio">{DOMAIN_ARABIC_LABELS.media_studio}</option>
                  <option value="admin_ops">{DOMAIN_ARABIC_LABELS.admin_ops}</option>
                </select>
              </div>

              <div className="space-y-1.5 md:col-span-3">
                <label htmlFor="sov-test-prompt" className="block text-xs font-bold text-[#374151]">
                  نص الاستعلام أو الطلب التجريبي
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="sov-test-prompt"
                    type="text"
                    value={testPrompt}
                    onChange={(e) => setTestPrompt(e.target.value)}
                    placeholder="مثال: كيف أستخدم ماسح الباركود في الفواتير أو كم رسوم التوصيل؟"
                    className="flex-1 min-h-[46px] px-4 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={testing || !testPrompt.trim()}
                    className="px-6 min-h-[46px] bg-[#0E7C5B] text-white rounded-xl text-xs font-bold hover:bg-[#095C43] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    <span>اختبار فوري</span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          {testResponse && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0E7C5B]" />
                  <span>رد النموذج السيادي (محلي 100%):</span>
                </div>
                {testResponse.matchedRule && (
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-[#0E7C5B]">
                    القاعدة المطابقة: {DOMAIN_ARABIC_LABELS[testResponse.matchedRule.domain] || testResponse.matchedRule.domain} (درجة {testResponse.matchedRule.score})
                  </span>
                )}
              </div>

              {testResponse.generatedTitle && (
                <div className="text-xs font-extrabold text-[#121619]">
                  {testResponse.generatedTitle}
                </div>
              )}

              <p className="text-xs text-[#121619] bg-white p-3.5 rounded-xl border border-emerald-100 whitespace-pre-wrap leading-relaxed">
                {testResponse.reply}
              </p>

              {testResponse.matches && testResponse.matches.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#374151]">السلع والمنتجات المطابقة:</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {testResponse.matches.map((item, i) => (
                      <div key={i} className="p-2.5 rounded-lg bg-white border border-[#E2DFD7] text-xs space-y-1">
                        <div className="font-bold text-[#121619]">{item.title}</div>
                        <div className="text-[#6B7280]">{item.subtitle}</div>
                        {item.price && (
                          <div className="text-[#0E7C5B] font-black font-mono-num">{item.price} ر.ي</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INTERFACE LIBRARIES */}
      {!loading && activeTab === 'libraries' && (
        <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0E7C5B]" />
              <span>مكتبات الذكاء الاصطناعي المنفصلة للواجهات ({INTERFACE_AI_LIBRARIES.length})</span>
            </h3>
            <p className="text-xs text-[#6B7280] mt-0.5">
              كل مكتبة برمجية تعمل بنظام مستقل وموجه بالكامل للنموذج السيادي المحلي المجاني مع ربطها بالقواعد التدريبية المخصصة.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INTERFACE_AI_LIBRARIES.map((lib) => (
              <div key={lib.domain} className="p-4 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-[#121619]">{lib.arabicTitle}</h4>
                    <p className="text-[11px] text-[#6B7280] mt-0.5 leading-relaxed">{lib.arabicDescription}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-bold shrink-0">
                    {domainCounts[lib.domain] || 0} قاعدة + عام
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {lib.capabilities.map((cap, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-white border border-[#D1CEC5] text-[10px] text-[#374151] font-semibold">
                      {cap}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
