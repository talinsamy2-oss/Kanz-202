import {
  invokeInterfaceAiAssistant,
  type DomainAssistantResponse,
} from './privateModelCore';

export const BUSINESS_ERP_AI_DOMAIN = 'business_erp' as const;

export interface BusinessErpInsightSummaryInput {
  storeName: string;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  lowStockCount: number;
  receivablesTotal: number;
  payablesTotal: number;
  invoiceCount: number;
}

export const businessErpAiLib = {
  domain: BUSINESS_ERP_AI_DOMAIN,

  analyzeStorePerformance(params: {
    metrics: BusinessErpInsightSummaryInput;
    focusQuestion?: string;
    personaId?: string;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    const { metrics } = params;
    const prompt = [
      `حلل الوضع المالي والمخزني لمتجر "${metrics.storeName}" بالريال اليمني:`,
      `- المبيعات/الإيرادات: ${Math.round(metrics.totalRevenue)} ر.ي (${metrics.invoiceCount} فاتورة)`,
      `- المصروفات: ${Math.round(metrics.totalExpenses)} ر.ي`,
      `- صافي الربح: ${Math.round(metrics.netProfit)} ر.ي`,
      `- أصناف منخفضة المخزون: ${metrics.lowStockCount}`,
      `- ذمم العملاء: ${Math.round(metrics.receivablesTotal)} ر.ي · ذمم الموردين: ${Math.round(metrics.payablesTotal)} ر.ي`,
      params.focusQuestion?.trim()
        ? `السؤال المحدد: ${params.focusQuestion.trim()}`
        : 'قدّم 3 توصيات عملية مركزة لتحسين التدفق النقدي والتسعير وإعادة التوريد.',
    ].join('\n');

    return invokeInterfaceAiAssistant({
      interfaceDomain: BUSINESS_ERP_AI_DOMAIN,
      mode: 'merchant_assist',
      prompt,
      productTitle: metrics.storeName,
      activeScreen: 'business',
      personaId: params.personaId,
      signal: params.signal,
    });
  },

  askErpAdvisor(params: {
    prompt: string;
    personaId?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    return invokeInterfaceAiAssistant({
      interfaceDomain: BUSINESS_ERP_AI_DOMAIN,
      mode: 'merchant_assist',
      prompt: params.prompt,
      activeScreen: 'business',
      personaId: params.personaId,
      history: params.history,
      signal: params.signal,
    });
  },
};
