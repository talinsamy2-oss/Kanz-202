import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';
import {
  buildWhatsAppGroupExportText,
  buildWhatsAppGroupShareUrl,
  matchWhatsAppMediaFiles,
  parseWhatsAppCatalogPost,
  parseWhatsAppGroupMessages,
  sanitizeWhatsAppGroupUrl,
} from './whatsappCatalogImport';
import { extractWhatsAppZipArchive } from './zipExtract';
import type { BusinessOffer, ProductItem } from '../types/platform';

test('parseWhatsAppCatalogPost extracts Arabic product titles and discounted prices', () => {
  const draft = parseWhatsAppCatalogPost(
    'عرض اليوم 🔥\nعسل سدر دوعني 500 جرام\nقبل: ٢٠٬٠٠٠ ريال، الآن: ١٧٬٥٠٠ ريال\nالتوصيل متاح'
  );

  assert.equal(draft.title, 'عسل سدر دوعني 500 جرام');
  assert.equal(draft.price, 20000);
  assert.equal(draft.offerPrice, 17500);
  assert.match(draft.description, /التوصيل متاح/);
});

test('parseWhatsAppCatalogPost accepts an ordinary single-price product post', () => {
  const draft = parseWhatsAppCatalogPost('هاتف جديد بحالة ممتازة\nالسعر 85,000 ر.ي');

  assert.equal(draft.title, 'هاتف جديد بحالة ممتازة');
  assert.equal(draft.price, 85000);
  assert.equal(draft.offerPrice, undefined);
});

test('parseWhatsAppCatalogPost ignores specs, percentages, and Yemeni phone numbers when extracting prices', () => {
  const powerbank = parseWhatsAppCatalogPost(
    'عرض خاص 🔥\nشاحن متنقل أنكر 20000 ملي أمبير\nضمان 100%\nللتواصل واتساب: 777123456\nالسعر: 9,000 ريال'
  );
  assert.equal(powerbank.title, 'شاحن متنقل أنكر 20000 ملي أمبير');
  assert.equal(powerbank.price, 9000);
  assert.equal(powerbank.offerPrice, undefined);

  const honey = parseWhatsAppCatalogPost(
    'عرض اليوم\nعسل سدر دوعني 500 جرام\nإنتاج موسمي مضمون 100%\nالسعر 22,000 ريال للعبوة'
  );
  assert.equal(honey.title, 'عسل سدر دوعني 500 جرام');
  assert.equal(honey.price, 22000);
  assert.equal(honey.offerPrice, undefined);
});

test('parseWhatsAppCatalogPost handles before/after discount wording, strikethrough prices, and markdown titles', () => {
  const beforeAfter = parseWhatsAppCatalogPost(
    '🔥 عرض نهاية الأسبوع 🔥\n*ساعة ذكية أصلية*\nالسعر قبل الخصم: 20,000 ريال\nالسعر بعد الخصم: 17,500 ريال'
  );
  assert.equal(beforeAfter.title, 'ساعة ذكية أصلية');
  assert.equal(beforeAfter.price, 20000);
  assert.equal(beforeAfter.offerPrice, 17500);

  const strike = parseWhatsAppCatalogPost(
    '*بن خولاني محمص*\n~14,000~ *11,500 ريال* للكيلو'
  );
  assert.equal(strike.title, 'بن خولاني محمص');
  assert.equal(strike.price, 14000);
  assert.equal(strike.offerPrice, 11500);
});

test('parseWhatsAppCatalogPost supports shorthand thousands and single-line ads', () => {
  const shorthand = parseWhatsAppCatalogPost(
    'عرض خاص: عسل سدر ملكي\nقبل 20 الف الآن 15.5 ألف'
  );
  assert.equal(shorthand.title, 'عسل سدر ملكي');
  assert.equal(shorthand.price, 20000);
  assert.equal(shorthand.offerPrice, 15500);

  const singleLine = parseWhatsAppCatalogPost(
    'بن خولاني محمص درجة أولى السعر 12,000 ريال للكيلو'
  );
  assert.equal(singleLine.title, 'بن خولاني محمص درجة أولى');
  assert.equal(singleLine.price, 12000);
  assert.equal(singleLine.offerPrice, undefined);
});

