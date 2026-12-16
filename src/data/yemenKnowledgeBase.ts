export interface KnowledgeItem {
  id: string;
  category: 'heritage' | 'landmarks' | 'culture' | 'services' | 'guide' | 'faq';
  title: string;
  region?: string;
  keywords: string[];
  summary: string;
  details: string;
  steps?: string[];
  followUpSuggestions: string[];
}

export interface GuidedTourStep {
  stepId: string;
  title: string;
  prompt: string;
  nextStepId?: string;
  options: { label: string; targetStepId: string }[];
}

export const YEMEN_KNOWLEDGE_BASE: KnowledgeItem[] = [
  {
    id: 'sanaa-old-city', category: 'landmarks', title: 'مدينة صنعاء القديمة', region: 'صنعاء',
    keywords: ['صنعاء', 'القديمة', 'باب اليمن', 'الجامع الكبير', 'معمار', 'تراث', 'قمريات'],
    summary: 'تشتهر صنعاء القديمة بمبانيها البرجية المزخرفة بالقمريات والجص الأبيض وأسواقها التاريخية.',
    details: 'تضم المدينة أبواباً وأسواقاً تاريخية ومبانٍ متعددة الطوابق من الطين والآجر، ويُعد باب اليمن والجامع الكبير من أبرز معالمها.',
    followUpSuggestions: ['أخبرني عن باب اليمن وأسواق صنعاء', 'ما هي القمريات؟', 'انتقل إلى شبام حضرموت'],
  },
  {
    id: 'shibam-hadhramaut', category: 'landmarks', title: 'شبام حضرموت', region: 'حضرموت',
    keywords: ['شبام', 'حضرموت', 'ناطحات', 'سحاب', 'طين', 'وادي', 'مانهاتن'],
    summary: 'تشتهر شبام بمبانيها الطينية الشاهقة وتُعرف بلقب مانهاتن الصحراء.',
    details: 'تقع شبام في وادي حضرموت، وتبرز فيها أبراج سكنية طينية متقاربة صُممت لتناسب بيئة الوادي ومناخه.',
    followUpSuggestions: ['كيف تُبنى البيوت الطينية في شبام؟', 'ما أبرز معالم حضرموت؟', 'استكشف جزيرة سقطرى'],
  },
  {
    id: 'socotra-island', category: 'landmarks', title: 'أرخبيل سقطرى', region: 'سقطرى',
    keywords: ['سقطرى', 'دم الأخوين', 'جزيرة', 'محمية', 'قلنسية', 'ديحمري', 'حوق'],
    summary: 'أرخبيل سقطرى غني بالنباتات والحيوانات المتنوعة، ومن أشهر رموزه شجرة دم الأخوين.',
    details: 'تضم الجزيرة مواقع طبيعية مثل شاطئ قلنسية ومحمية ديحمري البحرية وكهف حوق، وتتميز بتنوعها الحيوي.',
    followUpSuggestions: ['حدثني عن شجرة دم الأخوين', 'ما أبرز مواقع سقطرى؟', 'استكشف قلعة القاهرة في تعز'],
  },
  {
    id: 'marib-dam-bilqis', category: 'heritage', title: 'سد مأرب وعرش بلقيس', region: 'مأرب',
    keywords: ['مأرب', 'سد', 'بلقيس', 'سبأ', 'عرش', 'معبد', 'أوام', 'برآن'],
    summary: 'يرتبط سد مأرب بتاريخ مملكة سبأ وبأنظمة الري القديمة في اليمن.',
    details: 'تضم المنطقة مواقع أثرية بارزة منها سد مأرب ومعبدا برآن وأوام، وترتبط بتاريخ سبأ والملكة بلقيس.',
    followUpSuggestions: ['ما قصة مملكة سبأ؟', 'كيف كانت أنظمة الري القديمة؟', 'تعرف على البن اليمني'],
  },
  {
    id: 'yemeni-coffee', category: 'culture', title: 'البن اليمني الأصيل', region: 'حراز / يافع / المخا',
    keywords: ['بن', 'قهوة', 'موكا', 'المخا', 'حراز', 'يافع', 'قشر'],
    summary: 'للبن اليمني تاريخ عريق، وارتبط اسم الموكا بميناء المخا.',
    details: 'تزرع مناطق يمنية مرتفعة البن في مدرجات جبلية، ويُعد مشروب القشر من المشروبات المعروفة في الضيافة اليمنية.',
    followUpSuggestions: ['كيف يُحضّر القشر اليمني؟', 'ما الفرق بين أنواع البن؟', 'استكشف الفنون الشعبية'],
  },
  {
    id: 'aden-cisterns', category: 'landmarks', title: 'صهاريج عدن وقلعة صيرة', region: 'عدن',
    keywords: ['عدن', 'صهاريج', 'الطويلة', 'صيرة', 'قلعة', 'كريتر', 'ميناء'],
    summary: 'تُعد صهاريج عدن نظاماً تاريخياً لحصاد مياه الأمطار، وتطل قلعة صيرة على الميناء.',
    details: 'تقع صهاريج الطويلة في كريتر، وهي أحواض مترابطة منحوتة في الصخور، أما قلعة صيرة فتقع على مرتفع صخري قرب الميناء.',
    followUpSuggestions: ['ما أبرز معالم عدن؟', 'كيف تعمل الصهاريج؟', 'كيف أستخدم تطبيق كنز اليمن؟'],
  },
  {
    id: 'app-guide-features', category: 'guide', title: 'دليل استخدام كنز اليمن',
    keywords: ['تطبيق', 'كنز', 'مساعدة', 'دليل', 'شرح', 'كيف', 'ميزات', 'البحث', 'الصوت'],
    summary: 'يساعدك كنز اليمن في استكشاف التراث والمعالم وميزات التطبيق بالصوت أو النص.',
    details: 'يمكنك سؤال المساعد عن المعالم اليمنية، استخدام الاقتراحات لمتابعة الحديث، أو كتابة سؤالك عند عدم توفر الميكروفون.',
    steps: ['اضغط زر الميكروفون واسمح للمتصفح باستخدامه.', 'تحدث عن معلم أو مدينة تريد استكشافها.', 'اختر اقتراحاً للانتقال إلى موضوع مرتبط.'],
    followUpSuggestions: ['ابدأ جولة تعريفية في كنوز اليمن', 'حدثني عن صنعاء القديمة', 'استكشف أرخبيل سقطرى'],
  },
];

