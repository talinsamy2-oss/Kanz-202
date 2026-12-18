import {
  invokeInterfaceAiAssistant,
  type DomainAssistantResponse,
} from './privateModelCore';

export const MERCHANT_CATALOG_AI_DOMAIN = 'merchant_catalog' as const;

export const merchantCatalogAiLib = {
  domain: MERCHANT_CATALOG_AI_DOMAIN,

  draftProductCopy(params: {
    productTitle: string;
    price?: number;
    category?: string;
    storeName?: string;
    vendorType?: string;
    personaId?: string;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    const cleanTitle = params.productTitle.trim();
    const pricePart =
      typeof params.price === 'number' && Number.isFinite(params.price) && params.price > 0
        ? ` بسعر ${Math.round(params.price)} ر.ي`
        : '';
    const storePart = params.storeName ? ` في متجر "${params.storeName}"` : '';
    const prompt = `اكتب وصفاً تسويقياً احترافياً وجذاباً للصنف "${cleanTitle}"${pricePart}${storePart} مع مقترح عرض ترويجي مختصر يناسب السوق اليمني.`;

    return invokeInterfaceAiAssistant({
      interfaceDomain: MERCHANT_CATALOG_AI_DOMAIN,
      mode: 'merchant_assist',
      prompt,
      productTitle: cleanTitle,
      category: params.category,
      activeScreen: 'merchant',
      personaId: params.personaId,
      signal: params.signal,
    });
  },

  askMerchantAdvisor(params: {
    prompt: string;
    productTitle?: string;
    category?: string;
    personaId?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    imageBase64?: string;
    imageMimeType?: string;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    return invokeInterfaceAiAssistant({
      interfaceDomain: MERCHANT_CATALOG_AI_DOMAIN,
      mode: 'merchant_assist',
      prompt: params.prompt,
      productTitle: params.productTitle,
      category: params.category,
      activeScreen: 'merchant',
      personaId: params.personaId,
      history: params.history,
      imageBase64: params.imageBase64,
      imageMimeType: params.imageMimeType,
      signal: params.signal,
    });
  },
};