test('parseWhatsAppGroupMessages splits blank-line-separated products and parses Arabic-digit timestamps', () => {
  const blankSeparated = parseWhatsAppGroupMessages(
    [
      'عسل سدر دوعني',
      'السعر 20,000 ريال للدبة',
      '',
      'بن خولاني محمص',
      'السعر 12,000 ريال للكيلو',
    ].join('\n')
  );
  assert.equal(blankSeparated.length, 2);
  assert.equal(blankSeparated[0].title, 'عسل سدر دوعني');
  assert.equal(blankSeparated[0].price, 20000);
  assert.equal(blankSeparated[0].unitLabel, 'دبة');
  assert.equal(blankSeparated[1].title, 'بن خولاني محمص');
  assert.equal(blankSeparated[1].price, 12000);
  assert.equal(blankSeparated[1].unitLabel, 'كيلو');

  const arabicTs = parseWhatsAppGroupMessages(
    '[٠٨/١٢/٢٠٢٦، ١٠:١٥ م] ~ التاجر سالم: زيت سمسم صافي\nالسعر 4500 ريال للتر'
  );
  assert.equal(arabicTs.length, 1);
  assert.equal(arabicTs[0].title, 'زيت سمسم صافي');
  assert.equal(arabicTs[0].price, 4500);
  assert.equal(arabicTs[0].unitLabel, 'لتر');
});

test('parseWhatsAppGroupMessages parses multi-message WhatsApp export with Arabic attachments and video/image merging', () => {
  const transcript = [
    '[08/12/2026, 22:10:00] ~ متجر السعيد: ‎الرسائل والمكالمات محمية بتشفير تام',
    '[08/12/2026, 22:11:00] ~ التاجر أحمد: <المرفق: IMG-20261208-WA0001.jpg>',
    '[08/12/2026, 22:11:15] ~ التاجر أحمد: عرض خاص 🔥',
    'بن خولاني محمص درجة أولى',
    'قبل: 12,000 ريال',
    'الآن: 9,500 ريال للكيلو',
    'باركود: 6281001122334',
    '[08/12/2026, 22:11:30] ~ التاجر أحمد: <المرفق: VID-20261208-WA0002.mp4>',
    '08/12/2026, 10:15 م - التاجر أحمد: زيت سمسم عصرة أولى لتر صافي\nالسعر 4500 ريال لتر\nVID-20261208-WA0003.mp4 (تم إرفاق الملف)',
  ].join('\n');

  const items = parseWhatsAppGroupMessages(transcript);
  assert.equal(items.length, 2);

  assert.equal(items[0].title, 'بن خولاني محمص درجة أولى');
  assert.equal(items[0].price, 12000);
  assert.equal(items[0].offerPrice, 9500);
  assert.equal(items[0].itemMode, 'product_and_offer');
  assert.equal(items[0].barcode, '6281001122334');
  assert.equal(items[0].unitLabel, 'كيلو');
  assert.deepEqual(items[0].attachedFilenames, [
    'IMG-20261208-WA0001.jpg',
    'VID-20261208-WA0002.mp4',
  ]);

  assert.equal(items[1].title, 'زيت سمسم عصرة أولى لتر صافي');
  assert.equal(items[1].price, 4500);
  assert.equal(items[1].itemMode, 'product');
  assert.deepEqual(items[1].attachedFilenames, ['VID-20261208-WA0003.mp4']);
});

