import bcrypt from 'bcryptjs';
import { execute, query, queryOne, transaction } from '../config/db.js';
import { invalidateCache, invalidatePrefix } from './cacheService.js';
import { invalidateUserAuthCache } from '../middleware/auth.js';
import { invalidateBusinessTenantCache } from '../middleware/tenant.js';

export const SEEDER_DEFAULT_PASSWORD = 'Test@1234!';
export const SEEDER_EMAIL_DOMAIN = '@demo.biztrade.africa';
export const SEEDER_CODE_PREFIX = 'SEED-';
export const SEEDER_SLUG_PREFIX = 'seed-';

export const DEFAULT_SEEDER_PACKS = {
  businesses_catalog: true,
  team_accounts: true,
  commerce_finance: true,
  recruitment: true,
  support_inquiries: true,
};

const SEEDED_BUSINESSES = [
  {
    key: 'freshmart',
    business_code: 'SEED-KFM-01',
    slug: 'seed-kigali-fresh-mart',
    name: 'Kigali Fresh Mart',
    category: 'Retail & Supermarket',
    description:
      'Multi-branch neighborhood supermarket in Kigali supplying fresh produce, beverages, pantry staples, and rapid mobile-money delivery.',
    email: 'contact.freshmart@demo.biztrade.africa',
    phone: '+250788410101',
    country: 'Rwanda',
    province: 'Kigali City',
    district: 'Gasabo',
    physical_address: 'KG 11 Ave, Kimironko Market Rd, Kigali',
    currency_code: 'RWF',
    timezone: 'Africa/Kigali',
    tax_enabled: 1,
    default_tax_rate: 18,
    tax_identification_number: 'TIN-109482710',
    operating_hours: 'Mon-Sun 07:00 - 22:00',
    plan_code: 'business',
    subscription_amount: 65000,
    branches: [
      { code: 'HQ-KMR', name: 'Kimironko Flagship HQ', province: 'Kigali City', district: 'Gasabo', address: 'KG 11 Ave, Kimironko', phone: '+250788410101', is_main: 1 },
      { code: 'BR-NYR', name: 'Nyarugenge City Express', province: 'Kigali City', district: 'Nyarugenge', address: 'KN 4 Ave, Downtown Kigali', phone: '+250788410102', is_main: 0 },
    ],
    categories: [
      { name: 'Beverages & Juice', description: 'Locally pressed juices, dairy, and bottled drinks' },
      { name: 'Pantry & Grains', description: 'Rice, honey, oils, and specialty coffee beans' },
    ],
    suppliers: [
      { name: 'Rwanda Agro Distributors Ltd', contact_person: 'Jean Bosco Habimana', phone: '+250788520100', email: 'supply.agro@demo.biztrade.africa', address: 'Masoro Industrial Park, Kigali', balance: 245000 },
    ],
    products: [
      { sku: 'SEED-KFM-001', name: 'Agashya Passion Fruit Juice 1L', category: 'Beverages & Juice', unit: 'bottle', purchase_price: 2600, selling_price: 3800, min_stock: 15, stock_hq: 84, stock_br: 42, image_url: '/images/products/beverages-juice.jpg', desc: 'Pure Rwandan passion fruit concentrate ready to serve.' },
      { sku: 'SEED-KFM-002', name: 'Inyange Fresh Whole Milk 1L', category: 'Beverages & Juice', unit: 'pack', purchase_price: 1100, selling_price: 1500, min_stock: 20, stock_hq: 120, stock_br: 60, image_url: '/images/products/beverages-juice.jpg', desc: 'Pasteurized UHT dairy milk sourced from local farms.' },
      { sku: 'SEED-KFM-003', name: 'Aromatic Basmati Rice 5kg', category: 'Pantry & Grains', unit: 'bag', purchase_price: 7800, selling_price: 10500, min_stock: 10, stock_hq: 55, stock_br: 28, image_url: '/images/products/coffee-honey-pantry.jpg', desc: 'Long-grain premium basmati rice ideal for hospitality & households.' },
      { sku: 'SEED-KFM-004', name: 'Kivu Arabica Roast Beans 500g', category: 'Pantry & Grains', unit: 'bag', purchase_price: 5400, selling_price: 8200, min_stock: 8, stock_hq: 46, stock_br: 7, image_url: '/images/products/coffee-honey-pantry.jpg', desc: 'Single-origin medium roast specialty coffee from Lake Kivu.' },
      { sku: 'SEED-KFM-005', name: 'Nyungwe Pure Forest Honey 500g', category: 'Pantry & Grains', unit: 'jar', purchase_price: 4200, selling_price: 6500, min_stock: 10, stock_hq: 38, stock_br: 16, image_url: '/images/products/coffee-honey-pantry.jpg', desc: 'Unfiltered natural blossom honey harvested near Nyungwe.' },
      { sku: 'SEED-KFM-006', name: 'Cold-Pressed Sunflower Oil 2L', category: 'Pantry & Grains', unit: 'bottle', purchase_price: 3900, selling_price: 5200, min_stock: 12, stock_hq: 64, stock_br: 25, image_url: '/images/products/coffee-honey-pantry.jpg', desc: 'Refined cooking oil enriched with Vitamin A.' },
    ],
  },
  {
    key: 'techhub',
    business_code: 'SEED-ATH-02',
    slug: 'seed-africa-tech-hub',
    name: 'Africa Tech Hub',
    category: 'Electronics & Computers',
    description:
      'Authorized enterprise IT hardware, business laptops, POS terminals, and corporate accessories supplier in Kigali.',
    email: 'contact.techhub@demo.biztrade.africa',
    phone: '+250788420201',
    country: 'Rwanda',
    province: 'Kigali City',
    district: 'Nyarugenge',
    physical_address: 'KN 2 Ave, CHIC Building 2nd Floor, Kigali',
    currency_code: 'RWF',
    timezone: 'Africa/Kigali',
    tax_enabled: 1,
    default_tax_rate: 18,
    tax_identification_number: 'TIN-109551904',
    operating_hours: 'Mon-Sat 08:30 - 19:30',
    plan_code: 'enterprise',
    subscription_amount: 180000,
    branches: [
      { code: 'HQ-CHIC', name: 'CHIC Plaza Showroom HQ', province: 'Kigali City', district: 'Nyarugenge', address: 'KN 2 Ave, CHIC Mall', phone: '+250788420201', is_main: 1 },
      { code: 'BR-RMR', name: 'Remera Service & Pickup Hub', province: 'Kigali City', district: 'Gasabo', address: 'KG 17 Ave, Remera', phone: '+250788420202', is_main: 0 },
    ],
    categories: [
      { name: 'Laptops & Tablets', description: 'Business-grade computers and portable tablets' },
      { name: 'Accessories & Power', description: 'Chargers, power banks, and ergonomic peripherals' },
    ],
    suppliers: [
      { name: 'East Africa ICT Wholesale', contact_person: 'Patrick Mugisha', phone: '+250788530200', email: 'supply.ict@demo.biztrade.africa', address: 'Kigali Heights Wing B', balance: 850000 },
    ],
    products: [
      { sku: 'SEED-ATH-001', name: 'Lenovo ThinkPad E14 Business Laptop', category: 'Laptops & Tablets', unit: 'unit', purchase_price: 780000, selling_price: 940000, min_stock: 3, stock_hq: 12, stock_br: 5, image_url: '/images/products/laptop-tablet.jpg', desc: '14-inch FHD display, Core i5, 16GB RAM, 512GB NVMe SSD.' },
      { sku: 'SEED-ATH-002', name: 'Samsung Galaxy Tab A9+ 128GB', category: 'Laptops & Tablets', unit: 'unit', purchase_price: 265000, selling_price: 335000, min_stock: 4, stock_hq: 18, stock_br: 8, image_url: '/images/products/laptop-tablet.jpg', desc: 'Ideal 11-inch POS counter and field sales tablet.' },
      { sku: 'SEED-ATH-003', name: 'Anker 65W GaN USB-C Fast Charger', category: 'Accessories & Power', unit: 'unit', purchase_price: 28000, selling_price: 42000, min_stock: 8, stock_hq: 35, stock_br: 4, image_url: '/images/products/pos-accessories.jpg', desc: 'Dual-port compact GaN fast charger for laptops and phones.' },
      { sku: 'SEED-ATH-004', name: 'Logitech MX Anywhere 3S Mouse', category: 'Accessories & Power', unit: 'unit', purchase_price: 72000, selling_price: 98000, min_stock: 5, stock_hq: 22, stock_br: 10, image_url: '/images/products/pos-accessories.jpg', desc: 'Quiet-click wireless productivity mouse for multi-device work.' },
      { sku: 'SEED-ATH-005', name: 'Sunmi 80mm Thermal POS Printer', category: 'Accessories & Power', unit: 'unit', purchase_price: 95000, selling_price: 132000, min_stock: 4, stock_hq: 14, stock_br: 6, image_url: '/images/products/pos-accessories.jpg', desc: 'High-speed Bluetooth & USB receipt printer for retail counters.' },
    ],
  },
  {
    key: 'pharmacy',
    business_code: 'SEED-NCP-03',
    slug: 'seed-nyamirambo-care-pharmacy',
    name: 'Nyamirambo Care Pharmacy',
    category: 'Pharmacy & Healthcare',
    description:
      'Licensed community pharmacy offering wellness supplements, diagnostic devices, first-aid kits, and certified patient care.',
    email: 'contact.pharmacy@demo.biztrade.africa',
    phone: '+250788430301',
    country: 'Rwanda',
    province: 'Kigali City',
    district: 'Nyarugenge',
    physical_address: 'KN 169 St, Nyamirambo Biryogo, Kigali',
    currency_code: 'RWF',
    timezone: 'Africa/Kigali',
    tax_enabled: 0,
    default_tax_rate: 0,
    tax_identification_number: 'TIN-109612488',
    operating_hours: 'Mon-Sun 07:30 - 21:30',
    plan_code: 'starter',
    subscription_amount: 25000,
    branches: [
      { code: 'HQ-NYM', name: 'Nyamirambo Main Dispensary', province: 'Kigali City', district: 'Nyarugenge', address: 'KN 169 St, Nyamirambo', phone: '+250788430301', is_main: 1 },
    ],
    categories: [
      { name: 'Wellness & Vitamins', description: 'Daily immunity supplements and hydration packs' },
      { name: 'Medical Devices & First Aid', description: 'Thermometers, monitors, and emergency kits' },
    ],
    suppliers: [
      { name: 'Kigali MedSupply Co.', contact_person: 'Dr. Diane Uwase', phone: '+250788540300', email: 'supply.med@demo.biztrade.africa', address: 'Kicukiro Sonatubes, Kigali', balance: 120000 },
    ],
    products: [
      { sku: 'SEED-NCP-001', name: 'Vitamin C 1000mg Effervescent (20s)', category: 'Wellness & Vitamins', unit: 'tube', purchase_price: 3800, selling_price: 5500, min_stock: 15, stock_hq: 65, image_url: '/images/products/pharmacy-wellness.jpg' },
      { sku: 'SEED-NCP-002', name: 'Infrared Digital Forehead Thermometer', category: 'Medical Devices & First Aid', unit: 'unit', purchase_price: 16500, selling_price: 24000, min_stock: 5, stock_hq: 22, image_url: '/images/products/medical-kit.jpg' },
      { sku: 'SEED-NCP-003', name: 'Workplace First Aid Trauma Kit (45pc)', category: 'Medical Devices & First Aid', unit: 'kit', purchase_price: 21000, selling_price: 32000, min_stock: 6, stock_hq: 19, image_url: '/images/products/medical-kit.jpg' },
      { sku: 'SEED-NCP-004', name: 'Clinical Antiseptic Hand Gel 500ml', category: 'Medical Devices & First Aid', unit: 'bottle', purchase_price: 2900, selling_price: 4500, min_stock: 20, stock_hq: 90, image_url: '/images/products/pharmacy-wellness.jpg' },
    ],
  },
];

