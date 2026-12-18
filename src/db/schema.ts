import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  BusinessAuditEntry,
  BusinessContactType,
  BusinessInvoiceItem,
  BusinessInvoicePayment,
  BusinessInvoiceStatus,
  BusinessInvoiceType,
  BusinessOfferStatus,
  CraftQuoteStatus,
  DirectTransportStatus,
  DisputeStatus,
  DriverTier,
  DriverWalletStatus,
  EscrowStage,
  HarajCategory,
  HarajCondition,
  HarajListingStatus,
  HarajReportStatus,
  OrderFinancials,
  OrderItem,
  OrderStatus,
  PaymentVerificationStatus,
  PermissionKey,
  PlatformOrder,
  ProductUnitConversion,
  RealEstateCategory,
  RealEstateListingType,
  RealEstateAdStatus,
  SettlementStatus,
  StockMovementType,
  StocktakeItem,
  StoreAccountType,
  StoreBusinessSettings,
  StorePermissionKey,
  StoreStaffRole,
  TransactionStatus,
  TransportBidStatus,
  TransportPricingMode,
  TransportScope,
  TransportVehicleType,
  UserRole,
  WalletProvider,
  WalletTransaction,
  SupportedCurrencyCode,
  WholesaleOrderItem,
  WholesaleOrderStatus,
  WholesalePriceTier,
} from '../types/platform.ts';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  uid: text('uid').unique(),
  username: text('username'),
  passwordHash: text('password_hash'),
  tokenVersion: integer('token_version').notNull().default(1),
  mustResetPassword: boolean('must_reset_password').notNull().default(false),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  role: text('role').$type<UserRole>().notNull(),
  staffTitle: text('staff_title'),
  permissions: jsonb('permissions').$type<PermissionKey[]>(),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  savedAddress: text('saved_address'),
  whatsappVerified: boolean('whatsapp_verified').notNull().default(false),
  accountStatus: text('account_status')
    .$type<'active' | 'pending_approval' | 'suspended'>()
    .notNull()
    .default('pending_approval'),
  walletBalance: doublePrecision('wallet_balance').notNull().default(0),
  preferredWallet: text('preferred_wallet')
    .$type<WalletProvider>()
    .notNull()
    .default('jaib'),
  walletNumber: text('wallet_number').notNull().default(''),
  isOnline: boolean('is_online'),
  vehicleType: text('vehicle_type'),
  nationalIdPhoto: text('national_id_photo'),
  vehicleDocsPhoto: text('vehicle_docs_photo'),
  craftSpecialty: text('craft_specialty'),
  craftBio: text('craft_bio'),
  craftExperienceYears: integer('craft_experience_years'),
  craftWarrantyDays: integer('craft_warranty_days'),
  craftWorkingHours: text('craft_working_hours'),
  craftEmergencyAvailable: boolean('craft_emergency_available'),
  rating: doublePrecision('rating').notNull().default(5),
  createdAt: text('created_at').notNull(),
});

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  parentId: text('parent_id'),
  description: text('description'),
  vendorType: text('vendor_type').$type<'all' | 'store' | 'craftsman'>(),
  sortOrder: integer('sort_order').notNull().default(1),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const stores = pgTable('stores', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  vendorType: text('vendor_type').$type<'store' | 'craftsman'>().notNull(),
  category: text('category').notNull(),
  subCategory: text('sub_category'),
  categoryId: text('category_id'),
  subCategoryId: text('sub_category_id'),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  description: text('description').notNull(),
  image: text('image').notNull(),
  rating: doublePrecision('rating').notNull().default(5),
  deliveryMinutes: integer('delivery_minutes').notNull().default(30),
  verified: boolean('verified').notNull().default(true),
  isOpen: boolean('is_open').notNull().default(true),
  commissionOverridePercent: doublePrecision('commission_override_percent'),
  craftSpecialty: text('craft_specialty'),
  experienceYears: integer('experience_years'),
  warrantyDays: integer('warranty_days'),
  workingHours: text('working_hours'),
  emergencyService: boolean('emergency_service'),
  baseInspectionFee: doublePrecision('base_inspection_fee'),
  portfolioImages: jsonb('portfolio_images').$type<string[]>(),
  businessSettings: jsonb('business_settings').$type<StoreBusinessSettings>(),
  invoiceSeq: integer('invoice_seq').notNull().default(0),
  wholesaleSeq: integer('wholesale_seq').notNull().default(0),
});

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  barcode: text('barcode'),
  sku: text('sku'),
  title: text('title').notNull(),
  description: text('description').notNull(),
  price: doublePrecision('price').notNull(),
  purchasePrice: doublePrecision('purchase_price'),
  unitLabel: text('unit_label').notNull(),
  baseUnit: text('base_unit'),
  unitConversions: jsonb('unit_conversions').$type<ProductUnitConversion[]>(),
  stockQty: integer('stock_qty').default(0),
  minStock: integer('min_stock').default(5),
  supplierId: text('supplier_id'),
  trackInventory: boolean('track_inventory').default(true),
  category: text('category').notNull(),
  subCategory: text('sub_category'),
  categoryId: text('category_id'),
  subCategoryId: text('sub_category_id'),
  image: text('image').notNull(),
  videoUrl: text('video_url'),
  inStock: boolean('in_stock').notNull().default(true),
  isService: boolean('is_service'),
  estimatedDurationMinutes: integer('estimated_duration_minutes'),
  warrantyIncluded: boolean('warranty_included'),
}, (table) => [
  index('products_store_id_idx').on(table.storeId),
  index('products_category_idx').on(table.category),
  index('products_barcode_idx').on(table.barcode),
]);

