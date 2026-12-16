import { GUIDED_TOUR_FLOW, YEMEN_KNOWLEDGE_BASE, type GuidedTourStep, type KnowledgeItem } from '../data/yemenKnowledgeBase';
import { isFuzzyMatch, normalizeArabic, tokenizeAndStem } from './arabicStemmer';

export type UserIntent = 'GREETING' | 'START_TOUR' | 'TOUR_NAVIGATION' | 'APP_HELP' | 'FOLLOW_UP_DETAIL' | 'KNOWLEDGE_QUERY' | 'STOP_SESSION' | 'UNKNOWN';

export interface EngineResponse {
  text: string;
  intent: UserIntent;
  matchedItem?: KnowledgeItem;
  activeTourStep?: GuidedTourStep;
  suggestions: string[];
  shouldContinueListening: boolean;
}

export interface ConversationContext {
  lastTopicId: string | null;
  activeTourStepId: string | null;
  turnCount: number;
  history: { role: 'user' | 'assistant'; text: string }[];
}

export class LocalAiEngine {
  private context: ConversationContext = { lastTopicId: null, activeTourStepId: null, turnCount: 0, history: [] };

  public resetContext(): void {
    this.context = { lastTopicId: null, activeTourStepId: null, turnCount: 0, history: [] };
  }

  public getProactiveGreeting(): EngineResponse {
    const step = GUIDED_TOUR_FLOW.welcome;
    this.context.activeTourStepId = step.stepId;
    this.context.history.push({ role: 'assistant', text: step.prompt });
    return { text: step.prompt, intent: 'GREETING', activeTourStep: step, suggestions: step.options.map((option) => option.label), shouldContinueListening: true };
  }

  private scoreItem(query: string, tokens: string[], item: KnowledgeItem): number {
    const normalizedTitle = normalizeArabic(item.title);
    let score = query.includes(normalizedTitle) || normalizedTitle.includes(query) ? 10 : 0;
    const titleTokens = tokenizeAndStem(item.title);
    const keywordTokens = item.keywords.flatMap(tokenizeAndStem);
    const regionTokens = item.region ? tokenizeAndStem(item.region) : [];
    const bodyTokens = tokenizeAndStem(`${item.summary} ${item.details}`);
    for (const token of tokens) {
      if (titleTokens.some((candidate) => isFuzzyMatch(token, candidate))) score += 10;
      if (keywordTokens.some((candidate) => isFuzzyMatch(token, candidate))) score += 7;
      if (regionTokens.some((candidate) => isFuzzyMatch(token, candidate))) score += 5;
      if (bodyTokens.some((candidate) => isFuzzyMatch(token, candidate))) score += 2;
    }
    if (this.context.lastTopicId === item.id && score > 0) score += 4;
    return score;
  }

  private matchTourOption(input: string): GuidedTourStep | null {
    const step = this.context.activeTourStepId ? GUIDED_TOUR_FLOW[this.context.activeTourStepId] : undefined;
    if (!step) return null;
    const tokens = tokenizeAndStem(input);
    let best: { stepId: string; hits: number } | null = null;
    for (const option of step.options) {
      const optionTokens = tokenizeAndStem(option.label);
      const hits = tokens.filter((token) => optionTokens.some((candidate) => isFuzzyMatch(token, candidate))).length;
      if (hits && (!best || hits > best.hits)) best = { stepId: option.targetStepId, hits };
    }
    return best ? GUIDED_TOUR_FLOW[best.stepId] || null : null;
  }

  public processUserMessage(rawInput: string): EngineResponse {
    const input = rawInput.trim();
    if (!input) return { text: 'أنا أستمع إليك، تفضل بسؤالي عن تراث اليمن أو معالمه.', intent: 'UNKNOWN', suggestions: [], shouldContinueListening: true };
    const normalized = normalizeArabic(input);
    this.context.turnCount += 1;
    this.context.history.push({ role: 'user', text: input });

    if (/^(توقف|ايقاف|انهاء|اغلاق|وداعا)/.test(normalized)) {
      this.context.activeTourStepId = null;
      const text = 'سعدت بمرافقتك في كنز اليمن. يمكنك بدء جولة جديدة متى شئت.';
      return { text, intent: 'STOP_SESSION', suggestions: ['ابدأ جولة جديدة', 'حدثني عن صنعاء القديمة'], shouldContinueListening: false };
    }
    if (/^(مرحبا|اهلا|السلام عليكم|هلا|صباح الخير|مساء الخير)$/.test(normalized) || /(ابدأ جوله|جوله تعريفيه|خذني في جوله)/.test(normalized)) {
      return this.getProactiveGreeting();
    }

    const tourStep = this.matchTourOption(input);
    if (tourStep) {
      this.context.activeTourStepId = tourStep.stepId;
      return { text: tourStep.prompt, intent: 'TOUR_NAVIGATION', activeTourStep: tourStep, suggestions: tourStep.options.map((option) => option.label), shouldContinueListening: true };
    }

    if (this.context.lastTopicId && /(تفاصيل اكثر|اشرح اكثر|كمل|تابع|حدثني اكثر)/.test(normalized)) {
      const item = YEMEN_KNOWLEDGE_BASE.find((candidate) => candidate.id === this.context.lastTopicId);
      if (item) return { text: `${item.details} هل تود معرفة المزيد عن ${item.title}؟`, intent: 'FOLLOW_UP_DETAIL', matchedItem: item, suggestions: item.followUpSuggestions, shouldContinueListening: true };
    }

    const tokens = tokenizeAndStem(input);
    let bestItem: KnowledgeItem | undefined;
    let bestScore = 0;
    for (const item of YEMEN_KNOWLEDGE_BASE) {
      const score = this.scoreItem(normalized, tokens, item);
      if (score > bestScore) { bestScore = score; bestItem = item; }
    }
    if (bestItem && bestScore >= 5) {
      this.context.lastTopicId = bestItem.id;
      this.context.activeTourStepId = null;
      return { text: `${bestItem.summary} ${bestItem.details}`, intent: bestItem.category === 'guide' ? 'APP_HELP' : 'KNOWLEDGE_QUERY', matchedItem: bestItem, suggestions: bestItem.followUpSuggestions, shouldContinueListening: true };
    }
    return {
      text: 'لم أجد جواباً دقيقاً في قاعدة المعرفة المحلية. أستطيع مساعدتك في استكشاف صنعاء القديمة أو شبام أو سقطرى أو مأرب أو عدن، أو يمكنني البحث عن خدمات ومنتجات التطبيق.',
      intent: 'UNKNOWN',
      suggestions: ['حدثني عن صنعاء القديمة', 'استكشف أرخبيل سقطرى', 'أخبرني عن سد مأرب'],
      shouldContinueListening: true,
    };
  }
}