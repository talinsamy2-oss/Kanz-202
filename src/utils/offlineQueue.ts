export type OfflineActionType =
  | 'DELIVERY_OTP_VERIFY'
  | 'PICKUP_OTP_VERIFY'
  | 'ORDER_CREATE'
  | 'CART_DRAFT';

export interface OfflineActionItem {
  id: string;
  operationId: string;
  type: OfflineActionType;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

const OFFLINE_QUEUE_STORAGE_KEY = 'kanz_offline_sync_queue_v1';

export function readOfflineQueue(storage?: Pick<Storage, 'getItem'>): OfflineActionItem[] {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return [];
  try {
    const raw = store.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineQueue(
  items: OfflineActionItem[],
  storage?: Pick<Storage, 'setItem'>
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota exceeded
  }
}

export function enqueueOfflineAction(
  action: Omit<OfflineActionItem, 'id' | 'operationId' | 'createdAt' | 'attempts'> & {
    operationId?: string;
  },
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): OfflineActionItem {
  const existing = readOfflineQueue(storage);
  const opId =
    action.operationId?.trim() ||
    `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const existingDuplicate = existing.find((item) => item.operationId === opId);
  if (existingDuplicate) {
    return existingDuplicate;
  }

  const nextItem: OfflineActionItem = {
    id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    operationId: opId,
    type: action.type,
    endpoint: action.endpoint,
    method: action.method,
    payload: {
      ...action.payload,
      operationId: opId,
    },
    createdAt: new Date().toISOString(),
    attempts: 0,
  };

  writeOfflineQueue([...existing, nextItem], storage);
  return nextItem;
}

export function removeOfflineAction(
  id: string,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): OfflineActionItem[] {
  const current = readOfflineQueue(storage);
  const filtered = current.filter((item) => item.id !== id);
  writeOfflineQueue(filtered, storage);
  return filtered;
}

export async function flushOfflineActionQueue(params: {
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
}): Promise<{
  flushedCount: number;
  remainingCount: number;
  failedIds: string[];
}> {
  const doFetch = params.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!doFetch) {
    const q = readOfflineQueue(params.storage);
    return { flushedCount: 0, remainingCount: q.length, failedIds: [] };
  }

  const queue = readOfflineQueue(params.storage);
  if (queue.length === 0) {
    return { flushedCount: 0, remainingCount: 0, failedIds: [] };
  }

  const remaining: OfflineActionItem[] = [];
  const failedIds: string[] = [];
  let flushedCount = 0;

  for (const item of queue) {
    try {
      const res = await doFetch(item.endpoint, {
        method: item.method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': item.operationId,
          ...(params.headers || {}),
        },
        body: JSON.stringify(item.payload),
      });

      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        // Server either succeeded or returned deterministic client error (e.g. already delivered / invalid state)
        flushedCount += 1;
      } else {
        remaining.push({
          ...item,
          attempts: item.attempts + 1,
          lastError: `HTTP ${res.status}`,
        });
        failedIds.push(item.id);
      }
    } catch (err) {
      remaining.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: err instanceof Error ? err.message : 'Network error',
      });
      failedIds.push(item.id);
    }
  }

  writeOfflineQueue(remaining, params.storage);
  return {
    flushedCount,
    remainingCount: remaining.length,
    failedIds,
  };
}
