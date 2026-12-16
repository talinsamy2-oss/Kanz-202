import type {
  ProductAiImageAspectRatio,
  ProductAiImageQuality,
  ProductAiMediaSubjectType,
  ProductAiStylePresetId,
  ProductAiVideoAspectRatio,
  ProductAiVideoDuration,
  ProductAiVideoResolution,
} from '../../utils/productAiMedia';
import {
  invokeInterfaceAiAssistant,
  readAiClientAuthHeaders,
  type AiEngineSource,
  type DomainAssistantResponse,
} from './privateModelCore';

export const MEDIA_STUDIO_AI_DOMAIN = 'media_studio' as const;

export interface MediaStudioReferencePayload {
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
  referenceImageUrl?: string;
}

export interface MediaStudioImageResult {
  imageUrl: string;
  model: string;
  engineUsed?: AiEngineSource;
  usedReferenceImage: boolean;
  aspectRatio: ProductAiImageAspectRatio;
}

export interface MediaStudioVideoStartResult {
  status: 'completed' | 'processing';
  jobId?: string;
  videoUrl?: string;
  model: string;
  engineUsed?: AiEngineSource;
  usedReferenceImage: boolean;
}

export interface MediaStudioVideoPollResult {
  status: 'completed' | 'processing';
  videoUrl?: string;
  model: string;
  engineUsed?: AiEngineSource;
}

export const mediaStudioAiLib = {
  domain: MEDIA_STUDIO_AI_DOMAIN,

  analyzeContentToStoryboard(params: {
    title: string;
    description: string;
    category?: string;
    subjectType: ProductAiMediaSubjectType;
    signal?: AbortSignal;
  }): Promise<DomainAssistantResponse> {
    const promptText =
      params.subjectType === 'blog_post' || params.subjectType === 'ad_text'
        ? `اقرأ العنوان "${params.title}" والمحتوى التالي:\n${params.description}\nثم استخلص وصفاً بصرياً مركزاً ومشهداً إعلانياً قصيراً وجذاباً مناسبين لإنتاج فيديو أو صورة إعلانية:`
        : `اكتب وصفاً تسويقياً احترافياً ومختصراً وعرضاً ترويجياً جذاباً للصنف: ${params.title}`;

    return invokeInterfaceAiAssistant({
      interfaceDomain: MEDIA_STUDIO_AI_DOMAIN,
      mode: 'merchant_assist',
      productTitle: params.title,
      category: params.category,
      activeScreen: 'merchant',
      prompt: promptText,
      signal: params.signal,
    });
  },

  async generateAdImage(params: {
    title: string;
    description: string;
    category?: string;
    price?: number;
    refinePrompt?: string;
    stylePreset: ProductAiStylePresetId;
    aspectRatio: ProductAiImageAspectRatio;
    imageQuality: ProductAiImageQuality;
    subjectType: ProductAiMediaSubjectType;
    reference?: MediaStudioReferencePayload;
    signal?: AbortSignal;
  }): Promise<MediaStudioImageResult> {
    const res = await fetch('/api/ai/generate-product-image', {
      method: 'POST',
      credentials: 'include',
      signal: params.signal,
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify({
        interfaceDomain: MEDIA_STUDIO_AI_DOMAIN,
        title: params.title,
        description: params.description,
        category: params.category,
        price:
          typeof params.price === 'number' && params.price > 0
            ? params.price
            : undefined,
        refinePrompt: params.refinePrompt?.trim() || '',
        stylePreset: params.stylePreset,
        aspectRatio: params.aspectRatio,
        imageQuality: params.imageQuality,
        subjectType: params.subjectType,
        ...(params.reference || {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      imageUrl?: string;
      model?: string;
      engineUsed?: AiEngineSource;
      usedReferenceImage?: boolean;
      aspectRatio?: ProductAiImageAspectRatio;
    };
    if (!res.ok || !data?.imageUrl) {
      throw new Error(
        data?.error || 'تعذر توليد الصورة الإعلانية من نموذج الذكاء الاصطناعي.'
      );
    }
    return {
      imageUrl: String(data.imageUrl),
      model: String(data.model || 'gemini-3.1-flash-lite-image'),
      engineUsed: data.engineUsed,
      usedReferenceImage: Boolean(data.usedReferenceImage),
      aspectRatio: data.aspectRatio || params.aspectRatio,
    };
  },

  async startAdVideoJob(params: {
    title: string;
    description: string;
    category?: string;
    price?: number;
    refinePrompt?: string;
    stylePreset: ProductAiStylePresetId;
    videoAspectRatio: ProductAiVideoAspectRatio;
    videoDuration: ProductAiVideoDuration;
    videoResolution: ProductAiVideoResolution;
    subjectType: ProductAiMediaSubjectType;
    reference?: MediaStudioReferencePayload;
    signal?: AbortSignal;
  }): Promise<MediaStudioVideoStartResult> {
    const res = await fetch('/api/ai/generate-product-video', {
      method: 'POST',
      credentials: 'include',
      signal: params.signal,
      headers: readAiClientAuthHeaders(),
      body: JSON.stringify({
        interfaceDomain: MEDIA_STUDIO_AI_DOMAIN,
        title: params.title,
        description: params.description,
        category: params.category,
        price:
          typeof params.price === 'number' && params.price > 0
            ? params.price
            : undefined,
        refinePrompt: params.refinePrompt?.trim() || '',
        stylePreset: params.stylePreset,
        videoAspectRatio: params.videoAspectRatio,
        videoDuration: params.videoDuration,
        videoResolution: params.videoResolution,
        subjectType: params.subjectType,
        ...(params.reference || {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      status?: 'completed' | 'processing';
      jobId?: string;
      videoUrl?: string;
      model?: string;
      engineUsed?: AiEngineSource;
      usedReferenceImage?: boolean;
    };
    if (res.ok === false) {
      throw new Error(
        data?.error || 'تعذر بدء توليد الفيديو الإعلاني بالذكاء الاصطناعي.'
      );
    }
    return {
      status: data.status === 'completed' ? 'completed' : 'processing',
      jobId: data.jobId ? String(data.jobId) : undefined,
      videoUrl: data.videoUrl ? String(data.videoUrl) : undefined,
      model: String(data.model || 'gemini-omni-1.2-flash'),
      engineUsed: data.engineUsed,
      usedReferenceImage: Boolean(data.usedReferenceImage),
    };
  },

  async pollAdVideoJob(
    jobId: string,
    signal?: AbortSignal
  ): Promise<MediaStudioVideoPollResult> {
    const res = await fetch(`/api/ai/video-jobs/${encodeURIComponent(jobId)}`, {
      method: 'GET',
      credentials: 'include',
      signal,
      headers: readAiClientAuthHeaders(),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      status?: 'completed' | 'processing' | 'failed';
      videoUrl?: string;
      model?: string;
      engineUsed?: AiEngineSource;
    };
    if (res.status === 504 || data?.status === 'failed' || !res.ok) {
      throw new Error(data?.error || 'تعذر إكمال توليد الفيديو الإعلاني.');
    }
    return {
      status: data.status === 'completed' ? 'completed' : 'processing',
      videoUrl: data.videoUrl ? String(data.videoUrl) : undefined,
      model: String(data.model || 'gemini-omni-1.2-flash'),
      engineUsed: data.engineUsed,
    };
  },
};
