import type express from 'express';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { eq } from 'drizzle-orm';
import { db as sqlDb, isSqlConfigured } from '../src/db/index';
import { productEmbeddings } from '../src/db/schema';
import type { PermissionKey, PlatformUser } from '../src/types/platform';
import type { PlatformDatabase } from './app';
import {
  cosineSimilarity,
  expandArabicQueryTokens,
  normalizeArabicSearchText,
} from '../src/utils/growthAndLoyalty';
import { parseVoiceCommerceCommand } from '../src/utils/voiceActionEngine';

export interface AiIntelligenceRouteDeps {
  app: express.Express;
  db: PlatformDatabase;
  requireActiveActor: (req: express.Request, res: express.Response) => PlatformUser | null;
  enforcePermission: (
    req: express.Request,
    res: express.Response,
    permission: PermissionKey
  ) => PlatformUser | null;
  checkRateLimit: (
    req: express.Request,
    res: express.Response,
    bucket: string,
    limit: number,
    windowMs: number,
    actorId?: string
  ) => boolean;
}

const EMBEDDING_MODEL = 'gemini-embedding-2';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function createDecisionsClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function hashText(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 24);
}

export function registerAiIntelligenceRoutes(deps: AiIntelligenceRouteDeps): void {
  const { app, db, requireActiveActor, enforcePermission, checkRateLimit } = deps;

  // 1. Semantic product search (gemini-embedding-2 + Yemeni dialect lexical fallback)
  app.post('/api/ai/semantic-search', async (req, res) => {
    if (!checkRateLimit(req, res, 'ai-semantic-search', 30, 60_000)) return;
    const rawQuery = String(req.body?.query || '').trim();
    const limit = Math.min(24, Math.max(1, Number(req.body?.limit) || 10));
    if (!rawQuery) {
      res.status(400).json({ error: 'يرجى إدخال عبارة البحث.' });
      return;
    }

    const storeById = new Map(db.stores.map((s) => [s.id, s]));
    const products = db.products.filter((p) => p.inStock !== false).slice(0, 120);
    const expandedTokens = expandArabicQueryTokens(rawQuery);
    const ai = createGeminiClient();
    let mode: 'embedding' | 'dialect_lexical' = 'dialect_lexical';
    let rankedIds: Array<{ id: string; score: number }> = [];

    if (ai && products.length > 0) {
      try {
        const queryEmbedRes = await ai.models.embedContent({
          model: EMBEDDING_MODEL,
          contents: [rawQuery],
        });
        const queryVec = queryEmbedRes.embeddings?.[0]?.values;
        if (Array.isArray(queryVec) && queryVec.length > 0) {
          const cachedMap = new Map<string, { textHash: string; vector: number[] }>();
          if (isSqlConfigured()) {
            try {
              const rows = await sqlDb
                .select()
                .from(productEmbeddings)
                .where(eq(productEmbeddings.modelName, EMBEDDING_MODEL));
              for (const row of rows) {
                cachedMap.set(row.productId, {
                  textHash: row.textHash,
                  vector: row.vector,
                });
              }
            } catch {
              // Ignore cache read failure
            }
          }

          const toEmbed: Array<{ id: string; text: string; textHash: string }> = [];
          const scored: Array<{ id: string; score: number }> = [];
          for (const product of products) {
            const store = storeById.get(product.storeId);
            const text = `${product.title} ${product.category} ${product.description || ''} ${store?.governorate || ''}`.trim();
            const textHash = hashText(text);
            const cached = cachedMap.get(product.id);
            if (cached && cached.textHash === textHash && cached.vector.length === queryVec.length) {
              scored.push({ id: product.id, score: cosineSimilarity(queryVec, cached.vector) });
            } else if (toEmbed.length < 16) {
              toEmbed.push({ id: product.id, text, textHash });
            }
          }

          if (toEmbed.length > 0) {
            const batchRes = await ai.models.embedContent({
              model: EMBEDDING_MODEL,
              contents: toEmbed.map((i) => i.text),
            });
            const embeddings = batchRes.embeddings || [];
            for (let i = 0; i < toEmbed.length; i += 1) {
              const vec = embeddings[i]?.values;
              if (!Array.isArray(vec) || vec.length === 0) continue;
              const entry = toEmbed[i];
              scored.push({ id: entry.id, score: cosineSimilarity(queryVec, vec) });
              if (isSqlConfigured()) {
                sqlDb
                  .insert(productEmbeddings)
                  .values({
                    productId: entry.id,
                    modelName: EMBEDDING_MODEL,
                    textHash: entry.textHash,
                    vector: vec,
                    updatedAt: new Date().toISOString(),
                  })
                  .onConflictDoUpdate({
                    target: productEmbeddings.productId,
                    set: {
                      modelName: EMBEDDING_MODEL,
                      textHash: entry.textHash,
                      vector: vec,
                      updatedAt: new Date().toISOString(),
                    },
                  })
                  .catch(() => {});
              }
            }
          }

          if (scored.length > 0) {
            rankedIds = scored.sort((a, b) => b.score - a.score).slice(0, limit);
            mode = 'embedding';
          }
        }
      } catch {
        mode = 'dialect_lexical';
      }
    }

    if (rankedIds.length === 0) {
      rankedIds = products
        .map((product) => {
          const store = storeById.get(product.storeId);
          const haystack = normalizeArabicSearchText(
            `${product.title} ${product.category} ${product.description || ''} ${store?.name || ''} ${store?.governorate || ''}`
          );
          let score = 0;
          if (haystack.includes(normalizeArabicSearchText(rawQuery))) score += 1;
          for (const token of expandedTokens) {
            if (haystack.includes(token)) score += 0.35;
          }
          return { id: product.id, score };
        })
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    }

    const productById = new Map(products.map((p) => [p.id, p]));
    const results = rankedIds
      .map((item) => {
        const product = productById.get(item.id);
        if (!product) return null;
        const store = storeById.get(product.storeId);
        return {
          id: product.id,
          title: product.title,
          price: product.price,
          category: product.category,
          storeId: product.storeId,
          storeName: store?.name || '',
          governorate: store?.governorate || '',
          image: product.image,
          score: Math.round(item.score * 1000) / 1000,
        };
      })
      .filter(Boolean);

    res.json({
      query: rawQuery,
      mode,
      expandedTerms: expandedTokens.slice(0, 12),
      results,
    });
  });

  // 2. Calibrated risk & dispute scoring via Gemini Decisions API (gemini-decision-2)
  app.post('/api/ai/risk-decision', async (req, res) => {
    const actor = enforcePermission(req, res, 'manage_security');
    if (!actor) return;
    if (!checkRateLimit(req, res, 'ai-risk-decision', 20, 60_000, actor.id)) return;

    const text = String(req.body?.input || '').trim();
    const contextKind = String(req.body?.kind || 'order').trim();
    if (!text) {
      res.status(400).json({ error: 'يرجى تمرير تفاصيل الطلب أو النزاع أو الإعلان للتحليل.' });
      return;
    }

    const decisionsAi = createDecisionsClient();
    if (!decisionsAi) {
      res.status(503).json({
        error: 'خدمة القرارات الذكية غير مفعّلة لعدم ضبط مفتاح Gemini على الخادم.',
      });
      return;
    }

    try {
      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-2',
        input: `[${contextKind}] ${text}`,
        questions: {
          suspicious_activity: {
            type: 'noul',
            instructions:
              'Does this commerce order, dispute, or marketplace listing show signs of fraud, duplicate payment abuse, scam pricing, or policy violation?',
            criteria: {
              true_description: 'Contains suspicious pricing, payment tampering, scam phrasing, or inconsistent claim.',
              false_description: 'Looks like a legitimate normal Yemeni marketplace order, dispute, or listing.',
            },
          },
          recommended_action: {
            type: 'choice',
            instructions: 'Which operational action should the platform take next?',
            criteria: {
              approve: 'Low risk; proceed normally.',
              hold_for_review: 'Moderate ambiguity; pause escrow or listing for manual staff check.',
              escalate: 'High risk; escalate immediately to security/dispute team.',
            },
          },
          risk_score: {
            type: 'score',
            instructions: 'Rate overall transaction/listing risk from very low (0) to critical (3).',
            criteria: [
              'Very low risk, completely routine.',
              'Low to moderate risk, minor details missing.',
              'Elevated risk, verify transfer reference and buyer history.',
              'Critical risk, strong indicators of fraud or abuse.',
            ],
          },
        },
      });

      res.json({
        model: 'gemini-decision-2',
        answers: result.answers,
      });
    } catch (err) {
      res.status(502).json({
        error: 'تعذر إتمام تقييم المخاطر من خدمة القرارات الذكية.',
        details: err instanceof Error ? err.message : undefined,
      });
    }
  });

  // 3. Safe Arabic voice commerce draft preview (never executes mutations directly!)
  app.post('/api/ai/voice-action-preview', (req, res) => {
    const actor = req.headers.authorization || req.headers.cookie
      ? null
      : null;
    void actor;
    const transcript = String(req.body?.transcript || '').trim();
    const roleRaw = String(req.body?.role || 'customer');
    const allowedRoles = ['customer', 'merchant', 'driver', 'craftsman', 'admin', 'staff', 'guest'] as const;
    const role = (allowedRoles.includes(roleRaw as (typeof allowedRoles)[number])
      ? roleRaw
      : 'customer') as (typeof allowedRoles)[number];

    if (!transcript) {
      res.status(400).json({ error: 'يرجى إرسال النص الصوتي أو الأمر.' });
      return;
    }

    const draft = parseVoiceCommerceCommand(transcript, role);
    let matchedProducts: Array<{ id: string; title: string; price: number; storeId: string; image: string }> = [];

    if (
      (draft.kind === 'ADD_TO_CART_DRAFT' || draft.kind === 'SEARCH_PRODUCTS') &&
      draft.payload.query
    ) {
      const tokens = expandArabicQueryTokens(draft.payload.query);
      matchedProducts = db.products
        .filter((p) => p.inStock !== false)
        .map((p) => {
          const hay = normalizeArabicSearchText(`${p.title} ${p.category} ${p.description || ''}`);
          let hits = 0;
          for (const t of tokens) {
            if (hay.includes(t)) hits += 1;
          }
          return { p, hits };
        })
        .filter((entry) => entry.hits > 0)
        .sort((a, b) => b.hits - a.hits)
        .slice(0, 3)
        .map(({ p }) => ({
          id: p.id,
          title: p.title,
          price: p.price,
          storeId: p.storeId,
          image: p.image,
        }));
    }

    res.json({
      draft,
      matchedProducts,
      requiresExplicitConfirmation: draft.requiresConfirmation,
    });
  });

  // Ensure auth helper stays referenced cleanly for future voice-commit mutations
  void requireActiveActor;
}