const SEEDED_USERS = [
  {
    key: 'freshmart_admin',
    full_name: 'Claire Uwimana',
    email: 'admin.freshmart@demo.biztrade.africa',
    phone: '+250788610101',
    kind: 'business_admin',
    business_key: 'freshmart',
    role_code: 'business_admin',
    job_title: 'Managing Director',
    all_branches_access: 1,
    branch_index: 0,
  },
  {
    key: 'freshmart_manager',
    full_name: 'Samuel Niyonzima',
    email: 'manager.freshmart@demo.biztrade.africa',
    phone: '+250788610102',
    kind: 'employee',
    business_key: 'freshmart',
    role_code: 'branch_manager',
    job_title: 'Branch Operations Manager',
    all_branches_access: 1,
    branch_index: 1,
  },
  {
    key: 'freshmart_cashier',
    full_name: 'Grace Mukeshimana',
    email: 'cashier.freshmart@demo.biztrade.africa',
    phone: '+250788610103',
    kind: 'employee',
    business_key: 'freshmart',
    role_code: 'cashier',
    job_title: 'Senior POS Cashier',
    all_branches_access: 0,
    branch_index: 0,
  },
  {
    key: 'techhub_admin',
    full_name: 'Emmanuel Rukundo',
    email: 'admin.techhub@demo.biztrade.africa',
    phone: '+250788620201',
    kind: 'business_admin',
    business_key: 'techhub',
    role_code: 'business_admin',
    job_title: 'Chief Executive Officer',
    all_branches_access: 1,
    branch_index: 0,
  },
  {
    key: 'techhub_accountant',
    full_name: 'Sandrine Irakoze',
    email: 'accountant.techhub@demo.biztrade.africa',
    phone: '+250788620202',
    kind: 'employee',
    business_key: 'techhub',
    role_code: 'accountant',
    job_title: 'Finance & Tax Accountant',
    all_branches_access: 1,
    branch_index: 0,
  },
  {
    key: 'pharmacy_admin',
    full_name: 'Dr. Olivier Habiyaremye',
    email: 'admin.pharmacy@demo.biztrade.africa',
    phone: '+250788630301',
    kind: 'business_admin',
    business_key: 'pharmacy',
    role_code: 'business_admin',
    job_title: 'Lead Pharmacist & Admin',
    all_branches_access: 1,
    branch_index: 0,
  },
  {
    key: 'customer_aline',
    full_name: 'Aline Mukamana',
    email: 'customer.aline@demo.biztrade.africa',
    phone: '+250788690001',
    kind: 'customer',
    address: 'KG 19 Ave, Kibagabaga, Kigali',
    city: 'Kigali',
  },
  {
    key: 'customer_eric',
    full_name: 'Eric Habimana',
    email: 'customer.eric@demo.biztrade.africa',
    phone: '+250788690002',
    kind: 'customer',
    address: 'KN 82 St, Nyarugenge, Kigali',
    city: 'Kigali',
  },
];

async function upsertSetting(txOrDb, key, value, userId = null) {
  const existing = await txOrDb.queryOne('SELECT id FROM platform_settings WHERE setting_key = ?', [key]);
  const val = String(value ?? '');
  if (existing) {
    await txOrDb.execute(
      `UPDATE platform_settings SET setting_value = ?, updated_by_user_id = ?, updated_at = datetime('now') WHERE id = ?`,
      [val, userId, existing.id]
    );
  } else {
    await txOrDb.execute(
      `INSERT INTO platform_settings (setting_key, setting_value, updated_by_user_id) VALUES (?, ?, ?)`,
      [key, val, userId]
    );
  }
}

async function readSetting(key, fallback = '') {
  const row = await queryOne('SELECT setting_value FROM platform_settings WHERE setting_key = ?', [key]);
  return row ? row.setting_value : fallback;
}

function parsePacks(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return { ...DEFAULT_SEEDER_PACKS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return { ...DEFAULT_SEEDER_PACKS };
  }
}

function invalidateAllSeederCaches(businessIds = [], userIds = []) {
  invalidatePrefix('public:businesses:');
  invalidatePrefix('public:products:');
  invalidatePrefix('public:storefront:');
  invalidatePrefix('public:jobs:');
  invalidatePrefix('dashboard:');
  invalidateCache('public:platform-config');
  invalidateCache('system:runtime-flags');
  invalidateCache('sitemap:xml');
  for (const bizId of businessIds) {
    if (bizId) invalidateBusinessTenantCache(Number(bizId));
  }
  for (const uid of userIds) {
    if (uid) invalidateUserAuthCache(Number(uid), '');
  }
}

