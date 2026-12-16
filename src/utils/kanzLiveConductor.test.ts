import test from 'node:test';
import assert from 'node:assert/strict';
import { KanzLiveConductorEngine, SAMPLE_LISTINGS } from './kanzLiveConductor';

test('live session asks for a domain and searches only the selected domain', () => {
  const engine = new KanzLiveConductorEngine();
  const started = engine.startLiveSession();
  assert.equal(started.state.awaitingStep, 'choose_domain');
  assert.equal(started.listings.length, 0);

  const results = engine.handleUserTurn('استعراض العقارات');
  assert.deepEqual(results.listings.map((item) => item.id), ['re-sanaa-villa-01']);
  assert.equal(results.state.currentDomain, 'real_estate');
});

test('city and Arabic-digit price filters persist across turns', () => {
  const engine = new KanzLiveConductorEngine();
  engine.startLiveSession();
  const first = engine.handleUserTurn('ابحث عن بن حرازي في صنعاء بسعر أقل من ١٥٠٠٠');
  assert.deepEqual(first.listings.map((item) => item.id), ['prd-mocha-haraz']);

  const narrowed = engine.handleUserTurn('أقل من ١٠٠٠٠');
  assert.equal(narrowed.listings.length, 0);
  assert.equal(narrowed.state.lastFilters.city, 'صنعاء');
  assert.equal(narrowed.state.lastFilters.maxPrice, 10000);
});

test('a price limit excludes listings without a known price', () => {
  const engine = new KanzLiveConductorEngine();
  engine.startLiveSession();
  const results = engine.handleUserTurn('استعراض المتاجر في صنعاء بحد أقصى 20000');
  assert.equal(results.listings.length, 0);
  assert.match(results.spokenAndDisplayedText, /لا توجد نتائج مطابقة/);
});

test('inspection returns a previously shown listing and sets the inspection step', () => {
  const engine = new KanzLiveConductorEngine();
  engine.startLiveSession();
  engine.handleUserTurn('المنتجات');
  const inspected = engine.handleUserTurn('افتح الخيار الأول');
  assert.equal(inspected.listings[0]?.id, SAMPLE_LISTINGS[0].id);
  assert.equal(inspected.state.awaitingStep, 'inspect_item');
  assert.match(inspected.spokenAndDisplayedText, /بن حرازي فاخر/);
});

test('returned state is detached from internal dialog state', () => {
  const engine = new KanzLiveConductorEngine();
  const output = engine.startLiveSession();
  output.state.lastFilters.city = 'عدن';
  output.state.lastShownIds.push('injected-id');

  const results = engine.handleUserTurn('استعراض المنتجات');
  assert.equal(results.state.lastFilters.city, undefined);
  assert.ok(!results.state.lastShownIds.includes('injected-id'));
});

test('empty results are not replaced with unrelated listings', () => {
  const engine = new KanzLiveConductorEngine();
  engine.startLiveSession();
  const results = engine.handleUserTurn('ابحث عن منتج غير موجود في صنعاء');
  assert.equal(results.listings.length, 0);
  assert.deepEqual(results.state.lastShownIds, []);
});

test('quick-action phrases update filters and domains without becoming search keywords', () => {
  const engine = new KanzLiveConductorEngine();
  engine.startLiveSession();
  engine.handleUserTurn('استعراض المنتجات');

  const cityFiltered = engine.handleUserTurn('تصفية حسب صنعاء');
  assert.deepEqual(cityFiltered.listings.map((item) => item.id), ['prd-mocha-haraz']);

  const switched = engine.handleUserTurn('الانتقال للعقارات');
  assert.deepEqual(switched.listings.map((item) => item.id), ['re-sanaa-villa-01']);
  assert.equal(switched.state.currentDomain, 'real_estate');
});