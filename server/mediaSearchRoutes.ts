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
  'medical_wholesale',
  'medical_center',
  'clinic',
  'hospital',
  'doctor',
]);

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

async function searchOpenverseImages(
  searchPhrase: string,
  fallbackQuery: string
): Promise<MediaSearchImageResult[]> {
  const fetchQuery = async (q: string): Promise<MediaSearchImageResult[]> => {
    try {
      const endpoint = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=18`;
      const res = await fetch(endpoint, {
        signal: AbortSignal.timeout(5000),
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
  };

  const primary = await fetchQuery(searchPhrase);
  if (primary.length >= 4) return primary;

  // Retry with the primary keyword when a narrow phrase yields very few photos
  const words = searchPhrase.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length >= 2) {
    const broader = await fetchQuery(words[0]);
    const seen = new Set(primary.map((p) => p.imageUrl));
    const merged = [...primary];
    for (const item of broader) {
      if (seen.has(item.imageUrl)) continue;
      seen.add(item.imageUrl);
      merged.push(item);
      if (merged.length >= 12) break;
    }
    return merged;
  }
  return primary;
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
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    return parseYouTubeSearchHtml(html, fallbackQuery, 10);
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
      ? `Use Google Search to find up to 8 REAL, publicly accessible direct product photo URLs (.jpg, .jpeg, .png, .webp or images.unsplash.com / images.pexels.com / upload.wikimedia.org / official product image CDN URLs) for the product: "${searchPhrase}".
Prefer high-resolution clean product photography with no watermarks.
Return ONLY a strict JSON object with this shape:
{"items":[{"title":"وصف مختصر للصورة","imageUrl":"https://...","sourceUrl":"https://..."}]}
Do NOT invent or guess URLs; only include real URLs returned by Google Search.`
      : `Use Google Search to find up to 8 REAL YouTube videos (youtube.com/watch?v=... or youtu.be/...) reviewing, showcasing, or demonstrating the product: "${searchPhrase}".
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
      images: normalizeImageSearchResults(combinedImageCandidates, query, 10),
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
    videos: normalizeVideoSearchResults(combinedVideoCandidates, query, 10),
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

    if (checkRateLimit && !checkRateLimit(req, res, 'media-search', 18, 60_000, actor.id)) {
      return;
    }

    const body = (req.body || {}) as {
      query?: unknown;
      type?: unknown;
      category?: unknown;
    };
    const query = cleanPlainText(body.query, 120);
    const category = cleanPlainText(body.category, 60);
    const type: 'image' | 'video' = body.type === 'video' ? 'video' : 'image';

    if (query.length < 2) {
      res.status(400).json({ error: 'يرجى كتابة اسم المنتج أو عبارة بحث واضحة (حرفين على الأقل).' });
      return;
    }

    const searchPhrase = category && !query.includes(category) ? `${query} ${category}` : query;
    const googleImagesSearchUrl = buildGoogleImagesSearchUrl(searchPhrase);
    const youtubeSearchUrl = buildYouTubeSearchUrl(searchPhrase);
    const ai = getSearchAiClient();

    if (type === 'video') {
      // Fast primary path: live YouTube search gives exact titles, durations, channels, and valid embeds
      let videos = await searchYouTubeWeb(searchPhrase, query);
      let sources: MediaSearchSourceLink[] = [];
      let provider: MediaSearchResponse['provider'] = 'youtube_web';

      if (videos.length === 0 && ai) {
        try {
          const grounded = await searchWithGeminiGrounding(ai, 'video', searchPhrase, query);
          videos = grounded.videos;
          sources = grounded.sources;
          provider = 'gemini_search';
        } catch {
          // keep empty graceful response with fallback link
        }
      }

      if (videos.length > 0 && sources.length === 0) {
        sources = [
          {
            title: `بحث YouTube: ${searchPhrase}`,
            url: youtubeSearchUrl,
            domain: 'youtube.com',
          },
        ];
      }

      const response: MediaSearchResponse = {
        ok: true,
        type: 'video',
        query: searchPhrase,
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

    // Image search: fast Openverse lookup first (with automatic broader-term retry)
    const openverseImages = await searchOpenverseImages(searchPhrase, query);
    const directOpenverseCount = openverseImages.filter((i) => i.isDirectImage).length;

    const geminiResult =
      directOpenverseCount < 6 && ai
        ? await searchWithGeminiGrounding(ai, 'image', searchPhrase, query).catch(() => null)
        : null;

    const geminiImages = geminiResult?.images ?? [];
    const seenUrls = new Set<string>();
    const merged: MediaSearchImageResult[] = [];

    // Prioritize direct image URLs from both Gemini grounding and Openverse
    for (const img of [
      ...geminiImages.filter((i) => i.isDirectImage),
      ...openverseImages.filter((i) => i.isDirectImage),
      ...geminiImages.filter((i) => !i.isDirectImage),
      ...openverseImages.filter((i) => !i.isDirectImage),
    ]) {
      if (seenUrls.has(img.imageUrl)) continue;
      seenUrls.add(img.imageUrl);
      merged.push(img);
      if (merged.length >= 12) break;
    }

    const provider: MediaSearchResponse['provider'] =
      geminiImages.length > 0 && openverseImages.length > 0
        ? 'hybrid'
        : geminiImages.length > 0
          ? 'gemini_search'
          : 'openverse';

    const sources: MediaSearchSourceLink[] = [
      ...(geminiResult?.sources ?? []),
      ...(openverseImages.length > 0
        ? [{ title: `Openverse: ${searchPhrase}`, url: `https://openverse.org/search/image?q=${encodeURIComponent(searchPhrase)}`, domain: 'openverse.org' }]
        : []),
    ].slice(0, 8);

    const response: MediaSearchResponse = {
      ok: true,
      type: 'image',
      query: searchPhrase,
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
