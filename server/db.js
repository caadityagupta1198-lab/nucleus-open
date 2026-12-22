import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.resolve(__dirname, '../data/nucleus.db')

fs.mkdirSync(path.dirname(dbPath), { recursive: true })

export const db = new DatabaseSync(dbPath)
db.exec('PRAGMA journal_mode = WAL;')
db.exec('PRAGMA foreign_keys = ON;')

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false
  const [salt, keyHex] = storedHash.split(':')
  const derived = crypto.scryptSync(password, salt, 64)
  const keyBuf = Buffer.from(keyHex, 'hex')
  if (derived.length !== keyBuf.length) return false
  return crypto.timingSafeEqual(derived, keyBuf)
}

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`)
  }
}

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'Accounts',
      company TEXT NOT NULL DEFAULT 'Nucleus Agro Foods Pvt. Ltd.',
      avatar_initials TEXT NOT NULL DEFAULT 'NU',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('buyer', 'supplier', 'both')),
      approval_status TEXT NOT NULL DEFAULT 'approved'
        CHECK (approval_status IN ('approved', 'pending', 'in_review', 'rejected')),
      gstin TEXT,
      contact_person TEXT,
      phone TEXT,
      email TEXT,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      address TEXT,
      credit_limit REAL NOT NULL DEFAULT 2500000,
      outstanding_balance REAL NOT NULL DEFAULT 0,
      payment_terms TEXT NOT NULL DEFAULT 'Net 15',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS skus (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      hsn_code TEXT NOT NULL,
      grade TEXT,
      unit TEXT NOT NULL DEFAULT 'MT',
      unit_rate REAL NOT NULL,
      gst_rate REAL NOT NULL DEFAULT 5,
      stock_qty REAL NOT NULL DEFAULT 0,
      reorder_level REAL NOT NULL DEFAULT 20,
      warehouse TEXT NOT NULL DEFAULT 'Main Warehouse',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT UNIQUE NOT NULL,
      customer_po_number TEXT,
      party_id INTEGER NOT NULL,
      owner_name TEXT NOT NULL DEFAULT 'Operations',
      order_date TEXT NOT NULL,
      expiry_date TEXT,
      delivery_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'approved'
        CHECK (status IN ('draft', 'pending_approval', 'approved', 'confirmed', 'in_transit', 'delivered', 'cancelled')),
      deal_type TEXT NOT NULL DEFAULT 'Direct'
        CHECK (deal_type IN ('Direct', 'Reverse Auction', 'Contract')),
      delivery_type TEXT NOT NULL DEFAULT 'FOR',
      payment_terms TEXT NOT NULL DEFAULT 'Net 15',
      bill_to TEXT,
      ship_to TEXT,
      delivery_location TEXT NOT NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      total_qty REAL NOT NULL DEFAULT 0,
      dispatched_qty REAL NOT NULL DEFAULT 0,
      files_count INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (party_id) REFERENCES parties(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id INTEGER NOT NULL,
      sku_id INTEGER,
      sku_name TEXT NOT NULL,
      category TEXT NOT NULL,
      hsn_code TEXT,
      spec TEXT,
      qty REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'MT',
      unit_rate REAL NOT NULL,
      gst_rate REAL NOT NULL DEFAULT 5,
      taxable_amount REAL NOT NULL,
      tax_amount REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (sku_id) REFERENCES skus(id)
    );

    CREATE TABLE IF NOT EXISTS po_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id INTEGER NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT UNIQUE NOT NULL,
      po_id INTEGER,
      party_id INTEGER NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'unpaid'
        CHECK (status IN ('unpaid', 'partial', 'paid', 'overdue')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE SET NULL,
      FOREIGN KEY (party_id) REFERENCES parties(id)
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challan_number TEXT UNIQUE NOT NULL,
      po_id INTEGER NOT NULL,
      vehicle_number TEXT NOT NULL,
      transporter TEXT,
      driver_name TEXT,
      driver_phone TEXT,
      qty_dispatched REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'MT',
      dispatch_date TEXT NOT NULL,
      eta_date TEXT NOT NULL,
      origin TEXT,
      destination TEXT,
      status TEXT NOT NULL DEFAULT 'loading'
        CHECK (status IN ('loading', 'in_transit', 'delivered')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auctions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rfq_number TEXT UNIQUE NOT NULL,
      sku_id INTEGER,
      commodity_name TEXT NOT NULL,
      category TEXT NOT NULL,
      qty REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'MT',
      ceiling_rate REAL NOT NULL,
      delivery_location TEXT NOT NULL,
      closes_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live'
        CHECK (status IN ('live', 'awarded', 'closed')),
      awarded_po_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (sku_id) REFERENCES skus(id),
      FOREIGN KEY (awarded_po_id) REFERENCES purchase_orders(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS auction_bids (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      auction_id INTEGER NOT NULL,
      party_id INTEGER NOT NULL,
      bid_rate REAL NOT NULL,
      lead_days INTEGER NOT NULL DEFAULT 5,
      note TEXT,
      is_awarded INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (auction_id) REFERENCES auctions(id) ON DELETE CASCADE,
      FOREIGN KEY (party_id) REFERENCES parties(id)
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id INTEGER,
      party_name TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL DEFAULT 'internal',
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (po_id) REFERENCES purchase_orders(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_number TEXT UNIQUE NOT NULL,
      bill_date TEXT NOT NULL,
      due_in_days INTEGER NOT NULL DEFAULT 5,
      party_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'partially_paid', 'paid', 'overdue')),
      total_amount REAL NOT NULL,
      paid_amount REAL NOT NULL DEFAULT 0,
      added_by TEXT NOT NULL,
      updated_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (party_id) REFERENCES parties(id)
    );

    CREATE TABLE IF NOT EXISTS payment_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT UNIQUE NOT NULL,
      requested_on TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      party_id INTEGER NOT NULL,
      purchase_bill_no TEXT,
      net_amount REAL NOT NULL,
      applied_credits REAL NOT NULL DEFAULT 0,
      vendor_advance REAL NOT NULL DEFAULT 0,
      remarks TEXT,
      approved_by TEXT,
      tab_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (tab_status IN ('pending', 'sent_for_approval', 'approved', 'partially_approved', 'rejected', 'cancelled', 'initiated', 'processed', 'on_hold')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (party_id) REFERENCES parties(id)
    );

    CREATE TABLE IF NOT EXISTS bank_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      txn_date TEXT NOT NULL,
      txn_type TEXT NOT NULL CHECK (txn_type IN ('deposit', 'withdrawal')),
      amount REAL NOT NULL,
      reference_number TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL,
      invoices_bills TEXT,
      link_status TEXT NOT NULL DEFAULT 'linked'
        CHECK (link_status IN ('unlinked', 'review', 'linked', 'ignored')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_date TEXT NOT NULL,
      payment_number TEXT UNIQUE NOT NULL,
      party_id INTEGER NOT NULL,
      reference_number TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'not_reconciled'
        CHECK (status IN ('not_reconciled', 'reconciled')),
      invoice_number TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (party_id) REFERENCES parties(id)
    );
  `)

  // Safe forward migrations for existing databases
  ensureColumn('payment_requests', 'vendor_advance', 'REAL NOT NULL DEFAULT 0')
  ensureColumn('payment_requests', 'remarks', 'TEXT')
  ensureColumn('payment_requests', 'approved_by', 'TEXT')
  ensureColumn('payment_requests', 'updated_at', "TEXT NOT NULL DEFAULT ''")

  ensureBaseSetup()

  // Clean slate by default so fresh production deployments start with zero mock rows.
  // Set SEED_DEMO_DATA=true to populate realistic sample records for evaluation.
  if (process.env.SEED_DEMO_DATA === 'true') {
    seedDemoDataIfEmpty()
  }
}