export const barcodeCatalog = pgTable('barcode_catalog', {
  barcode: text('barcode').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  defaultPrice: doublePrecision('default_price').notNull(),
  unitLabel: text('unit_label').notNull(),
  category: text('category').notNull(),
  subCategory: text('sub_category'),
  categoryId: text('category_id'),
  subCategoryId: text('sub_category_id'),
  image: text('image').notNull(),
  videoUrl: text('video_url'),
  updatedAt: text('updated_at').notNull(),
});

export const orders = pgTable('orders', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  customerId: text('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  storeId: text('store_id').notNull(),
  storeName: text('store_name').notNull(),
  vendorType: text('vendor_type').$type<'store' | 'craftsman'>().notNull(),
  pickupGovernorate: text('pickup_governorate').notNull(),
  pickupDistrict: text('pickup_district').notNull(),
  dropoffGovernorate: text('dropoff_governorate').notNull(),
  dropoffDistrict: text('dropoff_district').notNull(),
  dropoffAddress: text('dropoff_address').notNull(),
  coordinates: jsonb('coordinates')
    .$type<PlatformOrder['coordinates']>()
    .notNull(),
  items: jsonb('items').$type<OrderItem[]>().notNull(),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  paymentReference: text('payment_reference'),
  paidFromWallet: boolean('paid_from_wallet'),
  customerConfirmedReceipt: boolean('customer_confirmed_receipt'),
  customerRating: integer('customer_rating'),
  status: text('status').$type<OrderStatus>().notNull(),
  driverId: text('driver_id'),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  financials: jsonb('financials').$type<OrderFinancials>().notNull(),
  settlementStatus: text('settlement_status')
    .$type<SettlementStatus>()
    .notNull(),
  escrowStage: text('escrow_stage').$type<EscrowStage>(),
  paymentVerificationStatus: text('payment_verification_status').$type<
    PaymentVerificationStatus
  >(),
  deliveryPin: text('delivery_pin'),
  pickupPin: text('pickup_pin'),
  disputeStatus: text('dispute_status').$type<DisputeStatus>(),
  disputeReason: text('dispute_reason'),
  disputeOpenedBy: text('dispute_opened_by'),
  disputeResolvedNote: text('dispute_resolved_note'),
  escrowVerifiedAt: text('escrow_verified_at'),
  escrowReleasedAt: text('escrow_released_at'),
  scheduledDate: text('scheduled_date'),
  scheduledSlot: text('scheduled_slot'),
  craftInspectionNotes: text('craft_inspection_notes'),
  sourceKind: text('source_kind').$type<PlatformOrder['sourceKind']>(),
  sellerUserId: text('seller_user_id'),
  linkedTransportId: text('linked_transport_id'),
  linkedHarajId: text('linked_haraj_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('orders_customer_id_idx').on(table.customerId),
  index('orders_store_id_idx').on(table.storeId),
  index('orders_driver_id_idx').on(table.driverId),
  index('orders_status_idx').on(table.status),
  index('orders_escrow_stage_idx').on(table.escrowStage),
]);

export const craftQuotes = pgTable('craft_quotes', {
  id: text('id').primaryKey(),
  orderId: text('order_id'),
  customerId: text('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  craftsmanUserId: text('craftsman_user_id').notNull(),
  storeId: text('store_id').notNull(),
  storeName: text('store_name').notNull(),
  serviceCategory: text('service_category').notNull(),
  problemTitle: text('problem_title').notNull(),
  problemDescription: text('problem_description').notNull(),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  address: text('address').notNull(),
  preferredDate: text('preferred_date'),
  preferredSlot: text('preferred_slot'),
  urgency: text('urgency')
    .$type<'normal' | 'urgent' | 'emergency'>()
    .notNull()
    .default('normal'),
  quotedAmount: doublePrecision('quoted_amount'),
  estimatedDurationMinutes: integer('estimated_duration_minutes'),
  warrantyDays: integer('warranty_days'),
  craftsmanNotes: text('craftsman_notes'),
  status: text('status').$type<CraftQuoteStatus>().notNull().default('pending_quote'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const favoriteStores = pgTable('favorite_stores', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  createdAt: text('created_at').notNull(),
});

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: text('id').primaryKey(),
    operationId: text('operation_id'),
    orderId: text('order_id'),
    actorUserId: text('actor_user_id'),
    targetUserId: text('target_user_id'),
    fromUser: text('from_user').notNull(),
    toUser: text('to_user').notNull(),
    walletProvider: text('wallet_provider').$type<WalletProvider>().notNull(),
    referenceCode: text('reference_code').notNull(),
    amount: doublePrecision('amount').notNull(),
    txType: text('tx_type').$type<WalletTransaction['txType']>().notNull(),
    status: text('status').$type<TransactionStatus>().notNull(),
    note: text('note'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('wallet_transactions_operation_id_idx').on(table.operationId),
    index('wallet_transactions_order_id_idx').on(table.orderId),
    index('wallet_transactions_status_idx').on(table.status),
  ]
);

export const chatMessages = pgTable('chat_messages', {
  id: text('id').primaryKey(),
  orderId: text('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: text('sender_id').notNull(),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').$type<UserRole>().notNull(),
  text: text('text').notNull(),
  createdAt: text('created_at').notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').$type<UserRole>().notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  severity: text('severity').$type<'info' | 'warning' | 'critical'>().notNull(),
  createdAt: text('created_at').notNull(),
});

export const otpChallenges = pgTable('otp_challenges', {
  phone: text('phone').primaryKey(),
  codeHash: text('code_hash').notNull(),
  role: text('role').$type<UserRole>().notNull(),
  name: text('name').notNull(),
  purpose: text('purpose').$type<'register' | 'reset' | 'login'>().notNull(),
  challengeId: text('challenge_id').notNull().unique(),
  deliveryMode: text('delivery_mode').notNull(),
  whatsappMessageDispatched: boolean('whatsapp_message_dispatched').notNull().default(false),
  whatsappDispatchedAt: text('whatsapp_dispatched_at'),
  telegramChatId: text('telegram_chat_id'),
  expiresAt: integer('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  verified: boolean('verified').notNull().default(false),
  createdAt: text('created_at').notNull(),
});

export const governorates = pgTable('governorates', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull(),
  baseDeliveryFee: doublePrecision('base_delivery_fee').notNull(),
  active: boolean('active').notNull().default(true),
  districts: jsonb('districts').$type<string[]>().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

// ==========================================
// «كنز أعمال» & «لوحة تحكم مدير المتجر» Tables
// ==========================================

export const storeMembers = pgTable('store_members', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  userId: text('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  userName: text('user_name').notNull(),
  userPhone: text('user_phone').notNull(),
  storeRole: text('store_role').$type<StoreStaffRole>().notNull(),
  permissions: jsonb('permissions').$type<StorePermissionKey[]>().notNull(),
  active: boolean('active').notNull().default(true),
  addedByUserId: text('added_by_user_id').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: text('id').primaryKey(),
    storeId: text('store_id')
      .references(() => stores.id, { onDelete: 'cascade' })
      .notNull(),
    productId: text('product_id').notNull(),
    productTitle: text('product_title').notNull(),
    movementType: text('movement_type').$type<StockMovementType>().notNull(),
    qtyDelta: integer('qty_delta').notNull(),
    qtyBefore: integer('qty_before').notNull(),
    qtyAfter: integer('qty_after').notNull(),
    unitName: text('unit_name').notNull(),
    unitQty: integer('unit_qty').notNull(),
    conversionFactor: integer('conversion_factor').notNull().default(1),
    unitCost: doublePrecision('unit_cost'),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    reason: text('reason'),
    operationId: text('operation_id'),
    createdByUserId: text('created_by_user_id').notNull(),
    createdByName: text('created_by_name').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('stock_movements_operation_id_idx').on(table.operationId),
  ]
);

export const businessContacts = pgTable('business_contacts', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  contactType: text('contact_type').$type<BusinessContactType>().notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  companyName: text('company_name'),
  address: text('address'),
  taxNumber: text('tax_number'),
  creditLimit: doublePrecision('credit_limit'),
  receivableBalance: doublePrecision('receivable_balance').notNull().default(0),
  payableBalance: doublePrecision('payable_balance').notNull().default(0),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const businessInvoices = pgTable('business_invoices', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  invoiceType: text('invoice_type').$type<BusinessInvoiceType>().notNull(),
  originalInvoiceId: text('original_invoice_id'),
  contactId: text('contact_id'),
  contactName: text('contact_name').notNull(),
  contactPhone: text('contact_phone'),
  items: jsonb('items').$type<BusinessInvoiceItem[]>().notNull(),
  subtotal: doublePrecision('subtotal').notNull(),
  discountTotal: doublePrecision('discount_total').notNull().default(0),
  taxRateBps: integer('tax_rate_bps').notNull().default(0),
  taxAmount: doublePrecision('tax_amount').notNull().default(0),
  extraFee: doublePrecision('extra_fee').notNull().default(0),
  grandTotal: doublePrecision('grand_total').notNull(),
  paidAmount: doublePrecision('paid_amount').notNull().default(0),
  dueAmount: doublePrecision('due_amount').notNull().default(0),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  dueDate: text('due_date'),
  status: text('status').$type<BusinessInvoiceStatus>().notNull(),
  notes: text('notes'),
  operationId: text('operation_id'),
  payments: jsonb('payments').$type<BusinessInvoicePayment[]>().notNull(),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('business_invoices_store_number_idx').on(table.storeId, table.invoiceNumber),
  uniqueIndex('business_invoices_operation_id_idx').on(table.operationId),
  index('business_invoices_store_status_idx').on(table.storeId, table.status),
]);

export const stocktakeSessions = pgTable('stocktake_sessions', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  sessionNumber: text('session_number').notNull(),
  status: text('status').$type<'draft' | 'approved' | 'cancelled'>().notNull(),
  notes: text('notes'),
  items: jsonb('items').$type<StocktakeItem[]>().notNull(),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  approvedByUserId: text('approved_by_user_id'),
  approvedByName: text('approved_by_name'),
  approvedAt: text('approved_at'),
  operationId: text('operation_id'),
  createdAt: text('created_at').notNull(),
});

export const storeAccounts = pgTable('store_accounts', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  accountType: text('account_type').$type<StoreAccountType>().notNull(),
  balance: doublePrecision('balance').notNull().default(0),
  isSystem: boolean('is_system').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const storeAccountEntries = pgTable('store_account_entries', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: text('account_id').notNull(),
  accountName: text('account_name').notNull(),
  direction: text('direction').$type<'debit' | 'credit'>().notNull(),
  amount: doublePrecision('amount').notNull(),
  sourceType: text('source_type').notNull(),
  sourceId: text('source_id').notNull(),
  description: text('description').notNull(),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  createdAt: text('created_at').notNull(),
});

export const businessExpenses = pgTable('business_expenses', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  title: text('title').notNull(),
  amount: doublePrecision('amount').notNull(),
  accountId: text('account_id').notNull(),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  referenceCode: text('reference_code'),
  expenseDate: text('expense_date').notNull(),
  notes: text('notes'),
  operationId: text('operation_id'),
  createdByUserId: text('created_by_user_id').notNull(),
  createdByName: text('created_by_name').notNull(),
  createdAt: text('created_at').notNull(),
});

export const businessOffers = pgTable('business_offers', {
  id: text('id').primaryKey(),
  storeId: text('store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  productId: text('product_id').notNull(),
  productTitle: text('product_title').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  offerPrice: doublePrecision('offer_price').notNull(),
  originalPrice: doublePrecision('original_price').notNull(),
  maxQuantity: integer('max_quantity').notNull(),
  soldQuantity: integer('sold_quantity').notNull().default(0),
  startsAt: text('starts_at').notNull(),
  endsAt: text('ends_at').notNull(),
  status: text('status').$type<BusinessOfferStatus>().notNull(),
  publishedToStorefront: boolean('published_to_storefront').notNull().default(false),
  terms: text('terms'),
  createdByUserId: text('created_by_user_id').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const wholesaleListings = pgTable('wholesale_listings', {
  id: text('id').primaryKey(),
  sellerStoreId: text('seller_store_id')
    .references(() => stores.id, { onDelete: 'cascade' })
    .notNull(),
  sellerStoreName: text('seller_store_name').notNull(),
  productId: text('product_id').notNull(),
  productTitle: text('product_title').notNull(),
  productImage: text('product_image').notNull(),
  unitName: text('unit_name').notNull(),
  conversionFactor: integer('conversion_factor').notNull().default(1),
  minOrderQty: integer('min_order_qty').notNull().default(1),
  baseWholesalePrice: doublePrecision('base_wholesale_price').notNull(),
  tiers: jsonb('tiers').$type<WholesalePriceTier[]>().notNull(),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const wholesaleOrders = pgTable('wholesale_orders', {
  id: text('id').primaryKey(),
  orderNumber: text('order_number').notNull(),
  sellerStoreId: text('seller_store_id').notNull(),
  sellerStoreName: text('seller_store_name').notNull(),
  buyerStoreId: text('buyer_store_id').notNull(),
  buyerStoreName: text('buyer_store_name').notNull(),
  buyerUserId: text('buyer_user_id').notNull(),
  items: jsonb('items').$type<WholesaleOrderItem[]>().notNull(),
  subtotal: doublePrecision('subtotal').notNull(),
  requiresDelivery: boolean('requires_delivery').notNull().default(false),
  deliveryFee: doublePrecision('delivery_fee').notNull().default(0),
  platformCommissionPercent: doublePrecision('platform_commission_percent').notNull().default(0),
  platformCommissionAmount: doublePrecision('platform_commission_amount').notNull().default(0),
  sellerNetPayout: doublePrecision('seller_net_payout').notNull(),
  buyerTotalPayable: doublePrecision('buyer_total_payable').notNull(),
  linkedPlatformOrderId: text('linked_platform_order_id'),
  status: text('status').$type<WholesaleOrderStatus>().notNull(),
  paymentNote: text('payment_note'),
  notes: text('notes'),
  operationId: text('operation_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const wholesaleMessages = pgTable('wholesale_messages', {
  id: text('id').primaryKey(),
  wholesaleOrderId: text('wholesale_order_id')
    .references(() => wholesaleOrders.id, { onDelete: 'cascade' })
    .notNull(),
  senderStoreId: text('sender_store_id').notNull(),
  senderUserId: text('sender_user_id').notNull(),
  senderName: text('sender_name').notNull(),
  text: text('text').notNull(),
  createdAt: text('created_at').notNull(),
});

export const businessAuditLogs = pgTable('business_audit_logs', {
  id: text('id').primaryKey(),
  storeId: text('store_id').notNull(),
  actorUserId: text('actor_user_id').notNull(),
  actorName: text('actor_name').notNull(),
  actorStoreRole: text('actor_store_role').$type<BusinessAuditEntry['actorStoreRole']>().notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').$type<BusinessAuditEntry['entityType']>().notNull(),
  entityId: text('entity_id').notNull(),
  summary: text('summary').notNull(),
  amountImpact: doublePrecision('amount_impact'),
  createdAt: text('created_at').notNull(),
});

export const platformDocuments = pgTable('platform_documents', {
  id: text('id').primaryKey(),
  docType: text('doc_type').$type<'invoice' | 'report' | 'statement'>().notNull(),
  docNumber: text('doc_number').notNull(),
  title: text('title').notNull(),
  issuerName: text('issuer_name').notNull(),
  recipientName: text('recipient_name'),
  recipientPhone: text('recipient_phone'),
  storeId: text('store_id'),
  orderId: text('order_id'),
  totalAmount: doublePrecision('total_amount'),
  summaryText: text('summary_text').notNull(),
  sentByUserId: text('sent_by_user_id').notNull(),
  sentByName: text('sent_by_name').notNull(),
  sentByRole: text('sent_by_role').$type<UserRole>().notNull(),
  status: text('status').$type<'sent' | 'acknowledged'>().notNull().default('sent'),
  createdAt: text('created_at').notNull(),
});

// ==========================================
// خدمة النقل المباشر وسوق حراج العملاء
// ==========================================

export const directTransportRequests = pgTable('direct_transport_requests', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  customerId: text('customer_id').notNull(),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  recipientName: text('recipient_name').notNull(),
  recipientPhone: text('recipient_phone').notNull(),
  scope: text('scope').$type<TransportScope>().notNull(),
  vehicleType: text('vehicle_type').$type<TransportVehicleType>().notNull(),
  pricingMode: text('pricing_mode').$type<TransportPricingMode>().notNull(),
  cargoTitle: text('cargo_title').notNull(),
  cargoDescription: text('cargo_description').notNull(),
  estimatedWeightKg: doublePrecision('estimated_weight_kg'),
  fragile: boolean('fragile'),
  pickupGovernorate: text('pickup_governorate').notNull(),
  pickupDistrict: text('pickup_district').notNull(),
  pickupAddress: text('pickup_address').notNull(),
  pickupLat: doublePrecision('pickup_lat'),
  pickupLng: doublePrecision('pickup_lng'),
  dropoffGovernorate: text('dropoff_governorate').notNull(),
  dropoffDistrict: text('dropoff_district').notNull(),
  dropoffAddress: text('dropoff_address').notNull(),
  dropoffLat: doublePrecision('dropoff_lat'),
  dropoffLng: doublePrecision('dropoff_lng'),
  estimatedTariff: doublePrecision('estimated_tariff').notNull(),
  customerBudget: doublePrecision('customer_budget').notNull(),
  agreedPrice: doublePrecision('agreed_price'),
  paymentMethod: text('payment_method').$type<WalletProvider>().notNull(),
  paymentReference: text('payment_reference'),
  paidFromWallet: boolean('paid_from_wallet'),
  status: text('status').$type<DirectTransportStatus>().notNull(),
  driverId: text('driver_id'),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  linkedOrderId: text('linked_order_id'),
  linkedHarajId: text('linked_haraj_id'),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const transportBids = pgTable('transport_bids', {
  id: text('id').primaryKey(),
  requestId: text('request_id')
    .references(() => directTransportRequests.id, { onDelete: 'cascade' })
    .notNull(),
  driverId: text('driver_id').notNull(),
  driverName: text('driver_name').notNull(),
  driverPhone: text('driver_phone').notNull(),
  driverRating: doublePrecision('driver_rating').notNull().default(5),
  vehicleType: text('vehicle_type').$type<TransportVehicleType>().notNull(),
  vehicleLabel: text('vehicle_label').notNull(),
  bidAmount: doublePrecision('bid_amount').notNull(),
  etaMinutes: integer('eta_minutes').notNull(),
  note: text('note'),
  status: text('status').$type<TransportBidStatus>().notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const harajListings = pgTable('haraj_listings', {
  id: text('id').primaryKey(),
  sellerId: text('seller_id').notNull(),
  sellerName: text('seller_name').notNull(),
  sellerPhone: text('seller_phone').notNull(),
  sellerRating: doublePrecision('seller_rating').notNull().default(5),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').$type<HarajCategory>().notNull(),
  condition: text('condition').$type<HarajCondition>().notNull(),
  price: doublePrecision('price').notNull(),
  negotiable: boolean('negotiable').notNull().default(true),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  address: text('address'),
  images: jsonb('images').$type<string[]>().notNull(),
  suggestedVehicle: text('suggested_vehicle').$type<TransportVehicleType>().notNull(),
  status: text('status').$type<HarajListingStatus>().notNull(),
  escrowOrderId: text('escrow_order_id'),
  viewsCount: integer('views_count').notNull().default(0),
  reportsCount: integer('reports_count').notNull().default(0),
  moderationNote: text('moderation_note'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const harajMessages = pgTable('haraj_messages', {
  id: text('id').primaryKey(),
  listingId: text('listing_id')
    .references(() => harajListings.id, { onDelete: 'cascade' })
    .notNull(),
  senderId: text('sender_id').notNull(),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').$type<UserRole>().notNull(),
  offerAmount: doublePrecision('offer_amount'),
  text: text('text').notNull(),
  createdAt: text('created_at').notNull(),
});

export const harajReports = pgTable('haraj_reports', {
  id: text('id').primaryKey(),
  listingId: text('listing_id')
    .references(() => harajListings.id, { onDelete: 'cascade' })
    .notNull(),
  listingTitle: text('listing_title').notNull(),
  reporterId: text('reporter_id').notNull(),
  reporterName: text('reporter_name').notNull(),
  reason: text('reason').notNull(),
  details: text('details'),
  status: text('status').$type<HarajReportStatus>().notNull(),
  reviewedByName: text('reviewed_by_name'),
  reviewedAt: text('reviewed_at'),
  createdAt: text('created_at').notNull(),
});

export const realEstateAds = pgTable('real_estate_ads', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull(),
  publisherId: text('publisher_id').notNull(),
  publisherName: text('publisher_name').notNull(),
  publisherPhone: text('publisher_phone').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  category: text('category').$type<RealEstateCategory>().notNull(),
  listingType: text('listing_type').$type<RealEstateListingType>().notNull(),
  price: doublePrecision('price').notNull(),
  currency: text('currency').$type<SupportedCurrencyCode>().notNull().default('YER'),
  periodLabel: text('period_label'),
  areaSquareMeters: doublePrecision('area_square_meters'),
  areaLocalMeasure: text('area_local_measure'),
  roomsCount: integer('rooms_count'),
  bathroomsCount: integer('bathrooms_count'),
  floorsCount: integer('floors_count'),
  furnishingStatus: text('furnishing_status').$type<'furnished' | 'unfurnished' | 'semi_furnished'>(),
  amenities: jsonb('amenities').$type<string[]>().notNull(),
  governorate: text('governorate').notNull(),
  district: text('district').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  images: jsonb('images').$type<string[]>().notNull(),
  videoUrl: text('video_url'),
  listingFee: doublePrecision('listing_fee').notNull(),
  feeWalletProvider: text('fee_wallet_provider').$type<WalletProvider>().notNull(),
  feePaymentReference: text('fee_payment_reference').notNull(),
  paymentReceiptPhoto: text('payment_receipt_photo'),
  durationDays: integer('duration_days').notNull().default(30),
  status: text('status').$type<RealEstateAdStatus>().notNull(),
  rejectionReason: text('rejection_reason'),
  moderationNote: text('moderation_note'),
  approvedAt: text('approved_at'),
  approvedByName: text('approved_by_name'),
  expiresAt: text('expires_at'),
  renewedCount: integer('renewed_count').notNull().default(0),
  lastRenewedAt: text('last_renewed_at'),
  viewsCount: integer('views_count').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const driverWallets = pgTable('driver_wallets', {
  driverId: text('driver_id').primaryKey().references(() => users.id),
  driverName: text('driver_name'),
  driverPhone: text('driver_phone'),
  creditLimit: doublePrecision('credit_limit').notNull().default(50000.0),
  currentCashCustody: doublePrecision('current_cash_custody').notNull().default(0.0),
  availableEarnings: doublePrecision('available_earnings').notNull().default(0.0),
  status: text('status').$type<DriverWalletStatus>().notNull().default('ACTIVE'),
  tier: text('tier').$type<DriverTier>().notNull().default('BRONZE'),
  onTimeDeliveryRate: doublePrecision('on_time_delivery_rate').notNull().default(98.0),
  remittanceComplianceScore: doublePrecision('remittance_compliance_score').notNull().default(100.0),
  totalOrdersDelivered: integer('total_orders_delivered').notNull().default(0),
  lastRemittanceAt: text('last_remittance_at'),
  updatedAt: text('updated_at').notNull(),
});

export const customerTrustScores = pgTable('customer_trust_scores', {
  customerId: text('customer_id').primaryKey().references(() => users.id),
  phone: text('phone').notNull(),
  completedOrdersCount: integer('completed_orders_count').notNull().default(0),
  rejectedCodCount: integer('rejected_cod_count').notNull().default(0),
  isCodBlocked: boolean('is_cod_blocked').notNull().default(false),
  trustScore: doublePrecision('trust_score').notNull().default(100.0),
  lastHighValueOtpVerifiedAt: text('last_high_value_otp_verified_at'),
  updatedAt: text('updated_at').notNull(),
});

// ==========================================
// Upgrade Tables: Growth, Loyalty, Reconciliation, Offline Idempotency & Semantic Search
// ==========================================

export const coupons = pgTable(
  'coupons',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    storeId: text('store_id'),
    title: text('title').notNull(),
    discountType: text('discount_type').$type<'percent' | 'fixed'>().notNull(),
    discountValue: doublePrecision('discount_value').notNull(),
    maxDiscountYer: doublePrecision('max_discount_yer'),
    minSubtotalYer: doublePrecision('min_subtotal_yer').notNull().default(0),
    usageLimitTotal: integer('usage_limit_total'),
    usageLimitPerUser: integer('usage_limit_per_user').notNull().default(1),
    usedCount: integer('used_count').notNull().default(0),
    active: boolean('active').notNull().default(true),
    startsAt: text('starts_at'),
    expiresAt: text('expires_at'),
    createdByUserId: text('created_by_user_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('coupons_code_idx').on(table.code),
    index('coupons_store_active_idx').on(table.storeId, table.active),
  ]
);

export const couponRedemptions = pgTable(
  'coupon_redemptions',
  {
    id: text('id').primaryKey(),
    couponId: text('coupon_id').notNull(),
    code: text('code').notNull(),
    orderId: text('order_id'),
    userId: text('user_id').notNull(),
    discountAppliedYer: doublePrecision('discount_applied_yer').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('coupon_redemptions_coupon_user_idx').on(table.couponId, table.userId),
    index('coupon_redemptions_order_idx').on(table.orderId),
  ]
);

export const loyaltyLedger = pgTable(
  'loyalty_ledger',
  {
    id: text('id').primaryKey(),
    operationId: text('operation_id'),
    userId: text('user_id').notNull(),
    orderId: text('order_id'),
    entryType: text('entry_type')
      .$type<'earn' | 'redeem' | 'expire' | 'adjust'>()
      .notNull(),
    points: integer('points').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    note: text('note'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    uniqueIndex('loyalty_ledger_operation_id_idx').on(table.operationId),
    index('loyalty_ledger_user_id_idx').on(table.userId),
  ]
);

export const settlementBatches = pgTable(
  'settlement_batches',
  {
    id: text('id').primaryKey(),
    batchCode: text('batch_code').notNull(),
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    totalOrders: integer('total_orders').notNull().default(0),
    grossVolumeYer: doublePrecision('gross_volume_yer').notNull().default(0),
    platformCommissionYer: doublePrecision('platform_commission_yer').notNull().default(0),
    merchantNetYer: doublePrecision('merchant_net_yer').notNull().default(0),
    driverNetYer: doublePrecision('driver_net_yer').notNull().default(0),
    discrepancyYer: doublePrecision('discrepancy_yer').notNull().default(0),
    discrepancyCount: integer('discrepancy_count').notNull().default(0),
    status: text('status')
      .$type<'draft' | 'approved' | 'paid' | 'discrepancy'>()
      .notNull()
      .default('draft'),
    notes: text('notes'),
    createdByName: text('created_by_name'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('settlement_batches_code_idx').on(table.batchCode),
    index('settlement_batches_status_idx').on(table.status),
  ]
);

export const offlineOperations = pgTable(
  'offline_operations',
  {
    operationId: text('operation_id').primaryKey(),
    userId: text('user_id').notNull(),
    actionType: text('action_type').notNull(),
    endpoint: text('endpoint').notNull(),
    status: text('status')
      .$type<'applied' | 'conflict' | 'rejected'>()
      .notNull()
      .default('applied'),
    responseSummary: jsonb('response_summary').$type<Record<string, unknown>>(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('offline_operations_user_id_idx').on(table.userId)]
);

export const productEmbeddings = pgTable(
  'product_embeddings',
  {
    productId: text('product_id').primaryKey(),
    modelName: text('model_name').notNull(),
    textHash: text('text_hash').notNull(),
    vector: jsonb('vector').$type<number[]>().notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('product_embeddings_model_idx').on(table.modelName)]
);

// Drizzle Relations
export const usersRelations = relations(users, ({ many }) => ({
  stores: many(stores),
  favorites: many(favoriteStores),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  owner: one(users, {
    fields: [stores.ownerId],
    references: [users.id],
  }),
  products: many(products),
  quotes: many(craftQuotes),
  favorites: many(favoriteStores),
}));

export const productsRelations = relations(products, ({ one }) => ({
  store: one(stores, {
    fields: [products.storeId],
    references: [stores.id],
  }),
}));

export const ordersRelations = relations(orders, ({ many }) => ({
  messages: many(chatMessages),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  order: one(orders, {
    fields: [chatMessages.orderId],
    references: [orders.id],
  }),
}));

export const craftQuotesRelations = relations(craftQuotes, ({ one }) => ({
  store: one(stores, {
    fields: [craftQuotes.storeId],
    references: [stores.id],
  }),
}));

export const favoriteStoresRelations = relations(favoriteStores, ({ one }) => ({
  user: one(users, {
    fields: [favoriteStores.userId],
    references: [users.id],
  }),
  store: one(stores, {
    fields: [favoriteStores.storeId],
    references: [stores.id],
  }),
}));
