import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  INTERFACE_AI_LIBRARIES,
  adminOpsAiLib,
  type InterfaceAiLibraryDescriptor,
  type AiInterfaceDomain,
} from '../../lib/ai';
import type { SovereignTrainingEntry } from '../../lib/ai/sovereignNlpCore';

export const PrivateAiLibrariesPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');
  
  const [trainingEntries, setTrainingEntries] = useState<SovereignTrainingEntry[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'training' | 'tester' | 'libraries'>('overview');

  // Training entry form state
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newDomain, setNewDomain] = useState<AiInterfaceDomain | 'all'>('all');
  const [newPriority, setNewPriority] = useState(50);
  const [addingTraining, setAddingTraining] = useState(false);

  // Live Tester state
  const [testPrompt, setTestPrompt] = useState('');
  const [testResponse, setTestResponse] = useState<any>(null);
  const [testing, setTesting] = useState(false);

  const loadData = async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const status = await adminOpsAiLib.fetchPrivateAiStatus(signal);
      if (status.trainingEntries) {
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
        .split(/[,،\s]+/)
        .map((k) => k.trim())
        .filter(Boolean);

      const updated = await adminOpsAiLib.saveTrainingEntry({
        questionOrPrompt: newQuestion.trim(),
        answerTemplate: newAnswer.trim(),
        triggerKeywords: keywordsList,
        domain: newDomain,
        priority: Number(newPriority) || 50,
      });
      setTrainingEntries(updated);
      setNewQuestion('');
      setNewAnswer('');
      setNewKeywords('');
      setNotice('تمت إضافة قاعدة التدريب السيادية بنجاح وتحديث ذاكرة النموذج الفورية.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ قاعدة التدريب.');
    } finally {
      setAddingTraining(false);
    }
  };

  const handleDeleteTraining = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف قاعدة التدريب هذه؟')) return;
    setErrorMsg('');
    setNotice('');
    try {
      const updated = await adminOpsAiLib.deleteTrainingEntry(id);
      setTrainingEntries(updated);
      setNotice('تم حذف قاعدة التدريب بنجاح.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف قاعدة التدريب.');
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPrompt.trim()) return;
    setTesting(true);
    setTestResponse(null);
    setErrorMsg('');
    try {
      const res = await adminOpsAiLib.askOpsAdvisor({
        prompt: testPrompt.trim(),
      });
      setTestResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تنفيذ الاختبار التجريبي.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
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
              نموذج ذكاء اصطناعي محلي متطور مصمم خصيصاً للغة العربية واللهجات اليمنية (الصنعانية، العدنية، الحضرمية، التعزية، التهامية). يعمل بشكل كامل ودون قيود سحابية أو رسوم أو مفاتيح API خارجية.
            </p>
          </div>
          <div className="flex items-center gap-3 bg-white/10 p-3 rounded-2xl border border-white/15 text-xs">
            <div className="text-center px-3">
              <div className="text-lg font-black text-amber-300">{trainingEntries.length}</div>
              <div className="text-emerald-100 text-[11px]">قواعد التدريب</div>
            </div>
            <div className="w-px h-8 bg-white/20" />
            <div className="text-center px-3">
              <div className="text-lg font-black text-emerald-200">100%</div>
              <div className="text-emerald-100 text-[11px]">مجاني ومحلي</div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
          {[
            { id: 'overview', label: 'نظرة عامة والقدرات', icon: ShieldCheck },
            { id: 'training', label: 'إدارة وتدريب القواعد', icon: Terminal },
            { id: 'tester', label: 'المختبر الحي للنموذج', icon: Activity },
            { id: 'libraries', label: 'مكتبات الواجهات المستقلة', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#0E7C5B] flex items-center justify-center font-bold">
              <Cpu className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[#121619]">محرك المعالجة العصبية اللغوية (NLP Core)</h3>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              يقوم بتحليل الجمل العربية واستخراج الجذور والكلمات المفتاحية ومطابقة النوايا التجارية وتقدير الميزانيات النقدية بالريال اليمني والدينار والعملات الأخرى محلياً وبسرعة فائقة.
            </p>
          </div>

          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-[#121619]">مولد الإعلانات والفيديوهات المحلي</h3>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              يولد بوسترات إعلانية احترافية بصيغة PNG ومقاطع فيديو قصيرة بصيغة MP4 باستخدام مكتبات الرسوم والتحريك المحلية، مع دعم تشكيل الحروف العربية بدقة متناهية.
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
                  أضف أسئلة متوقعة وإجابات نموذجية أو توجيهات تجارية ليقوم النموذج بالرد عليها فوراً وبدقة مطابقة لسياسة مؤسستك.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddTraining} className="space-y-4 pt-3 border-t border-[#E2DFD7]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#374151]">السؤال أو الكلمات المفتاحية للعميل</label>
                  <input
                    type="text"
                    value={newQuestion}
                    onChange={(e) => setNewQuestion(e.target.value)}
                    placeholder="مثال: كم رسوم التوصيل لمديرية صيرة؟"
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#374151]">الكلمات المفتاحية الإضافية (مفصولة بفواصل)</label>
                  <input
                    type="text"
                    value={newKeywords}
                    onChange={(e) => setNewKeywords(e.target.value)}
                    placeholder="توصيل, صيرة, عدن, رسوم"
                    className="w-full min-h-[44px] px-3.5 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#374151]">الإجابة النموذجية للنموذج السيادي</label>
                <textarea
                  rows={3}
                  value={newAnswer}
                  onChange={(e) => setNewAnswer(e.target.value)}
                  placeholder="أكتب الإجابة التفصيلية والمهنية التي سيرد بها المساعد الذكي..."
                  className="w-full px-3.5 py-2.5 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#374151]">الواجهة أو القسم المستهدف</label>
                  <select
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value as any)}
                    className="w-full min-h-[44px] px-3 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white"
                  >
                    <option value="all">جميع الواجهات (عام)</option>
                    <option value="storefront">واجهة المتجر والعملاء</option>
                    <option value="merchant_catalog">كتالوج التاجر</option>
                    <option value="craftsman_services">أصحاب المهن</option>
                    <option value="business_erp">كنز أعمال والفواتير</option>
                    <option value="media_studio">الاستوديو الإبداعي</option>
                    <option value="admin_ops">الإدارة والعمليات</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#374151]">أولوية القاعدة (1 - 100)</label>
                  <input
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

          {/* Existing Training Entries Table */}
          <div className="bg-white border border-[#E2DFD7] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-extrabold text-[#121619] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0E7C5B]" />
              <span>قواعد التدريب المخزنة في ذاكرة النموذج السيادي ({trainingEntries.length})</span>
            </h3>

            {trainingEntries.length === 0 ? (
              <div className="text-center py-8 text-xs text-[#6B7280]">
                لا توجد قواعد تدريب مخصصة حالياً. أضف قاعدتك الأولى أعلاه لتوجيه النموذج السيادي.
              </div>
            ) : (
              <div className="space-y-3">
                {trainingEntries.map((entry) => (
                  <div key={entry.id} className="p-4 rounded-xl border border-[#E2DFD7] bg-[#FAF9F6] space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-[#121619] flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px]">
                            {entry.domain}
                          </span>
                          <span>{entry.questionOrPrompt}</span>
                        </div>
                        <p className="text-xs text-[#4B5563] mt-1 whitespace-pre-wrap leading-relaxed">
                          {entry.answerTemplate}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeleteTraining(entry.id)}
                        className="text-rose-600 hover:text-rose-800 p-1.5 rounded-lg hover:bg-rose-50 transition-all cursor-pointer"
                        title="حذف القاعدة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
                ))}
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
              اختبر استجابة النموذج السيادي لأي سؤال تجاري أو استفسار فواتير أو طلب منتج فورياً.
            </p>
          </div>

          <form onSubmit={handleRunTest} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#374151]">نص الاستعلام أو الطلب التجريبي</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={testPrompt}
                  onChange={(e) => setTestPrompt(e.target.value)}
                  placeholder="مثال: ابحث عن لابتوب ديل برخص وسعر مناسب في المتجر"
                  className="flex-1 min-h-[46px] px-4 py-2 text-xs border border-[#D1CEC5] rounded-xl bg-white focus:border-[#0E7C5B] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={testing || !testPrompt.trim()}
                  className="px-6 min-h-[46px] bg-[#0E7C5B] text-white rounded-xl text-xs font-bold hover:bg-[#095C43] transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span>اختبار فوري</span>
                </button>
              </div>
            </div>
          </form>

          {testResponse && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
              <div className="text-xs font-bold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0E7C5B]" />
                <span>رد النموذج السيادي (محلي 100%):</span>
              </div>
              <p className="text-xs text-[#121619] bg-white p-3.5 rounded-xl border border-emerald-100 whitespace-pre-wrap leading-relaxed">
                {testResponse.reply}
              </p>
              {testResponse.items && testResponse.items.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#374151]">السلع والمنتجات المطابقة:</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {testResponse.items.map((item: any, i: number) => (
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
              كل مكتبة برمجية تعمل بنظام مستقل وموجه بالكامل للنموذج السيادي المحلي المجاني.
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
                  <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-bold">
                    سيادي محلي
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
