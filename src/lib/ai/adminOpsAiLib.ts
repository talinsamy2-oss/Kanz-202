import {
  invokeInterfaceAiAssistant,
  readAiClientAuthHeaders,
  type DomainAssistantResponse,
  type InterfaceAiLibraryDescriptor,
  type PrivateAiConfigUpdateInput,
  type PrivateAiPublicConfig,
} from './privateModelCore';
import type { SovereignTrainingEntry, SovereignTrainingInput } from './sovereignNlpCore';

export const ADMIN_OPS_AI_DOMAIN = 'admin_ops' as const;

export interface PrivateAiStatusResponse {
  config: PrivateAiPublicConfig;
  libraries: InterfaceAiLibraryDescriptor[];
  envPrivateKeyConfigured: boolean;
  cloudGeminiConfigured: boolean;
  trainingEntries?: SovereignTrainingEntry[];
}

export interface PrivateAiProbeResponse {
  reachable: boolean;
  latencyMs: number;
  modelId: string;
  protocol: string;
  replyPreview?: string;
  error?: string;
}

export const adminOpsAiLib = {
  domain: ADMIN_OPS_AI_DOMAIN,

  async fetchPrivateAiStatus(
    signal?: AbortSignal
  ): Promise<PrivateAiStatusResponse> {
    const res = await fetch('/api/ai/private-model', {
      method: 'GET',
      credentials: 'include',
      signal,
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PrivateAiStatusResponse> & {
      error?: string;
    };
    if (!res.ok || !data.config) {
      throw new Error(
        data.error || 'تعذر جلب إعدادات النموذج السيادي من الخادم.'
      );
    }
    return {
      config: data.config,
      libraries: Array.isArray(data.libraries) ? data.libraries : [],
      envPrivateKeyConfigured: Boolean(data.envPrivateKeyConfigured),
      cloudGeminiConfigured: Boolean(data.cloudGeminiConfigured),
      trainingEntries: Array.isArray(data.trainingEntries) ? data.trainingEntries : [],
    };
  },

  async savePrivateAiConfig(
    input: PrivateAiConfigUpdateInput
  ): Promise<PrivateAiStatusResponse> {
    const res = await fetch('/api/ai/private-model', {
      method: 'PUT',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PrivateAiStatusResponse> & {
      error?: string;
    };
    if (!res.ok || !data.config) {
      throw new Error(
        data.error || 'تعذر حفظ إعدادات النموذج السيادي.'
      );
    }
    return {
      config: data.config,
      libraries: Array.isArray(data.libraries) ? data.libraries : [],
      envPrivateKeyConfigured: Boolean(data.envPrivateKeyConfigured),
      cloudGeminiConfigured: Boolean(data.cloudGeminiConfigured),
      trainingEntries: Array.isArray(data.trainingEntries) ? data.trainingEntries : [],
    };
  },

  async fetchTrainingEntries(signal?: AbortSignal): Promise<SovereignTrainingEntry[]> {
    const res = await fetch('/api/ai/sovereign-training', {
      method: 'GET',
      credentials: 'include',
      signal,
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ([]))) as SovereignTrainingEntry[] & { error?: string };
    if (!res.ok) {
      throw new Error((data as any)?.error || 'تعذر جلب قواعد التدريب للنموذج السيادي.');
    }
    return Array.isArray(data) ? data : [];
  },

  async saveTrainingEntry(input: SovereignTrainingInput): Promise<SovereignTrainingEntry[]> {
    const res = await fetch('/api/ai/sovereign-training', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ([]))) as SovereignTrainingEntry[] & { error?: string };
    if (!res.ok) {
      throw new Error((data as any)?.error || 'تعذر حفظ قاعدة التدريب السيادية.');
    }
    return Array.isArray(data) ? data : [];
  },

  async deleteTrainingEntry(id: string): Promise<SovereignTrainingEntry[]> {
    const res = await fetch(`/api/ai/sovereign-training/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ([]))) as SovereignTrainingEntry[] & { error?: string };
    if (!res.ok) {
      throw new Error((data as any)?.error || 'تعذر حذف قاعدة التدريب السيادية.');
    }
    return Array.isArray(data) ? data : [];
  },

  async probePrivateAiEndpoint(
    overrideInput?: PrivateAiConfigUpdateInput
  ): Promise<PrivateAiProbeResponse> {
    const res = await fetch('/api/ai/private-model/probe', {
      method: 'POST',
      credentials: 'include',
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify(overrideInput || {}),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<PrivateAiProbeResponse> & {
      error?: string;
    };
    if (!res.ok) {
      throw new Error(
        data.error || 'تعذر اختبار استجابة النموذج السيادي.'
      );
    }
    return {
      reachable: Boolean(data.reachable),
      latencyMs: Number(data.latencyMs || 0),
      modelId: String(data.modelId || 'kanz-sovereign-arabic-v1'),
      protocol: String(data.protocol || 'sovereign_local'),
      replyPreview: data.replyPreview,
      error: data.error,
    };
  },

  askOpsAdvisor(params: {
    prompt: string;
    personaId?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    return invokeInterfaceAiAssistant({
      interfaceDomain: ADMIN_OPS_AI_DOMAIN,
      mode: 'customer_chat',
      prompt: params.prompt,
      activeScreen: 'admin',
      personaId: params.personaId,
      history: params.history,
      signal: params.signal,
    });
  },
};
