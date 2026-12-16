import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isActionableBarcodeValue,
  lookupBarcodeInCatalog,
  normalizeBarcode,
  shouldAcceptRapidScan,
  upsertBarcodeCatalogItem,
  validateDriverRegistrationDocs,
} from './catalogBarcode';
import type { BarcodeCatalogItem, ProductItem } from '../types/platform';

test('normalizeBarcode strips whitespace cleanly', () => {
  assert.equal(normalizeBarcode('  6291 0010 01015 '), '6291001001015');
  assert.equal(normalizeBarcode(''), '');
});

test('isActionableBarcodeValue and shouldAcceptRapidScan dedupe noisy/duplicate rapid scans', () => {
  assert.equal(isActionableBarcodeValue('6291001001015'), true);
  assert.equal(isActionableBarcodeValue('QR-9988'), true);
  assert.equal(isActionableBarcodeValue(' '), false);
  assert.equal(isActionableBarcodeValue('1'), false);
  assert.equal(isActionableBarcodeValue('---'), false);

  const first = shouldAcceptRapidScan({
    code: '6291001001015',
    lastCode: '',
    lastScannedAt: 0,
    now: 10_000,
    cooldownMs: 1500,
  });
  assert.equal(first, true);

  // Same code within 1500ms cooldown is skipped
  const duplicateFast = shouldAcceptRapidScan({
    code: ' 6291001001015 ',
    lastCode: '6291001001015',
    lastScannedAt: 10_000,
    now: 10_900,
    cooldownMs: 1500,
  });
  assert.equal(duplicateFast, false);

  // Different barcode is accepted immediately even inside cooldown
  const differentImmediate = shouldAcceptRapidScan({
    code: '6291001002222',
    lastCode: '6291001001015',
    lastScannedAt: 10_000,
    now: 10_400,
    cooldownMs: 1500,
  });
  assert.equal(differentImmediate, true);

  // Same barcode accepted again once cooldown passes
  const sameAfterCooldown = shouldAcceptRapidScan({
    code: '6291001001015',
    lastCode: '6291001001015',
    lastScannedAt: 10_000,
    now: 11_600,
    cooldownMs: 1500,
  });
  assert.equal(sameAfterCooldown, true);
});

test('upsertBarcodeCatalogItem saves new barcode products with image and recalls them accurately', () => {
  let catalog: BarcodeCatalogItem[] = [];
  catalog = upsertBarcodeCatalogItem(catalog, {
    barcode: '6291001999999',
    title: 'بن يافعي فاخر',
    description: 'محمص طازج عبوة 250 جم',
    defaultPrice: 7500,
    unitLabel: 'عبوة 250 جم',
    category: 'البن والبهارات',
    image: 'data:image/jpeg;base64,TESTIMAGE',
  });

  const found = lookupBarcodeInCatalog('6291001999999', catalog);
  assert.ok(found);
  assert.equal(found.title, 'بن يافعي فاخر');
  assert.equal(found.defaultPrice, 7500);
  assert.equal(found.image, 'data:image/jpeg;base64,TESTIMAGE');

  // Updating existing barcode overwrites cleanly without duplicates
  catalog = upsertBarcodeCatalogItem(catalog, {
    barcode: '6291001999999',
    title: 'بن يافعي فاخر — إصدار محدث',
    description: 'محمص طازج عبوة 500 جم',
    defaultPrice: 13500,
    unitLabel: 'عبوة 500 جم',
    category: 'البن والبهارات',
    image: 'data:image/jpeg;base64,UPDATED',
  });
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0].defaultPrice, 13500);
  assert.equal(catalog[0].image, 'data:image/jpeg;base64,UPDATED');
});

test('lookupBarcodeInCatalog falls back to products array when not yet cached in catalog', () => {
  const products: ProductItem[] = [
    {
      id: 'p-1',
      storeId: 's-1',
      barcode: '6291001001015',
      title: 'بن حراز مختص',
      description: 'بن فاخر',
      price: 9500,
      unitLabel: '500 جم',
      category: 'البن والبهارات',
      image: '/src/assets/images/store_mocha_coffee_1794956799801.jpg',
      inStock: true,
    },
  ];
  const found = lookupBarcodeInCatalog('6291001001015', [], products);
  assert.ok(found);
  assert.equal(found.title, 'بن حراز مختص');
  assert.equal(found.image, '/src/assets/images/store_mocha_coffee_1794956799801.jpg');
});

test('validateDriverRegistrationDocs enforces nationalIdPhoto and vehicleDocsPhoto strictly for drivers', () => {
  const missingId = validateDriverRegistrationDocs({
    role: 'driver',
    nationalIdPhoto: '',
    vehicleDocsPhoto: 'data:image/jpeg;base64,123456789012345',
  });
  assert.equal(missingId.valid, false);

  const missingVehicle = validateDriverRegistrationDocs({
    role: 'driver',
    nationalIdPhoto: 'data:image/jpeg;base64,123456789012345',
    vehicleDocsPhoto: '',
  });
  assert.equal(missingVehicle.valid, false);

  const completeDriver = validateDriverRegistrationDocs({
    role: 'driver',
    nationalIdPhoto: 'data:image/jpeg;base64,123456789012345',
    vehicleDocsPhoto: 'data:image/jpeg;base64,123456789012345',
  });
  assert.equal(completeDriver.valid, true);

  const customerNoDocs = validateDriverRegistrationDocs({
    role: 'customer',
  });
  assert.equal(customerNoDocs.valid, true);
});