export async function getSeederStatus() {
  const [
    stateVal,
    lastRunAt,
    lastRunBy,
    autoBootstrap,
    packsRaw,
    seededBusinesses,
    seededUsers,
    countsRow,
  ] = await Promise.all([
    readSetting('test_seeder_state', 'not_run'),
    readSetting('test_seeder_last_run_at', ''),
    readSetting('test_seeder_last_run_by', ''),
    readSetting('test_seeder_auto_bootstrap', '1'),
    readSetting('test_seeder_packs_json', JSON.stringify(DEFAULT_SEEDER_PACKS)),
    query(
      `SELECT b.id, b.business_code, b.name, b.slug, b.category, b.district, b.currency_code, b.status,
              b.is_public_listed, b.created_at,
              (SELECT COUNT(*) FROM branches br WHERE br.business_id = b.id) AS branch_count,
              (SELECT COUNT(*) FROM products p WHERE p.business_id = b.id) AS product_count,
              (SELECT COUNT(*) FROM sales s WHERE s.business_id = b.id) AS sales_count,
              (SELECT COUNT(*) FROM orders o WHERE o.business_id = b.id) AS orders_count,
              (SELECT COUNT(*) FROM job_vacancies jv WHERE jv.business_id = b.id) AS vacancy_count,
              (SELECT COUNT(*) FROM business_members bm WHERE bm.business_id = b.id AND bm.status = 'active') AS staff_count
       FROM businesses b
       WHERE (b.business_code LIKE 'SEED-%' OR b.slug LIKE 'seed-%') AND b.deleted_at IS NULL
       ORDER BY b.id ASC`
    ),
    query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.is_email_verified, u.last_login_at,
              bm.job_title, r.code AS role_code, r.name AS role_name, b.name AS business_name, b.id AS business_id
       FROM users u
       LEFT JOIN business_members bm ON bm.user_id = u.id
       LEFT JOIN roles r ON r.id = bm.role_id
       LEFT JOIN businesses b ON b.id = bm.business_id AND b.deleted_at IS NULL
       WHERE u.email LIKE ? AND u.is_platform_admin = 0
       ORDER BY u.id ASC`,
      [`%${SEEDER_EMAIL_DOMAIN}`]
    ),
    queryOne(
      `SELECT
         (SELECT COUNT(*) FROM products p JOIN businesses b ON b.id = p.business_id WHERE (b.business_code LIKE 'SEED-%' OR b.slug LIKE 'seed-%') AND b.deleted_at IS NULL) AS seeded_products,
         (SELECT COUNT(*) FROM sales s WHERE s.reference_number LIKE 'SEED-SALE-%') AS seeded_sales,
         (SELECT COUNT(*) FROM orders o WHERE o.order_number LIKE 'SEED-ORD-%') AS seeded_orders,
         (SELECT COUNT(*) FROM job_vacancies jv WHERE jv.slug LIKE 'seed-%') AS seeded_vacancies,
         (SELECT COUNT(*) FROM job_applications ja WHERE ja.reference_number LIKE 'SEED-APP-%') AS seeded_applications,
         (SELECT COUNT(*) FROM support_tickets st WHERE st.subject LIKE '[TEST SEED]%') AS seeded_tickets,
         (SELECT COUNT(*) FROM contact_inquiries ci WHERE ci.email LIKE ? OR ci.message LIKE '[TEST SEED]%') AS seeded_inquiries`,
      [`%${SEEDER_EMAIL_DOMAIN}`]
    ),
  ]);

  const effectiveState =
    seededBusinesses.length > 0 || seededUsers.length > 0
      ? 'seeded'
      : stateVal === 'purged'
        ? 'purged'
        : 'empty';

  const defByEmail = new Map(SEEDED_USERS.map((u) => [u.email, u]));
  const testAccounts = seededUsers.map((u) => {
    const def = defByEmail.get(u.email);
    return {
      id: u.id,
      full_name: u.full_name,
      email: u.email,
      phone: u.phone,
      is_active: Boolean(u.is_active),
      is_email_verified: Boolean(u.is_email_verified),
      account_type: def?.kind || (u.business_id ? 'employee' : 'customer'),
      role_label: u.role_name || (def?.kind === 'customer' ? 'Customer' : 'Member'),
      job_title: u.job_title || null,
      business_id: u.business_id || null,
      business_name: u.business_name || null,
      default_password: SEEDER_DEFAULT_PASSWORD,
      last_login_at: u.last_login_at,
    };
  });

  return {
    state: effectiveState,
    auto_bootstrap: autoBootstrap !== '0',
    last_run_at: lastRunAt || null,
    last_run_by: lastRunBy || null,
    default_password: SEEDER_DEFAULT_PASSWORD,
    packs: parsePacks(packsRaw),
    counts: {
      businesses: seededBusinesses.length,
      users: testAccounts.length,
      products: Number(countsRow?.seeded_products || 0),
      sales: Number(countsRow?.seeded_sales || 0),
      orders: Number(countsRow?.seeded_orders || 0),
      vacancies: Number(countsRow?.seeded_vacancies || 0),
      applications: Number(countsRow?.seeded_applications || 0),
      tickets: Number(countsRow?.seeded_tickets || 0),
      inquiries: Number(countsRow?.seeded_inquiries || 0),
    },
    seeded_businesses: seededBusinesses,
    test_accounts: testAccounts,
  };
}

export async function purgeTestSeeder({ triggeredByUserId = null } = {}) {
  const seededBizRows = await query(
    `SELECT id FROM businesses WHERE business_code LIKE 'SEED-%' OR slug LIKE 'seed-%'`
  );
  const seededUserRows = await query(
    `SELECT id FROM users WHERE email LIKE ? AND is_platform_admin = 0`,
    [`%${SEEDER_EMAIL_DOMAIN}`]
  );

  const bizIds = seededBizRows.map((b) => Number(b.id));
  const userIds = seededUserRows.map((u) => Number(u.id));

  await transaction(async (tx) => {
    // 1. Support tickets & contact inquiries created by seeder
    await tx.execute(`DELETE FROM support_tickets WHERE subject LIKE '[TEST SEED]%'`);
    await tx.execute(
      `DELETE FROM contact_inquiries WHERE email LIKE ? OR message LIKE '[TEST SEED]%'`,
      [`%${SEEDER_EMAIL_DOMAIN}`]
    );

    // 2. Recruitment records created by seeder
    const appRows = await tx.query(`SELECT id FROM job_applications WHERE reference_number LIKE 'SEED-APP-%'`);
    if (appRows.length > 0) {
      const appPh = appRows.map(() => '?').join(',');
      const appIds = appRows.map((a) => a.id);
      await tx.execute(`DELETE FROM applicant_education WHERE application_id IN (${appPh})`, appIds);
      await tx.execute(`DELETE FROM applicant_experiences WHERE application_id IN (${appPh})`, appIds);
      await tx.execute(`DELETE FROM applicant_skills WHERE application_id IN (${appPh})`, appIds);
      await tx.execute(`DELETE FROM application_status_history WHERE application_id IN (${appPh})`, appIds);
      await tx.execute(`DELETE FROM job_applications WHERE id IN (${appPh})`, appIds);
    }
    await tx.execute(`DELETE FROM job_vacancies WHERE slug LIKE 'seed-%'`);

    // 3. Seeded businesses & all tenant child records
    if (bizIds.length > 0) {
      const bizPh = bizIds.map(() => '?').join(',');
      const saleRows = await tx.query(`SELECT id FROM sales WHERE business_id IN (${bizPh})`, bizIds);
      if (saleRows.length > 0) {
        const sPh = saleRows.map(() => '?').join(',');
        const sIds = saleRows.map((s) => s.id);
        await tx.execute(`DELETE FROM refunds WHERE sale_id IN (${sPh})`, sIds);
        await tx.execute(`DELETE FROM receipts WHERE sale_id IN (${sPh})`, sIds);
        await tx.execute(`DELETE FROM sale_items WHERE sale_id IN (${sPh})`, sIds);
      }

      const orderRows = await tx.query(`SELECT id FROM orders WHERE business_id IN (${bizPh})`, bizIds);
      if (orderRows.length > 0) {
        const oPh = orderRows.map(() => '?').join(',');
        const oIds = orderRows.map((o) => o.id);
        await tx.execute(`DELETE FROM order_status_history WHERE order_id IN (${oPh})`, oIds);
        await tx.execute(`DELETE FROM order_items WHERE order_id IN (${oPh})`, oIds);
      }

      await tx.execute(`DELETE FROM job_interviews WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM recruitment_notes WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM application_documents WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM payroll_due_alerts WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM payroll_transactions WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM payroll_batches WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM employee_payroll_configs WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM business_payroll_ledger WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM business_payroll_accounts WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM product_reviews WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM product_images WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM cashier_shifts WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM payments WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM sales WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM orders WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM expenses WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM income WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM expense_categories WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM stock_transfers WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM stock_movements WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM inventory WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM products WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM categories WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM supplier_payments WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM purchase_orders WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM suppliers WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM customers WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM tasks WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM announcements WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM messages WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM activity_logs WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM business_activity_logs WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM business_videos WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM subscription_payments WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM subscriptions WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM business_admins WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM business_members WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM business_settings WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM branches WHERE business_id IN (${bizPh})`, bizIds);
      await tx.execute(`DELETE FROM businesses WHERE id IN (${bizPh})`, bizIds);
    }

    // 4. Seeded test user accounts (strictly restricted to @demo.biztrade.africa non-admin accounts)
    if (userIds.length > 0) {
      const uPh = userIds.map(() => '?').join(',');
      await tx.execute(`DELETE FROM otp_tokens WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM email_verifications WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM password_resets WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM email_change_requests WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM product_reviews WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM user_sessions WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM notifications WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM notification_preferences WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM customer_profiles WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM activity_logs WHERE user_id IN (${uPh})`, userIds);
      await tx.execute(`DELETE FROM users WHERE id IN (${uPh})`, userIds);
    }

    await upsertSetting(tx, 'test_seeder_state', 'purged', triggeredByUserId);
  });

  invalidateAllSeederCaches(bizIds, userIds);
  return {
    removedBusinesses: bizIds.length,
    removedUsers: userIds.length,
  };
}

export async function runTestSeeder({
  packs = null,
  mode = 'seed',
  triggeredByUserId = null,
  triggeredByLabel = 'Super Admin',
} = {}) {
  const activePacks = {
    ...DEFAULT_SEEDER_PACKS,
    ...(packs && typeof packs === 'object' ? packs : {}),
  };

  if (mode === 'reseed') {
    await purgeTestSeeder({ triggeredByUserId });
  }

  // Team accounts & commerce/recruitment depend on businesses_catalog if businesses don't exist yet
  const needsBusinesses =
    activePacks.businesses_catalog ||
    activePacks.team_accounts ||
    activePacks.commerce_finance ||
    activePacks.recruitment;

  const passwordHash = await bcrypt.hash(SEEDER_DEFAULT_PASSWORD, 10);
  const superAdminRow = await queryOne(
    `SELECT id FROM users WHERE is_platform_admin = 1 AND is_active = 1 ORDER BY id ASC LIMIT 1`
  );
  const fallbackOwnerId = triggeredByUserId || superAdminRow?.id || 1;

  const summary = {
    businessesCreated: 0,
    usersCreated: 0,
    productsCreated: 0,
    salesCreated: 0,
    ordersCreated: 0,
    vacanciesCreated: 0,
    applicationsCreated: 0,
    ticketsCreated: 0,
    inquiriesCreated: 0,
  };

  const touchedBizIds = [];
  const touchedUserIds = [];

  await transaction(async (tx) => {
    const roleRows = await tx.query('SELECT id, code FROM roles');
    const roleByCode = new Map(roleRows.map((r) => [r.code, r.id]));
    const planRows = await tx.query('SELECT id, code FROM subscription_plans');
    const planByCode = new Map(planRows.map((p) => [p.code, p.id]));

    const userIdByKey = new Map();
    const businessByKey = new Map();
    const productBySku = new Map();

    // Pre-create or resolve seeded user accounts first if team_accounts is active
    if (activePacks.team_accounts) {
      for (const uDef of SEEDED_USERS) {
        const existing = await tx.queryOne('SELECT id FROM users WHERE email = ?', [uDef.email]);
        let uid = existing?.id;
        if (!uid) {
          const ins = await tx.execute(
            `INSERT INTO users (full_name, email, phone, password_hash, must_change_password, is_email_verified, whatsapp_available, is_active, is_platform_admin)
             VALUES (?, ?, ?, ?, 0, 1, 1, 1, 0)`,
            [uDef.full_name, uDef.email, uDef.phone, passwordHash]
          );
          uid = ins.insertId;
          await tx.execute('INSERT INTO notification_preferences (user_id) VALUES (?)', [uid]);
          if (uDef.kind === 'customer') {
            await tx.execute(
              `INSERT INTO customer_profiles (user_id, default_address, city, country, preferred_currency, loyalty_tier, notes)
               VALUES (?, ?, ?, 'Rwanda', 'RWF', 'gold', 'Test customer profile managed by Super Admin seeder')`,
              [uid, uDef.address || 'Kigali', uDef.city || 'Kigali']
            );
          }
          summary.usersCreated += 1;
        }
        userIdByKey.set(uDef.key, uid);
        touchedUserIds.push(uid);
      }
    }

    // Create/resolve seeded businesses, branches, memberships, categories, suppliers, products & inventory
    if (needsBusinesses) {
      for (const bDef of SEEDED_BUSINESSES) {
        const adminDef = SEEDED_USERS.find((u) => u.business_key === bDef.key && u.kind === 'business_admin');
        const ownerUserId = (adminDef && userIdByKey.get(adminDef.key)) || fallbackOwnerId;

        let biz = await tx.queryOne('SELECT id FROM businesses WHERE business_code = ? OR slug = ?', [
          bDef.business_code,
          bDef.slug,
        ]);
        let businessId = biz?.id;

        if (!businessId && activePacks.businesses_catalog) {
          const bRes = await tx.execute(
            `INSERT INTO businesses
              (business_code, owner_user_id, name, slug, category, description, email, phone, country, province, district, physical_address, currency_code, timezone, tax_enabled, default_tax_rate, tax_identification_number, operating_hours, is_public_listed, phone_on_whatsapp, setup_completed, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 'active')`,
            [
              bDef.business_code,
              ownerUserId,
              bDef.name,
              bDef.slug,
              bDef.category,
              bDef.description,
              bDef.email,
              bDef.phone,
              bDef.country,
              bDef.province,
              bDef.district,
              bDef.physical_address,
              bDef.currency_code,
              bDef.timezone,
              bDef.tax_enabled,
              bDef.default_tax_rate,
              bDef.tax_identification_number,
              bDef.operating_hours,
            ]
          );
          businessId = bRes.insertId;
          summary.businessesCreated += 1;

          await tx.execute(
            `INSERT INTO business_settings (business_id, language, receipt_header, receipt_footer, enabled_payment_methods)
             VALUES (?, 'en', ?, 'Powered by BizTrade Africa', ?)`,
            [
              businessId,
              `Thank you for shopping at ${bDef.name}`,
              JSON.stringify(['cash', 'mtn_momo', 'airtel_money', 'bank_transfer', 'card']),
            ]
          );

          for (const ec of ['Rent & Utilities', 'Transport & Delivery', 'Salaries & Wages', 'Supplies & Packaging']) {
            await tx.execute('INSERT INTO expense_categories (business_id, name) VALUES (?, ?)', [businessId, ec]);
          }

          const planId = planByCode.get(bDef.plan_code) || planByCode.get('starter') || Array.from(planByCode.values())[0];
          if (planId) {
            const subRes = await tx.execute(
              `INSERT INTO subscriptions (business_id, plan_id, billing_cycle, status, ends_at)
               VALUES (?, ?, 'monthly', 'active', datetime('now', '+60 days'))`,
              [businessId, planId]
            );
            await tx.execute(
              `INSERT INTO subscription_payments (subscription_id, business_id, amount_rwf, payment_method, reference_number, status)
               VALUES (?, ?, ?, 'mtn_momo', ?, 'verified')`,
              [subRes.insertId, businessId, bDef.subscription_amount, `SEED-SUB-${bDef.key.toUpperCase()}-01`]
            );
          }
        }

        if (!businessId) continue;
        touchedBizIds.push(businessId);

        // Ensure branches
        const branchIds = [];
        for (const brDef of bDef.branches) {
          let br = await tx.queryOne('SELECT id FROM branches WHERE business_id = ? AND code = ?', [
            businessId,
            brDef.code,
          ]);
          if (!br && activePacks.businesses_catalog) {
            const brRes = await tx.execute(
              `INSERT INTO branches (business_id, name, code, province, district, address, phone, manager_user_id, is_main, is_active)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
              [
                businessId,
                brDef.name,
                brDef.code,
                brDef.province,
                brDef.district,
                brDef.address,
                brDef.phone,
                ownerUserId,
                brDef.is_main,
              ]
            );
            br = { id: brRes.insertId };
          }
          if (br) branchIds.push(br.id);
        }

        // Ensure team members & primary business admin bindings
        if (activePacks.team_accounts) {
          const bizUsers = SEEDED_USERS.filter((u) => u.business_key === bDef.key);
          for (const uDef of bizUsers) {
            const uid = userIdByKey.get(uDef.key);
            if (!uid) continue;
            const roleId = roleByCode.get(uDef.role_code);
            const branchId = branchIds[uDef.branch_index] || branchIds[0] || null;
            if (uDef.kind === 'business_admin') {
              const existingBa = await tx.queryOne(
                'SELECT id FROM business_admins WHERE business_id = ? AND user_id = ?',
                [businessId, uid]
              );
              if (!existingBa) {
                await tx.execute(
                  `INSERT INTO business_admins (business_id, user_id, is_primary, assigned_by_admin_id, activated_at, status)
                   VALUES (?, ?, 1, ?, datetime('now'), 'active')`,
                  [businessId, uid, fallbackOwnerId]
                );
              }
            }
            const existingBm = await tx.queryOne(
              'SELECT id FROM business_members WHERE business_id = ? AND user_id = ?',
              [businessId, uid]
            );
            if (!existingBm && roleId) {
              await tx.execute(
                `INSERT INTO business_members (business_id, user_id, role_id, assigned_branch_id, all_branches_access, job_title, status)
                 VALUES (?, ?, ?, ?, ?, ?, 'active')`,
                [businessId, uid, roleId, branchId, uDef.all_branches_access, uDef.job_title]
              );
            }
          }
        }

        // Categories, suppliers, products, inventory
        const categoryIdByName = new Map();
        const supplierIds = [];
        if (activePacks.businesses_catalog) {
          for (const cDef of bDef.categories) {
            let cat = await tx.queryOne('SELECT id FROM categories WHERE business_id = ? AND name = ?', [
              businessId,
              cDef.name,
            ]);
            if (!cat) {
              const cRes = await tx.execute(
                'INSERT INTO categories (business_id, name, description) VALUES (?, ?, ?)',
                [businessId, cDef.name, cDef.description]
              );
              cat = { id: cRes.insertId };
            }
            categoryIdByName.set(cDef.name, cat.id);
          }

          for (const sDef of bDef.suppliers) {
            let sup = await tx.queryOne('SELECT id FROM suppliers WHERE business_id = ? AND email = ?', [
              businessId,
              sDef.email,
            ]);
            if (!sup) {
              const sRes = await tx.execute(
                `INSERT INTO suppliers (business_id, name, contact_person, phone, email, address, notes, outstanding_balance, status)
                 VALUES (?, ?, ?, ?, ?, ?, 'Seeded test supplier', ?, 'active')`,
                [businessId, sDef.name, sDef.contact_person, sDef.phone, sDef.email, sDef.address, sDef.balance]
              );
              sup = { id: sRes.insertId };
            }
            supplierIds.push(sup.id);
          }

          for (const pDef of bDef.products) {
            let prod = await tx.queryOne('SELECT id, name, purchase_price, selling_price, image_url FROM products WHERE business_id = ? AND sku = ?', [
              businessId,
              pDef.sku,
            ]);
            if (!prod) {
              const pRes = await tx.execute(
                `INSERT INTO products (business_id, category_id, supplier_id, name, sku, description, unit, purchase_price, selling_price, min_stock, image_url, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
                [
                  businessId,
                  categoryIdByName.get(pDef.category) || null,
                  supplierIds[0] || null,
                  pDef.name,
                  pDef.sku,
                  pDef.desc || `${pDef.name} — verified quality supply from ${bDef.name}.`,
                  pDef.unit,
                  pDef.purchase_price,
                  pDef.selling_price,
                  pDef.min_stock,
                  pDef.image_url || null,
                ]
              );
              prod = {
                id: pRes.insertId,
                name: pDef.name,
                purchase_price: pDef.purchase_price,
                selling_price: pDef.selling_price,
                image_url: pDef.image_url || null,
              };
              summary.productsCreated += 1;

              if (pDef.image_url) {
                await tx.execute(
                  `INSERT INTO product_images (business_id, product_id, image_url, is_primary, sort_order)
                   VALUES (?, ?, ?, 1, 0)`,
                  [businessId, prod.id, pDef.image_url]
                );
              }

              const stockMap = [pDef.stock_hq ?? 30, pDef.stock_br ?? 15];
              for (let bi = 0; bi < branchIds.length; bi += 1) {
                const branchId = branchIds[bi];
                const qty = stockMap[bi] ?? 15;
                await tx.execute(
                  'INSERT INTO inventory (business_id, branch_id, product_id, quantity) VALUES (?, ?, ?, ?)',
                  [businessId, branchId, prod.id, qty]
                );
                await tx.execute(
                  `INSERT INTO stock_movements (business_id, branch_id, product_id, movement_type, quantity_change, previous_quantity, new_quantity, reason, related_type, user_id)
                   VALUES (?, ?, ?, 'opening_stock', ?, 0, ?, 'Initial test seeder stock', 'seeder', ?)`,
                  [businessId, branchId, prod.id, qty, qty, ownerUserId]
                );
              }
            } else if (pDef.image_url && !prod.image_url) {
              await tx.execute('UPDATE products SET image_url = ? WHERE id = ?', [pDef.image_url, prod.id]);
              const existingImg = await tx.queryOne('SELECT id FROM product_images WHERE product_id = ? LIMIT 1', [prod.id]);
              if (!existingImg) {
                await tx.execute(
                  `INSERT INTO product_images (business_id, product_id, image_url, is_primary, sort_order)
                   VALUES (?, ?, ?, 1, 0)`,
                  [businessId, prod.id, pDef.image_url]
                );
              }
            }
            productBySku.set(pDef.sku, prod);
          }
        } else {
          const existingProducts = await tx.query(
            'SELECT id, sku, name, purchase_price, selling_price FROM products WHERE business_id = ?',
            [businessId]
          );
          for (const p of existingProducts) {
            productBySku.set(p.sku, p);
          }
        }

        businessByKey.set(bDef.key, {
          id: businessId,
          name: bDef.name,
          ownerUserId,
          branchIds,
        });
      }
    }

    // Commerce, POS Sales, Orders, Expenses, Income & Tasks
    if (activePacks.commerce_finance && businessByKey.size > 0) {
      const alineUserId = userIdByKey.get('customer_aline') || null;
      const ericUserId = userIdByKey.get('customer_eric') || null;
      const freshmart = businessByKey.get('freshmart');
      const techhub = businessByKey.get('techhub');
      const pharmacy = businessByKey.get('pharmacy');

      // Seed CRM customer rows per business
      const crmCustomerMap = new Map();
      for (const [bKey, bCtx] of businessByKey.entries()) {
        const crmDefs = [
          {
            key: `${bKey}_aline`,
            user_id: alineUserId,
            full_name: 'Aline Mukamana',
            phone: '+250788690001',
            email: 'customer.aline@demo.biztrade.africa',
            address: 'KG 19 Ave, Kibagabaga, Kigali',
            customer_type: 'vip',
            points: 180,
          },
          {
            key: `${bKey}_eric`,
            user_id: ericUserId,
            full_name: 'Eric Habimana',
            phone: '+250788690002',
            email: 'customer.eric@demo.biztrade.africa',
            address: 'KN 82 St, Nyarugenge, Kigali',
            customer_type: 'retail',
            points: 75,
          },
        ];
        for (const c of crmDefs) {
          let row = await tx.queryOne(
            'SELECT id FROM customers WHERE business_id = ? AND phone = ?',
            [bCtx.id, c.phone]
          );
          if (!row) {
            const cIns = await tx.execute(
              `INSERT INTO customers (business_id, user_id, full_name, phone, email, address, customer_type, loyalty_points, notes, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Seeded test CRM customer', 'active')`,
              [bCtx.id, c.user_id, c.full_name, c.phone, c.email, c.address, c.customer_type, c.points]
            );
            row = { id: cIns.insertId };
          }
          crmCustomerMap.set(c.key, row.id);
        }
      }

      const posSalesBlueprint = [
        freshmart && {
          ref: 'SEED-SALE-KFM-01',
          biz: freshmart,
          branchIdx: 0,
          customerId: crmCustomerMap.get('freshmart_aline') || null,
          cashierId: userIdByKey.get('freshmart_cashier') || freshmart.ownerUserId,
          method: 'mtn_momo',
          daysAgo: 2,
          items: [
            { sku: 'SEED-KFM-001', qty: 4 },
            { sku: 'SEED-KFM-003', qty: 2 },
            { sku: 'SEED-KFM-005', qty: 2 },
          ],
        },
        freshmart && {
          ref: 'SEED-SALE-KFM-02',
          biz: freshmart,
          branchIdx: 1,
          customerId: crmCustomerMap.get('freshmart_eric') || null,
          cashierId: userIdByKey.get('freshmart_manager') || freshmart.ownerUserId,
          method: 'cash',
          daysAgo: 1,
          items: [
            { sku: 'SEED-KFM-002', qty: 10 },
            { sku: 'SEED-KFM-004', qty: 3 },
          ],
        },
        techhub && {
          ref: 'SEED-SALE-ATH-01',
          biz: techhub,
          branchIdx: 0,
          customerId: crmCustomerMap.get('techhub_aline') || null,
          cashierId: techhub.ownerUserId,
          method: 'bank_transfer',
          daysAgo: 3,
          items: [
            { sku: 'SEED-ATH-001', qty: 1 },
            { sku: 'SEED-ATH-004', qty: 2 },
          ],
        },
        pharmacy && {
          ref: 'SEED-SALE-NCP-01',
          biz: pharmacy,
          branchIdx: 0,
          customerId: crmCustomerMap.get('pharmacy_eric') || null,
          cashierId: pharmacy.ownerUserId,
          method: 'mtn_momo',
          daysAgo: 1,
          items: [
            { sku: 'SEED-NCP-001', qty: 4 },
            { sku: 'SEED-NCP-002', qty: 1 },
          ],
        },
        freshmart && {
          ref: 'SEED-SALE-KFM-03',
          biz: freshmart,
          branchIdx: 0,
          customerId: crmCustomerMap.get('freshmart_aline') || null,
          cashierId: userIdByKey.get('freshmart_cashier') || freshmart.ownerUserId,
          method: 'mtn_momo',
          daysAgo: 0,
          items: [
            { sku: 'SEED-KFM-001', qty: 6 },
            { sku: 'SEED-KFM-004', qty: 2 },
          ],
        },
        freshmart && {
          ref: 'SEED-SALE-KFM-04',
          biz: freshmart,
          branchIdx: 1,
          customerId: crmCustomerMap.get('freshmart_eric') || null,
          cashierId: userIdByKey.get('freshmart_manager') || freshmart.ownerUserId,
          method: 'cash',
          daysAgo: 0,
          items: [
            { sku: 'SEED-KFM-003', qty: 2 },
            { sku: 'SEED-KFM-005', qty: 1 },
          ],
        },
        techhub && {
          ref: 'SEED-SALE-ATH-02',
          biz: techhub,
          branchIdx: 0,
          customerId: crmCustomerMap.get('techhub_aline') || null,
          cashierId: techhub.ownerUserId,
          method: 'card',
          daysAgo: 0,
          items: [
            { sku: 'SEED-ATH-002', qty: 1 },
            { sku: 'SEED-ATH-003', qty: 2 },
          ],
        },
      ].filter(Boolean);

      for (const sDef of posSalesBlueprint) {
        const existingSale = await tx.queryOne(
          'SELECT id FROM sales WHERE business_id = ? AND reference_number = ?',
          [sDef.biz.id, sDef.ref]
        );
        if (existingSale) continue;

        const lineItems = sDef.items
          .map((it) => {
            const p = productBySku.get(it.sku);
            return p ? { product: p, qty: it.qty } : null;
          })
          .filter(Boolean);
        if (lineItems.length === 0) continue;

        const subtotal = lineItems.reduce((acc, it) => acc + Number(it.product.selling_price) * it.qty, 0);
        const branchId = sDef.biz.branchIds[sDef.branchIdx] || sDef.biz.branchIds[0];
        if (!branchId) continue;

        const createdExpr = sDef.daysAgo === 0 ? "datetime('now')" : `datetime('now', '-${sDef.daysAgo} days')`;
        const saleRes = await tx.execute(
          `INSERT INTO sales (business_id, branch_id, customer_id, cashier_user_id, reference_number, subtotal, discount_amount, tax_amount, total_amount, amount_paid, balance_due, sale_status, payment_status, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 0, 'completed', 'paid', 'Seeded test POS transaction', ${createdExpr})`,
          [sDef.biz.id, branchId, sDef.customerId, sDef.cashierId, sDef.ref, subtotal, subtotal, subtotal]
        );
        const saleId = saleRes.insertId;
        summary.salesCreated += 1;

        for (const it of lineItems) {
          await tx.execute(
            `INSERT INTO sale_items (business_id, sale_id, product_id, product_name, quantity, unit_cost, unit_price, line_total)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              sDef.biz.id,
              saleId,
              it.product.id,
              it.product.name,
              it.qty,
              it.product.purchase_price,
              it.product.selling_price,
              Number(it.product.selling_price) * it.qty,
            ]
          );
        }

        await tx.execute(
          `INSERT INTO payments (business_id, branch_id, sale_id, customer_id, payment_method, amount, external_reference, verification_status, recorded_by_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'verified', ?)`,
          [sDef.biz.id, branchId, saleId, sDef.customerId, sDef.method, subtotal, `PAY-${sDef.ref}`, sDef.cashierId]
        );

        await tx.execute(
          `INSERT INTO receipts (business_id, sale_id, receipt_number, payload_json)
           VALUES (?, ?, ?, ?)`,
          [
            sDef.biz.id,
            saleId,
            `RCPT-${sDef.ref}`,
            JSON.stringify({ reference_number: sDef.ref, total_amount: subtotal, seeded: true }),
          ]
        );
      }

      // Seed active and closed cashier shifts for real-time Branch Overview telemetry
      const shiftBlueprints = [
        freshmart && freshmart.branchIds[0] && {
          bizId: freshmart.id,
          branchId: freshmart.branchIds[0],
          userId: userIdByKey.get('freshmart_cashier') || freshmart.ownerUserId,
          status: 'open',
          openingCash: 50000,
          notes: '[TEST SEED] Morning retail counter shift',
        },
        freshmart && freshmart.branchIds[1] && {
          bizId: freshmart.id,
          branchId: freshmart.branchIds[1],
          userId: userIdByKey.get('freshmart_manager') || freshmart.ownerUserId,
          status: 'closed',
          openingCash: 40000,
          closingCash: 67500,
          expectedCash: 67500,
          notes: '[TEST SEED] Previous branch shift reconciled',
        },
        techhub && techhub.branchIds[0] && {
          bizId: techhub.id,
          branchId: techhub.branchIds[0],
          userId: techhub.ownerUserId,
          status: 'open',
          openingCash: 120000,
          notes: '[TEST SEED] CHIC Showroom terminal shift',
        },
      ].filter(Boolean);

      for (const sh of shiftBlueprints) {
        const existingShift = await tx.queryOne(
          'SELECT id FROM cashier_shifts WHERE business_id = ? AND branch_id = ? AND user_id = ? LIMIT 1',
          [sh.bizId, sh.branchId, sh.userId]
        );
        if (!existingShift) {
          await tx.execute(
            `INSERT INTO cashier_shifts (business_id, branch_id, user_id, status, opening_cash, closing_cash, expected_cash, notes, closed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${sh.status === 'closed' ? "datetime('now')" : 'NULL'})`,
            [
              sh.bizId,
              sh.branchId,
              sh.userId,
              sh.status,
              sh.openingCash,
              sh.closingCash ?? null,
              sh.expectedCash ?? null,
              sh.notes,
            ]
          );
        }
      }

      // Seed Customer Marketplace Orders
      const ordersBlueprint = [
        freshmart && {
          orderNumber: 'SEED-ORD-KFM-101',
          biz: freshmart,
          customerUserId: alineUserId,
          customerId: crmCustomerMap.get('freshmart_aline') || null,
          customerName: 'Aline Mukamana',
          customerPhone: '+250788690001',
          deliveryAddress: 'KG 19 Ave, Kibagabaga, Kigali',
          orderStatus: 'confirmed',
          paymentStatus: 'paid',
          items: [
            { sku: 'SEED-KFM-001', qty: 2 },
            { sku: 'SEED-KFM-004', qty: 1 },
          ],
        },
        techhub && {
          orderNumber: 'SEED-ORD-ATH-102',
          biz: techhub,
          customerUserId: ericUserId,
          customerId: crmCustomerMap.get('techhub_eric') || null,
          customerName: 'Eric Habimana',
          customerPhone: '+250788690002',
          deliveryAddress: 'KN 82 St, Nyarugenge, Kigali',
          orderStatus: 'pending',
          paymentStatus: 'unpaid',
          items: [
            { sku: 'SEED-ATH-003', qty: 2 },
            { sku: 'SEED-ATH-004', qty: 1 },
          ],
        },
      ].filter(Boolean);

      for (const oDef of ordersBlueprint) {
        const existingOrd = await tx.queryOne('SELECT id FROM orders WHERE order_number = ?', [oDef.orderNumber]);
        if (existingOrd) continue;

        const items = oDef.items
          .map((it) => {
            const p = productBySku.get(it.sku);
            return p ? { product: p, qty: it.qty } : null;
          })
          .filter(Boolean);
        if (items.length === 0) continue;

        const total = items.reduce((acc, it) => acc + Number(it.product.selling_price) * it.qty, 0);
        const branchId = oDef.biz.branchIds[0];
        if (!branchId) continue;

        const oRes = await tx.execute(
          `INSERT INTO orders (business_id, branch_id, customer_id, customer_user_id, order_number, customer_name, customer_phone, delivery_address, order_status, payment_status, total_amount, assigned_user_id, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Seeded test marketplace order')`,
          [
            oDef.biz.id,
            branchId,
            oDef.customerId,
            oDef.customerUserId,
            oDef.orderNumber,
            oDef.customerName,
            oDef.customerPhone,
            oDef.deliveryAddress,
            oDef.orderStatus,
            oDef.paymentStatus,
            total,
            oDef.biz.ownerUserId,
          ]
        );
        const orderId = oRes.insertId;
        summary.ordersCreated += 1;

        for (const it of items) {
          await tx.execute(
            `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price)
             VALUES (?, ?, ?, ?, ?)`,
            [orderId, it.product.id, it.product.name, it.qty, it.product.selling_price]
          );
        }

        await tx.execute(
          `INSERT INTO order_status_history (order_id, old_status, new_status, changed_by_user_id, note)
           VALUES (?, NULL, ?, ?, 'Created by Super Admin Test Seeder')`,
          [orderId, oDef.orderStatus, oDef.biz.ownerUserId]
        );
      }

      // Seed Expenses, Income, Tasks & Announcements for seeded businesses
      for (const [bKey, bCtx] of businessByKey.entries()) {
        const branchId = bCtx.branchIds[0];
        if (!branchId) continue;
        const existingExp = await tx.queryOne(
          `SELECT id FROM expenses WHERE business_id = ? AND title LIKE '[TEST SEED]%' LIMIT 1`,
          [bCtx.id]
        );
        if (!existingExp) {
          await tx.execute(
            `INSERT INTO expenses (business_id, branch_id, category_name, title, description, amount, payment_method, approval_status, recorded_by_user_id, approved_by_user_id, expense_date)
             VALUES (?, ?, 'Rent & Utilities', ?, 'Monthly showroom power, fiber internet & water utility check', ?, 'mtn_momo', 'approved', ?, ?, date('now'))`,
            [bCtx.id, branchId, `[TEST SEED] ${bCtx.name} Monthly Utilities`, bKey === 'techhub' ? 145000 : 85000, bCtx.ownerUserId, bCtx.ownerUserId]
          );
          await tx.execute(
            `INSERT INTO income (business_id, branch_id, category, source, amount, payment_method, description, recorded_by_user_id, income_date)
             VALUES (?, ?, 'Wholesale Contract', ?, ?, 'bank_transfer', '[TEST SEED] Corporate B2B supply settlement', ?, date('now'))`,
            [bCtx.id, branchId, `${bCtx.name} Corporate Client`, bKey === 'techhub' ? 420000 : 190000, bCtx.ownerUserId]
          );
        }

        const existingTask = await tx.queryOne(
          `SELECT id FROM tasks WHERE business_id = ? AND title LIKE '[TEST SEED]%' LIMIT 1`,
          [bCtx.id]
        );
        if (!existingTask) {
          await tx.execute(
            `INSERT INTO tasks (business_id, branch_id, title, description, assigned_to_user_id, created_by_user_id, priority, status, deadline)
             VALUES (?, ?, ?, 'Verify weekly stock counts and reconcile mobile money receipts.', ?, ?, 'high', 'in_progress', date('now'))`,
            [bCtx.id, branchId, `[TEST SEED] Weekly Stock & MoMo Reconciliation`, bCtx.ownerUserId, bCtx.ownerUserId]
          );
          await tx.execute(
            `INSERT INTO announcements (business_id, branch_id, title, body, author_user_id)
             VALUES (?, ?, ?, 'Welcome to the test workspace! Staff can verify POS checkout, inventory transfers, and reports here.', ?)`,
            [bCtx.id, branchId, `[TEST SEED] Welcome to ${bCtx.name} Operations`, bCtx.ownerUserId]
          );
        }
      }
    }

    // Seed Job Vacancies & Sample Candidate Applications
    if (activePacks.recruitment && businessByKey.size > 0) {
      const alineUserId = userIdByKey.get('customer_aline') || fallbackOwnerId;
      const ericUserId = userIdByKey.get('customer_eric') || fallbackOwnerId;

      const vacanciesBlueprint = [
        businessByKey.get('freshmart') && {
          biz: businessByKey.get('freshmart'),
          slug: 'seed-kfm-pos-cashier',
          title: 'Retail POS Cashier & Customer Associate',
          department: 'Store Operations',
          employment_type: 'full_time',
          work_mode: 'on_site',
          location: 'Kimironko, Kigali',
          salary_min: 180000,
          salary_max: 260000,
          summary: 'Process fast retail POS checkouts, MTN MoMo payments, and assist walk-in shoppers.',
          description: 'Join Kigali Fresh Mart as a frontline POS cashier managing daily checkout, receipt issuance, and shelf replenishment.',
          responsibilities: 'Operate POS terminal accurately; reconcile cash & MoMo drawer; assist customers with product inquiries.',
          requirements: 'Secondary diploma or hospitality experience; fluency in Kinyarwanda and English or French.',
          edu: 'Secondary / TVET Diploma',
          exp: 1,
          applicantUserId: alineUserId,
          appRef: 'SEED-APP-KFM-01',
          appName: 'Aline Mukamana',
          appEmail: 'customer.aline@demo.biztrade.africa',
          appPhone: '+250788690001',
        },
        businessByKey.get('techhub') && {
          biz: businessByKey.get('techhub'),
          slug: 'seed-ath-b2b-sales-specialist',
          title: 'B2B Enterprise IT Sales Specialist',
          department: 'Commercial Sales',
          employment_type: 'full_time',
          work_mode: 'hybrid',
          location: 'CHIC Plaza, Nyarugenge, Kigali',
          salary_min: 450000,
          salary_max: 750000,
          summary: 'Manage corporate laptop, tablet, and POS hardware accounts across East Africa.',
          description: 'Drive corporate hardware adoption for SMEs, NGOs, and hospitality teams across Rwanda.',
          responsibilities: 'Prepare commercial quotes; conduct hardware demos; follow up on B2B procurement orders.',
          requirements: 'Bachelor degree in Business or IT; 2+ years B2B tech sales track record.',
          edu: "Bachelor's Degree",
          exp: 2,
          applicantUserId: ericUserId,
          appRef: 'SEED-APP-ATH-01',
          appName: 'Eric Habimana',
          appEmail: 'customer.eric@demo.biztrade.africa',
          appPhone: '+250788690002',
        },
        businessByKey.get('pharmacy') && {
          biz: businessByKey.get('pharmacy'),
          slug: 'seed-ncp-inventory-coordinator',
          title: 'Pharmacy Inventory & Supply Coordinator',
          department: 'Supply Chain',
          employment_type: 'part_time',
          work_mode: 'on_site',
          location: 'Nyamirambo, Kigali',
          salary_min: 220000,
          salary_max: 320000,
          summary: 'Track stock batches, supplier deliveries, and low-stock reorder thresholds.',
          description: 'Ensure uninterrupted availability of essential wellness supplements and clinical supplies.',
          responsibilities: 'Verify incoming purchase orders; monitor expiry and minimum stock alerts.',
          requirements: 'Diploma in Supply Chain or Pharmacy Assistance; high attention to detail.',
          edu: 'Diploma',
          exp: 1,
          applicantUserId: null,
          appRef: null,
        },
      ].filter(Boolean);

      for (const vDef of vacanciesBlueprint) {
        let vac = await tx.queryOne('SELECT id FROM job_vacancies WHERE business_id = ? AND slug = ?', [
          vDef.biz.id,
          vDef.slug,
        ]);
        if (!vac) {
          const vRes = await tx.execute(
            `INSERT INTO job_vacancies
              (business_id, branch_id, created_by_user_id, title, slug, department, employment_type, work_mode, location, salary_min, salary_max, currency_code, show_salary, summary, description, responsibilities, requirements, required_education_level, min_experience_years, positions_count, application_deadline, status, published_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RWF', 1, ?, ?, ?, ?, ?, ?, 2, datetime('now', '+45 days'), 'published', datetime('now'))`,
            [
              vDef.biz.id,
              vDef.biz.branchIds[0] || null,
              vDef.biz.ownerUserId,
              vDef.title,
              vDef.slug,
              vDef.department,
              vDef.employment_type,
              vDef.work_mode,
              vDef.location,
              vDef.salary_min,
              vDef.salary_max,
              vDef.summary,
              vDef.description,
              vDef.responsibilities,
              vDef.requirements,
              vDef.edu,
              vDef.exp,
            ]
          );
          vac = { id: vRes.insertId };
          summary.vacanciesCreated += 1;
        }

        if (vDef.appRef && vDef.applicantUserId) {
          const existingApp = await tx.queryOne(
            'SELECT id FROM job_applications WHERE reference_number = ?',
            [vDef.appRef]
          );
          if (!existingApp) {
            const appRes = await tx.execute(
              `INSERT INTO job_applications
                (reference_number, vacancy_id, business_id, applicant_user_id, full_name, phone, email, nationality, country, province, district, residential_address, has_work_experience, years_of_experience, skills_summary, availability, preferred_employment_type, expected_salary, why_want_position, why_select_you, cover_letter, accuracy_confirmed, status, submitted_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'Rwandan', 'Rwanda', 'Kigali City', 'Gasabo', 'Kigali', 1, ?, 'POS Operation, Customer Care, Inventory Tracking', 'Immediate', ?, ?, 'Excited to contribute to fast digital commerce operations.', 'Proven accuracy with mobile money and customer communication.', 'Sample seeded candidate application for QA testing.', 1, 'shortlisted', datetime('now'))`,
              [
                vDef.appRef,
                vac.id,
                vDef.biz.id,
                vDef.applicantUserId,
                vDef.appName,
                vDef.appPhone,
                vDef.appEmail,
                vDef.exp,
                vDef.employment_type,
                vDef.salary_min,
              ]
            );
            const applicationId = appRes.insertId;
            summary.applicationsCreated += 1;

            await tx.execute(
              `INSERT INTO applicant_education (application_id, education_level, institution_name, field_of_study, qualification_obtained, start_year, graduation_year, country, education_status)
               VALUES (?, ?, 'University of Rwanda', 'Business & Commerce', 'Degree / Certificate', 2019, 2023, 'Rwanda', 'Completed')`,
              [applicationId, vDef.edu]
            );
            await tx.execute(
              `INSERT INTO applicant_experiences (application_id, company_name, job_title, employment_type, work_location, start_date, end_date, is_current, responsibilities)
               VALUES (?, 'Kigali Retail Partners', 'Sales & Operations Associate', 'full_time', 'Kigali', '2023-02-01', '2025-11-01', 0, 'Managed daily sales counter and customer fulfillment.')`,
              [applicationId]
            );
            await tx.execute(
              `INSERT INTO applicant_skills (application_id, skill_category, skill_name, proficiency_level)
               VALUES (?, 'technical', 'POS & Inventory Software', 'Advanced')`,
              [applicationId]
            );
          }
        }
      }
    }

    // Seed Support Tickets & Contact Inquiries
    if (activePacks.support_inquiries) {
      const freshmartId = businessByKey.get('freshmart')?.id || null;
      const freshmartOwnerId = businessByKey.get('freshmart')?.ownerUserId || fallbackOwnerId;

      const existingTicket = await tx.queryOne(
        `SELECT id FROM support_tickets WHERE subject LIKE '[TEST SEED]%' LIMIT 1`
      );
      if (!existingTicket) {
        await tx.execute(
          `INSERT INTO support_tickets (business_id, user_id, subject, message, priority, status, admin_notes)
           VALUES (?, ?, '[TEST SEED] Multi-Branch POS Thermal Receipt Setup', 'Sample seeded support ticket to test Super Admin triage, notes, and resolution workflow.', 'medium', 'open', '')`,
          [freshmartId, freshmartOwnerId]
        );
        summary.ticketsCreated += 1;
      }

      const existingInquiry = await tx.queryOne(
        `SELECT id FROM contact_inquiries WHERE message LIKE '[TEST SEED]%' LIMIT 1`
      );
      if (!existingInquiry) {
        await tx.execute(
          `INSERT INTO contact_inquiries (business_id, full_name, email, phone, business_name, message)
           VALUES (?, 'Jean Paul Bizimana', 'inquiry.prospect@demo.biztrade.africa', '+250788700111', 'Huye Agro Cooperative', '[TEST SEED] Prospective cooperative inquiry to test Super Admin inquiry inbox & onboarding follow-up.')`,
          [freshmartId]
        );
        summary.inquiriesCreated += 1;
      }
    }

    await upsertSetting(tx, 'test_seeder_state', 'seeded', triggeredByUserId);
    await upsertSetting(tx, 'test_seeder_last_run_at', new Date().toISOString(), triggeredByUserId);
    await upsertSetting(tx, 'test_seeder_last_run_by', triggeredByLabel || 'Super Admin', triggeredByUserId);
    await upsertSetting(tx, 'test_seeder_packs_json', JSON.stringify(activePacks), triggeredByUserId);
  });

  invalidateAllSeederCaches(touchedBizIds, touchedUserIds);

  return {
    summary,
    status: await getSeederStatus(),
  };
}

