import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KANZ_RESONANCE_PROFILES,
  auditKanzResonance,
  formatKanzSpeech,
  normalizeKanzSpeech,
  resolveKanzResonance,
} from './kanzResonanceCore';

test('Kanz Resonance provides three distinct original Yemeni profiles', () => {
  assert.equal(KANZ_RESONANCE_PROFILES.length, 3);
  assert.deepEqual(KANZ_RESONANCE_PROFILES.map((profile) => profile.id), [
    'kanz-athar',
    'kanz-masar',
    'kanz-saja',
  ]);
  assert.equal(auditKanzResonance().ok, true);
});

test('normalizeKanzSpeech verbalizes codes and adapts Yemeni dialect language', () => {
  const text = normalizeKanzSpeech('أهلاً وسهلاً الآن ما سعر OTP وYER؟', 'adeni');
  assert.match(text, /يا هلا ومرحبا فيك/);
  assert.match(text, /رمز التحقق/);
  assert.match(text, /ريال يمني/);
  assert.doesNotMatch(text, /OTP/);
});

test('formatKanzSpeech truncates at a natural Arabic boundary', () => {
  const text = 'مرحبا بك. هذه نقطة واضحة، وسأكمل شرح الخيارات بدقة وهدوء كبيرين.';
  const short = formatKanzSpeech(text, 'yemeni_balanced', 26);
  assert.ok(short.length <= 26);
  assert.ok(short.endsWith('مرحبا بك.') || short.endsWith('،') || short.length === 26);
});

test('resolveKanzResonance clamps pitch and speed safely', () => {
  const result = resolveKanzResonance('kanz-athar', 2.8, 0.2);
  assert.equal(result.pitch, 1.4);
  assert.equal(result.speechRate, 0.7);
});
