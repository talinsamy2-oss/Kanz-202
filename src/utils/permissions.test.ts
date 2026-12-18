import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserEnterApp,
  findUserByIdentifier,
  getDefaultPermissionsForRole,
  getVisibleOrdersForUser,
  hasPermission,
} from './permissions';
import {
  hashPassword,
  validateStrongPassword,
  verifyPassword,
} from '../../server/security';
import { normalizeYemeniPhone } from './commissionEngine';
import { INITIAL_USERS } from '../data/seedData';
import type { PlatformOrder, PlatformUser, StoreVendor } from '../types/platform';

const baseUser = (overrides: Partial<PlatformUser>): PlatformUser => ({
  id: 'u1',
  name: 'Test User',
  phone: '770338281',
  role: 'customer',
  governorate: 'أمانة العاصمة',
  district: 'السبعين',
  whatsappVerified: true,
  accountStatus: 'active',
  walletBalance: 0,
  preferredWallet: 'jaib',
  walletNumber: '770338281',
  rating: 5,
  createdAt: '2026-11-17T00:00:00Z',
  ...overrides,
});

test('Role permission separation grants strictly scoped capabilities', () => {
  const customer = baseUser({ role: 'customer' });
  const driver = baseUser({ role: 'driver' });
  const merchant = baseUser({ role: 'merchant' });
  const staff = baseUser({ role: 'staff' });
  const admin = baseUser({ role: 'admin' });

  assert.equal(hasPermission(customer, 'place_orders'), true);
  assert.equal(hasPermission(customer, 'driver_portal'), false);
  assert.equal(hasPermission(customer, 'admin_dashboard'), false);

  assert.equal(hasPermission(driver, 'driver_portal'), true);
  assert.equal(hasPermission(driver, 'merchant_portal'), false);
  assert.equal(hasPermission(driver, 'manage_commissions'), false);

  assert.equal(hasPermission(merchant, 'merchant_portal'), true);
  assert.equal(hasPermission(merchant, 'driver_portal'), false);

  assert.equal(hasPermission(staff, 'admin_dashboard'), true);
  assert.equal(hasPermission(staff, 'approve_accounts'), true);
  assert.equal(hasPermission(staff, 'manage_staff_rbac'), false);

  assert.equal(hasPermission(admin, 'manage_staff_rbac'), true);
  assert.equal(hasPermission(admin, 'manage_commissions'), true);
});

test('Suspended accounts lose all operational permissions immediately', () => {
  const suspendedDriver = baseUser({
    role: 'driver',
    accountStatus: 'suspended',
  });
  assert.equal(hasPermission(suspendedDriver, 'driver_portal'), false);
  assert.equal(hasPermission(suspendedDriver, 'edit_own_profile'), false);
});

test('Custom staff permissions override defaults cleanly', () => {
  const customStaff = baseUser({
    role: 'staff',
    permissions: ['admin_dashboard', 'manage_commissions', 'edit_own_profile'],
  });
  assert.equal(hasPermission(customStaff, 'manage_commissions'), true);
  assert.equal(hasPermission(customStaff, 'approve_accounts'), false);
  assert.ok(getDefaultPermissionsForRole('staff').includes('approve_accounts'));
});

test('Visible orders are isolated per customer, merchant, and driver', () => {
  const stores: StoreVendor[] = [
    {
      id: 'st-1',
      ownerId: 'm-1',
      name: 'Store 1',
      vendorType: 'store',
      category: 'بن',
      governorate: 'أمانة العاصمة',
      district: 'السبعين',
      description: '',
      image: '',
      rating: 5,
      deliveryMinutes: 30,
      verified: true,
      isOpen: true,
    },
  ];
  const makeOrder = (id: string, customerId: string, driverId?: string): PlatformOrder => ({
    id,
    trackingCode: id,
    customerId,
    customerName: 'C',
    customerPhone: '771111111',
    storeId: 'st-1',
    storeName: 'Store 1',
    vendorType: 'store',
    pickupGovernorate: 'أمانة العاصمة',
    pickupDistrict: 'السبعين',
    dropoffGovernorate: 'أمانة العاصمة',
    dropoffDistrict: 'معين',
    dropoffAddress: 'Street',
    coordinates: {
      pickupLat: 15.3,
      pickupLng: 44.2,
      dropoffLat: 15.31,
      dropoffLng: 44.21,
      driverProgress: 20,
    },
    items: [],
    paymentMethod: 'jaib',
    status: driverId ? 'in_transit' : 'awaiting_driver',
    driverId,
    financials: {
      orderSubtotal: 1000,
      deliveryFee: 500,
      totalCustomerPayable: 1500,
      platformCommissionRate: 8,
      deliveryCommissionRate: 15,
      platformOrderCommission: 80,
      platformDeliveryShare: 75,
      totalPlatformRevenue: 155,
      merchantNetPayout: 920,
      driverNetEarnings: 425,
    },
    settlementStatus: 'pending',
    createdAt: '2026-11-17T00:00:00Z',
    updatedAt: '2026-11-17T00:00:00Z',
  });

  const orders = [
    makeOrder('o1', 'c-1', 'd-1'),
    makeOrder('o2', 'c-2'),
    makeOrder('o3', 'c-3', 'd-2'),
  ];
  const c1 = baseUser({ id: 'c-1', role: 'customer' });
  const m1 = baseUser({ id: 'm-1', role: 'merchant' });
  const d1 = baseUser({ id: 'd-1', role: 'driver' });

  assert.equal(getVisibleOrdersForUser(c1, orders, stores).length, 1);
  assert.equal(getVisibleOrdersForUser(m1, orders, stores).length, 3);
  assert.equal(getVisibleOrdersForUser(d1, orders, stores).length, 2);
});

