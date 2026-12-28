import { relations, sql } from 'drizzle-orm';
import {
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const utcNowSql = sql`TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull(),
    passwordHash: text('password_hash').notNull(),
    avatarUrl: text('avatar_url'),
    bio: text('bio'),
    location: text('location'),
    privacySettingsJson: text('privacy_settings_json'),
    dashboardPreferencesJson: text('dashboard_preferences_json'),
    mustChangePassword: integer('must_change_password').notNull().default(0),
    isEmailVerified: integer('is_email_verified').notNull().default(0),
    whatsappAvailable: integer('whatsapp_available').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    isPlatformAdmin: integer('is_platform_admin').notNull().default(0),
    twoFactorEnabled: integer('two_factor_enabled').notNull().default(0),
    preferredLanguage: text('preferred_language').notNull().default('en'),
    themePreference: text('theme_preference').notNull().default('light'),
    lastLoginAt: text('last_login_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_users_phone').on(table.phone)]
);

export const userSessions = pgTable(
  'user_sessions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenJti: text('token_jti').notNull().unique(),
    deviceInfo: text('device_info'),
    ipAddress: text('ip_address'),
    isRevoked: integer('is_revoked').notNull().default(0),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_sessions_jti').on(table.tokenJti, table.userId),
    index('idx_sessions_user_revoked').on(table.userId, table.isRevoked),
  ]
);

export const emailVerifications = pgTable(
  'email_verifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    otpCode: text('otp_code').notNull(),
    expiresAt: text('expires_at').notNull(),
    verifiedAt: text('verified_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_email_ver_user').on(table.userId, table.id)]
);

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  resetToken: text('reset_token').notNull().unique(),
  expiresAt: text('expires_at').notNull(),
  usedAt: text('used_at'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const loginAttempts = pgTable(
  'login_attempts',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    ipAddress: text('ip_address'),
    wasSuccessful: integer('was_successful').notNull().default(0),
    userAgent: text('user_agent'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_login_attempts_email').on(table.email, table.id)]
);

export const subscriptionPlans = pgTable('subscription_plans', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  targetAudience: text('target_audience').notNull(),
  monthlyPriceRwf: doublePrecision('monthly_price_rwf').notNull().default(0),
  annualPriceRwf: doublePrecision('annual_price_rwf').notNull().default(0),
  maxEmployees: integer('max_employees').notNull().default(3),
  maxBranches: integer('max_branches').notNull().default(1),
  maxProducts: integer('max_products').notNull().default(100),
  maxStorageMb: integer('max_storage_mb').notNull().default(250),
  maxAiRequestsMonthly: integer('max_ai_requests_monthly').notNull().default(25),
  advancedReportsEnabled: integer('advanced_reports_enabled').notNull().default(0),
  integrationsEnabled: integer('integrations_enabled').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const platformAdmins = pgTable('platform_admins', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  adminLevel: text('admin_level').notNull().default('super_admin'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const businesses = pgTable(
  'businesses',
  {
    id: serial('id').primaryKey(),
    businessCode: text('business_code').unique(),
    ownerUserId: integer('owner_user_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    category: text('category').notNull(),
    logoUrl: text('logo_url'),
    description: text('description'),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    country: text('country').notNull().default('Rwanda'),
    province: text('province').notNull().default('Kigali City'),
    district: text('district').notNull().default('Gasabo'),
    physicalAddress: text('physical_address').notNull(),
    currencyCode: text('currency_code').notNull().default('RWF'),
    timezone: text('timezone').notNull().default('Africa/Kigali'),
    taxEnabled: integer('tax_enabled').notNull().default(1),
    defaultTaxRate: doublePrecision('default_tax_rate').notNull().default(18.0),
    taxIdentificationNumber: text('tax_identification_number'),
    operatingHours: text('operating_hours'),
    isPublicListed: integer('is_public_listed').notNull().default(1),
    phoneOnWhatsapp: integer('phone_on_whatsapp').notNull().default(0),
    setupCompleted: integer('setup_completed').notNull().default(1),
    setupStepsJson: text('setup_steps_json'),
    status: text('status').notNull().default('active'),
    deletedAt: text('deleted_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_businesses_public').on(table.status, table.isPublicListed, table.deletedAt, table.id),
    index('idx_businesses_pub_cat_dist').on(
      table.status,
      table.isPublicListed,
      table.deletedAt,
      table.category,
      table.district,
      table.id
    ),
    index('idx_businesses_category').on(table.category),
    index('idx_businesses_district').on(table.district),
  ]
);

export const businessAdmins = pgTable(
  'business_admins',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isPrimary: integer('is_primary').notNull().default(1),
    assignedByAdminId: integer('assigned_by_admin_id'),
    activationToken: text('activation_token').unique(),
    activationExpiresAt: text('activation_expires_at'),
    activatedAt: text('activated_at'),
    status: text('status').notNull().default('pending_activation'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_ba_biz_user').on(table.businessId, table.userId),
    index('idx_ba_biz_primary').on(table.businessId, table.isPrimary, table.id),
    index('idx_ba_user').on(table.userId),
  ]
);

export const businessSettings = pgTable('business_settings', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .unique()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  language: text('language').notNull().default('en'),
  dateFormat: text('date_format').notNull().default('YYYY-MM-DD'),
  numberFormat: text('number_format').notNull().default('1,000.00'),
  receiptHeader: text('receipt_header'),
  receiptFooter: text('receipt_footer'),
  enabledPaymentMethods: text('enabled_payment_methods'),
  allowPartialPayments: integer('allow_partial_payments').notNull().default(1),
  allowUnpaidSales: integer('allow_unpaid_sales').notNull().default(1),
  lowStockThresholdDefault: integer('low_stock_threshold_default').notNull().default(5),
  updatedAt: text('updated_at').notNull().default(utcNowSql),
});

export const branches = pgTable(
  'branches',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    province: text('province'),
    district: text('district'),
    address: text('address'),
    phone: text('phone'),
    managerUserId: integer('manager_user_id').references(() => users.id, { onDelete: 'set null' }),
    isMain: integer('is_main').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_branches_biz_code').on(table.businessId, table.code),
    index('idx_branches_biz_active').on(table.businessId, table.isActive),
  ]
);

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
});

export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  permKey: text('perm_key').notNull().unique(),
  module: text('module').notNull(),
  description: text('description'),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: integer('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permissionId] })]
);

export const businessMembers = pgTable(
  'business_members',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: integer('role_id')
      .notNull()
      .references(() => roles.id),
    assignedBranchId: integer('assigned_branch_id').references(() => branches.id, {
      onDelete: 'set null',
    }),
    allBranchesAccess: integer('all_branches_access').notNull().default(0),
    jobTitle: text('job_title'),
    status: text('status').notNull().default('active'),
    joinedAt: text('joined_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_bm_biz_user').on(table.businessId, table.userId),
    index('idx_bm_biz_status').on(table.businessId, table.status),
    index('idx_bm_user_status').on(table.userId, table.status),
  ]
);

export const memberPermissions = pgTable(
  'member_permissions',
  {
    businessMemberId: integer('business_member_id')
      .notNull()
      .references(() => businessMembers.id, { onDelete: 'cascade' }),
    permissionId: integer('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
    isAllowed: integer('is_allowed').notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.businessMemberId, table.permissionId] })]
);

export const invitations = pgTable('invitations', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  roleId: integer('role_id').notNull(),
  branchId: integer('branch_id'),
  inviteToken: text('invite_token').notNull().unique(),
  invitedByUserId: integer('invited_by_user_id').notNull(),
  status: text('status').notNull().default('pending'),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const employeeInvitations = pgTable('employee_invitations', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  roleId: integer('role_id').notNull(),
  branchId: integer('branch_id'),
  jobTitle: text('job_title'),
  inviteToken: text('invite_token').notNull().unique(),
  invitedByUserId: integer('invited_by_user_id').notNull(),
  status: text('status').notNull().default('pending'),
  expiresAt: text('expires_at').notNull(),
  acceptedAt: text('accepted_at'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const customerProfiles = pgTable('customer_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  defaultAddress: text('default_address'),
  city: text('city'),
  country: text('country').notNull().default('Rwanda'),
  preferredCurrency: text('preferred_currency').notNull().default('RWF'),
  loyaltyTier: text('loyalty_tier').notNull().default('standard'),
  notes: text('notes'),
  createdAt: text('created_at').notNull().default(utcNowSql),
  updatedAt: text('updated_at').notNull().default(utcNowSql),
});

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: text('setting_value').notNull(),
  updatedByUserId: integer('updated_by_user_id'),
  updatedAt: text('updated_at').notNull().default(utcNowSql),
});

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    planId: integer('plan_id')
      .notNull()
      .references(() => subscriptionPlans.id),
    billingCycle: text('billing_cycle').notNull().default('monthly'),
    status: text('status').notNull().default('trialing'),
    startsAt: text('starts_at').notNull().default(utcNowSql),
    endsAt: text('ends_at'),
    graceEndsAt: text('grace_ends_at'),
    autoRenew: integer('auto_renew').notNull().default(1),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_subs_biz').on(table.businessId, table.id)]
);

export const subscriptionPayments = pgTable('subscription_payments', {
  id: serial('id').primaryKey(),
  subscriptionId: integer('subscription_id')
    .notNull()
    .references(() => subscriptions.id, { onDelete: 'cascade' }),
  businessId: integer('business_id').notNull(),
  amountRwf: doublePrecision('amount_rwf').notNull(),
  paymentMethod: text('payment_method').notNull(),
  referenceNumber: text('reference_number').notNull().unique(),
  status: text('status').notNull().default('verified'),
  paidAt: text('paid_at').notNull().default(utcNowSql),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id'),
  userId: integer('user_id').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  priority: text('priority').notNull().default('medium'),
  status: text('status').notNull().default('open'),
  adminNotes: text('admin_notes'),
  createdAt: text('created_at').notNull().default(utcNowSql),
  updatedAt: text('updated_at').notNull().default(utcNowSql),
});

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  contactPerson: text('contact_person'),
  phone: text('phone').notNull(),
  email: text('email'),
  address: text('address'),
  taxNumber: text('tax_number'),
  notes: text('notes'),
  outstandingBalance: doublePrecision('outstanding_balance').notNull().default(0),
  status: text('status').notNull().default('active'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: integer('user_id'),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    address: text('address'),
    customerType: text('customer_type').notNull().default('retail'),
    loyaltyPoints: integer('loyalty_points').notNull().default(0),
    outstandingBalance: doublePrecision('outstanding_balance').notNull().default(0),
    notes: text('notes'),
    whatsappOptIn: integer('whatsapp_opt_in').notNull().default(0),
    whatsappOptedOutAt: text('whatsapp_opted_out_at'),
    hasWhatsapp: text('has_whatsapp').notNull().default('unknown'),
    status: text('status').notNull().default('active'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_customers_biz_phone').on(table.businessId, table.phone)]
);

export const customerNotes = pgTable('customer_notes', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  customerId: integer('customer_id')
    .notNull()
    .references(() => customers.id, { onDelete: 'cascade' }),
  authorUserId: integer('author_user_id').notNull(),
  noteType: text('note_type').notNull().default('general'),
  content: text('content').notNull(),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
  },
  (table) => [uniqueIndex('uq_categories_biz_name').on(table.businessId, table.name)]
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    supplierId: integer('supplier_id').references(() => suppliers.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    sku: text('sku').notNull(),
    barcode: text('barcode'),
    description: text('description'),
    unit: text('unit').notNull().default('pcs'),
    purchasePrice: doublePrecision('purchase_price').notNull().default(0),
    sellingPrice: doublePrecision('selling_price').notNull().default(0),
    minStock: integer('min_stock').notNull().default(5),
    imageUrl: text('image_url'),
    status: text('status').notNull().default('active'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_products_biz_sku').on(table.businessId, table.sku),
    index('idx_products_biz').on(table.businessId, table.status),
  ]
);

export const productImages = pgTable(
  'product_images',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    imageUrl: text('image_url').notNull(),
    isPrimary: integer('is_primary').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_prod_images_prod').on(table.productId, table.isPrimary, table.id)]
);

export const inventory = pgTable(
  'inventory',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(0),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_inventory_biz_branch_prod').on(
      table.businessId,
      table.branchId,
      table.productId
    ),
    index('idx_inventory_product').on(table.productId),
    index('idx_inv_biz_branch').on(table.businessId, table.branchId),
  ]
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    movementType: text('movement_type').notNull(),
    quantityChange: integer('quantity_change').notNull(),
    previousQuantity: integer('previous_quantity').notNull(),
    newQuantity: integer('new_quantity').notNull(),
    reason: text('reason'),
    relatedType: text('related_type'),
    relatedId: integer('related_id'),
    userId: integer('user_id').notNull(),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_sm_biz').on(table.businessId, table.createdAt)]
);

export const stockTransfers = pgTable('stock_transfers', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  fromBranchId: integer('from_branch_id').notNull(),
  toBranchId: integer('to_branch_id').notNull(),
  referenceNumber: text('reference_number').notNull().unique(),
  status: text('status').notNull().default('completed'),
  notes: text('notes'),
  createdByUserId: integer('created_by_user_id').notNull(),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const stockTransferItems = pgTable('stock_transfer_items', {
  id: serial('id').primaryKey(),
  stockTransferId: integer('stock_transfer_id')
    .notNull()
    .references(() => stockTransfers.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull(),
  quantity: integer('quantity').notNull(),
});

export const sales = pgTable(
  'sales',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').notNull(),
    customerId: integer('customer_id'),
    cashierUserId: integer('cashier_user_id').notNull(),
    referenceNumber: text('reference_number').notNull(),
    idempotencyKey: text('idempotency_key'),
    subtotal: doublePrecision('subtotal').notNull().default(0),
    discountAmount: doublePrecision('discount_amount').notNull().default(0),
    taxAmount: doublePrecision('tax_amount').notNull().default(0),
    totalAmount: doublePrecision('total_amount').notNull().default(0),
    amountPaid: doublePrecision('amount_paid').notNull().default(0),
    balanceDue: doublePrecision('balance_due').notNull().default(0),
    saleStatus: text('sale_status').notNull().default('completed'),
    paymentStatus: text('payment_status').notNull().default('paid'),
    notes: text('notes'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_sales_biz_ref').on(table.businessId, table.referenceNumber),
    uniqueIndex('uq_sales_biz_idem').on(table.businessId, table.idempotencyKey),
    index('idx_sales_customer').on(table.customerId),
    index('idx_sales_biz_created').on(table.businessId, table.createdAt),
    index('idx_sales_biz_status_date').on(table.businessId, table.saleStatus, table.createdAt),
    index('idx_sales_biz_branch_status_date').on(
      table.businessId,
      table.branchId,
      table.saleStatus,
      table.createdAt
    ),
  ]
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id').notNull(),
    saleId: integer('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    productId: integer('product_id').notNull(),
    productName: text('product_name').notNull(),
    quantity: integer('quantity').notNull(),
    unitCost: doublePrecision('unit_cost').notNull().default(0),
    unitPrice: doublePrecision('unit_price').notNull().default(0),
    lineTotal: doublePrecision('line_total').notNull().default(0),
  },
  (table) => [
    index('idx_sale_items_sale').on(table.saleId),
    index('idx_sale_items_prod').on(table.productId),
  ]
);

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  branchId: integer('branch_id').notNull(),
  saleId: integer('sale_id'),
  orderId: integer('order_id'),
  customerId: integer('customer_id'),
  paymentMethod: text('payment_method').notNull(),
  amount: doublePrecision('amount').notNull(),
  externalReference: text('external_reference'),
  verificationStatus: text('verification_status').notNull().default('verified'),
  recordedByUserId: integer('recorded_by_user_id').notNull(),
  paidAt: text('paid_at').notNull().default(utcNowSql),
});

export const refunds = pgTable('refunds', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  branchId: integer('branch_id').notNull(),
  saleId: integer('sale_id')
    .notNull()
    .references(() => sales.id),
  amount: doublePrecision('amount').notNull(),
  reason: text('reason').notNull(),
  restockItems: integer('restock_items').notNull().default(1),
  approvedByUserId: integer('approved_by_user_id').notNull(),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const cashierShifts = pgTable(
  'cashier_shifts',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('open'),
    openingCash: doublePrecision('opening_cash').notNull().default(0),
    closingCash: doublePrecision('closing_cash'),
    expectedCash: doublePrecision('expected_cash'),
    notes: text('notes'),
    openedAt: text('opened_at').notNull().default(utcNowSql),
    closedAt: text('closed_at'),
  },
  (table) => [
    index('idx_cashier_shifts_biz_branch').on(table.businessId, table.branchId, table.status),
  ]
);

export const receipts = pgTable('receipts', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  saleId: integer('sale_id')
    .notNull()
    .unique()
    .references(() => sales.id, { onDelete: 'cascade' }),
  receiptNumber: text('receipt_number').notNull().unique(),
  payloadJson: text('payload_json').notNull(),
  printedCount: integer('printed_count').notNull().default(0),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const purchaseOrders = pgTable(
  'purchase_orders',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').notNull(),
    supplierId: integer('supplier_id').notNull(),
    poNumber: text('po_number').notNull(),
    status: text('status').notNull().default('ordered'),
    totalAmount: doublePrecision('total_amount').notNull().default(0),
    amountPaid: doublePrecision('amount_paid').notNull().default(0),
    expectedDeliveryDate: text('expected_delivery_date'),
    invoiceNumber: text('invoice_number'),
    notes: text('notes'),
    createdByUserId: integer('created_by_user_id').notNull(),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [uniqueIndex('uq_po_biz_number').on(table.businessId, table.poNumber)]
);

export const purchaseItems = pgTable('purchase_items', {
  id: serial('id').primaryKey(),
  purchaseOrderId: integer('purchase_order_id')
    .notNull()
    .references(() => purchaseOrders.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull(),
  orderedQty: integer('ordered_qty').notNull(),
  receivedQty: integer('received_qty').notNull().default(0),
  unitCost: doublePrecision('unit_cost').notNull(),
});

export const supplierPayments = pgTable('supplier_payments', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  supplierId: integer('supplier_id').notNull(),
  purchaseOrderId: integer('purchase_order_id'),
  amount: doublePrecision('amount').notNull(),
  paymentMethod: text('payment_method').notNull(),
  referenceNumber: text('reference_number'),
  recordedByUserId: integer('recorded_by_user_id').notNull(),
  paidAt: text('paid_at').notNull().default(utcNowSql),
});

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').notNull(),
    customerId: integer('customer_id'),
    customerUserId: integer('customer_user_id'),
    orderNumber: text('order_number').notNull().unique(),
    idempotencyKey: text('idempotency_key'),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    deliveryAddress: text('delivery_address'),
    orderStatus: text('order_status').notNull().default('pending'),
    paymentStatus: text('payment_status').notNull().default('unpaid'),
    totalAmount: doublePrecision('total_amount').notNull().default(0),
    assignedUserId: integer('assigned_user_id'),
    notes: text('notes'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_orders_biz_created').on(table.businessId, table.createdAt),
    index('idx_orders_cust_user').on(table.customerUserId),
    uniqueIndex('idx_orders_idempotency')
      .on(table.businessId, table.idempotencyKey)
      .where(sql`idempotency_key IS NOT NULL`),
  ]
);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  productId: integer('product_id').notNull(),
  productName: text('product_name').notNull(),
  quantity: integer('quantity').notNull(),
  unitPrice: doublePrecision('unit_price').notNull(),
});

export const orderStatusHistory = pgTable('order_status_history', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  oldStatus: text('old_status'),
  newStatus: text('new_status').notNull(),
  changedByUserId: integer('changed_by_user_id'),
  note: text('note'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const expenseCategories = pgTable(
  'expense_categories',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id').notNull(),
    name: text('name').notNull(),
  },
  (table) => [uniqueIndex('uq_exp_cat_biz_name').on(table.businessId, table.name)]
);

export const income = pgTable('income', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  branchId: integer('branch_id').notNull(),
  category: text('category').notNull(),
  source: text('source').notNull(),
  amount: doublePrecision('amount').notNull(),
  paymentMethod: text('payment_method').notNull(),
  description: text('description'),
  recordedByUserId: integer('recorded_by_user_id').notNull(),
  incomeDate: text('income_date').notNull(),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id').notNull(),
    branchId: integer('branch_id').notNull(),
    expenseCategoryId: integer('expense_category_id'),
    categoryName: text('category_name').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    amount: doublePrecision('amount').notNull(),
    paymentMethod: text('payment_method').notNull(),
    receiptFileUrl: text('receipt_file_url'),
    approvalStatus: text('approval_status').notNull().default('pending'),
    recordedByUserId: integer('recorded_by_user_id').notNull(),
    approvedByUserId: integer('approved_by_user_id'),
    expenseDate: text('expense_date').notNull(),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_expenses_biz_status').on(table.businessId, table.approvalStatus),
    index('idx_expenses_biz_status_branch').on(
      table.businessId,
      table.approvalStatus,
      table.branchId
    ),
  ]
);

export const expenseApprovals = pgTable('expense_approvals', {
  id: serial('id').primaryKey(),
  expenseId: integer('expense_id').notNull(),
  approverUserId: integer('approver_user_id').notNull(),
  decision: text('decision').notNull(),
  note: text('note'),
  decidedAt: text('decided_at').notNull().default(utcNowSql),
});

export const tasks = pgTable('tasks', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  branchId: integer('branch_id'),
  title: text('title').notNull(),
  description: text('description'),
  assignedToUserId: integer('assigned_to_user_id'),
  createdByUserId: integer('created_by_user_id').notNull(),
  priority: text('priority').notNull().default('medium'),
  status: text('status').notNull().default('pending'),
  deadline: text('deadline'),
  createdAt: text('created_at').notNull().default(utcNowSql),
  updatedAt: text('updated_at').notNull().default(utcNowSql),
});

export const taskComments = pgTable('task_comments', {
  id: serial('id').primaryKey(),
  taskId: integer('task_id')
    .notNull()
    .references(() => tasks.id, { onDelete: 'cascade' }),
  userId: integer('user_id').notNull(),
  comment: text('comment').notNull(),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id').notNull(),
  branchId: integer('branch_id'),
  title: text('title').notNull(),
  body: text('body').notNull(),
  authorUserId: integer('author_user_id').notNull(),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const messages = pgTable(
  'messages',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id').notNull(),
    branchId: integer('branch_id'),
    senderUserId: integer('sender_user_id').notNull(),
    recipientUserId: integer('recipient_user_id'),
    channelType: text('channel_type').notNull().default('general'),
    body: text('body').notNull(),
    attachmentUrl: text('attachment_url'),
    isRead: integer('is_read').notNull().default(0),
    readAt: text('read_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_messages_biz_id').on(table.businessId, table.id)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id'),
    userId: integer('user_id').notNull(),
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: integer('is_read').notNull().default(0),
    relatedUrl: text('related_url'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_notif_user').on(table.userId, table.isRead),
    index('idx_notifications_user').on(table.userId, table.id),
  ]
);

export const notificationPreferences = pgTable('notification_preferences', {
  userId: integer('user_id').primaryKey(),
  inAppEnabled: integer('in_app_enabled').notNull().default(1),
  emailEnabled: integer('email_enabled').notNull().default(1),
  smsEnabled: integer('sms_enabled').notNull().default(0),
  lowStockAlerts: integer('low_stock_alerts').notNull().default(1),
  orderAlerts: integer('order_alerts').notNull().default(1),
  expenseAlerts: integer('expense_alerts').notNull().default(1),
  payrollAlerts: integer('payroll_alerts').notNull().default(1),
});

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id'),
    branchId: integer('branch_id'),
    userId: integer('user_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    changesJson: text('changes_json'),
    ipAddress: text('ip_address'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_audit_biz').on(table.businessId, table.createdAt),
    index('idx_activity_biz').on(table.businessId, table.id),
  ]
);

export const businessActivityLogs = pgTable(
  'business_activity_logs',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id'),
    userId: integer('user_id'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    changesJson: text('changes_json'),
    ipAddress: text('ip_address'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_biz_activity_biz').on(table.businessId, table.id)]
);

export const productReviews = pgTable(
  'product_reviews',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    productId: integer('product_id'),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_reviews_biz').on(table.businessId),
    index('idx_reviews_user').on(table.userId),
  ]
);

export const contactInquiries = pgTable(
  'contact_inquiries',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id'),
    userId: integer('user_id'),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    businessName: text('business_name'),
    message: text('message').notNull(),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_inquiries_user').on(table.userId)]
);

export const businessVideos = pgTable(
  'business_videos',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id').references(() => businesses.id, { onDelete: 'cascade' }),
    createdByUserId: integer('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description'),
    videoPath: text('video_path').notNull(),
    videoMimeType: text('video_mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull().default(0),
    thumbnailUrl: text('thumbnail_url'),
    isPublished: integer('is_published').notNull().default(0),
    publishedAt: text('published_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_biz_videos').on(table.businessId, table.isPublished),
    index('idx_videos_pub').on(table.isPublished, table.businessId, table.id),
  ]
);

export const jobVacancies = pgTable(
  'job_vacancies',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    createdByUserId: integer('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    department: text('department'),
    employmentType: text('employment_type').notNull().default('full_time'),
    workMode: text('work_mode').notNull().default('on_site'),
    location: text('location').notNull(),
    salaryMin: doublePrecision('salary_min'),
    salaryMax: doublePrecision('salary_max'),
    currencyCode: text('currency_code').notNull().default('RWF'),
    showSalary: integer('show_salary').notNull().default(0),
    summary: text('summary'),
    description: text('description').notNull(),
    responsibilities: text('responsibilities'),
    requirements: text('requirements'),
    requiredEducationLevel: text('required_education_level'),
    minExperienceYears: integer('min_experience_years').notNull().default(0),
    requiredDocumentTypesJson: text('required_document_types_json'),
    customQuestionsJson: text('custom_questions_json'),
    allowReapplication: integer('allow_reapplication').notNull().default(0),
    positionsCount: integer('positions_count').notNull().default(1),
    applicationDeadline: text('application_deadline'),
    status: text('status').notNull().default('draft'),
    publishedAt: text('published_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_vacancies_biz_slug').on(table.businessId, table.slug),
    index('idx_vacancies_biz_status').on(table.businessId, table.status),
  ]
);

export const jobApplications = pgTable(
  'job_applications',
  {
    id: serial('id').primaryKey(),
    referenceNumber: text('reference_number').unique(),
    vacancyId: integer('vacancy_id')
      .notNull()
      .references(() => jobVacancies.id, { onDelete: 'cascade' }),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    applicantUserId: integer('applicant_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fullName: text('full_name').notNull(),
    profilePhotoUrl: text('profile_photo_url'),
    dateOfBirth: text('date_of_birth'),
    gender: text('gender'),
    phone: text('phone').notNull(),
    email: text('email').notNull(),
    nationality: text('nationality'),
    country: text('country'),
    province: text('province'),
    district: text('district'),
    sector: text('sector'),
    residentialAddress: text('residential_address'),
    hasWorkExperience: integer('has_work_experience'),
    yearsOfExperience: integer('years_of_experience').notNull().default(0),
    skillsSummary: text('skills_summary'),
    availability: text('availability'),
    preferredEmploymentType: text('preferred_employment_type'),
    expectedSalary: doublePrecision('expected_salary'),
    whyWantPosition: text('why_want_position'),
    whySelectYou: text('why_select_you'),
    coverLetter: text('cover_letter'),
    accuracyConfirmed: integer('accuracy_confirmed').notNull().default(0),
    status: text('status').notNull().default('draft'),
    submittedAt: text('submitted_at'),
    withdrawnAt: text('withdrawn_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_apps_biz_vac_status').on(table.businessId, table.vacancyId, table.status),
    index('idx_apps_user').on(table.applicantUserId, table.vacancyId),
    index('idx_job_apps_user').on(table.applicantUserId),
  ]
);

export const applicantEducation = pgTable('applicant_education', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .notNull()
    .references(() => jobApplications.id, { onDelete: 'cascade' }),
  educationLevel: text('education_level').notNull(),
  institutionName: text('institution_name').notNull(),
  fieldOfStudy: text('field_of_study').notNull(),
  qualificationObtained: text('qualification_obtained').notNull(),
  startYear: integer('start_year'),
  graduationYear: integer('graduation_year'),
  country: text('country'),
  educationStatus: text('education_status').notNull().default('Completed'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const applicantExperiences = pgTable('applicant_experiences', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .notNull()
    .references(() => jobApplications.id, { onDelete: 'cascade' }),
  companyName: text('company_name').notNull(),
  jobTitle: text('job_title').notNull(),
  employmentType: text('employment_type'),
  workLocation: text('work_location'),
  startDate: text('start_date').notNull(),
  endDate: text('end_date'),
  isCurrent: integer('is_current').notNull().default(0),
  responsibilities: text('responsibilities'),
  achievements: text('achievements'),
  reasonForLeaving: text('reason_for_leaving'),
  referencePerson: text('reference_person'),
  referencePhone: text('reference_phone'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const applicantSkills = pgTable('applicant_skills', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .notNull()
    .references(() => jobApplications.id, { onDelete: 'cascade' }),
  skillCategory: text('skill_category').notNull().default('technical'),
  skillName: text('skill_name').notNull(),
  proficiencyLevel: text('proficiency_level'),
  notes: text('notes'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const applicationDocuments = pgTable(
  'application_documents',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id')
      .notNull()
      .references(() => jobApplications.id, { onDelete: 'cascade' }),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    applicantUserId: integer('applicant_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    documentCategory: text('document_category').notNull(),
    documentType: text('document_type').notNull(),
    documentName: text('document_name').notNull(),
    originalFilename: text('original_filename').notNull(),
    storedPath: text('stored_path').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    uploadedAt: text('uploaded_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_app_docs_app').on(table.applicationId, table.isActive)]
);

export const applicationAnswers = pgTable('application_answers', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .notNull()
    .references(() => jobApplications.id, { onDelete: 'cascade' }),
  vacancyId: integer('vacancy_id')
    .notNull()
    .references(() => jobVacancies.id, { onDelete: 'cascade' }),
  questionKey: text('question_key').notNull(),
  questionLabel: text('question_label').notNull(),
  answerText: text('answer_text'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const applicationStatusHistory = pgTable('application_status_history', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .notNull()
    .references(() => jobApplications.id, { onDelete: 'cascade' }),
  previousStatus: text('previous_status'),
  newStatus: text('new_status').notNull(),
  changedByUserId: integer('changed_by_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  note: text('note'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const jobInterviews = pgTable(
  'job_interviews',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id')
      .notNull()
      .references(() => jobApplications.id, { onDelete: 'cascade' }),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    vacancyId: integer('vacancy_id')
      .notNull()
      .references(() => jobVacancies.id, { onDelete: 'cascade' }),
    scheduledByUserId: integer('scheduled_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    interviewDate: text('interview_date').notNull(),
    interviewTime: text('interview_time').notNull(),
    interviewMode: text('interview_mode').notNull().default('In-person'),
    locationOrLink: text('location_or_link'),
    interviewerName: text('interviewer_name'),
    instructions: text('instructions'),
    feedback: text('feedback'),
    outcome: text('outcome').notNull().default('pending'),
    status: text('status').notNull().default('scheduled'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_app_interviews_app').on(table.applicationId, table.businessId)]
);

export const recruitmentNotes = pgTable(
  'recruitment_notes',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id')
      .notNull()
      .references(() => jobApplications.id, { onDelete: 'cascade' }),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    authorUserId: integer('author_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    note: text('note').notNull(),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_app_notes_app').on(table.applicationId, table.businessId)]
);

export const emailChangeRequests = pgTable('email_change_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  newEmail: text('new_email').notNull(),
  otpCode: text('otp_code').notNull(),
  expiresAt: text('expires_at').notNull(),
  verifiedAt: text('verified_at'),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const businessPayrollAccounts = pgTable('business_payroll_accounts', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .unique()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  availableBalance: doublePrecision('available_balance').notNull().default(0),
  reservedBalance: doublePrecision('reserved_balance').notNull().default(0),
  currencyCode: text('currency_code').notNull().default('RWF'),
  defaultProvider: text('default_provider').notNull().default('mtn_momo'),
  businessMomoNumber: text('business_momo_number'),
  mtnSubscriptionKey: text('mtn_subscription_key'),
  mtnApiUser: text('mtn_api_user'),
  mtnApiKey: text('mtn_api_key'),
  mtnEnvironment: text('mtn_environment').notNull().default('sandbox'),
  airtelClientId: text('airtel_client_id'),
  airtelClientSecret: text('airtel_client_secret'),
  airtelEnvironment: text('airtel_environment').notNull().default('staging'),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: text('updated_at').notNull().default(utcNowSql),
});

export const businessPayrollLedger = pgTable('business_payroll_ledger', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  entryType: text('entry_type').notNull(),
  amount: doublePrecision('amount').notNull(),
  balanceAfter: doublePrecision('balance_after').notNull(),
  reference: text('reference').notNull(),
  note: text('note'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const employeePayrollConfigs = pgTable(
  'employee_payroll_configs',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    businessMemberId: integer('business_member_id')
      .notNull()
      .unique()
      .references(() => businessMembers.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    salaryAmount: doublePrecision('salary_amount').notNull(),
    currencyCode: text('currency_code').notNull().default('RWF'),
    paymentFrequency: text('payment_frequency').notNull().default('monthly'),
    customIntervalDays: integer('custom_interval_days'),
    payDayOfMonth: integer('pay_day_of_month'),
    payDayOfWeek: integer('pay_day_of_week'),
    nextPaymentDate: text('next_payment_date').notNull(),
    lastPaidDate: text('last_paid_date'),
    lastPaidPeriod: text('last_paid_period'),
    momoProvider: text('momo_provider').notNull().default('mtn_momo'),
    momoPhone: text('momo_phone').notNull(),
    momoPhoneVerifiedAt: text('momo_phone_verified_at'),
    payrollStatus: text('payroll_status').notNull().default('active'),
    notes: text('notes'),
    createdByUserId: integer('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    updatedByUserId: integer('updated_by_user_id'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_payroll_cfg_biz_due').on(
      table.businessId,
      table.payrollStatus,
      table.nextPaymentDate
    ),
    index('idx_payroll_cfg_user').on(table.userId),
  ]
);

export const payrollBatches = pgTable('payroll_batches', {
  id: serial('id').primaryKey(),
  businessId: integer('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  batchReference: text('batch_reference').notNull().unique(),
  paymentMode: text('payment_mode').notNull().default('bulk'),
  paymentPeriod: text('payment_period').notNull(),
  totalEmployees: integer('total_employees').notNull().default(0),
  totalAmount: doublePrecision('total_amount').notNull().default(0),
  currencyCode: text('currency_code').notNull().default('RWF'),
  successCount: integer('success_count').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
  pendingCount: integer('pending_count').notNull().default(0),
  status: text('status').notNull().default('pending'),
  authorizedByUserId: integer('authorized_by_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  authorizedAt: text('authorized_at').notNull().default(utcNowSql),
  createdAt: text('created_at').notNull().default(utcNowSql),
});

export const payrollTransactions = pgTable(
  'payroll_transactions',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    batchId: integer('batch_id').references(() => payrollBatches.id, { onDelete: 'set null' }),
    payrollConfigId: integer('payroll_config_id')
      .notNull()
      .references(() => employeePayrollConfigs.id, { onDelete: 'cascade' }),
    businessMemberId: integer('business_member_id')
      .notNull()
      .references(() => businessMembers.id, { onDelete: 'cascade' }),
    employeeUserId: integer('employee_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    employeeName: text('employee_name').notNull(),
    momoProvider: text('momo_provider').notNull(),
    momoPhone: text('momo_phone').notNull(),
    salaryAmount: doublePrecision('salary_amount').notNull(),
    currencyCode: text('currency_code').notNull().default('RWF'),
    paymentPeriod: text('payment_period').notNull(),
    paymentReference: text('payment_reference').notNull().unique(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    providerTransactionId: text('provider_transaction_id'),
    providerStatus: text('provider_status'),
    status: text('status').notNull().default('pending'),
    failureReason: text('failure_reason'),
    authorizedByUserId: integer('authorized_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    authorizedAt: text('authorized_at').notNull().default(utcNowSql),
    verifiedAt: text('verified_at'),
    paidAt: text('paid_at'),
    expenseId: integer('expense_id'),
    retryOfTransactionId: integer('retry_of_transaction_id'),
    providerRawResponse: text('provider_raw_response'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [
    index('idx_payroll_tx_biz_status').on(table.businessId, table.status, table.createdAt),
    index('idx_payroll_tx_emp').on(table.employeeUserId, table.createdAt),
  ]
);

export const payrollDueAlerts = pgTable(
  'payroll_due_alerts',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    payrollConfigId: integer('payroll_config_id')
      .notNull()
      .references(() => employeePayrollConfigs.id, { onDelete: 'cascade' }),
    employeeUserId: integer('employee_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    duePeriod: text('due_period').notNull(),
    dueDate: text('due_date').notNull(),
    amount: doublePrecision('amount').notNull(),
    momoPhone: text('momo_phone').notNull(),
    status: text('status').notNull().default('pending'),
    notifiedAt: text('notified_at').notNull().default(utcNowSql),
  },
  (table) => [
    uniqueIndex('uq_payroll_due_cfg_period').on(table.payrollConfigId, table.duePeriod),
    index('idx_payroll_alerts_biz').on(table.businessId, table.status),
  ]
);

export const videoUploadSessions = pgTable(
  'video_upload_sessions',
  {
    uploadId: text('upload_id').primaryKey(),
    businessId: integer('business_id').references(() => businesses.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    editingVideoId: integer('editing_video_id'),
    productId: integer('product_id'),
    title: text('title').notNull(),
    description: text('description'),
    isPublished: integer('is_published').notNull().default(0),
    originalFilename: text('original_filename').notNull(),
    videoMimeType: text('video_mime_type').notNull().default('video/mp4'),
    totalSizeBytes: integer('total_size_bytes').notNull(),
    chunkSizeBytes: integer('chunk_size_bytes').notNull(),
    totalChunks: integer('total_chunks').notNull(),
    uploadedChunksJson: text('uploaded_chunks_json').notNull().default('[]'),
    thumbnailUrl: text('thumbnail_url'),
    tempDir: text('temp_dir').notNull(),
    status: text('status').notNull().default('uploading'),
    jobId: text('job_id'),
    videoId: integer('video_id'),
    errorMessage: text('error_message'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_vus_biz_user').on(table.businessId, table.userId, table.status)]
);

export const backgroundJobs = pgTable(
  'background_jobs',
  {
    id: text('id').primaryKey(),
    businessId: integer('business_id'),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    jobType: text('job_type').notNull(),
    status: text('status').notNull().default('queued'),
    progress: integer('progress').notNull().default(0),
    stageLabel: text('stage_label'),
    resultJson: text('result_json'),
    errorMessage: text('error_message'),
    createdAt: text('created_at').notNull().default(utcNowSql),
    updatedAt: text('updated_at').notNull().default(utcNowSql),
    completedAt: text('completed_at'),
  },
  (table) => [index('idx_bg_jobs_user').on(table.userId, table.status)]
);

export const otpTokens = pgTable(
  'otp_tokens',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    phone: text('phone'),
    channel: text('channel').notNull().default('email'),
    destinationMasked: text('destination_masked'),
    providerMessageId: text('provider_message_id'),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull().default('registration'),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    ipAddress: text('ip_address'),
    expiresAt: text('expires_at').notNull(),
    usedAt: text('used_at'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_otp_email_purpose').on(table.email, table.purpose, table.id)]
);

export const requirementsRegister = pgTable('requirements_register', {
  id: serial('id').primaryKey(),
  requirementId: text('requirement_id').notNull().unique(),
  module: text('module').notNull(),
  title: text('title').notNull(),
  expectedBehavior: text('expected_behavior').notNull(),
  status: text('status').notNull().default('NOT STARTED'),
  testCase: text('test_case').notNull(),
  evidence: text('evidence'),
  lastVerifiedAt: text('last_verified_at'),
  responsibleComponent: text('responsible_component').notNull(),
  updatedAt: text('updated_at').notNull().default(utcNowSql),
});

export const monitoringRuns = pgTable(
  'monitoring_runs',
  {
    id: serial('id').primaryKey(),
    triggerType: text('trigger_type').notNull().default('manual'),
    triggeredByUserId: integer('triggered_by_user_id'),
    overallStatus: text('overall_status').notNull().default('healthy'),
    passedCount: integer('passed_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    totalCount: integer('total_count').notNull().default(0),
    avgResponseMs: doublePrecision('avg_response_ms').notNull().default(0),
    detailsJson: text('details_json'),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_mon_runs_created').on(table.id)]
);

export const monitoringEvents = pgTable(
  'monitoring_events',
  {
    id: serial('id').primaryKey(),
    severity: text('severity').notNull().default('info'),
    category: text('category').notNull().default('health'),
    module: text('module').notNull(),
    message: text('message').notNull(),
    metaJson: text('meta_json'),
    resolved: integer('resolved').notNull().default(0),
    createdAt: text('created_at').notNull().default(utcNowSql),
  },
  (table) => [index('idx_mon_events_created').on(table.severity, table.category, table.id)]
);

export const usersRelations = relations(users, ({ many, one }) => ({
  sessions: many(userSessions),
  ownedBusinesses: many(businesses),
  memberships: many(businessMembers),
  customerProfile: one(customerProfiles, {
    fields: [users.id],
    references: [customerProfiles.userId],
  }),
}));

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  owner: one(users, {
    fields: [businesses.ownerUserId],
    references: [users.id],
  }),
  branches: many(branches),
  members: many(businessMembers),
  products: many(products),
  orders: many(orders),
}));
