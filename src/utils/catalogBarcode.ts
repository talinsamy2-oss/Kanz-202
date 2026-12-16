import type {
  BarcodeCatalogItem,
  ProductItem,
  UserRole,
} from '../types/platform';

export function normalizeBarcode(raw: string | undefined | null): string {
  return (raw || '').trim().replace(/\s+/g, '');
}

/**
 * Validates that a decoded barcode/QR string contains actionable non-empty content
 * (filters noise/whitespace-only reads from live camera frames).
 */
export function isActionableBarcodeValue(raw: string | undefined | null): boolean {
  const clean = normalizeBarcode(raw);
  if (clean.length < 2 || clean.length > 256) return false;
  return /[\p{L}\p{N}]/u.test(clean);
}

/**
 * Rapid-scan cooldown dedupe helper: prevents consecutive live camera frames from
 * firing duplicate scans of the exact same code within `cooldownMs`, while allowing
 * another code immediately or the same code again after the cooldown expires.
 */
export function shouldAcceptRapidScan(params: {
  code: string;
  lastCode: string;
  lastScannedAt: number;
  now: number;
  cooldownMs?: number;
}): boolean {
  const clean = normalizeBarcode(params.code);
  if (!isActionableBarcodeValue(clean)) return false;
  const cooldown = params.cooldownMs ?? 1500;
  if (
    params.lastCode &&
    clean === params.lastCode &&
    params.now - params.lastScannedAt < cooldown
  ) {
    return false;
  }
  return true;
}

export function lookupBarcodeInCatalog(
  code: string,
  catalog: BarcodeCatalogItem[],
  products: ProductItem[] = []
): BarcodeCatalogItem | null {
  const clean = normalizeBarcode(code);
  if (!clean) return null;

  const fromCatalog = catalog.find(
    (entry) => normalizeBarcode(entry.barcode) === clean
  );
  if (fromCatalog) return fromCatalog;

  const fromProducts = products.find(
    (p) => normalizeBarcode(p.barcode) === clean
  );
  if (fromProducts) {
    return {
      barcode: clean,
      title: fromProducts.title,
      description: fromProducts.description,
      defaultPrice: fromProducts.price,
      unitLabel: fromProducts.baseUnit || fromProducts.unitLabel,
      category: fromProducts.category,
      subCategory: fromProducts.subCategory,
      categoryId: fromProducts.categoryId,
      subCategoryId: fromProducts.subCategoryId,
      image: fromProducts.image,
      videoUrl: fromProducts.videoUrl,
      updatedAt: new Date().toISOString(),
    };
  }
  return null;
}

export function upsertBarcodeCatalogItem(
  catalog: BarcodeCatalogItem[],
  entry: Omit<BarcodeCatalogItem, 'updatedAt'>
): BarcodeCatalogItem[] {
  const cleanCode = normalizeBarcode(entry.barcode);
  if (!cleanCode) return catalog;
  const nextItem: BarcodeCatalogItem = {
    ...entry,
    barcode: cleanCode,
    updatedAt: new Date().toISOString(),
  };
  const idx = catalog.findIndex(
    (item) => normalizeBarcode(item.barcode) === cleanCode
  );
  if (idx >= 0) {
    const copy = [...catalog];
    copy[idx] = nextItem;
    return copy;
  }
  return [nextItem, ...catalog];
}

export function validateDriverRegistrationDocs(params: {
  role: UserRole;
  nationalIdPhoto?: string;
  vehicleDocsPhoto?: string;
}): { valid: boolean; error?: string } {
  if (params.role !== 'driver') {
    return { valid: true };
  }
  const hasId =
    typeof params.nationalIdPhoto === 'string' &&
    params.nationalIdPhoto.trim().length > 10;
  const hasVehicle =
    typeof params.vehicleDocsPhoto === 'string' &&
    params.vehicleDocsPhoto.trim().length > 10;

  if (!hasId) {
    return {
      valid: false,
      error: 'يرجى إرفاق صورة البطاقة الشخصية لإكمال تسجيل السائق.',
    };
  }
  if (!hasVehicle) {
    return {
      valid: false,
      error: 'يرجى إرفاق صورة أوراق المركبة لإكمال تسجيل السائق.',
    };
  }
  return { valid: true };
}