test('Unauthenticated and pending_approval accounts are blocked from entry and permissions', () => {
  assert.equal(canUserEnterApp(null).allowed, false);
  assert.equal(canUserEnterApp(null).reason, 'unauthenticated');
  assert.equal(hasPermission(null, 'view_storefront'), false);

  const pendingUser = baseUser({ accountStatus: 'pending_approval', role: 'merchant' });
  assert.equal(canUserEnterApp(pendingUser).allowed, false);
  assert.equal(canUserEnterApp(pendingUser).reason, 'pending_approval');
  assert.equal(hasPermission(pendingUser, 'merchant_portal'), false);

  const activeUser = baseUser({ accountStatus: 'active', role: 'merchant' });
  assert.equal(canUserEnterApp(activeUser).allowed, true);
  assert.equal(hasPermission(activeUser, 'merchant_portal'), true);
});

test('Admin roleEntryOverrides customize permissions granted on login and registration', () => {
  const overrides = {
    customer: ['view_storefront', 'track_orders'] as const,
  };
  const perms = getDefaultPermissionsForRole('customer', {
    customer: [...overrides.customer],
  });
  assert.equal(perms.includes('view_storefront'), true);
  assert.equal(perms.includes('place_orders'), false);
});

test('Seeded dummy admin resolves by username, phone, or email without plaintext password in seedData', () => {
  const byUsername = findUserByIdentifier(
    INITIAL_USERS,
    'admin.demo',
    normalizeYemeniPhone
  );
  assert.ok(byUsername);
  assert.equal(byUsername.id, 'usr-admin-1');
  assert.equal(byUsername.role, 'admin');
  assert.equal(byUsername.password, undefined);

  const byUpper = findUserByIdentifier(
    INITIAL_USERS,
    'ADMIN.DEMO',
    normalizeYemeniPhone
  );
  assert.equal(byUpper?.id, 'usr-admin-1');

  const byPhone = findUserByIdentifier(
    INITIAL_USERS,
    '967770338281',
    normalizeYemeniPhone
  );
  assert.equal(byPhone?.id, 'usr-admin-1');
});

test('Server password hashing uses salted scrypt and enforces minimum 8-char strong passwords', () => {
  assert.equal(validateStrongPassword('123456').valid, false);
  assert.equal(validateStrongPassword('short').valid, false);
  assert.equal(validateStrongPassword('WaslaStrong#2026').valid, true);

  const hash = hashPassword('WaslaStrong#2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('WaslaStrong#2026', hash), true);
  assert.equal(verifyPassword('WrongPass#2026', hash), false);
  assert.equal(verifyPassword('', hash), false);
});

test('Default role entry permissions route each role strictly to its dedicated portal', () => {
  const customerPerms = getDefaultPermissionsForRole('customer');
  assert.equal(customerPerms.includes('view_storefront'), true);
  assert.equal(customerPerms.includes('driver_portal'), false);
  assert.equal(customerPerms.includes('merchant_portal'), false);
  assert.equal(customerPerms.includes('manage_merchant_categories'), false);

  const driverPerms = getDefaultPermissionsForRole('driver');
  assert.equal(driverPerms.includes('driver_portal'), true);
  assert.equal(driverPerms.includes('view_storefront'), false);
  assert.equal(driverPerms.includes('manage_merchant_categories'), false);

  const merchantPerms = getDefaultPermissionsForRole('merchant');
  assert.equal(merchantPerms.includes('merchant_portal'), true);
  assert.equal(merchantPerms.includes('manage_merchant_categories'), true);
  assert.equal(merchantPerms.includes('view_storefront'), false);

  const craftsmanPerms = getDefaultPermissionsForRole('craftsman');
  assert.equal(craftsmanPerms.includes('craftsman_portal'), true);
  assert.equal(craftsmanPerms.includes('merchant_portal'), true);
  assert.equal(craftsmanPerms.includes('manage_merchant_categories'), true);
  assert.equal(craftsmanPerms.includes('track_orders'), true);

  const adminPerms = getDefaultPermissionsForRole('admin');
  assert.equal(adminPerms.includes('admin_dashboard'), true);
  assert.equal(adminPerms.includes('craftsman_portal'), true);
  assert.equal(adminPerms.includes('manage_staff_rbac'), true);
  assert.equal(adminPerms.includes('manage_merchant_categories'), true);
});