test('parseWhatsAppGroupMessages supports manual --- dividers and external HTTPS image/video links', () => {
  const input = [
    'شاحن سريع 65 واط\nالسعر: 6,500 ر.ي\nhttps://cdn.example.com/charger.jpg\nhttps://youtu.be/dQw4w9WgXcQ',
    '---',
    'تخفيض نهاية الأسبوع\nطقم قهوة نحاسي\nكان 25000 الآن 19000 ريال\nhttps://cdn.example.com/coffee-set.mp4',
  ].join('\n');

  const items = parseWhatsAppGroupMessages(input);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0].imageUrls, ['https://cdn.example.com/charger.jpg']);
  assert.deepEqual(items[0].videoUrls, ['https://youtu.be/dQw4w9WgXcQ']);
  assert.equal(items[1].itemMode, 'product_and_offer');
  assert.equal(items[1].price, 25000);
  assert.equal(items[1].offerPrice, 19000);
  assert.deepEqual(items[1].videoUrls, ['https://cdn.example.com/coffee-set.mp4']);

  const timestampedWithDivider = parseWhatsAppGroupMessages(
    '[08/12/2026, 21:30] ~ متجرنا التجاري: عرض نهاية الأسبوع 🔥\nبن خولاني محمص درجة أولى\nقبل: 14,000 ريال\nالآن: 11,500 ريال للكيلو\n---\nعسل سدر دوعني ملكي\nالسعر 22,000 ريال'
  );
  assert.equal(timestampedWithDivider.length, 2);
  assert.equal(timestampedWithDivider[0].title, 'بن خولاني محمص درجة أولى');
  assert.equal(timestampedWithDivider[0].offerPrice, 11500);
  assert.equal(timestampedWithDivider[1].title, 'عسل سدر دوعني ملكي');
  assert.equal(timestampedWithDivider[1].price, 22000);
});

test('matchWhatsAppMediaFiles accurately pairs images and videos by attachment filename', () => {
  const items = parseWhatsAppGroupMessages(
    'منتج أول\nالسعر 5000\n<attached: photo1.jpg>\n<attached: clip1.mp4>\n---\nمنتج ثاني\nالسعر 8000\n<attached: photo2.webp>'
  );

  const files = [
    { name: 'clip1.mp4', type: 'video/mp4' },
    { name: 'photo2.webp', type: 'image/webp' },
    { name: 'photo1.jpg', type: 'image/jpeg' },
    { name: 'extra-photo.png', type: 'image/png' },
  ];

  const res = matchWhatsAppMediaFiles(items, files);
  assert.equal(res.matchedByIndex[0]?.imageFile?.name, 'photo1.jpg');
  assert.equal(res.matchedByIndex[0]?.videoFile?.name, 'clip1.mp4');
  assert.equal(res.matchedByIndex[1]?.imageFile?.name, 'photo2.webp');
  assert.equal(res.unmatchedFiles.length, 1);
  assert.equal(res.unmatchedFiles[0].name, 'extra-photo.png');
  const sampleWithHeadline = parseWhatsAppGroupMessages(
    `[08/12/2026, 21:30] ~ متجرنا التجاري: عرض نهاية الأسبوع 🔥\nبن خولاني محمص درجة أولى\nقبل: 14,000 ريال\nالآن: 11,500 ريال للكيلو\n---\nإعلان خاص ✨\nعسل سدر دوعني ملكي صافي\nالسعر 22,000 ريال للعبوة`
  );
  assert.equal(sampleWithHeadline.length, 2);
  assert.equal(sampleWithHeadline[0].title, 'بن خولاني محمص درجة أولى');
  assert.equal(sampleWithHeadline[1].title, 'عسل سدر دوعني ملكي صافي');
  assert.equal(sampleWithHeadline[1].adHeadline, 'إعلان خاص ✨');
});

