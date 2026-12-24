import { GoogleGenAI } from '@google/genai';
import type express from 'express';
import type { PlatformUser } from '../src/types/platform';
import {
  buildGoogleImagesSearchUrl,
  buildYouTubeSearchUrl,
  cleanPlainText,
  extractJsonObjectFromText,
  extractUrlsFromText,
  normalizeImageSearchResults,
  normalizeSourceLinks,
  normalizeVideoSearchResults,
  parseBingImageAsyncHtml,
  parseDuckDuckGoImageResults,
  parseOpenverseImageResults,
  parseYouTubeSearchHtml,
  type MediaSearchImageResult,
  type MediaSearchResponse,
  type MediaSearchSourceLink,
  type MediaSearchVideoResult,
} from '../src/utils/mediaSearchHelpers';

export interface MediaSearchRouteDeps {
  app: express.Express;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  checkRateLimit?: (
    req: express.Request,
    res: express.Response,
    bucket: string,
    maxRequests: number,
    windowMs: number,
    suffix?: string
  ) => boolean;
}

const ALLOWED_ROLES = new Set([
  'admin',
  'staff',
  'merchant',
  'craftsman',
  'pharmacy',
  'medical_wholesaler',
  'clinic',
  'hospital',
  'doctor',
]);

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const INITIAL_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const defaultSearchAi = new GoogleGenAI({
  apiKey: INITIAL_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

let cachedOverrideClient: { key: string; client: GoogleGenAI } | null = null;
function getSearchAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) return null;
  if (apiKey === INITIAL_API_KEY) return defaultSearchAi;
  if (!cachedOverrideClient || cachedOverrideClient.key !== apiKey) {
    cachedOverrideClient = {
      key: apiKey,
      client: new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }),
    };
  }
  return cachedOverrideClient.client;
}

function collectCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ url: string; title?: string }> {
  const sources: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function searchDuckDuckGoImages(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchImageResult[]> {
  try {
    const tokenUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchPhrase)}&iax=images&ia=images`;
    const tokenRes = await fetch(tokenUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!tokenRes.ok) return [];
    const html = await tokenRes.text();
    const vqd =
      html.match(/vqd=["']([^"']+)["']/)?.[1] ||
      html.match(/vqd=([0-9-]+)/)?.[1] ||
      '';
    if (!vqd) return [];

    const apiUrl = `https://duckduckgo.com/i.js?l=xa-ar&o=json&q=${encodeURIComponent(searchPhrase)}&vqd=${encodeURIComponent(vqd)}&f=,,,,,&p=1`;
    const dataRes = await fetch(apiUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: 'https://duckduckgo.com/',
        Accept: 'application/json',
      },
    });
    if (!dataRes.ok) return [];
    const payload = await dataRes.json();
    return parseDuckDuckGoImageResults(payload, fallbackQuery, 12);
  } catch {
    return [];
  }
}

