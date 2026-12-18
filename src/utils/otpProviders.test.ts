import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAdminOtpCodeReplyUrl,
  buildTelegramBotStartUrl,
  dispatchFreeOtpNotification,
  doesFirebasePhoneMatchYemeniPhone,
  formatInternationalYemenNumber,
  getFreeOtpProviderStatus,
  getOtpGatewayAdminSummary,
  mergeOtpEnv,
  validateFreeGatewayUrl,
} from '../../server/otpProviders';

test('validateFreeGatewayUrl permits HTTPS or localhost HTTP and blocks SSRF/unsafe schemes', () => {
  assert.equal(
    validateFreeGatewayUrl('https://waha.example.com/'),
    'https://waha.example.com'
  );
  assert.equal(
    validateFreeGatewayUrl('http://localhost:3005'),
    'http://localhost:3005'
  );
  assert.equal(validateFreeGatewayUrl('http://169.254.169.254/latest'), null);
  assert.equal(validateFreeGatewayUrl('http://insecure.example.com'), null);
  assert.equal(validateFreeGatewayUrl('javascript:alert(1)'), null);
});

test('doesFirebasePhoneMatchYemeniPhone validates E.164 +967 numbers against 9-digit Yemeni phones', () => {
  assert.equal(
    doesFirebasePhoneMatchYemeniPhone('+967771234567', '771234567'),
    true
  );
  assert.equal(
    doesFirebasePhoneMatchYemeniPhone('00967771234567', '967771234567'),
    true
  );
  assert.equal(
    doesFirebasePhoneMatchYemeniPhone('+967733333333', '771234567'),
    false
  );
  assert.equal(doesFirebasePhoneMatchYemeniPhone(undefined, '771234567'), false);
});

test('getFreeOtpProviderStatus detects configured free WhatsApp and Telegram providers without exposing secrets', () => {
  const defaultStatus = getFreeOtpProviderStatus({});
  assert.equal(defaultStatus.activeWhatsappProvider, 'whatsapp_link');
  assert.equal(defaultStatus.whatsappAutoEnabled, false);
  assert.equal(defaultStatus.firebasePhoneEnabled, true);
  assert.equal(defaultStatus.telegramEnabled, false);

  const textMeBotStatus = getFreeOtpProviderStatus({
    TEXTMEBOT_API_KEY: 'free-key-123',
    TELEGRAM_BOT_TOKEN: 'bot-token',
    TELEGRAM_BOT_USERNAME: '@WaslaOtpBot',
  });
  assert.equal(textMeBotStatus.activeWhatsappProvider, 'textmebot');
  assert.equal(textMeBotStatus.whatsappAutoEnabled, true);
  assert.equal(textMeBotStatus.telegramEnabled, true);
  assert.equal(textMeBotStatus.telegramBotUsername, 'WaslaOtpBot');
});

test('buildTelegramBotStartUrl builds safe t.me deep link', () => {
  assert.equal(
    buildTelegramBotStartUrl('@WaslaOtpBot', 'WA-4821'),
    'https://t.me/WaslaOtpBot?start=WA-4821'
  );
  assert.equal(buildTelegramBotStartUrl('bad bot!', 'WA-1'), null);
});

test('dispatchFreeOtpNotification delivers OTP via TextMeBot or Free Gateway when configured and falls back cleanly on failure', async () => {
  const seenUrls: string[] = [];
  const mockOkFetch = (async (input: string | URL | Request) => {
    seenUrls.push(String(input));
    return new Response('OK', { status: 200 });
  }) as typeof fetch;

  const textMeResult = await dispatchFreeOtpNotification({
    phone: '771234567',
    code: '654321',
    userName: 'أحمد',
    purpose: 'register',
    challengeId: 'WA-7701',
    env: { TEXTMEBOT_API_KEY: 'demo-tmb-key' },
    fetchImpl: mockOkFetch,
  });
  assert.equal(textMeResult.deliveryMode, 'textmebot');
  assert.equal(seenUrls.length, 1);
  assert.ok(seenUrls[0].startsWith('https://api.textmebot.com/send.php'));
  assert.ok(seenUrls[0].includes('967771234567'));
  assert.ok(seenUrls[0].includes('654321'));

  assert.equal(formatInternationalYemenNumber('771234567'), '967771234567');

  const failFetch = (async () => new Response('err', { status: 500 })) as typeof fetch;
  const fallbackResult = await dispatchFreeOtpNotification({
    phone: '771234567',
    code: '654321',
    userName: 'أحمد',
    purpose: 'register',
    challengeId: 'WA-7702',
    env: { CALLMEBOT_API_KEY: 'demo-cmb-key' },
    fetchImpl: failFetch,
  });
  assert.equal(fallbackResult.deliveryMode, 'whatsapp_link');
});

test('mergeOtpEnv, getOtpGatewayAdminSummary, and buildAdminOtpCodeReplyUrl protect secrets and format reply code link', () => {
  const merged = mergeOtpEnv(
    {},
    {
      textMeBotApiKey: 'secret-tmb-key',
      telegramBotToken: 'secret-tg-token',
      telegramBotUsername: '@WaslaBot',
    }
  );
  assert.equal(merged.TEXTMEBOT_API_KEY, 'secret-tmb-key');

  const summary = getOtpGatewayAdminSummary(merged);
  assert.equal(summary.whatsappAutoEnabled, true);
  assert.equal(summary.hasTextMeBotKey, true);
  assert.equal(summary.hasTelegramBotToken, true);
  assert.equal(summary.telegramBotUsername, 'WaslaBot');
  assert.equal(JSON.stringify(summary).includes('secret-tmb-key'), false);
  assert.equal(JSON.stringify(summary).includes('secret-tg-token'), false);

  const replyUrl = buildAdminOtpCodeReplyUrl({
    userPhone: '771234567',
    userName: 'سالم',
    code: '492817',
    challengeId: 'WA-9012',
    purpose: 'register',
  });
  assert.ok(replyUrl.startsWith('https://wa.me/967771234567?text='));
  assert.ok(decodeURIComponent(replyUrl).includes('492817'));
});