test('buildWhatsAppGroupExportText formats store products, offers, and clean media links without base64 blobs', () => {
  const productA: ProductItem = {
    id: 'p-1',
    storeId: 'st-1',
    title: 'بن يافعي فاخر',
    description: 'محمص طازج يومياً',
    price: 15000,
    unitLabel: 'كيلو',
    category: 'بن',
    image: '/api/media/generated/img-abc12345.jpg',
    videoUrl: 'https://cdn.example.com/coffee.mp4',
    inStock: true,
  };
  const productB: ProductItem = {
    id: 'p-2',
    storeId: 'st-1',
    title: 'قشر يمني',
    description: 'قشر مطحون بالتوابل',
    price: 4000,
    unitLabel: 'عبوة',
    category: 'بن',
    image: 'data:image/jpeg;base64,AAAA',
    inStock: true,
  };
  const offerA: BusinessOffer = {
    id: 'off-1',
    storeId: 'st-1',
    productId: 'p-1',
    productTitle: 'بن يافعي فاخر',
    title: 'عرض الجمعة للبن اليافعي',
    offerPrice: 12000,
    originalPrice: 15000,
    maxQuantity: 20,
    soldQuantity: 5,
    startsAt: '2026-12-01T00:00:00.000Z',
    endsAt: '2026-12-20T00:00:00.000Z',
    status: 'active',
    publishedToStorefront: true,
    createdByUserId: 'u-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const text = buildWhatsAppGroupExportText({
    store: { id: 'st-1', name: 'محمصة صنعاء', governorate: 'أمانة العاصمة', district: 'التحرير' },
    entries: [
      { kind: 'offer', product: productA, offer: offerA },
      { kind: 'product', product: productB },
    ],
    originUrl: 'https://kanz.ye',
    groupName: 'عملاء محمصة صنعاء VIP',
  });

  assert.match(text, /عرض الجمعة للبن اليافعي/);
  assert.match(text, /خصم 20%/);
  assert.match(text, /https:\/\/kanz\.ye\/api\/media\/generated\/img-abc12345\.jpg/);
  assert.match(text, /https:\/\/cdn\.example\.com\/coffee\.mp4/);
  assert.doesNotMatch(text, /data:image/);
  assert.ok(buildWhatsAppGroupShareUrl(text).startsWith('https://wa.me/?text='));
});

test('sanitizeWhatsAppGroupUrl accepts official WhatsApp URLs and rejects unsafe schemes', () => {
  assert.equal(
    sanitizeWhatsAppGroupUrl('https://chat.whatsapp.com/AbCdEf123456'),
    'https://chat.whatsapp.com/AbCdEf123456'
  );
  assert.equal(sanitizeWhatsAppGroupUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeWhatsAppGroupUrl('https://evil.example.com/phish'), undefined);
});

test('extractWhatsAppZipArchive extracts stored _chat.txt and media entries cleanly', async () => {
  // Build a minimal valid uncompressed ZIP (method 0) with 2 entries: _chat.txt and IMG-1.jpg
  const enc = new TextEncoder();
  const files = [
    { name: '_chat.txt', data: enc.encode('عسل سدر\nالسعر 10000') },
    { name: 'IMG-1.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) },
  ];

  const parts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(18, f.data.length, true);
    lv.setUint32(22, f.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, f.data.length, true);
    cv.setUint32(24, f.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    parts.push(localHeader, f.data);
    centralParts.push(central);
    offset += localHeader.length + f.data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.length;
  const archive = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of [...parts, ...centralParts, eocd]) {
    archive.set(p, pos);
    pos += p.length;
  }

  const extracted = await extractWhatsAppZipArchive(archive);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].isTextChat, true);
  assert.equal(extracted[0].basename, '_chat.txt');
  assert.equal(extracted[1].isImage, true);
  assert.equal(extracted[1].basename, 'IMG-1.jpg');
});

