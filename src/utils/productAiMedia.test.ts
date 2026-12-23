import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import type { ProductAiMediaGenerator } from '../../server/aiRoutes';
import { hashPassword } from '../../server/security';
import {
  MAX_AI_REFERENCE_IMAGE_BYTES,
  PRODUCT_AI_IMAGE_HQ_MODEL,
  PRODUCT_AI_IMAGE_MODEL,
  PRODUCT_AI_VIDEO_MODEL,
  buildProductAdImagePrompt,
  buildProductAdVideoPrompt,
  extensionFromMimeType,
  extractLocalGeneratedMediaFilename,
  isValidGeneratedMediaFilename,
  mapAiMediaError,
  resolveImageModelForQuality,
  validateProductAiMediaInput,
} from './productAiMedia';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const SAMPLE_PNG_DATA_URL = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;
const SAMPLE_MP4_BYTES = Buffer.from('000000186674797069736f6d0000020069736f6d69736f32', 'hex');

async function startAiMediaTestServer(options?: {
  mediaGenerator?: ProductAiMediaGenerator;
}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-ai-media-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const mediaDir = path.join(tmpDir, 'generated-media');
  const sessionSecret = 'kanz-ai-media-test-secret-32-bytes!!';

  const { app, db } = createPlatformApp({
    dbFilePath,
    mediaDir,
    sessionSecret,
    disableRateLimit: true,
    mediaGenerator: options?.mediaGenerator,
  });

  const merch = db.users.find((u) => u.id === 'usr-merchant-1');
  if (merch) {
    merch.passwordHash = hashPassword('MerchAiPass#2026');
    merch.mustResetPassword = false;
  }
  const cust = db.users.find((u) => u.id === 'usr-customer-1');
  if (cust) {
    cust.passwordHash = hashPassword('CustAiPass#2026');
    cust.mustResetPassword = false;
  }
  const admin = db.users.find((u) => u.role === 'admin');
  if (admin) {
    admin.passwordHash = hashPassword('AdminAiPass#2026');
    admin.mustResetPassword = false;
  }

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    mediaDir,
    merchPhone: merch?.phone || '777300400',
    custPhone: cust?.phone || '777100200',
    adminPhone: admin?.phone || '770338281',
    cleanup: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve();
        });
      }),
  };
}

