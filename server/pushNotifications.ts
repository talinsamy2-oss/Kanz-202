import fs from 'fs';
import path from 'path';
import * as webPush from 'web-push';
import type { PlatformPushSubscription } from '../src/types/platform';

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  section?: string;
  storeId?: string;
  productId?: string;
  orderId?: string;
}

interface StoredVapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

let configuredFingerprint = '';
let cachedAutoKeys: StoredVapidKeys | null = null;

function resolveOrGenerateVapidKeys(keysFilePath?: string): StoredVapidKeys | null {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const envSubject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@kanz-yemen.app';

  if (envPublic && envPrivate) {
    return {
      publicKey: envPublic,
      privateKey: envPrivate,
      subject: envSubject,
    };
  }

  if (cachedAutoKeys) return cachedAutoKeys;

  const targetFile =
    keysFilePath || path.resolve(process.cwd(), 'data', 'vapid-keys.json');
  try {
    if (fs.existsSync(targetFile)) {
      const parsed = JSON.parse(
        fs.readFileSync(targetFile, 'utf-8')
      ) as Partial<StoredVapidKeys>;
      if (parsed.publicKey && parsed.privateKey) {
        cachedAutoKeys = {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: parsed.subject || envSubject,
        };
        return cachedAutoKeys;
      }
    }
  } catch {
    // Regenerate keys if stored file is unreadable
  }

  try {
    const generated = webPush.generateVAPIDKeys();
    const record: StoredVapidKeys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject: envSubject,
    };
    const dir = path.dirname(targetFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(targetFile, JSON.stringify(record, null, 2), 'utf-8');
    cachedAutoKeys = record;
    return record;
  } catch (error) {
    console.warn('Could not initialize auto VAPID keys:', error);
    return null;
  }
}

function getConfiguredPublicKey(keysFilePath?: string): string | null {
  const keys = resolveOrGenerateVapidKeys(keysFilePath);
  if (!keys) return null;

  const fingerprint = `${keys.publicKey}:${keys.privateKey}:${keys.subject}`;
  if (configuredFingerprint !== fingerprint) {
    try {
      webPush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
      configuredFingerprint = fingerprint;
    } catch (error) {
      console.error('Invalid Web Push VAPID configuration:', error);
      return null;
    }
  }
  return keys.publicKey;
}

export function getWebPushPublicKey(keysFilePath?: string): string | null {
  return getConfiguredPublicKey(keysFilePath);
}

export async function sendWebPushNotification(
  subscriptions: PlatformPushSubscription[],
  payload: WebPushPayload,
  keysFilePath?: string
): Promise<string[]> {
  if (!getConfiguredPublicKey(keysFilePath) || subscriptions.length === 0) {
    return [];
  }

  const expiredEndpoints: string[] = [];
  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await webPush.sendNotification(subscription, JSON.stringify(payload), {
          TTL: 60 * 60 * 24,
        });
      } catch (error) {
        const statusCode =
          typeof error === 'object' && error !== null && 'statusCode' in error
            ? Number((error as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(subscription.endpoint);
        }
      }
    })
  );
  return expiredEndpoints;
}
