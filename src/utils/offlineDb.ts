export interface CachedSnapshotRecord<T = unknown> {
  key: string;
  data: T;
  updatedAt: string;
  maxAgeMs: number;
}

export interface OfflineMutationRecord {
  operationId: string;
  actionType: string;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'PUT';
  payload: Record<string, unknown>;
  status: 'pending' | 'syncing' | 'conflict' | 'failed' | 'synced';
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

const DB_NAME = 'kanz_al_yemen_offline_v1';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const QUEUE_STORE = 'mutation_queue';

const memorySnapshots = new Map<string, CachedSnapshotRecord>();
const memoryQueue = new Map<string, OfflineMutationRecord>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        const store = db.createObjectStore(QUEUE_STORE, { keyPath: 'operationId' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('IndexedDB open failed'));
    };
  });
  return dbPromise;
}

export async function putOfflineSnapshot<T>(
  key: string,
  data: T,
  maxAgeMs = 24 * 3600 * 1000
): Promise<void> {
  const record: CachedSnapshotRecord<T> = {
    key,
    data,
    updatedAt: new Date().toISOString(),
    maxAgeMs,
  };
  if (!hasIndexedDb()) {
    memorySnapshots.set(key, record);
    return;
  }
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    memorySnapshots.set(key, record);
  }
}

export async function getOfflineSnapshot<T>(
  key: string
): Promise<{ data: T; isStale: boolean; updatedAt: string } | null> {
  let record: CachedSnapshotRecord<T> | undefined;
  if (!hasIndexedDb()) {
    record = memorySnapshots.get(key) as CachedSnapshotRecord<T> | undefined;
  } else {
    try {
      const db = await openOfflineDb();
      record = await new Promise<CachedSnapshotRecord<T> | undefined>((resolve, reject) => {
        const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
        const req = tx.objectStore(SNAPSHOT_STORE).get(key);
        req.onsuccess = () => resolve(req.result as CachedSnapshotRecord<T> | undefined);
        req.onerror = () => reject(req.error);
      });
    } catch {
      record = memorySnapshots.get(key) as CachedSnapshotRecord<T> | undefined;
    }
  }
  if (!record) return null;
  const ageMs = Date.now() - Date.parse(record.updatedAt);
  return {
    data: record.data,
    isStale: !Number.isFinite(ageMs) || ageMs > record.maxAgeMs,
    updatedAt: record.updatedAt,
  };
}

export async function enqueueOfflineMutation(
  input: Omit<OfflineMutationRecord, 'status' | 'attempts' | 'createdAt' | 'updatedAt' | 'operationId'> & {
    operationId?: string;
  }
): Promise<OfflineMutationRecord> {
  const now = new Date().toISOString();
  const operationId =
    input.operationId?.trim() ||
    `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const record: OfflineMutationRecord = {
    operationId,
    actionType: input.actionType,
    endpoint: input.endpoint,
    method: input.method,
    payload: { ...input.payload, operationId },
    status: 'pending',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  };

  if (!hasIndexedDb()) {
    if (!memoryQueue.has(operationId)) {
      memoryQueue.set(operationId, record);
    }
    return memoryQueue.get(operationId)!;
  }

  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE);
      const getReq = store.get(operationId);
      getReq.onsuccess = () => {
        if (!getReq.result) {
          store.put(record);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    memoryQueue.set(operationId, record);
  }
  return record;
}

export async function listPendingOfflineMutations(): Promise<OfflineMutationRecord[]> {
  let items: OfflineMutationRecord[] = [];
  if (!hasIndexedDb()) {
    items = Array.from(memoryQueue.values());
  } else {
    try {
      const db = await openOfflineDb();
      items = await new Promise<OfflineMutationRecord[]>((resolve, reject) => {
        const tx = db.transaction(QUEUE_STORE, 'readonly');
        const req = tx.objectStore(QUEUE_STORE).getAll();
        req.onsuccess = () => resolve((req.result as OfflineMutationRecord[]) || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      items = Array.from(memoryQueue.values());
    }
  }
  return items
    .filter((i) => i.status === 'pending' || i.status === 'failed')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function markOfflineMutationStatus(
  operationId: string,
  status: OfflineMutationRecord['status'],
  lastError?: string
): Promise<void> {
  const now = new Date().toISOString();
  if (!hasIndexedDb()) {
    const existing = memoryQueue.get(operationId);
    if (existing) {
      if (status === 'synced') {
        memoryQueue.delete(operationId);
      } else {
        memoryQueue.set(operationId, {
          ...existing,
          status,
          attempts: status === 'failed' ? existing.attempts + 1 : existing.attempts,
          lastError,
          updatedAt: now,
        });
      }
    }
    return;
  }

  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE);
      if (status === 'synced') {
        store.delete(operationId);
      } else {
        const getReq = store.get(operationId);
        getReq.onsuccess = () => {
          const current = getReq.result as OfflineMutationRecord | undefined;
          if (!current) return;
          store.put({
            ...current,
            status,
            attempts: status === 'failed' ? current.attempts + 1 : current.attempts,
            lastError,
            updatedAt: now,
          });
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage error
  }
}

export async function replayOfflineMutations(params: {
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
}): Promise<{ flushed: number; remaining: number; conflicts: number }> {
  const doFetch = params.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  const pending = await listPendingOfflineMutations();
  if (!doFetch || pending.length === 0) {
    return { flushed: 0, remaining: pending.length, conflicts: 0 };
  }

  let flushed = 0;
  let conflicts = 0;

  for (const item of pending) {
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
      if (res.ok) {
        await markOfflineMutationStatus(item.operationId, 'synced');
        flushed += 1;
      } else if (res.status === 409) {
        await markOfflineMutationStatus(item.operationId, 'conflict', 'تعارض في البيانات أو تم تنفيذ العملية سابقاً.');
        conflicts += 1;
      } else if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        await markOfflineMutationStatus(item.operationId, 'synced');
        flushed += 1;
      } else {
        await markOfflineMutationStatus(item.operationId, 'failed', `HTTP ${res.status}`);
      }
    } catch (err) {
      await markOfflineMutationStatus(
        item.operationId,
        'failed',
        err instanceof Error ? err.message : 'Network error'
      );
    }
  }

  const after = await listPendingOfflineMutations();
  return { flushed, remaining: after.length, conflicts };
}
