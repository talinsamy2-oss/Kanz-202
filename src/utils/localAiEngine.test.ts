import test from 'node:test';
import assert from 'node:assert/strict';
import { isFuzzyMatch, normalizeArabic, stemArabicWord } from './arabicStemmer';
import { LocalAiEngine } from './localAiEngine';

test('Arabic normalization removes diacritics and unifies common letter forms', () => {
  assert.equal(normalizeArabic('إِنَّ القُهْوَةَ'), 'ان القهوه');
  assert.equal(stemArabicWord('والصنعاء'), 'صنعاء');
});

test('Arabic fuzzy matching tolerates small spelling mistakes', () => {
  assert.equal(isFuzzyMatch('صنعاء', 'صنعا'), true);
  assert.equal(isFuzzyMatch('عدن', 'عدن'), true);
});

test('local assistant answers heritage questions without a network request', () => {
  const engine = new LocalAiEngine();
  const response = engine.processUserMessage('حدثني عن صنعاء القديمة');
  assert.equal(response.intent, 'KNOWLEDGE_QUERY');
  assert.equal(response.matchedItem?.id, 'sanaa-old-city');
  assert.ok(response.suggestions.length > 0);
});

test('guided tour keeps context and follows a selected topic', () => {
  const engine = new LocalAiEngine();
  const welcome = engine.processUserMessage('ابدأ جولة تعريفية');
  assert.equal(welcome.intent, 'GREETING');
  const next = engine.processUserMessage('العمارة التاريخية');
  assert.equal(next.intent, 'TOUR_NAVIGATION');
  assert.equal(next.activeTourStep?.stepId, 'architecture');
});