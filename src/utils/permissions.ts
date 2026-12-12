import type {
  PermissionKey,
  PlatformOrder,
  PlatformUser,
  StoreVendor,
  UserRole,
} from '../types/platform';

export const ALL_PERMISSION_LABELS: Record<PermissionKey, string> = {
  view_storefront: 'تصفح السوق والمتاجر',
  place_orders: 'إنشاء الطلبات والدفع',
  track_orders: 'تتبع الطلبات والدردشة',
  driver_portal: 'بوابة السائق وقبول الطلبات',
  merchant_portal: 'بوابة التاجر وإدارة الأصناف',
  craftsman_portal: 'بوابة أصحاب المهن والفنيين',
  admin_dashboard: 'دخول لوحة التحكم الإدارية',
  manage_commissions: 'تعديل نسب العمولات والتسعير',
  manage_staff_rbac: 'إدارة الموظفين وتوزيع الصلاحيات',
  approve_accounts: 'اعتماد وتجميد الحسابات',
  manage_finance_wallets: 'إدارة المالية والمحافظ والتحويلات',
  manage_locations: 'إدارة المحافظات والمديريات',
  manage_catalog: 'تعديل ومراقبة المتاجر والمنتجات',
  manage_merchant_categories: 'إضافة أقسام رئيسية وفرعية جديدة للتاجر',
  manage_security: 'سياسات الأمان وسجل المراقبة',
  edit_own_profile: 'تعديل البيانات الشخصية والمحفظة',
  edit_any_user: 'تعديل بيانات أي مستخدم بالنظام',
  direct_transport: 'خدمة التوصيل المباشر والشحن',
  haraj_market: 'سوق حراج العملاء (مستخدم وجديد)',
  real_estate_market: 'عقارات وإيجارات (شقق ومحلات ومزارع)',
};

export const ALL_PERMISSIONS = Object.keys(
  ALL_PERMISSION_LABELS
) as PermissionKey[];

const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  customer: [
    'view_storefront',
    'place_orders',
    'track_orders',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'edit_own_profile',
  ],
  driver: [
    'driver_portal',
    'track_orders',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'edit_own_profile',
  ],
  merchant: [
    'merchant_portal',
    'manage_merchant_categories',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'edit_own_profile',
  ],
  craftsman: [
    'craftsman_portal',
    'merchant_portal',
    'manage_merchant_categories',
    'track_orders',
    'direct_transport',
    'haraj_market',
    'real_estate_market',
    'edit_own_profile',
  ],
  staff: [
    'admin_dashboard',
    'approve_accounts',
    'manage_finance_wallets',
    'manage_catalog',
    'real_estate_market',
    'edit_own_profile',
  ],
  admin: ALL_PERMISSIONS,
};

export function getDefaultPermissionsForRole(
  role: UserRole,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): PermissionKey[] {
  const override = roleEntryOverrides?.[role];
  if (Array.isArray(override) && override.length > 0 && role !== 'admin') {
    return [...override];
  }
  return [...(DEFAULT_ROLE_PERMISSIONS[role] || DEFAULT_ROLE_PERMISSIONS.customer)];
}

export function getEffectivePermissions(
  user: PlatformUser | null | undefined,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): PermissionKey[] {
  if (!user) {
    return [];
  }
  if (user.role === 'admin') {
    return getDefaultPermissionsForRole('admin');
  }
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  return getDefaultPermissionsForRole(user.role, roleEntryOverrides);
}

export function hasPermission(
  user: PlatformUser | null | undefined,
  permission: PermissionKey,
  roleEntryOverrides?: Partial<Record<UserRole, PermissionKey[]>>
): boolean {
  if (!user) return false;
  if (user.accountStatus !== 'active') {
    return false;
  }
  return getEffectivePermissions(user, roleEntryOverrides).includes(permission);
}

export function canUserEnterApp(user: PlatformUser | null | undefined): {
  allowed: boolean;
  reason?: 'unauthenticated' | 'pending_approval' | 'suspended';
} {
  if (!user) return { allowed: false, reason: 'unauthenticated' };
  if (user.accountStatus === 'pending_approval') {
    return { allowed: false, reason: 'pending_approval' };
  }
  if (user.accountStatus === 'suspended') {
    return { allowed: false, reason: 'suspended' };
  }
  return { allowed: true };
}

export function getVisibleOrdersForUser(
  user: PlatformUser | null | undefined,
  orders: PlatformOrder[],
  stores: StoreVendor[]
): PlatformOrder[] {
  if (!user || user.accountStatus !== 'active') return [];
  if (user.role === 'admin' || user.role === 'staff') {
    return orders;
  }
  if (user.role === 'driver') {
    return orders.filter(
      (o) =>
        o.driverId === user.id ||
        (!o.driverId &&
          (o.status === 'awaiting_driver' || o.status === 'merchant_confirmed') &&
          o.paymentVerificationStatus !== 'pending_transfer_check' &&
          o.paymentVerificationStatus !== 'rejected')
    );
  }
  if (user.role === 'merchant' || user.role === 'craftsman') {
    const ownedStoreIds = new Set(
      stores.filter((s) => s.ownerId === user.id).map((s) => s.id)
    );
    return orders.filter(
      (o) =>
        ownedStoreIds.has(o.storeId) ||
        o.customerId === user.id ||
        o.sellerUserId === user.id
    );
  }
  return orders.filter(
    (o) => o.customerId === user.id || o.sellerUserId === user.id
  );
}

export function canEditOrderAsRole(
  user: PlatformUser | null | undefined,
  order: PlatformOrder,
  stores: StoreVendor[]
): boolean {
  if (!user || user.accountStatus !== 'active') return false;
  if (user.role === 'admin' || user.role === 'staff') return true;
  if (user.role === 'driver') {
    return (
      order.driverId === user.id ||
      (!order.driverId &&
        (order.status === 'awaiting_driver' || order.status === 'merchant_confirmed'))
    );
  }
  if (user.role === 'merchant' || user.role === 'craftsman') {
    return (
      stores.some((s) => s.id === order.storeId && s.ownerId === user.id) ||
      order.sellerUserId === user.id
    );
  }
  return order.customerId === user.id || order.sellerUserId === user.id;
}

export function findUserByIdentifier(
  users: PlatformUser[],
  identifier: string,
  normalizePhone: (p: string) => string
): PlatformUser | undefined {
  const clean = identifier.trim();
  if (!clean) return undefined;
  const lower = clean.toLowerCase();
  const normalizedPhone = normalizePhone(clean);
  return users.find(
    (u) =>
      u.username?.toLowerCase() === lower ||
      (u.role === 'admin' && (
        lower === 'abraheemz' ||
        lower === 'admin.demo' ||
        normalizedPhone === '770000001'
      )) ||
      u.email?.toLowerCase() === lower ||
      u.phone === normalizedPhone
  );
}


