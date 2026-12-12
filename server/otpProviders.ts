import type {
  OtpDeliveryMode,
  OtpGatewayAdminSummary,
  OtpGatewaySettings,
  UserRole,
} from '../src/types/platform';
import { normalizeYemeniPhone } from '../src/utils/commissionEngine';

export interface FreeOtpProviderStatus {
  activeWhatsappProvider: OtpDeliveryMode;
  whatsappAutoEnabled: boolean;
  providerLabelAr: string;
  telegramEnabled: boolean;
  telegramBotUsername: string | null;
  firebasePhoneEnabled: boolean;
}

export function isAutomatedWhatsappDelivery(mode: OtpDeliveryMode): boolean {
  return (
    mode === 'free_gateway' ||
    mode === 'textmebot' ||
    mode === 'callmebot' ||
    mode === 'cloud_api'
  );
}

/**
 * Validates self-hosted free WhatsApp gateway URL (WAHA / Evolution API / Baileys REST).
 * Enforces HTTPS for remote hosts, allows HTTP only for localhost/127.0.0.1, and blocks link-local metadata IPs.
 */
export function validateFreeGatewayUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host) return null;
    if (
      host === '169.254.169.254' ||
      host.startsWith('169.254.') ||
      host === '0.0.0.0'
    ) {
      return null;
    }
    const isLoopback = host === 'localhost' || host === '127.0.0.1';
    if (parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
    if (parsed.protocol === 'http:' && isLoopback) {
      return parsed.toString().replace(/\/+$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

export function formatInternationalYemenNumber(phone: string): string {
  const normalized = normalizeYemeniPhone(phone);
  if (!normalized) return '';
  return normalized.startsWith('967') ? normalized : `967${normalized}`;
}

export function doesFirebasePhoneMatchYemeniPhone(
  firebasePhone: string | undefined | null,
  targetPhone: string
): boolean {
  if (!firebasePhone || typeof firebasePhone !== 'string') return false;
  const normalizedClaim = normalizeYemeniPhone(firebasePhone);
  const normalizedTarget = normalizeYemeniPhone(targetPhone);
  if (!normalizedClaim || !normalizedTarget) return false;
  return normalizedClaim === normalizedTarget;
}

export function buildTelegramBotStartUrl(
  botUsername: string | null | undefined,
  challengeId: string
): string | null {
  if (!botUsername || typeof botUsername !== 'string') return null;
  const cleanBot = botUsername.trim().replace(/^@+/, '');
  if (!/^[A-Za-z0-9_]{4,64}$/.test(cleanBot)) return null;
  const cleanChallenge = challengeId.trim();
  if (!cleanChallenge) return null;
  return `https://t.me/${cleanBot}?start=${encodeURIComponent(cleanChallenge)}`;
}

export function buildOtpMessageText(params: {
  userName: string;
  code: string;
  purpose: 'register' | 'reset' | 'login';
  challengeId?: string;
}): string {
  const actionText =
    params.purpose === 'reset'
      ? 'استعادة كلمة المرور'
      : params.purpose === 'login'
        ? 'تسجيل الدخول'
        : 'تفعيل حسابك';
  const refPart = params.challengeId ? ` [مرجع: ${params.challengeId}]` : '';
  return `أهلاً ${params.userName} في منصة كنز اليمن. كود ${actionText} الخاص بك هو: ${params.code} (صالح لمدة 10 دقائق).${refPart}`;
}

export function getFreeOtpProviderStatus(
  env: Record<string, string | undefined> = process.env
): FreeOtpProviderStatus {
  const freeGatewayUrl = validateFreeGatewayUrl(env.WHATSAPP_FREE_GATEWAY_URL);
  const textMeBotKey = env.TEXTMEBOT_API_KEY?.trim();
  const callMeBotKey = env.CALLMEBOT_API_KEY?.trim();
  const cloudToken = env.WHATSAPP_CLOUD_TOKEN?.trim();
  const cloudPhoneId = env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();

  const telegramToken = env.TELEGRAM_BOT_TOKEN?.trim();
  const telegramUser = env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@+/, '') || null;
  const telegramEnabled = Boolean(
    telegramToken && telegramUser && /^[A-Za-z0-9_]{4,64}$/.test(telegramUser)
  );

  let activeWhatsappProvider: OtpDeliveryMode = 'whatsapp_link';
  let providerLabelAr =
    'التحقق المباشر عبر واتساب + التحقق الفوري المجاني (SMS / تيليجرام)';

  if (freeGatewayUrl) {
    activeWhatsappProvider = 'free_gateway';
    providerLabelAr = 'بوابة واتساب المجانية الذاتية (WAHA / Evolution API)';
  } else if (textMeBotKey) {
    activeWhatsappProvider = 'textmebot';
    providerLabelAr = 'TextMeBot WhatsApp API المجاني';
  } else if (callMeBotKey) {
    activeWhatsappProvider = 'callmebot';
    providerLabelAr = 'CallMeBot WhatsApp API المجاني';
  } else if (cloudToken && cloudPhoneId) {
    activeWhatsappProvider = 'cloud_api';
    providerLabelAr = 'Meta WhatsApp Cloud API (الباقة المجانية)';
  }

  return {
    activeWhatsappProvider,
    whatsappAutoEnabled: isAutomatedWhatsappDelivery(activeWhatsappProvider),
    providerLabelAr,
    telegramEnabled,
    telegramBotUsername: telegramEnabled ? telegramUser : null,
    firebasePhoneEnabled: true,
  };
}

export function mergeOtpEnv(
  baseEnv: Record<string, string | undefined> = process.env,
  settings?: OtpGatewaySettings
): Record<string, string | undefined> {
  if (!settings) return baseEnv;
  return {
    ...baseEnv,
    TEXTMEBOT_API_KEY:
      baseEnv.TEXTMEBOT_API_KEY?.trim() || settings.textMeBotApiKey?.trim() || undefined,
    CALLMEBOT_API_KEY:
      baseEnv.CALLMEBOT_API_KEY?.trim() || settings.callMeBotApiKey?.trim() || undefined,
    WHATSAPP_FREE_GATEWAY_URL:
      baseEnv.WHATSAPP_FREE_GATEWAY_URL?.trim() ||
      settings.freeGatewayUrl?.trim() ||
      undefined,
    WHATSAPP_FREE_GATEWAY_KEY:
      baseEnv.WHATSAPP_FREE_GATEWAY_KEY?.trim() ||
      settings.freeGatewayKey?.trim() ||
      undefined,
    WHATSAPP_FREE_GATEWAY_SESSION:
      baseEnv.WHATSAPP_FREE_GATEWAY_SESSION?.trim() ||
      settings.freeGatewaySession?.trim() ||
      undefined,
    TELEGRAM_BOT_TOKEN:
      baseEnv.TELEGRAM_BOT_TOKEN?.trim() ||
      settings.telegramBotToken?.trim() ||
      undefined,
    TELEGRAM_BOT_USERNAME:
      baseEnv.TELEGRAM_BOT_USERNAME?.trim() ||
      settings.telegramBotUsername?.trim() ||
      undefined,
    TELEGRAM_ADMIN_CHAT_ID:
      baseEnv.TELEGRAM_ADMIN_CHAT_ID?.trim() ||
      settings.telegramAdminChatId?.trim() ||
      undefined,
  };
}

export function getOtpGatewayAdminSummary(
  env: Record<string, string | undefined> = process.env
): OtpGatewayAdminSummary {
  const status = getFreeOtpProviderStatus(env);
  const safeGatewayUrl = validateFreeGatewayUrl(env.WHATSAPP_FREE_GATEWAY_URL) || '';
  return {
    activeWhatsappProvider: status.activeWhatsappProvider,
    whatsappAutoEnabled: status.whatsappAutoEnabled,
    providerLabelAr: status.providerLabelAr,
    hasTextMeBotKey: Boolean(env.TEXTMEBOT_API_KEY?.trim()),
    hasCallMeBotKey: Boolean(env.CALLMEBOT_API_KEY?.trim()),
    freeGatewayUrl: safeGatewayUrl,
    freeGatewaySession: env.WHATSAPP_FREE_GATEWAY_SESSION?.trim() || 'default',
    hasFreeGatewayKey: Boolean(env.WHATSAPP_FREE_GATEWAY_KEY?.trim()),
    telegramEnabled: status.telegramEnabled,
    telegramBotUsername: status.telegramBotUsername || '',
    hasTelegramBotToken: Boolean(env.TELEGRAM_BOT_TOKEN?.trim()),
    telegramAdminChatId: env.TELEGRAM_ADMIN_CHAT_ID?.trim() || '',
    firebasePhoneEnabled: status.firebasePhoneEnabled,
  };
}

export function buildAdminOtpCodeReplyUrl(params: {
  userPhone: string;
  userName: string;
  code: string;
  challengeId: string;
  purpose: 'register' | 'reset' | 'login';
}): string {
  const intlUser = formatInternationalYemenNumber(params.userPhone);
  const body = buildOtpMessageText({
    userName: params.userName,
    code: params.code,
    purpose: params.purpose,
    challengeId: params.challengeId,
  });
  return `https://wa.me/${intlUser}?text=${encodeURIComponent(body)}`;
}

export async function dispatchFreeOtpNotification(params: {
  phone: string;
  code: string;
  userName: string;
  purpose: 'register' | 'reset' | 'login';
  challengeId: string;
  role?: UserRole;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{
  deliveryMode: OtpDeliveryMode;
  providerLabelAr: string;
}> {
  const env = params.env || process.env;
  const doFetch = params.fetchImpl || fetch;
  const intlNoPlus = formatInternationalYemenNumber(params.phone);
  const bodyText = buildOtpMessageText({
    userName: params.userName,
    code: params.code,
    purpose: params.purpose,
    challengeId: params.challengeId,
  });

  // 1. Self-hosted Free WhatsApp Web Gateway (WAHA / Evolution API / Baileys REST)
  const gatewayBase = validateFreeGatewayUrl(env.WHATSAPP_FREE_GATEWAY_URL);
  if (gatewayBase) {
    const gatewayKey = env.WHATSAPP_FREE_GATEWAY_KEY?.trim();
    const targetPath = gatewayBase.includes('/sendText') || gatewayBase.includes('/message/')
      ? gatewayBase
      : `${gatewayBase}/api/sendText`;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (gatewayKey) {
        headers['X-Api-Key'] = gatewayKey;
        headers['apikey'] = gatewayKey;
        headers['Authorization'] = `Bearer ${gatewayKey}`;
      }
      const res = await doFetch(targetPath, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          session: env.WHATSAPP_FREE_GATEWAY_SESSION?.trim() || 'default',
          chatId: `${intlNoPlus}@c.us`,
          number: intlNoPlus,
          phone: `+${intlNoPlus}`,
          text: bodyText,
          message: bodyText,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return {
          deliveryMode: 'free_gateway',
          providerLabelAr: 'بوابة واتساب المجانية الذاتية',
        };
      }
    } catch {
      // Fall through cleanly without logging credentials
    }
  }

  // 2. TextMeBot Free WhatsApp API
  const textMeBotKey = env.TEXTMEBOT_API_KEY?.trim();
  if (textMeBotKey) {
    try {
      const url = `https://api.textmebot.com/send.php?recipient=${encodeURIComponent(
        `+${intlNoPlus}`
      )}&apikey=${encodeURIComponent(textMeBotKey)}&text=${encodeURIComponent(
        bodyText
      )}`;
      const res = await doFetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return {
          deliveryMode: 'textmebot',
          providerLabelAr: 'TextMeBot واتساب المجاني',
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 3. CallMeBot Free WhatsApp API
  const callMeBotKey = env.CALLMEBOT_API_KEY?.trim();
  if (callMeBotKey) {
    try {
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
        `+${intlNoPlus}`
      )}&text=${encodeURIComponent(bodyText)}&apikey=${encodeURIComponent(
        callMeBotKey
      )}`;
      const res = await doFetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return {
          deliveryMode: 'callmebot',
          providerLabelAr: 'CallMeBot واتساب المجاني',
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 4. Meta WhatsApp Cloud API (Free 1,000 service conversations/month tier)
  const cloudToken = env.WHATSAPP_CLOUD_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  if (cloudToken && phoneNumberId) {
    try {
      const res = await doFetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: intlNoPlus,
            type: 'text',
            text: { body: bodyText },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (res.ok) {
        return {
          deliveryMode: 'cloud_api',
          providerLabelAr: 'WhatsApp Cloud API',
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  // Optional Free Admin Telegram Alert when falling back to whatsapp_link (NEVER includes OTP code!)
  const telegramToken = env.TELEGRAM_BOT_TOKEN?.trim();
  const adminChatId = env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  if (telegramToken && adminChatId) {
    const safeAlert = `طلب تحقق واتساب جديد في كنز اليمن\nالاسم: ${params.userName}\nالجوال: ${normalizeYemeniPhone(params.phone)}\nالمرجع: ${params.challengeId}\nالغرض: ${params.purpose}`;
    try {
      await doFetch(
        `https://api.telegram.org/bot${encodeURIComponent(telegramToken)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: adminChatId,
            text: safeAlert,
          }),
          signal: AbortSignal.timeout(5000),
        }
      );
    } catch {
      // Ignore optional admin alert error
    }
  }

  return {
    deliveryMode: 'whatsapp_link',
    providerLabelAr: 'رابط التحقق المباشر عبر واتساب',
  };
}

