import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_CONTENT,
  getActiveShowcaseSlides,
  getBannersForPlacement,
  mergeSiteContent,
  sanitizeSafeLinkUrl,
  sanitizeSafeMediaUrl,
  sanitizeSiteContentInput,
} from './siteContentEngine';

test('mergeSiteContent returns full defaults when partial is empty', () => {
  const merged = mergeSiteContent(undefined);
  assert.equal(merged.siteName, DEFAULT_SITE_CONTENT.siteName);
  assert.ok(merged.authShowcaseSlides.length >= 4);
  assert.ok(merged.promotionalBanners.length >= 2);
  assert.equal(merged.storefrontTrustStats.length, 3);
});

test('sanitizeSafeMediaUrl blocks dangerous javascript/html protocols and accepts safe paths/images', () => {
  assert.equal(sanitizeSafeMediaUrl('javascript:alert(1)', '/fallback.png'), '/fallback.png');
  assert.equal(sanitizeSafeMediaUrl('data:text/html,<script>alert(1)</script>', ''), '');
  assert.equal(sanitizeSafeMediaUrl('//evil.example/x.png', '/fallback.png'), '/fallback.png');
  assert.equal(sanitizeSafeMediaUrl('/icon.svg'), '/icon.svg');
  assert.equal(sanitizeSafeMediaUrl('https://cdn.example.com/banner.jpg'), 'https://cdn.example.com/banner.jpg');
  assert.equal(
    sanitizeSafeMediaUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='),
    'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='
  );
});

test('sanitizeSafeLinkUrl rejects javascript links and accepts https or relative routes', () => {
  assert.equal(sanitizeSafeLinkUrl('javascript:void(0)'), '');
  assert.equal(sanitizeSafeLinkUrl('https://wasla-ye.com/offer'), 'https://wasla-ye.com/offer');
  assert.equal(sanitizeSafeLinkUrl('/?section=real_estate'), '/?section=real_estate');
});

test('sanitizeSiteContentInput preserves existing fields and strips unsafe banner media/links', () => {
  const updated = sanitizeSiteContentInput(
    {
      siteName: 'سوق عدن الرقمي',
      announcementEnabled: true,
      announcementText: 'توصيل مجاني اليوم',
      promotionalBanners: [
        {
          id: 'b-test',
          title: 'عرض خاص للعقارات',
          subtitle: 'أعلن الآن بخصم',
          imageUrl: 'javascript:alert(1)',
          ctaLabel: 'افتح العقارات',
          targetSection: 'external',
          externalUrl: 'javascript:alert(2)',
          placement: 'all',
          tone: 'amber',
          active: true,
          sortOrder: 1,
        },
      ],
    },
    DEFAULT_SITE_CONTENT
  );

  assert.equal(updated.siteName, 'سوق عدن الرقمي');
  assert.equal(updated.announcementEnabled, true);
  assert.equal(updated.announcementText, 'توصيل مجاني اليوم');
  assert.equal(updated.storefrontHeadline, DEFAULT_SITE_CONTENT.storefrontHeadline);
  assert.equal(updated.promotionalBanners.length, 1);
  assert.equal(updated.promotionalBanners[0].imageUrl, undefined);
  assert.equal(updated.promotionalBanners[0].externalUrl, undefined);
});

test('getBannersForPlacement filters inactive and mismatched placements and sorts by sortOrder', () => {
  const custom = mergeSiteContent({
    showPromoBanners: true,
    promotionalBanners: [
      {
        id: 'b2',
        title: 'الثاني',
        subtitle: '',
        ctaLabel: 'عرض',
        targetSection: 'haraj',
        placement: 'all',
        tone: 'dark',
        active: true,
        sortOrder: 5,
      },
      {
        id: 'b1',
        title: 'الأول',
        subtitle: '',
        ctaLabel: 'عرض',
        targetSection: 'storefront',
        placement: 'storefront',
        tone: 'emerald',
        active: true,
        sortOrder: 1,
      },
      {
        id: 'b-hidden',
        title: 'معطل',
        subtitle: '',
        ctaLabel: 'عرض',
        targetSection: 'storefront',
        placement: 'storefront',
        tone: 'emerald',
        active: false,
        sortOrder: 0,
      },
      {
        id: 'b-other',
        title: 'حراج فقط',
        subtitle: '',
        ctaLabel: 'عرض',
        targetSection: 'haraj',
        placement: 'haraj',
        tone: 'amber',
        active: true,
        sortOrder: 2,
      },
    ],
  });

  const storefrontBanners = getBannersForPlacement(custom, 'storefront');
  assert.deepEqual(
    storefrontBanners.map((b) => b.id),
    ['b1', 'b2']
  );

  const disabledContent = mergeSiteContent({ ...custom, showPromoBanners: false });
  assert.equal(getBannersForPlacement(disabledContent, 'storefront').length, 0);
});

