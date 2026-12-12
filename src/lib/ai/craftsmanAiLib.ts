import {
  invokeInterfaceAiAssistant,
  type DomainAssistantResponse,
} from './privateModelCore';

export const CRAFTSMAN_AI_DOMAIN = 'craftsman_services' as const;

export const craftsmanAiLib = {
  domain: CRAFTSMAN_AI_DOMAIN,

  draftServiceListing(params: {
    serviceTitle: string;
    price?: number;
    craftSpecialty?: string;
    storeName?: string;
    personaId?: string;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    const cleanTitle = params.serviceTitle.trim();
    const pricePart =
      typeof params.price === 'number' && Number.isFinite(params.price) && params.price > 0
        ? ` بتكلفة تقديرية ${Math.round(params.price)} ر.ي`
        : '';
    const storePart = params.storeName ? ` لمقدم الخدمة "${params.storeName}"` : '';
    const prompt = `اكتب وصفاً مهنياً دقيقاً ومقنعاً لخدمة "${cleanTitle}"${pricePart}${storePart} مع خطوات التنفيذ ومقترح باقة صيانة مناسبة.`;

    return invokeInterfaceAiAssistant({
      interfaceDomain: CRAFTSMAN_AI_DOMAIN,
      mode: 'merchant_assist',
      prompt,
      productTitle: cleanTitle,
      category: params.craftSpecialty,
      activeScreen: 'craftsman',
      personaId: params.personaId,
      signal: params.signal,
    });
  },
};