export async function updateSeederConfig({ auto_bootstrap, packs, updatedByUserId = null } = {}) {
  if (auto_bootstrap !== undefined) {
    await upsertSetting(
      { queryOne, execute },
      'test_seeder_auto_bootstrap',
      auto_bootstrap ? '1' : '0',
      updatedByUserId
    );
  }
  if (packs && typeof packs === 'object') {
    const merged = { ...DEFAULT_SEEDER_PACKS, ...packs };
    await upsertSetting(
      { queryOne, execute },
      'test_seeder_packs_json',
      JSON.stringify(merged),
      updatedByUserId
    );
  }
  return getSeederStatus();
}

export async function ensureSeededProductImagesAndShifts() {
  const skuImageMap = new Map();
  for (const bDef of SEEDED_BUSINESSES) {
    for (const pDef of bDef.products) {
      if (pDef.image_url) skuImageMap.set(pDef.sku, pDef.image_url);
    }
  }

  let updated = false;
  const seededProds = await query(
    `SELECT id, business_id, sku, image_url FROM products WHERE sku LIKE 'SEED-%'`
  );
  for (const prod of seededProds) {
    const targetUrl = skuImageMap.get(prod.sku);
    if (!targetUrl) continue;
    if (!prod.image_url) {
      await execute('UPDATE products SET image_url = ? WHERE id = ?', [targetUrl, prod.id]);
      updated = true;
    }
    const existingImg = await queryOne('SELECT id FROM product_images WHERE product_id = ? LIMIT 1', [prod.id]);
    if (!existingImg) {
      await execute(
        `INSERT INTO product_images (business_id, product_id, image_url, is_primary, sort_order)
         VALUES (?, ?, ?, 1, 0)`,
        [prod.business_id, prod.id, prod.image_url || targetUrl]
      );
      updated = true;
    }
  }

  const seededBizRows = await query(
    `SELECT id, business_code, owner_user_id FROM businesses WHERE business_code LIKE 'SEED-%' AND deleted_at IS NULL`
  );
  if (seededBizRows.length > 0) {
    const bizIds = seededBizRows.map((b) => b.id);
    const bizPh = bizIds.map(() => '?').join(',');
    const existingShiftsRow = await queryOne(
      `SELECT COUNT(*) AS cnt FROM cashier_shifts WHERE business_id IN (${bizPh})`,
      bizIds
    );
    const cashierUser = await queryOne(`SELECT id FROM users WHERE email = 'cashier.freshmart@demo.biztrade.africa'`);
    const managerUser = await queryOne(`SELECT id FROM users WHERE email = 'manager.freshmart@demo.biztrade.africa'`);
    const freshmartBiz = seededBizRows.find((b) => b.business_code === 'SEED-KFM-01');
    const techhubBiz = seededBizRows.find((b) => b.business_code === 'SEED-ATH-02');

    if (Number(existingShiftsRow?.cnt || 0) === 0) {
      if (freshmartBiz) {
        const branches = await query('SELECT id, code FROM branches WHERE business_id = ? ORDER BY is_main DESC, id ASC', [freshmartBiz.id]);
        if (branches[0]) {
          await execute(
            `INSERT INTO cashier_shifts (business_id, branch_id, user_id, status, opening_cash, notes)
             VALUES (?, ?, ?, 'open', 50000, '[TEST SEED] Morning retail counter shift')`,
            [freshmartBiz.id, branches[0].id, cashierUser?.id || freshmartBiz.owner_user_id]
          );
          updated = true;
        }
        if (branches[1]) {
          await execute(
            `INSERT INTO cashier_shifts (business_id, branch_id, user_id, status, opening_cash, closing_cash, expected_cash, notes, closed_at)
             VALUES (?, ?, ?, 'closed', 40000, 67500, 67500, '[TEST SEED] Previous branch shift reconciled', datetime('now'))`,
            [freshmartBiz.id, branches[1].id, managerUser?.id || freshmartBiz.owner_user_id]
          );
          updated = true;
        }
      }
      if (techhubBiz) {
        const branches = await query('SELECT id FROM branches WHERE business_id = ? ORDER BY is_main DESC, id ASC', [techhubBiz.id]);
        if (branches[0]) {
          await execute(
            `INSERT INTO cashier_shifts (business_id, branch_id, user_id, status, opening_cash, notes)
             VALUES (?, ?, ?, 'open', 120000, '[TEST SEED] CHIC Showroom terminal shift')`,
            [techhubBiz.id, branches[0].id, techhubBiz.owner_user_id]
          );
          updated = true;
        }
      }
    }

    // Ensure secondary branch low-stock demo SKUs reflect realistic low-stock warning if untouched
    const lowStockTargets = [
      { biz: freshmartBiz, sku: 'SEED-KFM-004', targetQty: 7 },
      { biz: techhubBiz, sku: 'SEED-ATH-003', targetQty: 4 },
    ];
    for (const target of lowStockTargets) {
      if (!target.biz) continue;
      const prodRow = await queryOne('SELECT id, min_stock FROM products WHERE business_id = ? AND sku = ?', [
        target.biz.id,
        target.sku,
      ]);
      const secBranch = await queryOne(
        'SELECT id FROM branches WHERE business_id = ? AND is_main = 0 ORDER BY id ASC LIMIT 1',
        [target.biz.id]
      );
      if (prodRow && secBranch) {
        const invRow = await queryOne(
          'SELECT id, quantity FROM inventory WHERE business_id = ? AND branch_id = ? AND product_id = ?',
          [target.biz.id, secBranch.id, prodRow.id]
        );
        const movCountRow = await queryOne(
          'SELECT COUNT(*) AS cnt FROM stock_movements WHERE business_id = ? AND branch_id = ? AND product_id = ?',
          [target.biz.id, secBranch.id, prodRow.id]
        );
        if (invRow && Number(movCountRow?.cnt || 0) <= 1 && Number(invRow.quantity) > Number(prodRow.min_stock)) {
          await execute('UPDATE inventory SET quantity = ? WHERE id = ?', [target.targetQty, invRow.id]);
          updated = true;
        }
      }
    }

    // Ensure seeded businesses have today's live sample sales for Branch Overview daily KPIs
    const todayStart = `${new Date().toISOString().slice(0, 10)} 00:00:00`;
    const todaySalesDefs = [
      freshmartBiz && {
        ref: 'SEED-SALE-KFM-03',
        biz: freshmartBiz,
        branchIdx: 0,
        cashierId: cashierUser?.id || freshmartBiz.owner_user_id,
        method: 'mtn_momo',
        items: [
          { sku: 'SEED-KFM-001', qty: 6 },
          { sku: 'SEED-KFM-004', qty: 2 },
        ],
      },
      freshmartBiz && {
        ref: 'SEED-SALE-KFM-04',
        biz: freshmartBiz,
        branchIdx: 1,
        cashierId: managerUser?.id || freshmartBiz.owner_user_id,
        method: 'cash',
        items: [
          { sku: 'SEED-KFM-003', qty: 2 },
          { sku: 'SEED-KFM-005', qty: 1 },
        ],
      },
      techhubBiz && {
        ref: 'SEED-SALE-ATH-02',
        biz: techhubBiz,
        branchIdx: 0,
        cashierId: techhubBiz.owner_user_id,
        method: 'card',
        items: [
          { sku: 'SEED-ATH-002', qty: 1 },
          { sku: 'SEED-ATH-003', qty: 2 },
        ],
      },
    ].filter(Boolean);

    for (const sDef of todaySalesDefs) {
      const todayExists = await queryOne(
        `SELECT COUNT(*) AS cnt FROM sales WHERE business_id = ? AND created_at >= ? AND sale_status NOT IN ('cancelled', 'refunded')`,
        [sDef.biz.id, todayStart]
      );
      if (Number(todayExists?.cnt || 0) >= 2 && sDef.biz.id === freshmartBiz?.id) continue;
      if (Number(todayExists?.cnt || 0) >= 1 && sDef.biz.id === techhubBiz?.id) continue;

      const existingRef = await queryOne(
        'SELECT id, created_at FROM sales WHERE business_id = ? AND reference_number = ?',
        [sDef.biz.id, sDef.ref]
      );
      if (existingRef) {
        if (String(existingRef.created_at) < todayStart) {
          await execute(`UPDATE sales SET created_at = datetime('now') WHERE id = ?`, [existingRef.id]);
          updated = true;
        }
        continue;
      }

      const branches = await query('SELECT id FROM branches WHERE business_id = ? ORDER BY is_main DESC, id ASC', [
        sDef.biz.id,
      ]);
      const branchId = branches[sDef.branchIdx]?.id || branches[0]?.id;
      if (!branchId) continue;

      const resolvedItems = [];
      for (const it of sDef.items) {
        const p = await queryOne(
          'SELECT id, name, purchase_price, selling_price FROM products WHERE business_id = ? AND sku = ?',
          [sDef.biz.id, it.sku]
        );
        if (p) resolvedItems.push({ product: p, qty: it.qty });
      }
      if (resolvedItems.length === 0) continue;

      const subtotal = resolvedItems.reduce((acc, it) => acc + Number(it.product.selling_price) * it.qty, 0);
      const saleIns = await execute(
        `INSERT INTO sales (business_id, branch_id, customer_id, cashier_user_id, reference_number, subtotal, discount_amount, tax_amount, total_amount, amount_paid, balance_due, sale_status, payment_status, notes, created_at)
         VALUES (?, ?, NULL, ?, ?, ?, 0, 0, ?, ?, 0, 'completed', 'paid', 'Seeded test POS transaction', datetime('now'))`,
        [sDef.biz.id, branchId, sDef.cashierId, sDef.ref, subtotal, subtotal, subtotal]
      );
      for (const it of resolvedItems) {
        await execute(
          `INSERT INTO sale_items (business_id, sale_id, product_id, product_name, quantity, unit_cost, unit_price, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            sDef.biz.id,
            saleIns.insertId,
            it.product.id,
            it.product.name,
            it.qty,
            it.product.purchase_price,
            it.product.selling_price,
            Number(it.product.selling_price) * it.qty,
          ]
        );
      }
      await execute(
        `INSERT INTO payments (business_id, branch_id, sale_id, customer_id, payment_method, amount, external_reference, verification_status, recorded_by_user_id)
         VALUES (?, ?, ?, NULL, ?, ?, ?, 'verified', ?)`,
        [sDef.biz.id, branchId, saleIns.insertId, sDef.method, subtotal, `PAY-${sDef.ref}`, sDef.cashierId]
      );
      await execute(
        `INSERT INTO receipts (business_id, sale_id, receipt_number, payload_json)
         VALUES (?, ?, ?, ?)`,
        [
          sDef.biz.id,
          saleIns.insertId,
          `RCPT-${sDef.ref}`,
          JSON.stringify({ reference_number: sDef.ref, total_amount: subtotal, seeded: true }),
        ]
      );
      updated = true;
    }
  }

  if (updated) {
    invalidatePrefix('public:businesses:');
    invalidatePrefix('public:products:');
    invalidatePrefix('public:storefront:');
    invalidatePrefix('dashboard:');
  }
}

export async function ensureInitialTestSeederIfEnabled() {
  const [stateRow, autoRow, bizCountRow] = await Promise.all([
    queryOne(`SELECT setting_value FROM platform_settings WHERE setting_key = 'test_seeder_state'`),
    queryOne(`SELECT setting_value FROM platform_settings WHERE setting_key = 'test_seeder_auto_bootstrap'`),
    queryOne(`SELECT COUNT(*) AS cnt FROM businesses`),
  ]);

  const currentState = stateRow?.setting_value || 'not_run';
  const autoEnabled = autoRow?.setting_value !== '0';
  const totalBusinesses = Number(bizCountRow?.cnt || 0);

  if (autoEnabled && currentState !== 'purged' && totalBusinesses === 0) {
    await runTestSeeder({
      mode: 'seed',
      triggeredByUserId: null,
      triggeredByLabel: 'Auto Bootstrap',
    });
  } else if (currentState !== 'purged') {
    await ensureSeededProductImagesAndShifts();
  }
}