export function getOperationalCounts() {
  const tables = [
    'parties',
    'skus',
    'purchase_orders',
    'invoices',
    'shipments',
    'auctions',
    'purchase_bills',
    'payment_requests',
    'bank_transactions',
    'customer_payments',
    'conversations',
  ]
  const counts = {}
  let total = 0
  for (const t of tables) {
    const c = db.prepare(`SELECT COUNT(*) AS count FROM ${t}`).get().count
    counts[t] = c
    total += c
  }
  return { counts, total }
}

export function clearAllOperationalData() {
  db.exec('PRAGMA foreign_keys = OFF;')
  const tables = [
    'po_activities',
    'purchase_order_items',
    'shipments',
    'invoices',
    'conversations',
    'auction_bids',
    'auctions',
    'payment_requests',
    'purchase_bills',
    'customer_payments',
    'bank_transactions',
    'purchase_orders',
    'skus',
    'parties',
  ]
  for (const t of tables) {
    db.exec(`DELETE FROM ${t};`)
    db.exec(`DELETE FROM sqlite_sequence WHERE name = '${t}';`)
  }
  db.exec('PRAGMA foreign_keys = ON;')
  return getOperationalCounts()
}

function ensureBaseSetup() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count
  if (userCount === 0) {
    const adminEmail = process.env.ADMIN_EMAIL || 'demo@nucleus-open.local'
    const adminPassword = process.env.ADMIN_PASSWORD || 'nucleus123'
    const adminName = process.env.ADMIN_NAME || 'Aarav Sharma'
    const adminPhone = process.env.ADMIN_PHONE || '9876543210'
    const initials = adminName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || 'NU'

    db.prepare(`
      INSERT INTO users (name, email, phone, password_hash, role, company, avatar_initials)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      adminName,
      adminEmail,
      adminPhone,
      hashPassword(adminPassword),
      'Accounts',
      process.env.COMPANY_NAME || 'Nucleus Open',
      initials,
    )
  }

  const settingCount = db.prepare('SELECT COUNT(*) AS count FROM settings').get().count
  if (settingCount === 0) {
    const defaultSettings = {
      company_name: process.env.COMPANY_NAME || 'Your Company Pvt. Ltd.',
      company_gstin: '',
      company_address: '',
      po_prefix: 'PO-2026-',
      invoice_prefix: 'INV-2026-',
      pr_prefix: 'PR-',
      bill_prefix: 'PB/26-27/',
      payment_prefix: 'CP/26-27/',
      default_payment_terms: 'Net 15',
      default_gst_rate: '5',
      auto_approve_threshold: '500000',
      require_approval_above_threshold: 'true',
      allow_partial_dispatch: 'true',
      currency: 'INR',
    }
    const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
    for (const [k, v] of Object.entries(defaultSettings)) {
      insertSetting.run(k, v)
    }
  }
}

function seedDemoDataIfEmpty() {
  const existingParties = db.prepare('SELECT COUNT(*) AS count FROM parties').get().count
  if (existingParties > 0) return

  const demoUser = db.prepare('SELECT id FROM users ORDER BY id ASC LIMIT 1').get()
  const demoUserId = demoUser ? demoUser.id : null

  const partiesData = [
    ['Suruchi Dairy Foods LLP', 'buyer', 'approved', '27AADCS1924K1Z2', 'Rajesh Patil', '9820112233', 'procurement@suruchidairy.example', 'Pune', 'Maharashtra', 'MIDC Chakan Phase II, Pune 410501', 4500000, 1280000, 'Net 15'],
    ['Grandeur Agrotech Pvt. Ltd.', 'both', 'approved', '06AAECG8841M1Z8', 'Ritu Bansal', '9811445566', 'orders@grandeuragro.example', 'Karnal', 'Haryana', 'GT Road Industrial Area, Karnal 132001', 6000000, 1945000, 'Net 30'],
    ['Shreyash Commotrade LLP', 'supplier', 'approved', '19ABKFS4420R1Z4', 'Shreyash Bhalotia', '9830778899', 'trade@shreyashcommo.example', 'Kolkata', 'West Bengal', 'Burrabazar Grain Market, Kolkata 700007', 5000000, 720000, 'Advance 25%'],
    ['Guru Ji Agro Mills', 'both', 'approved', '09AAFCG3190Q1Z1', 'Jitendra Ahuja', '9897223344', 'desk@gurujiagro.example', 'Agra', 'Uttar Pradesh', 'Nunhai Industrial Estate, Agra 282006', 3500000, 410000, 'Net 15'],
    ['Kaveri Flour & Grain Co.', 'buyer', 'approved', '29AABCK7741P1Z9', 'Suresh Rao', '9845667788', 'buy@kaverigrain.example', 'Bengaluru', 'Karnataka', 'APMC Yard Yeshwanthpur, Bengaluru 560022', 5500000, 1620000, 'Net 21'],
    ['Narmada Oilseeds Refinery', 'supplier', 'approved', '23AADCN5102L1Z7', 'Deepak Jain', '9826334455', 'sales@narmadaoil.example', 'Indore', 'Madhya Pradesh', 'Sanwer Road Sector E, Indore 452015', 7500000, 890000, 'LC 30 Days'],
  ]
  const insertParty = db.prepare(`
    INSERT INTO parties (name, type, approval_status, gstin, contact_person, phone, email, city, state, address, credit_limit, outstanding_balance, payment_terms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const partyIds = partiesData.map((row) => Number(insertParty.run(...row).lastInsertRowid))

  const skusData = [
    ['SKU-RICE-1121', '1121 Steam Basmati Rice', 'Grains & Rice', '10063020', 'Sortex 8.3mm · <12% moisture', 'MT', 84500, 5, 185, 40, 'Karnal Silo A'],
    ['SKU-WHEAT-MP', 'MP Sharbati Wheat', 'Grains & Rice', '10019910', 'FAQ Grade · Protein 12.5%', 'MT', 31200, 0, 420, 100, 'Indore Central Silo'],
    ['SKU-CHANA-DAL', 'Chana Dal Split (Bold)', 'Pulses & Dal', '07132000', 'Unpolished · 99% purity', 'MT', 72800, 5, 96, 25, 'Indore Central Silo'],
    ['SKU-SOY-OIL', 'Refined Soybean Oil (Bulk)', 'Edible Oils', '15079010', 'Food Grade · Flexi/Tanker', 'MT', 106400, 5, 112, 30, 'Indore Refinery'],
    ['SKU-SUGAR-M30', 'Sugar M-30 Crystal', 'Sweeteners', '17019990', 'ICUMSA <100 · 50kg PP bags', 'MT', 39600, 5, 340, 80, 'Pune Depot'],
  ]
  const insertSku = db.prepare(`
    INSERT INTO skus (code, name, category, hsn_code, grade, unit, unit_rate, gst_rate, stock_qty, reorder_level, warehouse)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const skuRows = skusData.map((row) => {
    const id = Number(insertSku.run(...row).lastInsertRowid)
    return { id, code: row[0], name: row[1], category: row[2], hsn_code: row[3], grade: row[4], unit: row[5], unit_rate: row[6], gst_rate: row[7] }
  })

  const res = db.prepare(`
    INSERT INTO purchase_orders (
      po_number, customer_po_number, party_id, owner_name, order_date, expiry_date, delivery_date,
      status, deal_type, delivery_type, payment_terms, bill_to, ship_to, delivery_location,
      subtotal, tax_amount, total_amount, total_qty, dispatched_qty, files_count, notes, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'PO-2026-0001', 'CUST-PO-1001', partyIds[0], 'Operations', '2026-12-22', '2027-01-15', '2027-01-10',
    'approved', 'Direct', 'FOR', 'Net 15', partiesData[0][9], partiesData[0][9], partiesData[0][9],
    1584000, 79200, 1663200, 40, 0, 1, 'Sample demo PO (clear from Deal Settings anytime).', demoUserId,
  )
  const poId = Number(res.lastInsertRowid)
  db.prepare(`
    INSERT INTO purchase_order_items (po_id, sku_id, sku_name, category, hsn_code, spec, qty, unit, unit_rate, gst_rate, taxable_amount, tax_amount, line_total)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(poId, skuRows[4].id, skuRows[4].name, skuRows[4].category, skuRows[4].hsn_code, skuRows[4].grade, 40, 'MT', 39600, 5, 1584000, 79200, 1663200)
  db.prepare(`INSERT INTO po_activities (po_id, actor, action, detail) VALUES (?, ?, ?, ?)`).run(poId, 'System', 'created', 'Seeded sample PO.')

  db.prepare(`
    INSERT INTO purchase_bills (bill_number, bill_date, due_in_days, party_id, status, total_amount, paid_amount, added_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('PB/26-27/0001', '2026-12-22', 7, partyIds[2], 'active', 388356.664, 0, 'System')

  db.prepare(`
    INSERT INTO payment_requests (request_id, requested_on, requested_by, party_id, purchase_bill_no, net_amount, applied_credits, vendor_advance, remarks, tab_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('PR-20261222-DEMO', '2026-12-22 14:30', 'Operations', partyIds[2], 'PB/26-27/0001', 388356.664, 0, 0, 'Sample demo payment request', 'pending')
}