export async function sendTelegramBotMessage(params: {
  botToken: string;
  chatId: number | string;
  text: string;
  requestContactButton?: boolean;
  removeKeyboard?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const doFetch = params.fetchImpl || fetch;
  try {
    const payload: Record<string, unknown> = {
      chat_id: params.chatId,
      text: params.text,
    };
    if (params.requestContactButton) {
      payload.reply_markup = {
        keyboard: [
          [
            {
              text: '📱 مشاركة رقم هاتفي لتأكيد الحساب مجاناً',
              request_contact: true,
            },
          ],
        ],
        resize_keyboard: true,
        one_time_keyboard: true,
      };
    } else if (params.removeKeyboard) {
      payload.reply_markup = { remove_keyboard: true };
    }

    const res = await doFetch(
      `https://api.telegram.org/bot${encodeURIComponent(params.botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function dispatchOrderOtpNotification(params: {
  phone: string;
  recipientName: string;
  trackingCode: string;
  otpType: 'pickup_otp' | 'delivery_otp' | 'high_value_confirm';
  pinCode: string;
  trackingUrl?: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{ dispatched: boolean; channel: string; whatsappLink: string }> {
  const intlNoPlus = formatInternationalYemenNumber(params.phone);
  const trackPart = params.trackingUrl ? `\nرابط التتبع الحي: ${params.trackingUrl}` : '';
  const messageText =
    params.otpType === 'pickup_otp'
      ? `مرحباً ${params.recipientName} في كنز اليمن. رمز تسليم الطلب ${params.trackingCode} للكابتن (Pickup OTP): ${params.pinCode}.${trackPart}`
      : params.otpType === 'high_value_confirm'
        ? `تأكيد طلب مرتفع القيمة (${params.trackingCode}) في كنز اليمن. رمز التأكيد الخاص بك: ${params.pinCode}.${trackPart}`
        : `مرحباً ${params.recipientName}، طلبك (${params.trackingCode}) في الطريق إليك من كنز اليمن. رمز استلام الطلب (Delivery OTP) يُسلّم للكابتن بعد فحص طلبك: ${params.pinCode}.${trackPart}`;

  const whatsappLink = `https://wa.me/${intlNoPlus}?text=${encodeURIComponent(messageText)}`;
  const env = params.env || process.env;
  const doFetch = params.fetchImpl || fetch;

  const gatewayBase = validateFreeGatewayUrl(env.WHATSAPP_FREE_GATEWAY_URL);
  if (gatewayBase && intlNoPlus) {
    try {
      const res = await doFetch(`${gatewayBase}/api/sendText`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(env.WHATSAPP_FREE_GATEWAY_KEY?.trim()
            ? { 'X-Api-Key': env.WHATSAPP_FREE_GATEWAY_KEY.trim() }
            : {}),
        },
        body: JSON.stringify({
          chatId: `${intlNoPlus}@c.us`,
          text: messageText,
          session: env.WHATSAPP_FREE_GATEWAY_SESSION?.trim() || 'default',
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        return { dispatched: true, channel: 'free_gateway', whatsappLink };
      }
    } catch {
      // Fall through cleanly
    }
  }

  const cloudToken = env.WHATSAPP_CLOUD_TOKEN?.trim();
  const cloudPhoneId = env.WHATSAPP_CLOUD_PHONE_NUMBER_ID?.trim();
  if (cloudToken && cloudPhoneId && intlNoPlus) {
    try {
      const res = await doFetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(cloudPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: intlNoPlus,
            type: 'text',
            text: { body: messageText },
          }),
          signal: AbortSignal.timeout(5000),
        }
      );
      if (res.ok) {
        return { dispatched: true, channel: 'cloud_api', whatsappLink };
      }
    } catch {
      // Fall through cleanly
    }
  }

  return { dispatched: false, channel: 'whatsapp_link', whatsappLink };
}