export const GUIDED_TOUR_FLOW: Record<string, GuidedTourStep> = {
  welcome: {
    stepId: 'welcome', title: 'بداية الجولة',
    prompt: 'أهلاً بك في كنز اليمن! أنا دليلك لاستكشاف التراث والمعالم. بماذا نبدأ: العمارة التاريخية، أم الطبيعة، أم شرح التطبيق؟',
    options: [
      { label: 'العمارة التاريخية', targetStepId: 'architecture' },
      { label: 'عجائب الطبيعة', targetStepId: 'nature' },
      { label: 'شرح التطبيق', targetStepId: 'app' },
    ],
  },
  architecture: {
    stepId: 'architecture', title: 'العمارة اليمنية',
    prompt: 'من مباني صنعاء القديمة إلى أبراج شبام الطينية، للعمارة اليمنية طرز مميزة. أيهما نكتشف أولاً؟',
    options: [
      { label: 'صنعاء القديمة', targetStepId: 'sanaa' },
      { label: 'شبام حضرموت', targetStepId: 'shibam' },
    ],
  },
  sanaa: { stepId: 'sanaa', title: 'صنعاء القديمة', prompt: 'تشتهر صنعاء القديمة بالقمريات وباب اليمن وأسواقها. هل ننتقل إلى شبام أم إلى البن اليمني؟', options: [{ label: 'شبام', targetStepId: 'shibam' }, { label: 'البن اليمني', targetStepId: 'coffee' }] },
  shibam: { stepId: 'shibam', title: 'شبام حضرموت', prompt: 'تشتهر شبام بأبراجها الطينية الشاهقة في وادي حضرموت. هل نكمل إلى سقطرى؟', options: [{ label: 'سقطرى', targetStepId: 'nature' }, { label: 'العودة للبداية', targetStepId: 'welcome' }] },
  nature: { stepId: 'nature', title: 'عجائب الطبيعة', prompt: 'تتميز سقطرى بتنوعها الطبيعي وشجرة دم الأخوين. هل تود استكشافها أم شرح التطبيق؟', options: [{ label: 'شرح التطبيق', targetStepId: 'app' }, { label: 'جولة العمارة', targetStepId: 'architecture' }] },
  coffee: { stepId: 'coffee', title: 'البن اليمني', prompt: 'ارتبط البن اليمني تاريخياً بمناطق زراعته وميناء المخا. يمكنك سؤالي عن أي معلم آخر.', options: [{ label: 'ابدأ من جديد', targetStepId: 'welcome' }, { label: 'استكشف سقطرى', targetStepId: 'nature' }] },
  app: { stepId: 'app', title: 'دليل التطبيق', prompt: 'يمكنك التحدث معي أو كتابة السؤال، ثم متابعة الحديث عبر الاقتراحات. جرب سؤالي عن أي مدينة يمنية.', options: [{ label: 'جولة العمارة', targetStepId: 'architecture' }, { label: 'استكشف سقطرى', targetStepId: 'nature' }] },
};