async function searchBingImagesAsync(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchImageResult[]> {
  try {
    const endpoint = `https://www.bing.com/images/async?q=${encodeURIComponent(searchPhrase)}&first=0&count=14&mmasync=1`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseBingImageAsyncHtml(html, fallbackQuery, 12);
  } catch {
    return [];
  }
}

async function searchOpenverseImages(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchImageResult[]> {
  try {
    const endpoint = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(searchPhrase)}&page_size=18`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(4500),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'aistudio-build',
      },
    });
    if (!res.ok) return [];
    const payload = await res.json();
    return parseOpenverseImageResults(payload, fallbackQuery, 12);
  } catch {
    return [];
  }
}

async function searchYouTubeWeb(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchVideoResult[]> {
  try {
    const endpoint = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchPhrase)}`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(7000),
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseYouTubeSearchHtml(html, fallbackQuery, 12);
  } catch {
    return [];
  }
}

async function searchWithGeminiGrounding(
  ai: GoogleGenAI,
  type: 'image' | 'video',
  searchPhrase: string,
  query: string
): Promise<{
  images: MediaSearchImageResult[];
  videos: MediaSearchVideoResult[];
  sources: MediaSearchSourceLink[];
}> {
  const prompt =
    type === 'image'
      ? `Use Google Search to find up to 8 REAL, publicly accessible direct product photo URLs (.jpg, .jpeg, .png, .webp or images.unsplash.com / images.pexels.com / upload.wikimedia.org / official product image CDN URLs) for the exact product: "${searchPhrase}".
Prefer high-resolution clean product photography with no watermarks.
Return ONLY a strict JSON object with this shape:
{"items":[{"title":"وصف مختصر للصورة","imageUrl":"https://...","sourceUrl":"https://..."}]}
Do NOT invent or guess URLs; only include real URLs returned by Google Search.`
      : `Use Google Search to find up to 8 REAL YouTube videos (youtube.com/watch?v=... or youtu.be/...) reviewing, showcasing, or demonstrating the exact product: "${searchPhrase}".
Prefer Arabic or clear visual product showcase videos.
Return ONLY a strict JSON object with this shape:
{"items":[{"title":"عنوان الفيديو","url":"https://www.youtube.com/watch?v=...","channel":"اسم القناة"}]}
Do NOT invent video IDs; only include real YouTube URLs found via Google Search.`;

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    }),
    4500
  );

  const outputText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
  const rawCitations = collectCitations(
    interaction as Parameters<typeof collectCitations>[0]
  );
  const parsedObj = extractJsonObjectFromText(outputText);
  const parsedItems = Array.isArray(parsedObj?.items) ? parsedObj.items : [];
  const extractedTextUrls = extractUrlsFromText(outputText);
  const sources = normalizeSourceLinks(rawCitations, 8);

  if (type === 'image') {
    const combinedImageCandidates: Array<{
      title?: unknown;
      imageUrl?: unknown;
      url?: unknown;
      sourceUrl?: unknown;
    }> = [
      ...parsedItems.map((it) =>
        it && typeof it === 'object' ? (it as Record<string, unknown>) : {}
      ),
      ...rawCitations.map((c) => ({ title: c.title, imageUrl: c.url, sourceUrl: c.url })),
      ...extractedTextUrls.map((url) => ({ title: query, imageUrl: url })),
    ];
    return {
      images: normalizeImageSearchResults(combinedImageCandidates, query, 12),
      videos: [],
      sources,
    };
  }

  const combinedVideoCandidates: Array<{
    title?: unknown;
    url?: unknown;
    channel?: unknown;
  }> = [
    ...parsedItems.map((it) =>
      it && typeof it === 'object' ? (it as Record<string, unknown>) : {}
    ),
    ...rawCitations.map((c) => ({ title: c.title, url: c.url })),
    ...extractedTextUrls.map((url) => ({ title: query, url })),
  ];
  return {
    images: [],
    videos: normalizeVideoSearchResults(combinedVideoCandidates, query, 12),
    sources,
  };
}

