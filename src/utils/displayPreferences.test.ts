import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_BOTTOM_NAV_ITEMS,
  buildDefaultDisplayPreferences,
  clampZoomPercent,
  computeRootFontSizePx,
  resolveBottomNavVisibility,
  resolveViewportMaxWidthCss,
  sanitizeUserDisplayPreferences,
  splitCustomerBottomNavItems,
  stepZoomPercent,
  toggleBottomNavItemPreference,
} from './displayPreferences';
import { sanitizeStorefrontPresentationSettings } from './storefrontLayoutEngine';

test('clampZoomPercent and stepZoomPercent enforce supported discrete zoom scale', () => {
  assert.equal(clampZoomPercent(50), 85);
  assert.equal(clampZoomPercent(102), 100);
  assert.equal(clampZoomPercent(190), 130);
  assert.equal(clampZoomPercent('invalid', 110), 110);

  assert.equal(stepZoomPercent(100, 1), 110);
  assert.equal(stepZoomPercent(130, 1), 130);
  assert.equal(stepZoomPercent(100, -1), 95);
  assert.equal(stepZoomPercent(85, -1), 85);
});

test('computeRootFontSizePx scales smoothly in standard and easyMode', () => {
  assert.equal(computeRootFontSizePx(100, false), 16);
  assert.equal(computeRootFontSizePx(120, false), 19.2);
  assert.equal(computeRootFontSizePx(85, false), 13.6);
  assert.equal(computeRootFontSizePx(100, true), 17);
  assert.equal(computeRootFontSizePx(110, true), 18.7);
});

test('resolveViewportMaxWidthCss maps display fit modes to valid container widths', () => {
  assert.equal(resolveViewportMaxWidthCss('standard'), '1320px');
  assert.equal(resolveViewportMaxWidthCss('wide'), '1580px');
  assert.equal(resolveViewportMaxWidthCss('full'), '100%');
  assert.equal(resolveViewportMaxWidthCss('auto_fit', 1280), 'min(96vw, 1580px)');
  assert.equal(resolveViewportMaxWidthCss('auto_fit', 1920), '1620px');
});

test('toggleBottomNavItemPreference toggles individual items in canonical order', () => {
  const base = buildDefaultDisplayPreferences();
  const disabledHaraj = toggleBottomNavItemPreference(base, 'haraj');
  assert.equal(disabledHaraj.enabledBottomNavIds.includes('haraj'), false);
  assert.equal(disabledHaraj.enabledBottomNavIds.includes('storefront'), true);

  const restoredHaraj = toggleBottomNavItemPreference(disabledHaraj, 'haraj');
  assert.deepEqual(restoredHaraj.enabledBottomNavIds, [...DEFAULT_BOTTOM_NAV_ITEMS]);
});

test('resolveBottomNavVisibility respects master toggle, item toggles, and RBAC allowance', () => {
  const candidates = [
    { id: 'storefront' as const, allowed: true },
    { id: 'haraj' as const, allowed: true },
    { id: 'real_estate' as const, allowed: false },
    { id: 'transport' as const, allowed: true },
    { id: 'tracking' as const, allowed: true },
    { id: 'portal' as const, allowed: true },
  ];

  const allAllowed = resolveBottomNavVisibility(candidates, {
    bottomNavEnabled: true,
    enabledBottomNavIds: ['storefront', 'haraj', 'real_estate', 'portal'],
  });
  assert.deepEqual(
    allAllowed.map((c) => c.id),
    ['storefront', 'haraj', 'portal']
  );

  const disabledMaster = resolveBottomNavVisibility(candidates, {
    bottomNavEnabled: false,
    enabledBottomNavIds: ['storefront', 'haraj', 'portal'],
  });
  assert.deepEqual(disabledMaster, []);
});

test('splitCustomerBottomNavItems prioritizes frequent destinations and preserves the rest in More', () => {
  const items = [
    { id: 'real_estate' as const },
    { id: 'portal' as const },
    { id: 'tracking' as const },
    { id: 'transport' as const },
    { id: 'haraj' as const },
    { id: 'storefront' as const },
  ];

  const result = splitCustomerBottomNavItems(items);
  assert.deepEqual(
    result.primaryItems.map((item) => item.id),
    ['storefront', 'haraj', 'tracking']
  );
  assert.deepEqual(
    result.moreItems.map((item) => item.id),
    ['real_estate', 'transport', 'portal']
  );
});

test('sanitizeStorefrontPresentationSettings and sanitizeUserDisplayPreferences preserve new defaults', () => {
  const sanitizedContent = sanitizeStorefrontPresentationSettings({
    defaultZoomPercent: 110,
    defaultDisplayFit: 'wide',
    defaultBottomNavEnabled: false,
    defaultBottomNavItems: ['storefront', 'tracking', 'storefront'],
  });

  assert.equal(sanitizedContent.defaultZoomPercent, 110);
  assert.equal(sanitizedContent.defaultDisplayFit, 'wide');
  assert.equal(sanitizedContent.defaultBottomNavEnabled, false);
  assert.deepEqual(sanitizedContent.defaultBottomNavItems, ['storefront', 'tracking']);

  const userPrefs = sanitizeUserDisplayPreferences(
    { zoomPercent: 122, displayFit: 'full', bottomNavDesktopVisible: true },
    sanitizedContent
  );
  assert.equal(userPrefs.zoomPercent, 120);
  assert.equal(userPrefs.displayFit, 'full');
  assert.equal(userPrefs.bottomNavEnabled, false);
  assert.equal(userPrefs.bottomNavDesktopVisible, true);
  assert.deepEqual(userPrefs.enabledBottomNavIds, ['storefront', 'tracking']);
});