test('getActiveShowcaseSlides filters inactive slides and falls back to defaults if all disabled', () => {
  const custom = mergeSiteContent({
    authShowcaseSlides: [
      { id: 's1', src: '/a.jpg', caption: '1', active: false },
      { id: 's2', src: '/b.jpg', caption: '2', active: true },
    ],
  });
  assert.deepEqual(
    getActiveShowcaseSlides(custom).map((s) => s.id),
    ['s2']
  );

  const allOff = mergeSiteContent({
    authShowcaseSlides: [{ id: 's1', src: '/a.jpg', caption: '1', active: false }],
  });
  assert.equal(
    getActiveShowcaseSlides(allOff).length,
    DEFAULT_SITE_CONTENT.authShowcaseSlides.length
  );
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createPlatformApp } from '../../server/app';
import { hashPassword } from '../../server/security';

test('SiteContent CMS Server Integration: public exposure, RBAC, sanitization, persistence, and store image edit', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasla-cms-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'wasla-cms-test-secret-32-bytes-key!!';

  const { app, db } = createPlatformApp({
    dbFilePath,
    sessionSecret,
    disableRateLimit: true,
  });

  const admin = db.users.find((u) => u.id === 'usr-admin-1');
  assert.ok(admin);
  admin.passwordHash = hashPassword('AdminPass#2026');
  admin.mustResetPassword = false;

  const customer = db.users.find((u) => u.id === 'usr-customer-1');
  assert.ok(customer);
  customer.passwordHash = hashPassword('CustPass#2026');
  customer.mustResetPassword = false;

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    // 1. Public endpoints include default siteContent
    const pubRes = await fetch(`${baseUrl}/api/public/catalog`);
    assert.equal(pubRes.status, 200);
    const pubJson = (await pubRes.json()) as { config: { siteContent?: { siteName: string } } };
    assert.equal(pubJson.config.siteContent?.siteName, DEFAULT_SITE_CONTENT.siteName);

    const meAnonRes = await fetch(`${baseUrl}/api/auth/me`);
    const meAnon = (await meAnonRes.json()) as { config: { siteContent?: { siteName: string } } };
    assert.equal(meAnon.config.siteContent?.siteName, DEFAULT_SITE_CONTENT.siteName);

    // 2. Customer cannot modify siteContent
    const custLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: customer.phone, password: 'CustPass#2026' }),
    });
    const custToken = ((await custLogin.json()) as { token: string }).token;
    const custCfgRes = await fetch(`${baseUrl}/api/config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify({ siteContent: { ...DEFAULT_SITE_CONTENT, siteName: 'اختراق' } }),
    });
    assert.equal(custCfgRes.status, 403);

    // 3. Admin updates siteContent (with unsafe URL that must be stripped) & store image
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin.demo', password: 'AdminPass#2026' }),
    });
    const adminToken = ((await adminLogin.json()) as { token: string }).token;

    const nextContent = {
      ...DEFAULT_SITE_CONTENT,
      siteName: 'كنز اليمن الشاملة',
      announcementEnabled: true,
      announcementText: 'إعلان إداري تجريبي مباشر',
      promotionalBanners: [
        {
          id: 'banner-live-1',
          title: 'بانر إعلاني مخصص',
          subtitle: 'تمت إضافته من لوحة الإدارة',
          imageUrl: 'javascript:alert(1)',
          ctaLabel: 'افتح العقارات',
          targetSection: 'real_estate',
          placement: 'storefront',
          tone: 'amber',
          active: true,
          sortOrder: 1,
        },
      ],
    };

    const putCfgRes = await fetch(`${baseUrl}/api/config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ siteContent: nextContent }),
    });
    assert.equal(putCfgRes.status, 200);

    const storeId = db.stores[0]?.id;
    assert.ok(storeId);
    const storePatchRes = await fetch(`${baseUrl}/api/stores/${storeId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'متجر حراز المحدث',
        image: 'https://cdn.example.com/haraz-new.jpg',
      }),
    });
    assert.equal(storePatchRes.status, 200);

    // 4. Public catalog reflects updates immediately & unsafe banner URL was stripped
    const pubAfter = (await (await fetch(`${baseUrl}/api/public/catalog`)).json()) as {
      config: { siteContent: typeof DEFAULT_SITE_CONTENT };
      stores: { id: string; name: string; image: string }[];
    };
    assert.equal(pubAfter.config.siteContent.siteName, 'كنز اليمن الشاملة');
    assert.equal(pubAfter.config.siteContent.announcementEnabled, true);
    assert.equal(pubAfter.config.siteContent.promotionalBanners[0].imageUrl, undefined);
    const updatedStore = pubAfter.stores.find((s) => s.id === storeId);
    assert.equal(updatedStore?.name, 'متجر حراز المحدث');
    assert.equal(updatedStore?.image, 'https://cdn.example.com/haraz-new.jpg');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('DB Migration sanitizes legacy personal email, WASLA10 promo, and seeds Haraj once', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanz-mig-test-'));
  const dbFilePath = path.join(tmpDir, 'platform-db.json');
  const sessionSecret = 'kanz-mig-test-secret-32-bytes-key!!';

  try {
    const boot1 = createPlatformApp({
      dbFilePath,
      sessionSecret,
      disableRateLimit: true,
    });
    const legacyDb = structuredClone(boot1.db);
    legacyDb.harajListings = [];
    legacyDb.config.harajInitialSeeded = false;
    legacyDb.config.siteContent = {
      ...DEFAULT_SITE_CONTENT,
      supportEmail: 'abraheemz2007@gmail.com',
      storefrontPromoBadgeText: 'WASLA10 (خصم 10%)',
      announcementText: 'استخدم كود WASLA10 للحصول على خصم 10%',
    };
    const adminUser = legacyDb.users.find((u) => u.id === 'usr-admin-1');
    if (adminUser) {
      adminUser.email = 'abraheemz2007@gmail.com';
    }
    fs.writeFileSync(dbFilePath, JSON.stringify(legacyDb, null, 2), 'utf-8');

    const boot2 = createPlatformApp({
      dbFilePath,
      sessionSecret,
      disableRateLimit: true,
    });
    assert.equal(
      boot2.db.config.siteContent?.supportEmail,
      DEFAULT_SITE_CONTENT.supportEmail
    );
    assert.equal(
      boot2.db.config.siteContent?.storefrontPromoBadgeText,
      'KANZ10 (خصم 10%)'
    );
    assert.ok(boot2.db.config.siteContent?.announcementText.includes('KANZ10'));
    assert.ok(!boot2.db.config.siteContent?.announcementText.includes('WASLA10'));
    assert.equal(
      boot2.db.users.find((u) => u.id === 'usr-admin-1')?.email,
      'admin@kanz-ye.local'
    );
    assert.ok(boot2.db.harajListings.length >= 4);
    assert.equal(boot2.db.config.harajInitialSeeded, true);

    // Deleting all Haraj listings when harajInitialSeeded is true must NOT re-seed on reload
    const afterDelete = structuredClone(boot2.db);
    afterDelete.harajListings = [];
    fs.writeFileSync(dbFilePath, JSON.stringify(afterDelete, null, 2), 'utf-8');
    const boot3 = createPlatformApp({
      dbFilePath,
      sessionSecret,
      disableRateLimit: true,
    });
    assert.equal(boot3.db.harajListings.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

