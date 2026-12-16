import {
  invokeInterfaceAiAssistant,
  type DomainAssistantResponse,
} from './privateModelCore';

export const STOREFRONT_AI_DOMAIN = 'storefront' as const;

export const storefrontAiLib = {
  domain: STOREFRONT_AI_DOMAIN,

  askConcierge(params: {
    prompt: string;
    mode?:
      | 'customer_chat'
      | 'budget_finder'
      | 'semantic_search'
      | 'companion_chat'
      | 'voice_chat'
      | 'image_lookup';
    personaId?: string;
    activeScreen?: string;
    budget?: number;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    imageBase64?: string;
    imageMimeType?: string;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    return invokeInterfaceAiAssistant({
      interfaceDomain: STOREFRONT_AI_DOMAIN,
      mode: params.mode || 'customer_chat',
      prompt: params.prompt,
      personaId: params.personaId,
      activeScreen: params.activeScreen || 'storefront',
      budget: params.budget,
      history: params.history,
      imageBase64: params.imageBase64,
      imageMimeType: params.imageMimeType,
      signal: params.signal,
    });
  },
};