export function registerMediaSearchRoutes(deps: MediaSearchRouteDeps): void {
  const { app, requireActiveActor, checkRateLimit } = deps;

  app.post('/api/media/search', async (req, res) => {
    const actor = requireActiveActor(req, res);
    if (!actor) return;

    if (!ALLOWED_ROLES.has(actor.role)) {
      res.status(403).json({
        error: 'البحث التلقائي عن وسائط المنتجات متاح للتجار والحرفيين والجهات الطبية والإدارة فقط.',
      });
      return;
    }

    if (checkRateLimit && !checkRateLimit(req, res, 'media-search', 24, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      query?: unknown;
      type?: unknown;
    };
    // Always preserve the FULL product name entered by the user (never truncate to the first word or pollute with broad category labels).
    const query = cleanPlainText(body.query, 160);
    const type: 'image' | 'video' = body.type === 'video' ? 'video' : 'image';

    if (query.length < 2) {
      res.status(400).json({ error: 'يرجى كتابة اسم المنتج أو عبارة بحث واضحة (حرفين على الأقل).' });
      return;
    }

    const googleImagesSearchUrl = buildGoogleImagesSearchUrl(query);
    const youtubeSearchUrl = buildYouTubeSearchUrl(query);
    const ai = getSearchAiClient();

    if (type === 'video') {
      let videos = await searchYouTubeWeb(query, query);
      let sources: MediaSearchSourceLink[] = [];
      let provider: MediaSearchResponse['provider'] = 'youtube_web';

      if (videos.length === 0 && ai) {
        try {
          const grounded = await searchWithGeminiGrounding(ai, 'video', query, query);
          videos = grounded.videos;
          sources = grounded.sources;
          provider = 'gemini_search';
        } catch {
          // keep graceful empty response with fallback link
        }
      }

      if (videos.length > 0 && sources.length === 0) {
        sources = [
          {
            title: `بحث YouTube: ${query}`,
            url: youtubeSearchUrl,
            domain: 'youtube.com',
          },
        ];
      }

      const response: MediaSearchResponse = {
        ok: true,
        type: 'video',
        query,
        images: [],
        videos,
        sources,
        provider,
        googleImagesSearchUrl,
        youtubeSearchUrl,
      };
      res.json(response);
      return;
    }

    // Image search: run full-query DuckDuckGo Images & Bing Images Async in parallel for accurate multi-word Arabic product matches
    const [ddgImages, bingImages] = await Promise.all([
      searchDuckDuckGoImages(query, query),
      searchBingImagesAsync(query, query),
    ]);

    const seenUrls = new Set<string>();
    const merged: MediaSearchImageResult[] = [];
    for (const img of [
      ...bingImages.filter((i) => i.isDirectImage),
      ...ddgImages.filter((i) => i.isDirectImage),
      ...bingImages.filter((i) => !i.isDirectImage),
      ...ddgImages.filter((i) => !i.isDirectImage),
    ]) {
      if (seenUrls.has(img.imageUrl)) continue;
      seenUrls.add(img.imageUrl);
      merged.push(img);
      if (merged.length >= 12) break;
    }

    let extraSources: MediaSearchSourceLink[] = [];
    let provider: MediaSearchResponse['provider'] =
      bingImages.length > 0 && ddgImages.length > 0
        ? 'hybrid'
        : bingImages.length > 0
          ? 'bing_web'
          : 'duckduckgo';

    // Only if both primary web engines return zero images for the FULL query, query Openverse & Gemini with the FULL query (never words[0])
    if (merged.length === 0) {
      const [openverseImages, geminiResult] = await Promise.all([
        searchOpenverseImages(query, query),
        ai ? searchWithGeminiGrounding(ai, 'image', query, query).catch(() => null) : Promise.resolve(null),
      ]);
      for (const img of [
        ...(geminiResult?.images ?? []),
        ...openverseImages,
      ]) {
        if (seenUrls.has(img.imageUrl)) continue;
        seenUrls.add(img.imageUrl);
        merged.push(img);
        if (merged.length >= 12) break;
      }
      extraSources = geminiResult?.sources ?? [];
      provider = (geminiResult?.images?.length ?? 0) > 0 ? 'gemini_search' : 'openverse';
    }

    const sources: MediaSearchSourceLink[] = [
      ...extraSources,
      ...(merged.length > 0
        ? [{ title: `بحث صور Google: ${query}`, url: googleImagesSearchUrl, domain: 'google.com' }]
        : []),
    ].slice(0, 8);

    const response: MediaSearchResponse = {
      ok: true,
      type: 'image',
      query,
      images: merged,
      videos: [],
      sources,
      provider,
      googleImagesSearchUrl,
      youtubeSearchUrl,
    };
    res.json(response);
  });
}