test('WhatsApp group API uploads image/video media and batch-imports products + promo offers atomically', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-wa-sync-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const mediaDir = path.join(tmpDir, 'generated-media');

  const { app, db } = createPlatformApp({
    dbFilePath,
    mediaDir,
    sessionSecret: 'kanz-wa-sync-test-secret-32-bytes!!',
    disableRateLimit: true,
  });

  const merch = db.users.find((u) => u.id === 'usr-merchant-1')!;
  merch.passwordHash = hashPassword('WaMerchPass#2026');
  merch.mustResetPassword = false;

  const cust = db.users.find((u) => u.id === 'usr-customer-1')!;
  cust.passwordHash = hashPassword('WaCustPass#2026');
  cust.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const login = async (identifier: string, password: string) => {
      const r = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const j = (await r.json()) as { token?: string };
      assert.equal(r.status, 200);
      return j.token!;
    };

    const merchToken = await login(merch.phone, 'WaMerchPass#2026');
    const custToken = await login(cust.phone, 'WaCustPass#2026');

    const store = db.stores.find((s) => s.ownerId === merch.id) || db.stores[0];
    assert.ok(store);

    // 1. Upload PNG & MP4 via /api/media/upload
    const samplePng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const sampleMp4 = `data:video/mp4;base64,${Buffer.from('000000186674797069736f6d0000020069736f6d69736f32', 'hex').toString('base64')}`;

    const imgUploadRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({ dataUrl: samplePng }),
    });
    assert.equal(imgUploadRes.status, 201);
    const imgJson = (await imgUploadRes.json()) as { url: string };
    assert.match(imgJson.url, /^\/api\/media\/generated\/img-.*\.png$/);

    const vidUploadRes = await fetch(`${baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({ dataUrl: sampleMp4 }),
    });
    assert.equal(vidUploadRes.status, 201);
    const vidJson = (await vidUploadRes.json()) as { url: string };
    assert.match(vidJson.url, /^\/api\/media\/generated\/vid-.*\.mp4$/);

    // 2. Customer cannot batch-import into merchant's store (403)
    const deniedRes = await fetch(`${baseUrl}/api/stores/${store.id}/whatsapp-import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({
        items: [{ title: 'اختبار غير مصرح', price: 1000 }],
      }),
    });
    assert.equal(deniedRes.status, 403);

    // 3. Merchant imports 2 items (1 product + promo ad offer, 1 regular product) + group metadata
    const importRes = await fetch(`${baseUrl}/api/stores/${store.id}/whatsapp-import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${merchToken}`,
      },
      body: JSON.stringify({
        whatsappGroupName: 'مجموعة عروض التاجر VIP',
        whatsappGroupInviteUrl: 'https://chat.whatsapp.com/TestGroup123',
        items: [
          {
            title: 'بن يمني فاخر من الواتساب',
            description: 'وصف من المجموعة مع فيديو وصورة',
            price: 15000,
            offerPrice: 12000,
            unitLabel: 'كيلو',
            image: imgJson.url,
            videoUrl: vidJson.url,
            stockQty: 30,
            createOffer: true,
            offerTitle: 'عرض بن المجموعة الخاص',
            offerMaxQuantity: 15,
            publishOfferNow: true,
          },
          {
            title: 'هيل حبشي ممتاز',
            description: 'منتج عادي مستورد',
            price: 9000,
            unitLabel: 'عبوة',
            image: imgJson.url,
            stockQty: 12,
            createOffer: false,
          },
        ],
      }),
    });
    assert.equal(importRes.status, 201);
    const importJson = (await importRes.json()) as {
      createdProducts: ProductItem[];
      createdOffers: BusinessOffer[];
    };
    assert.equal(importJson.createdProducts.length, 2);
    assert.equal(importJson.createdOffers.length, 1);
    assert.equal(importJson.createdProducts[0].image, imgJson.url);
    assert.equal(importJson.createdProducts[0].videoUrl, vidJson.url);
    assert.equal(importJson.createdOffers[0].offerPrice, 12000);
    assert.equal(importJson.createdOffers[0].publishedToStorefront, true);
    assert.equal(store.businessSettings?.whatsappGroupName, 'مجموعة عروض التاجر VIP');
    assert.equal(
      store.businessSettings?.whatsappGroupInviteUrl,
      'https://chat.whatsapp.com/TestGroup123'
    );
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        resolve();
      });
    });
  }
});