export interface SavedLoginRecord {
  identifier: string;
  rememberMe: boolean;
  savedAt: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export const SAVED_LOGIN_STORAGE_KEY = 'wasla_saved_identifier_v2';
const LEGACY_SAVED_LOGIN_KEY = 'wasla_saved_login_v1';

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function purgeLegacySavedCredentials(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(LEGACY_SAVED_LOGIN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadSavedLogin(
  storage: StorageLike | null = getDefaultStorage()
): SavedLoginRecord | null {
  if (!storage) return null;
  purgeLegacySavedCredentials(storage);
  try {
    const raw = storage.getItem(SAVED_LOGIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLoginRecord>;
    if (
      !parsed ||
      !parsed.rememberMe ||
      typeof parsed.identifier !== 'string' ||
      !parsed.identifier.trim()
    ) {
      return null;
    }
    return {
      identifier: parsed.identifier.trim(),
      rememberMe: true,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveSavedLogin(
  params: {
    identifier: string;
    rememberMe: boolean;
  },
  storage: StorageLike | null = getDefaultStorage()
): SavedLoginRecord | null {
  if (!storage) return null;
  purgeLegacySavedCredentials(storage);
  if (!params.rememberMe || !params.identifier.trim()) {
    try {
      storage.removeItem(SAVED_LOGIN_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    return null;
  }
  const record: SavedLoginRecord = {
    identifier: params.identifier.trim(),
    rememberMe: true,
    savedAt: new Date().toISOString(),
  };
  try {
    storage.setItem(SAVED_LOGIN_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
  return record;
}

export function clearSavedLogin(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(SAVED_LOGIN_STORAGE_KEY);
    storage.removeItem(LEGACY_SAVED_LOGIN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isValidGeoCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}