async function loginAs(baseUrl: string, identifier: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = (await res.json()) as { token?: string; error?: string };
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${data.error}`);
  assert.ok(data.token);
  return data.token;
}

test('validateProductAiMediaInput enforces title, valid MIME, 3MB limit, and safe local URLs', () => {
  const missingTitle = validateProductAiMediaInput({
    title: ' ',
    description: 'وصف',
  });
  assert.equal(missingTitle.valid, false);

  const invalidPrice = validateProductAiMediaInput({
    title: 'عسل سدر دوعني',
    price: -50,
  });
  assert.equal(invalidPrice.valid, false);

  const svgRejected = validateProductAiMediaInput({
    title: 'عسل سدر دوعني',
    referenceImageDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
  });
  assert.equal(svgRejected.valid, false);

  const oversizedBase64 = Buffer.alloc(MAX_AI_REFERENCE_IMAGE_BYTES + 64, 1).toString('base64');
  const oversizedRejected = validateProductAiMediaInput({
    title: 'عسل سدر دوعني',
    referenceImageDataUrl: `data:image/jpeg;base64,${oversizedBase64}`,
  });
  assert.equal(oversizedRejected.valid, false);

  const corruptedBase64 = validateProductAiMediaInput({
    title: 'عسل سدر دوعني',
    referenceImageDataUrl: 'data:image/png;base64,not_valid_base64!!!',
  });
  assert.equal(corruptedBase64.valid, false);

  const valid = validateProductAiMediaInput({
    title: '<b>عسل سدر دوعني ملكي</b>',
    description: 'عسل طبيعي فاخر من وادي دوعن <script>alert(1)</script>',
    category: 'تمور وعسل',
    price: 18500,
    referenceImageDataUrl: SAMPLE_PNG_DATA_URL,
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.data.title, 'عسل سدر دوعني ملكي');
    assert.equal(valid.data.description.includes('<script>'), false);
    assert.equal(valid.data.price, 18500);
    assert.equal(valid.data.referenceImage?.mimeType, 'image/png');
  }

  const localRef = validateProductAiMediaInput({
    title: 'بن يافعي محمص',
    referenceImageUrl: '/api/media/generated/img-1234567890.png',
  });
  assert.equal(localRef.valid, true);
  if (localRef.valid) {
    assert.equal(localRef.data.localGeneratedFilename, 'img-1234567890.png');
  }

  const traversalRef = validateProductAiMediaInput({
    title: 'بن يافعي محمص',
    referenceImageUrl: '/api/media/generated/../../etc/passwd',
  });
  assert.equal(traversalRef.valid, true);
  if (traversalRef.valid) {
    assert.equal(traversalRef.data.localGeneratedFilename, undefined);
  }

  // Advertiser blog post & ad copy validation + 15s / 1080p + HQ model
  assert.equal(PRODUCT_AI_IMAGE_HQ_MODEL, 'gemini-nano-banana-3');
  assert.equal(resolveImageModelForQuality('hd_2k'), 'gemini-nano-banana-3');
  assert.equal(resolveImageModelForQuality('standard'), PRODUCT_AI_IMAGE_MODEL);

  const missingBlogBody = validateProductAiMediaInput({
    subjectType: 'blog_post',
    title: 'مقال القهوة اليمنية',
    description: 'قصير',
  });
  assert.equal(missingBlogBody.valid, false);

  const validBlog = validateProductAiMediaInput({
    subjectType: 'blog_post',
    title: 'رحلة البن اليمني من المدرجات الجبلية إلى فنجان الصباح',
    description:
      'في مرتفعات حراز ويافع تنمو حبوب البن المختصة بعناية تقليدية متوارثة، وتُجفف على أسطح الحجر تحت شمس الصباح الدافئة لتمنحك نكهة غنية بالهيل والياسمين.',
    videoDuration: '15s',
    videoResolution: '1080p',
    videoAspectRatio: '9:16',
  });
  assert.equal(validBlog.valid, true);
  if (validBlog.valid) {
    assert.equal(validBlog.data.subjectType, 'blog_post');
    assert.equal(validBlog.data.videoDuration, '15s');
    assert.equal(validBlog.data.videoResolution, '1080p');
  }
});

test('AI image & video prompt builders preserve product identity, blog/ad context, and forbid embedded text/logos', () => {
  const imgPrompt = buildProductAdImagePrompt(
    {
      title: 'خنجر عقيق يماني',
      description: 'فضة خالصة وعقيق كبدي مصقول',
      category: 'تحف ومشغولات',
      price: 45000,
      refinePrompt: 'خلفية حجرية دافئة',
    },
    true
  );
  assert.match(imgPrompt, /خنجر عقيق يماني/);
  assert.match(imgPrompt, /exact hero subject/i);
  assert.match(imgPrompt, /Do NOT render any text/i);

  const vidPrompt = buildProductAdVideoPrompt(
    {
      title: 'بن خولاني درجة أولى',
      description: 'حبوب محمصة متوسطة التحميص',
      category: 'بن ومشروبات',
      refinePrompt: '',
    },
    false
  );
  assert.match(vidPrompt, /9:16/);
  assert.match(vidPrompt, /بن خولاني درجة أولى/);
  assert.match(vidPrompt, /without substituting another product/i);
  assert.match(vidPrompt, /Do NOT add any invented text/i);

  const blogVideoPrompt = buildProductAdVideoPrompt(
    {
      subjectType: 'blog_post',
      title: 'أسرار العسل الدوعني الملكي',
      description: 'يتغذى النحل في وادي دوعن على أزهار السدر الجبلية النقية لإنتاج عسل ذهبي فاخر.',
      category: 'تدوينات المتجر',
      refinePrompt: 'لقطات ذهبية بطيئة',
      videoDuration: '15s',
      videoAspectRatio: '16:9',
    },
    false
  );
  assert.match(blogVideoPrompt, /16:9 \(15s\)/);
  assert.match(blogVideoPrompt, /Blog post narrative/i);
  assert.match(blogVideoPrompt, /15s multi-beat story/i);
  assert.match(blogVideoPrompt, /Do NOT add any invented text/i);

  const adTextImagePrompt = buildProductAdImagePrompt(
    {
      subjectType: 'ad_text',
      title: 'حملة تخفيضات الموسم الذهبي',
      description: 'استمتع بتجهيزات المطبخ العصرية بتصميم مريح وخامات تدوم لسنوات.',
      category: 'أدوات منزلية',
      refinePrompt: '',
      aspectRatio: '16:9',
    },
    false
  );
  assert.match(adTextImagePrompt, /Marketing ad copy/i);
  assert.match(adTextImagePrompt, /16:9 commercial advertising campaign visual/i);
});

test('mapAiMediaError and generated filename validators handle quota, timeout, auth, and traversal', () => {
  assert.equal(mapAiMediaError(new Error('MISSING_API_KEY')).status, 503);
  assert.equal(mapAiMediaError(new Error('429 RESOURCE_EXHAUSTED')).status, 429);
  const freeTierMapped = mapAiMediaError(
    new Error('429 Rate limit exceeded for model gemini-omni-1.2-flash (limit: 0 requests per day on Free Tier)')
  );
  assert.equal(freeTierMapped.status, 429);
  assert.equal(freeTierMapped.code, 'QUOTA_EXCEEDED');
  assert.match(freeTierMapped.message, /Paid API Key|مدفوع/);
  assert.equal(mapAiMediaError(new Error('404 NOT_FOUND model')).status, 422);
  assert.equal(mapAiMediaError(new Error('AbortError timeout exceeded')).status, 504);
  assert.equal(mapAiMediaError(new Error('403 billing required')).status, 502);

  assert.equal(isValidGeneratedMediaFilename('img-1700000000-abcdef12.png'), true);
  assert.equal(isValidGeneratedMediaFilename('img-1700000000-abcdef12.svg'), true);
  assert.equal(extensionFromMimeType('image/svg+xml'), 'svg');
  assert.equal(isValidGeneratedMediaFilename('../secret.png'), false);
  assert.equal(
    extractLocalGeneratedMediaFilename('/api/media/generated/vid-1700000000-abcdef12.mp4?v=1'),
    'vid-1700000000-abcdef12.mp4'
  );
});

test('AI media API enforces auth, role RBAC, validation, missing key error (no fallback media)', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const srv = await startAiMediaTestServer();
  try {
    // 1. Unauthenticated -> 401
    const unauthImg = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'بن يمني' }),
    });
    assert.equal(unauthImg.status, 401);

    const custToken = await loginAs(srv.baseUrl, srv.custPhone, 'CustAiPass#2026');
    const merchToken = await loginAs(srv.baseUrl, srv.merchPhone, 'MerchAiPass#2026');

    // 2. Customer -> 403
    const custImg = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({ title: 'بن يمني' }),
    });
    assert.equal(custImg.status, 403);

    // 3. Invalid empty title -> 400
    const badInput = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({ title: '' }),
    });
    assert.equal(badInput.status, 400);

    // 4. Without GEMINI_API_KEY, default Sovereign Local generates a local poster (200)
    const sovImgRes = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        title: 'قهوة قشر يماني',
        description: 'محمصة تقليدية بالهيل والزنجبيل',
      }),
    });
    assert.equal(sovImgRes.status, 200);
    const sovImgJson = (await sovImgRes.json()) as {
      success?: boolean;
      engineUsed?: string;
      imageUrl?: string;
      mimeType?: string;
    };
    assert.equal(sovImgJson.success, true);
    assert.equal(sovImgJson.engineUsed, 'sovereign_local');
    assert.match(sovImgJson.imageUrl || '', /^\/api\/media\/generated\/img-.*\.(png|svg)$/);
    const isSvgPoster = sovImgJson.imageUrl?.endsWith('.svg') || false;
    assert.equal(sovImgJson.mimeType, isSvgPoster ? 'image/svg+xml' : 'image/png');
    const posterRes = await fetch(`${srv.baseUrl}${sovImgJson.imageUrl}`);
    assert.equal(posterRes.status, 200);
    assert.equal(
      posterRes.headers.get('content-type'),
      isSvgPoster ? 'image/svg+xml' : 'image/png'
    );
    if (isSvgPoster) {
      const svgPoster = await posterRes.text();
      assert.match(svgPoster, /<svg\b/);
      assert.match(svgPoster, /قهوة قشر يماني/);
      assert.doesNotMatch(svgPoster, /<script\b/i);
    }

    // 4b. When media_studio is routed to cloud_gemini without GEMINI_API_KEY -> 503 MISSING_API_KEY
    const admin = srv.adminPhone;
    const adminToken = await loginAs(srv.baseUrl, admin, 'AdminAiPass#2026');
    const routeCloudRes = await fetch(`${srv.baseUrl}/api/ai/private-model`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        interfaceRouting: { media_studio: 'cloud_gemini' },
      }),
    });
    assert.equal(routeCloudRes.status, 200);

    const noKeyRes = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        title: 'قهوة قشر يماني',
        description: 'محمصة تقليدية بالهيل والزنجبيل',
      }),
    });
    assert.equal(noKeyRes.status, 503);
    const noKeyJson = (await noKeyRes.json()) as {
      error?: string;
      code?: string;
      imageUrl?: string;
    };
    assert.equal(noKeyJson.code, 'MISSING_API_KEY');
    assert.equal(noKeyJson.imageUrl, undefined);
    assert.ok(noKeyJson.error && noKeyJson.error.includes('GEMINI_API_KEY'));

    // 5. Direct Database Links discovery endpoint works
    const linksRes = await fetch(`${srv.baseUrl}/api/database/links`);
    assert.equal(linksRes.status, 200);
    const linksJson = (await linksRes.json()) as {
      endpoints: { publicCatalog: string; authenticatedState: string };
      firestore: { restBaseUrl: string };
    };
    assert.match(linksJson.endpoints.publicCatalog, /\/api\/public\/catalog$/);
    assert.match(linksJson.endpoints.authenticatedState, /\/api\/state$/);
    assert.match(linksJson.firestore.restBaseUrl, /firestore\.googleapis\.com/);
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    await srv.cleanup();
  }
});

test('AI media API generates image, runs async video job polling, serves Range MP4, and propagates quota errors', async () => {
  let seenRefBytes = 0;
  let pollCalls = 0;
  let shouldThrowQuota = false;

  const stubGenerator: ProductAiMediaGenerator = {
    async generateProductImage(params) {
      if (shouldThrowQuota) {
        throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
      }
      seenRefBytes = params.referenceImage?.byteLength || 0;
      return {
        bytes: Buffer.from(SAMPLE_PNG_BASE64, 'base64'),
        mimeType: 'image/png',
        model: PRODUCT_AI_IMAGE_MODEL,
      };
    },
    async startProductVideoJob() {
      return {
        status: 'processing',
        interactionId: 'inter-test-001',
        model: PRODUCT_AI_VIDEO_MODEL,
      };
    },
    async pollProductVideoJob() {
      pollCalls += 1;
      if (pollCalls === 1) {
        return { status: 'processing', upstreamStatus: 'in_progress' };
      }
      return {
        status: 'completed',
        bytes: SAMPLE_MP4_BYTES,
        mimeType: 'video/mp4',
        model: PRODUCT_AI_VIDEO_MODEL,
      };
    },
  };

  const srv = await startAiMediaTestServer({ mediaGenerator: stubGenerator });
  try {
    const merchToken = await loginAs(srv.baseUrl, srv.merchPhone, 'MerchAiPass#2026');
    const custToken = await loginAs(srv.baseUrl, srv.custPhone, 'CustAiPass#2026');

    // 1. Image generation with reference image
    const imgRes = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        title: 'عسل سدر عصيمي',
        description: 'عبوة زجاجية 1 كجم',
        category: 'تمور وعسل',
        price: 25000,
        referenceImageDataUrl: SAMPLE_PNG_DATA_URL,
      }),
    });
    assert.equal(imgRes.status, 200);
    const imgData = (await imgRes.json()) as {
      success: boolean;
      imageUrl: string;
      usedReferenceImage: boolean;
    };
    assert.equal(imgData.success, true);
    assert.equal(imgData.usedReferenceImage, true);
    assert.ok(seenRefBytes > 0);
    assert.match(imgData.imageUrl, /^\/api\/media\/generated\/img-.*\.png$/);

    // Fetch stored image bytes
    const fetchedImg = await fetch(`${srv.baseUrl}${imgData.imageUrl}`);
    assert.equal(fetchedImg.status, 200);
    assert.equal(fetchedImg.headers.get('content-type'), 'image/png');
    const fetchedBuf = Buffer.from(await fetchedImg.arrayBuffer());
    assert.equal(fetchedBuf.equals(Buffer.from(SAMPLE_PNG_BASE64, 'base64')), true);

    // Traversal protection
    const traversalRes = await fetch(
      `${srv.baseUrl}/api/media/generated/..%2Fplatform-db.json`
    );
    assert.ok(traversalRes.status === 400 || traversalRes.status === 404);

    // 2. Async Video Job creation (202) & polling
    const vidStartRes = await fetch(`${srv.baseUrl}/api/ai/generate-product-video`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        title: 'عسل سدر عصيمي',
        description: 'عبوة زجاجية فاخرة',
        referenceImageUrl: imgData.imageUrl,
      }),
    });
    assert.equal(vidStartRes.status, 202);
    const vidStart = (await vidStartRes.json()) as {
      jobId: string;
      status: string;
      usedReferenceImage: boolean;
    };
    assert.equal(vidStart.status, 'processing');
    assert.equal(vidStart.usedReferenceImage, true);
    assert.ok(vidStart.jobId);

    // Other user cannot poll merchant's job
    const forbiddenPoll = await fetch(
      `${srv.baseUrl}/api/ai/video-jobs/${encodeURIComponent(vidStart.jobId)}`,
      {
        headers: { Authorization: `Bearer ${custToken}` },
      }
    );
    assert.equal(forbiddenPoll.status, 403);

    // Poll 1 -> processing
    const poll1 = await fetch(
      `${srv.baseUrl}/api/ai/video-jobs/${encodeURIComponent(vidStart.jobId)}`,
      {
        headers: { Authorization: `Bearer ${merchToken}` },
      }
    );
    assert.equal(poll1.status, 200);
    const poll1Data = (await poll1.json()) as { status: string };
    assert.equal(poll1Data.status, 'processing');

    // Poll 2 -> completed with real MP4 URL
    const poll2 = await fetch(
      `${srv.baseUrl}/api/ai/video-jobs/${encodeURIComponent(vidStart.jobId)}`,
      {
        headers: { Authorization: `Bearer ${merchToken}` },
      }
    );
    assert.equal(poll2.status, 200);
    const poll2Data = (await poll2.json()) as {
      status: string;
      videoUrl: string;
      mimeType: string;
    };
    assert.equal(poll2Data.status, 'completed');
    assert.equal(poll2Data.mimeType, 'video/mp4');
    assert.match(poll2Data.videoUrl, /^\/api\/media\/generated\/vid-.*\.mp4$/);

    // HTTP Range request for <video> playback
    const rangeRes = await fetch(`${srv.baseUrl}${poll2Data.videoUrl}`, {
      headers: { Range: 'bytes=0-7' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get('content-type'), 'video/mp4');
    assert.equal(
      rangeRes.headers.get('content-range'),
      `bytes 0-7/${SAMPLE_MP4_BYTES.length}`
    );
    const sliceBuf = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(sliceBuf.equals(SAMPLE_MP4_BYTES.subarray(0, 8)), true);

    // 3. Quota error -> 429 and zero fallback imageUrl
    shouldThrowQuota = true;
    const quotaRes = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({ title: 'عسل سدر' }),
    });
    assert.equal(quotaRes.status, 429);
    const quotaData = (await quotaRes.json()) as {
      code?: string;
      imageUrl?: string;
    };
    assert.equal(quotaData.code, 'QUOTA_EXCEEDED');
    assert.equal(quotaData.imageUrl, undefined);
  } finally {
    await srv.cleanup();
  }
});

test('Creative Studio supports new customization fields, explicit enginePreference, real local PNG/MP4, persistent gallery CRUD & ownership', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const parsed = validateProductAiMediaInput({
    title: 'عسل سدر ملكي',
    description: 'محصود من وادي دوعن الفاخر',
    price: 25000,
    badgeText: '<b>عرض خاص</b>',
    ctaText: 'اطلب الآن عبر كنز اليمن',
    showPrice: false,
    enginePreference: 'sovereign_local',
    motionStyle: 'pan_horizontal',
    includeAudio: true,
    aspectRatio: '3:4',
    videoDuration: '5s',
  });
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.data.badgeText, 'عرض خاص');
    assert.equal(parsed.data.ctaText, 'اطلب الآن عبر كنز اليمن');
    assert.equal(parsed.data.showPrice, false);
    assert.equal(parsed.data.enginePreference, 'sovereign_local');
    assert.equal(parsed.data.motionStyle, 'pan_horizontal');
    assert.equal(parsed.data.includeAudio, true);
    assert.equal(parsed.data.aspectRatio, '3:4');
  }

  const srv = await startAiMediaTestServer();
  try {
    const merchToken = await loginAs(srv.baseUrl, srv.merchPhone, 'MerchAiPass#2026');
    const custToken = await loginAs(srv.baseUrl, srv.custPhone, 'CustAiPass#2026');
    const adminToken = await loginAs(srv.baseUrl, srv.adminPhone, 'AdminAiPass#2026');

    // Explicit cloud_gemini without API key must return 503 honestly (no fake fallback)
    const cloudFail = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${merchToken}` },
      body: JSON.stringify({
        title: 'قهوة مختصة',
        enginePreference: 'cloud_gemini',
      }),
    });
    assert.equal(cloudFail.status, 503);
    const cloudFailJson = (await cloudFail.json()) as { code?: string; imageUrl?: string };
    assert.equal(cloudFailJson.code, 'MISSING_API_KEY');
    assert.equal(cloudFailJson.imageUrl, undefined);

    // Explicit sovereign_local generates real PNG poster and persists in gallery
    const localImgRes = await fetch(`${srv.baseUrl}/api/ai/generate-product-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${merchToken}` },
      body: JSON.stringify({
        title: 'عسل سدر ملكي',
        description: 'إنتاج طبيعي أصيل من وادي دوعن',
        category: 'عسل وتمور',
        price: 25000,
        badgeText: 'عرض خاص',
        ctaText: 'اطلب الآن عبر كنز اليمن',
        showPrice: true,
        stylePreset: 'luxury_gold',
        aspectRatio: '1:1',
        enginePreference: 'sovereign_local',
      }),
    });
    assert.equal(localImgRes.status, 200);
    const localImg = (await localImgRes.json()) as {
      assetId?: string;
      imageUrl?: string;
      engineUsed?: string;
      mimeType?: string;
    };
    assert.ok(localImg.assetId);
    assert.equal(localImg.engineUsed, 'sovereign_local');
    assert.match(localImg.imageUrl || '', /^\/api\/media\/generated\/img-.*\.(png|svg)$/);

    // Verify PNG magic bytes when convert is available
    if (localImg.mimeType === 'image/png') {
      const imgFetch = await fetch(`${srv.baseUrl}${localImg.imageUrl}`);
      const imgBytes = Buffer.from(await imgFetch.arrayBuffer());
      assert.equal(imgBytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    }

    // Explicit sovereign_local video generates real MP4
    const localVidRes = await fetch(`${srv.baseUrl}/api/ai/generate-product-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${merchToken}` },
      body: JSON.stringify({
        title: 'عسل سدر ملكي',
        description: 'إنتاج طبيعي أصيل',
        category: 'عسل وتمور',
        price: 25000,
        badgeText: 'جديد',
        ctaText: 'توصيل سريع',
        stylePreset: 'studio_clean',
        videoAspectRatio: '9:16',
        videoDuration: '5s',
        videoResolution: '720p',
        motionStyle: 'zoom_out',
        includeAudio: true,
        enginePreference: 'sovereign_local',
      }),
    });
    assert.equal(localVidRes.status, 200);
    const localVid = (await localVidRes.json()) as {
      assetId?: string;
      status?: string;
      videoUrl?: string;
      engineUsed?: string;
    };
    assert.equal(localVid.status, 'completed');
    assert.equal(localVid.engineUsed, 'sovereign_local');
    assert.match(localVid.videoUrl || '', /^\/api\/media\/generated\/vid-.*\.mp4$/);
    const vidFetch = await fetch(`${srv.baseUrl}${localVid.videoUrl}`);
    assert.equal(vidFetch.status, 200);
    const vidBytes = Buffer.from(await vidFetch.arrayBuffer());
    assert.equal(vidBytes.subarray(4, 8).toString('ascii'), 'ftyp');

    // Gallery lists persisted assets for merchant
    const galleryRes = await fetch(`${srv.baseUrl}/api/ai/creative-studio/assets`, {
      headers: { Authorization: `Bearer ${merchToken}` },
    });
    assert.equal(galleryRes.status, 200);
    const gallery = (await galleryRes.json()) as { assets: Array<{ id: string; kind: string }> };
    assert.equal(gallery.assets.length, 2);
    assert.ok(gallery.assets.some((a) => a.id === localImg.assetId && a.kind === 'image'));
    assert.ok(gallery.assets.some((a) => a.id === localVid.assetId && a.kind === 'video'));

    // Customer cannot access gallery -> 403
    const custGallery = await fetch(`${srv.baseUrl}/api/ai/creative-studio/assets`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.equal(custGallery.status, 403);

    // Merchant deletes own image asset; admin deletes video asset
    const delImg = await fetch(
      `${srv.baseUrl}/api/ai/creative-studio/assets/${encodeURIComponent(localImg.assetId!)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${merchToken}` } }
    );
    assert.equal(delImg.status, 200);

    const deletedImgCheck = await fetch(`${srv.baseUrl}${localImg.imageUrl}`);
    assert.equal(deletedImgCheck.status, 404);

    const delVidByAdmin = await fetch(
      `${srv.baseUrl}/api/ai/creative-studio/assets/${encodeURIComponent(localVid.assetId!)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert.equal(delVidByAdmin.status, 200);

    const galleryAfter = await fetch(`${srv.baseUrl}/api/ai/creative-studio/assets`, {
      headers: { Authorization: `Bearer ${merchToken}` },
    });
    const afterJson = (await galleryAfter.json()) as { assets: Array<{ id: string }> };
    assert.equal(afterJson.assets.length, 0);
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    await srv.cleanup();
  }
});
